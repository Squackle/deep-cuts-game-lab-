import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  forecast,
  census,
  quote,
  change,
  growth,
} from "../right-of-way/engine.mjs";
const load = (name) =>
  readFileSync(new URL("../right-of-way/" + name, import.meta.url));
const bytes = load("commutes.bin");
const data = census(
  JSON.parse(load("zones.json")),
  new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2),
);
const owned = ["-1,-1", "0,-1", "-1,0", "0,0"];
const run = (lines, extra = {}) =>
  forecast({ lines, sites: [], owned, ...extra }, data);
const bus = (points, fare = 1.25) => ({ mode: 0, fare, points });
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

test("riders change lines, so a connected grid beats its lines run alone", () => {
  const alone = grid.reduce((n, l) => n + run([l]).rides, 0);
  const together = run(grid);
  assert.ok(together.rides > alone * 1.2, together.rides + " vs " + alone);
  assert.ok(together.stats.every((s) => s.transfers > 0));
  const old = change.penalty;
  change.penalty = 1e6;
  try {
    assert.equal(run(grid).rides, run(grid).rides);
    assert.ok(run(grid).rides < together.rides);
  } finally {
    change.penalty = old;
  }
});

test("lines that never meet add up exactly, and a transfer pays only the fare difference", () => {
  const a = bus([
      [-4000, -6000],
      [-4000, 0],
      [-4000, 6000],
    ]),
    b = bus([
      [5000, -6000],
      [5000, 0],
      [5000, 6000],
    ]);
  assert.equal(run([a, b]).rides, run([a]).rides + run([b]).rides);
  const cross = bus([
    [-12000, 0],
    [-6000, 0],
    [6000, 0],
  ]);
  const both = run([grid[0], { ...cross, fare: 1.25 }]);
  const line = both.stats[1];
  assert.ok(line.transfers > 0);
  assert.ok(line.revenue < (line.rides * 22 * 1.25) / 1e6);
});

test("each stop slows the line, so closer stops are not always better", () => {
  const corridor = (spacing) => {
    const points = [];
    for (let y = -12000; y <= 10000; y += spacing) points.push([0, y]);
    return bus(points);
  };
  const [tight, medium, sparse] = [300, 1000, 4000].map(corridor);
  const qt = quote(tight, owned),
    qm = quote(medium, owned);
  assert.ok(qt.times.at(-1) > qm.times.at(-1) + 15);
  assert.ok(qt.expense > qm.expense);
  const rides = [tight, medium, sparse].map((l) => run([l]).rides);
  assert.ok(rides[1] > rides[0] && rides[1] > rides[2], rides.join());
});

test("riders switch to a new line over months and fewer cars ease traffic", () => {
  assert.ok(growth(0) <= 0.4 && growth(12) > 0.85 && growth(24) > 0.95);
  const fresh = run(
    grid.map((l) => ({ ...l, opened: 10 })),
    { month: 10 },
  );
  const old = run(grid, { month: 10 });
  assert.ok(fresh.rides < old.rides * 0.45);
  assert.ok(fresh.stats.every((s, i) => s.potential === old.stats[i].rides));
  assert.equal(fresh.settled, old.settled);
  assert.equal(old.cars, Math.round(old.rides / 1.6));
  const shares = Object.values(old.traffic);
  assert.ok(shares.length && shares.every((v) => v < 1 && v >= 0));
  const calmer = run(grid, { traffic: old.traffic });
  assert.ok(calmer.rides <= old.rides && calmer.rides > old.rides * 0.9);
  assert.equal(old.zoneTrips.length, data.zones.length);
});
