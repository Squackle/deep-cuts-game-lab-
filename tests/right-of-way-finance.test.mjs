import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { census, forecast } from "../right-of-way/engine.mjs";
import { rules } from "../right-of-way/economy.mjs";
import {
  bestFares,
  books,
  breakdown,
  chart,
  fareCurve,
  fareTrials,
  fares,
  keep,
  migrateFares,
  record,
  runway,
  scaleFares,
  snapshot,
  spark,
  stepFare,
  totals,
  withFare,
} from "../right-of-way/finance.mjs";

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
const north = {
  id: 1,
  mode: 0,
  fare: 2.5,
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
  ],
};
// A crosstown bus that meets the north line downtown.
const cross = {
  id: 2,
  mode: 0,
  fare: 1.25,
  method: "road",
  points: [
    [-4000, 200],
    [-2000, 400],
    [0, 600],
    [2000, 900],
    [4000, 1200],
  ],
};
// Far away, sharing no riders with the north line.
const south = {
  id: 3,
  mode: 0,
  fare: 1.25,
  method: "road",
  points: [
    [-30000, 60000],
    [-31000, 62000],
    [-32000, 64000],
    [-33000, 66000],
  ],
};
const close = (a, b, eps = 1e-6) =>
  assert.ok(Math.abs(a - b) < eps, a + " ≈ " + b);

test("older saves get a fare for every line and an empty ledger", () => {
  const s = migrateFares({
    lines: [{ mode: 3 }, { mode: 0, fare: 3 }, { mode: 4, fare: NaN }],
  });
  assert.deepEqual(
    s.lines.map((l) => l.fare),
    [fares[3], 3, fares[4]],
  );
  assert.deepEqual(s.ledger, []);
  const kept = migrateFares({ lines: [], ledger: [{ m: 1 }] });
  assert.equal(kept.ledger.length, 1);
});

test("fare steps snap to the mode's step and stay between $0 and $250", () => {
  assert.equal(stepFare({ mode: 0, fare: 1.25 }, 1), 1.5);
  assert.equal(stepFare({ mode: 0, fare: 1.3 }, 1), 1.5);
  assert.equal(stepFare({ mode: 0, fare: 1.3 }, -1), 1.25);
  assert.equal(stepFare({ mode: 0, fare: 0 }, -1), 0);
  assert.equal(stepFare({ mode: 4, fare: 25 }, 1), 27.5);
  assert.equal(stepFare({ mode: 4, fare: 250 }, 1), 250);
  const lines = [{ fare: 2 }, { fare: 25 }];
  scaleFares(lines, 1.1);
  assert.deepEqual(
    lines.map((l) => l.fare),
    [2.2, 27.5],
  );
});

test("line accounts add up to the network ledger", () => {
  const lines = [north, cross, south],
    r = run(lines);
  const acc = books(lines, r.stats);
  close(
    acc.reduce((t, b) => t + b.revenue, 0),
    r.farebox,
  );
  close(
    acc.reduce((t, b) => t + b.expense, 0),
    r.ops,
  );
  close(
    acc.reduce((t, b) => t + b.grant + b.build, 0),
    r.grant + r.build,
  );
  for (const b of acc) {
    close(b.profit, b.revenue + b.grant + b.build - b.expense);
    if (b.rides) close(b.paid, (b.revenue * 1e6) / (b.rides * 22));
  }
  const f = breakdown(r);
  close(f.totalIn - f.totalOut, r.net);
  assert.ok(f.income.every(([, , v]) => v > 0));
});

test("each line's fare shapes its own riders and grant, and transfers pay the difference", () => {
  const base = run([north, cross, south]);
  // Dearer north line: fewer north riders, more north fare per ride.
  const dear = run(withFare([north, cross, south], 0, 4));
  assert.ok(dear.stats[0].rides < base.stats[0].rides);
  // The far line shares no riders, so its books do not move.
  close(dear.stats[2].rides, base.stats[2].rides, 1e-9);
  close(dear.stats[2].revenue, base.stats[2].revenue, 1e-9);
  // A free line earns no ride grant while the others keep theirs.
  const free = run(withFare([north, cross, south], 2, 0));
  assert.equal(free.stats[2].grant, 0);
  assert.ok(free.stats[0].grant > 0);
  // Riders changing from the cheaper crosstown bus pay only the difference
  // on the north line, so it collects less than full fare per ride.
  const acc = books([north, cross, south], base.stats);
  if (base.stats[0].transfers > 0) assert.ok(acc[0].paid < north.fare);
  else assert.ok(Math.abs(acc[0].paid - north.fare) < 1e-6);
});

test("the ledger keeps ten years and one entry per month", () => {
  const s = { lines: [north], cash: 100, debt: 50, month: 1, ledger: [] };
  const r = run(s.lines);
  const e = record(s, r);
  assert.equal(e.m, 0);
  assert.equal(e.cash, 100);
  assert.equal(e.debt, 50);
  close(e.net, r.net, 1e-3);
  assert.ok(Object.hasOwn(e.pl, "1"));
  record(s, r);
  assert.equal(s.ledger.length, 1, "same month replaces");
  const big = { ...s, ledger: [] };
  for (let m = 1; m < 200; m++) ((big.month = m), record(big, r));
  assert.equal(big.ledger.length, keep);
  assert.equal(big.ledger.at(-1).m, 198);
  const t = totals(big.ledger, 12);
  assert.equal(t.months, 12);
  close(t.net, 12 * e.net, 1e-6);
  // Kept small: well under 1 KB a month for a few lines.
  assert.ok(JSON.stringify(snapshot(s, r)).length < 400);
});

test("runway counts months of cash only while losing money", () => {
  assert.equal(runway(100, 5), Infinity);
  assert.equal(runway(100, -10), 10);
  assert.equal(runway(-5, -10), 0);
});

test("charts draw from the ledger", () => {
  const e = (m, net) => ({
    m,
    f: 2,
    g: 1,
    b: 0,
    rent: 0,
    fee: 0,
    park: -0.1,
    ops: 3 - net,
    i: 0,
    net,
    cash: 100 + m,
    debt: m ? 100 : 0,
    rides: 1000 * m,
    pl: { 1: net },
  });
  assert.equal(chart([e(0, 1)]), "");
  const ledger = [e(0, -1), e(1, 0.5), e(2, 1)];
  for (const view of ["net", "cash", "rides"]) {
    const svg = chart(ledger, { view });
    assert.match(svg, /^<svg class="chart"/);
    assert.match(svg, /<polyline/);
    assert.ok(!/NaN|undefined/.test(svg));
  }
  assert.match(chart(ledger, { view: "net" }), /class="in"/);
  assert.match(chart(ledger, { view: "cash" }), /class="debt"/);
  assert.match(chart(ledger), /Jan 26/);
  assert.match(spark(ledger, 1), /class="up"/);
  assert.equal(spark(ledger, 9), "");
});

test("a fare test tries free to dear fares and picks most money and most riders", () => {
  const trials = fareTrials({ mode: 0, fare: 1.3 });
  assert.equal(trials[0], 0);
  assert.ok(trials.includes(1.3));
  assert.deepEqual(
    trials,
    [...trials].sort((a, b) => a - b),
  );
  const lines = [north];
  const points = fareTrials(north).map((fare) => {
    const r = run(withFare(lines, 0, fare));
    return { fare, net: r.net, rides: r.rides, recovery: r.stats[0].recovery };
  });
  const best = bestFares(points);
  // Free fares carry the most riders but no grant, so they never win money.
  assert.ok(best.money.fare > 0);
  assert.ok(best.riders.recovery >= rules.recovery);
  assert.ok(points[0].rides >= best.riders.rides);
  const svg = fareCurve(points, north.fare, best);
  assert.match(svg, /circle class="money"/);
  assert.ok(!/NaN/.test(svg));
  assert.deepEqual(bestFares([]), {});
  assert.equal(
    bestFares([{ fare: 0, net: 1, rides: 5, recovery: 0 }]).riders,
    null,
  );
});
