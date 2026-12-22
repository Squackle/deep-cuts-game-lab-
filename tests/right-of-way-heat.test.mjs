import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { census } from "../right-of-way/engine.mjs";
import { region } from "../right-of-way/region.mjs";
import {
  CELL,
  band,
  field,
  levelOf,
  nice,
  palettes,
  sample,
  shade,
  steps,
} from "../right-of-way/heat.mjs";
const load = (name) =>
  readFileSync(new URL("../right-of-way/" + name, import.meta.url));
const bytes = load("commutes.bin");
const data = census(
  JSON.parse(load("zones.json")),
  new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2),
);

test("five thresholds, rising, evenly spaced in log", () => {
  for (const kind of ["home", "work"]) {
    const t = steps(data[kind]);
    assert.equal(t.length, 5);
    for (let k = 1; k < 5; k++) assert.ok(t[k] > t[k - 1], kind + " " + t);
    const ratios = t.slice(1).map((v, k) => v / t[k]);
    const spread = Math.max(...ratios) / Math.min(...ratios);
    assert.ok(spread < 1.3, kind + " ratios " + ratios);
    assert.equal(palettes[kind].length, 5);
  }
  assert.deepEqual([7.3, 23.4, 486, 2512].map(nice), [7, 23, 490, 2500]);
});

test("every step holds cells: quiet places show, busy ones stand out", () => {
  for (const kind of ["home", "work"]) {
    const t = steps(data[kind]),
      counts = [0, 0, 0, 0, 0, 0];
    data[kind].forEach((v) => counts[band(levelOf(v, t))]++);
    const shown = counts.slice(1).reduce((a, b) => a + b);
    const any = data[kind].filter((v) => v > 0).length;
    assert.ok(shown / any > 0.75, kind + " shown " + shown + " of " + any);
    for (let k = 1; k <= 5; k++) assert.ok(counts[k] > 20, kind + " step " + k + ": " + counts);
    // The top step is only the busiest few per cent.
    assert.ok(counts[5] < any * 0.03, kind + " top " + counts[5]);
  }
});

test("levels rise with the count and the log, one step per threshold", () => {
  const t = [10, 30, 90, 270, 810];
  assert.equal(levelOf(0, t), 0);
  assert.equal(levelOf(5, t), 0.5);
  assert.equal(levelOf(10, t), 1);
  assert.ok(Math.abs(levelOf(Math.sqrt(10 * 30), t) - 1.5) < 1e-9);
  assert.equal(levelOf(810, t), 5);
  let last = 0;
  for (let v = 1; v < 5000; v *= 1.3) {
    const lv = levelOf(v, t);
    assert.ok(lv > last);
    last = lv;
  }
  assert.deepEqual([0.4, 1, 2.9, 4.99, 6].map(band), [0, 1, 2, 4, 5]);
});

test("blobs: round, soft-edged, and close to each cell's own level", () => {
  const f = field(data.zones, data.home, region.bounds);
  // Smoothing moves cell centres only a little from their own level.
  let off = 0;
  data.zones.forEach(([x, y], i) => {
    off += Math.abs(sample(f, x, y) - levelOf(data.home[i], f.steps));
  });
  off /= data.zones.length;
  assert.ok(off < 0.4, "mean change " + off);
  // A lone busy cell paints a circle, not a square: at the same distance the
  // diagonal and the axis read nearly alike, where a square would stay full
  // to its corners.
  const one = field(
    [[250, 250], [5250, 5250]],
    [1000, 1],
    [-5000, -5000, 10000, 10000],
  );
  for (const r of [0.3, 0.5, 0.7]) {
    const axis = sample(one, 250 + r * CELL, 250),
      diag = sample(one, 250 + (r * CELL) / Math.SQRT2, 250 + (r * CELL) / Math.SQRT2);
    assert.ok(Math.abs(axis - diag) / axis < 0.15, r + ": " + axis + " vs " + diag);
  }
  // Inside a square's corner (0.45, 0.45 cells) it has already faded well down.
  assert.ok(sample(one, 250 + 0.45 * CELL, 250 + 0.45 * CELL) < 0.5 * sample(one, 250, 250));
  // Edges ease out past the cell.
  assert.ok(sample(one, 250 + CELL * 0.6, 250) > 0);
});

test("a tile shades Austin in all five steps, and nothing outside the map", () => {
  const f = field(data.zones, data.work, region.bounds);
  const S = 128,
    out = new Uint8ClampedArray(S * S * 4);
  const painted = shade(f, palettes.work, -12000, -12000, 12000, 12000, S, S, out);
  assert.ok(painted > S * S * 0.3, "painted " + painted);
  // Each of the five colours fills some pixels; the rest are soft edges.
  const hex = (i) =>
    "#" + [0, 1, 2].map((k) => out[i + k].toString(16).padStart(2, "0")).join("");
  const seen = new Map();
  for (let i = 0; i < out.length; i += 4)
    if (out[i + 3]) seen.set(hex(i), (seen.get(hex(i)) || 0) + 1);
  let solid = 0;
  for (const c of palettes.work) {
    assert.ok(seen.get(c) > 20, c + ": " + seen.get(c));
    solid += seen.get(c);
  }
  assert.ok(solid > painted * 0.8, "edges stay thin: " + solid + " of " + painted);
  // Far outside the study area nothing is painted.
  assert.equal(shade(f, palettes.work, 900000, 900000, 950000, 950000, S, S, out), 0);
  // Zoomed out over the whole region it still paints, from a coarser grid.
  const [w, n, e, s] = region.bounds;
  assert.ok(shade(f, palettes.work, w, n, e, s, S, S, out) > 200);
});

test("a tile shades fast enough for a phone", () => {
  const f = field(data.zones, data.home, region.bounds);
  const S = 256,
    out = new Uint8ClampedArray(S * S * 4);
  const begin = performance.now();
  for (let i = 0; i < 10; i++) shade(f, palettes.home, -8000, -8000, 8000, 8000, S, S, out);
  const ms = (performance.now() - begin) / 10;
  assert.ok(ms < 25, ms + " ms per tile");
});
