// Save slots and automatic backups: on device, deflated, rolling, and never
// crashing when storage is full.
import test from "node:test";
import assert from "node:assert/strict";
import {
  ago,
  backup,
  backupCount,
  beforeKey,
  bootKey,
  blobKey,
  crashed,
  fit,
  fold,
  guard,
  indexKey,
  list,
  pack,
  read,
  remove,
  saveSlot,
  unpack,
} from "../right-of-way/saves.mjs";
import { careerKey } from "../right-of-way/sandbox.mjs";

// localStorage stand-in with a size cap that throws like a full browser store.
function store(cap = Infinity) {
  const m = new Map();
  const size = () => [...m].reduce((n, [k, v]) => n + k.length + v.length, 0);
  return {
    m,
    get length() {
      return m.size;
    },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    removeItem: (k) => m.delete(k),
    setItem(k, v) {
      const was = m.get(k);
      m.set(k, String(v));
      if (size() > cap) {
        if (was == null) m.delete(k);
        else m.set(k, was);
        const e = new Error("quota");
        e.name = "QuotaExceededError";
        throw e;
      }
    },
  };
}
const game = (month, extra = 0) =>
  JSON.stringify({
    cash: 120.5,
    month,
    lines: [{ id: 1, points: [[0, 0], [900, 40]] }],
    stations: [{ p: [0, 0] }, { p: [900, 40] }],
    sites: Array.from({ length: extra }, (_, i) => ({ p: [i * 97, i * 31], ring: [[i, i]] })),
  });

test("packs and unpacks a game, and it is smaller", async () => {
  const json = game(4, 400);
  const code = await pack(json);
  assert.ok(code.startsWith("z."));
  assert.ok(code.length < json.length / 2, code.length + " vs " + json.length);
  assert.equal(await unpack(code), json);
});

test("three slots save, load, overwrite and delete", async () => {
  const st = store();
  await saveSlot(st, "city", 1, game(5));
  await saveSlot(st, "city", 3, game(9));
  let l = list(st, "city");
  assert.equal(l.slots.length, 3);
  assert.equal(l.slots[0].month, 5);
  assert.equal(l.slots[0].lines, 1);
  assert.equal(l.slots[1], null);
  assert.equal(await read(st, "city", "s3"), game(9));
  await saveSlot(st, "city", 1, game(12));
  assert.equal(list(st, "city").slots[0].month, 12);
  assert.equal(await read(st, "city", "s1"), game(12));
  remove(st, "city", "s1");
  assert.equal(list(st, "city").slots[0], null);
  assert.equal(st.getItem(blobKey("city", "s1")), null);
  // The sandbox keeps its own slots.
  assert.equal(list(st, "sandbox").slots[2], null);
});

test("the live save is never touched", async () => {
  const st = store();
  st.setItem(careerKey, game(7));
  await saveSlot(st, "city", 2, game(1));
  await backup(st, "city", game(2));
  remove(st, "city", "s2");
  assert.equal(st.getItem(careerKey), game(7));
});

test("backups roll, newest first, and skip an unchanged game", async () => {
  const st = store();
  for (let i = 0; i < backupCount + 3; i++) await backup(st, "city", game(i), "auto", 1000 + i);
  const b = list(st, "city").backups;
  assert.equal(b.length, backupCount);
  assert.equal(b[0].month, backupCount + 2);
  assert.equal(b.at(-1).month, 3);
  // Old blobs are removed with their entries.
  assert.equal(st.getItem(blobKey("city", "b1000")), null);
  assert.equal(await backup(st, "city", game(backupCount + 2), "auto", 5000), null);
  assert.equal(list(st, "city").backups.length, backupCount);
});

test("a full store drops the oldest backups instead of failing", async () => {
  const st = store(9000);
  for (let i = 0; i < backupCount; i++) await backup(st, "city", game(i, 30), "auto", 100 + i);
  const before = list(st, "city").backups.length;
  // The live save needs room: backups make way, oldest first.
  fit(st, careerKey, "x".repeat(6000));
  const after = list(st, "city").backups;
  assert.ok(after.length < before);
  assert.equal(after[0].month, backupCount - 1, "newest kept");
  for (const e of after) assert.ok(st.getItem(blobKey("city", e.id)));
  // A slot that cannot fit even with no backups throws, and leaves no stray blob.
  await assert.rejects(saveSlot(st, "city", 1, game(1, 2000)));
  assert.equal(st.getItem(blobKey("city", "s1")), null);
  assert.equal(list(st, "city").slots[0], null);
  assert.equal(st.getItem(careerKey).length, 6000);
});

test("a pre-edit copy survives a crash and becomes a backup", async () => {
  const st = store();
  assert.equal(guard(st, "city", game(3)), true);
  assert.equal(st.getItem(beforeKey("city")), game(3));
  // …page dies here; next open folds it in.
  const e = await fold(st, "city");
  assert.equal(e.why, "edit");
  assert.equal(st.getItem(beforeKey("city")), null);
  assert.equal(await read(st, "city", list(st, "city").backups[0].id), game(3));
  assert.equal(await fold(st, "city"), null);
  // A broken copy is dropped, not kept.
  st.setItem(beforeKey("city"), "{oops");
  assert.equal(await fold(st, "city"), null);
  assert.equal(st.getItem(beforeKey("city")), null);
  // A full store: the guard says no instead of throwing.
  const full = store(10);
  assert.equal(guard(full, "city", game(3)), false);
});

test("a boot mark left behind for this save means the last visit crashed", () => {
  const st = store();
  assert.equal(crashed(st, careerKey), false);
  st.setItem(bootKey, careerKey);
  assert.equal(crashed(st, careerKey), true);
  assert.equal(crashed(st, "right-of-way.sandbox.1"), false);
});

test("a damaged index reads as empty", () => {
  const st = store();
  st.setItem(indexKey, "not json");
  assert.deepEqual(list(st, "city").slots, [null, null, null]);
  assert.deepEqual(list(st, "city").backups, []);
});

test("times read short", () => {
  const now = Date.UTC(2026, 11, 22, 20);
  assert.equal(ago(now - 10_000, now), "now");
  assert.equal(ago(now - 5 * 60000, now), "5 min ago");
  assert.equal(ago(now - 3 * 3600000, now), "3 h ago");
  assert.match(ago(now - 3 * 86400000, now), /^Dec 19$/);
});

test("deleting a drawn map removes only its own saves; reset removes every Right of Way key", async () => {
  const { forgetArea, wipe } = await import("../right-of-way/saves.mjs");
  const { drop, listKey, readList } = await import("../right-of-way/draw.mjs");
  const s = store();
  const id = "abc123x";
  s.setItem(listKey, JSON.stringify([{ id, name: "Austin area" }, { id: "keep999", name: "Kept" }]));
  s.setItem(careerKey, game(3));
  s.setItem(careerKey + ".area." + id, game(5));
  s.setItem(careerKey + ".area.keep999", game(6));
  s.setItem("right-of-way.watch.3.area." + id, game(2));
  s.setItem(beforeKey("city:" + id), game(5));
  await saveSlot(s, "city:" + id, 1, game(5));
  await backup(s, "city:" + id, game(4), "auto", 1);
  await saveSlot(s, "city:keep999", 2, game(6));
  await saveSlot(s, "city", 1, game(3));
  s.setItem("mana-legends.save", "{}");

  drop(id, s);
  await forgetArea(s, id);
  assert.deepEqual(readList(s).map((a) => a.id), ["keep999"]);
  const left = [...s.m.keys()];
  assert.ok(!left.some((k) => k.includes(id)), "nothing of the map left: " + left.join(" "));
  assert.ok(s.getItem(careerKey) && s.getItem(careerKey + ".area.keep999"), "other cities stay");
  const idx = JSON.parse(s.getItem(indexKey));
  assert.ok(idx.city.slots[0] && idx["city:keep999"].slots[1], "other slots stay");
  assert.equal(idx["city:" + id], undefined);
  assert.ok(await read(s, "city:keep999", "s2"));

  await wipe(s);
  assert.deepEqual([...s.m.keys()], ["mana-legends.save"], "other games keep theirs");
});
