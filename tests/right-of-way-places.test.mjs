import test from "node:test";
import assert from "node:assert/strict";
import {
  checkGoals,
  challengeAt,
  challengeOf,
  describe,
  progress,
  reachFrom,
  rotation,
  short,
  where,
} from "../right-of-way/goals.mjs";
import {
  crossed,
  gap,
  hubPlace,
  nearAirport,
  nextTown,
  places,
} from "../right-of-way/places.mjs";

const soco = [-850, 2410],
  downtown = [-10, -300],
  ut = [500, -2050];
const state = (lines, extra = {}) => ({
  cash: 0,
  owned: [],
  lines: lines.map((points) => ({ points, mode: 0, opened: 0 })),
  sites: [],
  stations: [],
  month: 0,
  ...extra,
});
const r0 = { rides: 0, farebox: 0, ops: 1 };
// Issue the challenge at rotation slot n by finishing the one before it.
function at(s, r, id) {
  const n = rotation.indexOf(id);
  s.goal = { n: n - 1, id: rotation[n - 1], over: "won", closed: -1, due: 0 };
  checkGoals(s, r);
  return s.goal;
}

test("the river counts once a line goes over it, bends included", () => {
  assert.equal(crossed(state([[downtown, ut]])), false);
  assert.equal(crossed(state([[soco, downtown]])), true);
  // Two stops south of the lake, but the track bends north over it and back.
  const s = state([]);
  s.lines.push({
    points: [soco, [600, 2300]],
    legs: [[soco, [-400, -200], [600, -200], [600, 2300]]],
  });
  assert.equal(crossed(s), true);
  s.lines[0].legs = [[soco, [600, 2300]]];
  assert.equal(crossed(s), false);
});

test("town goals name the nearest place no stop serves and pay when reached", () => {
  const s = state([[downtown, ut]]);
  const town = nextTown(s);
  assert.equal(town.name, "West Campus");
  const g = at(s, r0, "town");
  assert.equal(g.id, "town");
  assert.equal(describe(g), "Reach West Campus");
  assert.match(progress(s, r0, g), /^\d+ m$|km$/);
  assert.deepEqual(where(g), [-450, -2450]);
  s.lines[0].points.push([-400, -2300]);
  const e = checkGoals(s, r0);
  assert.equal(e[0].type, "won");
  assert.equal(g.over, "won");
  assert.ok(s.cash > 0);
  // Every place too far from the network: no town goal.
  assert.equal(
    nextTown(
      state([
        [
          [200000, 200000],
          [201000, 200000],
        ],
      ]),
    ),
    null,
  );
});

test("airport goals count riders to the nearest airport", () => {
  const s = state([[downtown, [5000, 6000]]]);
  assert.equal(nearAirport(s).code, "AUS");
  const r = { ...r0, airports: [{ code: "AUS", trips: 58366, riders: 120 }] };
  const g = at(s, r, "air");
  assert.equal(g.code, "AUS");
  assert.equal(g.target, 300);
  assert.equal(describe(g), "300 riders to ✈ AUS");
  assert.equal(progress(s, r, g), "120/300");
  checkGoals(s, { ...r, airports: [{ code: "AUS", riders: 310 }] });
  assert.equal(g.over, "won");
});

test("jobs goals measure from the busiest place and need 20% more", () => {
  const s = state([[downtown, ut]]);
  assert.ok(places.some((p) => p === hubPlace(s)));
  const from = reachFrom(s);
  assert.equal(from.name, hubPlace(s).name);
  const r = { ...r0, jobsReach: { ...from, jobs: 301000 } };
  const g = at(s, r, "jobs");
  assert.equal(g.target, 365000);
  assert.match(describe(g), /365k jobs in 30 min/);
  assert.equal(progress(s, r, g), "301k/365k");
  // While it runs, measure from its place; other goals need no count.
  assert.equal(reachFrom(s), g.place);
  checkGoals(s, { ...r, jobsReach: { ...from, jobs: 370000 } });
  assert.equal(g.over, "won");
  s.goal = { n: 0, id: "grow", target: 9e9, due: 99 };
  assert.equal(reachFrom(s), null);
});

test("place goals that do not fit, or are met, are skipped", () => {
  // Crossing already: the river goal is skipped for the next one.
  const s = state([[soco, downtown]]);
  const g = at(s, r0, "river");
  assert.notEqual(g.id, "river");
  // No airport riders measured: the air goal is skipped.
  const t = state([[downtown, ut]]);
  assert.notEqual(at(t, r0, "air").id, "air");
  // Far from Austin: no river goal.
  const far = state([
    [
      [-72200, 93500],
      [-71000, 93500],
    ],
  ]);
  assert.notEqual(at(far, r0, "river").id, "river");
  assert.equal(gap(far, [-72200, 93500]), 0);
  assert.equal(challengeAt(rotation.indexOf("river")).id, "river");
});

test("goals from older saves keep their meaning", () => {
  // No id: n maps onto the original six.
  assert.equal(challengeOf({ n: 2 }).id, "cover");
  assert.equal(challengeOf({ n: 7 }).id, "hub");
  assert.equal(describe({ n: 0, target: 2000 }), "Reach 2,000 rides");
  const s = state([[downtown, ut]], {
    goal: { n: 4, start: 0, due: 12, reward: 20, base: { lines: 1 } },
  });
  checkGoals(s, r0);
  assert.equal(s.goal.over, undefined);
  s.lines.push({ points: [soco, downtown] });
  checkGoals(s, r0);
  assert.equal(s.goal.over, "won", "old 'Open another line' goal still pays");
  assert.equal(short(1250000), "1.3M");
});
