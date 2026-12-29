// Simple and Realistic modes (modes.mjs): one simulation, the mode only
// switches features. Settings keep working in both.
import test from "node:test";
import assert from "node:assert/strict";
import { features, has, modeFor, months, play, quickRate, readMode, setMode, writeMode } from "../right-of-way/modes.mjs";
import { setTune } from "../right-of-way/settings.mjs";
import { buildMonths } from "../right-of-way/works.mjs";
import { challenges } from "../right-of-way/goals.mjs";
import { summary } from "../right-of-way/menu.mjs";

const store = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
};

test("both modes switch the same features, and real is the default", () => {
  assert.deepEqual(Object.keys(features.simple).sort(), Object.keys(features.real).sort());
  setMode("nonsense");
  assert.equal(play.mode, "real");
  for (const f of Object.keys(features.real)) assert.equal(has(f), features.real[f]);
  setMode("simple");
  assert.equal(has("districts"), false);
  assert.equal(has("autoOpen"), true);
  setMode("real");
});

test("a new city takes the menu's pick; old saves and links stay realistic", () => {
  assert.equal(modeFor({}, { fresh: true, pick: "simple" }), "simple");
  assert.equal(modeFor({}, { fresh: true, pick: null }), "real");
  assert.equal(modeFor({}, { fresh: false, pick: "simple" }), "real");
  assert.equal(modeFor({ mode: "simple" }, { fresh: false, pick: "real" }), "simple");
  assert.equal(modeFor({ mode: "real" }, { fresh: true, pick: "simple" }), "real");
  const st = store();
  assert.equal(readMode(st), null);
  writeMode("simple", st);
  assert.equal(readMode(st), "simple");
  writeMode("bogus", st);
  assert.equal(readMode(st), "real");
});

test("Simple builds in a short moment and Settings still scale it", () => {
  setTune({});
  setMode("real");
  const tram = buildMonths(2, "surface", 15),
    metro = buildMonths(3, "deep", 15),
    bus = buildMonths(0, "road", 10);
  assert.ok(tram >= 24 && metro > tram);
  setMode("simple");
  assert.equal(buildMonths(2, "surface", 15), Math.max(1, Math.round(tram / quickRate)));
  assert.ok(buildMonths(3, "deep", 15) <= 6);
  assert.equal(buildMonths(0, "road", 10), 1);
  // Build time in Settings still moves Simple construction.
  setTune({ time: 2 });
  const slow = buildMonths(3, "deep", 15);
  setTune({ time: 0.25 });
  assert.ok(slow > buildMonths(3, "deep", 15));
  assert.equal(months(0.5), 1);
  setTune({});
  setMode("real");
  assert.equal(buildMonths(2, "surface", 15), tram);
  assert.equal(buildMonths(0, "road", 10), bus);
});

test("Simple skips the unlock-a-district challenge", () => {
  const expand = challenges.find((c) => c.id === "expand");
  assert.equal(expand.fits({ mode: "simple" }), false);
  assert.equal(expand.fits({}), true);
});

test("the menu shows a saved city's mode", () => {
  assert.equal(summary(JSON.stringify({ month: 0, lines: [], mode: "simple" })).mode, "simple");
  assert.equal(summary(JSON.stringify({ month: 0, lines: [] })).mode, "real");
});

test("timetables: a held line keeps its minutes; Auto hands it back", async () => {
  const { adjust, choices, every, holdAt, step } = await import("../right-of-way/fleet.mjs");
  assert.equal(has("timetables", "real"), true);
  assert.equal(has("timetables", "simple"), false);
  const l = { mode: 2 };
  const list = choices(l);
  assert.ok(list.every((m, i) => !i || m > list[i - 1]));
  assert.equal(step(l, -1), 8);
  assert.equal(step(l, 1), 12);
  holdAt(l, list[0]);
  assert.equal(step(l, -1), list[0], "no faster than the fastest");
  holdAt(l, 12);
  assert.equal(every(l), 12);
  assert.equal(l.kept, true);
  // The scaler leaves a held line alone, even when it is packed.
  const changed = adjust({ month: 3, lines: [l] }, { stats: [{ top: 2, demand: 9000, rides: 3000, cycle: 60, expense: 1 }] });
  assert.deepEqual(changed, []);
  assert.equal(every(l), 12);
  holdAt(l, null);
  assert.equal(l.kept, undefined);
});

test("land pays for transit: the share of the lines' loss that development covers", async () => {
  const { landPays } = await import("../right-of-way/finance.mjs");
  assert.equal(has("funding", "real"), true);
  assert.equal(has("funding", "simple"), false);
  const r = { ops: 10, overhead: 1, farebox: 4, grant: 2, build: 1, rent: 3, tax: 0.5, upkeep: 0.3, fee: 0.2 };
  const v = landPays(r);
  assert.equal(v.gap, 4);
  assert.equal(Math.round(v.land * 10) / 10, 2);
  assert.equal(v.share, 0.5);
  // Lines that pay their way: land covers it all.
  assert.equal(landPays({ ops: 1, farebox: 2, rent: 1 }).share, 1);
  // Land that loses money covers none.
  assert.equal(landPays({ ops: 5, rent: 0, upkeep: 1 }).share, 0);
});
