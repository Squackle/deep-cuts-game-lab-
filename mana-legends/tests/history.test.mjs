import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOpponent, chooseCommander, fight, freshRun, runBoard } from '../autobattler/economy.mjs';
import { RULES_VERSION } from '../autobattler/roster.mjs';
import { challenge, decodeFormation, encodeFormation, historyRows, rememberFight, replay, replayAt } from '../autobattler/history.mjs';

function memory() {
  let saved;
  return { getItem: () => saved, setItem: (_, json) => { saved = json; } };
}
function round(seed, n = 1, practice = false) {
  const state = chooseCommander(freshRun(seed), 'edgar-markov').state;
  state.round = n;
  if (practice) state.mode = 'practice';
  state.board = [{ cardId: 'goblin-guide', instanceId: 'u47', col: 1, row: 0, star: 1 }];
  state.opponent = buildOpponent(seed, n, state.mode, state.plane, state.lineup);
  if (n >= 4) state.evolutions = n >= 7 ? ['edgar-bloodline', 'edgar-hunger'] : ['edgar-bloodline'];
  return state;
}

test('freshly replayed battles match the seeded simulator for AI, boss, practice and recorded rivals', () => {
  const rival = round(4);
  rival.opponent = runBoard(round(19));
  rival.match = { source: 'player', id: 'private-match-id', seed: 576 };
  const store = memory();
  const special = (n, options) => {
    const state = round(87, n);
    state.opponent = buildOpponent(state.seed, n, state.mode, state.plane, state.lineup, options);
    return state;
  };
  const legacy = round(3, 8);
  delete legacy.opponent.bossMove;
  for (const state of [round(1), round(27,8), round(8,5,true), rival, legacy,
    special(4, { elite: true }), special(6, { elite: true }), special(7, { commander: 'rafiq' })]) {
    const outcome = fight(state).state;
    const before = structuredClone(outcome);
    rememberFight(outcome, store);
    assert.deepEqual(outcome, before);
    const [row] = historyRows(store);
    assert.deepEqual(replay(row), outcome.lastResult);
    assert.equal(replay({ ...row, winner: 'unknown' }), null);
    assert.equal(replay({ ...row, version: 'obsolete' }), null);
    assert.equal(store.getItem().includes(state.runId), false);
    assert.doesNotMatch(store.getItem(), /private-match-id|lastResult|events/);
  }
});

test('a short history bounds work, survives bad storage and excludes incompatible entries', () => {
  const store = memory();
  for (let seed = 1; seed <= 20; seed++) rememberFight(fight(round(seed)).state, store);
  assert.equal(historyRows(store).length, 16);
  assert.ok(store.getItem().length < 80000);
  for (const broken of ['{', 'false', '[null,{"version":"old"}]', 'x'.repeat(95000)]) {
    store.setItem('', broken);
    assert.deepEqual(historyRows(store), []);
  }
});

test('a share code includes only the lineup on the field, with normalized ids and known game fields', () => {
  const a = runBoard(round(31,8));
  const code = encodeFormation({ ...a, name: 'private-name', playerId: 'private-id' });
  const board = decodeFormation(code);
  assert.equal(board.rulesVersion, RULES_VERSION);
  assert.equal(board.commander, a.commander);
  assert.equal(board.plane, a.plane);
  assert.deepEqual(board.evolutions, a.evolutions);
  assert.deepEqual(board.units, a.units.map(unit => ({ ...unit, instanceId:'u1' })));
  assert.equal(encodeFormation(board), code);
  assert.ok(!JSON.stringify(board).includes('private'));
  for (const bad of ['', 'x'.repeat(40000), code + '!', 'ML1.' + btoa('{"x":1}'), null, {}]) {
    assert.equal(decodeFormation(bad), null);
  }
  for (const bad of [{rulesVersion: 'legacy'}, {units: []}, {round: 9}, {commander: 'bad'}, {plane: 'bad'}, {evolutions: [2]}, {evolutions: ['edgar-hunger']}, {evolutions: ['edgar-feast','edgar-feast']}, {units:[...a.units,...a.units]}]) {
    assert.equal(encodeFormation({ ...a, ...bad }), null);
  }
});

test('same-round challenges use the same seed and both seatings, regardless of who issues the challenge', () => {
  const a = runBoard(round(10)), b = runBoard(round(11));
  b.units[0].cardId = 'llanowar-elves';
  const first = challenge(a, encodeFormation(b));
  const second = challenge(b, encodeFormation(a));
  assert.deepEqual(first.attack, second.defense);
  assert.deepEqual(first.defense, second.attack);
  assert.equal(challenge(a, encodeFormation(runBoard(round(13,2)))), null);
  assert.equal(challenge(a, 'garbage'), null);
});

test('a replay can scrub in either direction through coincident unit ids, summons and deaths', () => {
  const result = { opening: ['A', 'B'].map(side => ({ side, instanceId:'u1', x:0, y:0 })), events:[
    { tick:1, side:'B', kind:'move', sourceId:'u1', x:4, y:0 },
    { tick:1, side:'A', kind:'death', targetId:'u1' },
    { tick:2, side:'A', kind:'spawn', unit:{ side:'A', instanceId:'t1', x:1, y:1 } },
  ] };
  assert.deepEqual(replayAt(result, 2).map(u=>u.instanceId), ['u1','t1']);
  assert.deepEqual(replayAt(result, 1), [{ side:'B', instanceId:'u1', x:4, y:0 }]);
  assert.equal(replayAt(result, 0)[1].x, 0);
});

test('scrubbing health and shields does not mutate the opening or confuse identical ids', () => {
  const result = { opening: ['A','B'].map(side => ({ instanceId: 'u1', side, hp: 90 })), events: [
    { tick: 2, side: 'A', kind: 'damage', targetId: 'u1', hp: 46, shield: 0 },
    { tick: 3, side: 'A', kind: 'heal', hps: { u1: 80 } },
    { tick: 4, side: 'A', kind: 'shield', targetId: 'u1', shield: 24 },
  ] };
  assert.deepEqual(replayAt(result, 4).map(unit => [unit.hp, unit.shield]), [[80,24],[90,undefined]]);
  assert.equal(replayAt(result, 2)[0].hp, 46);
  assert.equal(result.opening[0].hp, 90);
});
