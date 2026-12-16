import { BALANCE_MAX_AGE_MS, BALANCE_ROW_CAP, aggregateBalance, hasPersonalData, judgeVerified, validateBalance } from '../../../mana-legends/autobattler/balance.mjs';
import { ECONOMY } from '../../../mana-legends/autobattler/roster.mjs';
import {
  SNAPSHOT_KEEP, SNAPSHOT_MAX_AGE_MS, anonName, isId, pickOpponent, rankLeaderboard, sanitizeName, validateBoard, verifyFight,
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

const balanceHits = [];
function allowBalancePost(now) {
  const cutoff = now - 60000;
  while (balanceHits.length && balanceHits[0] < cutoff) balanceHits.shift();
  if (balanceHits.length >= 40) return false;
  balanceHits.push(now);
  return true;
}

export async function postSnapshot(store, request, now = Date.now()) {
  if (!sameOrigin(request)) return json({ error: 'Same-origin requests only.' }, 403);
  const parsed = await readBody(request);
  if (parsed.error) return parsed.error;
  const { playerId, runId, board } = parsed.body || {};
  if (!isId(playerId) || !isId(runId)) return json({ error: 'Invalid player or run.' }, 400);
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
  if (!isId(playerId) || !isId(runId) || !Number.isInteger(round) || !Number.isInteger(level)) {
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
  if (!isId(playerId) || !isId(matchId)) {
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
  // Only the request that flips the match from unverified may score it, so a burst of
  // identical results cannot add the same win more than once.
  if (await store.markMatch(matchId, verified.winner, now) === false) {
    const settled = await store.getMatch(matchId);
    return json({ ok: true, verified: true, winner: settled?.verifiedWinner || verified.winner, already: true });
  }
  const addWin = verified.winner === 'A' ? 1 : 0;
  await store.recordScore(playerId, Math.max(match.round, verified.round || match.round), addWin, now);
  return json({ ok: true, verified: true, winner: verified.winner, healthLoss: verified.healthLoss });
}

// The top 20, and, when the caller names its own anonymous player id, where
// that player stands. Ids never leave the server: a row is marked `you` instead.
export async function getLeaderboard(store, request = null) {
  const playerId = request ? new URL(request.url).searchParams.get('playerId') || '' : '';
  const asking = isId(playerId) ? playerId : null;
  const rows = rankLeaderboard(await store.leaderboard(20)).slice(0, 20).map(row => ({
    name: row.displayName || anonName(row.id),
    bestRound: row.bestRound,
    wins: row.wins,
    ...(asking && row.id === asking ? { you: true } : {}),
  }));
  let me = null;
  if (asking && store.standing) {
    const mine = await store.standing(asking);
    if (mine) me = { name: mine.displayName || anonName(asking), bestRound: mine.bestRound, wins: mine.wins, position: mine.bestRound > 0 ? mine.position : null };
  }
  return json({ rows, me });
}

export async function postBalance(store, request, now = Date.now()) {
  if (!sameOrigin(request)) return json({ error: 'Same-origin requests only.' }, 403);
  const parsed = await readBody(request);
  if (parsed.error) return parsed.error;
  if (hasPersonalData(parsed.body)) return json({ error: 'Personal data is not accepted.' }, 400);
  const checked = validateBalance(parsed.body);
  if (!checked.ok) return json({ error: checked.error }, 400);
  if (!allowBalancePost(now)) return json({ error: 'Too many run summaries. Try again shortly.' }, 429);
  if (await store.findBalanceRun(checked.run.runId)) return json({ ok: true, already: true });
  const judged = judgeVerified(checked.run, await store.verifiedMatches(checked.run.runId));
  await store.insertBalance(judged, now);
  await store.pruneBalance(now);
  return json({ ok: true, verified: judged.verified === 1, placement: judged.placement });
}

export async function getBalance(store, now = Date.now()) {
  const runs = await store.recentBalance(now - BALANCE_MAX_AGE_MS);
  const body = aggregateBalance(runs);
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=180',
      'X-Robots-Tag': 'noindex',
    },
  });
}

export async function postName(store, request, now = Date.now()) {
  if (!sameOrigin(request)) return json({ error: 'Same-origin requests only.' }, 403);
  const parsed = await readBody(request);
  if (parsed.error) return parsed.error;
  const { playerId, name } = parsed.body || {};
  if (!isId(playerId)) return json({ error: 'Invalid player.' }, 400);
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
      // One atomic upsert, so parallel requests cannot all read the same count and slip past the limit.
      const row = await db.prepare(`INSERT INTO mana_rate (key, hits, window_start) VALUES (?, 1, ?)
        ON CONFLICT(key) DO UPDATE SET
          hits = CASE WHEN window_start = excluded.window_start THEN hits + 1 ELSE 1 END,
          window_start = excluded.window_start
        RETURNING hits`).bind(key, windowStart).first();
      return (row?.hits ?? 1) <= limit;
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
      const done = await db.prepare('UPDATE mana_matches SET verified_winner = ?, verified_at = ? WHERE id = ? AND verified_winner IS NULL').bind(winner, now, id).run();
      return (done?.meta?.changes ?? 1) > 0;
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
    async findBalanceRun(runId) {
      await ensureSchema(db);
      const row = await db.prepare('SELECT run_id FROM mana_balance_runs WHERE run_id = ?').bind(runId).first();
      return row ? { runId: row.run_id } : null;
    },
    async verifiedMatches(runId) {
      await ensureSchema(db);
      const query = await db.prepare('SELECT round, verified_winner FROM mana_matches WHERE run_id = ? AND verified_winner IS NOT NULL').bind(runId).all();
      return (query.results || []).map(row => ({ round: row.round, winner: row.verified_winner }));
    },
    async insertBalance(run, now) {
      await ensureSchema(db);
      const statements = [
        db.prepare(`INSERT INTO mana_balance_runs
          (run_id, placement, round_reached, boards_cleared, verified, phase, board_json, traits_json, items_json, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
          .bind(run.runId, run.placement, run.roundReached, run.boardsCleared, run.verified, run.phase, JSON.stringify({ units: run.units }), JSON.stringify(run.traits), JSON.stringify(run.items || []), now),
      ];
      for (const row of run.shop) {
        statements.push(db.prepare(`INSERT INTO mana_balance_shop
          (run_id, card_id, buys, sells, on_board, star2, star3)
          VALUES (?, ?, ?, ?, ?, ?, ?)`)
          .bind(run.runId, row.cardId, row.buys, row.sells, row.onBoard, row.star2, row.star3));
      }
      if (statements.length === 1) await statements[0].run();
      else await db.batch(statements);
    },
    async pruneBalance(now) {
      await ensureSchema(db);
      const cutoff = now - BALANCE_MAX_AGE_MS;
      await db.prepare('DELETE FROM mana_balance_shop WHERE run_id IN (SELECT run_id FROM mana_balance_runs WHERE created_at < ?)').bind(cutoff).run();
      await db.prepare('DELETE FROM mana_balance_runs WHERE created_at < ?').bind(cutoff).run();
    },
    async recentBalance(since) {
      await ensureSchema(db);
      const runs = await db.prepare(`SELECT run_id, placement, round_reached, boards_cleared, verified, phase, board_json, traits_json, items_json
        FROM mana_balance_runs WHERE created_at >= ? ORDER BY created_at DESC LIMIT ?`).bind(since, BALANCE_ROW_CAP).all();
      const shop = await db.prepare(`SELECT run_id, card_id, buys, sells, on_board, star2, star3 FROM mana_balance_shop
        WHERE run_id IN (SELECT run_id FROM mana_balance_runs WHERE created_at >= ? ORDER BY created_at DESC LIMIT ?)`).bind(since, BALANCE_ROW_CAP).all();
      const byRun = new Map();
      for (const row of shop.results || []) {
        if (!byRun.has(row.run_id)) byRun.set(row.run_id, []);
        byRun.get(row.run_id).push({ cardId: row.card_id, buys: row.buys, sells: row.sells, onBoard: row.on_board, star2: row.star2, star3: row.star3 });
      }
      return (runs.results || []).map(row => ({
        runId: row.run_id,
        placement: row.placement,
        roundReached: row.round_reached,
        boardsCleared: row.boards_cleared,
        verified: row.verified,
        phase: row.phase,
        units: JSON.parse(row.board_json).units || [],
        traits: JSON.parse(row.traits_json),
        items: JSON.parse(row.items_json),
        shop: byRun.get(row.run_id) || [],
      }));
    },
    async standing(id) {
      await ensureSchema(db);
      const row = await db.prepare('SELECT display_name, best_round, wins, updated_at FROM mana_players WHERE id = ?').bind(id).first();
      if (!row) return null;
      const ahead = row.best_round > 0 ? await db.prepare(`SELECT COUNT(*) AS ahead FROM mana_players WHERE best_round > 0 AND (best_round > ?1
        OR (best_round = ?1 AND (wins > ?2 OR (wins = ?2 AND updated_at < ?3))))`).bind(row.best_round, row.wins, row.updated_at).first() : null;
      return { displayName: row.display_name, bestRound: row.best_round, wins: row.wins, position: (ahead?.ahead || 0) + 1 };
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
