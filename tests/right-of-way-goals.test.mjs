import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { forecast, census } from "../right-of-way/engine.mjs";
import {
  ramp,
  checkGoals,
  coachStep,
  nextMilestone,
  describe,
  challenges,
  short,
} from "../right-of-way/goals.mjs";
const load = (name) =>
  readFileSync(new URL("../right-of-way/" + name, import.meta.url));
const bytes = load("commutes.bin");
const data = census(
  JSON.parse(load("zones.json")),
  new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2),
);
const owned = ["-1,-1", "0,-1", "-1,0", "0,0"];
const points = [
  [-850, 2410],
  [-10, -300],
  [500, -2050],
];
const state = (extra = {}) => ({
  cash: 0,
  owned: [...owned],
  lines: [],
  sites: [],
  stations: [],
  month: 0,
  ...extra,
});

test("riders build up after opening and old saves stay mature", () => {
  assert.equal(ramp(0), 0.4);
  assert.ok(ramp(12) > 0.85 && ramp(12) < 0.9);
  assert.ok(ramp(24) > 0.96);
  assert.equal(ramp(NaN), 1);
  const line = { mode: 0, points, fare: 1.25 };
  const mature = forecast({ lines: [line], sites: [], owned }, data);
  const fresh = forecast(
    { lines: [{ ...line, opened: 3 }], sites: [], owned, month: 3 },
    data,
  );
  const later = forecast(
    { lines: [{ ...line, opened: 3 }], sites: [], owned, month: 27 },
    data,
  );
  assert.equal(fresh.stats[0].potential, mature.rides);
  assert.equal(fresh.rides, Math.round(mature.rides * 0.4));
  assert.ok(later.rides > fresh.rides * 2 && later.rides <= mature.rides);
  assert.ok(fresh.farebox < mature.farebox);
});

test("milestones pay once and old $500M grants carry over", () => {
  const s = state();
  assert.deepEqual(nextMilestone(s), [1000, 15]);
  let e = checkGoals(s, { rides: 2600 });
  assert.deepEqual(
    e.map((v) => v.rides),
    [1000, 2500],
  );
  assert.equal(s.cash, 45);
  assert.equal(checkGoals(s, { rides: 2600 }).length, 0);
  const old = state({ bonus: true });
  e = checkGoals(old, { rides: 12000 });
  assert.equal(old.cash, 15 + 30 + 60);
  assert.ok(!e.some((v) => v.rides === 10000));
  assert.equal(short(2500), "2.5k");
  assert.equal(short(100000), "100k");
});

test("challenges start with the first line, pay, expire and skip ones already met", () => {
  const s = state();
  const r = { rides: 0, farebox: 0, ops: 1 };
  assert.equal(
    checkGoals(s, r).filter((v) => v.type === "new").length,
    0,
    "nothing before a line opens",
  );
  s.lines.push({ points: [points[0], points[1]], mode: 0, opened: 0 });
  checkGoals(s, { ...r, rides: 400 });
  assert.equal(s.goal.n, 0);
  assert.equal(s.goal.target, 1500);
  assert.match(describe(s.goal), /1,500 rides/);
  checkGoals(s, { ...r, rides: 1600 });
  assert.equal(s.goal.over, "won");
  assert.equal(s.cash, 15 + 20);
  // Stays shown until the month turns, then the next one is issued.
  checkGoals(s, { ...r, rides: 1600 });
  assert.equal(s.goal.n, 0);
  s.month = 1;
  // Hub would be met already if both lines shared a stop: make it so.
  s.lines.push({ points: [points[1], points[2]], mode: 0, opened: 1 });
  checkGoals(s, { ...r, rides: 1600 });
  assert.equal(challenges[s.goal.n].id, "cover", "met challenge skipped");
  s.month = 14;
  const e = checkGoals(s, { ...r, rides: 1600 });
  assert.equal(e[0].type, "missed");
  assert.equal(s.goal.over, "missed");
});

test("coach walks place, connect, open and play", () => {
  const s = state();
  const ctx = { draft: { points: [] }, playing: false };
  assert.equal(coachStep(s, ctx), 0);
  s.stations.push({ p: points[0] }, { p: points[1] });
  assert.equal(coachStep(s, ctx), 1);
  ctx.draft.points.push(points[0], points[1]);
  assert.equal(coachStep(s, ctx), 2);
  s.lines.push({ points });
  assert.equal(coachStep(s, ctx), 2);
  ctx.playing = true;
  assert.equal(coachStep(s, ctx), -1);
  assert.equal(s.coached, true);
  assert.equal(coachStep(state({ coached: true }), ctx), -1);
});
