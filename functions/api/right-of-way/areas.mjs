// Right of Way drawn areas: the build queue and its status.
//
// A player draws an area on the US map (right-of-way/menu.mjs). POST asks for
// it to be built; the build runs on GitHub Actions (right-of-way-areas.yml),
// which polls GET ?queue=1 every 5 minutes, since the Lab holds no GitHub
// token. Each built area is a GitHub release, row-area-<id>: progress.json
// while it builds, manifest.json once every file is up. GET ?id= reads those.
// Requests sit in the Lab's D1 (bound as MANA_DB) in table row_areas.
export const REPO = "Squackle/deep-cuts-game-lab-";
export const MAX_KM2 = 150000;
export const MIN_KM2 = 40;
// Most new areas one visitor can ask for in a day, and most waiting at once.
export const PER_DAY = 6;
export const MAX_WAITING = 40;
export const FILE = /^(area|manifest|progress|zones|base|road|rails|aeroways|limits)\.json$|^(commutes\.z|streets\.z|elevation\.z|walk|trips|buildings(-\d{1,2})?)\.bin$/;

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

export async function ensure(db) {
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS row_areas (id TEXT PRIMARY KEY, ring TEXT NOT NULL, name TEXT, anchors TEXT, created INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 1, state TEXT NOT NULL DEFAULT 'queued', who TEXT)",
    )
    .run();
}

// GitHub release files, read through the edge cache (fetch with cf cacheTtl).
export async function releaseFile(id, name, ttl = 30, fetcher = fetch) {
  const url = "https://github.com/" + REPO + "/releases/download/row-area-" + id + "/" + name;
  const res = await fetcher(url, { cf: { cacheTtl: ttl, cacheEverything: true }, redirect: "follow" });
  return res.ok ? res : null;
}

export async function status(db, id, fetcher = fetch) {
  const row = await db.prepare("SELECT id, name, created, tries, state FROM row_areas WHERE id = ?").bind(id).first();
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

export async function request(db, body, who, fetcher = fetch) {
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
  if (row) {
    if (body?.retry && row.state === "failed")
      await db.prepare("UPDATE row_areas SET tries = tries + 1, state = 'queued', created = ? WHERE id = ?").bind(Date.now(), id).run();
    return json(await status(db, id, fetcher));
  }
  const day = new Date().toISOString().slice(0, 10);
  const tag = await idOf([who || "", day]);
  const mine = await db.prepare("SELECT COUNT(*) AS n FROM row_areas WHERE who = ?").bind(tag).first();
  if ((mine?.n || 0) >= PER_DAY) return json({ error: "That's today's limit of new maps. Try again tomorrow." }, 429);
  const waiting = await db.prepare("SELECT COUNT(*) AS n FROM row_areas WHERE state = 'queued' AND created > ?").bind(Date.now() - 7 * 864e5).first();
  if ((waiting?.n || 0) >= MAX_WAITING) return json({ error: "Lots of maps are being built right now. Try again later." }, 429);
  await db
    .prepare("INSERT INTO row_areas (id, ring, name, anchors, created, tries, state, who) VALUES (?, ?, ?, ?, ?, 1, 'queued', ?)")
    .bind(id, JSON.stringify(ring), clean(body?.name), JSON.stringify(anchors), Date.now(), tag)
    .run();
  return json(await status(db, id, fetcher), 201);
}

// What the build workflow reads: every area still waiting, oldest first.
// One already built (its release has manifest.json) is marked ready instead.
export async function queue(db, fetcher = fetch) {
  await ensure(db);
  const { results } = await db
    .prepare("SELECT id, ring, name, anchors, tries FROM row_areas WHERE state = 'queued' AND created > ? ORDER BY created LIMIT 10")
    .bind(Date.now() - 7 * 864e5)
    .all();
  const out = [];
  for (const r of results || []) {
    if (await releaseFile(r.id, "manifest.json", 300, fetcher)) {
      await db.prepare("UPDATE row_areas SET state = 'ready' WHERE id = ?").bind(r.id).run();
      continue;
    }
    out.push({ id: r.id, ring: JSON.parse(r.ring), name: r.name || "", anchors: JSON.parse(r.anchors || "[]"), tries: r.tries });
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
      return await request(db, body, request_.headers.get("cf-connecting-ip"), fetcher);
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
