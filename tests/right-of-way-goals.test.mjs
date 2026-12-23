import test from "node:test";
import assert from "node:assert/strict";
import {
  ramp,
  checkGoals,
  coach,
  coachStep,
  currentGoal,
  nextMilestone,
  describe,
  challengeOf,
  short,
  speedBonus,
} from "../right-of-way/goals.mjs";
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

test("adoption curve starts at 40% and old saves stay mature", () => {
  assert.equal(ramp(0), 0.4);
  assert.ok(ramp(12) > 0.85 && ramp(12) < 0.9);
  assert.ok(ramp(24) > 0.96);
  assert.equal(ramp(NaN), 1);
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

test("challenges start with the first line, pay without a deadline and skip ones already met", () => {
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
  // Done the month it was issued: the full speed bonus, half the reward again.
  assert.equal(s.cash, 15 + 20 + 10);
  assert.equal(s.goal.bonus, 10);
  // Stays shown until the month turns, then the next one is issued.
  checkGoals(s, { ...r, rides: 1600 });
  assert.equal(s.goal.n, 0);
  s.month = 1;
  // Hub would be met already if both lines shared a stop: make it so.
  s.lines.push({ points: [points[1], points[2]], mode: 0, opened: 1 });
  checkGoals(s, { ...r, rides: 1600 });
  // Next in rotation: reach the nearest place no stop serves yet.
  assert.equal(challengeOf(s.goal).id, "town");
  assert.equal(s.goal.place.name, "Bouldin Creek");
  // No deadline: a year and more on, the goal is still open, and finishing
  // it still pays the reward, with no speed bonus left.
  const town = s.goal;
  assert.equal(town.due, undefined);
  assert.equal(speedBonus(town, 7), 5);
  s.month = 40;
  const e = checkGoals(s, { ...r, rides: 1600 });
  assert.equal(e.length, 0);
  assert.equal(s.goal, town);
  assert.equal(s.goal.over, undefined);
  assert.equal(speedBonus(town, 40), 0);
  const before = s.cash;
  s.lines.push({ points: [points[2], town.place.p], mode: 0, opened: 40 });
  const won = checkGoals(s, { ...r, rides: 1600 }).find(
    (v) => v.type === "won",
  );
  assert.equal(won.bonus, 0);
  assert.equal(s.cash, before + town.reward);
});

test("speed bonus shrinks monthly and old saves carry over", () => {
  const g = { start: 10, reward: 20 };
  assert.deepEqual(
    [10, 11, 13, 16, 21, 22, 99].map((m) => speedBonus(g, m)),
    [10, 9, 8, 5, 1, 0, 0],
  );
  // Saves from before the bonus: no start month, no bonus.
  assert.equal(speedBonus({ reward: 20 }, 3), 0);
  // An old running goal past its due month stays open.
  const s = state();
  s.lines.push({ points: [points[0], points[1]], mode: 0, opened: 0 });
  s.month = 30;
  s.goal = { n: 0, id: "grow", start: 0, due: 12, reward: 20, target: 9e9 };
  checkGoals(s, { rides: 10, farebox: 0, ops: 1 });
  assert.equal(s.goal.over, undefined);
  // An old missed goal is replaced next month.
  s.goal = {
    n: 0,
    id: "grow",
    over: "missed",
    closed: 29,
    due: 12,
    reward: 20,
  };
  const e = checkGoals(s, { rides: 10, farebox: 0, ops: 1 });
  assert.equal(e.at(-1).type, "new");
  assert.equal(s.goal.n, 1);
  assert.equal(s.goal.start, 30);
});

test("the current goal is the open ride challenge, otherwise the next milestone", () => {
  const s = state();
  assert.deepEqual(currentGoal(s), { kind: "milestone", target: 1000, reward: 15 });
  s.lines.push({ points: [points[0], points[1]], mode: 0, opened: 0 });
  checkGoals(s, { rides: 400, farebox: 0, ops: 1 });
  assert.equal(s.goal.target, 1500);
  assert.deepEqual(currentGoal(s), { kind: "challenge", target: 1500, reward: 20 });
  s.goal.over = "won";
  assert.deepEqual(currentGoal(s), { kind: "milestone", target: 1000, reward: 15 });
});

test("coach walks free tiles, plan, connect, build and play, then opening service", () => {
  const s = state();
  const owned = s.owned;
  s.owned = [];
  const ctx = { draft: { points: [] }, playing: false };
  assert.equal(coachStep(s, ctx), 0);
  assert.equal(coach[0].target(s), "tab2");
  s.owned = owned;
  assert.equal(coachStep(s, ctx), 1);
  s.stations.push({ p: points[0], plan: true }, { p: points[1], plan: true });
  assert.equal(coachStep(s, ctx), 2);
  ctx.draft.points.push(points[0], points[1]);
  assert.equal(coachStep(s, ctx), 3);
  assert.equal(coach[3].target(s), "open");
  s.works = [{ id: 1, points, ready: false }];
  assert.equal(coachStep(s, ctx), 3);
  assert.equal(coach[3].target(s), "sp1");
  ctx.playing = true;
  assert.equal(coachStep(s, ctx), 4);
  assert.equal(coach[4].target(s), "sp1");
  assert.match(coach[4].text(s), /time running/);
  s.works[0].ready = true;
  assert.equal(coach[4].target(s), "startGo");
  assert.match(coach[4].text(s), /service/i);
  s.works = [];
  s.lines.push({ points });
  assert.equal(coachStep(s, ctx), -1);
  assert.equal(s.coached, true);
  assert.equal(coachStep(state({ coached: true }), ctx), -1);
});
