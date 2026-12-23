import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { agencies, realLine, realOn, realState, realUrl } from "../right-of-way/scenario.mjs";
import { every, sparse } from "../right-of-way/fleet.mjs";
import { breakdown, incomeOf, costsOf } from "../right-of-way/finance.mjs";
import { modeUrl } from "../right-of-way/days.mjs";

const load = (id) =>
  JSON.parse(readFileSync(new URL("../right-of-way/scenarios/" + id + ".json", import.meta.url)));

test("the address picks a real network, and only a known one", () => {
  assert.equal(realOn("?real=capmetro"), "capmetro");
  assert.equal(realOn("?real=via&x=1"), "via");
  assert.equal(realOn("?real=nowhere"), null);
  assert.equal(realOn("?real=constructor"), null);
  assert.equal(realUrl("https://a.test/row/?sandbox&k=1", "via"), "/row/?k=1&real=via");
  assert.equal(realUrl("https://a.test/row/?real=via", ""), "/row/?play");
  assert.equal(modeUrl("https://a.test/row/?real=via", "sandbox"), "/row/?sandbox");
});

test("each agency starts from its own file, saved apart", () => {
  const keys = new Set();
  for (const id of Object.keys(agencies)) {
    const net = load(id),
      s = realState(id, net);
    keys.add(agencies[id].key);
    assert.ok(s.lines.length > 30, id + " routes");
    assert.equal(s.real, id);
    assert.equal(s.cash, agencies[id].cash);
    assert.ok(s.levy > s.overhead);
    assert.ok(s.owned.length > 10);
    for (const l of s.lines) {
      assert.ok(l.points.length >= 2);
      if (l.legs) assert.equal(l.legs.length, l.points.length - 1);
      assert.ok(l.real && l.cost === 0 && l.opened < 0);
    }
    assert.ok(s.lines.some((l) => l.mode === 1), id + " rapid lines");
  }
  assert.ok(load("capmetro").lines.some((l) => l.mode === 3), "MetroRail");
  assert.equal(keys.size, 2);
  assert.ok(![...keys].includes("right-of-way.tx.1"));
});

test("stops off the map are trimmed from the ends", () => {
  const r = {
    route: "9",
    mode: 0,
    every: 30,
    points: [[900000, 0], [0, 0], [1000, 0], [900000, 900000]],
    legs: [[[900000, 0], [0, 0]], [[0, 0], [500, 50], [1000, 0]], [[1000, 0], [900000, 900000]]],
  };
  const l = realLine(r, 0, agencies.via.fares);
  assert.deepEqual(l.points, [[0, 0], [1000, 0]]);
  assert.deepEqual(l.legs, [[[0, 0], [500, 50], [1000, 0]]]);
  assert.equal(l.fare, 1.3);
  assert.equal(realLine({ ...r, points: [[900000, 0], [0, 0]], legs: null }, 0, [1]), null);
});

test("real routes may run hourly; others keep their range", () => {
  assert.equal(every({ mode: 0, every: 60, real: true }), sparse);
  assert.equal(every({ mode: 0, every: 60 }), 22.5);
});

test("sales tax and paratransit show in the books", () => {
  const b = breakdown({ levy: 35, overhead: 9, farebox: 1, ops: 20 });
  assert.equal(b.income[0][1], "Sales tax");
  assert.ok(b.costs.some((c) => c[1] === "Paratransit"));
  const e = { f: 1, g: 0, b: 0, rent: 0, park: 0, ops: 2, i: 0, fee: 0, lv: 35, oh: 9 };
  assert.equal(incomeOf(e), 36);
  assert.equal(costsOf(e), 11);
});

test("real routes keep today's schedule until edited", async () => {
  const { adjust } = await import("../right-of-way/fleet.mjs");
  const { keepService } = await import("../right-of-way/scenario.mjs");
  const s = realState("via", load("via"));
  assert.ok(s.lines.every((l) => l.kept));
  const before = s.lines.map((l) => l.every);
  const stats = s.lines.map(() => ({ limit: 100, cycle: 80, rides: 1, expense: 1, revenue: 0 }));
  assert.deepEqual(adjust(s, { stats }), []);
  assert.deepEqual(s.lines.map((l) => l.every), before);
  const old = { real: "via", lines: [{ real: true, every: 30 }, { every: 15 }] };
  keepService(old);
  assert.equal(old.lines[0].kept, true);
  assert.equal(old.lines[1].kept, undefined);
});

test("errand trips and riders with no car bring the real networks near their boardings", async () => {
  const E = await import("../right-of-way/engine.mjs");
  const file = (n) => readFileSync(new URL("../right-of-way/" + n, import.meta.url));
  const bytes = file("commutes.bin"),
    od = new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2),
    zones = JSON.parse(file("zones.json")),
    trips = new Uint8Array(file("trips.bin"));
  assert.equal(trips.length, 4 * zones.length);
  const data = E.census(zones, od, trips),
    plain = E.census(zones, od);
  // Weekday boardings: CapMetro about 85k, VIA 96.5k (NTD 2024, VIA FY2025).
  for (const [id, target] of [["capmetro", 85000], ["via", 96539]]) {
    const s = realState(id, load(id)),
      r = E.forecast(s, data),
      before = E.forecast(s, plain);
    assert.ok(r.rides > target * 0.85 && r.rides < target * 1.15, id + " " + r.rides);
    assert.ok(r.rides > before.rides && r.trips <= r.rides);
  }
});
