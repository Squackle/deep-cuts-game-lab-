import test from "node:test";
import assert from "node:assert/strict";
import {
  comfort,
  curve,
  fillets,
  glide,
  limit,
  moved,
  shape,
  slow,
  slowdown,
} from "../right-of-way/curves.mjs";
import { quote, service } from "../right-of-way/engine.mjs";
import { track } from "../right-of-way/lines.mjs";

const corner = [
  [0, 0],
  [1000, 0],
  [1000, 1000],
];

test("a bend becomes a round curve that stays close to where it was drawn", () => {
  const [f] = fillets(corner);
  assert.ok(f.r > 50 && f.r < 200, String(f.r));
  const { path } = shape(corner);
  assert.deepEqual(path[0], corner[0]);
  assert.deepEqual(path.at(-1), corner[2]);
  // Every point on the arc is the radius from its centre.
  for (const p of path.slice(1, -1))
    assert.ok(Math.abs(Math.hypot(p[0] - f.o[0], p[1] - f.o[1]) - f.r) < 1e-6);
  // The curve passes no further than `hug` from the bend.
  const nearest = Math.min(
    ...path.map((p) => Math.hypot(p[0] - 1000, p[1] - 0)),
  );
  assert.ok(nearest <= comfort.hug + 1, String(nearest));
});

test("a turn spread over more bends is a wider, faster curve", () => {
  const sharp = shape(corner).bends[0].r;
  const spread = [[0, 0]];
  for (let i = 0; i <= 6; i++) {
    const t = (i / 6) * (Math.PI / 2);
    spread.push([1000 + 1500 * Math.sin(t), 1500 - 1500 * Math.cos(t)]);
  }
  spread.push([2500, 3000]);
  const radii = shape(spread).bends.map((b) => b.r);
  assert.ok(Math.min(...radii) > 5 * sharp);
  assert.ok(limit(Math.min(...radii)) > limit(sharp) * 2);
});

test("speed follows the radius: tight curves slow trains, gentle ones don't", () => {
  assert.equal(Math.round(limit(100)), 36);
  assert.ok(limit(7000) > 300);
  const light = service[2][0],
    regional = service[3][0];
  const tight = slowdown(corner, light);
  assert.ok(tight.lost > 0);
  // A barely bent leg costs nothing.
  const gentle = [
    [0, 0],
    [2000, 60],
    [4000, 0],
  ];
  assert.equal(slowdown(gentle, light).lost, 0);
  // The faster the service, the more a tight curve costs it.
  assert.ok(slowdown(corner, regional).lost > tight.lost);
  assert.equal(slow(gentle, light).length, 0);
  assert.equal(slow(corner, light).length, 1);
});

test("rail quotes run the curves; buses keep the streets", () => {
  const rail = (legs) => ({
    points: [corner[0], corner[2]],
    legs,
    mode: 3,
    method: "elevated",
  });
  const bent = quote(rail([corner]), null),
    tight = quote(
      rail([
        [
          [0, 0],
          [1000, 0],
          [1000, 40],
          [1040, 40],
          [1000, 1000],
        ],
      ]),
      null,
    );
  assert.ok(bent.km < 2 && bent.km > 1.9);
  assert.ok(bent.curves > 0);
  assert.ok(tight.curves > bent.curves);
  assert.ok(tight.times[1] > bent.times[1]);
  const bus = quote({ ...rail([corner]), mode: 0, method: "road" }, null);
  assert.equal(bus.km.toFixed(3), "2.000");
  assert.equal(bus.curves, 0);
  assert.equal(curve(corner, 0), corner);
  assert.notEqual(track({ ...rail([corner]) }).length, 3);
  assert.equal(track({ ...rail([corner]), mode: 1 }).length, 3);
});

test("trains start and stop at stations and slow through curves", () => {
  const go = glide(corner, service[2][0]);
  assert.deepEqual(go(0).slice(0, 2), corner[0]);
  assert.deepEqual(
    go(1).slice(0, 2).map(Math.round),
    corner[2].map(Math.round),
  );
  // Pulling away: the first tenth of the time covers well under a tenth of the way.
  const [x] = go(0.1);
  assert.ok(x < 0.1 * 1900, String(x));
});

test("realigning track counts the new stretch, not the part that stays", () => {
  const before = shape(corner).path,
    same = shape(corner.map((p) => p.slice())).path,
    after = shape([
      [0, 0],
      [1400, 300],
      [1000, 1000],
    ]).path;
  assert.equal(moved(before, same), 0);
  const km = moved(before, after);
  assert.ok(km > 1 && km < 2.2, String(km));
});
