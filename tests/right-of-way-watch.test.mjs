// Watch mode planning (right-of-way/watch.mjs): ideas join the network and
// stay within budget.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { census, quote } from "../right-of-way/engine.mjs";
import { hubs, ideas, stops, watchOn } from "../right-of-way/watch.mjs";
import { modeUrl } from "../right-of-way/days.mjs";

const load = (n) => readFileSync(new URL("../right-of-way/" + n, import.meta.url));
const b = load("commutes.bin");
const data = census(JSON.parse(load("zones.json")), new Uint16Array(b.buffer, b.byteOffset, b.length / 2));
const price = (mode, points) => quote({ mode, points, method: mode < 2 ? "road" : "elevated" }, []).cost;

test("watch flag and links", () => {
  assert.ok(watchOn("?watch"));
  assert.ok(!watchOn("?sandbox"));
  assert.equal(modeUrl("https://lab.dev/right-of-way/", "watch"), "/right-of-way/?watch");
  assert.equal(modeUrl("https://lab.dev/right-of-way/?watch", ""), "/right-of-way/");
  assert.equal(modeUrl("https://lab.dev/right-of-way/?watch", "sandbox"), "/right-of-way/?sandbox");
});

test("busy places come first and stops are evenly spaced", () => {
  const h = hubs(data);
  assert.ok(h.length > 10 && h[0].w >= h[1].w);
  const p = stops([0, 0], [5000, 0], 1000);
  assert.equal(p.length, 6);
  assert.deepEqual(p.at(-1), [5000, 0]);
});

test("ideas fit the budget and later lines join the network", () => {
  const s = { cash: 850, owned: [], lines: [], works: [] };
  const first = ideas(s, data, { budget: 300, price });
  assert.ok(first.length);
  for (const c of first) assert.ok(price(c.mode, c.points) <= 300);
  s.lines.push({ points: first[0].points });
  const next = ideas(s, data, { budget: 300, price });
  assert.ok(next.length);
  for (const c of next)
    assert.ok(s.lines[0].points.some((v) => Math.hypot(v[0] - c.a[0], v[1] - c.a[1]) < 900), "starts on the network");
  assert.deepEqual(ideas(s, data, { budget: 0, price }), []);
});
