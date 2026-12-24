import test from "node:test";
import assert from "node:assert/strict";
import { makeRoom, readLive, writeLive } from "../right-of-way/saves.mjs";

// A storage that holds at most `quota` characters, like a phone's ~5 MB.
function store(quota) {
  const m = new Map();
  const used = () => [...m].reduce((a, [k, v]) => a + k.length + v.length, 0);
  return {
    get length() {
      return m.size;
    },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem(k, v) {
      const before = m.get(k);
      m.set(k, String(v));
      if (used() > quota) {
        before == null ? m.delete(k) : m.set(k, before);
        throw new Error("QuotaExceededError");
      }
    },
    removeItem: (k) => m.delete(k),
  };
}
const city = (n) => JSON.stringify({ month: 2200, cash: 1, lines: Array.from({ length: n }, (_, i) => ({ id: i, points: [[i, i * 2], [i * 3, i * 4]], route: "Line " + i })) });

test("a full device still saves the city: other games are deflated to make room", async () => {
  const s = store(400000),
    other = city(2500),
    mine = city(2000);
  s.setItem("right-of-way.watch.3", other);
  s.setItem("right-of-way.before.city", other);
  assert.throws(() => s.setItem("right-of-way.tx.1", mine));
  const where = await writeLive(s, "right-of-way.tx.1", mine);
  assert.notEqual(where, "none");
  assert.deepEqual(await readLive(s, "right-of-way.tx.1"), JSON.parse(mine));
  // The other game still loads, deflated.
  assert.ok(s.getItem("right-of-way.watch.3").startsWith("z."));
  assert.deepEqual(await readLive(s, "right-of-way.watch.3"), JSON.parse(other));
});

test("with too little room even for a deflated copy, it says so and the caller hands over a file", async () => {
  const s = store(2000);
  assert.equal(await writeLive(s, "right-of-way.tx.1", city(3000)), "none");
  assert.equal(await makeRoom(s, "x"), false);
});

test("a network can't owe more than its credit line while broke: the state takes over the rest", async () => {
  const { settle, interest, rules } = await import("../right-of-way/economy.mjs");
  // Logan's Austin watch, Feb 2636: a $26,180B loan and cash pinned below zero.
  const s = { cash: -5000, debt: 26180000, lines: [] },
    month = (op) => {
      const owed = interest(s);
      return settle(s, { net: op - owed, interest: owed, build: 0, stats: [] });
    };
  const notes = month(5);
  assert.ok(notes.some((n) => /state took over/.test(n)));
  assert.ok(s.debt + Math.max(0, -s.cash) <= rules.baseCredit + rules.creditMonths * 5 + 1e-6);
  // 500 years on a $5M a month operating surplus: what it owes stays bounded
  // and cash comes back above zero, so it can build again.
  for (let i = 0; i < 6000; i++) month(5);
  assert.ok(Number.isFinite(s.cash) && s.cash > 0, "cash " + s.cash);
  assert.ok(s.debt <= rules.baseCredit + rules.creditMonths * 5, "debt " + s.debt);
  // A network that loses money every month is carried at its credit line,
  // never compounding past it.
  const t = { cash: 0, debt: 0, lines: [] };
  for (let i = 0; i < 6000; i++) {
    const owed = interest(t);
    settle(t, { net: -3 - owed, interest: owed, build: 0, stats: [] });
  }
  assert.ok(t.debt + Math.max(0, -t.cash) <= rules.baseCredit + 1e-6, "owes " + (t.debt - t.cash));
});

test("a network borrowing within its credit with cash in hand keeps its loan", async () => {
  const { settle, rules } = await import("../right-of-way/economy.mjs");
  const s = { cash: 50, debt: 2000, lines: [] };
  settle(s, { net: -1, interest: 0, build: 0, stats: [] });
  assert.equal(s.debt, 2000);
});
