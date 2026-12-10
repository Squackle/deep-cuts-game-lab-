import { ECONOMY } from '../../../mana-legends/autobattler/roster.mjs';
import {
  PLAYER_ID, SNAPSHOT_KEEP, SNAPSHOT_MAX_AGE_MS, anonName, pickOpponent, rankLeaderboard, sanitizeName, validateBoard, verifyFight,
} from '../../../mana-legends/autobattler/online.mjs';
import { ensureSchema } from './schema.mjs';

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
});

function sameOrigin(request) {
  const origin = request.headers.get('Origin');
  if (origin) {
    try { if (new URL(origin).origin !== new URL(request.url).origin) return false; } catch { return false; }
  }
  return request.headers.get('Sec-Fetch-Site') !== 'cross-site';
}

async function readBody(request) {
  const reader = request.body?.getReader();
  if (!reader) return { error: json({ error: 'Invalid JSON.' }, 400) };
  const chunks = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 12000) {
        void reader.cancel().catch(() => {});
        return { error: json({ error: 'Payload too large.' }, 413) };
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const buffer = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) { buffer.set(chunk, offset); offset += chunk.byteLength; }
  try {
    return { body: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer)) };
  } catch {
    return { error: json({ error: 'Invalid JSON.' }, 400) };
  }
}

function clientIp(request) {
  return (request.headers.get('CF-Connecting-IP') || 'local').slice(0, 64);
}

export async function postSnapshot(store, request, now = Date.now()) {
  if (!sameOrigin(request)) return json({ error: 'Same-origin requests only.' }, 403);
  const parsed = await readBody(request);
  if (parsed.error) return parsed.error;
  const { playerId, runId, board } = parsed.body || {};
  if (!PLAYER_ID.test(playerId || '') || !PLAYER_ID.test(runId || '')) return json({ error: 'Invalid player or run.' }, 400);
  const checked = validateBoard(board);
  if (!checked.ok) return json({ error: checked.error }, 400);
  const ip = clientIp(request);
  if (!await store.allow('player:' + playerId, 12, now) || !await store.allow('ip:' + ip, 30, now)) {
    return json({ error: 'Too many boards. Try again shortly.' }, 429);
  }
  await store.upsertPlayer(playerId, now);
  await store.insertSnapshot({ playerId, runId, board: checked.board, createdAt: now });
  await store.prune(now, checked.board.round, checked.board.level);
  return json({ ok: true });
}

export async function getOpponent(store, request, now = Date.now()) {
  if (!sameOrigin(request)) return json({ error: 'Same-origin requests only.' }, 403);
  const url = new URL(request.url);
  const playerId = url.searchParams.get('playerId') || '';
  const runId = url.searchParams.get('runId') || '';
  const round = Number(url.searchParams.get('round'));
  const level = Number(url.searchParams.get('level'));
  if (!PLAYER_ID.test(playerId) || !PLAYER_ID.test(runId) || !Number.isInteger(round) || !Number.isInteger(level)) {
    return json({ error: 'Invalid opponent request.' }, 400);
  }
  if (!await store.allow('opp:' + playerId, 40, now)) return json({ error: 'Too many opponent requests.' }, 429);
  const rows = await store.recentSnapshots(round, level - 1, level + 1, now - SNAPSHOT_MAX_AGE_MS);
  const chosen = pickOpponent(rows, playerId, round, level, () => {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] / 4294967296;
  });
  if (!chosen) return json({ opponent: null });
  const seedBuf = new Uint32Array(1);
  crypto.getRandomValues(seedBuf);
  const seed = seedBuf[0] || 1;
  const matchId = crypto.randomUUID();
  const name = chosen.name || anonName(chosen.playerId);
  await store.insertMatch({
    id: matchId, playerId, runId, seed, round, level,
    opponentPlayerId: chosen.playerId, opponentName: name, opponentBoard: chosen.board, createdAt: now,
  });
  return json({ opponent: chosen.board, name, matchId, seed });
}

export async function postResult(store, request, now = Date.now()) {
  if (!sameOrigin(request)) return json({ error: 'Same-origin requests only.' }, 403);
  const parsed = await readBody(request);
  if (parsed.error) return parsed.error;
  const { playerId, matchId } = parsed.body || {};
  if (!PLAYER_ID.test(playerId || '') || typeof matchId !== 'string' || !PLAYER_ID.test(matchId)) {
    return json({ error: 'Invalid result.' }, 400);
  }
  if (Object.prototype.hasOwnProperty.call(parsed.body, 'winner') || Object.prototype.hasOwnProperty.call(parsed.body, 'healthLoss')) {
    return json({ error: 'The client result is not accepted.' }, 400);
  }
  if (!await store.allow('result:' + playerId, 20, now) || !await store.allow('ip:' + clientIp(request), 30, now)) {
    return json({ error: 'Too many results. Try again shortly.' }, 429);
  }
  const match = await store.getMatch(matchId);
  if (!match || match.playerId !== playerId) return json({ error: 'Unknown match.' }, 404);
  if (match.verifiedWinner) {
    return json({ ok: true, verified: true, winner: match.verifiedWinner, already: true });
  }
  const snapshot = await store.latestSnapshot(playerId, match.runId, match.round);
  if (!snapshot) return json({ error: 'Post the board before the result.' }, 400);
  const checked = validateBoard(snapshot.board);
  if (!checked.ok) return json({ error: checked.error }, 400);
  const verified = verifyFight(checked.board, match.opponentBoard, match.seed);
  await store.markMatch(matchId, verified.winner, now);
  const addWin = verified.winner === 'A' ? 1 : 0;
  await store.recordScore(playerId, Math.max(match.round, verified.round || match.round), addWin, now);
  return json({ ok: true, verified: true, winner: verified.winner, healthLoss: verified.healthLoss });
}

export async function getLeaderboard(store) {
  const rows = rankLeaderboard(await store.leaderboard(20)).slice(0, 20).map(row => ({
    name: row.displayName || anonName(row.id),
    bestRound: row.bestRound,
    wins: row.wins,
  }));
  return json({ rows });
}

export async function postName(store, request, now = Date.now()) {
  if (!sameOrigin(request)) return json({ error: 'Same-origin requests only.' }, 403);
  const parsed = await readBody(request);
  if (parsed.error) return parsed.error;
  const { playerId, name } = parsed.body || {};
  if (!PLAYER_ID.test(playerId || '')) return json({ error: 'Invalid player.' }, 400);
  const cleaned = sanitizeName(name);
  if (!cleaned) return json({ error: 'Choose a different display name.' }, 400);
  if (!await store.allow('name:' + playerId, 10, now)) return json({ error: 'Too many name changes. Try again shortly.' }, 429);
  await store.upsertPlayer(playerId, now);
  await store.setName(playerId, cleaned, now);
  return json({ ok: true, name: cleaned });
}

export function createD1Store(db) {
  return {
    async allow(key, limit, now) {
      await ensureSchema(db);
      const windowStart = Math.floor(now / 60000) * 60000;
      const row = await db.prepare('SELECT hits, window_start FROM mana_rate WHERE key = ?').bind(key).first();
      if (!row || row.window_start !== windowStart) {
        await db.prepare('INSERT INTO mana_rate (key, hits, window_start) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET hits = 1, window_start = excluded.window_start').bind(key, windowStart).run();
        return true;
      }
      if (row.hits >= limit) return false;
      await db.prepare('UPDATE mana_rate SET hits = hits + 1 WHERE key = ?').bind(key).run();
      return true;
    },
    async upsertPlayer(id, now) {
      await ensureSchema(db);
      await db.prepare('INSERT INTO mana_players (id, display_name, best_round, wins, updated_at) VALUES (?, NULL, 0, 0, ?) ON CONFLICT(id) DO NOTHING').bind(id, now).run();
    },
    async insertSnapshot({ playerId, runId, board, createdAt }) {
      await ensureSchema(db);
      await db.prepare('INSERT INTO mana_snapshots (player_id, run_id, round, level, board_json, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(playerId, runId, board.round, board.level, JSON.stringify(board), createdAt).run();
    },
    async prune(now, round, level) {
      await ensureSchema(db);
      await db.prepare('DELETE FROM mana_snapshots WHERE created_at < ?').bind(now - SNAPSHOT_MAX_AGE_MS).run();
      await db.prepare(`DELETE FROM mana_snapshots WHERE round = ? AND level = ? AND id IN (
        SELECT id FROM mana_snapshots WHERE round = ? AND level = ? ORDER BY created_at DESC LIMIT -1 OFFSET ?
      )`).bind(round, level, round, level, SNAPSHOT_KEEP).run();
    },
    async recentSnapshots(round, minLevel, maxLevel, since) {
      await ensureSchema(db);
      const query = await db.prepare(`SELECT s.player_id, s.run_id, s.round, s.level, s.board_json, s.created_at, p.display_name
        FROM mana_snapshots s LEFT JOIN mana_players p ON p.id = s.player_id
        WHERE s.round = ? AND s.level BETWEEN ? AND ? AND s.created_at >= ?
        ORDER BY s.created_at DESC LIMIT 40`).bind(round, minLevel, maxLevel, since).all();
      return (query.results || []).map(row => ({
        playerId: row.player_id,
        runId: row.run_id,
        round: row.round,
        level: row.level,
        board: JSON.parse(row.board_json),
        createdAt: row.created_at,
        name: row.display_name || anonName(row.player_id),
      }));
    },
    async insertMatch(row) {
      await ensureSchema(db);
      await db.prepare(`INSERT INTO mana_matches
        (id, player_id, run_id, seed, round, level, opponent_player_id, opponent_name, opponent_board_json, created_at, verified_winner, verified_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)`)
        .bind(row.id, row.playerId, row.runId, row.seed, row.round, row.level, row.opponentPlayerId, row.opponentName, JSON.stringify(row.opponentBoard), row.createdAt).run();
    },
    async getMatch(id) {
      await ensureSchema(db);
      const row = await db.prepare('SELECT * FROM mana_matches WHERE id = ?').bind(id).first();
      if (!row) return null;
      return {
        id: row.id, playerId: row.player_id, runId: row.run_id, seed: row.seed, round: row.round, level: row.level,
        opponentPlayerId: row.opponent_player_id, opponentName: row.opponent_name,
        opponentBoard: JSON.parse(row.opponent_board_json), verifiedWinner: row.verified_winner,
      };
    },
    async latestSnapshot(playerId, runId, round) {
      await ensureSchema(db);
      const row = await db.prepare('SELECT board_json FROM mana_snapshots WHERE player_id = ? AND run_id = ? AND round = ? ORDER BY created_at DESC LIMIT 1')
        .bind(playerId, runId, round).first();
      return row ? { board: JSON.parse(row.board_json) } : null;
    },
    async markMatch(id, winner, now) {
      await ensureSchema(db);
      await db.prepare('UPDATE mana_matches SET verified_winner = ?, verified_at = ? WHERE id = ? AND verified_winner IS NULL').bind(winner, now, id).run();
    },
    async recordScore(playerId, bestRound, addWin, now) {
      await ensureSchema(db);
      await db.prepare(`UPDATE mana_players
        SET best_round = MAX(best_round, ?), wins = wins + ?, updated_at = ?
        WHERE id = ?`).bind(bestRound, addWin, now, playerId).run();
    },
    async setName(playerId, name, now) {
      await ensureSchema(db);
      await db.prepare('UPDATE mana_players SET display_name = ?, updated_at = ? WHERE id = ?').bind(name, now, playerId).run();
    },
    async leaderboard() {
      await ensureSchema(db);
      const query = await db.prepare('SELECT id, display_name, best_round, wins, updated_at FROM mana_players WHERE best_round > 0 ORDER BY best_round DESC, wins DESC, updated_at ASC LIMIT 20').all();
      return (query.results || []).map(row => ({
        id: row.id, displayName: row.display_name, bestRound: row.best_round, wins: row.wins, updatedAt: row.updated_at,
      }));
    },
  };
}

export function gate(env) {
  if (!env?.MANA_DB) return json({ error: 'Mana Legends storage is not configured.', offline: true }, 503);
  return null;
}

export { ECONOMY };
