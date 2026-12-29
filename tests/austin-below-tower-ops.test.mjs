import assert from 'node:assert/strict';
import test from 'node:test';
import { CELL_M, FLOOR_Z, FOOTPRINTS, LOT, MONTH_SECONDS, Z_PER_M } from '../austin-below/districts.mjs';
import { heightLimit } from '../austin-below/city.mjs';
import { LOANS, repay } from '../austin-below/finance.mjs';
import { finish } from './austin-below-helpers.mjs';
import { SAVE_VERSION, borrowLoan, buildOnLot, ledger, loadSandbox, newSandbox, quoteBuild, tickSandbox, towerUse, updateProgress } from '../austin-below/sandbox.mjs';
import { TENANTS, TERM, needScores, offers, starsFor, towerFacts } from '../austin-below/tenants.mjs';
import { MANAGER, PORTFOLIO_LEASES, leaseCount, operateTower, settleTowerMonth } from '../austin-below/tower-ops.mjs';
import { eachUnit, mainKind, unitAt } from '../austin-below/units.mjs';

// The map's blocks are real and most have buildings on them. To keep the money checks simple, a bought
// block in these tests comes cleared, so the checks below stay about what they test.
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
  const state = newSandbox();
  state.cash = 1e7;
  compactTower(state, 'seaholm', ['apartments', 'offices', 'retail', 'apartments', 'offices', 'apartments', 'offices', 'retail']);
  assert.equal(PORTFOLIO_LEASES, 8);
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
  tick(state, 10);
  const signed = leaseCount(state.holdings.seaholm);
  assert.ok(signed > 1 && signed <= 2 + 10 / MANAGER.leaseDelay, `the manager signs one empty unit at a time (${signed})`);
  leaseAll(state, 'seaholm');
  tick(state, 1);
  assert.equal(leaseCount(state.holdings.seaholm), 16);
  assert.equal(state.progress.portfolio, true);
  build(state, 'congress', 'tower', 'compact');

  build(state, 'seaholm', 'floor', 'offices');
  build(state, 'seaholm', 'floor', 'apartments');
  assert.match(operateTower(state, 'seaholm', 'lease', { floor: 8, unit: 0 }).reason, /construction/);
  finish(state, 'seaholm');
  assert.match(operateTower(state, 'seaholm', 'lease', { floor: 8, unit: 0 }).reason, /coverage/);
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
  assert.ok(unitAt(state.holdings.library, { floor: 0, unit: 0 }).tenant);
  operateTower(state, 'library', 'policy', MANAGER.budgets[1]);
  tick(state, 1);
  assert.ok(ops.condition > 65);
  assert.ok(ops.manager.spent > 0);
  operateTower(state, 'library', 'fire');
  assert.equal(ledger(state).operating, before);
});

test('tenants weigh their unit: noisy neighbours, elevator queues and transit move happiness and rent', () => {
  const state = newSandbox();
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

test('loans come in sizes the bank underwrites; three months below zero means foreclosure and the game stops', () => {
  const state = newSandbox();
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

test('every sixth month an inspection fines a run-down tower; three fails close that tower, not the company', () => {
  const state = newSandbox();
  compactTower(state, 'seaholm', ['apartments']);
  state.cash = 1e7;
  const ops = state.holdings.seaholm.operations;
  for (let n = 1; n <= 3; n++) {
    ops.condition = 20;
    tick(state, MONTH_SECONDS * 6);
    assert.equal(ops.fails, n);
  }
  assert.equal(ops.closed, true);
  assert.equal(state.over, null);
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
  // Each old floor is now the three real storeys that hold the same floor area, each a row of units.
  assert.deepEqual(state.holdings.seaholm.floors.map(floor => [...new Set(floor.units.map(item => TENANTS[item.tenant.type].kind))]),
    [['apartments'], ['apartments'], ['apartments'], ['offices'], ['offices'], ['offices']]);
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
  const floors = loaded.holdings.library.floors;
  assert.equal(floors.length, 5);
  assert.ok(floors[0].units.every(item => TENANTS[item.tenant.type].kind === 'retail'));
  assert.ok(floors.at(-1).units.every(item => item.tenant === null));
  assert.equal(loaded.holdings.library.operations.condition, 90);
});

test('player towers are on the real buildings\' scale: 3.7 m storeys, real plates and real floor counts', () => {
  assert.ok(Math.abs(FLOOR_Z - 3.7 * Z_PER_M) < 1e-9, 'a storey is drawn as tall as a real building\'s level');
  assert.deepEqual(Object.values(FOOTPRINTS).map(type => type.floors), [12, 25, 30, 45, 72]);
  for (const type of Object.values(FOOTPRINTS)) {
    assert.ok(type.side >= 25 && type.side <= 50, `${type.name} plate ${type.side} m across`);
    assert.ok(Math.abs(type.size * CELL_M - type.side) < 1e-9);
    assert.ok(Math.abs(type.capacity / type.scale - 29) < .5, 'people per floor follow its area');
    const slot = type.side / type.slots;
    assert.ok(slot >= 3 && slot <= 4.2, `${type.name}: a unit slot is ${slot.toFixed(1)} m of facade`);
  }
  // A 20-floor tower stands as tall as a real 20-floor building (data/build.py: 3.7 m a level).
  assert.equal(Math.round(20 * FLOOR_Z), Math.round(20 * 3.7 * Z_PER_M));
});

test('real-price version 8 saves rebuild each tower in real storeys of units, with its tenants, services and books', () => {
  const old = newSandbox();
  old.cash = 1e7;
  build(old, 'seaholm', 'parcel');
  build(old, 'seaholm', 'tower', 'standard');
  const tower = old.holdings.seaholm;
  tower.floors = ['retail', 'offices', 'offices', 'offices', 'apartments', 'apartments', 'condos', 'condos'];
  tower.operations.leases = tower.floors.map(floor => floor === 'condos' ? null : { type: floor === 'offices' ? 'studio' : floor === 'retail' ? 'cafe' : 'singles', mood: .7, months: 2, low: 0 });
  // That line of saves kept land and the tower's cost apart, and borrowed on a line of credit.
  Object.assign(tower, { power: 9, water: 9, lift: 3, land: 90000, built: 172000 });
  for (const key of ['basis', 'ready', 'work', 'garage']) delete tower[key];
  delete old.loans;
  old.debt = 500000;
  old.version = 8;
  const state = loadSandbox(JSON.stringify(old));
  const moved = state.holdings.seaholm;
  assert.equal(state.version, SAVE_VERSION);
  assert.equal(moved.floors.length, 25);
  assert.deepEqual([...new Set(moved.floors.map(mainKind))], ['retail', 'offices', 'apartments', 'condos']);
  assert.equal(moved.floors.filter(floor => mainKind(floor) === 'offices').length, 9);
  assert.equal(moved.floors.filter(floor => floor.units.some(item => item.tenant)).length, 19);
  assert.notEqual(moved.floors[1].units[0].tenant, moved.floors[2].units[0].tenant, 'each storey has its own tenants');
  assert.equal(towerUse(state, 'seaholm').open, 25, 'the services that covered the tower still do');
  assert.equal(moved.built, 25, 'every storey is finished');
  assert.equal(moved.basis, 262000, 'the books keep what the land and tower cost');
  assert.deepEqual(state.loans.map(loan => [loan.balance, loan.amort]), [[500000, 360]], 'the line of credit is a 30-year loan');
  assert.ok(moved.floors.length <= heightLimit(state, 'seaholm'));
  assert.deepEqual(loadSandbox(JSON.stringify(state)), state);
});

test('1.0 saves: one-use floors become real storeys of units with their tenant, and parking floors become garage levels', () => {
  const old = newSandbox();
  old.version = 7;
  delete old.loans;
  old.cash = 2000;
  old.debt = 6000;
  old.holdings.seaholm = { footprint: 'wide', floors: ['parking', 'retail', 'offices', 'parking'], power: 6, water: 6, lift: 2,
    operations: { leases: [null, { type: 'cafe', mood: .7, months: 3, low: 0 }, { type: 'tech', mood: .8, months: 5, low: 0 }, null],
      manager: { budget: 80, spent: 0, leaseClock: 0 }, condition: 80, queue: 0, wait: 0, visitors: 0, elevator: 0, clock: 0, stars: 4, fails: 0 } };
  const state = loadSandbox(JSON.stringify(old));
  const tower = state.holdings.seaholm;
  assert.equal(state.cash, 60000, 'money is in today\'s dollars');
  assert.deepEqual(state.loans.map(loan => [loan.balance, loan.amort]), [[180000, 360]]);
  assert.equal(tower.operations.manager.budget, MANAGER.budgets[1]);
  // Four old floors are ten real storeys: three of them garage levels, the rest units.
  assert.equal(tower.garage, 3);
  assert.equal(tower.operations.leases, undefined);
  const kinds = tower.floors.map(mainKind);
  assert.deepEqual(kinds, ['retail', 'retail', 'offices', 'offices', 'offices', null, null]);
  assert.ok(tower.floors[0].units.every(item => item.type === 'retail' && item.tenant.type === 'cafe' && item.tenant.months === 3));
  assert.ok(tower.floors[2].units.every(item => item.w >= 5 && item.tenant.type === 'tech'), 'a headquarters keeps an office it fits in');
  assert.equal(tower.floors[2].units.reduce((sum, item) => sum + item.w, 0), FOOTPRINTS.wide.slots);
  assert.equal(tower.built, tower.floors.length);
  assert.ok(tower.basis > LOT.seaholm.parcels.reduce((sum, parcel) => sum + parcel.land, 0) + FOOTPRINTS.wide.price);
  assert.ok(towerUse(state, 'seaholm').rent > 0);
});

test('interiors saves (version 8 with units and bank loans) move to today\'s dollars and real storeys', () => {
  const old = newSandbox();
  old.cash = 1e7;
  build(old, 'seaholm', 'parcel');
  build(old, 'seaholm', 'tower', 'standard');
  const tower = old.holdings.seaholm;
  // Eight floors of the old scale: shops, then offices and flats with a tenant in each unit.
  tower.floors = ['retail', 'offices', 'offices', 'apartments', 'apartments', 'apartments', 'apartments', 'apartments'].map(type => ({
    units: type === 'offices' ? [{ type, at: 0, w: 5, tenant: { type: 'studio', mood: .7, months: 2, low: 0 } }, { type, at: 5, w: 5, tenant: null }]
      : [{ type, at: 0, w: 3, tenant: { type: type === 'retail' ? 'cafe' : 'singles', mood: .7, months: 2, low: 0 } }, { type, at: 3, w: 2, tenant: null },
        { type, at: 5, w: 3, tenant: null }, { type, at: 8, w: 2, tenant: null }],
  }));
  Object.assign(tower, { power: 9, water: 9, lift: 3, garage: 1, built: 6, ready: 0, work: 0, basis: 60000 });
  old.cash = 20000;
  old.loans = [{ id: 'loan-1-build', kind: 'build', balance: 15000, taken: 1, due: 49, amort: 0 }];
  old.debt = 15000;
  old.version = 8;
  const state = loadSandbox(JSON.stringify(old));
  const moved = state.holdings.seaholm;
  assert.equal(state.version, SAVE_VERSION);
  assert.equal(state.cash, 200000);
  assert.equal(state.debt, 150000);
  assert.equal(state.loans[0].balance, 150000);
  assert.equal(moved.floors.length, 25);
  assert.equal(moved.built, 19, 'floors still going up keep going up');
  assert.equal(moved.garage, 1);
  assert.equal(moved.floors[0].units[0].tenant.type, 'cafe');
  assert.notEqual(moved.floors[3].units[0], moved.floors[4].units[0], 'each storey has its own units');
  assert.equal(moved.floors[3].units.reduce((sum, item) => sum + item.w, 0), FOOTPRINTS.standard.slots);
  assert.ok(moved.basis > 60000, 'the books are at today\'s prices');
  assert.deepEqual(loadSandbox(JSON.stringify(state)), state);
});
