import assert from 'node:assert/strict';
import test from 'node:test';
import { FOOTPRINTS, MONTH_SECONDS } from '../austin-below/districts.mjs';
import { AWARDS, newAwards } from '../austin-below/awards.mjs';
import { interestRate } from '../austin-below/finance.mjs';
import { MEASURES, SCENARIOS, checkScenario, goalMet } from '../austin-below/scenarios.mjs';
import { buildOnLot, loadSandbox, newSandbox, newScenario, quoteBuild, tickSandbox, towerUse } from '../austin-below/sandbox.mjs';
import { transitScore } from '../austin-below/tenants.mjs';

// The map's blocks are real and most have buildings on them. Like a scenario start, a bought
// block in these tests comes cleared, so the money checks below stay about what they test.
function build(state, id, type, choice) {
  const result = buildOnLot(state, id, type, choice);
  assert.equal(result.ok, true, result.reason);
  if (type === 'parcel' && !state.rivals?.[id]) state.holdings[id].cleared = true;
}

function tick(state, seconds) {
  for (let i = 0; i < seconds * 10; i++) tickSandbox(state, .1);
}

test('ten scenarios, each with three goals the game can measure, and a fresh start for each', () => {
  assert.equal(SCENARIOS.length, 10);
  assert.equal(new Set(SCENARIOS.map(item => item.id)).size, 10);
  for (const scenario of SCENARIOS) {
    assert.equal(scenario.goals.length, 3, scenario.id);
    for (const item of scenario.goals) assert.equal(typeof MEASURES[item.measure], 'function', `${scenario.id} ${item.measure}`);
    const state = newScenario(scenario.id);
    assert.equal(state.mode.kind, 'scenario');
    for (const lot of scenario.start.own ?? []) assert.ok(state.holdings[lot], `${scenario.id} owns ${lot}`);
    assert.equal(state.month, scenario.start.month ?? 1);
    tick(state, 1);
    assert.equal(state.month, scenario.start.month ?? 1, 'the clock starts at the scenario month');
    assert.deepEqual(loadSandbox(JSON.stringify(state)).mode, state.mode);
  }
});

test('goals stay met once reached; three stars end the run early, and a deadline ends it too', () => {
  const state = newScenario('congress');
  build(state, 'congress', 'tower', 'compact');
  state.holdings.congress.operations.stars = 2;
  state.refinanced = 1;
  state.cash = 1e7;
  state.debt = 0;
  checkScenario(state);
  assert.deepEqual(state.mode.met, [true, true, true]);
  assert.deepEqual(state.result, { stars: 3, month: 0, id: 'congress' });
  const month = state.month;
  tick(state, MONTH_SECONDS);
  assert.equal(state.month, month, 'a finished run stops');

  const late = newScenario('rainey');
  late.month = late.mode.startMonth + 48;
  checkScenario(late);
  assert.equal(late.result.stars, 0);
});

test('a scenario rate shock raises interest after its start; towers wait for permits and rise two floors a month', () => {
  const rates = newScenario('rates');
  const before = interestRate(rates);
  rates.month = 13;
  assert.ok(interestRate(rates) > before + .0025);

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
  assert.ok(AWARDS.length >= 10);
  assert.ok(goalMet(state, { measure: 'trips', target: 1000 }));
});
