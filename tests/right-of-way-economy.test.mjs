import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { census, forecast, modes, quote } from "../right-of-way/engine.mjs";
import {
  borrow,
  credit,
  headways,
  repay,
  rideGrant,
  rules,
  saleValue,
  settle,
  uplift,
} from "../right-of-way/economy.mjs";
import { income } from "../right-of-way/operations.mjs";
import { checkGoals } from "../right-of-way/goals.mjs";

const load = (name) =>
  readFileSync(new URL("../right-of-way/" + name, import.meta.url));
const bytes = load("commutes.bin");
const data = census(
  JSON.parse(load("zones.json")),
  new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2),
);
const owned = [];
for (let x = -30; x < 10; x++)
  for (let y = -10; y < 30; y++) owned.push(x + "," + y);
const run = (lines, extra = {}) =>
  forecast({ lines, sites: [], owned, cash: 850, ...extra }, data);
// North Lamar style bus, stops about 1 km apart.
const bus = (fare) => ({
  mode: 0,
  fare,
  method: "road",
  points: [
    [0, 800],
    [0, -300],
    [600, -1300],
    [1250, -2250],
    [900, -3600],
    [600, -5000],
    [800, -7000],
    [1000, -9000],
    [1400, -11600],
    [1750, -14250],
  ],
});
const operating = (r) => r.net - r.build;
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

test("no lines earns nothing, so waiting does not pay", () => {
  const r = run([]);
  assert.equal(r.grant, 0);
  assert.equal(r.net, 0);
});

test("free fares lose the ride grant and earn less than a sensible fare", () => {
  const free = run([bus(0)]),
    priced = run([bus(2.5)]);
  assert.equal(free.grant, 0);
  assert.ok(free.rides > priced.rides);
  assert.ok(operating(priced) > operating(free) + 0.2);
  // Fares far above the target lose riders and money again.
  assert.ok(operating(run([bus(10)])) < operating(priced));
  assert.ok(priced.stats[0].recovery > free.stats[0].recovery);
});

test("the ride grant follows the fare a ride pays, up to $15", () => {
  // $ per ride at an average fare: 1,000,000 rides a month earn $M = $ a ride.
  const each = (fare) => rideGrant(1e6, fare);
  assert.equal(each(0), 0);
  assert.equal(rideGrant(0, 0), 0);
  close(each(0.5), 3.5);
  close(each(1), 7);
  close(each(2), 10);
  close(each(3), 13);
  close(each(4), rules.rideGrant);
  close(each(30), rules.rideGrant);
});

// Regional rail from Buda to downtown, stops about 4 km apart (as in
// scripts/right-of-way-grant-sim.mjs).
const regional = (fare, more = {}) => ({
  mode: 3,
  fare,
  method: "surface",
  opened: 0,
  points: [
    [6200, -26700],
    [6750, -23750],
    [3750, -21000],
    [750, -18250],
    [1750, -14250],
    [1170, -9500],
    [580, -4750],
    [0, 0],
  ],
  ...more,
});
test("fares matter: free loses money, the grant tops a fare up to the running costs, and no further", () => {
  const go = (l) => run([l], { month: 120 }),
    at = (l) => operating(go(l));
  // Free earns no grant and loses the running costs.
  assert.ok(at(regional(2)) > at(regional(0)) + 1);
  // $2 and $4: the grant makes up the rest of the running costs, never more,
  // so the line breaks even either way; the dearer fare needs less grant.
  const two = go(regional(2)).stats[0],
    four = go(regional(4)).stats[0];
  for (const t of [two, four]) assert.ok(t.revenue + t.grant <= t.expense + 1e-9);
  assert.ok(four.grant < two.grant && two.rides > four.rides);
  // Only fares above the running costs earn money.
  assert.ok(at(regional(8)) > at(regional(4)));
  // By distance: a rate far too high loses riders.
  const km = (rate) => go(regional(3, { fareKind: "km", perKm: rate })).stats[0].rides;
  assert.ok(km(0.5) < km(0.05));
});

test("build grants repay part of a line per ride and stop at the cap", () => {
  const l = { ...bus(2.5), cost: 20 };
  const r = run([l]);
  assert.ok(r.build > 0 && r.build <= 12);
  const done = run([{ ...l, granted: 12 }]);
  assert.equal(done.build, 0);
});

test("cash below zero costs interest, pauses work and then cuts service", () => {
  const s = { cash: 5, lines: [bus(2.5)], sites: [], owned, month: 0 };
  let r = { net: -10, interest: 0, build: 0, stats: [{}] };
  assert.match(settle(s, r).join(), /below zero/);
  assert.ok(forecast(s, data).interest > 0);
  settle(s, r);
  assert.match(settle(s, r).join(), /service cut/);
  assert.equal(s.cut, true);
  const cut = forecast(s, data);
  const full = forecast({ ...s, cut: false }, data);
  assert.ok(cut.rides < full.rides && cut.ops < full.ops);
  r = { net: 100, interest: 0, build: 0, stats: [{}] };
  assert.match(settle(s, r).join(), /full service/);
  assert.equal(s.cut, false);
});

test("warns before cash runs out", () => {
  const s = { cash: 20, lines: [], debt: 0 };
  const notes = settle(s, { net: -5, stats: [] });
  assert.match(notes.join(), /runs out in about 3 months/);
  assert.equal(settle(s, { net: -5, stats: [] }).length, 0);
});

test("borrowing has a limit, costs interest and can be repaid", () => {
  const s = { cash: 0, debt: 0 };
  const r = { net: 1, interest: 0, build: 0 };
  assert.equal(credit(s, r), rules.baseCredit + rules.creditMonths);
  assert.equal(borrow(s, r), rules.loanStep);
  assert.equal(s.cash, rules.loanStep);
  while (borrow(s, r));
  assert.equal(credit(s, r), 0);
  const owed = forecast({ ...s, lines: [], sites: [], owned }, data).interest;
  assert.ok(Math.abs(owed - s.debt * rules.loanRate) < 1e-9);
  repay(s, 50);
  assert.equal(s.debt, rules.baseCredit + rules.creditMonths - 50);
});

test("land near a station gains value over two years", () => {
  const line = { mode: 2, opened: 10, points: [[0, 0]] };
  assert.equal(uplift([200, 0], [line], 10), 1);
  const year = uplift([200, 0], [line], 22),
    two = uplift([200, 0], [line], 40);
  assert.ok(year > 1.15 && year < two);
  assert.ok(Math.abs(two - 1 - rules.premium[2]) < 1e-9);
  assert.ok(uplift([700, 0], [line], 40) < two);
  assert.equal(uplift([2000, 0], [line], 40), 1);
  // Older saves without opening dates count as mature.
  assert.equal(uplift([200, 0], [{ ...line, opened: undefined }], 0), two);
  const site = { p: [200, 0], phase: "open", rent: 0.4, occupancy: 1, spent: 100, land: 5 };
  assert.ok(
    saleValue(site, income, [line], 40) > saleValue(site, income, [], 40) * 1.3,
  );
  const sites = [site];
  const before = forecast({ lines: [line], sites, owned, month: 10 }, data).rent;
  const after = forecast({ lines: [line], sites, owned, month: 40 }, data).rent;
  assert.ok(after > before * 1.3);
});

test("intercity trips fill an Austin–San Antonio fast train", () => {
  const fast = {
    mode: 4,
    fare: 25,
    method: "surface",
    points: [
      [0, 0],
      [-36700, 62700],
      [-72200, 93500],
    ],
  };
  const r = run([fast]);
  assert.ok(r.rides > 5000, "rides " + r.rides);
  assert.ok(r.stats[0].intercity > 5000);
  assert.ok(r.farebox > r.ops);
  // Austin to Round Rock is a commute, already in the Census data.
  const regional = {
    mode: 3,
    fare: 6,
    method: "surface",
    points: [
      [6200, -26700],
      [0, 0],
    ],
  };
  assert.ok(!run([regional]).stats[0].intercity);
  // About $39M/km at high-wage European prices, nearly three times that at
  // US prices today.
  const q = quote(fast, owned);
  assert.ok(q.cost > 4000, "cost " + q.cost);
  assert.ok(q.us > 2.5 * q.cost, "US today " + q.us);
});

test("ride milestones from 10,000 need fares covering the US average 17% of running costs", () => {
  assert.equal(rules.recovery, 0.17);
  const s = { cash: 0, lines: [], sites: [], owned, stations: [], month: 0 };
  checkGoals(s, { rides: 12000, farebox: 0, ops: 4 });
  assert.equal(s.cash, 15 + 30 + 60);
  assert.ok(!s.bonus);
  checkGoals(s, { rides: 12000, farebox: 0.6, ops: 4 });
  assert.ok(!s.bonus, "15% is short");
  checkGoals(s, { rides: 12000, farebox: 0.7, ops: 4 });
  assert.equal(s.cash, 105 + 500);
  assert.ok(s.bonus);
});

test("intercity waits use the same headways as the engine", () => {
  assert.deepEqual(headways, modes.map((m) => m[4]));
});
