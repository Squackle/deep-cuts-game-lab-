import assert from 'node:assert/strict';
import test from 'node:test';
import { getOpponent, postResult, postSnapshot } from '../../functions/api/mana-legends/service.mjs';
import { ARTIFACTS, MAX_ARTIFACTS, isEquipment } from '../autobattler/artifacts.mjs';
import { COMMANDERS } from '../autobattler/commanders.mjs';
import { applyOpponent, buy, chooseCommander, equip, fight, fillBoard, freshRun, looseGear, mergeAll, nextRound, pickArtifact, pickEvolution, runBoard, sell, toBoard, unequip } from '../autobattler/economy.mjs';
import { validateBoard, verifyFight } from '../autobattler/online.mjs';
import { UNITS, capFor } from '../autobattler/roster.mjs';
import { mulberry32 } from '../autobattler/rng.mjs';
import { validSave } from '../autobattler/save.mjs';
import { simulate } from '../autobattler/simulate.mjs';

const EQUIPMENT = ARTIFACTS.filter(artifact => artifact.type === 'equipment').map(artifact => artifact.id);
const RELICS = ARTIFACTS.filter(artifact => artifact.type === 'relic').map(artifact => artifact.id);

// A random board that may wear equipment (once each), carry relics and name a commander.
function randomBoard(rng, prefix, round, level, { maxStar = 3, artifacts = true } = {}) {
  const pick = n => Math.floor(rng() * n);
  const cells = [...Array(18).keys()];
  for (let i = cells.length - 1; i > 0; i -= 1) { const j = pick(i + 1); [cells[i], cells[j]] = [cells[j], cells[i]]; }
  const count = 1 + pick(capFor(level));
  const gear = [...EQUIPMENT].sort(() => rng() - 0.5);
  const units = Array.from({ length: count }, (_, i) => {
    const entry = { instanceId: prefix + i, cardId: UNITS[pick(UNITS.length)].id, star: 1 + pick(maxStar), col: cells[i] % 6, row: Math.floor(cells[i] / 6) };
    if (artifacts && rng() < 0.5 && gear.length) entry.gear = gear.pop();
    return entry;
  });
  const board = { round, level, units, commander: COMMANDERS[pick(COMMANDERS.length)].id };
  const relics = artifacts ? RELICS.filter(() => rng() < 0.4) : [];
  if (relics.length) board.relics = relics;
  return board;
}
const reverseKeys = value => {
  if (Array.isArray(value)) return value.map(reverseKeys);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).reverse().map(key => [key, reverseKeys(value[key])]));
  return value;
};
const verdict = result => JSON.stringify([result.winner, result.ticks, result.survivors, result.healthLoss]);

test('simulate is deterministic with artifacts and 51 creatures, whatever the key order, JSON round trip, clock or Math.random', () => {
  const rng = mulberry32(2024);
  const random = Math.random;
  const now = Date.now;
  try {
    for (let i = 0; i < 300; i += 1) {
      const round = 1 + Math.floor(rng() * 8);
      const level = 2 + Math.floor(rng() * 6);
      const a = randomBoard(rng, 'a', round, level);
      const b = randomBoard(rng, 'b', round, level);
      const seed = Math.floor(rng() * 2 ** 32);
      Math.random = () => { throw new Error('simulate used Math.random'); };
      Date.now = () => { throw new Error('simulate used Date'); };
      const first = JSON.stringify(simulate(a, b, seed));
      assert.equal(JSON.stringify(simulate(a, b, seed)), first, 'same inputs');
      assert.equal(JSON.stringify(simulate(reverseKeys(a), reverseKeys(b), seed)), first, 'key order');
      assert.equal(JSON.stringify(simulate(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), seed)), first, 'json round trip');
      const flipped = simulate({ ...a, units: [...a.units].reverse() }, { ...b, units: [...b.units].reverse() }, seed);
      assert.equal(verdict(flipped), verdict(JSON.parse(first)), 'unit array order must not change the verdict');
    }
  } finally {
    Math.random = random;
    Date.now = now;
  }
});

test('seeds are read as unsigned 32-bit integers on both sides', () => {
  const rng = mulberry32(5);
  const a = randomBoard(rng, 'a', 3, 4);
  const b = randomBoard(rng, 'b', 3, 4);
  const base = simulate(a, b, 4294967295);
  for (const seed of [-1, 4294967295.9, 2 ** 32 * 5 - 1]) assert.equal(verdict(simulate(a, b, seed)), verdict(base));
  for (const seed of [NaN, undefined, null, Infinity, '0', 2 ** 32]) assert.equal(verdict(simulate(a, b, seed)), verdict(simulate(a, b, 0)));
});

test('ids shared by both boards do not change the fight', () => {
  // The player board and a saved opponent board are both numbered u0, u1, ... by the client.
  const rng = mulberry32(31);
  let different = 0;
  for (let i = 0; i < 200; i += 1) {
    const round = 1 + Math.floor(rng() * 8);
    const a = randomBoard(rng, 'u', round, 5);
    const b = randomBoard(rng, 'u', round, 5);
    const renamed = { ...b, units: b.units.map(unit => ({ ...unit, instanceId: 'z' + unit.instanceId })) };
    const seed = Math.floor(rng() * 2 ** 32);
    if (verdict(simulate(a, b, seed)) !== verdict(simulate(a, renamed, seed))) different += 1;
  }
  assert.equal(different, 0);
});

test('empty and one-sided boards resolve without errors', () => {
  const unit = { instanceId: 'u1', cardId: 'runeclaw-bear', star: 1, col: 0, row: 0 };
  assert.equal(simulate({ round: 2, units: [] }, { round: 2, units: [] }, 1).winner, 'draw');
  assert.equal(simulate({ round: 2, units: [unit] }, { round: 2, units: [] }, 1).winner, 'A');
  assert.equal(simulate({ round: 2, units: [] }, { round: 2, units: [unit] }, 1).winner, 'B');
  assert.throws(() => simulate(null, { units: [] }, 1), /units array/);
  assert.throws(() => simulate({ units: [{ ...unit, cardId: 'nope' }] }, { units: [] }, 1), /Unknown creature/);
  assert.throws(() => simulate({ units: [{ ...unit, col: 6 }] }, { units: [] }, 1), /off the 6 by 3 board/);
  assert.throws(() => simulate({ units: [{ ...unit, star: 4 }] }, { units: [] }, 1), /star level/);
});

// A real player's board at round 7 with equipment and relics, played through the real economy.
function gearedRun(seed) {
  let state = chooseCommander(freshRun(seed), 'edgar-markov').state;
  while (state.round < 7 || state.phase !== 'shop' || state.cache || state.evolution) {
    if (state.phase === 'resolve') { state = nextRound(state).state; continue; }
    if (state.evolution) { state = pickEvolution(state, state.evolution.offer[seed % 2]).state; continue; }
    if (state.cache) { state = pickArtifact(state, state.cache.offer.find(id => isEquipment(id)) || state.cache.offer[0]).state; continue; }
    for (let index = 0; index < 5; index += 1) { const bought = buy(state, index); if (bought.ok) state = bought.state; }
    state = fillBoard(state).state;
    for (const id of looseGear(state)) { const wearer = state.board.find(unit => !unit.gear); if (wearer) state = equip(state, id, wearer.instanceId).state; }
    state = fight(state).state;
    if (state.phase !== 'resolve' && state.phase !== 'shop') break;
  }
  return state;
}

test('a saved snapshot with artifacts replays as an opponent with the same fight on both sides', async () => {
  const A = '11111111-1111-4111-8111-111111111111';
  const B = '22222222-2222-4222-8222-222222222222';
  const RUN_A = '33333333-3333-4333-8333-333333333333';
  const RUN_B = '44444444-4444-4444-8444-444444444444';
  const snapshots = [];
  const matches = [];
  const store = {
    allow: async () => true,
    upsertPlayer: async () => {},
    insertSnapshot: async row => { snapshots.push({ ...row, round: row.board.round, level: row.board.level }); },
    prune: async () => {},
    recentSnapshots: async (round, lo, hi) => snapshots.filter(row => row.round === round && row.level >= lo && row.level <= hi).map(row => ({ ...row, name: 'x' })),
    insertMatch: async row => { matches.push({ ...row, verifiedWinner: null }); },
    getMatch: async id => matches.find(row => row.id === id) || null,
    latestSnapshot: async (playerId, runId, round) => { const rows = snapshots.filter(row => row.playerId === playerId && row.runId === runId && row.round === round); return rows.length ? { board: rows.at(-1).board } : null; },
    markMatch: async (id, winner) => { const match = matches.find(row => row.id === id); if (match.verifiedWinner) return false; match.verifiedWinner = winner; return true; },
    recordScore: async () => {},
  };
  const call = (path, body, method = 'POST') => new Request('https://lab.test' + path, { method, headers: { Origin: 'https://lab.test' }, body: body && JSON.stringify(body) });
  let compared = 0;
  let withArtifacts = 0;
  let evolved = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    snapshots.length = 0; matches.length = 0;
    const theirsState = gearedRun(seed);
    const mineState = gearedRun(seed + 100);
    // Both clients number their creatures u1, u2, ... and the two runs may be at different rounds.
    const round = Math.min(theirsState.round, mineState.round);
    const theirs = toBoard(theirsState.board, round, theirsState.level, theirsState.commander, theirsState.artifacts.filter(id => !isEquipment(id)), null, theirsState.evolutions);
    const mine = runBoard({ ...mineState, round });
    const checkedTheirs = validateBoard(JSON.parse(JSON.stringify(theirs)));
    const checkedMine = validateBoard(JSON.parse(JSON.stringify(mine)));
    if (!checkedTheirs.ok || !checkedMine.ok) continue;
    if (theirs.units.some(unit => unit.gear) || theirs.relics) withArtifacts += 1;
    await postSnapshot(store, call('/s', { playerId: B, runId: RUN_B, board: theirs }), 10);
    const offer = await (await getOpponent(store, call('/o?playerId=' + A + '&runId=' + RUN_A + '&round=' + round + '&level=' + mine.level, undefined, 'GET'), 11)).json();
    if (!offer.opponent) continue;
    assert.deepEqual(offer.opponent.units, checkedTheirs.board.units, 'the opponent is the stored snapshot, equipment included');
    assert.deepEqual(offer.opponent.relics, checkedTheirs.board.relics);
    assert.deepEqual(offer.opponent.evolutions, checkedTheirs.board.evolutions, 'commander evolutions ride with the snapshot');
    if (theirs.evolutions?.length) evolved += 1;
    await postSnapshot(store, call('/s', { playerId: A, runId: RUN_A, board: mine }), 12);
    const server = await (await postResult(store, call('/r', { playerId: A, matchId: offer.matchId }), 13)).json();
    const client = simulate(mine, { ...offer.opponent, round }, offer.seed);
    assert.equal(server.winner, client.winner);
    assert.deepEqual(server.healthLoss, client.healthLoss);
    assert.equal(verifyFight(checkedMine.board, checkedTheirs.board, offer.seed).ticks, client.ticks);
    // The app carries the offer into a fight through applyOpponent and fight(): the same result again.
    const state = applyOpponent({ ...mineState, round, phase: 'shop', cache: null }, offer);
    assert.deepEqual(state.opponent.units.map(unit => unit.gear), checkedTheirs.board.units.map(unit => unit.gear), 'equipment survives applyOpponent');
    assert.equal(fight(state).state.lastResult.winner, server.winner);
    compared += 1;
  }
  assert.ok(compared >= 6, 'compared ' + compared);
  assert.ok(withArtifacts >= 4, 'with artifacts ' + withArtifacts);
  assert.ok(evolved >= 4, 'with evolutions ' + evolved);
});

test('equipment follows merges, comes back to the rack when its creature is sold, and is never worn twice', () => {
  const state = chooseCommander(freshRun(5), 'edgar-markov').state;
  state.artifacts = ['bonesplitter', 'skullclamp', 'sol-ring'];
  state.mana = 30;
  state.nextId = 10;
  state.shop[0] = { cardId: 'llanowar-elves', sold: false };
  state.bench = [
    { instanceId: 'u1', cardId: 'llanowar-elves', star: 1, gear: 'bonesplitter' },
    { instanceId: 'u2', cardId: 'llanowar-elves', star: 1, gear: 'skullclamp' },
  ];
  state.round = 7;
  state.level = 5;
  assert.equal(validSave(JSON.parse(JSON.stringify(state))), true);
  const merged = buy(state, 0).state;
  const elves = [...merged.bench, ...merged.board].filter(unit => unit.cardId === 'llanowar-elves');
  assert.equal(elves.length, 1);
  assert.equal(elves[0].star, 2);
  assert.ok(['bonesplitter', 'skullclamp'].includes(elves[0].gear), 'one piece goes with the merged creature');
  assert.deepEqual(merged.artifacts, state.artifacts, 'the run still holds all three');
  assert.equal(looseGear(merged).length, 1, 'the other piece waits in the rack');
  // Equipping the loose piece onto the same creature swaps; it never ends up on two creatures.
  const [loose] = looseGear(merged);
  const swapped = equip(merged, loose, elves[0].instanceId).state;
  const worn = [...swapped.bench, ...swapped.board].map(unit => unit.gear).filter(Boolean);
  assert.deepEqual(worn, [loose]);
  assert.equal(looseGear(swapped).length, 1);
  // Selling the wearer returns its piece; unequip does too.
  const sold = sell(swapped, elves[0].instanceId).state;
  assert.equal(looseGear(sold).length, 2);
  assert.equal(sold.artifacts.length, 3);
  const bare = unequip(swapped, elves[0].instanceId).state;
  assert.equal([...bare.board, ...bare.bench].some(unit => unit.gear), false);
  assert.equal(looseGear(bare).length, 2);
  assert.equal(equip(swapped, 'sol-ring', elves[0].instanceId).ok, false, 'a relic cannot be equipped');
  assert.equal(equip(swapped, 'lightning-greaves', elves[0].instanceId).ok, false, 'equipment the run does not hold cannot be equipped');
});

test('triple merges of units that all wear equipment keep exactly one piece on the merged unit', () => {
  const rng = mulberry32(77);
  for (let run = 0; run < 40; run += 1) {
    const state = chooseCommander(freshRun(run + 1), 'rafiq').state;
    state.round = 7;
    state.level = 5;
    state.artifacts = ['bonesplitter', 'loxodon-warhammer', 'sword-of-fire-and-ice'];
    state.bench = ['u1', 'u2', 'u3'].map((id, i) => ({ instanceId: id, cardId: 'runeclaw-bear', star: 1, gear: state.artifacts[i] }));
    // Some copies on the board, the rest on the bench.
    const onBoard = Math.floor(rng() * 4);
    state.board = state.bench.splice(0, onBoard).map((unit, i) => ({ ...unit, col: i, row: 0 }));
    state.nextId = 10;
    const notices = mergeAll(state);
    assert.equal(notices.length, 1);
    const all = [...state.bench, ...state.board];
    assert.equal(all.length, 1);
    assert.equal(all[0].star, 2);
    assert.equal(all.filter(unit => unit.gear).length, 1);
    assert.equal(looseGear(state).length, 2);
    assert.ok(state.artifacts.length <= MAX_ARTIFACTS);
    assert.equal(validSave(JSON.parse(JSON.stringify(state))), true);
  }
});
