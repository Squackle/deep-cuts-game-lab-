// City reactions (Realistic): neighbours along new above-ground track push
// back with hearings and noise walls; a deep tunnel disturbs nobody.
import test from "node:test";
import assert from "node:assert/strict";
import { heard, most, perWorker, reaction } from "../right-of-way/reactions.mjs";
import { startWork } from "../right-of-way/works.mjs";
import { setMode } from "../right-of-way/modes.mjs";
import { setTune } from "../right-of-way/settings.mjs";

// A dense street: a zone every 100 m along y = 0 and 100 m off it, 30
// commuting workers each.
const zones = [],
  home = [];
for (let x = 0; x <= 5000; x += 100)
  for (const y of [-100, 100, 900]) zones.push([x, y]), home.push(30);
const path = [
  [0, 0],
  [5000, 0],
];

test("surface and elevated track draw objections; a deep tunnel and buses none", () => {
  const surface = reaction(2, [{ path, kind: "surface" }], zones, home),
    elevated = reaction(2, [{ path, kind: "elevated" }], zones, home),
    deep = reaction(2, [{ path, kind: "deep" }], zones, home),
    bus = reaction(0, [{ path, kind: "road" }], zones, home);
  // The zones 900 m away are out of earshot.
  assert.equal(surface.people, 51 * 2 * 30 * perWorker);
  assert.ok(surface.months > 0 && surface.cost > 0);
  assert.ok(elevated.months > surface.months);
  assert.ok(elevated.cost > surface.cost);
  assert.deepEqual(deep, { people: 0, km: 0, months: 0, cost: 0 });
  assert.equal(bus.months, 0);
  assert.ok(heard.elevated > heard.surface);
});

test("a zone is counted once across the route, and hearings are capped", () => {
  const twice = reaction(2, [{ path, kind: "surface" }, { path, kind: "surface" }], zones, home);
  const once = reaction(2, [{ path, kind: "surface" }], zones, home);
  assert.equal(twice.people, once.people);
  const crowd = home.map(() => 1e6);
  assert.equal(reaction(2, [{ path, kind: "elevated" }], zones, crowd).months, most);
  assert.equal(reaction(2, [], zones, home).months, 0);
});

test("hearings add months to the work's start", () => {
  setMode("real");
  setTune({});
  const s = { works: [], month: 0 };
  const a = startWork(s, { points: path, mode: 2, method: "surface", km: 5 }),
    b = startWork(s, { points: path, mode: 2, method: "surface", km: 5, extra: 7 });
  assert.equal(b.months - a.months, 7);
  assert.equal(b.done - a.done, 7);
});
