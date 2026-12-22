import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  behind,
  breaks,
  crowd,
  full,
  hourOf,
  profile,
  rush,
  shares,
  stall,
  update,
  visual,
} from "../right-of-way/rush.mjs";
import { census, forecast, modes, quote } from "../right-of-way/engine.mjs";
import { estimate } from "../right-of-way/fleet.mjs";

const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
const bus = { mode: 0, points: new Array(12).fill([0, 0]) };

test("the day's riders add up, with 65% at the rush hours", () => {
  assert.ok(near(profile.reduce((a, v) => a + v, 0), 1));
  assert.ok(near(profile.reduce((a, v, h) => a + (rush[h] ? v : 0), 0), 0.65));
  // An off-peak discount moves riders out of the rush, keeping the total.
  const sh = shares({ ...bus, offPeak: 0.5 });
  assert.ok(near(sh.reduce((a, v) => a + v, 0), 1));
  assert.ok(sh[2] < profile[2] && sh[6] > profile[6]);
});

test("a line is full where the old daily limit was, and more room with a discount", () => {
  const seats = modes[0][6],
    old = Math.round(((seats * 16 * 120) / 15) * 0.55);
  assert.ok(Math.abs(full(bus, seats, 15) - old) / old < 0.02);
  assert.ok(full({ ...bus, offPeak: 0.25 }, seats, 15) > full(bus, seats, 15));
  assert.equal(quote({ ...bus, points: [[0, 0], [3000, 0]] }, []).limit, full(bus, seats, 15));
});

test("crowding: all ride when quiet, a squeeze near full, the rush capped past it", () => {
  const seats = modes[0][6],
    top = full(bus, seats, 15);
  const quiet = crowd(bus, seats, 15, top * 0.5);
  assert.ok(near(quiet.rides, top * 0.5, 1e-6));
  assert.equal(quiet.late, 0);
  const at = crowd(bus, seats, 15, top);
  assert.ok(near(at.top, 1, 0.01));
  assert.ok(at.rides < top && at.rides > top * 0.95);
  assert.ok(at.late > 0);
  // Twice as many riders as fit at the rush: off-peak hours still have room,
  // so more ride than at full, but most of the extra are turned away.
  const over = crowd(bus, seats, 15, top * 2);
  assert.ok(over.rides > at.rides && over.rides < top * 2 * 0.85);
  // Running twice as often takes them all and nobody runs late.
  const more = crowd(bus, seats, 7.5, top * 2);
  assert.ok(more.rides > over.rides);
  assert.ok(more.late < over.late);
  assert.equal(over.fill.length, 16);
});

test("worn and overworked fleets break down more", () => {
  const fresh = breaks(2, 10, 1, 0.5),
    worn = breaks(2, 10, 0.5, 0.5),
    packed = breaks(2, 10, 1, 1.5);
  assert.ok(worn.n > fresh.n * 2 && packed.n > fresh.n);
  assert.ok(fresh.cost > 0 && fresh.late > 0);
});

test("lateness carries half into next month and fades when quiet", () => {
  const s = { lines: [{}, { late: 2 }] };
  update(s, { stats: [{ late: 3 }, { late: 0 }] });
  assert.equal(s.lines[0].late, 1.5);
  assert.equal(s.lines[1].late, 1);
  for (let i = 0; i < 8; i++) update(s, { stats: [{ late: 0 }, { late: 0 }] });
  assert.equal(s.lines[0].late, undefined);
  assert.equal(s.lines[1].late, undefined);
});

test("the fleet scaler sees rush hour crowding", () => {
  const seats = modes[0][6],
    top = full(bus, seats, 15),
    t = { demand: top * 1.5, rides: top, revenue: (top * 22 * 2) / 1e6, cycle: 60, limit: top };
  const at15 = estimate({ ...bus, fare: 2, every: 15 }, t, 15),
    at10 = estimate({ ...bus, fare: 2, every: 15 }, t, 10);
  assert.ok(at10.riders > at15.riders);
  assert.ok(near(at15.riders, crowd(bus, seats, 15, top * 1.5).rides, 1e-6));
});

test("the map's day runs 5:00 to 21:00 and breakdowns on it are rare and smooth", () => {
  assert.equal(hourOf(0).minutes, 300);
  assert.equal(hourOf(visual / 2).h, 8);
  assert.equal(hourOf(visual * 3 + 1).day, 3);
  let seen = 0;
  for (let d = 0; d < 400; d++) if (stall(0, d, 6, 1)) seen++;
  assert.ok(seen > 40 && seen < 160);
  for (let d = 0; d < 50; d++) assert.equal(stall(0, d, 6, 0), null);
  const st = [0, 10, 3];
  assert.equal(behind(st, 9), 0);
  assert.equal(behind(st, 11.5), 1.5);
  assert.equal(behind(st, 13), 3);
  assert.ok(near(behind(st, 16), 2));
  assert.equal(behind(st, 30), 0);
});

test("a forecast reports each line's rush, lateness and breakdowns", () => {
  const load = (n) => readFileSync(new URL("../right-of-way/" + n, import.meta.url));
  const bytes = load("commutes.bin");
  const data = census(
    JSON.parse(load("zones.json")),
    new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2),
  );
  const owned = [];
  for (let x = -30; x < 10; x++) for (let y = -10; y < 30; y++) owned.push(x + "," + y);
  const points = [];
  for (let t = -9000; t <= 9000; t += 900) points.push([0, t]);
  const line = { mode: 0, points, fare: 1, method: "road", opened: -100 },
    s = { lines: [line], sites: [], owned, month: 0 };
  const r = forecast(s, data),
    t = r.stats[0];
  assert.equal(t.rush.length, 16);
  assert.ok(t.top > 0 && t.breakdowns > 0 && t.repairs > 0);
  assert.ok(t.rides <= t.demand);
  // Running late slows trips and needs more vehicles.
  const late = forecast({ ...s, lines: [{ ...line, late: 5 }] }, data).stats[0];
  assert.ok(late.times.at(-1) > t.times.at(-1) + 4.9);
  assert.ok(late.fleet >= t.fleet && late.expense >= t.expense - 1e-9);
});
