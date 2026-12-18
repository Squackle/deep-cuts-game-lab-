import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BOSS_ROUND, ELITE_REWARD, ELITE_ROUNDS, ELITE_STARS, SHOWDOWN_ROUND, buildOpponent, chooseCommander, chooseElite, eliteOffered,
  fight, freshRun, incomePreview, nextRound, opponentLabelFor, opponentPlan, roundOpponent, showdownRival,
} from '../autobattler/economy.mjs';
import { COMMANDERS } from '../autobattler/commanders.mjs';
import { validSave } from '../autobattler/save.mjs';

// A run in the shop of a given round, with its usual AI rival.
function runAt(round, seed = 77) {
  const run = chooseCommander(freshRun(seed), COMMANDERS[0].id).state;
  run.round = round;
  run.phase = 'shop';
  run.cache = null;
  run.evolution = null;
  run.opponent = roundOpponent(run);
  run.opponentLabel = opponentLabelFor(run.opponent);
  return run;
}
const twoStars = board => board.units.filter(unit => unit.star >= 2).length;

test('elites are offered on rounds 4 and 6 only', () => {
  assert.deepEqual(ELITE_ROUNDS, [4, 6]);
  for (let round = 1; round <= BOSS_ROUND; round++) {
    const run = runAt(round);
    assert.equal(eliteOffered(run), ELITE_ROUNDS.includes(round), 'round ' + round);
    if (!ELITE_ROUNDS.includes(round)) assert.equal(chooseElite(run).ok, false);
  }
  const resolved = { ...runAt(4), phase: 'resolve' };
  assert.equal(eliteOffered(resolved), false);
});

test('an elite is the same rival with one more upgraded creature', () => {
  for (const seed of [3, 77, 901, 4242]) for (const round of ELITE_ROUNDS) {
    const run = runAt(round, seed);
    const usual = run.opponent;
    const result = chooseElite(run, true);
    assert.equal(result.ok, true);
    const elite = result.state.opponent;
    assert.equal(elite.elite, true);
    assert.equal(elite.commander, usual.commander);
    assert.equal(elite.units.length, usual.units.length);
    assert.equal(twoStars(elite), Math.min(usual.units.length, twoStars(usual) + ELITE_STARS));
    assert.equal(result.state.opponentLabel, 'Elite');
    assert.equal(result.state.match.source, 'ai');
    // Same seed, same elite; turning it down gives the usual rival back.
    assert.deepEqual(chooseElite(run, true).state.opponent, elite);
    const back = chooseElite(result.state, false).state;
    assert.deepEqual(back.opponent, usual);
    assert.equal(back.opponentLabel, 'AI board');
    assert.ok(validSave(result.state));
  }
});

test('an elite replaces a recorded board and practice eases it like any rival', () => {
  const run = runAt(4);
  run.match = { source: 'player', id: crypto.randomUUID(), seed: 9 };
  run.opponentLabel = 'Someone';
  const elite = chooseElite(run, true).state;
  assert.deepEqual(elite.match, { source: 'ai', id: null, seed: null });
  const practice = { ...runAt(6), mode: 'practice' };
  const easy = chooseElite(practice, true).state.opponent;
  assert.equal(easy.elite, true);
  assert.ok(easy.level <= buildOpponent(practice.seed, 6, 'expedition', practice.plane, practice.lineup, { elite: true }).level);
});

test('beating an elite pays extra mana, losing to one pays nothing extra', () => {
  const run = runAt(4);
  run.plane = null;
  const elite = chooseElite(run, true).state;
  assert.equal(incomePreview(elite, true).elite, ELITE_REWARD);
  assert.equal(incomePreview(elite, false).elite, 0);
  assert.equal(incomePreview(run, true).elite, 0);
  // A sure win: one huge creature against the elite board.
  elite.board = [{ instanceId: 'big', cardId: 'baneslayer-angel', star: 3, col: 2, row: 0 }];
  elite.opponent = { ...elite.opponent, units: [{ instanceId: 'e', cardId: 'typhoid-rats', star: 1, col: 0, row: 0 }] };
  const won = fight(elite).state;
  assert.equal(won.lastResult.winner, 'A');
  const pay = incomePreview(won, true);
  const next = nextRound(won);
  assert.match(next.notice, new RegExp(ELITE_REWARD + ' for the elite'));
  assert.equal(next.state.mana, won.mana + pay.total);
  assert.equal(next.state.opponent.elite, undefined);
});

test('each fight records the commander it faced', () => {
  const run = runAt(1);
  run.board = [{ instanceId: 'big', cardId: 'baneslayer-angel', star: 3, col: 2, row: 0 }];
  const once = fight(run).state;
  assert.deepEqual(once.foes, [run.opponent.commander]);
  assert.ok(validSave(once));
  // A run saved before 2.17 has no record; the gap reads as unknown.
  const later = { ...runAt(3), board: run.board };
  delete later.foes;
  assert.deepEqual(fight(later).state.foes, [null, null, later.opponent.commander]);
  assert.equal(validSave({ ...once, foes: ['nobody'] }), false);
  assert.equal(validSave({ ...once, foes: 'atraxa' }), false);
});

test('round 7 is a rematch with the rival who beat you first', () => {
  const run = runAt(SHOWDOWN_ROUND);
  const foes = ['atraxa', 'korvold', 'rafiq', 'niv-mizzet', 'edgar-markov', 'the-ur-dragon'];
  run.foes = foes;
  run.record = { wins: 4, losses: 2, path: 'WWLWLW' };
  assert.equal(showdownRival(run), 'rafiq');
  run.record = { wins: 6, losses: 0, path: 'WWWWWW' };
  assert.equal(showdownRival(run), 'the-ur-dragon');
  // Without a record of foes, the AI's own draw for that round stands in.
  delete run.foes;
  run.record = { wins: 5, losses: 1, path: 'WLWWWW' };
  assert.equal(showdownRival(run), opponentPlan(run.seed, 2).commander);
  run.foes = foes;
  const board = roundOpponent(run);
  assert.equal(board.commander, 'korvold');
  assert.equal(board.showdown, true);
  assert.equal(opponentLabelFor(board), 'Rival');
  // Same curve as any round 7 rival: only the commander changes.
  const usual = buildOpponent(run.seed, SHOWDOWN_ROUND, run.mode, run.plane, run.lineup);
  assert.equal(board.level, usual.level);
  assert.equal(twoStars(board), twoStars(usual));
});

test('the next round after fight 6 sets up the rematch', () => {
  const run = runAt(6);
  run.board = [{ instanceId: 'big', cardId: 'baneslayer-angel', star: 3, col: 2, row: 0 }];
  run.foes = ['atraxa', 'korvold', 'rafiq', 'niv-mizzet', 'edgar-markov'];
  run.record = { wins: 4, losses: 1, path: 'WLWWW' };
  const won = fight(run).state;
  const next = nextRound(won).state;
  assert.equal(next.round, SHOWDOWN_ROUND);
  assert.equal(next.opponent.commander, 'korvold');
  assert.equal(next.opponent.showdown, true);
  assert.equal(next.opponentLabel, 'Rival');
  assert.ok(validSave(next));
});
