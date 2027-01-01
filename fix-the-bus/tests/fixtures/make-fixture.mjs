// Builds testville.json: a small made-up grid city in the same format the
// city maps task writes, so the engine and play screen can be tested before
// real maps land. Run: node fix-the-bus/tests/fixtures/make-fixture.mjs
import {writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";

const LAT0 = 36.15, LON0 = -95.99, KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KY = 110574;
const SIZE = 9000, STEP = 300;            // 9 km square, streets every 300 m
const n = SIZE / STEP + 1;
const lonOf = x => +(LON0 + (x - SIZE / 2) / KX).toFixed(6);
const latOf = y => +(LAT0 - (y - SIZE / 2) / KY).toFixed(6);
const kindOf = k => k % 6 === 0 ? "arterial" : k % 3 === 0 ? "collector" : "local";
const nodes = [], edges = [], id = (i, j) => 1000 + i * n + j;
// A river runs north-south at x ≈ 5.7 km; only arterials cross it.
const river = i => i * STEP > 5600 && i * STEP < 5900;
for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
  if (river(i) && j % 6) continue;
  nodes.push([id(i, j), lonOf(i * STEP), latOf(j * STEP)]);
}
const has = new Set(nodes.map(v => v[0]));
for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
  if (!has.has(id(i, j))) continue;
  if (i + 1 < n && has.has(id(i + 1, j))) edges.push([id(i, j), id(i + 1, j), STEP, kindOf(j)]);
  if (j + 1 < n && has.has(id(i, j + 1)) && !river(i)) edges.push([id(i, j), id(i, j + 1), STEP, kindOf(i)]);
}
// Cells every 450 m. Downtown jobs near (3.9, 4.2) km, a hospital and
// a factory district, homes in rings and two dense suburbs.
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const blob = (x, y, cx, cy, r) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * r * r));
const cells = [];
for (let x = 225; x < SIZE; x += 450) for (let y = 225; y < SIZE; y += 450) {
  const jobs = 9000 * blob(x, y, 3900, 4200, 700) + 2200 * blob(x, y, 7200, 2000, 500)
    + 1800 * blob(x, y, 1500, 7600, 600) + 60 * rand();
  let homes = 900 * blob(x, y, 3900, 4200, 2600) + 700 * blob(x, y, 7400, 6800, 900)
    + 600 * blob(x, y, 1400, 1600, 800) + 80 * rand();
  if (river(Math.round(x / STEP))) homes = 0;
  cells.push({id: "c" + cells.length, lon: lonOf(x), lat: latOf(y), homes: Math.round(homes), jobs: Math.round(jobs)});
}
const city = {v: 1, city: "Testville", state: "OK", bbox: [lonOf(0), latOf(SIZE), lonOf(SIZE), latOf(0)], nodes, edges, cells};
writeFileSync(fileURLToPath(new URL("testville.json", import.meta.url)), JSON.stringify(city));
console.log(nodes.length, "nodes", edges.length, "edges", cells.length, "cells");
