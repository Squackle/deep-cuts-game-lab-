import test from "node:test";
import assert from "node:assert/strict";
import {
  areas,
  condition,
  cycle,
  fit,
  fullness,
  grown,
  market,
  mixRoom,
  refitCost,
  rentRoll,
  roomWith,
  shopJobs,
  siteMarkets,
} from "../right-of-way/market.mjs";
import { project } from "../right-of-way/land.mjs";
import { advance } from "../right-of-way/operations.mjs";
import { breakdown, costsOf, snapshot } from "../right-of-way/finance.mjs";

const block = (over = {}) => ({
  p: [0, 0],
  phase: "open",
  rent: 0.62,
  residents: 400,
  jobs: 200,
  occupancy: 1,
  land: 10,
  spent: 100,
  refit: 0,
  ...over,
});

test("demand: firm below 100% used, leases and rents fall past it", () => {
  assert.equal(fit(0.4).cap, 1);
  assert.equal(fit(1).cap, 1);
  assert.ok(Math.abs(fit(2).cap - 2 ** -1.2) < 1e-9);
  assert.equal(fit(0).level, 1.05);
  assert.equal(fit(0.5).level, 1);
  assert.equal(fit(5).level, 0.7);
  assert.ok(fit(Infinity).cap < 0.3);
});

test("the rent market drifts gently", () => {
  for (let m = 0; m < 600; m += 7) {
    assert.ok(cycle(m) > 0.92 && cycle(m) < 1.08);
  }
});

test("buildings wear after 15 years and a refit resets them", () => {
  const b = block();
  assert.equal(condition(b, 12 * 15), 1);
  assert.ok(Math.abs(condition(b, 12 * 30) - 0.775) < 1e-9);
  assert.equal(condition(b, 12 * 200), market.worn);
  assert.equal(refitCost(b, 0), 0);
  assert.ok(Math.abs(refitCost(b, 12 * 200) - 30) < 1e-9);
  b.refit = 12 * 200;
  assert.equal(condition(b, 12 * 200), 1);
});

test("rent roll: gross less upkeep and property tax", () => {
  const r = rentRoll(block(), 1, { used: 0.5 }, 0);
  assert.ok(Math.abs(r.gross - 1 * cycle(0)) < 1e-9);
  assert.ok(Math.abs(r.upkeep - market.upkeep) < 1e-9);
  assert.ok(Math.abs(r.tax - (110 * market.tax) / 12) < 1e-9);
  assert.ok(Math.abs(r.net - (r.gross - r.upkeep - r.tax)) < 1e-9);
  // Oversupplied areas rent for less; upkeep and tax stay.
  const over = rentRoll(block(), 1, { used: 2 }, 0);
  assert.ok(over.gross < r.gross * 0.75);
  assert.equal(over.tax, r.tax);
  // Land held but not built still pays tax.
  const held = rentRoll(block({ phase: "owned" }), 1.2, null, 0);
  assert.equal(held.gross, 0);
  assert.ok(Math.abs(held.tax - (12 * market.tax) / 12) < 1e-9);
});

test("sites by one stop share its demand; riders add room", () => {
  const lines = [
    {
      opened: 0,
      points: [
        [0, 0],
        [5000, 0],
      ],
    },
  ];
  const zones = [
    [100, 0],
    [5100, 0],
    [400, 0],
  ];
  const people = [3000, 1000, 2000];
  const near = (p, r, visit) =>
    zones.forEach((z, i) => {
      const d = Math.hypot(z[0] - p[0], z[1] - p[1]);
      if (d < r) visit(i, d);
    });
  const list = areas(lines, new Float64Array([500, 0]), near, (z) => people[z]);
  assert.equal(list.length, 2);
  assert.equal(list[0].people, 5000);
  assert.equal(list[0].room, market.base + market.local * 5000 + market.riders * 500);
  const sites = [
    block({ p: [200, 0], residents: 1500, jobs: 500 }),
    block({ p: [-200, 0], residents: 2000, jobs: 0 }),
    block({ p: [5200, 0], residents: 100, jobs: 0 }),
    block({ p: [300, 300], phase: "building", residents: 800, jobs: 0 }),
  ];
  const m = siteMarkets(sites, list);
  assert.equal(m[0].area, 0);
  assert.equal(m[0].built, 4000);
  assert.equal(m[1].built, 4000);
  assert.equal(m[0].pipeline, 800);
  // 3,500 new residents and 500 office jobs: they make room for 250 more.
  const mix = 500 * 2 * market.mix;
  assert.equal(m[0].room, Math.round(list[0].room + mix));
  assert.ok(Math.abs(m[0].used - 4000 / (list[0].room + mix)) < 1e-3);
  assert.ok(m[0].cap < 1);
  assert.equal(m[2].area, 1);
  assert.equal(m[2].cap, 1);
});

test("leasing follows the station area's demand", () => {
  const b = block({ occupancy: 0.9, term: 12 });
  for (let i = 0; i < 24; i++) advance(b, true, fit(2).cap);
  assert.ok(b.occupancy < 0.5);
  const c = block({ occupancy: 0.5, term: 12 });
  for (let i = 0; i < 24; i++) advance(c, true, 1);
  assert.ok(c.occupancy > 0.9);
});

test("the Money tab books property tax and upkeep", () => {
  const r = {
    farebox: 1,
    grant: 0,
    build: 0,
    rent: 5,
    tax: 1,
    upkeep: 0.75,
    fee: 0.3,
    ops: 2,
    interest: 0,
    parkingNet: 0,
    net: 1.95,
    rides: 100,
    stats: [],
  };
  const b = breakdown(r);
  assert.ok(b.costs.some(([k, , v]) => k === "tax" && v === 1));
  assert.ok(b.costs.some(([k, , v]) => k === "upkeep" && v === 0.75));
  const e = snapshot({ lines: [], cash: 0 }, r, 0);
  assert.equal(costsOf(e), 2 + 0.3 + 1 + 0.75);
  // Ledger months from older saves have no tax or upkeep.
  delete e.tax;
  delete e.up;
  assert.equal(costsOf(e), 2.3);
});

const one = (over = {}) => [{ opened: 0, points: [[0, 0]], ...over }];
const none = () => {};

test("a stop's room grows each year it is open, faster when busy", () => {
  const at = (month, riders, lines = one()) =>
    areas(lines, new Float64Array([riders]), none, () => 0, { month })[0];
  assert.equal(at(0, 0).room, market.base);
  assert.equal(at(120, 0).room, market.base + 10 * market.grow);
  // A busy stop grows faster than a quiet one.
  const busy = at(120, 2000).room - at(0, 2000).room;
  assert.equal(busy, 10 * (market.grow + 2000 * market.growRiders));
  assert.ok(busy > at(120, 0).room - at(0, 0).room);
  // Growth stops after growYears.
  assert.equal(at(12 * market.growYears, 500).room, at(12 * 80, 500).room);
  assert.ok(at(12 * market.growYears - 12, 500).room < at(12 * 80, 500).room);
  assert.equal(grown(0, -5, 100), 0);
  // The oldest line through a stop sets its age; lines without a date count as old.
  const two = [...one({ opened: 100 }), ...one({ opened: 40 })];
  assert.equal(at(160, 0, two).since, 40);
  assert.equal(at(160, 0, [{ points: [[0, 0]] }]).grown, market.growYears * market.grow);
});

test("homes, jobs and shops at one stop feed each other", () => {
  // Homes alone or offices alone add nothing; a balanced mix does.
  assert.equal(mixRoom(1000, 0), 0);
  assert.equal(mixRoom(0, 1000), 0);
  assert.equal(mixRoom(1000, 1000), 1000 * 2 * market.mix);
  assert.equal(mixRoom(1000, 300), 300 * 2 * market.mix);
  // New residents keep shops busy.
  assert.equal(mixRoom(0, 100, 100), 0);
  assert.equal(mixRoom(2000, 100, 100), 100);
  assert.equal(mixRoom(2000, 300, 300), 2000 * market.shops);
  const list = () =>
    areas(one(), new Float64Array([0]), (p, r, v) => v(0, 10), () => 0);
  const apts = block({ residents: 900, jobs: 0 }),
    offices = block({ residents: 0, jobs: 900 });
  const alone = siteMarkets([apts, block({ residents: 900, jobs: 0 })], list())[0],
    mixed = siteMarkets([apts, offices], list())[0];
  assert.equal(alone.built, mixed.built);
  assert.ok(mixed.used < alone.used, `${mixed.used} < ${alone.used}`);
  assert.equal(mixed.room, market.base + 900 * 2 * market.mix);
  // What-ifs: an office planned next to the apartments counts its mix.
  const m = siteMarkets([apts], list())[0];
  assert.equal(roomWith(m), market.base);
  assert.equal(roomWith(m, { jobs: 400 }), market.base + 400 * 2 * market.mix);
});

test("shop jobs come from the plan for old saves", () => {
  const q = project(10000, { use: 3, stories: 6, coverage: 60, share: 70 });
  assert.ok(q.shops > 0 && q.shops < q.jobs);
  const old = { jobs: q.jobs, plan: { use: 3, stories: 6, coverage: 60, share: 70 } };
  assert.ok(Math.abs(shopJobs(old) - q.shops) <= 1);
  assert.equal(shopJobs({ jobs: 50, plan: { use: 2 } }), 50);
  assert.equal(shopJobs({ jobs: 50, plan: { use: 1 } }), 0);
  assert.equal(shopJobs({ jobs: 50, shops: 7 }), 7);
  assert.equal(project(10000, { use: 1, stories: 6, coverage: 60 }).shops, 0);
});

test("fullness lists each area for the map", () => {
  const list = areas(one(), new Float64Array([0]), none, () => 0);
  siteMarkets([block({ residents: 1500, jobs: 0 })], list);
  const [a] = fullness(list);
  assert.deepEqual(a.p, [0, 0]);
  assert.equal(a.room, market.base);
  assert.equal(a.built, 1500);
  assert.equal(a.fill, 1.5);
});

test("managers rebuild only with three times the cost and a 20-year payback", async () => {
  const { worthRebuild, rebuildCost } = await import("../right-of-way/market.mjs");
  const site = { spent: 100, opens: 0, months: 24 },
    month = 12 * 80,
    cost = rebuildCost(site);
  assert.equal(worthRebuild(site, month, 3 * cost - 1, 10), false);
  assert.equal(worthRebuild(site, month, 3 * cost + 1, 0.01), false);
  assert.equal(worthRebuild(site, month, 3 * cost + 1, 1), true);
});
