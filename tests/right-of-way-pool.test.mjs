// Max profit tries fare settings on extra forecast workers side by side. The
// workers load the region without the street graph and answer with the month's
// net only, which must match the engine's.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { census, forecast } from "../right-of-way/engine.mjs";
import { createPool, poolSize } from "../right-of-way/pool.mjs";
import { optimize } from "../right-of-way/fareopt.mjs";

const load = (name) => readFileSync(new URL("../right-of-way/" + name, import.meta.url));
const sent = [];
globalThis.self = { postMessage: (m) => sent.push(m) };
await import("../right-of-way/simulation.mjs");
const zones = JSON.parse(load("zones.json"));
const od = new Uint16Array(load("commutes.bin").buffer.slice(0));
self.onmessage({ data: { kind: "load", zones, od, old: null } });
const data = census(zones, od);
const save = JSON.parse(readFileSync(new URL("./fixtures/right-of-way-crash-save.json", import.meta.url)));
const base = {
  sites: save.sites,
  owned: save.owned,
  manager: save.manager,
  month: save.month,
  traffic: save.traffic,
  growth: save.growth,
  cash: save.cash,
  debt: save.debt,
  cut: save.cut,
};
const netOf = (state) => {
  const r = forecast(state, data);
  return r.net - (r.build || 0);
};

test("a net-only worker answer matches the engine, loaded without streets", () => {
  const state = structuredClone({ ...base, lines: save.lines });
  self.onmessage({ data: { kind: "net", id: 7, state } });
  const m = sent.pop();
  assert.equal(m.id, 7);
  assert.equal(m.net, netOf(state));
});

test("forecasts repeat exactly once each zone's pull on new projects is kept", () => {
  const state = { ...base, lines: save.lines };
  const a = forecast(state, data).net,
    b = forecast(state, data).net;
  assert.equal(a, b);
  assert.ok(Number.isFinite(a));
});

// A stand-in worker: answers a little later, like a real one.
function fake(log) {
  const w = {
    postMessage(m) {
      log.push(m.id);
      setTimeout(() => w.onmessage({ data: { id: m.id, net: netOf(m.state) } }), 1);
    },
    terminate() {
      w.dead = true;
    },
  };
  return w;
}

test("the pool spreads jobs over its workers and answers each in order asked", async () => {
  const logs = [[], [], []],
    made = [];
  const pool = createPool(() => {
    const w = fake(logs[made.length]);
    made.push(w);
    return w;
  }, 3);
  assert.equal(pool.size, 3);
  const fares = [0, 1, 2, 3, 4, 5];
  const nets = fares.map((f) => save.lines.map((l, j) => (j ? l : { ...l, fare: f })));
  const got = await Promise.all(nets.map((lines) => pool.run({ ...base, lines })));
  assert.deepEqual(got, nets.map((lines) => netOf({ ...base, lines })));
  assert.ok(logs.every((l) => l.length >= 1), "every worker took a job");
  pool.close();
  assert.ok(made.every((w) => w.dead));
  assert.ok(Number.isNaN(await pool.run({ ...base, lines: save.lines })), "a closed pool answers NaN");
});

test("Max profit on the pool lands where the one-at-a-time run does", async () => {
  const lines = save.lines.slice(0, 3);
  const serial = await optimize(lines, async (nets) => nets.map((n) => netOf({ ...base, lines: n })));
  const pool = createPool(() => fake([]), 3);
  const side = await optimize(lines, (nets) => Promise.all(nets.map((n) => pool.run({ ...base, lines: n }))));
  pool.close();
  assert.equal(side.to, serial.to);
  assert.deepEqual(side.changes, serial.changes);
});

test("one worker per spare core, at most two on phones short of memory", () => {
  assert.equal(poolSize({ hardwareConcurrency: 8, deviceMemory: 8 }), 4);
  assert.equal(poolSize({ hardwareConcurrency: 8, deviceMemory: 4 }), 2);
  assert.equal(poolSize({ hardwareConcurrency: 2 }), 1);
  assert.equal(poolSize({}), 1);
});
