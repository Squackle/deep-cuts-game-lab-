import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getOpponent, getLeaderboard, postName, postResult, postSnapshot } from '../../functions/api/mana-legends/service.mjs';
import { SCHEMA } from '../../functions/api/mana-legends/schema.mjs';
import { applyOpponent, freshRun, fight, useAiOpponent } from '../autobattler/economy.mjs';
import { anonName, pickOpponent, pruneSnapshots, rankLeaderboard, sanitizeName, validateBoard, verifyFight } from '../autobattler/online.mjs';
import { SAVE_KEY, openSave } from '../autobattler/save.mjs';
import { RULES_VERSION } from '../autobattler/roster.mjs';
import { fitsField, simulate } from '../autobattler/simulate.mjs';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const RUN_A = '33333333-3333-4333-8333-333333333333';
const RUN_B = '44444444-4444-4444-8444-444444444444';

function board(cardId, star = 1) {
  return { round: 1, level: 2, commander: 'edgar-markov', units: [{ instanceId: 'u1', cardId, star, col: 0, row: 0 }] };
}

function memoryStore() {
  const snapshots = [];
  const matches = [];
  const players = new Map();
  const rates = new Map();
  let seq = 1;
  return {
    async allow(key, limit, now) {
      const windowStart = Math.floor(now / 60000) * 60000;
      const row = rates.get(key);
      if (!row || row.window !== windowStart) { rates.set(key, { hits: 1, window: windowStart }); return true; }
      if (row.hits >= limit) return false;
      row.hits += 1;
      return true;
    },
    async upsertPlayer(id, now) {
      if (!players.has(id)) players.set(id, { id, displayName: null, bestRound: 0, wins: 0, updatedAt: now });
    },
    async insertSnapshot({ playerId, runId, board: saved, createdAt }) {
      snapshots.push({ id: seq++, playerId, runId, round: saved.round, level: saved.level, board: saved, createdAt, name: players.get(playerId)?.displayName || null });
    },
    async prune() {},
    async recentSnapshots(round, minLevel, maxLevel, since) {
      return snapshots.filter(row => row.round === round && row.level >= minLevel && row.level <= maxLevel && row.createdAt >= since);
    },
    async insertMatch(row) { matches.push({ ...row, verifiedWinner: null }); },
    async getMatch(id) { return matches.find(row => row.id === id) || null; },
    async latestSnapshot(playerId, runId, round) {
      const rows = snapshots.filter(row => row.playerId === playerId && row.runId === runId && row.round === round);
      return rows.length ? { board: rows.at(-1).board } : null;
    },
    async markMatch(id, winner, now) {
      const match = matches.find(row => row.id === id);
      if (match && !match.verifiedWinner) { match.verifiedWinner = winner; match.verifiedAt = now; }
    },
    async recordScore(playerId, bestRound, addWin, now) {
      const player = players.get(playerId);
      player.bestRound = Math.max(player.bestRound, bestRound);
      player.wins += addWin;
      player.updatedAt = now;
    },
    async setName(id, name, now) {
      const player = players.get(id);
      player.displayName = name;
      player.updatedAt = now;
    },
    async leaderboard() { return [...players.values()].filter(row => row.bestRound > 0); },
    async standing(id) {
      const me = players.get(id);
      if (!me) return null;
      const ahead = [...players.values()].filter(row => row.bestRound > 0 && (row.bestRound > me.bestRound || (row.bestRound === me.bestRound && (row.wins > me.wins || (row.wins === me.wins && row.updatedAt < me.updatedAt))))).length;
      return { displayName: me.displayName, bestRound: me.bestRound, wins: me.wins, position: ahead + 1 };
    },
  };
}

function request(path, body, method = 'POST') {
  return new Request('https://lab.test' + path, {
    method,
    headers: { Origin: 'https://lab.test', 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

test('board validation rejects unknown cards, illegal stars, and crowded levels', () => {
  assert.equal(validateBoard(board('not-a-card')).ok, false);
  assert.equal(validateBoard(board('llanowar-elves', 4)).ok, false);
  const crowded = { round: 1, level: 2, units: [0, 1, 2, 3].map(col => ({ instanceId: 'u' + col, cardId: 'llanowar-elves', star: 1, col, row: 0 })) };
  assert.equal(validateBoard(crowded).ok, false);
  const ok = validateBoard(board('llanowar-elves'));
  assert.equal(ok.ok, true);
  assert.equal(ok.board.units[0].cardId, 'llanowar-elves');
  assert.equal(sanitizeName('<b>Serra</b>'), 'Serra');
  assert.equal(sanitizeName('<script'), null);
  assert.equal(sanitizeName('fuck'), null);
  assert.match(anonName(A), /^Planeswalker #\d{4}$/);
});

test('opponent matching prefers another player at the same level and falls back by one', () => {
  const led = { ...board('typhoid-rats'), rulesVersion: RULES_VERSION, commander: 'rafiq' };
  const rows = [
    { playerId: A, round: 1, level: 2, createdAt: 5, board: led },
    { playerId: B, round: 1, level: 3, createdAt: 9, board: led },
    { playerId: B, round: 1, level: 2, createdAt: 4, board: led },
    { playerId: B, round: 2, level: 2, createdAt: 8, board: led },
  ];
  assert.equal(pickOpponent(rows, A, 1, 2, () => 0).createdAt, 4);
  assert.equal(pickOpponent(rows.filter(row => row.playerId === B), B, 1, 2, () => 0), null);
  assert.equal(pickOpponent([{ playerId: B, round: 1, level: 2, createdAt: 3, board: led }], A, 1, 3, () => 0).level, 2);
});

test('boards recorded without a commander are never served or applied', () => {
  // An older client could record a board with no commander. Facing it left the
  // enemy commander's dais empty, so the server skips it and the client keeps its AI.
  const rows = [
    { playerId: B, round: 1, level: 2, createdAt: 9, board: { ...board('typhoid-rats'), rulesVersion: RULES_VERSION, commander: null } },
    { playerId: B, round: 1, level: 2, createdAt: 4, board: { ...board('typhoid-rats'), rulesVersion: RULES_VERSION, commander: 'korvold' } },
  ];
  assert.equal(pickOpponent(rows, A, 1, 2, () => 0).createdAt, 4);
  assert.equal(pickOpponent(rows.slice(0, 1), A, 1, 2, () => 0), null);
  const run = freshRun(8);
  const bare = { opponent: { rulesVersion: RULES_VERSION, round: 1, level: 2, units: [{ instanceId: 'x', cardId: 'typhoid-rats', star: 1, col: 0, row: 0 }] }, matchId: 'm1', seed: 5 };
  assert.equal(applyOpponent(run, bare), run);
  const led = applyOpponent(run, { ...bare, opponent: { ...bare.opponent, commander: 'korvold' } });
  assert.equal(led.opponent.commander, 'korvold');
  assert.equal(led.match.source, 'player');
});

test('boards recorded on the older four-row field are never served or applied', () => {
  // Before the 6x6 field each side had a fourth row. Fighting such a board threw
  // in simulate(), so Fight did nothing. The server skips them, the client keeps
  // its AI, and a saved run already holding one can still fight the AI board.
  const old = { rulesVersion: RULES_VERSION, round: 1, level: 2, commander: 'korvold', units: [{ instanceId: 'x', cardId: 'mayhem-devil', star: 1, col: 3, row: 3 }] };
  const fits = { ...old, units: [{ ...old.units[0], row: 2 }] };
  assert.equal(fitsField(old), false);
  assert.equal(fitsField(fits), true);
  assert.equal(fitsField({ ...old, units: [{ ...old.units[0], cardId: 'no-such-card' }] }), false);
  assert.equal(fitsField({ ...old, units: [fits.units[0], { ...fits.units[0], instanceId: 'y' }] }), false);
  const rows = [
    { playerId: B, round: 1, level: 2, createdAt: 9, board: old },
    { playerId: B, round: 1, level: 2, createdAt: 4, board: fits },
  ];
  assert.equal(pickOpponent(rows, A, 1, 2, () => 0).createdAt, 4);
  assert.equal(pickOpponent(rows.slice(0, 1), A, 1, 2, () => 0), null);
  let run = freshRun(8);
  assert.equal(applyOpponent(run, { opponent: old, matchId: 'm1', seed: 5 }), run);
  // A save from before this fix can already hold the old board.
  run = { ...run, board: [{ instanceId: 'p1', cardId: 'typhoid-rats', star: 1, col: 0, row: 0 }], opponent: old, match: { source: 'player', id: 'm1', seed: 5 } };
  assert.throws(() => fight(run), /off the 6 by 3 board/);
  const ai = useAiOpponent(run);
  assert.equal(ai.match.source, 'ai');
  assert.ok(fight(ai).ok);
});

test('the server re-simulates the same seed the client used', async () => {
  const store = memoryStore();
  const now = 1_000_000;
  assert.equal((await postSnapshot(store, request('/api/mana-legends/snapshot', { playerId: B, runId: RUN_B, board: board('typhoid-rats') }), now)).status, 200);
  const offered = await getOpponent(store, request('/api/mana-legends/opponent?playerId=' + A + '&runId=' + RUN_A + '&round=1&level=2', undefined, 'GET'), now);
  const offer = await offered.json();
  assert.equal(offer.opponent.units[0].cardId, 'typhoid-rats');
  assert.notEqual(offer.name, '');
  // A round 1 board has 8 mana behind it, so a 3-star five-drop could never exist.
  const mine = board('baneslayer-angel');
  await postSnapshot(store, request('/api/mana-legends/snapshot', { playerId: A, runId: RUN_A, board: mine }), now + 1);
  const rejected = await postResult(store, request('/api/mana-legends/result', { playerId: A, matchId: offer.matchId, winner: 'A' }), now + 2);
  assert.equal(rejected.status, 400);
  const posted = await postResult(store, request('/api/mana-legends/result', { playerId: A, matchId: offer.matchId }), now + 3);
  const body = await posted.json();
  const local = simulate(validateBoard(mine).board, offer.opponent, offer.seed);
  assert.equal(body.verified, true);
  assert.equal(body.winner, local.winner);
  assert.deepEqual(body.healthLoss, local.healthLoss);
  assert.equal(verifyFight(validateBoard(mine).board, offer.opponent, offer.seed).winner, local.winner);
  const run = freshRun(8);
  const faced = applyOpponent(run, offer);
  faced.board = [{ instanceId: 'p', cardId: 'baneslayer-angel', star: 1, col: 0, row: 0 }];
  assert.equal(fight(faced).state.lastResult.winner, local.winner);
});

test('leaderboard ranks by best round and then wins', async () => {
  const ranked = rankLeaderboard([
    { name: 'late', bestRound: 4, wins: 1, updatedAt: 3 },
    { name: 'deep', bestRound: 8, wins: 0, updatedAt: 9 },
    { name: 'deep-wins', bestRound: 8, wins: 2, updatedAt: 4 },
  ]);
  assert.deepEqual(ranked.map(row => row.name), ['deep-wins', 'deep', 'late']);
  const older = pruneSnapshots([
    { id: 1, round: 1, level: 2, createdAt: 10 },
    { id: 2, round: 1, level: 2, createdAt: 20 },
    { id: 3, round: 1, level: 2, createdAt: 30 },
    { id: 4, round: 2, level: 2, createdAt: 5 },
  ], { now: 100, round: 1, level: 2, keep: 2, maxAgeMs: 1000 });
  assert.deepEqual(older.map(row => row.id), [2, 3, 4]);
  const store = memoryStore();
  await postName(store, request('/api/mana-legends/name', { playerId: A, name: 'Serra' }), 5);
  await postSnapshot(store, request('/api/mana-legends/snapshot', { playerId: A, runId: RUN_A, board: board('llanowar-elves') }), 6);
  await getOpponent(store, request('/api/mana-legends/opponent?playerId=' + B + '&runId=' + RUN_B + '&round=1&level=2', undefined, 'GET'), 7);
  const listed = await (await getLeaderboard(store)).json();
  assert.deepEqual(listed.rows, []);
  const sql = readFileSync(new URL('../../db/mana-legends.sql', import.meta.url), 'utf8');
  for (const statement of SCHEMA) assert.ok(sql.includes(statement), statement.slice(0, 48));
});

test('a 1.0 autobattler save upgrades without discarding the run', () => {
  const old = freshRun(3);
  const seed = old.seed;
  old.version = 'mana-legends-1.0.0-autobattler';
  delete old.runId;
  delete old.match;
  delete old.opponentLabel;
  const storage = { map: new Map([[SAVE_KEY, JSON.stringify(old)]]), getItem(key) { return this.map.get(key) ?? null; }, setItem(key, value) { this.map.set(key, String(value)); } };
  const loaded = openSave(storage, () => 99);
  assert.equal(loaded.version, RULES_VERSION);
  assert.equal(loaded.seed, seed);
  assert.equal(loaded.match.source, 'ai');
  assert.match(loaded.runId, /^[0-9a-f-]{36}$/i);
});

test('a board color rides along with a posted board and reaches whoever meets the recording', async () => {
  const kept = validateBoard({ ...board('typhoid-rats'), skin: 'board-ember' });
  assert.equal(kept.ok, true);
  assert.equal(kept.board.skin, 'board-ember');
  // Unknown or malformed colors are dropped, never refused: the board still posts.
  for (const skin of ['board-nope', 42, { id: 'board-ember' }, '<b>']) {
    const dropped = validateBoard({ ...board('typhoid-rats'), skin });
    assert.equal(dropped.ok, true);
    assert.equal('skin' in dropped.board, false);
  }
  const store = memoryStore();
  const now = 2_000_000;
  await postSnapshot(store, request('/api/mana-legends/snapshot', { playerId: B, runId: RUN_B, board: { ...board('typhoid-rats'), skin: 'board-starfield' } }), now);
  const offer = await (await getOpponent(store, request('/api/mana-legends/opponent?playerId=' + A + '&runId=' + RUN_A + '&round=1&level=2', undefined, 'GET'), now)).json();
  assert.equal(offer.opponent.skin, 'board-starfield');
  const faced = applyOpponent(freshRun(8), offer);
  assert.equal(faced.opponent.skin, 'board-starfield');
  // The color changes nothing in the fight.
  const plain = { ...offer.opponent };
  delete plain.skin;
  const mine = validateBoard(board('llanowar-elves')).board;
  assert.deepEqual(simulate(mine, offer.opponent, 9).events, simulate(mine, plain, 9).events);
});

test('the leaderboard marks your row and tells you where you stand, without exposing ids', async () => {
  const store = memoryStore();
  const C = '66666666-6666-4666-8666-666666666666';
  for (const [id, round, wins, at] of [[A, 5, 9, 1], [B, 7, 3, 2], [C, 5, 12, 3]]) {
    await store.upsertPlayer(id, at);
    await store.recordScore(id, round, wins, at);
  }
  const body = await (await getLeaderboard(store, request('/api/mana-legends/leaderboard?playerId=' + A, undefined, 'GET'))).json();
  assert.deepEqual(body.rows.map(row => row.bestRound + ':' + row.wins), ['7:3', '5:12', '5:9']);
  assert.equal(body.rows[2].you, true);
  assert.equal(body.rows.filter(row => row.you).length, 1);
  assert.equal(body.me.position, 3);
  assert.equal(JSON.stringify(body).includes(A), false, 'no player id in the response');
  const anon = await (await getLeaderboard(store, request('/api/mana-legends/leaderboard?playerId=nope', undefined, 'GET'))).json();
  assert.equal(anon.me, null);
  assert.equal(anon.rows.some(row => row.you), false);
  const fresh = await (await getLeaderboard(store, request('/api/mana-legends/leaderboard?playerId=77777777-7777-4777-8777-777777777777', undefined, 'GET'))).json();
  assert.equal(fresh.me, null, 'a player the server has never seen');
});

test('snapshot selection rejects stale and mismatched boards and gives each eligible player one seat', () => {
  const led = { ...board('typhoid-rats'), rulesVersion: RULES_VERSION };
  const row = { playerId: B, round: 1, level: 2, createdAt: 4, board: led };
  const third = { ...row, playerId: '33333333-3333-4333-8333-333333333333', createdAt: 1 };
  const rows = [row, { ...row, createdAt: 5 }, { ...row, createdAt: 6 }, third];
  assert.equal(pickOpponent(rows, A, 1, 2, () => .51), third);
  assert.equal(pickOpponent(rows, A, 1, 2, () => .01).createdAt, 6);
  const run = freshRun(8);
  for (const bad of [{ rulesVersion: undefined }, { rulesVersion: 'obsolete' }, { round: 2 }, { level: 5 }]) {
    const opponent = { ...led, ...bad };
    assert.equal(pickOpponent([{ ...row, board: opponent }], A, 1, 2), null);
    assert.equal(applyOpponent(run, { opponent, matchId: 'm1', seed: 5 }), run);
  }
});
