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

test("a network can't sink below zero for ever: past a limit the state takes over the rest", async () => {
  const { settle, rules } = await import("../right-of-way/economy.mjs");
  const s = { cash: -4900, lines: [] };
  const notes = settle(s, { net: -800, stats: [], ops: 10 });
  assert.equal(s.cash, -rules.bailout);
  assert.ok(notes.some((n) => /state took over/.test(n)));
  // Months on, it stays there: the overdraft can't compound past it.
  for (let i = 0; i < 2400; i++) settle(s, { net: s.cash * 0.015, stats: [], ops: 10 });
  assert.ok(s.cash >= -rules.bailout && Number.isFinite(s.cash));
});
