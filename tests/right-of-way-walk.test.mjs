import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { walkGraph, walkshed, spread, walk, blocked } from "../right-of-way/walk.mjs";
import {
  census,
  forecast,
  carMinutes,
  parkingAt,
  drive,
  radius,
} from "../right-of-way/engine.mjs";

// streets.bin layout: junction count, then per piece a, b, point count, first
// point and int8 steps to each next point.
function streetsBin(junctions, pieces) {
  const parts = [];
  const head = new DataView(new ArrayBuffer(4));
  head.setUint32(0, junctions, true);
  parts.push(new Uint8Array(head.buffer));
  for (const { a, b, path } of pieces) {
    const v = new DataView(new ArrayBuffer(20 + (path.length - 1) * 2));
    v.setUint32(0, a, true);
    v.setUint32(4, b, true);
    v.setUint32(8, path.length, true);
    v.setInt32(12, path[0][0], true);
    v.setInt32(16, path[0][1], true);
    for (let i = 1; i < path.length; i++) {
      v.setInt8(20 + (i - 1) * 2, path[i][0] - path[i - 1][0]);
      v.setInt8(21 + (i - 1) * 2, path[i][1] - path[i - 1][1]);
    }
    parts.push(new Uint8Array(v.buffer));
  }
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) (out.set(p, at), (at += p.length));
  return out.buffer;
}
// A straight street from x0 to x1 at height y, in 100 m steps.
const line = (a, b, x0, x1, y) => {
  const path = [];
  for (let x = x0; x0 < x1 ? x <= x1 : x >= x1; x += x0 < x1 ? 100 : -100)
    path.push([x, y]);
  return { a, b, path };
};
const column = (a, b, x, y0, y1) => {
  const path = [];
  for (let y = y0; y <= y1; y += 100) path.push([x, y]);
  return { a, b, path };
};

// Two streets 600 m apart (y = 0 and y = 600), joined by a cut-through at x =
// 1500 (piece 4) and a bridge at x = 3000. Marking the cut-through as a street
// nobody can walk, as walk.bin marks interstates, leaves only the bridge.
const buffer = streetsBin(6, [
  line(0, 4, 0, 1500, 0),
  line(4, 1, 1500, 3000, 0),
  line(2, 5, 0, 1500, 600),
  line(5, 3, 1500, 3000, 600),
  column(4, 5, 1500, 0, 600),
  column(1, 3, 3000, 0, 600),
]);
const freeway = new Uint8Array([0b10000]);

test("the walk graph keeps junctions and each street's length along it", () => {
  const g = walkGraph(buffer);
  assert.equal(g.off.length, 7);
  assert.equal(g.to.length, 12);
  const shed = spread(g, [0, 0], 10000);
  assert.equal(Math.round(shed.get(1)), 3000);
  assert.equal(Math.round(shed.get(3)), 3600);
  assert.ok(blocked(freeway, 4) && !blocked(freeway, 0) && !blocked(null, 4));
  assert.equal(walkGraph(buffer, freeway).to.length, 10);
});

test("a street nobody can walk sends riders the long way round", () => {
  const zones = [
    [1500, 0],
    [1500, 600],
    [2900, 600],
  ];
  const candidates = (p, r, visit) =>
    zones.forEach((z, id) => {
      const d = Math.hypot(z[0] - p[0], z[1] - p[1]);
      if (d < r) visit(id, d);
    });
  const reach = (g, p, limit) => {
    const out = new Map();
    walkshed(g, zones, p, limit, candidates, (id, d) => out.set(id, d));
    return out;
  };
  const open = reach(walkGraph(buffer), [1500, 0], 1000);
  assert.ok(open.has(1), "the cut-through is walkable");
  const shut = reach(walkGraph(buffer, freeway), [1500, 0], 1000);
  assert.ok(shut.has(0) && !shut.has(1), "across the freeway is out of reach");
  const far = reach(walkGraph(buffer, freeway), [1500, 0], 5000);
  assert.ok(far.get(1) > 2500, "the walk goes round by the bridge");
  for (const [, d] of far) assert.ok(d >= 0);
});

test("a stop far from any street falls back to a straight-line reach", () => {
  const g = walkGraph(buffer),
    zones = [[50000, 50000]];
  const seen = [];
  walkshed(
    g,
    zones,
    [50100, 50000],
    1000,
    (p, r, visit) => {
      const d = Math.hypot(zones[0][0] - p[0], zones[0][1] - p[1]);
      if (d < r) visit(0, d);
    },
    (id, d) => seen.push([id, d]),
  );
  assert.deepEqual(seen, [[0, 100]]);
});

test("driving costs fuel everywhere and parking downtown", () => {
  assert.ok(parkingAt([0, 0]) > 4);
  assert.ok(parkingAt([-72400, 93400]) > 1);
  assert.equal(parkingAt([20000, 0]), 0);
  const fuel = drive.fuel,
    park = drive.parking;
  try {
    drive.fuel = 0;
    drive.parking = [];
    // Without money the car trip is the one the game always drove.
    for (const km of [3, 15, 40]) {
      const old =
        7 + Math.min(15, km) * 2.4 + Math.max(0, km - 15) * 0.98;
      assert.ok(
        Math.abs(carMinutes([0, 30000], [km * 1000, 30000]) - old) < 1e-6,
      );
    }
  } finally {
    drive.fuel = fuel;
    drive.parking = park;
  }
  assert.ok(
    carMinutes([10000, 10000], [0, 0]) > carMinutes([10000, 10000], [20000, 20000]),
    "the same distance costs more ending downtown",
  );
});

const root = new URL("../right-of-way/", import.meta.url);
test("forecasts walk the real streets when the game has them", () => {
  const load = (n) => readFileSync(new URL(n, root));
  const bytes = load("commutes.bin"),
    zones = JSON.parse(load("zones.json")),
    od = new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2),
    raw = load("streets.bin"),
    graph = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length),
    flags = existsSync(new URL("walk.bin", root)) ? new Uint8Array(load("walk.bin")) : null,
    data = { ...census(zones, od), walk: walkGraph(graph, flags) };
  const stops = [];
  for (let y = -6000; y <= 6000; y += 600) stops.push([-800, y]);
  const lines = [{ mode: 0, fare: 1.25, points: stops }],
    state = { lines, sites: [], owned: ["-1,-1", "0,-1", "-1,0", "0,0"] };
  const a = forecast(state, data),
    b = forecast(state, data);
  assert.ok(a.rides > 0);
  assert.equal(a.rides, b.rides);
  // Every cell a stop serves on foot is at least as far along the streets as
  // in a straight line, and no further than the walk limit.
  const near = (p, r, visit) =>
    zones.forEach((z, id) => {
      const d = Math.hypot(z[0] - p[0], z[1] - p[1]);
      if (d < r) visit(id, d);
    });
  const limit = radius[0] * walk.detour;
  walkshed(data.walk, zones, stops[10], limit, near, (id, d) => {
    const straight = Math.hypot(zones[id][0] - stops[10][0], zones[id][1] - stops[10][1]);
    assert.ok(d + 1e-6 >= straight - walk.join, id + ": " + d + " < " + straight);
    assert.ok(d <= limit);
  });
});
