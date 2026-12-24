import test from "node:test";
import assert from "node:assert/strict";
import { limited } from "../right-of-way/service.mjs";
import { install, stationRadius } from "../right-of-way/service-rules.mjs";
import { routes, quote } from "../right-of-way/engine.mjs";
import { prices } from "../right-of-way/fares.mjs";

const local = () => ({
  id: 7,
  mode: 0,
  fare: 2,
  points: [
    [0, 0],
    [500, 100],
    [1000, 0],
  ],
});
test("service improvements survive extensions and reduce dwell", () => {
  const l = local(),
    p = l.points[1];
  const time = quote(l, []).times.at(-1);
  install(l, p, "level");
  install(l, p, "bike");
  assert.ok(quote(l, []).times.at(-1) < time);
  l.points.unshift([-500, 0]);
  assert.equal(stationRadius(l, l.points[2]), 1150);
  assert.equal(stationRadius(l, l.points[1]), 800);
});
test("timed platform changes transfer cost but leaves first wait intact", () => {
  const a = local(),
    b = {
      ...local(),
      points: [
        [1000, 0],
        [2000, 0],
      ],
    };
  const route = () => routes([a, b], [quote(a, []), quote(b, [])]);
  const old = route();
  install(b, b.points[0], "pulse");
  const now = route();
  assert.deepEqual(now.wait, old.wait);
  assert.ok(now.time[4] < old.time[4]);
});
test("limited service preserves alignment and never skips a portal", () => {
  const l = local();
  l.pass = "student";
  const { draft } = limited(l, 2, 1, []);
  assert.deepEqual(draft.legs, [l.points]);
  assert.equal(prices([draft])[0].base, 1.7);
  assert.ok(draft.cost > 0);
  assert.equal(
    limited({ ...l, mode: 2, kinds: ["deep", "surface"] }, 2, 1, []),
    null,
  );
});

test("rail overlays cost passing loops and reuse them", () => {
  const l = { ...local(), mode: 2, method: "surface" };
  const plan = limited(l, 2, 0, []);
  assert.ok(plan.loopCost > 0);
  l.platforms = { "500,100": { loop: true } };
  assert.equal(limited(l, 2, 0, []).loopCost, 0);
});
test("standby costs money and vehicle length is limited by shortest platform", () => {
  const l = local();
  const base = quote(l, []);
  l.reserveFleet = true;
  assert.ok(quote(l, []).expense > base.expense);
  for (const p of l.points) install(l, p, "long");
  assert.equal(quote(l, []).capacity, 84);
  l.points.push([2000, 0]);
  assert.equal(quote(l, []).capacity, 60);
});
