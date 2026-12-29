import assert from 'node:assert/strict';
import test from 'node:test';
import { finish } from './austin-below-helpers.mjs';
import { LOT, MONTH_SECONDS, PARCELS, distance } from '../austin-below/districts.mjs';
import { RIVAL_EVERY, demandAt, existingOf, heightLimit, inViewCorridor, landPrice, market, rentTrend, rivalMonth } from '../austin-below/city.mjs';
import { interestRate } from '../austin-below/finance.mjs';
import { buildOnLot, newSandbox, quoteBuild, siteNeedsClearing, tickSandbox, towerUse } from '../austin-below/sandbox.mjs';
import { connectedTowers, needScores } from '../austin-below/tenants.mjs';
import { eachUnit } from '../austin-below/units.mjs';
import { operateTower } from '../austin-below/tower-ops.mjs';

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

test('land near your towers and stations costs more, and lot prices rise with time', () => {
  const state = newSandbox();
  const before = landPrice(state, 'library');
  build(state, 'seaholm', 'parcel');
  build(state, 'seaholm', 'tower', 'compact');
  const nearTower = landPrice(state, 'library');
  assert.ok(nearTower > before);
  state.stations.seaholm = { levels: {}, lines: [0], parking: false };
  assert.ok(landPrice(state, 'library') > nearTower);
  state.month = 60;
  assert.ok(landPrice(state, 'library') > nearTower);
  assert.equal(quoteBuild(state, 'library', 'parcel').price, landPrice(state, 'library'));
});

test('markets and interest rates move on slow cycles', () => {
  const state = newSandbox();
  const levels = Array.from({ length: 96 }, (_, month) => { state.month = month; return market(state, 'offices') / rentTrend(state); });
  assert.ok(Math.max(...levels) > 1.1 && Math.min(...levels) < .9);
  state.month = 24;
  const homes = market(state, 'apartments');
  assert.notEqual(homes.toFixed(3), market(state, 'offices').toFixed(3), 'each kind of floor has its own cycle');
  const rates = Array.from({ length: 120 }, (_, month) => { state.month = month; return interestRate(state); });
  assert.ok(Math.max(...rates) - Math.min(...rates) > .003);
  assert.equal(market(state, 'parking'), 1);
  state.month = 121;
  assert.ok(Math.abs(rentTrend(state) - 1.025 ** 10) < .001, 'rents rise about 2.5% a year under the cycle');
});

test('rivals take free lots near your towers, cut nearby demand, and can be bought out', () => {
  const state = newSandbox();
  state.cash = 99999;
  build(state, 'seaholm', 'parcel');
  build(state, 'seaholm', 'tower', 'compact');
  const news = [];
  state.month = RIVAL_EVERY;
  rivalMonth(state, news);
  const [taken] = Object.keys(state.rivals);
  assert.ok(taken, 'a rival bought a lot');
  assert.match(news[0].text, /rival developer/);
  assert.ok(existingOf(state, taken).rival);
  assert.ok(siteNeedsClearing(state, taken));
  const neighbour = PARCELS.find(lot => lot.id !== taken && distance(lot, LOT[taken]) <= 2);
  assert.ok(demandAt(state, neighbour.id, 0) < LOT[neighbour.id].demand[0], 'a rival tower takes some of the demand next door');
  build(state, taken, 'parcel');
  build(state, taken, 'demolish');
  assert.equal(state.rivals[taken], undefined);
  assert.equal(siteNeedsClearing(state, taken), false);
});

test('Congress Avenue keeps the Capitol view: 8 floors there, and affordable homes add height elsewhere', () => {
  const state = newSandbox();
  state.cash = 99999;
  state.progress.portfolio = true;
  assert.equal(inViewCorridor('congress'), true);
  assert.equal(inViewCorridor('seaholm'), false);
  build(state, 'congress', 'parcel');
  assert.match(quoteBuild(state, 'congress', 'tower', 'wide').reason, /view corridor/);
  build(state, 'congress', 'tower', 'standard');
  assert.equal(heightLimit(state, 'congress'), 8);
  build(state, 'seaholm', 'parcel');
  build(state, 'seaholm', 'tower', 'compact');
  assert.equal(heightLimit(state, 'seaholm'), 5);
  build(state, 'seaholm', 'floor', 'affordable');
  build(state, 'seaholm', 'floor', 'affordable');
  assert.equal(heightLimit(state, 'seaholm'), 7);
});

test('condos sell to buyers, hotels and affordable homes fill themselves, a garage holds cars', () => {
  const state = newSandbox();
  state.cash = 99999;
  build(state, 'seaholm', 'parcel');
  build(state, 'seaholm', 'tower', 'compact');
  build(state, 'seaholm', 'garage');
  build(state, 'seaholm', 'floor', 'condos');
  build(state, 'seaholm', 'floor', 'hotel');
  finish(state, 'seaholm');
  const cash = state.cash;
  tick(state, .2);
  const ops = state.holdings.seaholm.operations;
  const [condos, hotel] = state.holdings.seaholm.floors.map(floor => floor.units);
  assert.equal(state.holdings.seaholm.garage, 1);
  assert.ok(condos.every(item => item.tenant.type === 'owners'));
  assert.ok(hotel.every(item => item.tenant.type === 'guests'));
  assert.match(operateTower(state, 'seaholm', 'lease', { floor: 1, unit: 0 }).reason, /already leased/);
  assert.ok(state.cash > cash + 500, 'the condo sales arrive in cash');
  assert.ok(state.news.some(item => /Condo on floor 1 sold/.test(item.text)));
  assert.ok(ops.cars > 30, 'a garage level adds spaces');
  assert.ok(towerUse(state, 'seaholm').homes > 0);
  condos[0].tenant.months = 30;
  tick(state, MONTH_SECONDS);
  assert.ok(condos[0].tenant, 'owners do not move out at a lease end');
  build(state, 'seaholm', 'garage');
  build(state, 'seaholm', 'garage');
  assert.match(quoteBuild(state, 'seaholm', 'garage').reason, /3 garage levels/);
});

test('drivers outgrow the street in a big tower; parking or a nearby metro restores access', () => {
  const state = newSandbox();
  state.cash = 99999;
  build(state, 'seaholm', 'parcel');
  build(state, 'seaholm', 'tower', 'standard');
  for (const floor of ['offices', 'offices', 'apartments']) build(state, 'seaholm', 'floor', floor);
  for (const type of ['power', 'water', 'lift']) build(state, 'seaholm', type);
  for (const floor of ['offices', 'apartments', 'offices']) build(state, 'seaholm', 'floor', floor);
  finish(state, 'seaholm');
  for (const { floor, unit } of eachUnit(state.holdings.seaholm)) operateTower(state, 'seaholm', 'lease', { floor, unit });
  tick(state, .2);
  const ops = state.holdings.seaholm.operations;
  assert.ok(ops.drivers > ops.cars, `${ops.drivers} drivers for ${ops.cars} spaces`);
  const crowded = ops.access;
  state.stations.seaholm = { levels: {}, lines: [0], parking: false };
  tick(state, .2);
  assert.ok(ops.access > crowded + .3, 'a metro at the tower fixes access');
  assert.equal(needScores(state, 'seaholm', { floor: 0, unit: 0 })[4], ops.access);
});

test('towers on one metro line or a skybridge share their shops', () => {
  const state = newSandbox();
  state.cash = 99999;
  state.progress.portfolio = true;
  for (const id of ['seaholm', 'congress']) {
    build(state, id, 'parcel');
    build(state, id, 'tower', 'compact');
  }
  build(state, 'congress', 'floor', 'retail');
  build(state, 'seaholm', 'floor', 'apartments');
  finish(state, 'congress');
  finish(state, 'seaholm');
  operateTower(state, 'congress', 'lease', { floor: 0, unit: 0 });
  const alone = needScores(state, 'seaholm', { floor: 0, unit: 0 })[3];
  assert.deepEqual(connectedTowers(state, 'seaholm'), []);
  state.stations.seaholm = { levels: {}, lines: [0], parking: false };
  state.stations.congress = { levels: {}, lines: [0], parking: false };
  assert.deepEqual(connectedTowers(state, 'seaholm'), ['congress']);
  assert.ok(needScores(state, 'seaholm', { floor: 0, unit: 0 })[3] > alone);
});
