// Checks every Fix the Bus city map against the agreed format (data/README.md):
// node --test fix-the-bus/tools/data.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const DATA = fileURLToPath(new URL('../data/', import.meta.url));
const BUDGET = 300_000;
const KINDS = new Set(['arterial', 'collector', 'local']);
const files = existsSync(DATA) ? readdirSync(DATA).filter(f => f.endsWith('.json') && f !== 'index.json').sort() : [];
const index = existsSync(DATA + 'index.json') ? JSON.parse(readFileSync(DATA + 'index.json', 'utf8')) : null;

const metres = (a, b) => {
  const k = Math.PI / 180, lat = (a[1] + b[1]) / 2 * k;
  return Math.hypot((b[0] - a[0]) * 111320 * Math.cos(lat), (b[1] - a[1]) * 110900);
};

test('index lists every map with its size', () => {
  assert.ok(index, 'data/index.json is missing');
  assert.ok(index.length >= 5, 'at least five cities');
  assert.deepEqual(index.map(r => r.file).sort(), files);
  const ids = new Set();
  for (const r of index) {
    for (const key of ['id', 'city', 'state', 'file']) assert.equal(typeof r[key], 'string', key);
    assert.ok(!ids.has(r.id), 'duplicate id ' + r.id); ids.add(r.id);
    assert.equal(r.file, r.id + '.json');
    assert.equal(r.bytes, readFileSync(DATA + r.file).length, r.file + ' bytes');
  }
  assert.ok(ids.has('austin'), 'Austin is in');
});

for (const file of files) {
  test(file + ' matches the format, is connected and fits a phone', () => {
    const raw = readFileSync(DATA + file);
    const gz = gzipSync(raw, { level: 9 }).length;
    assert.ok(gz <= BUDGET, `${file} is ${gz} bytes gzipped (budget ${BUDGET})`);
    const m = JSON.parse(raw);
    assert.equal(m.v, 1);
    assert.equal(typeof m.city, 'string'); assert.equal(typeof m.state, 'string');
    assert.equal(m.bbox.length, 4);
    const [w, s, e, n] = m.bbox;
    assert.ok(w < e && s < n, 'bbox order is [w,s,e,n]');
    const eps = 1e-4, inBox = (lon, lat) => lon >= w - eps && lon <= e + eps && lat >= s - eps && lat <= n + eps;

    assert.ok(m.nodes.length > 100, 'enough street nodes');
    m.nodes.forEach((node, i) => {
      assert.equal(node.length, 3);
      assert.equal(node[0], i, 'node ids are their index');
      assert.ok(inBox(node[1], node[2]), `node ${i} outside bbox`);
    });

    const adj = m.nodes.map(() => []);
    const seen = new Set();
    const count = { arterial: 0, collector: 0, local: 0 };
    for (const edge of m.edges) {
      assert.equal(edge.length, 4);
      const [a, b, len, kind] = edge;
      assert.ok(Number.isInteger(a) && Number.isInteger(b) && a !== b, 'edge ends');
      assert.ok(a >= 0 && b >= 0 && a < m.nodes.length && b < m.nodes.length, 'edge ends exist');
      assert.ok(Number.isInteger(len) && len > 0, 'edge metres');
      assert.ok(KINDS.has(kind), 'edge kind ' + kind);
      const straight = metres(m.nodes[a].slice(1), m.nodes[b].slice(1));
      assert.ok(len >= straight * 0.97 - 2, `edge ${a}-${b} shorter (${len}) than the straight line (${straight.toFixed(0)})`);
      const key = Math.min(a, b) + ',' + Math.max(a, b);
      assert.ok(!seen.has(key), 'duplicate edge ' + key); seen.add(key);
      adj[a].push(b); adj[b].push(a); count[kind]++;
    }
    assert.ok(count.arterial > 0 && count.local > 0, 'has arterials and locals');
    // Every node is reachable from node 0.
    const reached = new Uint8Array(m.nodes.length); reached[0] = 1;
    const todo = [0];
    while (todo.length) for (const o of adj[todo.pop()]) if (!reached[o]) { reached[o] = 1; todo.push(o); }
    const lost = reached.indexOf(0);
    assert.equal(lost, -1, `node ${lost} is not connected`);

    assert.ok(m.cells.length > 50, 'enough home/job cells');
    let homes = 0, jobs = 0;
    m.cells.forEach((c, i) => {
      assert.equal(c.id, i);
      assert.ok(inBox(c.lon, c.lat), `cell ${i} outside bbox`);
      assert.ok(Number.isInteger(c.homes) && c.homes >= 0 && Number.isInteger(c.jobs) && c.jobs >= 0);
      assert.ok(c.homes + c.jobs > 0, 'empty cell');
      if ('node' in c) assert.ok(Number.isInteger(c.node) && c.node >= 0 && c.node < m.nodes.length, 'cell node');
      homes += c.homes; jobs += c.jobs;
    });
    assert.ok(homes > 5000 && jobs > 5000, `real homes (${homes}) and jobs (${jobs})`);
    if (m.stops) assert.ok(Array.isArray(m.stops));
    const row = index?.find(r => r.file === file);
    if (row && 'homes' in row) { assert.equal(row.homes, homes); assert.equal(row.jobs, jobs); }
  });
}
