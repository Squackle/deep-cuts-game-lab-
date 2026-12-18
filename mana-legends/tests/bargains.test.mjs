import assert from 'node:assert/strict';
import test from 'node:test';
import { BARGAINS, BARGAIN_ROUNDS, bargainById, bargainFor, bargainShort } from '../autobattler/bargains.mjs';
import {
  bargainOffered, bargainTaken, chooseBargain, chooseCommander, fight, freshRun, incomePreview, nextRound, opponentLabelFor, roundOpponent,
} from '../autobattler/economy.mjs';
import { COMMANDERS } from '../autobattler/commanders.mjs';
import { UNITS, levelRow } from '../autobattler/roster.mjs';
import { validSave } from '../autobattler/save.mjs';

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
// A seed whose round offers the given bargain.
function seedFor(id, round) {
  for (let seed = 1; seed < 5000; seed++) if (bargainFor(seed, round) === id) return seed;
  throw new Error('no seed offers ' + id);
}
const strong = [{ instanceId: 'big', cardId: 'baneslayer-angel', star: 3, col: 2, row: 0 }];
const weak = [{ instanceId: 'small', cardId: UNITS.find(card => card.cost === 1).id, star: 1, col: 2, row: 0 }];

test('a bargain is on offer on rounds 2 and 5 only, the same for a seed', () => {
  assert.deepEqual(BARGAIN_ROUNDS, [2, 5]);
  for (let round = 1; round <= 8; round++) {
    const run = runAt(round);
    assert.equal(bargainOffered(run), BARGAIN_ROUNDS.includes(round), 'round ' + round);
    if (!BARGAIN_ROUNDS.includes(round)) assert.equal(chooseBargain(run).ok, false);
  }
  assert.equal(bargainFor(9, 2), bargainFor(9, 2));
  const seen = new Set();
  for (let seed = 1; seed < 400; seed++) for (const round of BARGAIN_ROUNDS) seen.add(bargainFor(seed, round));
  assert.deepEqual([...seen].sort(), BARGAINS.map(deal => deal.id).sort());
  for (const deal of BARGAINS) assert.ok(bargainShort(deal).length > 0);
});

test('Blood price trades life for mana and can be given back while unspent', () => {
  const run = runAt(2, seedFor('blood-price', 2));
  const deal = bargainById('blood-price');
  const taken = chooseBargain(run, true);
  assert.equal(taken.ok, true);
  assert.equal(taken.state.health, run.health - deal.life);
  assert.equal(taken.state.mana, run.mana + deal.mana);
  assert.equal(bargainTaken(taken.state).id, 'blood-price');
  assert.equal(validSave(taken.state), true);
  const back = chooseBargain(taken.state, false);
  assert.equal(back.ok, true);
  assert.equal(back.state.health, run.health);
  assert.equal(back.state.mana, run.mana);
  assert.equal(back.state.bargain, null);
  const spent = { ...structuredClone(taken.state), mana: 0 };
  assert.equal(chooseBargain(spent, false).ok, false);
  assert.equal(chooseBargain({ ...structuredClone(run), health: deal.life }, true).ok, false);
});

test('Forbidden study trades life for XP', () => {
  const run = runAt(5, seedFor('dark-study', 5));
  const deal = bargainById('dark-study');
  const taken = chooseBargain(run, true).state;
  assert.equal(taken.xp, run.xp + deal.xp);
  assert.equal(taken.level, levelRow(taken.xp).level);
  assert.equal(taken.health, run.health - deal.life);
  const back = chooseBargain(taken, false).state;
  assert.equal(back.xp, run.xp);
  assert.equal(back.level, run.level);
});

test('All in pays on a win and costs life on a loss', () => {
  const seed = seedFor('all-in', 2);
  const deal = bargainById('all-in');
  const winRun = { ...chooseBargain(runAt(2, seed), true).state, board: strong };
  const won = fight(winRun).state;
  assert.equal(won.lastResult.winner, 'A');
  const plain = { ...runAt(2, seed), board: strong };
  const usual = fight(plain).state;
  assert.equal(incomePreview(won, true).total, incomePreview(usual, true).total + deal.win);
  assert.equal(nextRound(won).state.mana, nextRound(usual).state.mana + deal.win);

  const loseRun = { ...chooseBargain(runAt(2, seed), true).state, board: weak };
  const lost = fight(loseRun).state;
  assert.notEqual(lost.lastResult.winner, 'A');
  const plainLoss = fight({ ...runAt(2, seed), board: weak }).state;
  assert.equal(lost.health, plainLoss.health - deal.loss);
  assert.equal(lost.bargain.lost, deal.loss);
  assert.equal(validSave(lost), true);
  const next = nextRound(lost);
  assert.match(next.notice, new RegExp('You lost ' + (lost.lastResult.healthLoss.A + deal.loss) + ' life'));
  assert.equal(next.state.bargain, null);
});

test('Borrowed mana is repaid from the next round', () => {
  const seed = seedFor('borrowed-mana', 5);
  const deal = bargainById('borrowed-mana');
  const run = runAt(5, seed);
  const taken = chooseBargain(run, true).state;
  assert.equal(taken.mana, run.mana + deal.mana);
  const won = fight({ ...taken, board: strong }).state;
  const usual = fight({ ...run, board: strong }).state;
  const pay = incomePreview(won, true), plainPay = incomePreview(usual, true);
  assert.equal(pay.bargain, -deal.debt);
  // Holding the borrowed mana can earn interest; everything else pays the same.
  assert.equal(pay.total, plainPay.total - deal.debt + pay.interest - plainPay.interest);
  assert.match(nextRound(won).notice, /repaid/);
});

test('a save holding a bargain that does not match its seed and round is refused', () => {
  const run = chooseBargain(runAt(2, seedFor('blood-price', 2)), true).state;
  assert.equal(validSave(run), true);
  assert.equal(validSave({ ...run, bargain: { round: 2, id: 'all-in' } }), false);
  assert.equal(validSave({ ...run, bargain: { round: 3, id: 'blood-price' } }), false);
  assert.equal(validSave({ ...run, bargain: null }), true);
});
