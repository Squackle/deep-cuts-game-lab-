import assert from 'node:assert/strict';
import test from 'node:test';
import { MONTH_SECONDS } from '../austin-below/districts.mjs';
import { LOANS, repay } from '../austin-below/finance.mjs';
import { finish } from './austin-below-helpers.mjs';
import { borrowLoan, buildOnLot, ledger, loadSandbox, newSandbox, quoteBuild, tickSandbox, towerUse, updateProgress } from '../austin-below/sandbox.mjs';
import { TENANTS, TERM, needScores, offers, starsFor, towerFacts } from '../austin-below/tenants.mjs';
import { MANAGER, leaseCount, operateTower, settleTowerMonth } from '../austin-below/tower-ops.mjs';
import { eachUnit, unitAt } from '../austin-below/units.mjs';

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

function leaseAll(state, id) {
  for (const { floor, unit, item } of eachUnit(state.holdings[id])) if (!item.tenant) operateTower(state, id, 'lease', { floor, unit });
}

function compactTower(state, id, floors) {
  build(state, id, 'parcel');
  build(state, id, 'tower', 'compact');
  for (const floor of floors) build(state, id, 'floor', floor);
  finish(state, id);
}

test('pick a tenant, grow a tower, then earn a portfolio and, at month end, the metro permit', () => {
  const state = newSandbox({ equity: 999999 });
  state.cash = 200000;
  compactTower(state, 'seaholm', ['apartments', 'offices', 'retail']);
  assert.match(quoteBuild(state, 'seaholm', 'entrance').reason, /Metro permit/);
  build(state, 'congress', 'parcel');
  assert.match(quoteBuild(state, 'congress', 'tower', 'compact').reason, /first tower/);
  assert.equal(towerUse(state, 'seaholm').homes, 0, 'building a floor does not sign a lease');

  const flat = { floor: 0, unit: 0 };
  const choices = offers(state, 'seaholm', flat);
  assert.equal(choices.length, 3);
  assert.ok(choices.every(offer => TENANTS[offer.type].kind === 'apartments' && offer.rent > 0));
  const pick = choices.at(-1);
  assert.equal(operateTower(state, 'seaholm', 'lease', { ...flat, type: pick.type }).ok, true);
  assert.equal(unitAt(state.holdings.seaholm, flat).tenant.type, pick.type);
  assert.match(operateTower(state, 'seaholm', 'lease', { ...flat, type: pick.type }).reason, /already leased/);
  assert.ok(towerUse(state, 'seaholm').homes > 0);

  const before = state.cash;
  assert.equal(operateTower(state, 'seaholm', 'hire').ok, true);
  assert.equal(state.cash, before - MANAGER.hire);
  tick(state, 20);
  assert.equal(leaseCount(state.holdings.seaholm), 3, 'the manager signs the best offer for one empty unit at a time');
  leaseAll(state, 'seaholm');
  tick(state, 1);
  assert.equal(leaseCount(state.holdings.seaholm), 6);
  assert.equal(state.progress.portfolio, true);
  build(state, 'congress', 'tower', 'compact');

  build(state, 'seaholm', 'floor', 'offices');
  build(state, 'seaholm', 'floor', 'apartments');
  assert.match(operateTower(state, 'seaholm', 'lease', { floor: 3, unit: 0 }).reason, /construction/);
  finish(state, 'seaholm');
  assert.match(operateTower(state, 'seaholm', 'lease', { floor: 3, unit: 0 }).reason, /coverage/);
  for (const type of ['water', 'power', 'lift']) build(state, 'seaholm', type);
  leaseAll(state, 'seaholm');
  tick(state, 10);
  assert.equal(leaseCount(state.holdings.seaholm), eachUnit(state.holdings.seaholm).length);
  assert.equal(state.holdings.seaholm.operations.stars, 2);
  assert.equal(state.progress.metro, false, 'the permit waits for the monthly settlement');
  tick(state, MONTH_SECONDS);
  assert.equal(state.progress.metro, true);
  build(state, 'congress', 'entrance');
});

test('managers bill payroll, lease their own tower, and repair only within their assigned budget', () => {
  const state = newSandbox({ equity: 999999 });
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
  assert.ok(unitAt(state.holdings.library, { floor: 0, unit: 0 }).tenant);
  operateTower(state, 'library', 'policy', MANAGER.budgets[1]);
  tick(state, 1);
  assert.ok(ops.condition > 65);
  assert.ok(ops.manager.spent > 0);
  operateTower(state, 'library', 'fire');
  assert.equal(ledger(state).operating, before);
});

test('tenants weigh their unit: noisy neighbours, elevator queues and transit move happiness and rent', () => {
  const state = newSandbox({ equity: 999999 });
  compactTower(state, 'seaholm', ['retail', 'apartments', 'apartments']);
  const at = floor => ({ floor, unit: 0 });
  const [, overShop, quietFloor] = [0, 1, 2].map(i => needScores(state, 'seaholm', at(i)));
  assert.ok(overShop[1] < quietFloor[1], 'a flat over a shop is noisier');
  assert.ok(quietFloor[2] > overShop[2], 'higher floors have a better view');
  const ops = state.holdings.seaholm.operations;
  const calm = needScores(state, 'seaholm', at(2))[0];
  ops.wait = 40;
  assert.ok(needScores(state, 'seaholm', at(2))[0] < calm, 'a long elevator queue lowers the score');
  ops.wait = 0;
  const bus = needScores(state, 'seaholm', at(2))[4];
  state.stations.library = { levels: {}, lines: [0], parking: false };
  assert.ok(needScores(state, 'seaholm', at(2))[4] > bus, 'a metro line two blocks away helps');
  delete state.stations.library;

  // A mixed floor: a kiosk right beside a flat is noisier than the flat across the core.
  build(state, 'seaholm', 'floor', null);
  build(state, 'seaholm', 'unit', { floor: 3, type: 'retail', w: 2 });
  build(state, 'seaholm', 'unit', { floor: 3, type: 'apartments', w: 2 });
  build(state, 'seaholm', 'unit', { floor: 3, type: 'apartments', w: 4 });
  const mixed = state.holdings.seaholm.floors[3].units;
  assert.deepEqual(mixed.map(item => [item.type, item.at, item.w]), [['retail', 0, 2], ['apartments', 2, 2], ['apartments', 4, 4]]);
  assert.ok(needScores(state, 'seaholm', { floor: 3, unit: 1 })[1] < needScores(state, 'seaholm', { floor: 3, unit: 2 })[1]);
  assert.match(quoteBuild(state, 'seaholm', 'unit', { floor: 3, type: 'offices', w: 3 }).reason, /No room/);

  const unit = at(2);
  operateTower(state, 'seaholm', 'lease', { ...unit, type: 'students' });
  const tenant = unitAt(state.holdings.seaholm, unit).tenant;
  const happy = towerUse(state, 'seaholm').rent;
  tenant.mood = .1;
  assert.ok(towerUse(state, 'seaholm').rent < happy, 'unhappy tenants pay less');
  const news = [];
  settleTowerMonth(state, 'seaholm', 1, news);
  assert.ok(unitAt(state.holdings.seaholm, unit).tenant, 'one bad month is forgiven');
  tenant.mood = .1;
  settleTowerMonth(state, 'seaholm', 2, news);
  assert.equal(unitAt(state.holdings.seaholm, unit).tenant, null, 'two bad months in a row break the lease');
  assert.match(news[0].text, /Students broke their lease/);

  const other = at(1);
  operateTower(state, 'seaholm', 'lease', { ...other, type: offers(state, 'seaholm', other)[0].type });
  const renewing = unitAt(state.holdings.seaholm, other).tenant;
  Object.assign(renewing, { months: TERM - 1, mood: .7 });
  settleTowerMonth(state, 'seaholm', 3, news);
  assert.equal(renewing.months, 0, 'a happy tenant renews');
  Object.assign(renewing, { months: TERM - 1, mood: .4 });
  settleTowerMonth(state, 'seaholm', 4, news);
  assert.equal(unitAt(state.holdings.seaholm, other).tenant, null, 'an unhappy tenant leaves when the lease ends');
});

test('wide units take the tenants who need the room; removing a unit frees its slots', () => {
  const state = newSandbox();
  compactTower(state, 'seaholm', [null]);
  build(state, 'seaholm', 'unit', { floor: 0, type: 'apartments', w: 2 });
  state.holdings.seaholm.operations.stars = 3;
  const small = offers(state, 'seaholm', { floor: 0, unit: 0 }).map(offer => offer.type);
  assert.ok(!small.includes('luxury') && !small.includes('families'), 'a studio is too small for families');
  build(state, 'seaholm', 'unit', { floor: 0, type: 'apartments', w: 4 });
  const types = new Set();
  for (let month = 1; month < 6; month++) {
    state.month = month;
    for (const offer of offers(state, 'seaholm', { floor: 0, unit: 1 })) types.add(offer.type);
  }
  assert.ok(types.has('luxury'), 'a big flat can go to luxury tenants');
  build(state, 'seaholm', 'clear', { floor: 0, unit: 0 });
  assert.equal(state.holdings.seaholm.floors[0].units.length, 1);
  assert.equal(quoteBuild(state, 'seaholm', 'unit', { floor: 0, type: 'retail', w: 2 }).reason, '');
});

test('stars need occupancy, happiness and, from 4★, a nearby metro; they unlock taller footprints', () => {
  const facts = { floors: 11, occupancy: .9, mood: .7, retail: true, manager: true, transit: false, condition: 90, leased: 10 };
  assert.equal(starsFor(facts, 'wide'), 3);
  assert.equal(starsFor({ ...facts, transit: true }, 'wide'), 4);
  assert.equal(starsFor({ ...facts, transit: true }, 'standard'), 3, 'a standard tower tops out at 3★');
  assert.equal(starsFor({ ...facts, retail: false }, 'wide'), 2);

  const state = newSandbox({ equity: 999999 });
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

test('loans come in sizes the bank underwrites; three months below zero means foreclosure and the game stops', () => {
  const state = newSandbox({ equity: 999999 });
  assert.equal(state.debt, 0, 'a new company starts on investors\' cash');
  assert.match(borrowLoan(state, 'small').reason, /what you own/, 'nothing to lend against yet');
  compactTower(state, 'seaholm', ['apartments', 'apartments']);
  assert.equal(borrowLoan(state, 'small').ok, true);
  assert.equal(state.debt, LOANS.small.amount);
  assert.match(borrowLoan(state, 'mortgage').reason, /85% leased/);
  assert.match(borrowLoan(state, 'bond').reason, /credit/);
  assert.equal(repay(state, state.loans[0].id).ok, true);
  assert.equal(state.debt, 0);

  const credit = state.finance.credit;
  state.cash = -1000;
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
  const state = newSandbox({ equity: 999999 });
  compactTower(state, 'seaholm', ['apartments']);
  state.cash = 99999;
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
  assert.equal(state.version, 8);
  assert.equal(state.progress.lead, 'seaholm');
  assert.equal(state.progress.metro, true);
  assert.deepEqual(state.holdings.seaholm.floors.map(floor => [...new Set(floor.units.map(item => TENANTS[item.tenant.type].kind))]), [['apartments'], ['offices']]);
  assert.equal(state.finance.credit, 60);
  assert.equal(towerUse(state, 'seaholm').open, 2);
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
  const [shops, homes] = loaded.holdings.library.floors;
  assert.ok(shops.units.every(item => TENANTS[item.tenant.type].kind === 'retail'));
  assert.ok(homes.units.every(item => item.tenant === null));
  assert.equal(loaded.holdings.library.operations.condition, 90);
});

test('1.0 saves: one-use floors become rows of units with their tenant, and parking floors become garage levels', () => {
  const old = newSandbox();
  old.version = 7;
  old.holdings.seaholm = { footprint: 'wide', floors: ['parking', 'retail', 'offices', 'parking'], power: 6, water: 6, lift: 2,
    operations: { leases: [null, { type: 'cafe', mood: .7, months: 3, low: 0 }, { type: 'tech', mood: .8, months: 5, low: 0 }, null],
      manager: null, condition: 80, queue: 0, wait: 0, visitors: 0, elevator: 0, clock: 0, stars: 4, fails: 0 } };
  const state = loadSandbox(JSON.stringify(old));
  const tower = state.holdings.seaholm;
  assert.equal(tower.garage, 2);
  assert.equal(tower.floors.length, 2);
  assert.equal(tower.operations.leases, undefined);
  assert.ok(tower.floors[0].units.every(item => item.type === 'retail' && item.tenant.type === 'cafe' && item.tenant.months === 3));
  assert.ok(tower.floors[1].units.every(item => item.w >= 5 && item.tenant.type === 'tech'), 'a headquarters keeps an office it fits in');
  assert.equal(tower.floors[1].units.reduce((sum, item) => sum + item.w, 0), 14);
  assert.ok(towerUse(state, 'seaholm').rent > 0);
});
