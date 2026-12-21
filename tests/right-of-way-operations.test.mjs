import test from "node:test";
import assert from "node:assert/strict";
import { project } from "../right-of-way/land.mjs";
import {
  income,
  advance,
  lease,
  parking,
} from "../right-of-way/operations.mjs";
test("expiring leases lose occupancy and managers renew", () => {
  const site = { rent: 0.2, phase: "open", term: 1, occupancy: 0.9 };
  const managed = { ...site };
  advance(site, false);
  advance(managed, true);
  assert.ok(income(managed) > income(site));
  assert.equal(managed.term, 12);
  lease(site, "market");
  assert.ok(site.occupancy > 0.85);
  lease(site, 1.2);
  const before = site.occupancy;
  advance(site, false);
  assert.ok(site.occupancy < before);
});
test("parking is sensitive to fees, reachable service and remaining capacity", () => {
  const lot = { phase: "open", spaces: 1000, p: [250, 0] },
    lines = [
      {
        points: [
          [0, 0],
          [2000, 0],
        ],
        fare: 1.25,
      },
    ];
  const cars = (limit = 10000) =>
    parking([lot], lines, [{ limit, rides: 0 }]).get(lot).cars;
  assert.equal(cars(), 151);
  assert.equal(cars(10), 5);
  lot.fee = 5;
  assert.ok(cars() < 151);
  lot.p = [5000, 0];
  assert.equal(cars(), 0);
  const p = project(5000, { coverage: 80, stories: 2, use: 4 });
  assert.ok(p.spaces > 200 && p.cost > 0 && p.homes === 0);
});
