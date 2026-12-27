import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { census, forecast, modes, quote, tile } from "../right-of-way/engine.mjs";
import { buildMonths, pace } from "../right-of-way/works.mjs";
import {
  byId,
  corridors,
  freight,
  freightFee,
  hasOld,
  nearCorridor,
  oldAlong,
  onMine,
  onOld,
  owns,
  priceOf,
  reuse,
  setBought,
  setOld,
} from "../right-of-way/corridors.mjs";
import { crowd, night, served, shares } from "../right-of-way/rush.mjs";
import { estimate } from "../right-of-way/fleet.mjs";
import { breakdown, incomeOf, snapshot } from "../right-of-way/finance.mjs";

// An old corridor running 10 km due north from (20000, 0), in two pieces that
// meet, and a short stub far away that is too small to buy.
const corridor = {
  old: {
    "5,0": [[20000, 0, 20000, -6000]],
    "5,-1": [[20000, -6000, 20000, -10000]],
    "9,9": [[40000, 40000, 40000, 40500]],
  },
};
const along = [
  [20000, 0],
  [20000, -10000],
];
const beside = [
  [21000, 0],
  [21000, -10000],
];
const line = (mode, method, points) => ({ mode, method, points, fare: 2 });
const reset = () => {
  setOld(null);
  setBought([]);
};

test("touching pieces make one corridor, named and priced whole", () => {
  reset();
  assert.equal(hasOld(), false);
  setOld(corridor);
  assert.equal(corridors.length, 1, "the 500 m stub is left out");
  const [c] = corridors;
  assert.equal(c.km, 10);
  assert.equal(priceOf(c), 10 * reuse.price);
  assert.ok(c.name.length > 0);
  assert.equal(byId(c.id), c);
  assert.ok(onOld(20000, -5000));
  assert.ok(onOld(20025, -5000), "a few metres off still counts");
  assert.equal(onOld(20200, -5000), false);
  assert.equal(onOld(40000, 40200), false);
  // Owned or not decides whether track along it counts.
  assert.equal(onMine(20000, -5000), false);
  assert.equal(oldAlong(along), 0);
  assert.ok(Math.abs(oldAlong(along, false) - 10000) < 50);
  setBought([c.id]);
  assert.ok(owns(c) && onMine(20000, -5000));
  assert.ok(Math.abs(oldAlong(along) - 10000) < 50);
  assert.equal(oldAlong(beside), 0);
  // Picking it: the nearest point on it, mine only when asked.
  assert.deepEqual(nearCorridor([20100, -3000], 200).p, [20000, -3000]);
  assert.equal(nearCorridor([20500, -3000], 200), null);
  setBought([]);
  assert.equal(nearCorridor([20100, -3000], 200, true), null);
  setBought("all");
  assert.ok(owns(c), "the sandbox owns every corridor");
  reset();
});

test("the real corridors include the MoKan between east Austin and Pflugerville", () => {
  setOld(JSON.parse(readFileSync(new URL("../right-of-way/rails.json", import.meta.url))));
  assert.ok(corridors.length >= 20, String(corridors.length));
  const mokan = nearCorridor([8406, -1552], 50).c;
  const parts = corridors.filter(c => c.legacy === mokan.legacy);
  const total = parts.reduce((n,c) => n + c.km, 0);
  assert.ok(total > 20 && total < 40, String(total));
  assert.ok(parts.every(c => c.km <= 10.001));
  setBought(["73,4"]);
  assert.ok(parts.every(owns), "legacy purchase keeps the full Austin corridor");
  assert.match(mokan.name, /Austin/);
  assert.equal(new Set(corridors.map((c) => c.id)).size, corridors.length, "ids are unique");
  assert.equal(new Set(corridors.map((c) => c.name)).size, corridors.length, "names are unique");
  reset();
});

test("only a corridor you own skips rights and districts and cheapens surface track", () => {
  reset();
  setOld(corridor);
  const owned = [];
  const before = quote(line(2, "surface", along), owned);
  assert.ok(before.rights > 9.9);
  assert.equal(before.old, 0);
  assert.ok(before.spare > 9.9, "km on old rail not bought yet");
  assert.ok(before.locked > 9.9);
  setBought([corridors[0].id]);
  const after = quote(line(2, "surface", along), owned);
  assert.ok(after.old > 9.9);
  assert.equal(after.spare, 0);
  assert.equal(after.rights, 0);
  assert.equal(after.locked, 0, "it reaches districts not yet unlocked");
  // Light rail $30M/km base: 30% off plus $2M/km rights over 10 km.
  const want = 10 * (modes[2][2] * reuse.surface + 2);
  assert.ok(Math.abs(before.cost - after.cost - want) < 1, String(before.cost - after.cost));
  assert.ok(Math.abs(after.saved - want) < 1);
  // A parallel line 1 km away pays full price.
  const off = quote(line(2, "surface", beside), owned);
  assert.equal(off.old, 0);
  assert.ok(Math.abs(off.cost - before.cost) < 0.5);
  reset();
});

test("tunnels and viaducts on your corridor save the rights only; buses save nothing", () => {
  reset();
  setOld(corridor);
  setBought([corridors[0].id]);
  const owned = [];
  for (const k of ["deep", "elevated"]) {
    const q = quote(line(2, k, along), owned);
    assert.equal(q.rights, 0);
    assert.equal(q.freight, 0, "freight stays at ground level");
    assert.ok(Math.abs(q.saved - 20) < 0.5, k + " " + q.saved);
  }
  const bus = quote(line(0, "road", along), owned);
  assert.equal(bus.old, 0);
  assert.ok(bus.rights > 9.9);
  // Inside unlocked districts there are no rights to save.
  const mine = [];
  for (let j = -3; j <= 0; j++) mine.push(tile([20000, j * 4000]));
  const inside = quote(line(3, "surface", along), mine);
  assert.ok(Math.abs(inside.saved - 10 * modes[3][2] * reuse.surface) < 0.5);
  reset();
});

test("surface rail on your corridor builds faster", () => {
  reset();
  setOld(corridor);
  const r = { ...line(2, "surface", along), legs: [along], kinds: ["surface"] };
  assert.equal(pace(r), 1, "not yours yet");
  setBought([corridors[0].id]);
  assert.ok(Math.abs(pace(r) - (1 - reuse.faster)) < 0.01);
  assert.ok(buildMonths(2, pace(r), 10) < buildMonths(2, "surface", 10));
  assert.equal(pace({ ...r, kinds: ["deep"], method: "deep" }), 2);
  reset();
});

test("freight shares your surface light rail and regional track: a fee per km and no last hour", () => {
  reset();
  setOld(corridor);
  const owned = [];
  assert.equal(quote(line(3, "surface", along), owned).freight, 0, "not yours yet");
  setBought([corridors[0].id]);
  const plain = { ...line(3, "surface", along), nofreight: true },
    shared = line(3, "surface", along);
  const a = quote(plain, owned),
    b = quote(shared, owned);
  assert.equal(a.freight, 0);
  assert.equal(a.night, 0);
  assert.ok(Math.abs(b.freight - 10) < 0.1);
  assert.equal(b.night, night.hours);
  // One hour less to run.
  assert.ok(Math.abs(b.expense / a.expense - served(1) / served(0)) < 1e-9);
  assert.equal(quote(line(4, "surface", along), owned).freight, 0, "not on high speed");
  // Each corridor km pays once, however many lines run on it.
  const fee = freightFee([b, b]);
  assert.ok(Math.abs(fee - 10 * freight.fee) < 1e-6, String(fee));
  // Riders who'd come home in the last hour are lost both ways.
  const sh = shares(shared, 1),
    gone = shares(shared)[15];
  assert.equal(sh[15], 0);
  assert.ok(Math.abs(sh.reduce((x, v) => x + v, 0) - (1 - gone) ** 2) < 1e-9);
  const day = crowd(shared, 600, 30, 5000),
    late = crowd(shared, 600, 30, 5000, 1);
  assert.ok(late.rides < day.rides * 0.95 && late.rides > day.rides * 0.9);
  assert.equal(late.fill[15], 0);
  // The vehicle scaler counts the shorter day.
  const t = { rides: 5000, demand: 5000, revenue: 0.4, cycle: 120 };
  assert.ok(estimate(shared, { ...t, night: 1 }, 30).costs < estimate(shared, t, 30).costs);
  reset();
});

test("freight fees reach the month's money and the books", () => {
  reset();
  setOld(corridor);
  setBought([corridors[0].id]);
  const load = (n) => readFileSync(new URL("../right-of-way/" + n, import.meta.url));
  const bytes = load("commutes.bin");
  const data = census(
    JSON.parse(load("zones.json")),
    new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2),
  );
  const l = {
    ...line(3, "surface", along),
    id: 1,
    legs: [along],
    kinds: ["surface"],
    opened: -100,
    cost: 500,
  };
  const state = { lines: [l], sites: [], owned: [], month: 10 };
  const on = forecast(state, data),
    off = forecast({ ...state, lines: [{ ...l, nofreight: true }] }, data);
  assert.ok(Math.abs(on.freight - 10 * freight.fee) < 1e-6);
  assert.equal(off.freight, 0);
  const parts = (r) =>
    r.freight + r.grant + r.build + r.farebox + r.rent - r.upkeep - r.tax - r.ops - r.fee + r.parkingNet - r.interest;
  assert.ok(Math.abs(on.net - parts(on)) < 1e-9, "the fee is in the month's net");
  assert.equal(on.stats[0].rush[15], 0, "no riders in freight's hour");
  assert.ok(breakdown(on).income.some(([k]) => k === "freight"));
  const e = snapshot({ cash: 0, debt: 0, month: 11, lines: [l] }, on);
  assert.ok(e.fr > 0);
  assert.ok(Math.abs(incomeOf(e) - incomeOf({ ...e, fr: 0 }) - e.fr) < 1e-9);
  reset();
});

test("buying a stretch keeps branches, nearby lines and the rest of a long alignment separate", () => {
  const data = {
    old: {
      a: [
        [0, 0, 10000, 0, 35000, 0],
        [10000, 0, 10000, 7000],
        [0, 150, 9000, 150],
      ],
    },
  };
  setOld(data);
  const pick = (x, y) => nearCorridor([x, y], 1).c;
  const first = pick(2000, 0);
  assert.equal(priceOf(first), 10);
  assert.deepEqual(first.mid, [5000, 0]);
  assert.equal(corridors.length, 6);
  assert.equal(new Set(corridors.map((c) => c.id)).size, 6);
  assert.ok(Math.abs(corridors.reduce((n, c) => n + c.km, 0) - 51) < 1e-6);
  const other = pick(32000, 0);
  const ids = [first.id, other.id];
  setOld(data);
  setBought(JSON.parse(JSON.stringify(ids)));
  assert.ok(onMine(2000, 0) && onMine(32000, 0));
  assert.ok(!onMine(10000, 3000) && !onMine(2000, 150) && !onMine(13000, 0));
  assert.ok(onMine(9999, 0) && !onMine(10001, 0));
  setBought([first.legacy]);
  assert.ok(corridors.every(owns));
  reset();
});
