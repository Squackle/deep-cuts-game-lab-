import assert from 'node:assert/strict';
import test from 'node:test';
import { createD1Store, postName, postResult, postSnapshot } from '../../functions/api/mana-legends/service.mjs';
import { payloadFromRun, validateBalance } from '../autobattler/balance.mjs';
import { equip, buy, buyXp, chooseCommander, fight, fillBoard, freshRun, looseGear, nextRound, pickArtifact, place, reroll, runBoard, sell } from '../autobattler/economy.mjs';
import { isId, sanitizeName, validateBoard } from '../autobattler/online.mjs';
import { manaBudgetFor, maxLevelFor, maxRound } from '../autobattler/plausible.mjs';
import { ARTIFACTS, artifactAllowance, isEquipment } from '../autobattler/artifacts.mjs';
import { mulberry32 } from '../autobattler/rng.mjs';
import { ECONOMY, UNITS, capFor, copiesForStar, poolMax, sellValue } from '../autobattler/roster.mjs';

const A = '11111111-1111-4111-8111-111111111111';
const RUN = '33333333-3333-4333-8333-333333333333';
const unit = (i, cardId = 'runeclaw-bear', star = 1, extra = {}) => ({ instanceId: 'u' + i, cardId, star, col: i % 4, row: Math.floor(i / 4), ...extra });
const board = (round, level, units, extra = {}) => ({ round, level, units, ...extra });
const EQUIPMENT = ARTIFACTS.filter(artifact => artifact.type === 'equipment').map(artifact => artifact.id);
const RELICS = ARTIFACTS.filter(artifact => artifact.type === 'relic').map(artifact => artifact.id);

// Plays a run with a spend-everything strategy (buys, rerolls, buys XP, sells, takes every Cache and
// wears every piece of equipment) so the boards are the richest a real client can hold.
function botRun(seed) {
  const rng = mulberry32(seed);
  let state = chooseCommander(freshRun(seed), ['edgar-markov', 'atraxa', 'niv-mizzet', 'rafiq', 'korvold', 'the-ur-dragon'][seed % 6]).state;
  const boards = [];
  for (let guard = 0; guard < 40 && state.phase === 'shop'; guard += 1) {
    if (state.cache) state = pickArtifact(state, state.cache.offer[Math.floor(rng() * state.cache.offer.length)]).state;
    for (let step = 0; step < 60; step += 1) {
      const roll = rng();
      let result;
      if (roll < 0.5) {
        const slots = state.shop.map((offer, index) => ({ offer, index })).filter(row => row.offer && !row.offer.sold && row.offer.cardId);
        result = slots.length ? buy(state, slots[Math.floor(rng() * slots.length)].index) : reroll(state);
      } else if (roll < 0.62) result = reroll(state);
      else if (roll < 0.7) result = buyXp(state);
      else if (roll < 0.78 && state.bench.length + state.board.length > 3) {
        const all = [...state.bench, ...state.board];
        result = sell(state, all[Math.floor(rng() * all.length)].instanceId);
      } else {
        const benched = state.bench[0];
        if (!benched) continue;
        const cell = Math.floor(rng() * 16);
        result = place(state, benched.instanceId, cell % 4, Math.floor(cell / 4));
      }
      if (result.ok) state = result.state;
    }
    state = fillBoard(state).ok ? fillBoard(state).state : state;
    for (const id of looseGear(state)) {
      const wearer = state.board.find(entry => !entry.gear);
      if (wearer) state = equip(state, id, wearer.instanceId).state;
    }
    if (!state.board.length) break;
    boards.push({ round: state.round, level: state.level, board: JSON.parse(JSON.stringify(runBoard(state))), state });
    const fought = fight(state);
    state = fought.state;
    if (state.phase !== 'resolve') { boards.final = state; break; }
    state = nextRound(state).state;
  }
  return { boards, final: boards.final || state };
}

test('real boards from simulated runs always pass the plausibility checks', () => {
  let checked = 0;
  let geared = 0;
  for (let seed = 1; seed <= 150; seed += 1) {
    const run = botRun(seed);
    for (const entry of run.boards) {
      const verdict = validateBoard(entry.board);
      assert.equal(verdict.ok, true, 'seed ' + seed + ' round ' + entry.round + ': ' + verdict.error);
      if (entry.board.units.some(row => row.gear) || entry.board.relics) geared += 1;
      checked += 1;
    }
    const payload = payloadFromRun(run.final);
    const balance = validateBalance(payload);
    assert.equal(balance.ok, true, 'seed ' + seed + ' balance: ' + balance.error);
  }
  assert.ok(checked > 300);
  assert.ok(geared > 50, 'the runs include artifacts');
});

test('boards a run could never hold are rejected', () => {
  const fiveDrops = UNITS.filter(card => card.cost === 5);
  assert.equal(validateBoard(board(1, 2, fiveDrops.slice(0, 3).map((card, i) => unit(i, card.id, 3)))).ok, false, 'too much mana');
  assert.equal(validateBoard(board(1, 7, [unit(0)])).ok, false, 'level 7 on round 1');
  assert.equal(validateBoard(board(maxRound() + 1, 5, [unit(0)])).ok, false, 'past the round ceiling');
  assert.equal(validateBoard(board(8, 5, [unit(0, 'serra-angel', 3), unit(1, 'serra-angel', 1)])).ok, false, 'ten copies and the pool has 9');
  const pool10 = UNITS.find(card => poolMax(card) === 10);
  assert.equal(validateBoard(board(8, 5, [unit(0, pool10.id, 3), unit(1, pool10.id, 2)])).ok, false, 'more copies than the pool');
  assert.equal(validateBoard(board(8, 5, [unit(0, 'runeclaw-bear', 3)])).ok, true);
  assert.ok(maxLevelFor(1) >= ECONOMY.startLevel);
  assert.ok(manaBudgetFor(8) > manaBudgetFor(1));
  assert.ok(capFor(maxLevelFor(maxRound())) <= ECONOMY.cols * ECONOMY.rows);
});

test('the budget counts every source of mana and XP the economy has', () => {
  // A run that wins every fight, keeps the interest, takes Sol Ring and Mind Stone and buys XP with the rest
  // must still be able to stand at the level its mana pays for, and one level more is refused.
  for (let round = 2; round <= 8; round += 1) {
    const top = maxLevelFor(round);
    assert.ok(top >= Math.min(7, 2 + (round > 3 ? 1 : 0)), 'round ' + round);
  }
  const free = board(8, 7, [unit(0)]);
  assert.equal(validateBoard(free).ok, maxLevelFor(8) >= 7);
  assert.equal(validateBoard(board(1, 3, [unit(0)])).ok, true, 'one XP purchase on round 1');
  // On Kamigawa a Level up costs 3, so two purchases fit in round 1's 8 mana; three never do.
  assert.equal(validateBoard(board(1, 4, [unit(0)])).ok, true, 'two Kamigawa purchases on round 1');
  assert.equal(validateBoard(board(1, 5, [unit(0)])).ok, false, 'three purchases cost more than round 1 pays');
});

test('every legal pool of copies stays inside the shop pool', () => {
  for (const card of UNITS) {
    assert.equal(sellValue(card, 1), card.cost);
    assert.ok(copiesForStar(1) <= poolMax(card), card.id);
  }
});

test('boards with impossible artifact states are rejected', () => {
  const geared = (round, gears, relics) => board(round, 5, gears.map((id, i) => unit(i, 'runeclaw-bear', 1, { gear: id })), relics ? { relics } : {});
  assert.equal(validateBoard(geared(7, ['bonesplitter'])).ok, true);
  assert.equal(validateBoard(geared(7, ['nope'])).ok, false, 'unknown artifact');
  assert.equal(validateBoard(geared(7, ['sol-ring'])).ok, false, 'a relic cannot be worn');
  assert.equal(validateBoard(geared(7, [], ['bonesplitter'])).ok, false, 'equipment is not a relic');
  assert.equal(validateBoard(geared(7, ['bonesplitter', 'bonesplitter'])).ok, false, 'one piece fights on one creature');
  assert.equal(validateBoard(geared(7, EQUIPMENT.slice(0, 4))).ok, false, 'four pieces, three Caches');
  assert.equal(validateBoard(geared(7, EQUIPMENT.slice(0, 3))).ok, true);
  assert.equal(validateBoard(geared(7, EQUIPMENT.slice(0, 2), [RELICS[0], RELICS[1]])).ok, false, 'equipment and relics share the allowance');
  assert.equal(validateBoard(geared(7, ['bonesplitter'], ['sol-ring', 'sol-ring'])).ok, false, 'a relic once');
  assert.equal(validateBoard(geared(2, ['bonesplitter'])).ok, false, 'no Cache has opened by round 2');
  assert.equal(validateBoard(geared(4, EQUIPMENT.slice(0, 2))).ok, false, 'one Cache by round 4');
  for (const odd of [null, ['bonesplitter'], { id: 'bonesplitter' }, '__proto__', 'constructor']) assert.equal(validateBoard(geared(7, [])  && board(7, 5, [unit(0, 'runeclaw-bear', 1, { gear: odd })])).ok, false, JSON.stringify(odd));
  assert.equal(validateBoard(board(7, 5, [unit(0)], { relics: { length: 1 } })).ok, false);
  for (let round = 1; round <= maxRound(); round += 1) assert.ok(artifactAllowance(round) <= 3);
});

test('balance summaries hold only artifacts a run could carry', () => {
  const run = (over = {}) => ({
    runId: '55555555-5555-4555-8555-555555555555', phase: 'defeat', round: 7,
    board: { units: [{ cardId: 'runeclaw-bear', star: 1, items: [] }], items: [] },
    traits: [], shop: [{ cardId: 'runeclaw-bear', buys: 1, sells: 0, onBoard: 1, star2: 0, star3: 0 }], ...over,
  });
  const units = gear => gear.map(id => ({ cardId: 'runeclaw-bear', star: 1, items: [id] }));
  assert.equal(validateBalance(run({ board: { units: units(['bonesplitter']), items: ['sol-ring'] } })).ok, true);
  assert.equal(validateBalance(run({ board: { units: units(EQUIPMENT.slice(0, 5)), items: [] } })).ok, false, 'five pieces by round 7');
  assert.equal(validateBalance(run({ board: { units: units(['bonesplitter', 'bonesplitter']), items: [] } })).ok, false, 'one piece on one creature');
  assert.equal(validateBalance(run({ round: 1, board: { units: units(['bonesplitter']), items: [] } })).ok, false, 'no Cache before round 3');
  assert.equal(validateBalance(run({ round: 1, board: { units: [{ cardId: 'runeclaw-bear', star: 1, items: [] }], items: ['sol-ring', 'mind-stone', 'arcane-signet'] } })).ok, false);
  assert.equal(validateBalance(run({ board: { units: [{ cardId: 'runeclaw-bear', star: 1, items: ['sol-ring'] }], items: [] } })).ok, false, 'a relic is not worn');
});

test('ids must be real strings, not arrays that print like ids', async () => {
  assert.equal(isId(A), true);
  assert.equal(isId([A]), false);
  assert.equal(isId({ toString: () => A }), false);
  assert.equal(isId(null), false);
  const store = { allow: async () => { throw new Error('should not reach storage'); } };
  for (const body of [{ playerId: [A], runId: RUN }, { playerId: A, runId: [RUN] }]) {
    const response = await postSnapshot(store, new Request('https://lab.test/x', { method: 'POST', headers: { Origin: 'https://lab.test' }, body: JSON.stringify({ ...body, board: board(1, 2, [unit(0)]) }) }), 1);
    assert.equal(response.status, 400);
  }
  const named = await postName(store, new Request('https://lab.test/x', { method: 'POST', headers: { Origin: 'https://lab.test' }, body: JSON.stringify({ playerId: [A], name: 'Okay' }) }), 1);
  assert.equal(named.status, 400);
});

test('display names fold look-alike letters, keep whole characters and refuse the word list', () => {
  assert.equal(sanitizeName('ｆｕｃｋ'), null, 'full-width letters');
  assert.equal(sanitizeName('You Fucker'), null);
  assert.equal(sanitizeName('shitty'), null);
  assert.equal(sanitizeName('sh1t'), null);
  assert.equal(sanitizeName('Scunthorpe'), 'Scunthorpe');
  assert.equal(sanitizeName('Assassin Bitchin'), 'Assassin Bitchin');
  assert.equal(sanitizeName('Class Act'), 'Class Act');
  const long = sanitizeName('x'.repeat(23) + '\u{1D400}\u{1D401}');
  assert.equal(long, 'x'.repeat(23) + 'A');
  assert.ok(!/\p{Cs}/u.test(sanitizeName('x'.repeat(22) + '日本語')), 'no lone surrogates');
  assert.ok(!/\p{Cs}/u.test(sanitizeName('x'.repeat(23) + '\u{20000}\u{20000}')), 'no lone surrogate from a character that is not folded');
  assert.equal(sanitizeName('a'.repeat(30)).length, 24);
  assert.equal(sanitizeName('ab' + ' '.repeat(30) + 'cd'), 'ab', 'no trailing space after the cut');
});

test('balance summaries that real play cannot produce are rejected', () => {
  const run = (over = {}) => ({
    runId: '55555555-5555-4555-8555-555555555555', phase: 'defeat', round: 3,
    board: { units: [{ cardId: 'runeclaw-bear', star: 1, items: [] }], items: [] },
    traits: [], shop: [{ cardId: 'runeclaw-bear', buys: 1, sells: 0, onBoard: 1, star2: 0, star3: 0 }], ...over,
  });
  assert.equal(validateBalance(run()).ok, true);
  assert.equal(validateBalance(run({ phase: 'victory', round: 3 })).ok, false, 'victory only at the last round');
  assert.equal(validateBalance(run({ phase: 'victory', round: ECONOMY.roundsToWin })).ok, true);
  assert.equal(validateBalance(run({ round: 17 })).ok, false);
  assert.equal(validateBalance(run({ shop: [{ cardId: 'runeclaw-bear', buys: 0, sells: 5, onBoard: 0, star2: 0, star3: 0 }] })).ok, false, 'sold more than bought');
  assert.equal(validateBalance(run({ round: 1, shop: [{ cardId: 'runeclaw-bear', buys: 400, sells: 0, onBoard: 0, star2: 0, star3: 0 }] })).ok, false, 'more buys than shop slots');
  assert.equal(validateBalance(run({ round: 1, shop: UNITS.map(card => ({ cardId: card.id, buys: 400, sells: 0, onBoard: 0, star2: 0, star3: 0 })) })).ok, false, 'all 51 creatures bought 400 times');
  assert.equal(validateBalance(run({ round: 1, board: { units: Array.from({ length: 8 }, () => ({ cardId: 'serra-angel', star: 3, items: [] })), items: [] } })).ok, false);
  assert.equal(validateBalance(run({ traits: [{ color: 'G', count: 25 }] })).ok, false, 'a trait the board cannot make');
});

test('a result burst scores a win once even when every request passes the first check', async () => {
  const players = new Map([[A, { wins: 0, bestRound: 0 }]]);
  let marked = false;
  const opponentBoard = { round: 1, level: 2, units: [unit(0, 'typhoid-rats')] };
  const store = {
    allow: async () => true,
    // Every caller reads the match as unverified, which is the window a parallel burst has.
    getMatch: async () => ({ id: A, playerId: A, runId: RUN, seed: 7, round: 1, level: 2, opponentBoard, verifiedWinner: marked ? 'A' : null }),
    latestSnapshot: async () => ({ board: board(1, 2, [unit(0, 'baneslayer-angel')]) }),
    markMatch: async () => { if (marked) return false; marked = true; return true; },
    recordScore: async (id, round, addWin) => { players.get(id).wins += addWin; players.get(id).bestRound = Math.max(players.get(id).bestRound, round); },
  };
  const make = () => postResult(store, new Request('https://lab.test/r', { method: 'POST', headers: { Origin: 'https://lab.test' }, body: JSON.stringify({ playerId: A, matchId: A }) }), 1);
  const responses = await Promise.all(Array.from({ length: 6 }, make));
  assert.ok(responses.every(response => response.status === 200));
  assert.equal(players.get(A).wins, 1);
});

test('the rate limiter counts in one atomic statement', async () => {
  const statements = [];
  const db = {
    prepare(sql) {
      statements.push(sql);
      return { bind: () => ({ first: async () => ({ hits: statements.length > 50 ? 99 : 3 }), run: async () => ({ meta: { changes: 1 } }), all: async () => ({ results: [] }) }), run: async () => ({}) };
    },
  };
  const store = createD1Store(db);
  assert.equal(await store.allow('k', 3, 60000), true);
  assert.equal(await store.allow('k', 2, 60000), false);
  const limiter = statements.filter(sql => sql.includes('mana_rate') && sql.includes('RETURNING hits'));
  assert.equal(limiter.length, 2);
  assert.ok(!statements.some(sql => /SELECT hits/.test(sql)));
});

test('markMatch says whether this request settled the match', async () => {
  const result = changes => ({ prepare: () => ({ bind: () => ({ run: async () => ({ meta: { changes } }), first: async () => null, all: async () => ({ results: [] }) }), run: async () => ({}) }) });
  assert.equal(await createD1Store(result(1)).markMatch('m', 'A', 1), true);
  assert.equal(await createD1Store(result(0)).markMatch('m', 'A', 1), false);
});
