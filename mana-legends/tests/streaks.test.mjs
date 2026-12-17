import assert from 'node:assert/strict';
import test from 'node:test';
import { STREAK_CAP, STREAK_START, fight, freshRun, incomePreview, nextRound, streakBonus, streakOf, streakSummary } from '../autobattler/economy.mjs';
import { ECONOMY, incomeFor, interestFor } from '../autobattler/roster.mjs';
import { SAVE_KEY, openSave, validSave } from '../autobattler/save.mjs';

function memory(entries = {}) {
  const map = new Map(Object.entries(entries));
  return { getItem: key => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), map };
}
// A run on no plane, so only the streak changes its income.
function plainRun(seed = 5) {
  const run = freshRun(seed);
  run.plane = null;
  return run;
}

test('a streak is the run of equal results at the end of the path', () => {
  assert.deepEqual(streakOf(''), { kind: null, length: 0 });
  assert.deepEqual(streakOf(undefined), { kind: null, length: 0 });
  assert.deepEqual(streakOf('W'), { kind: 'win', length: 1 });
  assert.deepEqual(streakOf('WWL'), { kind: 'loss', length: 1 });
  assert.deepEqual(streakOf('LLWW'), { kind: 'win', length: 2 });
  assert.deepEqual(streakOf('WLLLL'), { kind: 'loss', length: 4 });
  assert.deepEqual(streakOf('WWWWWWW'), { kind: 'win', length: 7 });
});

test('two in a row pays 1 mana, four pays 2, and it never pays more', () => {
  assert.equal(STREAK_START, 2);
  assert.equal(STREAK_CAP, 2);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 99].map(streakBonus), [0, 0, 1, 1, 2, 2, 2, 2, 2]);
  assert.equal(streakBonus(-1), 0);
  assert.equal(streakBonus(2.5), 0);
});

test('the income after a fight counts a win streak and names it', () => {
  const run = plainRun();
  run.mana = 0;
  run.board = [{ instanceId: 'u1', cardId: 'baneslayer-angel', star: 3, col: 2, row: 0 }];
  run.round = 2;
  run.record = { wins: 1, losses: 0, path: 'W' };
  const won = fight(run).state;
  assert.equal(won.lastResult.winner, 'A');
  assert.equal(won.record.path, 'WW');
  const pay = incomePreview(won, true);
  assert.equal(pay.streak, 1);
  assert.equal(pay.streakKind, 'win');
  assert.equal(pay.streakLength, 2);
  assert.equal(pay.total, incomeFor(3) + ECONOMY.winBonus + interestFor(0) + 1);
  const next = nextRound(won);
  assert.equal(next.state.mana, pay.total);
  assert.match(next.notice, /1 for a 2-win streak/);
});

test('a losing run gets mana back from a loss streak, up to the cap', () => {
  const run = plainRun(8);
  run.mana = 0;
  run.round = 5;
  run.health = 40;
  run.record = { wins: 1, losses: 3, path: 'WLLL' };
  run.board = [{ instanceId: 'u1', cardId: 'typhoid-rats', star: 1, col: 2, row: 0 }];
  run.opponent = { round: 5, level: 5, units: [{ instanceId: 'e', cardId: 'baneslayer-angel', star: 3, col: 2, row: 0 }], traits: [] };
  const lost = fight(run).state;
  assert.equal(lost.lastResult.winner, 'B');
  assert.equal(lost.phase, 'resolve');
  const pay = incomePreview(lost, false);
  assert.equal(pay.streak, 2);
  assert.equal(pay.streakKind, 'loss');
  const next = nextRound(lost);
  assert.match(next.notice, /2 for a 4-loss streak/);
  assert.equal(next.state.mana, incomeFor(6) + 2);
});

test('a single result, a broken streak or a run without a path pays no streak', () => {
  for (const path of ['', 'W', 'WWL', 'LLW']) {
    const run = { ...plainRun(), record: { wins: 0, losses: 0, path } };
    assert.equal(incomePreview(run, false).streak, 0, path);
  }
  const old = plainRun();
  delete old.record.path;
  assert.equal(incomePreview(old, false).streak, 0);
  assert.equal(incomePreview({ ...old, record: undefined }, false).streak, 0);
  assert.equal(streakSummary(undefined, 'shop'), null);
});

test('the HUD words say how long the streak is and what it pays', () => {
  assert.equal(streakSummary('WL', 'shop'), null, 'one result is no streak');
  const shop = streakSummary('LWWW', 'shop');
  assert.equal(shop.kind, 'win');
  assert.equal(shop.length, 3);
  assert.equal(shop.short, '3 wins');
  assert.equal(shop.bonus, 1);
  assert.match(shop.label, /^Win streak of 3: \+1 mana this round\./);
  assert.match(shop.label, /next win/i);
  const after = streakSummary('LL', 'resolve');
  assert.equal(after.short, '2 losses');
  assert.match(after.label, /^Loss streak of 2: \+1 mana next round\./);
  const top = streakSummary('WWWWW', 'shop');
  assert.equal(top.bonus, 2);
  assert.doesNotMatch(top.label, /next win/i, 'nothing more to promise at the cap');
});

test('a save from before streaks loads and pays nothing extra', () => {
  const run = plainRun(3);
  run.record = { wins: 0, losses: 0 };
  assert.equal(validSave(run), true);
  const storage = memory({ [SAVE_KEY]: JSON.stringify(run) });
  const loaded = openSave(storage);
  assert.equal(incomePreview(loaded, false).streak, 0);
});
