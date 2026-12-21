import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { census, forecast, modes, quote } from "../right-of-way/engine.mjs";
import {
  borrow,
  credit,
  headways,
  repay,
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
  assert.ok(quote(fast, owned).cost > 5000);
});

test("ride milestones from 10,000 need fares covering a quarter of running costs", () => {
  const s = { cash: 0, lines: [], sites: [], owned, stations: [], month: 0 };
  checkGoals(s, { rides: 12000, farebox: 0, ops: 4 });
  assert.equal(s.cash, 15 + 30 + 60);
  assert.ok(!s.bonus);
  checkGoals(s, { rides: 12000, farebox: 1, ops: 4 });
  assert.equal(s.cash, 105 + 500);
  assert.ok(s.bonus);
});

test("intercity waits use the same headways as the engine", () => {
  assert.deepEqual(headways, modes.map((m) => m[4]));
});
