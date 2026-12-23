// Data export: the yearly run log, line rows, decisions and CSV/JSON output.
import test from "node:test";
import assert from "node:assert/strict";
import { addAims, caps, ensureLog, logDecision, logYear, toCsv, toJson, withNow } from "../right-of-way/report.mjs";

const month = (m, f) => ({ m, f, g: 1, b: 0, rent: 2, fr: 0, fee: 0, tax: 0.5, up: 0.1, park: 0, ops: 3, i: 0, net: f + 3 - 3.6, cash: 0, debt: 0, rides: 100, pl: {} });
const state = () => ({
  month: 12,
  cash: 500,
  debt: 0,
  lines: [{ id: 1, mode: 0, points: [] }],
  stations: [{ p: [0, 0] }, { p: [1, 0], plan: true }],
  sites: [{ phase: "open" }],
  ledger: Array.from({ length: 14 }, (_, i) => month(i - 2, 1)),
});
const r = { rides: 1500, stats: [{ rides: 1500, revenue: 0.05, expense: 0.15, grant: 0.3, top: 0.54, fleet: 2, every: 21 }] };

test("a year sums its own twelve months and adds a row per line", () => {
  const s = state();
  const y = logYear(s, r, (l) => "Bus " + l.id, ["Bus"]);
  assert.equal(y.months, 12);
  assert.equal(y.year, 2026);
  assert.equal(y.fares, 12);
  assert.equal(y.rideGrants, 12);
  assert.equal(y.developments, 24);
  assert.equal(y.running, 36);
  assert.equal(y.property, 7.2);
  assert.equal(y.stations, 1);
  assert.equal(s.log.lines[0].name, "Bus 1");
  assert.equal(s.log.lines[0].full_pct, 54);
  addAims(s, 12, { access: 50000, map: 0.25, cities: [{ name: "Austin", served: 0.6, downtown: 0.55 }], hsr: [{ ok: false }] }, { served: 0.5, downtown: 0.5 });
  assert.equal(s.log.years[0].citiesMet, 1);
  assert.equal(s.log.years[0].hsr, "0/1");
});

test("decisions keep act, reason and expected money, capped", () => {
  const s = state();
  logDecision(s, { act: "build", line: "A–B", mode: 2, cost: 120.456, gain: 0.5, reason: "best return" });
  assert.deepEqual(s.log.decisions[0], { m: 12, year: 2027, act: "build", line: "A–B", mode: 2, cost: 120.46, gain: 0.5, reason: "best return" });
  for (let i = 0; i < caps.decisions + 5; i++) logDecision(s, { act: "skip" });
  assert.equal(s.log.decisions.length, caps.decisions);
});

test("exports add the year so far and quote awkward cells", () => {
  const s = state();
  s.month = 17;
  logDecision(s, { act: "close", line: 'Bus "1", old', gain: 0.03 });
  const log = withNow(s, r, () => "Bus 1", ["Bus"]);
  assert.equal(log.years.length, 1);
  assert.ok(log.years[0].now);
  const csv = toCsv(log.decisions);
  assert.match(csv, /"Bus ""1"", old"/);
  const doc = JSON.parse(toJson(s, log, { mode: "watch" }));
  assert.equal(doc.mode, "watch");
  assert.equal(doc.decisions.length, 1);
  assert.equal(ensureLog({}).years.length, 0);
});
