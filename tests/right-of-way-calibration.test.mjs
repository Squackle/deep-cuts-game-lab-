import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  systems,
  compare,
  simulate,
  key,
  packDir,
  report,
} from "../right-of-way/calibration/run.mjs";
import { quote } from "../right-of-way/engine.mjs";
import { realState } from "../right-of-way/scenario.mjs";
const read = (name) =>
  readFileSync(new URL("../right-of-way/" + name, import.meta.url), "utf8");
const packs = process.env.ROW_CALIBRATION_PACKS;
function check(b, result) {
  for (const v of compare(b, result).filter(Boolean)) {
    assert.ok(
      Math.abs(v.error) <= 50,
      b.name + " " + v.metric + " error " + v.error.toFixed(2) + "%",
    );
  }
}
test("ten-year regression and generated calibration report", () => {
  const results = JSON.parse(read("calibration/results.json"));
  assert.equal(systems.length, 10);
  assert.equal(new Set(systems.map(key)).size, 10);
  for (const b of systems) {
    check(
      b,
      results.find((r) => r.id === key(b)),
    );
    const n = b.accounts2024;
    assert.ok(Math.abs(n.recovery - (100 * n.fares) / n.expense) < 0.00001);
    assert.equal(
      b.fleet2024.seats + b.fleet2024.standing,
      b.fleet2024.capacity,
    );
    if (b.project.nominal)
      assert.ok(
        Math.abs(
          b.project.usd2026 - (b.project.nominal * 337.196) / b.project.cpi,
        ) < 0.01,
      );
  }
  const r = report(results);
  assert.equal(r.count, 47);
  assert.ok(r.good > r.count / 2);
  assert.equal(r.markdown, read("calibration/REPORT.md"));
});
for (const id of new Set(systems.map((b) => b.id))) {
  const group = systems.filter((b) => b.id === id);
  if (group[0].pack && !packs) continue;
  test("live calibration within 50% for " + id, () => {
    const results = simulate(id, packDir(group[0], packs, true), 1);
    for (const b of group) {
      const result = results.find((r) => r.id === key(b));
      check(b, result);
      assert.ok(Math.abs(result.km / b.schedule.km - 1) < 0.05);
      assert.equal(result.stops, b.schedule.stations);
      assert.equal(result.every, b.schedule.minutes);
    }
  });
}
test("released service and legacy saves keep ordinary vehicle pricing", () => {
  const s = realState("capmetro", JSON.parse(read("scenarios/capmetro.json")));
  const line = s.lines.find((l) => l.mode === 3);
  const old = { ...line };
  delete old.observed;
  const edited = { ...line, kept: false };
  assert.equal(quote(edited, s.owned).expense, quote(old, s.owned).expense);
  assert.notEqual(quote(line, s.owned).expense, quote(old, s.owned).expense);
  assert.equal(quote(line, s.owned).us, quote(old, s.owned).us);
});
test("reported accounts stop applying once the timetable or route changes", async () => {
  const { timetable, observedFor } = await import("../right-of-way/observed.mjs");
  const line = { fare: 1.25, every: 15, kept: true, points: [[0, 0], [1000, 0], [2000, 0]] };
  timetable([line], { boardings: 100, fares: 80, hours: 1200, hour: 150 }, [4]);
  assert.ok(observedFor(line));
  assert.equal(observedFor({ ...line, every: 10 }), null);
  assert.equal(observedFor({ ...line, points: line.points.slice(0, 2) }), null);
  assert.equal(observedFor({ ...line, kept: false }), null);
});

test("opening yields reconcile once by mode and never exceed historical receipts per boarding", async () => {
  const { timetable, anchorReceipts } = await import("../right-of-way/observed.mjs");
  const lines = [0, 1, 2].map(mode => ({
    mode, fare: 2, every: 15, kept: true, points: [[0, 0], [500, 0]],
  }));
  const accounts = { boardings: 26400, fares: 26400, hours: 1200, hour: 150 };
  timetable(lines.slice(0, 2), accounts, [2, 3]);
  timetable(lines.slice(2), accounts, [1]);
  anchorReceipts(lines, [{rides: 120}, {rides: 80}, {rides: 10}]);
  const yields = () => lines.map(l => l.observed.collected);
  assert.deepEqual(yields(), [0.25, 0.25, 0.5]);
  anchorReceipts(lines, lines.map(() => ({rides: 1000})));
  assert.deepEqual(yields(), [0.25, 0.25, 0.5]);
});
