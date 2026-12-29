import assert from 'node:assert/strict';
import test from 'node:test';
import { FOOTPRINTS, MONTH_SECONDS } from '../austin-below/districts.mjs';
import { AWARDS, newAwards } from '../austin-below/awards.mjs';
import { MEASURES } from '../austin-below/measures.mjs';
import { MILESTONES, checkMilestones, nextMilestones, short } from '../austin-below/milestones.mjs';
import { buildOnLot, loadSandbox, newSandbox, tickSandbox, towerUse } from '../austin-below/sandbox.mjs';
import { transitScore } from '../austin-below/tenants.mjs';

// The map's blocks are real and most have buildings on them. To keep the checks simple, a bought
// block in these tests comes cleared.
function build(state, id, type, choice) {
  const result = buildOnLot(state, id, type, choice);
  assert.equal(result.ok, true, result.reason);
  if (type === 'parcel' && !state.rivals?.[id]) state.holdings[id].cleared = true;
}

function tick(state, seconds) {
  for (let i = 0; i < seconds * 10; i++) tickSandbox(state, .1);
}

test('every milestone track climbs a ladder the game can measure', () => {
  assert.deepEqual(MILESTONES.map(track => track.id), ['gain', 'towers', 'stars', 'trips', 'lines']);
  for (const track of MILESTONES) {
    assert.equal(typeof MEASURES[track.id], 'function', track.id);
    assert.ok(track.steps.every((step, i) => i === 0 || step > track.steps[i - 1]), `${track.id} rises`);
  }
  assert.deepEqual(MILESTONES[0].steps.slice(0, 2), [50000, 100000]);
});

test('milestones are kept once reached, flash once, and never end the game', () => {
  const state = newSandbox();
  assert.deepEqual(state.milestones, {});
  assert.deepEqual(checkMilestones(state), []);
  assert.deepEqual(nextMilestones(state).map(item => [item.track.id, item.target]),
    [['gain', 50000], ['towers', 1], ['stars', 2], ['trips', 1000], ['lines', 1]]);

  state.trips = 12000;
  const fresh = checkMilestones(state);
  assert.deepEqual(fresh.map(item => [item.track.id, item.target]), [['trips', 1000], ['trips', 10000]]);
  assert.equal(state.milestones.trips, 2);
  assert.deepEqual(checkMilestones(state), [], 'each rung flashes once');
  assert.equal(nextMilestones(state).find(item => item.track.id === 'trips').target, 50000);

  // Net worth can fall back; the rung stays.
  state.cash += 60000;
  assert.deepEqual(checkMilestones(state).map(item => [item.track.id, item.target]), [['gain', 50000]]);
  state.cash -= 60000;
  assert.deepEqual(checkMilestones(state), []);
  assert.equal(state.milestones.gain, 1);

  // A finished track drops out of the bar.
  state.lines = Array.from({ length: 6 }, (_, id) => ({ id, stops: [] }));
  checkMilestones(state);
  assert.ok(!nextMilestones(state).some(item => item.track.id === 'lines'));
  state.lines = [];
  const month = state.month;
  tick(state, MONTH_SECONDS + 1);
  assert.equal(state.month, month + 1, 'the clock runs on');
  assert.equal(loadSandbox(JSON.stringify(state)).milestones.trips, 2, 'kept in the save');
});

test('short numbers for the goal bar', () => {
  assert.equal(short(42000, true), '$42M');
  assert.equal(short(100000, true), '$100M');
  assert.equal(short(1500, true), '$1.5M');
  assert.equal(short(2.5e6, true), '$2.5B');
  assert.equal(short(-3200, true), '−$3.2M');
  assert.equal(short(850, true), '$850k');
  assert.equal(short(4250), '4.2k');
  assert.equal(short(950), '950');
  assert.equal(short(3), '3');
});

test('an old scenario save carries on as a sandbox, without its deadline or pressures', () => {
  const state = newSandbox();
  state.month = 30;
  state.age = 29 * MONTH_SECONDS;
  state.mode = { kind: 'scenario', id: 'rates', startMonth: 1, met: [true, false, false], relaxed: false, equity: 250000, startWorth: 250000,
    rateBump: .003, bumpFrom: 12, rivalEvery: 2, maxRivals: 14 };
  state.result = { stars: 1, month: 29, id: 'rates' };
  delete state.milestones;
  const loaded = loadSandbox(JSON.stringify(state));
  assert.deepEqual(loaded.mode, { kind: 'sandbox', rivals: 'normal', relaxed: false, startMonth: 1, equity: 250000, startWorth: 250000 });
  assert.equal(loaded.result, undefined);
  assert.deepEqual(loaded.milestones, {});
  tick(loaded, MONTH_SECONDS + 1);
  assert.equal(loaded.month, 31, 'a finished scenario plays on');
});

test('towers wait for permits and rise two floors a month', () => {
  const state = newSandbox();
  state.cash = 1e7;
  state.progress.portfolio = true;
  build(state, 'seaholm', 'parcel');
  build(state, 'seaholm', 'tower', 'compact');
  state.holdings.seaholm.operations.stars = 3;
  build(state, 'library', 'parcel');
  build(state, 'library', 'tower', 'tall');
  const tower = state.holdings.library;
  assert.equal(tower.ready, state.month + FOOTPRINTS.tall.months, 'permits and foundation come first');
  tower.permitted = true; // This permit came through on time: no delay roll.
  build(state, 'library', 'floor', 'offices');
  build(state, 'library', 'floor', 'offices');
  assert.equal(towerUse(state, 'library').open, 0, 'a floor that is ordered is not open');
  tick(state, MONTH_SECONDS * FOOTPRINTS.tall.months);
  assert.equal(tower.built, 0, 'nothing rises before the foundation is done');
  tick(state, MONTH_SECONDS / 2 + 1);
  assert.equal(tower.built, 1, 'about two floors a month');
  tick(state, MONTH_SECONDS / 2);
  assert.equal(tower.built, 2);
  assert.equal(towerUse(state, 'library').open, 2);
});

test('sandbox settings: starting money, rivals off, and a relaxed mode with no foreclosure', () => {
  const state = newSandbox({ equity: 1000000, rivals: 'off', relaxed: true });
  assert.equal(state.cash, 1000000);
  assert.equal(state.debt, 0);
  build(state, 'seaholm', 'parcel');
  build(state, 'seaholm', 'tower', 'compact');
  state.cash = -50000;
  tick(state, MONTH_SECONDS * 5);
  assert.equal(state.over, null);
  assert.ok(state.finance.missed >= 3);
  assert.deepEqual(state.rivals, {});
});

test('a crowded line counts for less, and awards come from what is on the board', () => {
  const state = newSandbox();
  state.stations.seaholm = { levels: {}, lines: [0], parking: false };
  state.lines.push({ id: 0, stops: [], load: .2 });
  const calm = transitScore(state, 'library');
  state.lines[0].load = 1.2;
  assert.ok(transitScore(state, 'library') < calm);
  assert.deepEqual(newAwards(newSandbox(), []), []);
  state.trips = 1500;
  assert.ok(newAwards(state, []).some(award => award.id === 'riders'));
  assert.equal(newAwards(state, ['riders', 'metro']).length, 0);
  assert.equal(AWARDS.length, 12);
  assert.ok(!AWARDS.some(award => award.id === 'campaign'));
  state.cash += 1e6;
  assert.ok(newAwards(state, []).some(award => award.id === 'billion'), '$1B ahead');
});
