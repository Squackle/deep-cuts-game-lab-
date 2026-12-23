import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { census, forecast, quote } from "../right-of-way/engine.mjs";
import { books, migrateFares } from "../right-of-way/finance.mjs";
import { capacity, estimate } from "../right-of-way/fleet.mjs";
import { outlook } from "../right-of-way/outlook.mjs";
import {
  kindOf,
  knob,
  ladder,
  mult,
  nextOff,
  offPeak,
  price,
  relief,
  setKind,
  stepRate,
  zoneOf,
  zoneSpan,
} from "../right-of-way/fares.mjs";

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
const run = (lines) => forecast({ lines, sites: [], owned, cash: 850 }, data);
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
// Austin to San Antonio: long trips and intercity riders.
const regional = {
  id: 2,
  mode: 3,
  fare: 6,
  method: "surface",
  points: [
    [-10, -300],
    [-9400, 20200],
    [-19200, 42500],
    [-36700, 62700],
    [-72200, 93500],
  ],
};

test("old saves load as flat fares with no off-peak discount", () => {
  const s = migrateFares({ lines: [{ mode: 0, fare: 2 }, { mode: 3 }] });
  for (const l of s.lines) {
    assert.equal(l.fareKind, "flat");
    assert.equal(l.offPeak, 0);
  }
  assert.equal(kindOf({}), "flat");
  assert.equal(kindOf({ fareKind: "bogus" }), "flat");
  // A save written before fare types forecasts exactly as an explicit flat one.
  const old = run([north, regional]),
    flat = run([
      { ...north, fareKind: "flat", offPeak: 0 },
      { ...regional, fareKind: "flat", offPeak: 0 },
    ]);
  assert.equal(flat.rides, old.rides);
  assert.equal(flat.farebox, old.farebox);
  assert.equal(flat.net, old.net);
});

test("distance fares add a rate per km along the track", () => {
  const l = { ...north, fareKind: "km", fare: 1, perKm: 0.5 };
  const L = ladder(l);
  assert.equal(L[0], 0);
  assert.ok(Math.abs(L[1] - 0.55) < 1e-9);
  for (let i = 1; i < L.length; i++) assert.ok(L[i] > L[i - 1]);
  assert.equal(price(l, 0, 1), 1.55);
  assert.equal(price(l, 1, 0), 1.55);
  assert.ok(price(l, 0, 7) > price(l, 0, 3));
  // Bent track counts its full length.
  const bent = { ...l, points: [[0, 0], [0, 2000]], legs: [[[0, 0], [1000, 1000], [0, 2000]]] };
  assert.ok(Math.abs(ladder(bent)[1] - 0.5 * 2 * Math.SQRT2) < 1e-9);
});

test("zone fares count ring edges crossed around each downtown", () => {
  assert.equal(zoneOf([-10, -300]), 1);
  assert.equal(zoneOf([-10, 6000]), 2);
  assert.equal(zoneOf([-72200, 93500]), 1);
  const l = { ...regional, fareKind: "zone", fare: 2, perZone: 1 };
  const L = ladder(l);
  // Out of Austin's rings and back in to San Antonio's.
  assert.ok(L.at(-1) >= 15);
  assert.deepEqual(zoneSpan(l), [1, 8]);
  assert.equal(price(l, 0, 0), 2);
});

test("switching type keeps a sensible price and the rate steps", () => {
  const l = { ...north, fare: 2.5 };
  setKind(l, "km", 0.25);
  assert.equal(l.fareKind, "km");
  assert.equal(l.fare, 1.25);
  assert.equal(l.perKm, 0.1);
  assert.equal(stepRate(l, 1), 0.11);
  assert.equal(knob(l).key, "perKm");
  assert.ok(knob(l).trials.includes(0.1));
  setKind(l, "flat", 0.25);
  assert.equal(l.fare, 2.5);
  assert.equal(knob(l), null);
  assert.equal(nextOff({ offPeak: 0 }), offPeak.steps[1]);
  assert.equal(nextOff({ offPeak: 0.5 }), 0);
});

test("riders weigh distance fares: dearer long trips lose riders, short trips gain", () => {
  const flat = run([north, regional]);
  const cheap = run([north, { ...regional, fareKind: "km", fare: 3, perKm: 0.05 }]);
  const dear = run([north, { ...regional, fareKind: "km", fare: 3, perKm: 0.3 }]);
  assert.ok(dear.stats[1].rides < cheap.stats[1].rides);
  // What riders pay follows the rate, and the books add up.
  const a = books([north, regional], cheap.stats)[1],
    b = books([north, regional], dear.stats)[1];
  assert.ok(b.paid > a.paid);
  assert.ok(a.paid > 3);
  // A short-trip bus on a cheap distance fare pays less per ride than flat.
  const bus = run([{ ...north, fareKind: "km", fare: 0.5, perKm: 0.1 }, regional]);
  const bf = books([north, regional], bus.stats)[0],
    ff = books([north, regional], flat.stats)[0];
  assert.ok(bf.paid < ff.paid);
  assert.ok(bus.stats[0].rides > flat.stats[0].rides);
});

test("zone fares charge for the rings ridden", () => {
  const z = run([north, { ...regional, fareKind: "zone", fare: 3, perZone: 0.5 }]);
  const acc = books([north, regional], z.stats)[1];
  assert.ok(acc.paid > 3);
  assert.ok(z.stats[1].revenue > 0);
});

test("off-peak discounts bring riders and room, at a lower average fare", () => {
  const off = { ...regional, offPeak: 0.25 };
  assert.ok(mult(off) < 1 && mult(off) > 0.75);
  assert.ok(relief(off) > 1);
  assert.equal(relief(regional), 1);
  assert.ok(quote(off, owned).limit > quote(regional, owned).limit);
  const base = run([north, regional]),
    cut = run([north, off]);
  assert.ok(cut.stats[1].rides > base.stats[1].rides);
  const p0 = books([north, regional], base.stats)[1].paid,
    p1 = books([north, off], cut.stats)[1].paid;
  assert.ok(p1 < p0);
  // The vehicle scaler sees the extra room too.
  const t = { ...cut.stats[1], demand: 1e9 };
  const e = estimate(off, t, 30);
  assert.ok(e.riders > capacity(3, 30));
});

test("the profit preview and the 17% fare share read the new fares", () => {
  const lines = (r) => [north, { ...regional, fareKind: "km", fare: 3, perKm: r }];
  const lo = run(lines(0.02)),
    hi = run(lines(0.15));
  assert.notEqual(lo.farebox, hi.farebox);
  const view = (r, l) =>
    outlook({ line: { ...l, cost: 900, granted: 0 }, t: r.stats[1], spend: 900, months: 12 });
  assert.notEqual(view(lo, lines(0.02)[1]).fares, view(hi, lines(0.15)[1]).fares);
  // farebox / ops is what the padlock checks.
  assert.ok(hi.farebox / hi.ops !== lo.farebox / lo.ops);
});

test("share links carry the fare type, rate and off-peak discount", async () => {
  const { decode, encode, pack, unpack } = await import("../right-of-way/share.mjs");
  const results = { rides: 0, net: 0, stats: [] };
  const lines = [
    { ...north, fareKind: "km", fare: 1.25, perKm: 0.12, offPeak: 0.25 },
    { ...regional, kinds: ["surface", "deep", "surface", "surface"], fareKind: "zone", fare: 3, perZone: 0.5 },
    { ...regional, id: 3 },
  ];
  const got = await decode(await encode(pack({ month: 5, lines, stations: [] }, results)));
  assert.equal(got.lines[0].fareKind, "km");
  assert.equal(got.lines[0].perKm, 0.12);
  assert.equal(got.lines[0].offPeak, 0.25);
  assert.equal(got.lines[1].fareKind, "zone");
  assert.equal(got.lines[1].perZone, 0.5);
  assert.equal(got.lines[1].kinds.length, 4);
  // Plain flat lines stay as short as before.
  const o = pack({ month: 5, lines, stations: [] }, results);
  assert.equal(o.L[2].length, 9);
  assert.equal(kindOf(unpack(o).lines[2]), "flat");
  o.L[0][10] = [9, 1, 0];
  assert.throws(() => unpack(o), /fare type/);
});
