import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {dayNumber, puzzle, busesFor, dateOf, centralDate} from "../daily.mjs";
import {prepare} from "../city.mjs";
import {plan, stars, stopsAlong} from "../planner.mjs";
import {shareText, fmt} from "../share.mjs";
import * as store from "../store.mjs";

const json = JSON.parse(readFileSync(new URL("./fixtures/testville.json", import.meta.url)));
const index = {v: 1, cities: ["tulsa", "omaha", "boise", "reno", "akron"].map((id, i) => ({id, file: id + ".json", city: id, homes: 50000 * (i + 1)}))};

test("day 1 is Jan 1 2027 in US Central time", () => {
  assert.equal(dayNumber(Date.UTC(2027, 0, 1, 7)), 1);          // 1 AM Central
  assert.equal(dayNumber(Date.UTC(2027, 0, 1, 5, 59)), 0);      // still Dec 31 in Chicago
  assert.equal(dayNumber(Date.UTC(2027, 0, 2, 6, 1)), 2);
  assert.equal(dateOf(1), "2027-01-01");
  assert.equal(centralDate(Date.UTC(2027, 6, 4, 12)), "2027-07-04");
});

test("everyone gets the same puzzle and every city once per round", () => {
  assert.deepEqual(puzzle(index, 7), puzzle(index, 7));
  const seen = new Set();
  for (let d = 1; d <= 5; d++) seen.add(puzzle(index, d).city.id);
  assert.equal(seen.size, 5);
  assert.deepEqual(puzzle(index.cities, 3), puzzle(index, 3), "plain array works too");
  for (let d = 1; d < 60; d++) { const b = puzzle(index, d).buses; assert.ok(b >= 8 && b <= 20); }
  assert.equal(busesFor({}, 0.5), 12);
  assert.equal(puzzle({cities: []}, 1), null);
});

test("planner is deterministic and beats walking", () => {
  const city = prepare(json), a = plan(city, 12), b = plan(prepare(json), 12);
  assert.deepEqual(a.routes, b.routes);
  assert.ok(a.score > city.baseline);
  assert.ok(a.routes.reduce((s, r) => s + r.buses, 0) <= 12);
  assert.ok(stopsAlong(city, [0, city.N - 1]).length >= 2);
});

test("stars compare your gain with the planner's", () => {
  assert.equal(stars(100, 100, 200), 0);
  assert.equal(stars(136, 100, 200), 1);
  assert.equal(stars(171, 100, 200), 2);
  assert.equal(stars(200, 100, 200), 3);
  assert.equal(stars(250, 100, 200), 3);
});

test("share text is short and has no links", () => {
  const t = shareText({day: 3, city: "Tulsa", state: "OK", buses: 12, used: 11, routes: 3, score: 41234, baseline: 20000, stars: 2});
  assert.equal(t.split("\n").length, 3);
  assert.match(t, /#3 · Tulsa, OK/); assert.match(t, /★★☆/); assert.match(t, /41k jobs/); assert.match(t, /\+106%/);
  assert.doesNotMatch(t, /https?:/);
  assert.equal(fmt(1234), "1.2k"); assert.equal(fmt(812), "812");
});

test("results keep the best score and count the streak", () => {
  store.record(10, {score: 5}); store.record(10, {score: 3}); store.record(9, {score: 1}); store.record(8, {score: 1});
  const s = store.stats();
  assert.equal(s.days[10].score, 5);
  assert.equal(store.streak(s, 10), 3);
  assert.equal(store.streak(s, 11), 3, "today not played yet keeps yesterday's streak");
  assert.equal(store.streak(s, 13), 0);
});
