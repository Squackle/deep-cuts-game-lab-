import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { quote, distance } from "../right-of-way/engine.mjs";
import { streets } from "../right-of-way/streets.mjs";
import {
  area,
  validSite,
  project,
  impact,
  footprints,
  band,
  overlaps,
  hasRate,
} from "../right-of-way/land.mjs";
const load = (name) =>
  readFileSync(new URL("../right-of-way/" + name, import.meta.url));
const owned = ["-1,-1", "0,-1", "-1,0", "0,0"];
const ring = [
  [-948, 1855],
  [-838, 1855],
  [-844, 1964],
  [-948, 1959],
];
test("road graph uses connected Austin streets, respects locked districts and prices routed distance", () => {
  const road = streets(load("streets.bin").buffer);
  const a = road.snap([-850, 2400]),
    b = road.snap([400, -1990]);
  const points = [road.point(a), road.point(b)];
  const leg = road.route(a, b, owned);
  assert.ok(leg.length > 20);
  assert.deepEqual(leg[0], points[0]);
  assert.deepEqual(leg.at(-1), points[1]);
  assert.ok(leg.every((p, i) => !i || distance(p, leg[i - 1]) < 63));
  assert.equal(road.route(a, b, []), null);
  assert.equal(road.snap([100000, 200000]), -1);
  const bus = quote({ points, legs: [leg], mode: 0 }, owned);
  assert.ok(bus.km > distance(...points) / 1000);
  const price = (method) =>
    quote(
      { points, method, legs: method === "cut" ? [leg] : undefined, mode: 2 },
      owned,
    ).cost;
  assert.ok(
    price("deep") > price("cut") &&
      price("cut") > price("elevated") &&
      price("elevated") > price("surface"),
  );
});
test("real footprints are hit by area and track exactly once even after clearing", () => {
  const db = footprints(gunzipSync(load("buildings.bin")).buffer);
  const site = impact(ring, false, db, new Set());
  assert.equal(site.hits.length, 10);
  assert.ok(site.cost > site.land && site.clear > 0);
  const cleared = new Set(site.hits.map((v) => v.id));
  const again = impact(ring, false, db, cleared);
  assert.equal(again.clear, 0);
  assert.equal(again.improvements, 0);
  const [a, b] = site.hits[0].ring;
  const track = impact([a, b, a], true, db, new Set());
  assert.ok(track.hits.some((v) => cleared.has(v.id)));
  assert.equal(new Set(track.hits.map((v) => v.id)).size, track.hits.length);
  assert.equal(hasRate([0, 0]), false);
  assert.equal(hasRate([-72200, 95000]), true);
});
test("site checks reject water, overlap, self intersection and surface right of way", () => {
  const s = { owned, sites: [], lines: [], stations: [] };
  assert.equal(
    validSite(ring, s, () => false),
    "",
  );
  assert.ok(validSite(ring, s, () => true));
  assert.ok(validSite([ring[0], ring[2], ring[1], ring[3]], s, () => false));
  assert.ok(validSite(ring, { ...s, sites: [{ ring }] }, () => false));
  assert.ok(overlaps(ring, ring));
  assert.ok(band([-970, 1900], [-800, 1900], ring));
  assert.ok(
    validSite(
      ring,
      {
        ...s,
        lines: [
          {
            method: "surface",
            points: [
              [-970, 1900],
              [-800, 1900],
            ],
          },
        ],
      },
      () => false,
    ),
  );
});
test("custom projects change intensity, programme, budget and employment", () => {
  const plan = { use: 0, coverage: 50, share: 60, stories: 4 };
  const low = project(area(ring), plan),
    mixed = project(area(ring), { ...plan, stories: 12, use: 3 });
  assert.ok(
    mixed.cost > low.cost * 3 &&
      mixed.jobs > 0 &&
      mixed.homes > 0 &&
      low.jobs === 0,
  );
  assert.ok(project(area(ring), { ...plan, use: 1 }).homes === 0);
  assert.ok(project(area(ring), { ...plan, coverage: 40 }).cost < low.cost);
});
test("track land near open stations costs more, and only through the lift game.mjs sets", async () => {
  const { liftLand } = await import("../right-of-way/land.mjs");
  const path = [[-948, 1855], [-948, 2855]];
  const plain = impact(path, true, { query() {} }, new Set()).land;
  liftLand(() => 1.4);
  const lifted = impact(path, true, { query() {} }, new Set()).land;
  liftLand(null);
  assert.ok(plain > 0);
  assert.ok(Math.abs(lifted - plain * 1.4) < 1e-9);
  assert.equal(impact(path, true, { query() {} }, new Set()).land, plain);
});
