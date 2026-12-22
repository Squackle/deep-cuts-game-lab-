import test from "node:test";
import assert from "node:assert/strict";
import { quote, tile } from "../right-of-way/engine.mjs";
import { buildMonths, pace } from "../right-of-way/works.mjs";
import {
  hasOld,
  oldAlong,
  onOld,
  reuse,
  setOld,
} from "../right-of-way/corridors.mjs";

// An old corridor running 10 km due north from (20000, 0).
const corridor = { old: { "5,0": [[20000, 0, 20000, -10000]] } };
const along = [
  [20000, 0],
  [20000, -10000],
];
const beside = [
  [21000, 0],
  [21000, -10000],
];
const line = (mode, method, points) => ({ mode, method, points, fare: 2 });

test("old corridors mark track within about a cell of them", () => {
  setOld(null);
  assert.equal(hasOld(), false);
  assert.equal(onOld(20000, -5000), false);
  setOld(corridor);
  assert.ok(onOld(20000, -5000));
  assert.ok(onOld(20025, -5000), "a few metres off still counts");
  assert.equal(onOld(20200, -5000), false);
  assert.ok(Math.abs(oldAlong(along) - 10000) < 50);
  assert.equal(oldAlong(beside), 0);
  setOld(null);
});

test("rail along an old corridor buys no rights and surface track costs less", () => {
  setOld(null);
  const owned = [];
  const before = quote(line(2, "surface", along), owned);
  assert.ok(before.rights > 9.9);
  assert.equal(before.old, 0);
  setOld(corridor);
  const after = quote(line(2, "surface", along), owned);
  assert.ok(after.old > 9.9);
  assert.equal(after.rights, 0);
  // The district lock still applies: old track crosses locked land.
  assert.ok(after.locked > 9.9);
  // Light rail $76M/km base: 30% off plus $2M/km rights over 10 km.
  const want = 10 * (76 * reuse.surface + 2);
  assert.ok(Math.abs(before.cost - after.cost - want) < 1, String(before.cost - after.cost));
  assert.ok(Math.abs(after.saved - want) < 1);
  // A parallel line 1 km away pays full price.
  const off = quote(line(2, "surface", beside), owned);
  assert.equal(off.old, 0);
  assert.ok(Math.abs(off.cost - before.cost) < 0.5);
  setOld(null);
});

test("tunnels and viaducts on a corridor save the rights only; buses save nothing", () => {
  setOld(corridor);
  const owned = [];
  for (const k of ["deep", "elevated"]) {
    const q = quote(line(2, k, along), owned);
    assert.equal(q.rights, 0);
    assert.ok(Math.abs(q.saved - 20) < 0.5, k + " " + q.saved);
  }
  const bus = quote(line(0, "road", along), owned);
  assert.equal(bus.old, 0);
  assert.ok(bus.rights > 9.9);
  // Inside unlocked districts there are no rights to save.
  const mine = [];
  for (let j = -3; j <= 0; j++) mine.push(tile([20000, j * 4000]));
  const inside = quote(line(3, "surface", along), mine);
  assert.ok(Math.abs(inside.saved - 10 * 32 * reuse.surface) < 0.5);
  setOld(null);
});

test("surface rail on an old corridor builds faster", () => {
  setOld(null);
  const r = { ...line(2, "surface", along), legs: [along], kinds: ["surface"] };
  assert.equal(pace(r), 1);
  setOld(corridor);
  assert.ok(Math.abs(pace(r) - (1 - reuse.faster)) < 0.01);
  assert.ok(buildMonths(2, pace(r), 10) < buildMonths(2, "surface", 10));
  assert.equal(pace({ ...r, kinds: ["deep"], method: "deep" }), 1.7);
  setOld(null);
});
