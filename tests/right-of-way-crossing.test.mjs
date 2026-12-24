import test from "node:test";
import assert from "node:assert/strict";
import { shortcuts, linkCost } from "../right-of-way/crossing.mjs";
import { census, commuteNetwork } from "../right-of-way/engine.mjs";
import { setTune, defaults } from "../right-of-way/settings.mjs";

// Two parallel walks 500 m apart with no pedestrian connection.
const zones = [
  [0, 0],
  [100, 0],
  [0, 500],
  [100, 500],
];
const data = census(zones, [2, 1, 5]);
data.walk = {
  x: [0, 100, 0, 100],
  y: [0, 0, 500, 500],
  to: [1, 0, 3, 2],
  off: [0, 1, 2, 3, 4],
  len: [100, 100, 100, 100],
  order: [0, 1, 2, 3],
  keys: zones.map(([, y]) => 4000 * 8192 + 4000 + Math.floor(y / 250)),
};
const line = { mode: 0, points: [zones[0], [2000, 0]], fare: 1 };
const owned = ["0,0"];
test("crossings respect locked endpoints and compare costs", () => {
  assert.deepEqual(shortcuts(data.walk, line, zones[0], []), []);
  const [opt] = shortcuts(data.walk, line, zones[0], owned);
  assert.equal(opt.direction, "S");
  assert.equal(opt.span, 500);
  assert.ok(linkCost(opt.span, "bridge") < linkCost(opt.span, "tunnel"));
});
test("real street reach crosses the barrier on this platform only, cache includes upgrades", () => {
  const access = (kind) => {
    const platforms = kind
      ? { "0,0": { crossings: [{ kind, to: zones[2] }] } }
      : {};
    return commuteNetwork({ lines: [{ ...line, platforms }], owned }, data)
      .access[2]?.[2];
  };
  assert.equal(access(), undefined);
  assert.equal(access("bridge"), 590 / 80);
  assert.equal(access("tunnel"), 545 / 80);
  assert.equal(access(), undefined);
});
test("crossing costs match built projects", () => {
  setTune({ ...defaults });
  // Network Rail: a station footbridge with two lifts costs about £3-4M.
  const bridge = linkCost(30, "bridge");
  assert.ok(bridge >= 4 && bridge <= 6, String(bridge));
  // Charlotte's 85 m bridge over I-277 cost $16.4M; Santa Clara's Caltrain
  // undercrossing $13.8M in 2017.
  setTune({ ...defaults, prices: "us" });
  assert.ok(Math.abs(linkCost(85, "bridge") - 16.4) < 2);
  assert.ok(Math.abs(linkCost(24, "tunnel") - 13.8) < 2);
  setTune({ ...defaults });
});
