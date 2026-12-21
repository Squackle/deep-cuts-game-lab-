import test from "node:test";
import assert from "node:assert/strict";
import {
  areas,
  condition,
  cycle,
  fit,
  market,
  refitCost,
  rentRoll,
  siteMarkets,
} from "../right-of-way/market.mjs";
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
  assert.ok(Math.abs(m[0].used - 4000 / list[0].room) < 1e-3);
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
