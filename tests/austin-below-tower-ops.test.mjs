import assert from 'node:assert/strict';
import test from 'node:test';
import { buildOnLot, ledger, loadSandbox, newSandbox, quoteBuild, tickSandbox, towerUse, updateProgress } from '../austin-below/sandbox.mjs';
import { MANAGER, leaseCount, operateTower } from '../austin-below/tower-ops.mjs';

function build(state, id, type, choice) {
  const result = buildOnLot(state, id, type, choice);
  assert.equal(result.ok, true, result.reason);
}

function tick(state, seconds) {
  for (let i = 0; i < seconds * 10; i++) tickSandbox(state, .1);
}

test('choose a first tower, lease and grow it, then earn a portfolio and a metro permit', () => {
  const state = newSandbox();
  build(state, 'seaholm', 'parcel');
  assert.match(quoteBuild(state, 'seaholm', 'entrance').reason, /Metro permit/);
  build(state, 'seaholm', 'tower', 'compact');
  build(state, 'congress', 'parcel');
  assert.match(quoteBuild(state, 'congress', 'tower', 'compact').reason, /first tower/);
  assert.equal(operateTower(state, 'seaholm', 'hire').ok, false);

  build(state, 'seaholm', 'floor', 'apartments');
  assert.equal(towerUse(state, 'seaholm').homes, 0, 'building a floor does not sign a lease');
  assert.equal(operateTower(state, 'seaholm', 'lease', 0).ok, true);
  assert.ok(towerUse(state, 'seaholm').homes > 0);
  build(state, 'seaholm', 'floor', 'offices');
  const now = state.cash;
  assert.equal(operateTower(state, 'seaholm', 'hire').ok, true);
  assert.equal(state.cash, now - MANAGER.hire);
  build(state, 'seaholm', 'floor', 'retail');
  tick(state, 10);
  assert.equal(leaseCount(state.holdings.seaholm), 3);
  assert.equal(state.progress.portfolio, true);
  assert.equal(state.progress.metro, false);

  build(state, 'congress', 'tower', 'compact');
  build(state, 'seaholm', 'floor', 'offices');
  build(state, 'seaholm', 'floor', 'apartments');
  assert.match(operateTower(state, 'seaholm', 'lease', 3).reason, /coverage/);
  for (const type of ['water', 'power', 'lift']) build(state, 'seaholm', type);
  tick(state, 10);
  assert.equal(leaseCount(state.holdings.seaholm), 5);
  assert.equal(state.progress.metro, true);
  assert.ok(state.holdings.seaholm.operations.visitors > 0);
  build(state, 'congress', 'entrance');
});

test('managers bill payroll, lease their own tower, and repair only within their assigned budget', () => {
  const state = newSandbox();
  build(state, 'library', 'parcel');
  build(state, 'library', 'tower', 'compact');
  build(state, 'library', 'floor', 'offices');
  build(state, 'library', 'floor', 'retail');
  const before = ledger(state).operating;
  operateTower(state, 'library', 'hire');
  assert.equal(ledger(state).operating, before + MANAGER.wage);
  const ops = state.holdings.library.operations;
  operateTower(state, 'library', 'policy', 0);
  ops.condition = 42;
  tick(state, 8);
  assert.ok(ops.condition < 42);
  assert.equal(ops.manager.spent, 0);
  assert.ok(ops.leases[0]);
  operateTower(state, 'library', 'policy', 60);
  tick(state, 1);
  assert.ok(ops.condition > 65);
  assert.ok(ops.manager.spent > 0);
  operateTower(state, 'library', 'fire');
  assert.equal(ledger(state).operating, before);
});

test('Alpha 0.2 saves retain operating towers, utilities, and an existing metro permit', () => {
  const previous = newSandbox();
  previous.version = 2;
  delete previous.progress;
  previous.holdings.seaholm = { footprint: 'standard', floors: ['apartments','offices'], power: 3, water: 3, lift: 1 };
  previous.stations.seaholm = { levels: { 1: { platform: { axis: 'x', line: null } } }, lines: [], parking: true };
  const state = loadSandbox(JSON.stringify(previous));
  assert.equal(state.version, 3);
  assert.equal(state.progress.lead, 'seaholm');
  assert.equal(state.progress.metro, true);
  assert.equal(towerUse(state, 'seaholm').open, 2);
  assert.ok(towerUse(state, 'seaholm').jobs > 0);
  assert.equal(state.stations.seaholm.parking, true);
  updateProgress(state);
  assert.equal(state.progress.metro, true);
  assert.deepEqual(loadSandbox(JSON.stringify(state)), state);
});
