import test from "node:test";
import assert from "node:assert/strict";
import { laneAt, offset, ribbons, ringRadius, SPACING } from "../right-of-way/ribbons.mjs";
import { glide } from "../right-of-way/curves.mjs";

const line = (points, legs, mode = 2) => ({ points, legs, mode });
// Green runs north to south through downtown; red shares the middle, then
// branches south-west (the shape from Logan's screenshot).
const green = () =>
  line(
    [
      [0, -4000],
      [0, 0],
      [0, 2000],
      [1500, 4000],
    ],
    [
      [
        [0, -4000],
        [0, 0],
      ],
      [
        [0, 0],
        [0, 2000],
      ],
      [
        [0, 2000],
        [1500, 4000],
      ],
    ],
  );
const red = () =>
  line(
    [
      [0, -2000],
      [0, 0],
      [0, 2000],
      [-1000, 4000],
    ],
    [
      [
        [0, -2000],
        [0, 0],
      ],
      [
        [0, 0],
        [0, 2000],
      ],
      [
        [0, 2000],
        [-1000, 4000],
      ],
    ],
  );
const laneNear = (t, y) => {
  let best = 0,
    gap = Infinity;
  t.pts.forEach((p, j) => {
    const d = Math.abs(p[1] - y) + Math.abs(p[0]);
    if (d < gap) ((gap = d), (best = j));
  });
  return t.lane[best];
};

test("lines on the same track get ribbons side by side; alone they stay centred", () => {
  const { lines } = ribbons([green(), red()]);
  const [g, r] = lines;
  assert.equal(laneNear(g, -1000), -0.5);
  assert.equal(laneNear(r, -1000), 0.5);
  // Green alone north of red's terminus, and each alone on its own branch.
  assert.equal(laneNear(g, -3500), 0);
  assert.equal(g.lane.at(-2), 0);
  assert.equal(r.lane.at(-2), 0);
  assert.ok(g.shared && r.shared);
});

test("ribbons are SPACING screen pixels apart at any zoom", () => {
  const { lines } = ribbons([green(), red()]);
  for (const z of [0.02, 0.1, 1]) {
    const a = offset(lines[0], z),
      b = offset(lines[1], z);
    const ja = lines[0].pts.findIndex((p) => p[0] === 0 && p[1] === 1000),
      jb = lines[1].pts.findIndex((p) => p[0] === 0 && p[1] === 1000);
    const gap = Math.hypot(a[ja][0] - b[jb][0], a[ja][1] - b[jb][1]) * z;
    assert.ok(Math.abs(gap - SPACING) < 1e-6, String(gap));
  }
});

test("a line running the other way on shared track keeps its own side", () => {
  const r = red();
  r.points.reverse();
  r.legs = r.legs.reverse().map((leg) => leg.slice().reverse());
  const { lines } = ribbons([green(), r]);
  const z = 0.1,
    a = offset(lines[0], z),
    b = offset(lines[1], z),
    ja = lines[0].pts.findIndex((p) => p[0] === 0 && p[1] === 1000),
    jb = lines[1].pts.findIndex((p) => p[0] === 0 && p[1] === 1000);
  // Reversed red still sits on the other side of green, SPACING apart.
  assert.ok(Math.abs(Math.abs(a[ja][0] - b[jb][0]) * z - SPACING) < 1e-6);
  assert.ok(Math.sign(a[ja][0]) !== Math.sign(b[jb][0]));
});

test("lines that only cross don't share", () => {
  const ew = line(
    [
      [-3000, -1000],
      [3000, -1000],
    ],
    [
      [
        [-3000, -1000],
        [3000, -1000],
      ],
    ],
  );
  const { lines } = ribbons([green(), ew]);
  assert.ok(!lines[0].shared && !lines[1].shared);
  assert.deepEqual(offset(lines[1], 0.1), lines[1].pts);
});

test("three lines on one track spread evenly", () => {
  const a = green(),
    b = red(),
    c = red();
  c.points = c.points.map((p) => p.slice());
  c.legs = c.legs.map((leg) => leg.map((p) => p.slice()));
  c.points.splice(3, 1);
  c.legs.splice(2, 1);
  const { lines } = ribbons([a, b, c]);
  assert.deepEqual(
    [laneNear(lines[0], -1000), laneNear(lines[1], -1000), laneNear(lines[2], -1000)],
    [-1, 0, 1],
  );
});

test("a shared station lists every line that stops, in ribbon order", () => {
  const { stops } = ribbons([green(), red()]);
  const mid = stops.get("0,0");
  assert.deepEqual(
    mid.lines.map((e) => e.i),
    [0, 1],
  );
  assert.ok(mid.lines[0].across < mid.lines[1].across);
  assert.equal(mid.spread, 0.5);
  assert.ok(ringRadius(mid.spread) > ringRadius(0));
  // Green's own terminus is green alone.
  assert.deepEqual(
    stops.get("0,-4000").lines.map((e) => e.i),
    [0],
  );
});

test("vehicles find their lane along a leg", () => {
  const { lines } = ribbons([green(), red()]);
  // Leg 1 (0,0 → 0,2000) is shared; leg 2 isn't.
  assert.equal(laneAt(lines[0], 1, 1000), -0.5);
  assert.equal(laneAt(lines[1], 1, 1000), 0.5);
  assert.equal(laneAt(lines[0], 2, 1500), 0);
  // glide reports metres along the leg to look the lane up with.
  const run = glide(green().legs[1], 80);
  const [, , , along] = run(0.5);
  assert.ok(along > 0 && along < 2000);
  assert.equal(run(1)[3], 2000);
});

test("the result is reused while the lines stay the same", () => {
  const set = [green(), red()];
  assert.equal(ribbons(set), ribbons(set));
  const next = [set[0], red()];
  assert.notEqual(ribbons(set), ribbons(next));
});
