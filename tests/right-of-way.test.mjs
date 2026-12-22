import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { forecast, census, quote, tile } from "../right-of-way/engine.mjs";
const load = (name) =>
  readFileSync(new URL("../right-of-way/" + name, import.meta.url));
const bytes = load("commutes.bin");
const data = census(
  JSON.parse(load("zones.json")),
  new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2),
);
const points = [
  [-850, 2410],
  [-10, -300],
  [500, -2050],
];
const owned = ["-1,-1", "0,-1", "-1,0", "0,0"];
const line = { mode: 0, points, fare: 1.25 };
function run(lines, sites = []) {
  return forecast({ lines, sites, owned }, data);
}
test("Texas commute extract conserves home and job totals", () => {
  assert.equal(data.total, 1771745);
  for (const a of [data.home, data.work])
    assert.equal(
      a.reduce((n, v) => n + v),
      data.total,
    );
});
test("Austin OD model responds to fare, avoids duplicate passengers, and needs both endpoints", () => {
  const first = run([line]);
  assert.ok(first.rides > 0);
  assert.equal(first.rides, run([line, line]).rides);
  assert.equal(run([{ ...line, points: [points[0]] }]).rides, 0);
  assert.ok(run([{ ...line, fare: 4 }]).rides < first.rides);
  assert.equal(run([{ ...line, fare: 0 }]).farebox, 0);
  assert.equal(first.farebox, (first.rides * 22 * 1.25) / 1e6);
  assert.ok(
    run(
      [line],
      [{ phase: "open", p: points[0], residents: 1000, jobs: 0, rent: 0.2 }],
    ).rides > first.rides,
  );
});
test("intercity rights cover locked crossings but do not charge inside unlocked Austin", () => {
  assert.equal(quote(line, owned).rights, 0);
  const sa = [-72200, 93500];
  const express = { mode: 4, fare: 20, points: [[0, 0], sa] };
  assert.ok(quote(express, [...owned, tile(sa)]).rights > 100);
  assert.ok(run([express]).rides > 0);
});
