import assert from 'node:assert/strict';
import test from 'node:test';
import { CHASE_CHANCE, CHASE_ROUND, chooseCommander, freshRun, rollShop } from '../autobattler/economy.mjs';
import { RULES_VERSION, UNITS, cardById, poolMax } from '../autobattler/roster.mjs';
import { openSave, validSave } from '../autobattler/save.mjs';

// A run holding a 2-star creature of the given cost from its own lineup.
function holding(cost, round, seed) {
  const run = chooseCommander(freshRun(seed), 'rafiq').state;
  const card = cardById(run.lineup.find(id => cardById(id).cost === cost));
  run.round = round;
  run.level = 7;
  run.board = [{ instanceId: 'u1', cardId: card.id, star: 2, col: 2, row: 0 }];
  run.bench = [];
  run.pool[card.id] = poolMax(card) - 3;
  return { run, card };
}
const shown = (run, id) => run.shop.filter(offer => offer.cardId === id).length;

test('cost 4 and 5 pools hold the nine copies a 3-star needs', () => {
  for (const card of UNITS) assert.ok(poolMax(card) >= 9, card.id);
});

test('from round 5 a 2-star creature turns up in the shop, a cost 4 one as a pair', () => {
  let hits = 0;
  let early = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const { run, card: big } = holding(4, CHASE_ROUND, seed);
    const before = run.pool[big.id];
    run.shopRolls = 1;
    rollShop(run);
    if (shown(run, big.id) >= 2 && run.shop.at(-1).cardId === big.id && run.shop.at(-2).cardId === big.id) hits += 1;
    assert.equal(before - run.pool[big.id], shown(run, big.id), 'every copy shown comes out of the pool');
    const { run: before5 } = holding(4, CHASE_ROUND - 1, seed);
    before5.shopRolls = 1;
    rollShop(before5);
    if (before5.shop.at(-1).cardId === big.id && before5.shop.at(-2).cardId === big.id) early += 1;
  }
  // The chase skips a roll that already shows the creature.
  assert.ok(hits / 200 > CHASE_CHANCE / 3, 'chase rate ' + hits / 200);
  assert.ok(early < hits / 4, 'rarely a pair before round 5 (' + early + ')');
  // A cheap creature is chased one copy at a time.
  let pairs = 0;
  for (let seed = 1; seed <= 100; seed++) {
    const { run, card: small } = holding(2, CHASE_ROUND, seed);
    run.shopRolls = 1;
    rollShop(run);
    if (run.shop.at(-2).cardId === small.id && run.shop.at(-1).cardId === small.id) pairs += 1;
  }
  assert.ok(pairs < 25);
});

test('a 2.13 run carries on under 2.21 with the new pool copies', () => {
  const { run, card: big } = holding(4, 4, 7);
  run.phase = 'shop';
  run.pool[big.id] = 6 - 3;
  const old = { ...run, version: 'mana-legends-2.13.0-combos' };
  const store = new Map([['mana-legends-save', JSON.stringify(old)]]);
  const storage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) };
  const save = openSave(storage);
  assert.equal(save.version, RULES_VERSION);
  assert.equal(save.runId, run.runId);
  assert.equal(save.pool[big.id], poolMax(big) - 3);
  assert.equal(save.opponent.round, 4);
  assert.equal(save.lastResult, null);
  assert.equal(validSave(save), true);
  assert.equal(cardById(save.board[0].cardId).cost, 4);
});
