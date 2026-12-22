import test from "node:test";
import assert from "node:assert/strict";
import {
  bigTowns,
  checkGoals,
  held,
  lateGoals,
  lateOpen,
  milestones,
} from "../right-of-way/goals.mjs";

const state = (extra = {}) => ({
  cash: 0,
  owned: [],
  lines: [],
  sites: [],
  stations: [],
  month: 0,
  ...extra,
});
const goal = (id) => lateGoals.find((v) => v.id === id);

test("milestones past 100k earn a star, no grant, and never wait on fares", () => {
  const late = milestones.filter(([n]) => n > 100000);
  assert.deepEqual(
    late.map(([n]) => n),
    [150000, 250000, 400000],
  );
  assert.ok(late.every(([, reward]) => reward === 0));
  const poor = { rides: 160000, farebox: 0, ops: 100 };
  assert.equal(held([150000, 0], poor), false);
  assert.equal(held([100000, 300], poor), true);
  const s = state({
    reached: milestones.filter(([n]) => n <= 100000).map(([n]) => n),
  });
  const e = checkGoals(s, poor);
  assert.deepEqual(
    e.filter((v) => v.type === "milestone").map((v) => [v.rides, v.reward]),
    [[150000, 0]],
  );
  assert.equal(s.cash, 0);
});

test("late goals open at year 10 or 50k rides, never in the sandbox or daily map", () => {
  assert.equal(lateOpen(state({ month: 119 })), false);
  assert.equal(lateOpen(state({ month: 120 })), true);
  assert.equal(lateOpen(state({ reached: [50000] })), true);
  assert.equal(lateOpen(state({ month: 500, sandbox: true })), false);
  assert.equal(lateOpen(state({ month: 500, daily: {} })), false);
});

test("late goals are big projects and pay a star once", () => {
  const rail = (points) => ({ mode: 3, points });
  const link = goal("link");
  assert.equal(
    link.done(
      state({
        lines: [
          rail([
            [0, 0],
            [-36700, 62700],
          ]),
        ],
      }),
    ),
    false,
  );
  assert.equal(
    link.done(
      state({
        lines: [
          rail([
            [0, 0],
            [-36700, 62700],
            [-72000, 93000],
          ]),
        ],
      }),
    ),
    true,
  );
  // A bus to San Antonio is no rail link.
  assert.equal(
    link.done(
      state({
        lines: [
          {
            mode: 0,
            points: [
              [0, 0],
              [-72000, 93000],
            ],
          },
        ],
      }),
    ),
    false,
  );
  // Towns of 25k+ in the metro, and one stop at each.
  assert.ok(bigTowns.length >= 10);
  const towns = goal("towns"),
    all = { mode: 0, points: bigTowns.map((t) => t.p) };
  assert.equal(towns.done(state({ lines: [all] })), true);
  assert.match(
    towns.progress(
      state({
        lines: [{ mode: 0, points: bigTowns.slice(0, 3).map((t) => t.p) }],
      }),
    ),
    new RegExp("^3/" + bigTowns.length + "$"),
  );
  const km = goal("km");
  assert.equal(km.done(state(), { stats: [{ km: 600 }, { km: 300 }] }), false);
  assert.equal(km.done(state(), { stats: [{ km: 600 }, { km: 400 }] }), true);
  const fly = goal("fly"),
    air = (aus, sat) => ({
      airports: [
        { code: "AUS", riders: aus },
        { code: "SAT", riders: sat },
      ],
    });
  assert.equal(fly.done(state(), air(2500, 900)), false);
  assert.equal(fly.done(state(), air(2500, 1100)), true);
  // Each is noted once, with no cash.
  const s = state({
      month: 200,
      lines: [
        rail([
          [0, 0],
          [-72000, 93000],
        ]),
      ],
    }),
    r = { rides: 0, farebox: 0, ops: 1, stats: [] };
  const first = checkGoals(s, r).filter((v) => v.type === "late");
  assert.deepEqual(
    first.map((v) => v.text),
    [link.text],
  );
  assert.equal(checkGoals(s, r).filter((v) => v.type === "late").length, 0);
  assert.equal(s.cash, 0);
});
