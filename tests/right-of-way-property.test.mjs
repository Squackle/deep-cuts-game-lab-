import test from "node:test";
import assert from "node:assert/strict";
import {
  investments,
  underwriting,
  funding,
  parkingPrices,
} from "../right-of-way/property.mjs";
import { rentRoll } from "../right-of-way/market.mjs";
import { advance, parking } from "../right-of-way/operations.mjs";

const site = () => ({
  p: [0, 0],
  phase: "open",
  plan: { use: 0 },
  homes: 25,
  occupancy: 1,
  price: 1,
  rent: 0.02,
  spent: 5,
  cost: 1,
  clear: 0.5,
  opens: 0,
  land: 0.8,
});

test("retrofit raises assessed cost, cuts upkeep and cannot be purchased twice", () => {
  const v = site(),
    before = rentRoll(v),
    [choice] = investments(v);
  Object.assign(v, choice.patch);
  const after = rentRoll(v);
  assert.equal(v.spent, 5 + choice.cost);
  assert.equal(after.upkeep, before.upkeep * 0.75);
  assert.ok(after.tax > before.tax);
  assert.equal(investments(v).length, 1);
});

test("workforce rent stays at 70% on the guaranteed fifth even at premium rates", () => {
  const v = site(),
    base = rentRoll(v).gross;
  Object.assign(v, investments(v)[1].patch, { price: 1.2 });
  assert.ok(
    Math.abs(rentRoll(v).gross / base - (0.8 * 1.2 + 0.2 * 0.7)) < 1e-10,
  );
  for (let i = 0; i < 36; i++) advance(v, true, 0);
  assert.equal(v.occupancy, 0.2);
  assert.ok(Math.abs(rentRoll(v).gross / base - 0.14) < 1e-10);
});

test("shared permits reserve capacity and never double count workers or rides", () => {
  const a = { p: [0, 0], spaces: 90, shared: true, phase: "open" };
  const b = { ...a },
    workplace = { ...site(), jobs: 200 };
  const stats = [{ limit: 500, rides: 0 }];
  const lots = parking(
    [a, b, workplace, { ...workplace, p: [410, 0] }],
    [{ points: [[0, 0]], fare: 1.25 }],
    stats,
  );
  assert.equal(lots.get(a).permits, 30);
  assert.equal(lots.get(b).permits, 10);
  assert.equal(lots.get(a).net, (30 * 60 - 90 * 6) / 1e6);
  assert.equal(stats[0].rides, 2 * (lots.get(a).cars + lots.get(b).cars));
  assert.ok(
    parking(
      [{ ...a, shared: false }],
      [{ points: [[0, 0]], fare: 1.25 }],
      [{ limit: 500, rides: 0 }],
    )
      .values()
      .next().value.cars > lots.get(a).cars,
  );
});

test("cash flow projection reflects station maturity, wear and management without mutating a save", () => {
  const v = site(),
    state = {
      month: 0,
      manager: true,
      lines: [{ mode: 2, points: [[0, 0]], opened: 0 }],
    };
  const before = structuredClone(v);
  const a = underwriting(v, state);
  assert.equal(a.basis, 6.5);
  assert.equal(a.premium, 1);
  assert.equal(a.mature, 1.4);
  assert.equal(a.net, rentRoll(v).net - rentRoll(v).gross * 0.06);
  assert.ok(a.flows[1] > a.flows[0] && a.flows[2] < 3 * a.flows[1]);
  assert.deepEqual(v, before);
});

test("leaseback removes land, charges across rebuilds and lowers resale", () => {
  for (const spaces of [0, 100]) {
    const v = { ...site(), spaces };
    const state = { month: 12, lines: [] };
    const before = underwriting(v, state);
    const [lease] = funding(v, 1);
    Object.assign(v, lease.patch);
    const after = underwriting(v, state);
    assert.ok(lease.credit > 0 && after.exit + lease.credit < before.exit);
    assert.ok(before.net > after.net);
    assert.equal(funding(v, 1).length, 0);
    v.phase = "building";
    assert.equal(rentRoll(v).net, -v.groundRent);
  }
});

test("station grant needs value growth and reserved homes and pays once", () => {
  const v = { ...site(), workforce: true };
  assert.equal(funding(v, 1).length, 1);
  const [lease, grant] = funding(v, 1.4);
  assert.equal(grant.credit, 0.075);
  Object.assign(v, lease.patch);
  assert.equal(funding(v, 1.4)[0].credit, grant.credit);
  Object.assign(v, grant.patch);
  assert.deepEqual(funding(v, 1.4), []);
});

test("parking price trials preserve permits and do not mutate current fee", () => {
  const v = { ...site(), spaces: 300, fee: 1 };
  const lot = { line: 0, permits: 100 };
  const line = { points: [[0, 0]], fare: 1.25 };
  const prices = parkingPrices(v, lot, [line]);
  assert.ok(prices[0].cars > prices[2].cars);
  assert.equal(prices[0].receipts, 0);
  assert.equal(v.fee, 1);
  assert.deepEqual(parkingPrices(v, lot, []), []);
});
