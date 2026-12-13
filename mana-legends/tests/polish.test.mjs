import assert from 'node:assert/strict';
import test from 'node:test';
import { buildOpponent, freshRun, restart } from '../autobattler/economy.mjs';
import { simulate } from '../autobattler/simulate.mjs';
import { boardCount, copiesOwned, enemyRows, eventKeys, makeLifeTracker, mergeHint, needsTurn, traitGoal, unitKey } from '../autobattler/view.mjs';
import { activeTraits } from '../autobattler/traits.mjs';

test('enemy rows hide empty back rows and keep the front row', () => {
  assert.deepEqual(enemyRows([]), [0]);
  assert.deepEqual(enemyRows([{ row: 0 }, { row: 0 }]), [0]);
  assert.deepEqual(enemyRows([{ row: 0 }, { row: 2 }]), [2, 1, 0]);
});

test('merge hints count copies across bench and board', () => {
  const state = freshRun(5);
  state.bench = [{ instanceId: 'u1', cardId: 'llanowar-elves', star: 1 }];
  state.board = [];
  assert.equal(mergeHint(state, 'typhoid-rats'), null);
  assert.equal(mergeHint(state, 'llanowar-elves').kind, 'pair');
  state.board = [{ instanceId: 'u2', cardId: 'llanowar-elves', star: 1, col: 0, row: 0 }];
  const hint = mergeHint(state, 'llanowar-elves');
  assert.equal(hint.kind, 'merge');
  assert.match(hint.label, /2 stars/);
  assert.deepEqual(copiesOwned(state, 'llanowar-elves'), { one: 2, two: 0, any: 2 });
  assert.deepEqual(boardCount(state), { used: 1, cap: 3 });
});

test('trait goals name the next breakpoint', () => {
  const units = [
    { instanceId: 'a', cardId: 'llanowar-elves', star: 1, col: 0, row: 0 },
  ];
  const green = activeTraits(units).find(trait => trait.color === 'G');
  assert.equal(traitGoal(green).count, 2);
  const blue = activeTraits(units).find(trait => trait.color === 'U');
  assert.equal(traitGoal(blue), null);
});

test('fight events carry life so bars can drain, and the tracker ends on the survivors', () => {
  for (let seed = 1; seed <= 40; seed++) {
    for (const round of [1, 4, 8]) {
      const result = simulate(buildOpponent(seed, round), buildOpponent(seed + 1000, round), seed * 31);
      const life = makeLifeTracker(result.opening);
      for (const event of result.events) life.apply(event);
      for (const side of ['A', 'B']) {
        for (const unit of result.survivorUnits[side]) assert.equal(life.get(unitKey(side, unit.instanceId)).hp, unit.hp, 'seed ' + seed + ' round ' + round);
      }
      for (const unit of result.opening) {
        const alive = result.survivorUnits[unit.side].some(entry => entry.instanceId === unit.instanceId);
        if (!alive) assert.equal(life.get(unitKey(unit.side, unit.instanceId)).hp, 0);
      }
      for (const event of result.events) if (event.kind === 'damage') assert.ok(Number.isFinite(event.hp));
    }
  }
});

test('a new run keeps volume and fight speed', () => {
  const old = freshRun(9);
  old.settings = { sound: true, motion: false, volume: 35, speed: 2 };
  const next = restart(old, 10);
  assert.deepEqual(next.settings, { sound: true, motion: false, volume: 35, speed: 2 });
  const plain = restart(freshRun(11), 12);
  assert.deepEqual(plain.settings, { sound: false, motion: true });
});

test('events on boards that share instance ids land on the right side', () => {
  const board = buildOpponent(3, 2);
  const result = simulate(board, board, 77);
  const hit = result.events.find(event => event.kind === 'damage');
  const keys = eventKeys(hit);
  assert.equal(keys.target, unitKey(hit.side, hit.targetId));
  assert.notEqual(keys.source.slice(0, 1), keys.target.slice(0, 1));
});

test('turn-sideways screen follows how a phone is held', () => {
  const phone = { coarse: true, shortSide: 390 };
  assert.equal(needsTurn({ ...phone, orientationType: 'portrait-primary' }), true);
  assert.equal(needsTurn({ ...phone, orientationType: 'landscape-primary' }), false);
  // Layout can claim landscape when a page lays out wider than the screen; the device orientation wins.
  assert.equal(needsTurn({ ...phone, orientationType: 'portrait-primary', portraitMedia: false }), true);
  // Browsers without screen.orientation fall back to the media query.
  assert.equal(needsTurn({ ...phone, portraitMedia: true }), true);
  assert.equal(needsTurn({ ...phone, portraitMedia: false }), false);
  assert.equal(needsTurn({ coarse: false, shortSide: 390, orientationType: 'portrait-primary' }), false);
  assert.equal(needsTurn({ coarse: true, shortSide: 820, orientationType: 'portrait-primary' }), false);
});
