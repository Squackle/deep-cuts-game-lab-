import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { streets } from "../right-of-way/streets.mjs";
import { heightAt, putDesign } from "../right-of-way/depth.mjs";
import { section, alignment, tightest } from "../right-of-way/engineering.mjs";
import { quote } from "../right-of-way/engine.mjs";
import { startWork, assign } from "../right-of-way/works.mjs";

const owned = ["-1,-1", "0,-1", "-1,0", "0,0"];
function build(line) {
  const s = {
    month: 1,
    lines: [],
    works: [],
    stations: line.points.map((p) => ({ p })),
  };
  const w = startWork(s, { ...line, km: quote(line, owned).km });
  w.ready = true;
  const saved = JSON.parse(JSON.stringify(s));
  return assign(saved, saved.works[0], null);
}

test("Austin express uses highway links, bars stops there and saves running time", () => {
  const data = (name) =>
    readFileSync(new URL("../right-of-way/" + name + ".bin", import.meta.url));
  const graph = streets(Uint8Array.from(data("streets")).buffer, data("walk"));
  const ids = [
    [-850, 2410],
    [500, -2050],
  ].map((p) => graph.snap(p, 180, owned, true));
  const points = ids.map(graph.point);
  const route = (k) => graph.route(...ids, owned, k);
  assert.equal(route("local").highway || 0, 0);
  const leg = route("express");
  assert.ok(leg.highway > 4);
  assert.ok(leg.some((p) => !graph.canStop(graph.snap(p, 0))));
  assert.ok(ids.every(graph.canStop));
  const line = { mode: 0, policy: "express", fare: 1, points, legs: [leg] };
  const baseline = quote(line, owned);
  putDesign(line, ...points, { highway: leg.highway });
  const opened = build(line);
  assert.equal(opened.policy, line.policy);
  const q = quote(opened, owned);
  assert.equal(q.highway, leg.highway);
  assert.ok(q.times.at(-1) < baseline.times.at(-1));
});

test("profile, quote, saved service and GeoJSON use the same curved alignment and heights", () => {
  const [a, b, c] = [
    [0, 0],
    [1000, 0],
    [1250, 0],
  ];
  const line = {
    mode: 2,
    method: "elevated",
    fare: 2,
    points: [a, b, c],
    legs: [
      [a, [500, 200], b],
      [b, c],
    ],
  };
  const normal = quote(line, owned);
  assert.equal(heightAt(line, 0), 8);
  putDesign(line, a, b, { kind: "elevated", height: 32 });
  const raised = quote(line, owned);
  assert.ok(raised.cost > normal.cost);
  assert.equal(raised.steep.length, 1);
  putDesign(line, b, c, { kind: "elevated", height: 30 });
  assert.equal(quote(line, owned).steep.length, 0);
  const opened = build(line);
  assert.equal(heightAt({ ...opened, points: [c, b, a] }, 0), 30);
  const profile = section(opened, (p) => p[0] > 800);
  assert.ok(profile.runs[1].rows[0].water);
  assert.ok(profile.peak > 0 && profile.peak <= 0.050001);
  assert.equal(
    profile.runs[0].rows.at(-1).track,
    profile.runs[1].rows[0].track,
  );
  assert.ok(tightest(opened.legs).r > 0);
  assert.ok(Math.abs(profile.length / 1000 - raised.km) < 0.001);
  const features = alignment(opened).features;
  assert.equal(features[0].properties.heightMetres, 32);
  assert.ok(features[0].geometry.coordinates.length > 3);
  assert.deepEqual(
    features[0].geometry.coordinates.at(-1),
    features[1].geometry.coordinates[0],
  );
});
