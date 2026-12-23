import test from "node:test";
import assert from "node:assert/strict";
import { fit, ground, setTerrain, works } from "../right-of-way/terrain.mjs";
import { guideway } from "../right-of-way/engine.mjs";

// A 10 km square at 250 m with a hill: 60 m high at x = 5 km, 2 km wide.
function hill(top = 60) {
  const w = 41, h = 41, v = new Int16Array(w * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = i * 250;
      v[j * w + i] = Math.round(10 * (200 + Math.max(0, top * (1 - Math.abs(x - 5000) / 1000))));
    }
  setTerrain([0, 0, 250, w, h], v);
}
const path = [[0, 5000], [10000, 5000]];

test("ground height between cells", () => {
  hill();
  assert.equal(ground(0, 0), 200);
  assert.ok(Math.abs(ground(5000, 5000) - 260) < 0.01);
  assert.ok(Math.abs(ground(4875, 5000) - 252.5) < 0.01);
});

test("track keeps to its grade, so a hill means cuts, fill or a tunnel", () => {
  hill();
  const prof = fit(path, 0.025);
  for (let i = 1; i < prof.length; i++) {
    const ds = prof[i].p[2] - prof[i - 1].p[2];
    assert.ok(Math.abs(prof[i].track - prof[i - 1].track) <= 0.025 * ds + 1e-9);
  }
  const regional = works(path, "surface", 3, guideway),
    light = works(path, "surface", 2, guideway);
  assert.ok(regional.cost > 0, "earthworks");
  assert.ok(regional.cut > 0 && regional.fill > 0);
  // Light rail climbs 5%, so it moves less earth.
  assert.ok(light.cost < regional.cost);
  // Flat ground adds nothing.
  hill(0);
  assert.equal(works(path, "surface", 3, guideway).cost, 0);
  setTerrain(null);
  assert.equal(works(path, "surface", 3, guideway).cost, 0);
});

test("a steep hill puts the track in a tunnel, a valley on a viaduct", () => {
  hill(120);
  const g = works([[2000, 5000], [8000, 5000]], "surface", 3, guideway);
  assert.ok(g.tunnel > 0 || g.viaduct > 0);
  setTerrain(null);
});

test("the Elevation layer: one shaded pixel a cell, see-through", async () => {
  const { relief } = await import("../right-of-way/terrain.mjs");
  setTerrain(null);
  assert.equal(relief(), null);
  hill();
  const r = relief();
  assert.equal(r.pixels.length, r.w * r.h * 4);
  for (let i = 3; i < r.pixels.length; i += 4) assert.ok(r.pixels[i] < 255, "never opaque");
  // The hill's sunny and shady sides differ.
  const px = (i, j) => r.pixels[(j * r.w + i) * 4];
  assert.notEqual(px(17, 20), px(23, 20));
  setTerrain(null);
});
