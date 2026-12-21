// District prices in Right of Way: 1.5% of appraised land value, at least $1M
// per 1,000 residents and jobs, never below $1M.
import test from "node:test";
import assert from "node:assert/strict";
import { districtLand, districtPrice, landRate, sqft } from "../right-of-way/land.mjs";
import { rules } from "../right-of-way/economy.mjs";

test("a district costs 1.5% of its appraised land value", () => {
  const land = districtLand("1,0");
  assert.ok(land > 1000, "a suburban Austin district is worth billions of dollars of land");
  assert.equal(districtPrice("1,0"), Math.round(land * rules.districtShare));
});

test("land value adds up one square kilometre at a time", () => {
  let sum = 0;
  for (let a = 500; a < 4000; a += 1000)
    for (let b = 500; b < 4000; b += 1000) sum += landRate([4000 + a, b]) * sqft;
  assert.ok(Math.abs(districtLand("1,0") - sum) < 1e-6);
});

test("downtown costs more than the suburbs, the suburbs more than open country", () => {
  const downtown = districtPrice("0,-1"),
    suburb = districtPrice("1,0"),
    country = districtPrice("2,0");
  assert.ok(downtown > suburb && suburb > country, `${downtown} ${suburb} ${country}`);
  assert.ok(downtown >= 100, "downtown Austin is over $100M");
});

test("busy job centres cost at least $1M per 1,000 residents and jobs", () => {
  assert.equal(districtPrice("2,0", 52000), 52);
  assert.ok(districtPrice("0,-1", 1000) > 1);
});

test("districts outside the study area cost the minimum", () => {
  assert.equal(districtLand("40,-40"), 0);
  assert.equal(districtPrice("40,-40"), rules.districtMin);
});
