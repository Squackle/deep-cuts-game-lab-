import assert from 'node:assert/strict';
import test from 'node:test';
import { build, newGame, objectives, quote, restoreGame, step, towerStats, trainPosition } from '../austin-below/simulation.mjs';

function advance(state, seconds) {
  for (let i = 0; i < seconds * 10; i++) step(state, .1);
}

test('stations and tunnel charge once and trains deliver commuters to an operating vendor', () => {
  const state = newGame();
  assert.equal(build(state, 0, 'tunnel').ok, false);
  assert.equal(build(state, 0, 'parking').ok, false);
  assert.equal(state.cash, 2700);
  assert.equal(build(state, 0, 'station').ok, true);
  assert.equal(build(state, 0, 'station').ok, false);
  assert.equal(build(state, 1, 'station').ok, true);
  assert.equal(build(state, 1, 'retail').ok, true);
  assert.equal(build(state, 0, 'tunnel').ok, true);
  assert.equal(build(state, 1, 'tunnel').ok, false);
  assert.equal(state.cash, 1325);
  assert.deepEqual(objectives(state), [true, true, false, false]);
  advance(state, 6);
  assert.equal(trainPosition(state).moving, true);
  assert.equal(state.trips, 0);
  assert.ok(state.train.onboard > 0);
  advance(state, 8);
  assert.equal(state.vendorSales, 12);
  assert.ok(state.trips > 0);
  advance(state, 23);
  assert.deepEqual(objectives(state), [true, true, true, true]);
});

test('power and water keep expanded floors closed until both cover them', () => {
  const state = newGame();
  build(state, 0, 'apartment');
  build(state, 0, 'apartment');
  assert.equal(towerStats(state.towers[0]).residents, 72);
  build(state, 0, 'power');
  assert.equal(towerStats(state.towers[0]).inactive, 1);
  build(state, 0, 'water');
  assert.equal(towerStats(state.towers[0]).residents, 96);
});

test('parking draws new riders, lifts clear arrival queues, and local saves continue the train', () => {
  const state = newGame();
  build(state, 0, 'station');
  build(state, 1, 'station');
  build(state, 0, 'parking');
  assert.match(quote(state, 0, 'parking'), /already built/);
  build(state, 0, 'tunnel');
  assert.equal(state.waiting[0], 28);
  advance(state, 14);
  assert.deepEqual(state.liftQueue[1].map(batch => batch.count), [12]);
  const restored = restoreGame(JSON.stringify(state));
  assert.deepEqual(restored, state);
  advance(restored, 5);
  assert.equal(restored.liftQueue[1].length, 0);
  assert.deepEqual(restoreGame('not JSON'), newGame());
});
