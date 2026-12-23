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
  assert.equal(old.cars, Math.round(old.trips / 1.6));
  // Rides count each boarding, like the agencies; trips count journeys.
  assert.ok(old.rides >= old.trips);
  const shares = Object.values(old.traffic);
  assert.ok(shares.length && shares.every((v) => v < 1 && v >= 0));
  const calmer = run(grid, { traffic: old.traffic });
  assert.ok(calmer.rides <= old.rides && calmer.rides > old.rides * 0.9);
  assert.equal(old.zoneTrips.length, data.zones.length);
});

// Cross lines whose stops sit 580 m apart, like two lines crossing without a shared station.
const near = [];
for (let k = 0; k < 4; k++) {
  const v = [],
    h = [];
  for (let t = -9000; t <= 9000; t += 1000) {
    v.push([-6000 + k * 4000, t]);
    h.push([t + 500, -6000 + k * 4000 + 300]);
  }
  near.push(bus(v), bus(h));
}
const swap = (key, value, fn) => {
  const old = change[key];
  change[key] = value;
  try {
    return fn();
  } finally {
    change[key] = old;
  }
};

test("riders walk between nearby stations of different lines when it is faster", () => {
  const apart = swap("reach", 400, () => run(near));
  assert.ok(apart.stats.every((s) => s.transfers === 0));
  assert.deepEqual(apart.walks, []);
  const walking = run(near);
  assert.ok(walking.rides > apart.rides * 1.1, walking.rides + " vs " + apart.rides);
  assert.ok(walking.stats.every((s) => s.transfers > 0));
  assert.ok(walking.walks.length > 0);
  for (const [ax, ay, bx, by, n] of walking.walks) {
    const d = Math.hypot(bx - ax, by - ay);
    assert.ok(d > change.apart && d <= change.reach, String(d));
    assert.ok(n >= 1);
    // Each walk joins a vertical line's stop and a horizontal line's stop.
    assert.ok(
      [ay, by].some((y) => (y + 6000) % 4000 === 300) &&
        [ax, bx].some((x) => (x + 6000) % 4000 === 0),
    );
  }
  const total = walking.walks.reduce((a, w) => a + w[4], 0);
  assert.ok(total > 0 && total <= walking.stats.reduce((a, s) => a + s.transfers, 0));
  // Walking judged by its time: at a crawl nobody walks and the lines act alone.
  const crawl = swap("pace", 1, () => run(near));
  assert.deepEqual(crawl.walks, []);
  assert.equal(crawl.rides, apart.rides);
});

test("a shared stop is a change, not a walk", () => {
  const r = run(grid);
  assert.ok(r.stats.every((s) => s.transfers > 0));
  assert.deepEqual(r.walks, []);
});
