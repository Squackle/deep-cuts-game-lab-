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
