import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { streets } from "../right-of-way/streets.mjs";
import {
  airports,
  blocked,
  buildAirside,
  passengerAirport,
  roadConflict,
  servesAirport,
  setAeroways,
  setAirside,
  terminalStop,
} from "../right-of-way/airports.mjs";

const load = (name) =>
  readFileSync(new URL("../right-of-way/" + name, import.meta.url));

// Tiny TIGER road graph with the same signed coordinate deltas as a map pack.
function graph(points, edges) {
  const buf = Buffer.alloc(4 + edges.length * 22);
  buf.writeUInt32LE(points.length);
  edges.forEach(([a, b], i) => {
    const k = 4 + 22 * i;
    buf.writeUInt32LE(a, k);
    buf.writeUInt32LE(b, k + 4);
    buf.writeUInt32LE(2, k + 8);
    for (let axis = 0; axis < 2; axis++) {
      buf.writeInt32LE(points[a][axis], k + 12 + 4 * axis);
      buf.writeInt8(points[b][axis] - points[a][axis], k + 20 + axis);
    }
  });
  return streets(buf.buffer);
}

test("bus and BRT use a terminal street inside the estimated airfield but detour around actual aprons", () => {
  const [a, b, c, d] = [
    [950, 0],
    [1050, 0],
    [950, 100],
    [1050, 100],
  ];
  const roads = graph(
    [a, b, c, d],
    [
      [0, 1],
      [0, 2],
      [2, 3],
      [3, 1],
    ],
  );
  setAirside([
    {
      code: "TEST",
      x0: 900,
      y0: -50,
      cell: 50,
      w: 4,
      h: 4,
      air: new Uint8Array(16).fill(1),
    },
  ]);
  assert.ok(blocked([[a, b]], 2, "surface"));
  assert.equal(blocked([[a, b]], 0, "road"), null);
  // The crossing starts in another spatial bucket than the apron.
  setAeroways({ aprons: [[1010, -15, 1025, -15, 1025, 15, 1010, 15]] });
  assert.equal(roadConflict(a, b)[1], "apron");
  for (const policy of ["fastest", "local", "express", "manual"]) {
    const route = roads.route(0, 1, null, policy);
    assert.deepEqual(route, [a, c, d, b]);
    assert.equal(blocked([route], 1, "road"), null);
    assert.deepEqual(roads.route(1, 0, null, policy), [b, d, c, a]);
  }
  assert.equal(graph([a, b], [[0, 1]]).route(0, 1, null, "fastest"), null);
  assert.equal(blocked([[a, b]], 2, "deep"), null);
  setAeroways({});
  setAirside([]);
  assert.deepEqual(roads.route(0, 1, null, "fastest"), [a, b]);
});

test("a terminal tap skips an isolated airport road and respects district ownership", () => {
  const points = [
    [0, 0],
    [20, 0],
    ...Array.from({ length: 10 }, (_, i) => [100 + i * 100, 0]),
  ];
  const roads = graph(points, [
    [0, 1],
    ...Array.from({ length: 9 }, (_, i) => [2 + i, 3 + i]),
  ]);
  assert.equal(
    roads.accessStop([0, 0], 399, null, () => true),
    2,
  );
  assert.equal(
    roads.accessStop([0, 0], 399, [], () => true),
    -1,
  );
});

test("AUS and SAT terminal stops reach downtown on roads, avoiding runway and apron polygons", () => {
  setAeroways(JSON.parse(load("aeroways.json")));
  const roads = streets(
    Uint8Array.from(load("streets.bin")).buffer,
    load("walk.bin"),
  );
  buildAirside((p, r) => !!roads.near(p, r));
  for (const a of airports) {
    const start = terminalStop(roads, a.terminal, null);
    assert.ok(start >= 0, a.code);
    assert.equal(servesAirport(roads.point(start)), a);
    const downtown = a.code === "AUS" ? [0, 0] : [-73300, 92500];
    const end = roads.snap(downtown, 400, null, true);
    const leg = roads.route(start, end, null, "fastest");
    assert.ok(leg?.length > 2, a.code);
    assert.equal(blocked([leg], 0, "road"), null);
  }
});

test("the Gulf map projects MSY onto its north passenger curb", () => {
  const a = passengerAirport(
    { code: "MSY", terminal: [495949, -22162] },
    {
      origin: [-95.389, 29.786],
      kx: 96613.16537871826,
      ky: 110900,
    },
  );
  assert.ok(Math.abs(a.terminal[1] + 23417) < 2);
  assert.ok(Math.abs(a.terminal[0] - 495821) < 2);
});
