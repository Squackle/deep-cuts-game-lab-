import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { census } from "../right-of-way/engine.mjs";
import { aims, cities, measure, short } from "../right-of-way/aims.mjs";

const load = (f) => readFileSync(new URL("../right-of-way/" + f, import.meta.url));
const b = load("commutes.bin");
const data = census(JSON.parse(load("zones.json")), new Uint16Array(b.buffer, b.byteOffset, b.length / 2));
const limits = JSON.parse(load("limits.json"));

test("cities with goals of their own: the big towns, each at its downtown", () => {
  const list = cities();
  assert.ok(list.length >= 8);
  assert.ok(list.every((c) => c.pop >= aims.city));
  const austin = list.find((c) => c.name === "Austin");
  assert.ok(Math.hypot(...austin.p) < 1000, "Austin's downtown, not its map label");
});

test("goals: nothing built meets none, a line serves part of Austin", () => {
  const none = measure([], data, limits);
  assert.equal(none.map, 0);
  assert.ok(short(none).length > 3);
  const lines = [{ mode: 2, points: [[-10, -300], [260, -1150], [500, -2050], [1500, -4670]], method: "elevated" }];
  const m = measure(lines, data, limits);
  const austin = m.cities.find((c) => c.name === "Austin");
  assert.ok(austin.served > 0 && austin.served < aims.served);
  assert.ok(m.access > none.access, "more jobs in reach than on foot");
  assert.ok(austin.gaps.length > 0, "where Austin's unserved people live");
  assert.equal(m.hsr[0].ok, false);
  const hs = measure([...lines, { mode: 4, points: [[-10, -300], cities().find((c) => c.name === "San Antonio").p], method: "elevated" }], data, limits, { full: false });
  assert.equal(hs.hsr[0].ok, true);
});
