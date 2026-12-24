import test from "node:test";
import assert from "node:assert/strict";
import { demand } from "../right-of-way/demand.mjs";
import { census, forecast } from "../right-of-way/engine.mjs";

const points = [
  [0, 0],
  [5000, 0],
  [10000, 0],
];
const line = { mode: 0, points, fare: 1.5 };
const data = census(points, [0, 2, 100]);
const state = (lines) => ({ lines, owned: [], sites: [] });
const probe = (...lines) => demand(state(lines), data, points[0]);
test("missing links explain why workers cannot board or reach jobs", () => {
  const none = probe();
  assert.equal(none.Work.n, 160);
  assert.equal(none["No ride"].lost, 160);
  assert.equal(none.Work.rows[0].sample.reason, "No origin stop");
  assert.equal(
    probe({ ...line, points: points.slice(0, 2) }).Work.rows[0].sample.reason,
    "No destination stop",
  );
  assert.deepEqual(demand(state([]), data, points[2]), {});
});
test("journey choice tracks the forecast and responds to fares", () => {
  const { Work: w } = probe(line);
  const s = w.rows[0].sample;
  assert.equal(s.fare, 1.5);
  assert.ok(Math.abs(s.minutes - s.wait - s.legs[0].minutes) < 0.001);
  assert.equal(Math.round(w.n - w.lost), forecast(state([line]), data).rides);
  assert.ok(probe({ ...line, fare: 5 }).Work.lost > w.lost);
});
test("two boardings credit the first fare and show both legs", () => {
  const w = probe(
    { ...line, points: points.slice(0, 2) },
    { ...line, points: points.slice(1), fare: 2 },
  ).Work;
  assert.equal(w.rows[0].sample.fare, 2);
  assert.equal(w.rows[0].sample.legs.length, 2);
});
