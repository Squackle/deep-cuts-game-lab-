// Right of Way drawn areas: the build queue and its status.
//
// A player draws an area on the US map (right-of-way/draw.mjs). POST asks for
// it to be built; the build runs on GitHub Actions (right-of-way-areas.yml).
// With a GitHub token saved as the Pages secret ROW_BUILD_TOKEN, the Lab starts
// that area's own build at once (several build side by side, up to BUILDS at a
// time); without one, or past the cap, the workflow's poller picks it up from
// GET ?queue=1 within a few minutes. Each built area is a GitHub release, row-area-<id>: progress.json
// while it builds, manifest.json once every file is up. GET ?id= reads those.
// Requests sit in the Lab's D1 (bound as MANA_DB) in table row_areas.
import { MAX_KM2, MIN_KM2 } from "../../../right-of-way/limits.mjs";
export { MAX_KM2, MIN_KM2 };
export const REPO = "Squackle/deep-cuts-game-lab-";
// Most area builds running at once (each is one Actions job).
export const BUILDS = 6;
// A build the Lab started counts as taken for this long before the poller may
// try it (a job waiting for a runner shows no progress yet).
export const SENT_MS = 30 * 60e3;
// Most new areas one visitor can ask for in a day, and most waiting at once.
export const PER_DAY = 6;
export const MAX_WAITING = 40;
export const FILE = /^(area|manifest|progress|zones|base|road|rails|aeroways|limits|cut-index)\.json$|^(commutes\.z|streets\.z|elevation\.z|walk|trips|buildings(-\d{1,2})?|cut--?\d{1,3}_-?\d{1,3})\.bin$/;
// A shape drawn inside a ready-made rail region (corridors.json) isn't built:
// the game cuts it from the region's tiles (right-of-way/cut.mjs). Its row keeps
// state 'cut' and the region's id, so it can still be shared and opened by id.
export const REGION = /^hsr[a-z]{2,40}$/;

const json = (v, status = 200, extra = {}) =>
  new Response(JSON.stringify(v), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra },
  });

// Area of a ring of [lon, lat] in km² (equal-area sinusoidal about its middle).
export function km2(ring) {
  const lat0 = ring.reduce((a, p) => a + p[1], 0) / ring.length;
  const k = Math.cos((lat0 * Math.PI) / 180) * 111.32;
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
    a += ring[j][0] * k * ring[i][1] * 110.9 - ring[i][0] * k * ring[j][1] * 110.9;
  return Math.abs(a / 2);
}
// A drawn ring, cleaned: 3 to 400 points inside the lower 48, 3 decimals.
export function cleanRing(ring) {
  if (!Array.isArray(ring) || ring.length < 3 || ring.length > 400) return null;
  const out = [];
  for (const p of ring) {
    if (!Array.isArray(p) || p.length !== 2) return null;
    const [lon, lat] = p.map(Number);
    if (!(lon >= -125.5 && lon <= -66 && lat >= 24 && lat <= 49.6)) return null;
    out.push([Math.round(lon * 1000) / 1000, Math.round(lat * 1000) / 1000]);
  }
  return out;
}
export async function idOf(ring) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(ring)));
  return [...new Uint8Array(d)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
}
const clean = (t, n = 60) => String(t || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);

let ready = null;
export async function ensure(db) {
  if (ready === db) return;
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS row_areas (id TEXT PRIMARY KEY, ring TEXT NOT NULL, name TEXT, anchors TEXT, created INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 1, state TEXT NOT NULL DEFAULT 'queued', who TEXT, sent INTEGER, region TEXT)",
    )
    .run();
  // Tables made before builds were started from here have no sent column.
  await db.prepare("ALTER TABLE row_areas ADD COLUMN sent INTEGER").run().catch(() => {});
  await db.prepare("ALTER TABLE row_areas ADD COLUMN region TEXT").run().catch(() => {});
  ready = db;
}

// Starts one area's build on GitHub now (workflow_dispatch with the area as
// input). False when there is no token, the cap is reached or GitHub says no;
// the poller then builds it as before.
export async function dispatch(db, env, item, fetcher = fetch) {
  const token = env.ROW_BUILD_TOKEN;
  if (!token) return false;
  const api = "https://api.github.com/repos/" + REPO + "/actions/workflows/right-of-way-areas.yml";
  const headers = { authorization: "Bearer " + token, accept: "application/vnd.github+json", "user-agent": "deep-cuts-game-lab", "x-github-api-version": "2022-11-28" };
  try {
    let busy = 0;
    for (const s of ["in_progress", "queued"]) {
      const r = await fetcher(api + "/runs?status=" + s + "&per_page=1", { headers });
      if (!r.ok) return false;
      busy += (await r.json()).total_count | 0;
    }
    // The poller is one of the running jobs.
    if (busy > BUILDS) return false;
    const res = await fetcher(api + "/dispatches", {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ ref: "main", inputs: { area: JSON.stringify(item) } }),
    });
    if (!res.ok) return false;
    await db.prepare("UPDATE row_areas SET sent = ? WHERE id = ?").bind(Date.now(), item.id).run();
    return true;
  } catch {
    return false;
  }
}
const item = (r) => ({ id: r.id, ring: JSON.parse(r.ring), name: r.name || "", anchors: JSON.parse(r.anchors || "[]"), tries: r.tries });

// GitHub release files, read through the edge cache (fetch with cf cacheTtl).
export async function releaseFile(id, name, ttl = 30, fetcher = fetch, v = "") {
  const url = "https://github.com/" + REPO + "/releases/download/row-area-" + id + "/" + name + (v ? "?v=" + v : "");
  const res = await fetcher(url, { cf: { cacheTtl: ttl, cacheEverything: true }, redirect: "follow" });
  return res.ok ? res : null;
}

export async function status(db, id, fetcher = fetch) {
  const row = await db.prepare("SELECT id, name, created, tries, state, ring, anchors, region FROM row_areas WHERE id = ?").bind(id).first();
  if (row?.state === "cut")
    return { id, state: "ready", cut: row.region, name: row.name || "", ring: JSON.parse(row.ring), anchors: JSON.parse(row.anchors || "[]") };
  const done = await releaseFile(id, "manifest.json", 300, fetcher);
  if (done) {
    const m = await done.json();
    if (row && row.state !== "ready") await db.prepare("UPDATE row_areas SET state = 'ready' WHERE id = ?").bind(id).run();
    return { id, state: "ready", name: m.name || row?.name || "", km2: m.km2, sizes: m.sizes };
  }
  if (!row) return { id, state: "unknown" };
  const p = await releaseFile(id, "progress.json", 20, fetcher);
  const prog = p ? await p.json().catch(() => null) : null;
  if (prog?.failed && (prog.try || 1) >= row.tries) {
    if (row.state !== "failed") await db.prepare("UPDATE row_areas SET state = 'failed' WHERE id = ?").bind(id).run();
    return { id, state: "failed", name: row.name, why: clean(prog.failed, 200) };
  }
  if (prog && !prog.failed)
    return { id, state: "building", name: row.name, step: clean(prog.step, 40), done: prog.done | 0, of: prog.of | 0, at: prog.at };
  const ahead = await db
    .prepare("SELECT COUNT(*) AS n FROM row_areas WHERE state = 'queued' AND created < ? AND created > ?")
    .bind(row.created, Date.now() - 7 * 864e5)
    .first();
  return { id, state: "queued", name: row.name, ahead: ahead?.n || 0, since: row.created };
}

export async function request(db, body, who, fetcher = fetch, env = {}) {
  const ring = cleanRing(body?.ring);
  if (!ring) return json({ error: "Draw an area inside the lower 48 states." }, 400);
  const size = km2(ring);
  if (size > MAX_KM2) return json({ error: "Draw a smaller area: " + Math.round(size).toLocaleString("en-US") + " km² is over the " + MAX_KM2.toLocaleString("en-US") + " km² limit." }, 400);
  if (size < MIN_KM2) return json({ error: "Draw a bigger area." }, 400);
  // Up to two towns the area joins (a two-city region from the search).
  const anchors = (Array.isArray(body?.anchors) ? body.anchors.slice(0, 2) : [])
    .map((p) => cleanRing([p, p, p])?.[0])
    .filter(Boolean);
  const id = await idOf(ring);
  await ensure(db);
  const row = await db.prepare("SELECT state, tries FROM row_areas WHERE id = ?").bind(id).first();
  // A cut that couldn't be made in the game (it reached past the region) is built after all.
  if (row?.state === "cut" && body?.build) {
    await db.prepare("UPDATE row_areas SET state = 'queued', region = NULL, created = ? WHERE id = ?").bind(Date.now(), id).run();
    const again = await db.prepare("SELECT id, ring, name, anchors, tries FROM row_areas WHERE id = ?").bind(id).first();
    if (again) await dispatch(db, env, item(again), fetcher);
    return json(await status(db, id, fetcher));
  }
  if (row) {
    if (body?.retry && row.state === "failed") {
      await db.prepare("UPDATE row_areas SET tries = tries + 1, state = 'queued', created = ?, sent = NULL WHERE id = ?").bind(Date.now(), id).run();
      const again = await db.prepare("SELECT id, ring, name, anchors, tries FROM row_areas WHERE id = ?").bind(id).first();
      if (again) await dispatch(db, env, item(again), fetcher);
    }
    return json(await status(db, id, fetcher));
  }
  const day = new Date().toISOString().slice(0, 10);
  const tag = await idOf([who || "", day]);
  const region = REGION.test(body?.region || "") ? body.region : null;
  if (region) {
    const all = await db.prepare("SELECT COUNT(*) AS n FROM row_areas WHERE who = ?").bind(tag).first();
    if ((all?.n || 0) >= 10 * PER_DAY) return json({ error: "That's today's limit of new maps. Try again tomorrow." }, 429);
    await db
      .prepare("INSERT INTO row_areas (id, ring, name, anchors, created, tries, state, who, region) VALUES (?, ?, ?, ?, ?, 1, 'cut', ?, ?)")
      .bind(id, JSON.stringify(ring), clean(body?.name), JSON.stringify(anchors), Date.now(), tag, region)
      .run();
    return json(await status(db, id, fetcher), 201);
  }
  const mine = await db.prepare("SELECT COUNT(*) AS n FROM row_areas WHERE who = ? AND state != 'cut'").bind(tag).first();
  if ((mine?.n || 0) >= PER_DAY) return json({ error: "That's today's limit of new maps. Try again tomorrow." }, 429);
  const waiting = await db.prepare("SELECT COUNT(*) AS n FROM row_areas WHERE state = 'queued' AND created > ?").bind(Date.now() - 7 * 864e5).first();
  if ((waiting?.n || 0) >= MAX_WAITING) return json({ error: "Lots of maps are being built right now. Try again later." }, 429);
  await db
    .prepare("INSERT INTO row_areas (id, ring, name, anchors, created, tries, state, who) VALUES (?, ?, ?, ?, ?, 1, 'queued', ?)")
    .bind(id, JSON.stringify(ring), clean(body?.name), JSON.stringify(anchors), Date.now(), tag)
    .run();
  await dispatch(db, env, { id, ring, name: clean(body?.name), anchors, tries: 1 }, fetcher);
  return json(await status(db, id, fetcher), 201);
}

// What the build workflow reads: every area still waiting, oldest first, less
// those the Lab started itself in the last SENT_MS. One already built (its
// release has manifest.json) is marked ready instead.
export async function queue(db, fetcher = fetch) {
  await ensure(db);
  const { results } = await db
    .prepare("SELECT id, ring, name, anchors, tries FROM row_areas WHERE state = 'queued' AND created > ? AND (sent IS NULL OR sent < ?) ORDER BY created LIMIT 10")
    .bind(Date.now() - 7 * 864e5, Date.now() - SENT_MS)
    .all();
  const out = [];
  for (const r of results || []) {
    if (await releaseFile(r.id, "manifest.json", 300, fetcher)) {
      await db.prepare("UPDATE row_areas SET state = 'ready' WHERE id = ?").bind(r.id).run();
      continue;
    }
    out.push(item(r));
  }
  return out;
}

export async function handle(request_, env, fetcher = fetch) {
  const db = env.MANA_DB;
  if (!db) return json({ error: "Map building is off." }, 503);
  const url = new URL(request_.url);
  try {
    if (request_.method === "POST") {
      const body = await request_.json().catch(() => null);
      return await request(db, body, request_.headers.get("cf-connecting-ip"), fetcher, env);
    }
    if (url.searchParams.has("queue")) return json(await queue(db, fetcher));
    const id = url.searchParams.get("id");
    if (!id || !/^[a-z0-9]{6,32}$/.test(id)) return json({ error: "No area." }, 400);
    await ensure(db);
    return json(await status(db, id, fetcher));
  } catch (e) {
    return json({ error: "Map building is busy. Try again in a minute." }, 503);
  }
}
