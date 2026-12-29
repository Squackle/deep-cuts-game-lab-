import assert from 'node:assert/strict';
import test from 'node:test';
import { CELL_M, FLOOR_Z, FOOTPRINTS, MONTH_SECONDS, Z_PER_M } from '../austin-below/districts.mjs';
import { heightLimit } from '../austin-below/city.mjs';
import { LOAN, STEP, borrow, creditLimit, quoteBorrow, repay } from '../austin-below/finance.mjs';
import { SAVE_VERSION, buildOnLot, ledger, loadSandbox, newSandbox, quoteBuild, tickSandbox, towerUse, updateProgress } from '../austin-below/sandbox.mjs';
import { TENANTS, TERM, needScores, offers, starsFor, towerFacts } from '../austin-below/tenants.mjs';
import { MANAGER, PORTFOLIO_LEASES, leaseCount, operateTower, settleTowerMonth } from '../austin-below/tower-ops.mjs';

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

function compactTower(state, id, floors) {
  build(state, id, 'parcel');
  build(state, id, 'tower', 'compact');
  for (const floor of floors) build(state, id, 'floor', floor);
}

test('pick a tenant, grow a tower, then earn a portfolio and, at month end, the metro permit', () => {
  const state = newSandbox();
  state.cash = 1e7;
  compactTower(state, 'seaholm', ['apartments', 'offices', 'retail', 'apartments', 'offices', 'apartments', 'offices', 'retail']);
  assert.equal(PORTFOLIO_LEASES, 8);
  assert.match(quoteBuild(state, 'seaholm', 'entrance').reason, /Metro permit/);
  build(state, 'congress', 'parcel');
  assert.match(quoteBuild(state, 'congress', 'tower', 'compact').reason, /first tower/);
  assert.equal(towerUse(state, 'seaholm').homes, 0, 'building a floor does not sign a lease');

  const choices = offers(state, 'seaholm', 0);
  assert.equal(choices.length, 3);
  assert.ok(choices.every(offer => TENANTS[offer.type].kind === 'apartments' && offer.rent > 0));
  const pick = choices.at(-1);
  assert.equal(operateTower(state, 'seaholm', 'lease', { floor: 0, type: pick.type }).ok, true);
  assert.equal(state.holdings.seaholm.operations.leases[0].type, pick.type);
  assert.match(operateTower(state, 'seaholm', 'lease', { floor: 0, type: pick.type }).reason, /already leased/);
  assert.ok(towerUse(state, 'seaholm').homes > 0);

  const before = state.cash;
  assert.equal(operateTower(state, 'seaholm', 'hire').ok, true);
  assert.equal(state.cash, before - MANAGER.hire);
  tick(state, 25);
  assert.equal(leaseCount(state.holdings.seaholm), 8, 'the manager signs the best offer for each empty floor');
  assert.equal(state.progress.portfolio, true);
  build(state, 'congress', 'tower', 'compact');

  build(state, 'seaholm', 'floor', 'offices');
  build(state, 'seaholm', 'floor', 'apartments');
  assert.match(operateTower(state, 'seaholm', 'lease', 8).reason, /coverage/);
  for (const type of ['water', 'power', 'lift']) build(state, 'seaholm', type);
  tick(state, 10);
  assert.equal(leaseCount(state.holdings.seaholm), 10);
  assert.equal(state.holdings.seaholm.operations.stars, 2);
  assert.equal(state.progress.metro, false, 'the permit waits for the monthly settlement');
  tick(state, MONTH_SECONDS);
  assert.equal(state.progress.metro, true);
  build(state, 'congress', 'entrance');
});

test('managers bill payroll, lease their own tower, and repair only within their assigned budget', () => {
  const state = newSandbox();
  compactTower(state, 'library', ['offices', 'retail']);
  const before = ledger(state).operating;
  operateTower(state, 'library', 'hire');
  assert.equal(ledger(state).operating, before + MANAGER.wage);
  const ops = state.holdings.library.operations;
  operateTower(state, 'library', 'policy', 0);
  ops.condition = 42;
  tick(state, 9);
  assert.ok(ops.condition < 42);
  assert.equal(ops.manager.spent, 0);
  assert.ok(ops.leases[0]);
  operateTower(state, 'library', 'policy', MANAGER.budgets[1]);
  tick(state, 1);
  assert.ok(ops.condition > 65);
  assert.ok(ops.manager.spent > 0);
  operateTower(state, 'library', 'fire');
  assert.equal(ledger(state).operating, before);
});

test('tenants weigh their floor: noisy neighbours, elevator queues and transit move happiness and rent', () => {
  const state = newSandbox();
  compactTower(state, 'seaholm', ['retail', 'apartments', 'apartments']);
  const [, nextToShop, quietFloor] = [0, 1, 2].map(i => needScores(state, 'seaholm', i));
  assert.ok(nextToShop[1] < quietFloor[1], 'an apartment over a shop is noisier');
  assert.ok(quietFloor[2] > nextToShop[2], 'higher floors have a better view');
  const ops = state.holdings.seaholm.operations;
  const calm = needScores(state, 'seaholm', 2)[0];
  ops.wait = 40;
  assert.ok(needScores(state, 'seaholm', 2)[0] < calm, 'a long elevator queue lowers the score');
  ops.wait = 0;
  const bus = needScores(state, 'seaholm', 2)[4];
  state.stations.library = { levels: {}, lines: [0], parking: false };
  assert.ok(needScores(state, 'seaholm', 2)[4] > bus, 'a metro line two blocks away helps');
  delete state.stations.library;

  operateTower(state, 'seaholm', 'lease', { floor: 2, type: 'students' });
  const tenant = ops.leases[2];
  const happy = towerUse(state, 'seaholm').rent;
  tenant.mood = .1;
  assert.ok(towerUse(state, 'seaholm').rent < happy, 'unhappy tenants pay less');
  const news = [];
  settleTowerMonth(state, 'seaholm', 1, news);
  assert.ok(ops.leases[2], 'one bad month is forgiven');
  tenant.mood = .1;
  settleTowerMonth(state, 'seaholm', 2, news);
  assert.equal(ops.leases[2], null, 'two bad months in a row break the lease');
  assert.match(news[0].text, /Students broke their lease/);

  operateTower(state, 'seaholm', 'lease', { floor: 1, type: offers(state, 'seaholm', 1)[0].type });
  Object.assign(ops.leases[1], { months: TERM - 1, mood: .7 });
  settleTowerMonth(state, 'seaholm', 3, news);
  assert.equal(ops.leases[1].months, 0, 'a happy tenant renews');
  Object.assign(ops.leases[1], { months: TERM - 1, mood: .4 });
  settleTowerMonth(state, 'seaholm', 4, news);
  assert.equal(ops.leases[1], null, 'an unhappy tenant leaves when the lease ends');
});

test('stars need occupancy, happiness and, from 4★, a nearby metro; they unlock taller footprints', () => {
  const facts = { floors: 30, occupancy: .9, mood: .7, retail: true, manager: true, transit: false, condition: 90, leased: 27 };
  assert.equal(starsFor(facts, 'wide'), 3);
  assert.equal(starsFor({ ...facts, transit: true }, 'wide'), 4);
  assert.equal(starsFor({ ...facts, transit: true }, 'standard'), 3, 'a standard tower tops out at 3★');
  assert.equal(starsFor({ ...facts, retail: false }, 'wide'), 2);

  const state = newSandbox();
  state.cash = 1e7;
  state.progress.portfolio = true;
  compactTower(state, 'seaholm', ['apartments']);
  build(state, 'library', 'parcel');
  assert.match(quoteBuild(state, 'library', 'tower', 'tall').reason, /3★/);
  state.holdings.seaholm.operations.stars = 3;
  assert.equal(quoteBuild(state, 'library', 'tower', 'tall').reason, '');
  assert.match(quoteBuild(state, 'library', 'tower', 'supertall').reason, /4★/);
  assert.deepEqual(Object.keys(towerFacts(state, 'seaholm')).sort(),
    ['condition', 'floors', 'leased', 'manager', 'mood', 'occupancy', 'retail', 'transit']);
});

test('credit grows with rent; three months below zero means foreclosure and the game stops', () => {
  const state = newSandbox();
  assert.equal(state.debt, LOAN);
  assert.match(quoteBorrow(state, 0).reason, /Earn more rent/);
  assert.ok(creditLimit(state, 10000) > LOAN);
  assert.equal(borrow(state, 10000).ok, true);
  assert.equal(state.debt, LOAN + STEP);
  assert.equal(repay(state).ok, true);
  assert.equal(state.debt, LOAN);

  const credit = state.finance.credit;
  state.cash = -10000;
  tick(state, MONTH_SECONDS + .5);
  assert.equal(state.finance.missed, 1);
  assert.ok(state.finance.credit < credit);
  assert.ok(state.news.some(item => /Payment missed/.test(item.text)));
  tick(state, MONTH_SECONDS * 2);
  assert.deepEqual(state.over, { month: 3, reason: 'foreclosure' });
  const age = state.age;
  tick(state, 5);
  assert.equal(state.age, age, 'a foreclosed company stops');
  assert.equal(state.finance.history.length, 3);
});

test('every sixth month an inspection fines a run-down tower; three fails close the company', () => {
  const state = newSandbox();
  compactTower(state, 'seaholm', ['apartments']);
  state.cash = 1e7;
  const ops = state.holdings.seaholm.operations;
  for (let n = 1; n <= 3; n++) {
    ops.condition = 20;
    tick(state, MONTH_SECONDS * 6);
    assert.equal(ops.fails, n);
  }
  assert.equal(state.over.reason, 'inspections');
});

test('Alpha 0.2 and 0.3 saves keep their towers, and each old lease becomes a tenant', () => {
  const previous = newSandbox();
  previous.version = 2;
  delete previous.progress;
  delete previous.finance;
  previous.holdings.seaholm = { footprint: 'standard', floors: ['apartments', 'offices'], power: 3, water: 3, lift: 1 };
  previous.stations.seaholm = { levels: { 1: { platform: { axis: 'x', line: null } } }, lines: [], parking: true };
  const state = loadSandbox(JSON.stringify(previous));
  assert.equal(state.version, SAVE_VERSION);
  assert.equal(state.progress.lead, 'seaholm');
  assert.equal(state.progress.metro, true);
  // Each old floor is now the three real storeys that hold the same floor area.
  assert.deepEqual(state.holdings.seaholm.operations.leases.map(tenant => TENANTS[tenant.type].kind),
    ['apartments', 'apartments', 'apartments', 'offices', 'offices', 'offices']);
  assert.equal(state.finance.credit, 60);
  assert.equal(towerUse(state, 'seaholm').open, 6);
  assert.ok(towerUse(state, 'seaholm').jobs > 0);
  assert.equal(state.stations.seaholm.parking, true);
  updateProgress(state);
  assert.equal(state.progress.metro, true);
  assert.deepEqual(loadSandbox(JSON.stringify(state)), state);

  const alpha3 = newSandbox();
  alpha3.version = 3;
  delete alpha3.finance;
  alpha3.holdings.library = { footprint: 'compact', floors: ['retail', 'apartments'], power: 3, water: 3, lift: 1,
    operations: { leases: [true, false], manager: null, condition: 90, queue: 2, visitors: 0, elevator: 0, clock: 0 } };
  const loaded = loadSandbox(JSON.stringify(alpha3));
  assert.equal(TENANTS[loaded.holdings.library.operations.leases[0].type].kind, 'retail');
  assert.equal(loaded.holdings.library.floors.length, 5);
  assert.equal(loaded.holdings.library.operations.leases.at(-1), null);
  assert.equal(loaded.holdings.library.operations.condition, 90);
});

test('player towers are on the real buildings\' scale: 3.7 m storeys, real plates and real floor counts', () => {
  assert.ok(Math.abs(FLOOR_Z - 3.7 * Z_PER_M) < 1e-9, 'a storey is drawn as tall as a real building\'s level');
  assert.deepEqual(Object.values(FOOTPRINTS).map(type => type.floors), [12, 25, 30, 45, 72]);
  for (const type of Object.values(FOOTPRINTS)) {
    assert.ok(type.side >= 25 && type.side <= 50, `${type.name} plate ${type.side} m across`);
    assert.ok(Math.abs(type.size * CELL_M - type.side) < 1e-9);
    assert.ok(Math.abs(type.capacity / type.scale - 29) < .5, 'people per floor follow its area');
  }
  // A 20-floor tower stands as tall as a real 20-floor building (data/build.py: 3.7 m a level).
  assert.equal(Math.round(20 * FLOOR_Z), Math.round(20 * 3.7 * Z_PER_M));
});

test('version 8 saves rebuild each tower in real storeys, with its uses, tenants and services', () => {
  const old = newSandbox();
  old.cash = 1e7;
  build(old, 'seaholm', 'parcel');
  build(old, 'seaholm', 'tower', 'standard');
  const tower = old.holdings.seaholm;
  tower.floors = ['retail', 'offices', 'offices', 'offices', 'apartments', 'apartments', 'condos', 'condos'];
  tower.operations.leases = tower.floors.map(floor => floor === 'condos' ? null : { type: floor === 'offices' ? 'studio' : floor === 'retail' ? 'cafe' : 'singles', mood: .7, months: 2, low: 0 });
  Object.assign(tower, { power: 9, water: 9, lift: 3, built: 172000 });
  old.version = 8;
  const state = loadSandbox(JSON.stringify(old));
  const moved = state.holdings.seaholm;
  assert.equal(state.version, SAVE_VERSION);
  assert.equal(moved.floors.length, 25);
  assert.deepEqual([...new Set(moved.floors)], ['retail', 'offices', 'apartments', 'condos']);
  assert.equal(moved.floors.filter(floor => floor === 'offices').length, 9);
  assert.equal(moved.operations.leases.length, 25);
  assert.equal(moved.operations.leases.filter(Boolean).length, 19);
  assert.notEqual(moved.operations.leases[1], moved.operations.leases[2], 'each storey has its own tenant');
  assert.equal(towerUse(state, 'seaholm').open, 25, 'the services that covered the tower still do');
  assert.equal(moved.built, 172000, 'the books keep what it cost');
  assert.ok(moved.floors.length <= heightLimit(state, 'seaholm'));
  assert.deepEqual(loadSandbox(JSON.stringify(state)), state);
});
