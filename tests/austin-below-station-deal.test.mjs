import assert from 'node:assert/strict';
import test from 'node:test';
import { LOT, coord } from '../austin-below/districts.mjs';
import { permitMonths } from '../austin-below/construction.mjs';
import { AGENCY, STATION_DEAL, buildOnLot, connectTrack, ledger, newSandbox, partnered, platformKey, quoteBuild, railPath, servicePrice,
  stationGrants, stationSpend, tickSandbox } from '../austin-below/sandbox.mjs';

function build(state, id, what, option) {
  const result = buildOnLot(state, id, what, option);
  assert.equal(result.ok, true, `${id} ${what}: ${result.reason}`);
  if (what === 'parcel') state.holdings[id].cleared = true;
}

// A station inside your tower at Republic Square, on a line to Trinity.
function setup() {
  const state = newSandbox();
  state.cash = 1e8;
  state.progress.metro = true;
  build(state, 'republic', 'parcel');
  build(state, 'republic', 'tower', 'standard');
  for (const [id, axis] of [['republic', 'x'], ['trinity', 'x']]) {
    if (id !== 'republic') build(state, id, 'parcel');
    build(state, id, 'entrance');
    build(state, id, 'concourse', { depth: 1 });
    build(state, id, 'platform', { depth: 1, axis });
  }
  return state;
}

test('the transit agency partners only on a running station inside your own tower', () => {
  const state = setup();
  assert.equal(AGENCY, 'CapMetro');
  assert.equal(quoteBuild(state, 'republic', 'partner').reason, 'Needs a running line');
  assert.equal(connectTrack(state, platformKey('republic', 1), platformKey('trinity', 1),
    railPath([coord(LOT.republic)], coord(LOT.trinity), 'x', 'x')).ok, true);
  assert.equal(quoteBuild(state, 'trinity', 'partner').reason, 'Needs your tower on this block');
  const quote = quoteBuild(state, 'republic', 'partner');
  assert.equal(quote.reason, '');
  assert.equal(quote.price, STATION_DEAL.fee);
  build(state, 'republic', 'partner');
  assert.equal(quoteBuild(state, 'republic', 'partner').reason, 'CapMetro partner');
  return state;
});

test('the cost share comes in monthly over a year, not as a lump, and then stops', () => {
  const state = setup();
  connectTrack(state, platformKey('republic', 1), platformKey('trinity', 1), railPath([coord(LOT.republic)], coord(LOT.trinity), 'x', 'x'));
  const spend = stationSpend(state, 'republic');
  build(state, 'republic', 'partner');
  const deal = state.stations.republic.partner;
  assert.equal(deal.total, Math.round(spend * STATION_DEAL.share / 10) * 10);
  assert.ok(deal.total < spend / 2, 'the agency pays a share, not the station');
  assert.equal(ledger(state).grants, Math.round(deal.total / STATION_DEAL.months));
  for (let month = 0; month < STATION_DEAL.months + 2; month++) {
    state.cash = 1e8;
    tickSandbox(state, 65);
  }
  assert.equal(deal.paid, deal.total);
  assert.equal(stationGrants(state), 0);
});

test('near a partnered station permits come faster and hookups cost half', () => {
  const state = setup();
  connectTrack(state, platformKey('republic', 1), platformKey('trinity', 1), railPath([coord(LOT.republic)], coord(LOT.trinity), 'x', 'x'));
  const near = Object.keys(LOT).find(id => id !== 'republic' && Math.abs(LOT[id].x - LOT.republic.x) + Math.abs(LOT[id].y - LOT.republic.y) === 1 && !LOT[id].existing) ??
    Object.keys(LOT).find(id => id !== 'republic' && Math.abs(LOT[id].x - LOT.republic.x) + Math.abs(LOT[id].y - LOT.republic.y) === 1);
  assert.equal(partnered(state, near), false);
  const plain = quoteBuild(state, 'republic', 'power').price;
  build(state, 'republic', 'partner');
  assert.equal(partnered(state, near), true);
  assert.equal(partnered(state, 'trinity'), false, 'Trinity is too far from the partnered station');
  assert.equal(quoteBuild(state, 'republic', 'power').price, Math.round(servicePrice('standard', 'power') * STATION_DEAL.utilities / 50) * 50);
  assert.ok(quoteBuild(state, 'republic', 'power').price < plain);
  build(state, near, 'parcel');
  state.progress.portfolio = true;
  build(state, near, 'tower', 'compact');
  assert.equal(state.holdings[near].ready, state.month + Math.ceil(permitMonths('compact') * STATION_DEAL.permits));
});

test('three failed inspections close only that tower, which earns nothing until it is fixed and reopened', async () => {
  const { operateTower, quoteOperation, settleTowerMonth } = await import('../austin-below/tower-ops.mjs');
  const { towerUse, loadSandbox } = await import('../austin-below/sandbox.mjs');
  const state = setup();
  const ops = state.holdings.republic.operations;
  const news = [];
  for (const month of [6, 12, 18]) {
    ops.condition = 30;
    settleTowerMonth(state, 'republic', month, news);
  }
  assert.equal(ops.fails, 3);
  assert.equal(ops.closed, true);
  assert.equal(state.over, null);
  assert.match(news[0].text, /1\/3/);
  assert.match(news[2].text, /closed/);
  assert.equal(towerUse(state, 'republic').floors.every(floor => !floor.ready), true);
  const quote = quoteOperation(state, 'republic', 'reopen');
  assert.equal(quote.reason, '');
  assert.ok(quote.price > 0);
  assert.equal(operateTower(state, 'republic', 'reopen').ok, true);
  assert.deepEqual([ops.closed, ops.fails, ops.condition >= 80], [false, 0, true]);
  // A save that ended on inspections carries on with that tower closed.
  ops.fails = 3;
  const old = loadSandbox(JSON.stringify({ ...state, over: { month: 18, reason: 'inspections' } }));
  assert.equal(old.over, null);
  assert.equal(old.holdings.republic.operations.closed, true);
});
