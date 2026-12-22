import test from "node:test";
import assert from "node:assert/strict";
import { repairRoute, repairSave } from "../right-of-way/repair.mjs";
import { removeStop, withoutStation } from "../right-of-way/lines.mjs";

const A = [0, 0], B = [1000, 0], C = [2000, 0], D = [3000, 500];
const line = (extra = {}) => ({
  id: 1, mode: 2, fare: 2, method: "surface",
  points: [A, B, C, D],
  legs: [[A, [500, 200], B], [B, C], [C, D]],
  ...extra,
});

test("a sound route is left exactly as it was", () => {
  const l = line({ kinds: ["surface", "deep", "surface"] });
  const before = structuredClone(l);
  assert.equal(repairRoute(l), false);
  assert.deepEqual(l, before);
  const bus = { mode: 0, points: [A, B], legs: [[A, [300, 50], B]] };
  assert.equal(repairRoute(bus), false);
  const noLegs = { mode: 0, points: [A, B, C] };
  assert.equal(repairRoute(noLegs), false);
  assert.equal(noLegs.legs, undefined);
});

test("legs out of step with the stops become straight legs, bends kept where they fit", () => {
  const l = line({ legs: [[A, [500, 200], B], [B, C]] });
  assert.equal(repairRoute(l), true);
  assert.equal(l.legs.length, 3);
  // One leg too few: none can be matched by position, so all go straight.
  assert.deepEqual(l.legs, [[A, B], [B, C], [C, D]]);
  const m = line({ legs: [[A, [500, 200], B], [[9, 9], C], [C, D]] });
  assert.equal(repairRoute(m), true);
  assert.deepEqual(m.legs, [[A, [500, 200], B], [B, C], [C, D]]);
});

test("broken points and a stop listed twice are dropped and the track joined", () => {
  const l = line({
    points: [A, B, [NaN, 3], C, C, D],
    legs: [[A, B], [B, [NaN, 3]], [[NaN, 3], C], [C, [2500, 0], C], [C, D]],
    kinds: ["surface", "deep", "deep", "elevated", "surface"],
  });
  assert.equal(repairRoute(l), true);
  assert.deepEqual(l.points, [A, B, C, D]);
  assert.equal(l.legs.length, 3);
  assert.equal(l.kinds.length, 3);
  for (const [i, leg] of l.legs.entries()) {
    assert.deepEqual(leg[0], l.points[i]);
    assert.deepEqual(leg.at(-1), l.points[i + 1]);
  }
});

test("a save is mended: dead lines retire, a stale edit is dropped, nothing else changes", () => {
  const s = {
    lines: [line(), line({ id: 2, points: [A], legs: [] }), line({ id: 3, fare: NaN, every: -4 })],
    works: [{ id: 1, points: [A, "x"], legs: [] }],
    stations: [{ p: A }, { p: [Infinity, 0] }, { p: B }],
    draft: { points: [A, C], legs: [[A, C]], editing: 9, via: [] },
  };
  const fixed = repairSave(s);
  assert.ok(fixed > 0);
  assert.deepEqual(s.lines.map((l) => l.id), [1, 3]);
  assert.equal(s.lines[1].fare, 0);
  assert.equal(s.lines[1].every, undefined);
  assert.deepEqual(s.lines[0], line());
  assert.equal(s.works.length, 0);
  assert.equal(s.stations.length, 2);
  assert.deepEqual(s.draft.points, []);
  assert.equal(s.draft.editing, undefined);
  const again = structuredClone(s);
  assert.equal(repairSave(again), 0, "a mended save needs nothing more");
});

test("removing stops never leaves a route that needs mending", () => {
  const leg = (a, b) => [a, b];
  for (let k = 0; k < 4; k++)
    for (const keep of [true, false]) {
      const r = removeStop(line({ kinds: ["surface", "deep", "elevated"] }), k, leg, keep);
      if (typeof r === "string") continue;
      const copy = { mode: 2, ...structuredClone(r) };
      assert.equal(repairRoute(copy), false, "stop " + k);
    }
  for (const p of [A, B, C, D]) {
    const r = { mode: 2, ...withoutStation(line({ kinds: ["surface", "deep", "elevated"] }), p) };
    assert.equal(repairRoute(structuredClone(r)), false);
  }
});

import { readFileSync } from "node:fs";
import { curve } from "../right-of-way/curves.mjs";
import { ribbons } from "../right-of-way/ribbons.mjs";
import { unspike } from "../right-of-way/repair.mjs";

// Logan's city from Dec 22 2026: removing a stop from Light rail 15 left the
// track running 2 m out to the old station and straight back, and the curve
// fitted there threw points ~1e8 m away, so every visit ran out of memory.
const crashed = JSON.parse(
  readFileSync(new URL("fixtures/right-of-way-crash-save.json", import.meta.url)),
);
const spread = (path) => {
  let most = 0;
  for (let i = 1; i < path.length; i++)
    most = Math.max(most, Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  return most;
};

test("a bend that doubles back is drawn as a tight corner, not thrown far away", () => {
  const leg = [[0, 0], [400, 0], [402, 1], [400, 0], [400, 800]];
  const path = curve(leg, 2);
  assert.ok(path.every((p) => Math.abs(p[0]) < 1000 && Math.abs(p[1]) < 1000), JSON.stringify(path));
  for (const l of crashed.lines)
    for (const g of l.legs || []) assert.ok(spread(curve(g, l.mode)) < 20000);
});

test("the crashed city's shared-track layout builds quickly, before and after mending", () => {
  const t = Date.now();
  ribbons(structuredClone(crashed.lines));
  const s = structuredClone(crashed);
  assert.equal(repairSave(s), 1, "only Light rail 15's spur is mended");
  ribbons(s.lines);
  assert.ok(Date.now() - t < 5000);
  const l = s.lines.find((v) => v.id === 15),
    was = crashed.lines.find((v) => v.id === 15);
  assert.deepEqual(l.points, was.points, "every stop kept");
  assert.equal(l.legs[5].length, was.legs[5].length - 2, "the spur and its repeat go");
  assert.equal(JSON.stringify(s.lines.filter((v) => v.id !== 15)), JSON.stringify(crashed.lines.filter((v) => v.id !== 15)));
});

test("removing a stop the track ran out to and back from leaves no spur", () => {
  const S = [402, 1];
  const r = {
    mode: 2,
    method: "surface",
    points: [[0, 0], S, [400, 800]],
    legs: [[[0, 0], [400, 0], S], [S, [400, 0], [400, 800]]],
  };
  const out = removeStop(r, 1, null, true);
  assert.deepEqual(out.legs, [[[0, 0], [400, 0], [400, 800]]]);
  assert.deepEqual(withoutStation(r, S).legs, [[[0, 0], [400, 0], [400, 800]]]);
  // A real bend is kept.
  assert.deepEqual(unspike([[0, 0], [400, 0], [400, 800]]), [[0, 0], [400, 0], [400, 800]]);
});
