// Save slots and automatic backups, kept on this device only (localStorage).
// The live save (careerKey / sandboxKey) is never changed here except when a
// slot or backup is loaded, so older saves keep loading exactly as before.
// Slots and backups are stored deflated ("z." + base64), so a few of them fit
// beside the live save. Every function takes the storage object, so node tests
// can pass a fake one.
//   index   right-of-way.saves.1 → { city: { slots: [m|null ×3], backups: [m] }, sandbox: … }
//   blobs   right-of-way.save.<mode>.<id>   (id "s1".."s3" or "b<time>")
//   before  right-of-way.before.<mode>      plain JSON taken just before a risky
//           edit, written at once so a crash in the edit cannot lose it
//   right-of-way.boot  the live save's key while the game is open, cleared on
//           pagehide (game.mjs), so a crash leaves it behind
export const indexKey = "right-of-way.saves.1",
  bootKey = "right-of-way.boot",
  slotCount = 3,
  backupCount = 6;
export const blobKey = (mode, id) => "right-of-way.save." + mode + "." + id;
export const beforeKey = (mode) => "right-of-way.before." + mode;

function toB64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(t) {
  const s = atob(t);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
const pipe = async (bytes, stream) =>
  new Uint8Array(
    await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer(),
  );
export async function pack(json) {
  const raw = new TextEncoder().encode(json);
  return "z." + toB64(await pipe(raw, new CompressionStream("deflate-raw")));
}
// Plain JSON text back from a stored blob (older plain text passes through).
export async function unpack(code) {
  if (!code.startsWith("z.")) return code;
  const raw = await pipe(fromB64(code.slice(2)), new DecompressionStream("deflate-raw"));
  return new TextDecoder().decode(raw);
}
// A short checksum, so an unchanged game is not backed up twice.
export function sum(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36) + "." + text.length;
}

const blank = () => ({ slots: Array(slotCount).fill(null), backups: [] });
export function readIndex(store) {
  let all = {};
  try {
    all = JSON.parse(store.getItem(indexKey)) || {};
  } catch {}
  for (const m of Object.keys(all)) {
    const b = all[m] || {};
    all[m] = {
      slots: Array.from({ length: slotCount }, (_, i) => b.slots?.[i] || null),
      backups: Array.isArray(b.backups) ? b.backups : [],
    };
  }
  return all;
}
function writeIndex(store, all) {
  store.setItem(indexKey, JSON.stringify(all));
}
// What a save shows in the list: game month, lines, cash, stations.
export function describe(state) {
  return {
    month: state?.month || 0,
    lines: state?.lines?.length || 0,
    stations: state?.stations?.length || 0,
    cash: Math.round((state?.cash || 0) * 100) / 100,
  };
}
export function list(store, mode) {
  return readIndex(store)[mode] || blank();
}

// Removes the oldest backup of any mode (never `keep`) from `all` and its blob;
// false when there is none to remove.
function dropOldest(store, all, keep) {
  let pick;
  for (const [m, b] of Object.entries(all))
    for (const e of b.backups)
      if (e !== keep && (!pick || e.at < pick.e.at)) pick = { m, e };
  if (!pick) return false;
  store.removeItem(blobKey(pick.m, pick.e.id));
  all[pick.m].backups = all[pick.m].backups.filter((e) => e !== pick.e);
  return true;
}
// Writes a key, removing old backups to make room when storage is full.
// Throws when nothing more can be removed.
export function fit(store, key, value) {
  for (;;) {
    try {
      store.setItem(key, value);
      return;
    } catch (e) {
      const all = readIndex(store);
      if (!dropOldest(store, all)) throw e;
      writeIndex(store, all);
    }
  }
}

async function put(store, mode, id, json, meta) {
  const code = await pack(json);
  fit(store, blobKey(mode, id), code);
  const all = readIndex(store);
  all[mode] ??= blank();
  const entry = { id, at: Date.now(), sum: sum(json), bytes: code.length, ...meta };
  if (id.startsWith("s")) all[mode].slots[+id.slice(1) - 1] = entry;
  else {
    all[mode].backups.unshift(entry);
    for (const old of all[mode].backups.splice(backupCount))
      store.removeItem(blobKey(mode, old.id));
  }
  for (;;)
    try {
      writeIndex(store, all);
      return entry;
    } catch (e) {
      if (!dropOldest(store, all, entry)) {
        store.removeItem(blobKey(mode, id));
        throw e;
      }
    }
}

// Saves the game into slot n (1–3), replacing what was there.
export function saveSlot(store, mode, n, json) {
  return put(store, mode, "s" + n, json, describe(JSON.parse(json)));
}
// Adds a backup unless the newest one is the same game. why: "auto",
// "open", "edit", "load".
export async function backup(store, mode, json, why = "auto", at = Date.now()) {
  const last = list(store, mode).backups[0];
  if (last && last.sum === sum(json)) return null;
  const e = await put(store, mode, "b" + at, json, { why, at, ...describe(JSON.parse(json)) });
  return e;
}
export async function read(store, mode, id) {
  const code = store.getItem(blobKey(mode, id));
  if (code == null) throw new Error("missing");
  const json = await unpack(code);
  JSON.parse(json);
  return json;
}
export function remove(store, mode, id) {
  const all = readIndex(store);
  if (!all[mode]) return;
  store.removeItem(blobKey(mode, id));
  all[mode].slots = all[mode].slots.map((e) => (e?.id === id ? null : e));
  all[mode].backups = all[mode].backups.filter((e) => e.id !== id);
  writeIndex(store, all);
}

// Just before a risky edit: the game as it is, written at once in plain JSON
// so it survives even if the edit crashes the page. Folded into the backups
// right after (or on the next open, if the page died first).
export function guard(store, mode, json) {
  try {
    store.setItem(beforeKey(mode), json);
    return true;
  } catch {
    return false;
  }
}
export async function fold(store, mode) {
  const json = store.getItem(beforeKey(mode));
  if (json == null) return null;
  let e = null;
  try {
    JSON.parse(json);
    e = await backup(store, mode, json, "edit");
  } catch {}
  store.removeItem(beforeKey(mode));
  return e;
}

// Crash check: game.mjs marks the live save's key on load and clears it on
// pagehide, so a mark still there at the next open means the visit crashed.
export const crashed = (store, key) => store.getItem(bootKey) === key;

// "2 min ago", "3 h ago", "Dec 20".
export function ago(at, now = Date.now()) {
  const m = Math.round((now - at) / 60000);
  if (m < 1) return "now";
  if (m < 60) return m + " min ago";
  if (m < 24 * 60) return Math.round(m / 60) + " h ago";
  return new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// ── Saving never fails (Logan, Dec 24 2026: "You have to be able to save the
// city no matter what", after "Storage is full" with every slot empty). A
// phone gives a site about 5 MB of localStorage, and plain copies of several
// long games fill it. When a write doesn't fit: old backups go, the plain
// copies taken before edits go, other games' saves are deflated in place
// (each still loads), this save is deflated, then it goes to IndexedDB
// (far larger), and last of all it is handed over as a file to keep.
export const IDB = "idb";
const DB = "right-of-way",
  STORE = "saves";
function db() {
  return new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
async function idb(mode, key, value) {
  const d = await db();
  return new Promise((ok, no) => {
    const tx = d.transaction(STORE, mode),
      req = mode === "readonly" ? tx.objectStore(STORE).get(key) : tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => ok(req.result);
    tx.onerror = tx.onabort = () => no(tx.error);
  });
}
const keys = (store) => {
  const out = [];
  try {
    for (let i = 0; i < store.length; i++) out.push(store.key(i));
  } catch {}
  return out;
};
// Room for one more write: returns true when anything was freed.
export async function makeRoom(store, keep) {
  let freed = false;
  const all = readIndex(store);
  while (dropOldest(store, all)) freed = true;
  if (freed) writeIndex(store, all);
  for (const k of keys(store))
    if (k?.startsWith("right-of-way.before.")) (store.removeItem(k), (freed = true));
  for (const k of keys(store)) {
    if (!k?.startsWith("right-of-way.") || k === keep) continue;
    const v = store.getItem(k);
    if (!v || v.length < 20000 || v[0] !== "{") continue;
    try {
      const z = await pack(v);
      store.removeItem(k);
      store.setItem(k, z);
      freed = true;
    } catch {
      try {
        store.setItem(k, v);
      } catch {}
    }
  }
  return freed;
}
// A live save as an object, wherever it was kept. null when there is none.
export async function readLive(store, key) {
  const v = store.getItem(key);
  if (v == null) return null;
  if (v === IDB) return JSON.parse(await idb("readonly", key));
  return JSON.parse(await unpack(v));
}
// The live save, written somewhere it will load from: "plain", "packed",
// "idb", or "none" when even IndexedDB refused (the caller hands it over as
// a file).
export async function writeLive(store, key, json) {
  try {
    store.setItem(key, json);
    return "plain";
  } catch {}
  await makeRoom(store, key);
  try {
    store.setItem(key, json);
    return "plain";
  } catch {}
  try {
    const z = await pack(json);
    store.removeItem(key);
    store.setItem(key, z);
    return "packed";
  } catch {}
  try {
    await idb("readwrite", key, json);
    store.removeItem(key);
    store.setItem(key, IDB);
    return "idb";
  } catch {}
  return "none";
}
// A save as a file to keep, for when the device has no room at all.
export function download(json, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  a.download = name;
  document.body.append(a);
  a.click();
  setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 1000);
}

// ── Deleting (menu.mjs): one drawn map's saves, or everything on this device.
const forgetIdb = (names) =>
  db()
    .then(
      (d) =>
        new Promise((ok) => {
          const tx = d.transaction(STORE, "readwrite");
          for (const k of names) tx.objectStore(STORE).delete(k);
          tx.oncomplete = tx.onerror = tx.onabort = () => (d.close(), ok());
        }),
    )
    .catch(() => {});
// Every key a drawn map wrote: live saves (key + ".area." + id, area.mjs
// areaKey), its slots and backups (mode + ":" + id) and their blobs.
export async function forgetArea(store, id) {
  const all = readIndex(store),
    idbKeys = [];
  for (const m of Object.keys(all))
    if (m.endsWith(":" + id)) {
      for (const e of [...all[m].slots, ...all[m].backups]) if (e) store.removeItem(blobKey(m, e.id));
      delete all[m];
    }
  try {
    writeIndex(store, all);
  } catch {}
  for (const k of keys(store))
    if (k?.startsWith("right-of-way.") && (k.endsWith(".area." + id) || k.endsWith(":" + id) || k.includes(":" + id + "."))) {
      if (store.getItem(k) === IDB) idbKeys.push(k);
      store.removeItem(k);
    }
  if (idbKeys.length && globalThis.indexedDB) await forgetIdb(idbKeys);
}
// Reset everything: every Right of Way key in this browser and its
// IndexedDB copies. Other Game Lab games keep theirs.
export async function wipe(store) {
  for (const k of keys(store)) if (k?.startsWith("right-of-way.")) store.removeItem(k);
  if (!globalThis.indexedDB) return;
  await new Promise((ok) => {
    const r = indexedDB.deleteDatabase(DB);
    r.onsuccess = r.onerror = r.onblocked = () => ok();
  });
}
