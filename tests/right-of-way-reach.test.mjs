import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { census } from "../right-of-way/engine.mjs";
import { reach, compare, stops, travel } from "../right-of-way/reach.mjs";
const load = (name) =>
  readFileSync(new URL("../right-of-way/" + name, import.meta.url));
const bytes = load("commutes.bin");
const data = census(
  JSON.parse(load("zones.json")),
  new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2),
);
const line = (points, mode = 2, extra = {}) => ({
  mode,
  fare: 1.25,
  method: "surface",
  points,
  ...extra,
});
const east = line([
  [0, 0],
  [3000, 0],
  [6000, 0],
  [9000, 0],
]);

test("walking alone reaches a 2.4 km circle", () => {
  const r = reach([], data, [0, 0]);
  assert.deepEqual(r.circles, [0, 0, travel.minutes * travel.pace]);
  assert.ok(r.jobs > 0 && r.people > 0);
});

test("a line reaches further and more jobs, never fewer", () => {
  const c = compare([], [east], data, [0, 0]);
  assert.ok(c.plan.jobs > c.now.jobs, c.plan.jobs + " vs " + c.now.jobs);
  assert.ok(c.plan.circles.length > c.now.circles.length);
  // The far end of the line is ridden to, not walked.
  const { at } = stops([east], [0, 0]);
  assert.ok(at[3] < travel.minutes, "end reached in " + at[3]);
  assert.ok(at[3] > 10, "includes wait and ride " + at[3]);
});

test("waits and changes cost real minutes", () => {
  const north = line([
    [9200, 0],
    [9200, 4000],
  ]);
  const { at } = stops([east, north], [0, 0], 60);
  // Changing at the end walks 200 m and waits half of 10 minutes.
  const change = at[5] - at[3];
  assert.ok(change > 5 && change < 30, "change took " + change);
  // A line every 15 minutes gets there later than one every 3.
  const slow = stops([line(east.points, 2, { every: 15 })], [0, 0], 60).at;
  const fast = stops([line(east.points, 2, { every: 3 })], [0, 0], 60).at;
  assert.ok(slow[3] > fast[3]);
});

test("open developments add their jobs when reached", () => {
  const sites = [{ phase: "open", p: [200, 0], jobs: 5000, occupancy: 0.5 }];
  const a = reach([], data, [0, 0]),
    b = reach([], data, [0, 0], { sites });
  assert.equal(b.jobs - a.jobs, 2500);
});

test("old lines without legs or every still work", () => {
  const r = reach([{ mode: 0, fare: 1.25, points: [[0, 0], [2000, 0]] }], data, [0, 0]);
  assert.ok(r.circles.length >= 9);
});
