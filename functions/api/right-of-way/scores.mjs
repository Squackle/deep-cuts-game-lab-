// Daily map scores for Right of Way. Off until a D1 database is bound as
// ROW_DB; until then every call answers 503 and the game shows only the
// results kept on the player's own device. Scores are sent by the browser and
// are not re-checked by replaying the game, so the board is for fun only.
// Nothing personal is stored: a random browser id, the day and the numbers.
import { isDay, today } from "../../../right-of-way/days.mjs";

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS row_daily (
    day TEXT NOT NULL,
    player TEXT NOT NULL,
    score REAL NOT NULL,
    rides INTEGER NOT NULL,
    lines INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (day, player)
  )`,
  `CREATE INDEX IF NOT EXISTS row_daily_rank ON row_daily (day, score DESC, created_at ASC)`,
];

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });

export const isPlayer = (id) => /^[a-z0-9]{16}$/.test(id || "");
// "Builder 7Q2K": a short public name made from the browser id.
export const nameOf = (id) => "Builder " + id.slice(-4).toUpperCase();

// Today and yesterday are open, so a run that ends after midnight still counts.
export function openDays(now = new Date()) {
  const d = today(now);
  const y = new Date(Date.parse(d + "T00:00:00Z") - 86400000).toISOString().slice(0, 10);
  return [d, y];
}

export function check(body, now = new Date()) {
  const { day, player, score, rides, lines } = body || {};
  if (!isDay(day) || !openDays(now).includes(day)) return "That map is closed.";
  if (!isPlayer(player)) return "Invalid player.";
  if (!Number.isFinite(score) || score < -100000 || score > 1000000) return "Invalid score.";
  if (!Number.isInteger(rides) || rides < 0 || rides > 5000000) return "Invalid rides.";
  if (!Number.isInteger(lines) || lines < 0 || lines > 80) return "Invalid lines.";
  return "";
}

function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  if (origin) {
    try {
      if (new URL(origin).origin !== new URL(request.url).origin) return false;
    } catch {
      return false;
    }
  }
  return request.headers.get("Sec-Fetch-Site") !== "cross-site";
}

// A few posts a minute from one address per running copy of the function.
const hits = new Map();
function allow(ip, now) {
  const list = (hits.get(ip) || []).filter((t) => t > now - 60000);
  if (list.length >= 6) return false;
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return true;
}

export function d1Store(db) {
  let ready = null;
  const schema = () =>
    (ready ??= (async () => {
      for (const sql of SCHEMA) await db.prepare(sql).run();
    })().catch((e) => {
      ready = null;
      throw e;
    }));
  return {
    async add(row) {
      await schema();
      await db
        .prepare(
          "INSERT OR IGNORE INTO row_daily (day, player, score, rides, lines, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .bind(row.day, row.player, row.score, row.rides, row.lines, row.at)
        .run();
    },
    async top(day, n = 10) {
      await schema();
      const r = await db
        .prepare(
          "SELECT player, score, rides, lines FROM row_daily WHERE day = ? ORDER BY score DESC, created_at ASC LIMIT ?",
        )
        .bind(day, n)
        .all();
      return r.results || [];
    },
    async count(day) {
      await schema();
      return (await db.prepare("SELECT COUNT(*) AS n FROM row_daily WHERE day = ?").bind(day).first())?.n || 0;
    },
    async mine(day, player) {
      await schema();
      const row = await db
        .prepare("SELECT score, rides, lines, created_at FROM row_daily WHERE day = ? AND player = ?")
        .bind(day, player)
        .first();
      if (!row) return null;
      const above = await db
        .prepare(
          "SELECT COUNT(*) AS n FROM row_daily WHERE day = ? AND (score > ? OR (score = ? AND created_at < ?))",
        )
        .bind(day, row.score, row.score, row.created_at)
        .first();
      return { ...row, rank: (above?.n || 0) + 1 };
    },
  };
}

export async function board(store, day, player) {
  const [top, total, mine] = await Promise.all([
    store.top(day),
    store.count(day),
    isPlayer(player) ? store.mine(day, player) : null,
  ]);
  return {
    day,
    total,
    top: top.map((r, i) => ({
      rank: i + 1,
      name: nameOf(r.player),
      you: r.player === player,
      score: r.score,
      rides: r.rides,
      lines: r.lines,
    })),
    you: mine && { rank: mine.rank, score: mine.score },
  };
}

export async function getBoard(store, request) {
  const url = new URL(request.url),
    day = url.searchParams.get("day") || today();
  if (!isDay(day)) return json({ error: "Invalid day." }, 400);
  return json(await board(store, day, url.searchParams.get("player")));
}

export async function postScore(store, request, now = Date.now()) {
  if (!sameOrigin(request)) return json({ error: "Same-origin requests only." }, 403);
  const text = await request.text();
  if (text.length > 2000) return json({ error: "Payload too large." }, 413);
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: "Invalid JSON." }, 400);
  }
  const problem = check(body, new Date(now));
  if (problem) return json({ error: problem }, 400);
  const ip = (request.headers.get("CF-Connecting-IP") || "local").slice(0, 64);
  if (!allow(ip, now)) return json({ error: "Too many scores. Try again shortly." }, 429);
  await store.add({
    day: body.day,
    player: body.player,
    score: Math.round(body.score * 10) / 10,
    rides: body.rides,
    lines: body.lines,
    at: now,
  });
  return json(await board(store, body.day, body.player));
}

export function gate(env) {
  return env?.ROW_DB ? null : json({ error: "Scores are not set up yet.", offline: true }, 503);
}
export const offline = () => json({ error: "Storage is unavailable.", offline: true }, 503);
