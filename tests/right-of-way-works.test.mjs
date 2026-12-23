import test from "node:test";
import assert from "node:assert/strict";
import {
  advanceWorks,
  assign,
  buildMonths,
  join,
  migrateWorks,
  progress,
  openReady,
  startWork,
  targets,
  workAt,
  workOn,
} from "../right-of-way/works.mjs";
import { recipes } from "../right-of-way/sound.mjs";

const [a, b, c, e] = [
  [0, 0],
  [1000, 0],
  [2000, 0],
  [3000, 500],
];
const route = (points) => ({
  points,
  legs: points.slice(1).map((p, i) => [points[i], p]),
});
const state = (extra = {}) =>
  migrateWorks({
    month: 4,
    lines: [],
    stations: [],
    ...extra,
  });
const bus = (points) => ({
  ...route(points),
  mode: 0,
  method: "road",
  fare: 1.25,
});

test("build time grows with length and is slower underground", () => {
  assert.equal(buildMonths(0, "road", 12), 1, "bus stops take a month");
  assert.ok(buildMonths(2, "cut", 6) > buildMonths(2, "cut", 1));
  assert.ok(buildMonths(2, "deep", 4) > buildMonths(2, "surface", 4));
  assert.ok(buildMonths(2, "elevated", 4) > buildMonths(2, "surface", 4));
  assert.ok(buildMonths(4, "surface", 400) <= 180, "never past fifteen years");
  // Close to real projects: a 15 km tram line takes about three years, the
  // same in a deep tunnel about six, a BRT line one to two.
  assert.ok(buildMonths(2, "surface", 15) >= 30 && buildMonths(2, "surface", 15) <= 48);
  assert.ok(buildMonths(2, "deep", 15) >= 60 && buildMonths(2, "deep", 15) <= 96);
  assert.ok(buildMonths(1, "road", 10) >= 9 && buildMonths(1, "road", 10) <= 24);
  assert.ok(buildMonths(1, "road", 0) >= 1);
});

test("older saves load with no works and every station built", () => {
  const s = migrateWorks({ lines: [], stations: [{ p: a }] });
  assert.deepEqual(s.works, []);
  assert.equal(s.nextWork, 1);
  assert.equal(workAt(s, a), null);
  const bad = migrateWorks({ works: [null, { id: 3, points: [a] }] });
  assert.deepEqual(bad.works, [], "broken works are dropped");
});

test("a confirmed route builds over months, then its planned stations are built", () => {
  const s = state({
    stations: [{ p: a, plan: true }, { p: b, plan: true }, { p: e, plan: true }],
  });
  const w = startWork(s, {
    ...route([a, b]),
    mode: 2,
    method: "cut",
    fare: 2.5,
    cost: 120,
    km: 1,
  });
  assert.equal(w.months, buildMonths(2, "cut", 1));
  assert.equal(w.done, 4 + w.months);
  assert.equal(progress(w, 4), 0);
  assert.ok(progress(w, 4, 0.5) > 0, "moves within the month");
  assert.equal(workAt(s, a), w);
  for (s.month = 5; s.month < w.done; s.month++)
    assert.deepEqual(advanceWorks(s), []);
  assert.ok(s.stations[0].plan, "still planned while building");
  assert.deepEqual(advanceWorks(s), [w]);
  assert.equal(w.ready, true);
  assert.equal(progress(w, s.month), 1);
  assert.equal(s.stations[0].plan, undefined);
  assert.equal(s.stations[1].plan, undefined);
  assert.equal(s.stations[2].plan, true, "a station off the route stays planned");
  assert.deepEqual(advanceWorks(s), [], "finishes once");
});

test("finished work opens as a new line only when put on one", () => {
  const s = state();
  const w = startWork(s, { ...bus([a, b, c]), cost: 3, km: 2 });
  assert.equal(assign(s, w, null), null, "not before it is built");
  s.month = w.done;
  advanceWorks(s);
  assert.deepEqual(targets(s, w), [null]);
  const l = assign(s, w, null);
  assert.equal(s.lines.length, 1);
  assert.equal(l.opened, s.month, "riders build up from the day it opens");
  assert.equal(l.id, 1);
  assert.equal(l.mode, 0);
  assert.equal(l.fare, 1.25);
  assert.deepEqual(l.points, [a, b, c]);
  assert.equal(l.legs.length, 2);
  assert.deepEqual(s.works, []);
});

test("finished track can extend an open line of the same service at either end", () => {
  const s = state({ lines: [{ ...bus([a, b]), id: 1, color: "#ed5027" }] });
  s.nextLine = 2;
  // Built from c back to b: joins Bus 1's far end, reversed.
  const w = startWork(s, { ...bus([c, b]), cost: 2, km: 1 });
  s.month = w.done;
  advanceWorks(s);
  assert.deepEqual(targets(s, w), [null, 1]);
  const l = assign(s, w, 1);
  assert.equal(l.id, 1);
  assert.deepEqual(l.points, [a, b, c]);
  assert.deepEqual(l.legs, [
    [a, b],
    [b, c],
  ]);
  assert.equal(s.lines.length, 1);
});

test("join meets at either end and refuses a loop back onto the line", () => {
  const line = route([b, c]);
  assert.deepEqual(join(line, route([a, b])).points, [a, b, c]);
  assert.deepEqual(join(line, route([b, a])).points, [a, b, c]);
  assert.deepEqual(join(line, route([c, e])).points, [b, c, e]);
  assert.deepEqual(join(line, route([e, c])).points, [b, c, e]);
  assert.equal(join(line, route([a, e])), null, "no shared end");
  assert.equal(join(route([a, b, c]), route([c, a])), null, "no repeat stop");
});

test("other services can't be joined; rail of another construction can", () => {
  const s = state({
    lines: [
      { ...route([a, b]), id: 1, mode: 2, method: "deep" },
      { ...route([a, b]), id: 2, mode: 2, method: "cut" },
      { ...route([a, b]), id: 3, mode: 0, method: "road" },
    ],
  });
  const w = startWork(s, { ...route([b, c]), mode: 2, method: "cut", km: 1 });
  s.month = w.done;
  advanceWorks(s);
  assert.deepEqual(targets(s, w), [null, 1, 2]);
  assert.equal(assign(s, w, 3), null);
  const l = assign(s, w, 1);
  assert.deepEqual(l.points, [a, b, c]);
  assert.deepEqual(l.kinds, ["deep", "cut"], "each stretch keeps its build");
});

test("an edit to an open line is built first and then added to that line", () => {
  const line = { ...bus([a, b]), id: 4, color: "#2365cf", cost: 5 };
  const s = state({ lines: [line] });
  const w = startWork(s, { ...bus([a, b, c]), line: 4, cost: 1, km: 1 });
  assert.equal(workOn(s, 4), w);
  assert.equal(workOn(s, 9), null);
  assert.deepEqual(line.points, [a, b], "the line runs as before meanwhile");
  s.month = w.done;
  advanceWorks(s);
  assert.deepEqual(targets(s, w), [4]);
  assert.equal(assign(s, w, null), null, "it goes to its own line");
  assert.equal(assign(s, w, 4), line);
  assert.deepEqual(line.points, [a, b, c]);
  assert.equal(line.cost, 6);
  assert.equal(line.fare, 1.25);
  assert.equal(workOn(s, 4), null);
});

test("if its line was retired, an edit can still open as a new line", () => {
  const s = state({ lines: [] });
  s.nextLine = 7;
  const w = startWork(s, { ...bus([a, b, c]), line: 4, cost: 1, km: 1 });
  s.month = w.done;
  advanceWorks(s);
  assert.deepEqual(targets(s, w), [null]);
  assert.equal(assign(s, w, null).id, 7);
});

test("a finished route with one target starts service on its own", () => {
  const s = state();
  const w = startWork(s, { ...bus([a, b]), cost: 1, km: 1 });
  s.month = w.done;
  advanceWorks(s);
  assert.deepEqual(targets(s, w), [null]);
  const opened = openReady(s);
  assert.equal(opened.length, 1);
  assert.equal(s.works.length, 0);
  assert.equal(s.lines.length, 1);
  const first = s.lines[0];
  const extra = startWork(s, { ...bus([b, c]), cost: 1, km: 1 });
  s.month = extra.done;
  advanceWorks(s);
  assert.ok(targets(s, extra).length > 1, "a route that can extend waits");
  assert.equal(openReady(s).length, 0);
  assert.equal(s.works.length, 1);
  assert.equal(s.lines[0], first);
});

test("construction has its own gentle sounds", () => {
  for (const name of ["dig", "ready"]) {
    assert.ok(recipes[name], name);
    assert.ok(recipes[name].notes.every(([f, , l, v]) => f <= 1100 && l >= 1 && v <= 0.6));
  }
});
