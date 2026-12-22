import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { census, forecast, modes, quote } from "../right-of-way/engine.mjs";
import { adjust, capacity, every, hourly, plan, range, seats, standard, vehicles } from "../right-of-way/fleet.mjs";
import { nameAll } from "../right-of-way/stations.mjs";

const load = (name) => readFileSync(new URL("../right-of-way/" + name, import.meta.url));
const bytes = load("commutes.bin");
const data = census(
  JSON.parse(load("zones.json")),
  new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2),
);
const owned = ["-1,-1", "0,-1", "-1,0", "0,0"];
const bus = (points, fare = 1.25, extra = {}) => ({ mode: 0, fare, points, ...extra });
const grid = [];
for (let k = 0; k < 4; k++) {
  const v = [],
    h = [];
  for (let t = -9000; t <= 9000; t += 1000) {
    v.push([-6000 + k * 4000, t]);
    h.push([t, -6000 + k * 4000]);
  }
  grid.push(bus(v), bus(h));
}

test("fleet tables match the engine's modes", () => {
  modes.forEach((m, i) => {
    assert.equal(standard[i], m[4]);
    assert.equal(hourly[i], m[5]);
    assert.equal(seats[i], m[6]);
    assert.ok(range[i][0] < standard[i] && standard[i] < range[i][1]);
  });
});

test("lines from older saves run the standard fleet, costs and capacity", () => {
  const l = bus(grid[0].points);
  const q = quote(l, owned);
  const [, , , , interval, hour, cap] = modes[0];
  const fleet = Math.ceil((2 * q.times.at(-1) + 10) / interval);
  assert.equal(q.every, 15);
  assert.equal(q.fleet, fleet);
  assert.equal(q.expense, (fleet * hour * 16 * 30) / 1e6);
  // Full now means the busiest rush hour is full (rush.mjs): within 1% of the
  // old daily limit at standard service.
  assert.ok(Math.abs(q.limit - Math.round(((cap * 16 * 120) / interval) * 0.55)) / q.limit < 0.01);
  assert.ok(Math.abs(q.limit - capacity(0, 15)) / q.limit < 0.01);
});

test("more vehicles cost more to run, carry more and win riders; build cost stays", () => {
  const slow = quote(bus(grid[0].points), owned),
    fast = quote(bus(grid[0].points, 1.25, { every: 5 }), owned);
  assert.equal(fast.cost, slow.cost, "buying the line buys the standard fleet");
  assert.ok(fast.fleet > slow.fleet && fast.expense > slow.expense);
  assert.ok(fast.limit > slow.limit);
  const a = forecast({ lines: grid, sites: [], owned }, data),
    b = forecast({ lines: grid.map((l) => ({ ...l, every: 5 })), sites: [], owned }, data);
  assert.ok(b.rides > a.rides * 1.1, b.rides + " vs " + a.rides);
  assert.ok(b.ops > a.ops * 2);
  // Minutes outside a mode's range are clamped.
  assert.equal(every({ mode: 0, every: 0.5 }), range[0][0]);
  assert.equal(every({ mode: 0, every: 500 }), range[0][1]);
});

test("the scaler adds vehicles to a full line and thins an empty, losing one", () => {
  const l = bus(grid[0].points, 2);
  const t = quote(l, owned);
  // Twice as many riders want to travel as fit.
  const full = { ...t, demand: t.limit * 2, rides: t.limit, revenue: (t.limit * 22 * 2) / 1e6 };
  assert.ok(plan(l, full) < 15, "full line gets more vehicles");
  // A handful of riders on a line that costs far more than it earns.
  const empty = { ...t, demand: 50, rides: 50, revenue: (50 * 22 * 2) / 1e6 };
  const next = plan(l, empty);
  assert.ok(next > 15 && next <= range[0][1], "empty line gets fewer vehicles: " + next);
  assert.ok(vehicles(t.cycle, next) < t.fleet);
  // A steady line stays as it is.
  const steady = { ...t, demand: t.limit * 0.7, rides: t.limit * 0.7, revenue: (t.limit * 0.7 * 22 * 2) / 1e6 };
  const kept = plan(l, steady);
  assert.ok(Math.abs(vehicles(t.cycle, kept) - t.fleet) <= Math.ceil(t.fleet * 0.5));
});

test("a month of scaling changes only lines that gain", () => {
  const s = { cash: 100, lines: grid.map((l) => ({ ...l, points: l.points })), sites: [], owned };
  const r = forecast(s, data);
  const changed = adjust(s, r);
  for (const c of changed) {
    assert.ok(Number.isFinite(c.line.every));
    assert.notEqual(c.added, 0);
  }
  const again = forecast(s, data);
  assert.equal(again.stats.length, grid.length);
});

test("station numbers: on and off add up to the line rides, changes at shared stops", () => {
  const plain = forecast({ lines: grid, sites: [], owned }, data);
  assert.equal(plain.stations, null, "previews skip station numbers");
  const r = forecast({ lines: grid, sites: [], owned, detail: true }, data);
  const on = r.stations.reduce((a, st) => a + st.on, 0),
    off = r.stations.reduce((a, st) => a + st.off, 0),
    rides = r.stats.reduce((a, t) => a + t.rides, 0);
  assert.ok(Math.abs(on - rides) / rides < 0.02, on + " vs " + rides);
  assert.ok(Math.abs(on - off) <= r.stations.length);
  const shared = r.stations.filter((st) => st.lines.length > 1);
  assert.equal(shared.length, 16, "4 × 4 crossings");
  assert.ok(shared.every((st) => st.change > 0));
  assert.ok(r.stations.filter((st) => st.lines.length === 1).every((st) => st.change === 0));
  for (const st of r.stations) {
    assert.ok(st.full >= 0 && st.full <= 1.01);
    assert.equal(st.wait, 7.5);
  }
  // Station numbers don't change the forecast itself.
  assert.equal(r.rides, plain.rides);
  assert.equal(r.net, plain.net);
});

test("stations get place names, numbered when they share one", () => {
  const names = nameAll([{ p: [0, -300] }, { p: [0, -500] }, { p: [500, -2050] }]);
  assert.equal(names.get("0,-300"), "Downtown");
  assert.equal(names.get("0,-500"), "Downtown 2");
  assert.equal(names.get("500,-2050"), "UT Austin");
});
