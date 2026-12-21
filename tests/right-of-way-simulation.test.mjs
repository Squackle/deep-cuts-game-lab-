import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { census, forecast } from "../right-of-way/engine.mjs";
import { streets } from "../right-of-way/streets.mjs";
const load = (name) =>
  readFileSync(new URL("../right-of-way/" + name, import.meta.url));
// Run the worker module in-process: it only uses onmessage and postMessage.
const sent = [];
globalThis.self = { postMessage: (m) => sent.push(m) };
await import("../right-of-way/simulation.mjs");
const ask = (m) => {
  globalThis.self.onmessage({ data: structuredClone(m) });
  return sent.pop();
};
const zones = JSON.parse(load("zones.json"));
const od = new Uint16Array(load("commutes.bin").buffer.slice(0));
const graph = load("streets.bin").buffer.slice(0);
ask({ kind: "load", zones, od, graph });
const data = census(zones, od);
const owned = ["-1,-1", "0,-1", "-1,0", "0,0"];
test("background forecasts match the main-thread engine, with parking keyed by site position", () => {
  const road = streets(graph);
  const a = road.snap([-850, 2400]),
    b = road.snap([400, -1990]);
  const line = {
    points: [road.point(a), road.point(b)],
    legs: [road.route(a, b, owned)],
    mode: 0,
    fare: 1.25,
    method: "road",
  };
  const lot = {
    p: line.points[0],
    phase: "open",
    spaces: 400,
    fee: 2,
    ring: [],
  };
  const state = {
    lines: [line],
    sites: [{ phase: "owned", p: [0, 0] }, lot],
    owned,
  };
  const local = forecast(state, data);
  const remote = ask({ id: 4, state }).result;
  assert.equal(remote.rides, local.rides);
  assert.equal(remote.net, local.net);
  assert.deepEqual(remote.stats, local.stats);
  assert.deepEqual(remote.lots, [[1, local.lots.get(lot)]]);
});
test("background routing returns the same road leg", () => {
  const road = streets(graph);
  const a = road.snap([-850, 2400]),
    b = road.snap([400, -1990]);
  const m = ask({ kind: "route", id: 9, from: a, to: b, owned });
  assert.equal(m.id, 9);
  assert.deepEqual(m.leg, road.route(a, b, owned));
  assert.equal(
    ask({ kind: "route", id: 10, from: a, to: b, owned: [] }).leg,
    null,
  );
});
