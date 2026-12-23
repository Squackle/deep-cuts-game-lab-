// Daily map: one start a day for everyone, its own save slot, ten years,
// a score from cash, debt and property, results kept on this device, and the
// score service that stays off until storage is bound.
import test from "node:test";
import assert from "node:assert/strict";
import {
  compact,
  dailyKey,
  dailyOn,
  dailyState,
  dayOf,
  districtsAt,
  left,
  millions,
  modeUrl,
  months,
  number,
  over,
  purses,
  readStats,
  recordResult,
  setup,
  shareText,
  starts,
  summarize,
  today,
  untilNext,
  value,
} from "../right-of-way/daily.mjs";
import { careerKey, sandboxKey } from "../right-of-way/sandbox.mjs";
import { inside } from "../right-of-way/engine.mjs";
import { settle } from "../right-of-way/economy.mjs";
import {
  board,
  check,
  gate,
  getBoard,
  nameOf,
  openDays,
  postScore,
} from "../functions/api/right-of-way/scores.mjs";

const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
};

test("the daily map has its own save slot and address flag", () => {
  assert.equal(new Set([dailyKey, careerKey, sandboxKey]).size, 3);
  assert.equal(dailyOn("?daily"), true);
  assert.equal(dailyOn("?gl=0&daily="), true);
  assert.equal(dailyOn("?sandbox"), false);
  assert.equal(modeUrl("https://lab.dev/right-of-way/", "daily"), "/right-of-way/?daily");
  assert.equal(modeUrl("https://lab.dev/right-of-way/?daily", ""), "/right-of-way/?play");
  assert.equal(modeUrl("https://lab.dev/right-of-way/?daily&perf=1#x", "sandbox"), "/right-of-way/?perf=1&sandbox#x");
  assert.equal(modeUrl("https://lab.dev/right-of-way/?sandbox", "daily"), "/right-of-way/?daily");
});

test("days follow Central time and number from December 21 2026", () => {
  assert.equal(number("2026-12-21"), 1);
  assert.equal(number("2027-01-01"), 12);
  assert.equal(dayOf(12), "2027-01-01");
  // 11 PM Central on Dec 21 is 05:00 UTC on Dec 22: still the 21st.
  assert.equal(today(new Date("2026-12-22T05:00:00Z")), "2026-12-21");
  assert.equal(today(new Date("2026-12-22T06:00:00Z")), "2026-12-22");
  // Summer (CDT, UTC−5).
  assert.equal(today(new Date("2027-07-04T04:30:00Z")), "2027-07-03");
  assert.equal(untilNext(new Date("2026-12-22T05:00:00Z")), 3600000);
  assert.equal(untilNext(new Date("2026-12-22T06:00:00Z")), 86400000);
});

test("every start is a real town with four districts on the map", () => {
  assert.ok(starts.length >= 20, starts.length);
  for (const t of starts) {
    const owned = districtsAt(t.p);
    assert.equal(owned.length, 4, t.name);
    for (const k of owned) assert.ok(inside(k.split(",").map((v) => v * 4000 + 2000)), t.name + " " + k);
    // The town sits inside its four districts.
    const [x, y] = t.p;
    const xs = owned.map((k) => +k.split(",")[0]),
      ys = owned.map((k) => +k.split(",")[1]);
    assert.ok(x >= Math.min(...xs) * 4000 && x < (Math.max(...xs) + 1) * 4000, t.name);
    assert.ok(y >= Math.min(...ys) * 4000 && y < (Math.max(...ys) + 1) * 4000, t.name);
  }
});

test("a day always gives the same start, and towns don't repeat within a round", () => {
  assert.deepEqual(setup("2027-02-03"), setup("2027-02-03"));
  const round = Array.from({ length: starts.length }, (_, i) => setup(dayOf(i + 1)).place);
  assert.equal(new Set(round).size, starts.length);
  const next = Array.from({ length: starts.length }, (_, i) => setup(dayOf(starts.length + i + 1)).place);
  assert.equal(new Set(next).size, starts.length);
  assert.notDeepEqual(round, next, "each round is shuffled anew");
  const cash = new Set(Array.from({ length: 60 }, (_, i) => setup(dayOf(i + 1)).cash));
  for (const c of cash) assert.ok(purses.includes(c));
  assert.ok(cash.size > 1, "cash varies by day");
});

test("a daily state is a fresh city at the day's town for ten years", () => {
  const s = dailyState("2026-12-21");
  const m = setup("2026-12-21");
  assert.equal(s.cash, m.cash);
  assert.deepEqual(s.owned, m.owned);
  assert.equal(s.month, 0);
  assert.deepEqual(s.lines, []);
  assert.equal(s.daily.end, months);
  assert.equal(months, 120);
  assert.equal(s.daily.start, m.cash);
  assert.equal(left(s), 120);
  assert.equal(over(s), false);
  s.month = 120;
  assert.equal(over(s), true);
  assert.equal(left(s), 0);
  assert.equal(dailyState("2026-12-21", true).daily.practice, true);
  assert.equal(over({ month: 500, cash: 1 }), false, "the city never ends");
});

test("the score is cash less debt plus property, and doing nothing keeps the start", () => {
  const s = dailyState("2026-12-21");
  assert.equal(value(s), s.daily.start);
  // An empty network books nothing for ten years.
  for (let i = 0; i < 120; i++) {
    s.month++;
    settle(s, { net: 0, stats: [] });
  }
  assert.equal(value(s), s.daily.start);
  assert.equal(value({ cash: 900, debt: 200 }, 150.04), 850);
  assert.equal(value({ cash: -50 }, 0), -50);
});

test("results stay on this device: first run counts, streak and best", () => {
  const st = memory();
  recordResult(st, "2026-12-21", { score: 900, rides: 1200.4, lines: 2 });
  recordResult(st, "2026-12-21", { score: 5000, rides: 1, lines: 1 });
  assert.deepEqual(readStats(st).days["2026-12-21"], [900, 1200, 2]);
  recordResult(st, "2026-12-22", { score: 1100, rides: 3000, lines: 3 });
  let sum = summarize(readStats(st), "2026-12-22");
  assert.deepEqual([sum.played, sum.best, sum.streak], [2, 1100, 2]);
  assert.equal(summarize(readStats(st), "2026-12-23").streak, 2, "yesterday keeps the streak");
  assert.equal(summarize(readStats(st), "2026-12-24").streak, 0);
  recordResult(st, "2026-12-24", { score: 700, rides: 0, lines: 0 });
  sum = summarize(readStats(st), "2026-12-24");
  assert.deepEqual([sum.played, sum.best, sum.streak, sum.top], [3, 1100, 1, 2]);
  recordResult(st, "bad", { score: 1 });
  recordResult(st, "2026-12-25", { score: NaN });
  assert.equal(Object.keys(readStats(st).days).length, 3);
  assert.deepEqual(readStats({ getItem: () => "{oops" }), { days: {} });
});

test("share text gives the number, town, score and link, nothing else", () => {
  const text = shareText({ n: 3, place: "Leander", start: 850, score: 1234.5, rides: 18234, lines: 3, host: "lab.dev" });
  assert.equal(
    text,
    ["Right of Way daily #3 · Leander", "💰 $1,235M (+$385M)", "🚆 18.2k rides · 3 lines", "lab.dev/right-of-way/?daily"].join("\n"),
  );
  assert.match(shareText({ n: 1, place: "Kyle", start: 600, score: 550, rides: 0, lines: 1 }), /−\$50M\)\n🚆 0 rides · 1 line\n/);
  assert.equal(millions(-12.4), "−$12M");
  assert.equal(compact(1500000), "1.5M");
});

// A store with the same answers as the D1 one.
function fakeStore() {
  const rows = [];
  return {
    rows,
    async add(r) {
      if (!rows.some((x) => x.day === r.day && x.player === r.player)) rows.push(r);
    },
    async top(day, n = 10) {
      return rows
        .filter((r) => r.day === day)
        .sort((a, b) => b.score - a.score || a.at - b.at)
        .slice(0, n);
    },
    async count(day) {
      return rows.filter((r) => r.day === day).length;
    },
    async mine(day, player) {
      const ranked = await this.top(day, 1e9),
        i = ranked.findIndex((r) => r.player === player);
      return i < 0 ? null : { ...ranked[i], rank: i + 1 };
    },
  };
}
const post = (body, headers = {}) =>
  new Request("https://lab.dev/api/right-of-way/daily", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": "1.2.3." + Math.random(), ...headers },
    body: JSON.stringify(body),
  });
const at = Date.parse("2026-12-22T03:00:00Z"); // Dec 21, 9 PM Central

test("scores are off until storage is bound", async () => {
  const res = gate({});
  assert.equal(res.status, 503);
  assert.equal((await res.json()).offline, true);
  assert.equal(gate({ ROW_DB: {} }), null);
});

test("scores: checked, one per player per day, ranked", async () => {
  assert.deepEqual(openDays(new Date(at)), ["2026-12-21", "2026-12-20"]);
  const ok = { day: "2026-12-21", player: "a".repeat(16), score: 900.04, rides: 1000, lines: 2 };
  assert.equal(check(ok, new Date(at)), "");
  assert.match(check({ ...ok, day: "2026-12-19" }, new Date(at)), /closed/);
  assert.match(check({ ...ok, player: "short" }, new Date(at)), /player/);
  assert.match(check({ ...ok, score: 1e9 }, new Date(at)), /score/);
  assert.match(check({ ...ok, rides: 1.5 }, new Date(at)), /rides/);
  assert.match(check({ ...ok, lines: 81 }, new Date(at)), /lines/);
  const store = fakeStore();
  let res = await postScore(store, post(ok), at);
  assert.equal(res.status, 200);
  res = await postScore(store, post({ ...ok, score: 5000 }), at + 1);
  assert.equal(store.rows.length, 1, "the first score of the day stays");
  assert.equal(store.rows[0].score, 900);
  await postScore(store, post({ ...ok, player: "b".repeat(16), score: 1200 }), at + 2);
  await postScore(store, post({ ...ok, player: "c".repeat(16), score: 300 }), at + 3);
  const b = await board(store, "2026-12-21", "a".repeat(16));
  assert.equal(b.total, 3);
  assert.deepEqual(b.top.map((r) => r.score), [1200, 900, 300]);
  assert.deepEqual(b.you, { rank: 2, score: 900 });
  assert.equal(b.top[1].you, true);
  assert.equal(b.top[0].name, nameOf("b".repeat(16)));
  assert.ok(!JSON.stringify(b).includes("b".repeat(16)), "ids never leave the server");
  res = await postScore(store, post(ok, { Origin: "https://evil.example" }), at);
  assert.equal(res.status, 403);
  res = await postScore(store, post({ ...ok, day: "2026-12-01" }), at);
  assert.equal(res.status, 400);
  const got = await getBoard(store, new Request("https://lab.dev/api/right-of-way/daily?day=2026-12-21&player=" + "c".repeat(16)));
  assert.deepEqual((await got.json()).you, { rank: 3, score: 300 });
  assert.equal((await getBoard(store, new Request("https://lab.dev/api/right-of-way/daily?day=x"))).status, 400);
});
