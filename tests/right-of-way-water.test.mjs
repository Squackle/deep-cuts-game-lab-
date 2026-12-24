import test from "node:test";
import assert from "node:assert/strict";
import { span, waterBlock, waterCost, wetRuns } from "../right-of-way/water.mjs";

// A strait 4 km wide between x = 1000 and x = 5000, and a 1.5 km lake.
const strait = ([x]) => x > 1000 && x < 5000,
  lake = ([x]) => x > 1000 && x < 2500;
const across = [[[0, 0], [6000, 0]]];

test("open water is measured in stretches", () => {
  const r = wetRuns(across[0], strait);
  assert.equal(r.length, 1);
  assert.ok(Math.abs(r[0] - 4000) <= 100, String(r[0]));
});

test("a short span is bridged and paid for; a long one needs a tunnel or can't be crossed", () => {
  const lakeLeg = [[[0, 0], [6000, 0]]];
  assert.equal(waterBlock(lakeLeg, 2, "surface", lake), null);
  assert.ok(waterCost(lakeLeg, 2, "elevated", lake) > 300);
  assert.deepEqual(waterBlock(across, 2, "elevated", strait).slice(0, 1), ["water"]);
  assert.equal(waterBlock(across, 2, "deep", strait), null, "a 4 km tunnel is allowed");
  assert.ok(waterCost(across, 2, "deep", strait) > 2000);
  assert.ok(waterBlock([[[0, 0], [9000, 0]]], 3, "deep", ([x]) => x > 1000 && x < 8000), "7 km is too far");
  assert.ok(span.bridge < span.tunnel);
});

test("buses use the street bridges already there", () => {
  assert.equal(waterBlock(across, 0, "road", strait), null);
  assert.equal(waterCost(across, 1, "road", strait), 0);
});
