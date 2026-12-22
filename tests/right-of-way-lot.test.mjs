import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { streets } from "../right-of-way/streets.mjs";
import { area, contains, validSite } from "../right-of-way/land.mjs";
import {
  SIDE,
  SETBACK,
  acres,
  bubble,
  gap,
  hit,
  insert,
  mids,
  put,
  remove,
  shift,
  square,
} from "../right-of-way/lot.mjs";

const load = (name) =>
  readFileSync(new URL("../right-of-way/" + name, import.meta.url));
const near = (a, b, tol = 1.5) =>
  assert.ok(Math.abs(a - b) <= tol, a + " ≈ " + b);

test("a dropped lot is a 50 m square, about 0.6 acres", () => {
  const ring = square([100, 200], null);
  assert.equal(ring.length, 4);
  near(area(ring), SIDE * SIDE, 1);
  near(acres(ring), 0.62, 0.01);
  // No street: centred on the tap, square to the map.
  assert.deepEqual(ring, [
    [75, 175],
    [125, 175],
    [125, 225],
    [75, 225],
  ]);
});

test("near a street the lot's front runs along it, set back, on the tap's side", () => {
  // A street running east–west along y = 0.
  const street = [
    [-200, 0],
    [200, 0],
  ];
  const below = square([30, 40], street);
  // Front edge 12 m from the centre line, back edge 62 m, tap kept along it.
  const ys = below.map((p) => p[1]).sort((a, b) => a - b);
  assert.deepEqual([ys[0], ys.at(-1)], [SETBACK, SETBACK + SIDE]);
  const xs = below.map((p) => p[0]).sort((a, b) => a - b);
  assert.deepEqual([xs[0], xs.at(-1)], [5, 55]);
  // Other side of the street.
  const above = square([30, -20], street);
  assert.ok(above.every((p) => p[1] <= -SETBACK));
  // A diagonal street turns the lot with it.
  const diag = square([0, 30], [
    [-100, -100],
    [100, 100],
  ]);
  near(area(diag), SIDE * SIDE, 40);
  const [a, b] = diag;
  near(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), 1.5);
  // Every corner sits clear of the street.
  for (const p of diag) assert.ok(gap([-100, -100], [100, 100], p) >= SETBACK - 1);
  // A tap far from the street keeps the lot under the finger.
  const far = square([0, 300], street);
  assert.ok(contains(far, [0, 300]));
});

test("real streets: a tap downtown snaps to the street beside it", () => {
  const road = streets(load("streets.bin").buffer);
  const p = [-400, 100];
  const seg = road.near(p, 120);
  assert.ok(seg, "a street within 120 m of downtown");
  const d = gap(seg[0], seg[1], p);
  assert.ok(d < 120);
  // Nothing closer: every node within reach is at least as far.
  for (let k = 0; k < 40; k++) {
    const q = [p[0] + Math.cos(k) * d * 0.5, p[1] + Math.sin(k) * d * 0.5];
    assert.ok(road.near(q, d * 0.49) === null || gap(...road.near(q, d * 0.49), q) <= d * 0.49);
  }
  assert.equal(road.near([100000, 200000], 120), null);
  const ring = square(p, seg);
  for (const c of ring) assert.ok(gap(seg[0], seg[1], c) >= SETBACK - 1);
  // A fresh lot passes the site rules on owned dry land.
  const s = { owned: ["-1,-1", "0,-1", "-1,0", "0,0"], sites: [], stations: [], lines: [] };
  assert.equal(validSite(ring, s, () => false), "");
  // A campus built on land you sold keeps that land: no new lot over it.
  const [cx, cy] = ring.reduce((a, q) => [a[0] + q[0] / ring.length, a[1] + q[1] / ring.length], [0, 0]);
  const campus = (k) => ({ p: [cx, cy], ring: ring.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]), jobs: 2000, opens: 0 });
  for (const k of [0.5, 1, 2])
    assert.match(validSite(ring, { ...s, growth: { campuses: [campus(k)] } }, () => false), /campus/);
  const away = { ...campus(1), p: [cx + 5000, cy], ring: ring.map(([x, y]) => [x + 5000, y]) };
  assert.equal(validSite(ring, { ...s, growth: { campuses: [away] } }, () => false), "");
});

test("taps on the lot find corners first, then + dots, edges and the middle", () => {
  const screen = [
    [100, 100],
    [300, 100],
    [300, 300],
    [100, 300],
  ];
  assert.deepEqual(hit(screen, [104, 97], 18), { kind: "corner", i: 0 });
  assert.deepEqual(hit(screen, [298, 296], 18), { kind: "corner", i: 2 });
  assert.deepEqual(hit(screen, [200, 104], 18), { kind: "mid", i: 0 });
  assert.deepEqual(hit(screen, [302, 205], 18), { kind: "mid", i: 1 });
  // A mouse may click anywhere on an edge; a finger there drags the middle.
  assert.deepEqual(hit(screen, [150, 102], 18, true), { kind: "edge", i: 0 });
  assert.deepEqual(hit(screen, [150, 104], 18), { kind: "body" });
  assert.deepEqual(hit(screen, [200, 200], 18), { kind: "body" });
  assert.equal(hit(screen, [500, 500], 18), null);
  // A small lot on screen shows no + dots: corners would crowd them.
  const tiny = screen.map(([x, y]) => [x / 5, y / 5]);
  assert.equal(mids(tiny, 18).length, 0);
  assert.equal(mids(screen, 18).length, 4);
});

test("edits make new rings: move a corner, add one, remove one, move the lot", () => {
  const ring = square([0, 0], null);
  const moved = put(ring, 0, [-40.4, -30.6]);
  assert.deepEqual(moved[0], [-40, -31]);
  assert.deepEqual(ring[0], [-25, -25], "the old ring stays for Undo");
  const five = insert(ring, 1, [40, 0]);
  assert.equal(five.length, 5);
  assert.deepEqual(five[2], [40, 0]);
  assert.ok(area(five) > area(ring));
  assert.equal(remove(five, 2).length, 4);
  assert.deepEqual(remove(five, 2), ring);
  const three = remove(ring, 0);
  assert.equal(three.length, 3);
  assert.equal(remove(three, 0), three, "a lot keeps three corners");
  assert.deepEqual(shift(ring, 10.4, -5)[0], [-15, -30]);
});

test("the zoom bubble sits above the finger and stays on screen", () => {
  assert.deepEqual(bubble(200, 400, 110, 375, 760), [145, 206]);
  // Near the top it drops below the finger.
  const [, top] = bubble(200, 60, 110, 375, 760);
  assert.ok(top > 60);
  // Near the left edge it is pushed in.
  assert.equal(bubble(10, 400, 110, 375, 760)[0], 4);
  assert.equal(bubble(370, 400, 110, 375, 760)[0], 375 - 110 - 4);
});
