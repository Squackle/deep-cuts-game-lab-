import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { railGraph, nearest, follow } from "../right-of-way/rails.mjs";
import { drawn } from "../right-of-way/lines.mjs";

const toy = railGraph({
  freight: {
    a: [
      [0, 0, 1000, 0, 2000, 500, 3000, 500],
      [1500, 260, 1500, 3000],
    ],
  },
  passenger: { b: [[3000, 500, 3000, 4000]] },
});
const length = (pts) =>
  pts.reduce(
    (a, p, i) =>
      a + (i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0),
    0,
  );

test("nearest finds the closest point on a rail line within reach", () => {
  assert.deepEqual(nearest(toy, [500, 40], 100).p, [500, 0]);
  assert.equal(nearest(toy, [500, 400], 100), null);
});

test("follow runs along the track between two points on it", () => {
  assert.deepEqual(follow(toy, [100, 0], [2900, 500]), [
    [1000, 0],
    [1504, 252],
    [2000, 500],
  ]);
  // Across freight and passenger lines that share an end.
  assert.deepEqual(follow(toy, [100, 0], [3000, 3000]).at(-1), [3000, 500]);
});

test("a branch ending beside a line joins it", () => {
  const path = follow(toy, [100, 0], [1500, 2900]);
  assert.ok(path.some((p) => p[0] === 1500 && p[1] === 260));
});

test("a station beside the track joins it at its nearest point", () => {
  const path = follow(toy, [100, 120], [2900, 500], 150);
  assert.deepEqual(path[0], [100, 0]);
});

test("no track, or a long detour, gives no path", () => {
  assert.equal(follow(toy, [100, 0], [9000, 9000]), null);
  const loop = railGraph({
    freight: { a: [[0, 0, 0, 20000, 300, 20000, 300, 0]] },
  });
  assert.equal(follow(loop, [0, 0], [300, 0]), null);
});

test("followed points drop their marker when a leg is drawn", () => {
  assert.deepEqual(drawn([0, 0], [[5, 5, 1], [9, 9]], [20, 0]), [
    [0, 0],
    [5, 5],
    [9, 9],
    [20, 0],
  ]);
});

test("real rail data covers the corridor and is connected along it", () => {
  const data = JSON.parse(
    readFileSync(new URL("../right-of-way/rails.json", import.meta.url)),
  );
  assert.deepEqual(Object.keys(data).sort(), ["freight", "old", "passenger"]);
  const g = railGraph(data);
  for (const [a, b] of [
    [[-9400, 20200], [6200, -26700]], // Buda to Round Rock
    [[-19200, 42500], [-72200, 93500]], // San Marcos to San Antonio
  ]) {
    const from = nearest(g, a, 3000),
      to = nearest(g, b, 3000);
    assert.ok(from && to);
    const path = follow(g, from.p, to.p);
    assert.ok(path, "connected");
    const ratio =
      length([from.p, ...path, to.p]) /
      Math.hypot(to.p[0] - from.p[0], to.p[1] - from.p[1]);
    assert.ok(ratio > 1 && ratio < 1.3, String(ratio));
  }
});

test("old rail corridors include the MoKan line from east Austin to Georgetown", async () => {
  const { setOld, oldAlong } = await import("../right-of-way/corridors.mjs");
  const data = JSON.parse(
    readFileSync(new URL("../right-of-way/rails.json", import.meta.url)),
  );
  // East Austin (by US 183) to Pflugerville, then on to Georgetown.
  const g = railGraph({ old: data.old });
  const a = nearest(g, [7290, 370], 200),
    b = nearest(g, [11070, -24360], 200),
    c = nearest(g, [5410, -38750], 300);
  assert.ok(a && b && c, "MoKan pieces are in the data");
  const path = follow(g, a.p, b.p);
  assert.ok(path, "one piece from east Austin to Pflugerville");
  const ratio =
    length([a.p, ...path, b.p]) / Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]);
  assert.ok(ratio < 1.2, String(ratio));
  setOld(data);
  assert.ok(oldAlong([a.p, ...path, b.p], false) > 20000);
  setOld(null);
  // Old corridors never sit on top of running track.
  const live = railGraph({ freight: data.freight, passenger: data.passenger });
  let close = 0,
    all = 0;
  for (const lines of Object.values(data.old))
    for (const l of lines)
      for (let i = 0; i < l.length; i += 2, all++)
        if (nearest(live, [l[i], l[i + 1]], 10)) close++;
  assert.ok(close / all < 0.05, close + " of " + all);
});
