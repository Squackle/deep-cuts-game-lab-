// Max profit in the Money tab: every line's fare, rate and off-peak discount
// set for the most money a month, by the same forecast the game runs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { census, forecast } from "../right-of-way/engine.mjs";
import { between, dials, optimize, plan, valueOf } from "../right-of-way/fareopt.mjs";
import { fareTrials } from "../right-of-way/finance.mjs";

const load = (name) => readFileSync(new URL("../right-of-way/" + name, import.meta.url));
const bytes = load("commutes.bin");
const data = census(
  JSON.parse(load("zones.json")),
  new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2),
);
const owned = [];
for (let x = -30; x < 10; x++) for (let y = -10; y < 30; y++) owned.push(x + "," + y);
const north = {
  id: 1,
  mode: 0,
  fare: 2.5,
  method: "road",
  fareKind: "flat",
  offPeak: 0,
  opened: 0,
  points: [[0, 800], [0, -300], [600, -1300], [1250, -2250], [900, -3600], [600, -5000], [800, -7000], [1000, -9000]],
};
const regional = {
  id: 2,
  mode: 3,
  fare: 3,
  method: "surface",
  fareKind: "km",
  perKm: 0.1,
  offPeak: 0,
  opened: 0,
  points: [[-10, -300], [-9400, 20200], [-19200, 42500], [-36700, 62700], [-72200, 93500]],
};
const state = (lines) => ({ lines, sites: [], owned, cash: 850, month: 120 });
// As the Money tab counts it: build grants left out.
const net = (lines) => {
  const r = forecast(state(lines), data);
  return r.net - (r.build || 0);
};
const evaluate = async (nets) => nets.map(net);

test("each line offers its fare, its rate and the off-peak discount", () => {
  assert.deepEqual(dials(north).map((d) => d.key), ["fare", "offPeak"]);
  assert.deepEqual(dials(regional).map((d) => d.key), ["fare", "perKm", "offPeak"]);
  assert.deepEqual(dials({ ...north, fareKind: "zone" }).map((d) => d.key), ["fare", "perZone", "offPeak"]);
  assert.ok(dials(north)[0].trials.includes(2.5), "the fare now is always tried");
  assert.equal(valueOf(regional, "perKm"), 0.1);
  assert.equal(valueOf({ mode: 0 }, "offPeak"), 0);
});

test("the finer look tries halfway to each neighbour on the grain", () => {
  assert.deepEqual(between([0, 1, 2, 3], 2, 0.05), [1.5, 2.5]);
  assert.deepEqual(between([0, 1, 2, 3], 0, 0.05), [0.5]);
  assert.deepEqual(between([0, 0.05, 0.1], 0.05, 0.05), [], "nothing finer than the grain");
  assert.deepEqual(between([0, 0.1, 0.2], 0.1, 0.01), [0.05, 0.15]);
});

test("a made-up network finds each line's peak and counts the gain", async () => {
  // Line 0 earns most at $3, line 1 at $1.75, no discount best for either.
  const fake = async (nets) =>
    nets.map((ls) => -((ls[0].fare - 3) ** 2) - (ls[1].fare - 1.75) ** 2 - ls[0].offPeak - ls[1].offPeak);
  const lines = [
    { mode: 0, fare: 1, fareKind: "flat", offPeak: 0.25 },
    { mode: 0, fare: 4, fareKind: "flat", offPeak: 0 },
  ];
  const steps = [];
  const out = await optimize(lines, fake, { step: (d, t) => steps.push([d, t]) });
  assert.equal(out.lines[0].fare, 3);
  assert.equal(out.lines[1].fare, 1.75);
  assert.equal(out.lines[0].offPeak, 0);
  assert.ok(out.to > out.from);
  assert.ok(Math.abs(out.to) < 1e-12);
  assert.deepEqual(
    out.changes.map((c) => [c.i, c.key, c.from, c.to]),
    [[0, "fare", 1, 3], [0, "offPeak", 0.25, 0], [1, "fare", 4, 1.75]],
  );
  // The lines passed in stay as they were.
  assert.equal(lines[0].fare, 1);
  assert.ok(steps.length > 3 && steps.every(([d, t]) => d <= t));
  assert.ok(steps.at(-1)[1] === plan(lines));
});

test("ties keep the fare as it is", async () => {
  const flat = async (nets) => nets.map(() => 5);
  const out = await optimize([{ ...north }], flat);
  assert.deepEqual(out.changes, []);
  assert.equal(out.from, out.to);
});

test("stop gives up without changing anything", async () => {
  let calls = 0;
  const out = await optimize([{ ...north }], evaluate, { stop: () => ++calls > 2 });
  assert.equal(out, null);
});

test("on the real forecast, max profit earns at least as much as any single fare test", async () => {
  const lines = [north, regional].map((l) => ({ ...l }));
  const out = await optimize(lines, evaluate, { fine: 1 });
  console.log(
    "from",
    out.from.toFixed(4),
    "to",
    out.to.toFixed(4),
    out.changes.map((c) => c.i + ":" + c.key + " " + c.from + "→" + c.to).join(", "),
  );
  assert.ok(out.to >= out.from);
  // The result is what the forecast says for the lines it returns.
  assert.ok(Math.abs(net(out.lines) - out.to) < 1e-9);
  // Better than (or equal to) the best of the old one-line fare test on the bus.
  const test0 = Math.max(...fareTrials(north).map((f) => net([{ ...north, fare: f }, regional])));
  assert.ok(out.to >= test0 - 1e-9, "beats the single-line test");
});
