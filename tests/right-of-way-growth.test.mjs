import test from "node:test";
import assert from "node:assert/strict";
import {
  areaScores,
  starsFor,
  starText,
  access,
  employers,
  fitFor,
  need,
  offer,
  pace,
  pull,
  pulls,
  regional,
  score,
  start,
  weight,
  yearly,
} from "../right-of-way/growth.mjs";
import { areas, fullness, market, wonAt } from "../right-of-way/market.mjs";

// A light rail line east from downtown, stops 1 km apart.
const line = (n = 6, y = 0) => ({
  mode: 2,
  method: "surface",
  fare: 2,
  points: Array.from({ length: n }, (_, k) => [k * 1000, y]),
  legs: Array.from({ length: n - 1 }, (_, k) => [
    [k * 1000, y],
    [(k + 1) * 1000, y],
  ]),
  opened: 0,
});
const area = (p, o = {}) => ({
  p,
  riders: 0,
  built: 0,
  home: 2000,
  work: 2000,
  homes: 0,
  jobs: 0,
  ...o,
});
const data = { home: [3e5, 3e5], work: [3e5, 3e5] };

test("access: a line puts the jobs of the areas it reaches in 30 minutes within reach", () => {
  const l = line();
  const list = l.points.map((p) => area(p));
  const alone = access([], list.slice(0, 1));
  assert.equal(alone[0].jobs, 2000);
  const r = access([l], list);
  assert.ok(r[0].jobs > 2000 * 3, "several areas reached: " + r[0].jobs);
  // A campus's jobs count in its area.
  const c = access([l], list, [], [{ p: [0, 0], jobs: 5000 }]);
  assert.equal(c[0].jobs - r[0].jobs, 5000);
});

test("weight: access, riders and what is built all raise a station's pull", () => {
  const a = area([0, 0]);
  const base = weight(a, 1e5);
  assert.ok(Math.abs(base - 1) < 1e-9);
  assert.ok(weight(a, 4e5) > base);
  assert.ok(weight({ ...a, riders: 1000 }, 1e5) === 2 * base);
  assert.ok(weight({ ...a, built: 4000 }, 1e5) > base);
});

test("pace: about 100k new residents a year to start, more with access and homes", () => {
  const g = start({ sites: [] });
  const slow = pace(g, 0, 0);
  assert.ok(slow.add > 85e3 && slow.add < 115e3, "base " + slow.add);
  assert.ok(Math.abs(slow.f - regional.tight) < 1e-9);
  const fast = pace(g, regional.access, 1e5);
  assert.ok(fast.add > slow.add * 1.3, "faster with access and homes");
  assert.ok(fast.f <= (1 + regional.boost) * regional.roomy + 1e-9);
});

test("yearly: the region is bounded and stations share its growth by pull", () => {
  const l = line();
  const state = { month: 0, lines: [l], sites: [], owned: [] };
  const list = l.points.map((p, i) => area(p, { riders: i === 0 ? 3000 : 100 }));
  let units = 0;
  for (let y = 1; y <= 300; y++) {
    state.month = y * 12;
    yearly(state, list, data);
    units += state.growth.units;
  }
  const g = state.growth;
  assert.ok(g.people < regional.cap * (1 + regional.lift * 0.6), "levels off: " + g.people);
  const won = g.won.map((w) => w[2]);
  // The busy stop wins the most; all stops together win less than the region.
  assert.equal(Math.max(...won), won[0]);
  assert.ok(won.reduce((a, b) => a + b, 0) < units);
  assert.ok(g.share > 0 && g.share < 0.1);
  // market.mjs adds an area's won room.
  const at = wonAt(g.won, [0, 0]);
  assert.equal(at.total, won[0]);
});

test("areas: won room replaces stop-age growth once the region has a growth record", () => {
  const l = line(2);
  const none = () => {};
  const legacy = areas([l], new Float64Array([0, 0]), none, () => 0, { month: 240 });
  assert.equal(legacy[0].grown, market.growYears * market.grow);
  const won = [[0, 0, 5000, 300, 9000]];
  const list = areas([l], new Float64Array([0, 0]), none, () => 0, { month: 240, won });
  assert.equal(list[0].grown, 5000);
  assert.equal(list[0].room, market.base + 5000);
  const f = fullness(list)[0];
  assert.equal(f.won, 5000);
  assert.equal(f.gain, 300);
  assert.equal(f.reach, 9000);
  // Old saves start their record from the room they already had.
  const g = start({ sites: [] }, fullness(legacy));
  assert.equal(g.won[0][2], market.growYears * market.grow);
});

test("employers: a search opens, a fitting cleared lot wins it, or it goes elsewhere", () => {
  const l = line();
  const list = l.points.map((p) => area(p, { riders: 5000, home: 60000 }));
  const state = { month: 0, lines: [l], sites: [], owned: [], cash: 0 };
  let opened = null;
  for (let y = 1; y <= 20 && !opened; y++) {
    state.month = y * 12;
    yearly(state, list, data);
    opened = state.growth.search;
  }
  assert.ok(opened, "a search opens");
  assert.ok(opened.jobs >= employers.jobs[0] && opened.jobs <= employers.jobs[1]);
  assert.equal(opened.need, Math.round(need(opened.jobs) * 100) / 100);
  assert.ok(opened.fits.length > 0, "busy stations fit");
  // Every area keeps its stars for Develop's map labels; the fits are the
  // ones at or above the need.
  assert.equal(opened.stars.length, list.length);
  assert.equal(opened.stars.filter((v) => v[2] >= opened.need).length, opened.fits.length);
  assert.equal(starsFor(state.growth, list), opened.stars);
  const old = { search: { ...opened, stars: undefined } };
  assert.deepEqual(starsFor(old, list, areaScores(state, list, opened.kind)), opened.stars, "old saves score their areas once");
  assert.equal(starText(2.46, 2), "2.5★");
  assert.equal(starText(1.96, 2), "1.96★", "two decimals where one would round up past the need");
  assert.equal(starText(2.04, 2.01), "2.04★", "and where it would round down below it");
  const lot = { p: [0, 100], ring: [], cost: 10, clear: 2, phase: "ready" };
  const far = { ...lot, p: [0, 5000] };
  state.sites.push(lot, far);
  assert.ok(fitFor(state.growth, lot));
  assert.equal(fitFor(state.growth, far), null);
  assert.equal(typeof offer(state, lot, opened.acres - 0.25), "string");
  const paid = offer(state, lot, opened.acres);
  assert.equal(paid, 18);
  assert.equal(state.cash, 18);
  assert.equal(state.sites.includes(lot), false);
  assert.equal(state.growth.campuses.length, 1);
  assert.equal(state.growth.search, null);
  const room = wonAt(state.growth.won, [0, 0]).total;
  assert.ok(room >= opened.jobs * regional.campusHomes);
  // A search nobody wins closes at the next year end.
  for (let y = 21; y <= 60 && !state.growth.search; y++) {
    state.month = y * 12;
    yearly(state, list, data);
  }
  assert.ok(state.growth.search);
  state.month += 12;
  const notes = yearly(state, list, data);
  assert.ok(notes.some((n) => n.includes("went elsewhere")));
  assert.equal(state.growth.search, null);
});

test("forecast: campuses bring riders once open", async () => {
  const { forecast } = await import("../right-of-way/engine.mjs");
  const zones = [
    [0, 0],
    [5000, 0],
    [20000, 0],
  ];
  const d = {
    zones,
    home: [500, 500, 500],
    work: [500, 500, 500],
    links: [[1, 100], [0, 100], []],
    total: 200,
  };
  const l = { ...line(6), opened: -120 };
  const base = { lines: [l], sites: [], owned: ["0,0", "1,0"], month: 0 };
  const without = forecast(base, d).rides;
  const camp = { campuses: [{ p: [5000, 0], jobs: 3000, opens: 0 }] };
  const withCampus = forecast({ ...base, growth: camp }, d).rides;
  assert.ok(withCampus > without, without + " → " + withCampus);
  const later = forecast(
    { ...base, growth: { campuses: [{ ...camp.campuses[0], opens: 12 }] } },
    d,
  ).rides;
  assert.equal(later, without);
});

test("open campuses add their jobs to the jobs map, the nearest cell, and reach", async () => {
  const { campusZones, jobsWithCampuses, openCampuses } = await import(
    "../right-of-way/growth.mjs"
  );
  const ring = [
    [-60, -60],
    [60, -60],
    [60, 60],
    [-60, 60],
  ];
  const state = {
    month: 30,
    growth: {
      campuses: [
        { p: [700, 20], ring, jobs: 3000, kind: "Tech campus", opens: 24 },
        { p: [0, 0], ring, jobs: 9000, kind: "Film studio", opens: 40 },
      ],
    },
  };
  const data = {
    zones: [
      [250, 250],
      [750, 250],
      [2250, 250],
    ],
    work: [10, 20, 30],
  };
  // Only the open one counts, at the cell nearest its lot.
  assert.deepEqual(openCampuses(state), [{ phase: "open", p: [700, 20], jobs: 3000, occupancy: 1 }]);
  assert.deepEqual([...campusZones(data.zones, state)], [[1, 3000]]);
  assert.deepEqual(jobsWithCampuses(data, state), [10, 3020, 30]);
  assert.equal(jobsWithCampuses(data, { growth: { campuses: [] } }), data.work);
  // The jobs reached in 30 minutes count it like a development's jobs.
  const { reach } = await import("../right-of-way/reach.mjs");
  const near = reach([], { ...data, home: [0, 0, 0] }, [700, 20], { sites: openCampuses(state) });
  assert.ok(near.jobs >= 3000);
});

test("pulls: each kind of employer favours its own kind of station area", () => {
  const busy = area([0, 0], { riders: 6000, home: 1200, work: 40000 });
  const homey = area([1000, -8000], { riders: 300, home: 3000, work: 1500 });
  const outer = area([1500, -24000], { riders: 200, home: 400, work: 600 });
  const airport = area([7250, 7000], { riders: 200, home: 300, work: 4000 });
  const best = (kind) =>
    [busy, homey, outer, airport].reduce((a, b) => (pull(kind, b) > pull(kind, a) ? b : a));
  assert.equal(best("Tech campus"), busy);
  assert.equal(best("Headquarters"), busy);
  assert.equal(best("Hospital"), homey);
  assert.equal(best("Chip plant"), outer);
  assert.equal(best("Battery plant"), outer);
  assert.equal(best("Film studio"), airport);
  // A chip plant shuns downtown; a hospital doesn't care much.
  assert.equal(pull("Chip plant", busy), pulls.low);
  assert.ok(pull("Hospital", busy) > 1);
  for (const k of employers.kinds) {
    assert.ok(pulls.kinds[k], k + " has a pull");
    assert.ok(pulls.kinds[k].icon && pulls.kinds[k].say && pulls.kinds[k].why, k);
    for (const a of [busy, homey, outer, airport]) {
      const v = pull(k, a);
      assert.ok(v >= pulls.low && v <= pulls.high, k + " " + v);
    }
  }
  assert.equal(pull("Something else", busy), 1, "old saves with other kinds");
});

test("searches: a station's score is weighed by the kind's pull, same searches per save", () => {
  const l = line();
  const list = l.points.map((p, i) => area(p, { riders: 4000 - i * 500, home: 500 + i * 400 }));
  const run = () => {
    const state = { month: 0, lines: [l], sites: [], owned: [], cash: 0 };
    const seen = [];
    for (let y = 1; y <= 60; y++) {
      state.month = y * 12;
      yearly(state, list, data);
      const f = state.growth.search;
      if (f && !seen.includes(f)) seen.push(f);
    }
    return seen;
  };
  const a = run(),
    b = run();
  assert.ok(a.length >= 5, "several searches");
  assert.deepEqual(a, b);
  const reach = access([l], list);
  for (const f of a) {
    const scores = list.map((v, i) => score(v, reach[i].workers) * pull(f.kind, v));
    const want = list.filter((v, i) => scores[i] >= need(f.jobs)).length;
    assert.equal(f.fits.length, want, f.kind);
    assert.equal(f.best, Math.round(Math.max(...scores) * 100) / 100);
  }
});

test("hospitals and other catchment employers spread out; tech clusters", async () => {
  const { apart } = await import("../right-of-way/growth.mjs");
  const at = (x) => ({ p: [x, 0] });
  const campuses = [{ kind: "Hospital", p: [0, 0] }];
  assert.equal(apart("Hospital", at(0), campuses), 0.05);
  assert.equal(apart("Hospital", at(4000), campuses), 0.25);
  assert.equal(apart("Hospital", at(9000), campuses), 1);
  assert.equal(apart("Tech campus", at(0), [{ kind: "Tech campus", p: [0, 0] }]), 1);
  assert.equal(apart("Hospital", at(0), [{ kind: "Tech campus", p: [0, 0] }]), 1);
});
