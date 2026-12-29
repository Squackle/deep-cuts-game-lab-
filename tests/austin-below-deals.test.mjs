import assert from 'node:assert/strict';
import test from 'node:test';
import { MONTH_SECONDS, PARCELS } from '../austin-below/districts.mjs';
import { CAP_RATE, PARTNER, buyout, capRate } from '../austin-below/finance.mjs';
import { LAND_SCALE, existingOf, heightLimit, landPrice } from '../austin-below/city.mjs';
import { roll } from '../austin-below/construction.mjs';
import { RENO, operateTower, towerTax } from '../austin-below/tower-ops.mjs';
import { buildOnLot, ledger, newSandbox, partnerDeal, quoteBuild, quoteSell, refinance, renoRent, sellLot, tickSandbox, valueCapture } from '../austin-below/sandbox.mjs';
import { finish } from './austin-below-helpers.mjs';
import { eachUnit } from '../austin-below/units.mjs';
import { offers } from '../austin-below/tenants.mjs';

function build(state, id, type, choice) {
  const result = buildOnLot(state, id, type, choice);
  assert.equal(result.ok, true, result.reason);
  if (type === 'parcel' && !state.rivals?.[id]) state.holdings[id].cleared = true;
}
const tick = (state, seconds) => { for (let i = 0; i < seconds * 10; i++) tickSandbox(state, .1); };

function leasedTower(state, id, floors = ['apartments', 'apartments', 'apartments']) {
  build(state, id, 'parcel');
  build(state, id, 'tower', 'compact');
  for (const floor of floors) build(state, id, 'floor', floor);
  finish(state, id);
  state.holdings[id].permitted = true;
  for (const { floor, unit } of eachUnit(state.holdings[id])) {
    const [offer] = offers(state, id, { floor, unit });
    if (offer) operateTower(state, id, 'lease', { floor, unit, type: offer.type });
  }
}

test('downtown land costs millions a block, and its price follows the map', () => {
  const state = newSandbox();
  const prices = PARCELS.map(lot => landPrice(state, lot.id));
  assert.ok(Math.min(...prices) >= 3000 && Math.max(...prices) <= 30000, `${Math.min(...prices)} to ${Math.max(...prices)}`);
  assert.equal(landPrice(state, 'seaholm') % 50, 0);
  assert.ok(LAND_SCALE > 1);
});

test('a leased tower sells at its appraised value, and the bank is paid down from the sale', () => {
  const state = newSandbox({ equity: 200000, rivals: 'off' });
  leasedTower(state, 'seaholm');
  const quote = quoteSell(state, 'seaholm');
  assert.equal(quote.reason, '');
  assert.ok(quote.price > 0);
  const cash = state.cash;
  assert.equal(sellLot(state, 'seaholm').ok, true);
  assert.equal(state.cash, cash + quote.price);
  assert.equal(state.holdings.seaholm, undefined);
  assert.ok(state.rivals.seaholm?.sold, 'the tower stands on under its new owner');
  assert.match(quoteSell(state, 'seaholm').reason, /own/);
});

test('rates move what buyers pay: the cap rate rises and falls with the interest cycle', () => {
  const state = newSandbox();
  const caps = Array.from({ length: 120 }, (_, month) => { state.month = month; return capRate(state); });
  assert.ok(Math.max(...caps) > CAP_RATE + .01 && Math.min(...caps) < CAP_RATE - .01);
});

test('a leased tower refinances on its own value and rent, once', () => {
  const state = newSandbox({ equity: 200000, rivals: 'off' });
  leasedTower(state, 'seaholm');
  tick(state, 2);
  const cash = state.cash;
  const result = refinance(state, 'seaholm');
  assert.equal(result.ok, true, result.reason);
  assert.ok(state.cash > cash);
  assert.equal(state.loans.at(-1).tower, 'seaholm');
  assert.match(refinance(state, 'seaholm').reason, /Already/);
});

test('condos presell off the plans for a deposit and close when the floor opens', () => {
  const state = newSandbox({ equity: 200000, rivals: 'off' });
  build(state, 'seaholm', 'parcel');
  build(state, 'seaholm', 'tower', 'compact');
  build(state, 'seaholm', 'floor', 'condos');
  const ops = state.holdings.seaholm.operations;
  const [first] = eachUnit(state.holdings.seaholm);
  ops.leads = { condos: 1 };
  const cash = state.cash;
  tick(state, .2);
  assert.ok(first.item.presold > 0, 'a buyer signed off the plans');
  const price = first.item.presold;
  assert.ok(state.cash > cash + price * .15, 'the deposit arrives now');
  finish(state, 'seaholm');
  const before = state.cash;
  tick(state, .2);
  assert.equal(first.item.tenant.type, 'owners');
  assert.ok(state.cash - before >= price * .8 - 1, 'the rest closes when the floor opens');
});

test('an equity partner pays in cash for a share of net rent, and can be bought out', () => {
  const state = newSandbox({ equity: 200000, rivals: 'off' });
  assert.match(partnerDeal(state).reason, /floors to build/);
  leasedTower(state, 'seaholm', ['apartments']);
  const cash = state.cash;
  assert.equal(partnerDeal(state).ok, true);
  assert.equal(state.cash, cash + PARTNER.amount);
  const statement = ledger(state);
  assert.equal(statement.partners, Math.round(PARTNER.share * Math.max(0, statement.rent - statement.operating + statement.capture)));
  assert.equal(buyout(state, state.partners[0].id).ok, true);
  assert.equal(state.partners.length, 0);
});

test('an old low-rise renovates in months and rents before any tower could', () => {
  const state = newSandbox({ equity: 200000, rivals: 'off' });
  const lot = PARCELS.find(item => item.existing && item.existing.floors >= 3 && item.existing.floors <= 6);
  assert.equal(buildOnLot(state, lot.id, 'parcel').ok, true);
  const quote = quoteBuild(state, lot.id, 'renovate');
  assert.equal(quote.price, RENO.price * existingOf(state, lot.id).floors);
  build(state, lot.id, 'renovate');
  assert.equal(renoRent(state, lot.id), 0);
  tick(state, MONTH_SECONDS * RENO.months + 1);
  assert.ok(renoRent(state, lot.id) > 0);
  assert.ok(ledger(state).rent > 0);
  assert.match(quoteBuild(state, lot.id, 'renovate').reason, /Already/);
});

test('the density bonus buys extra floors for a fee, except on the Capitol view corridor', () => {
  const state = newSandbox({ equity: 200000, rivals: 'off' });
  state.progress.portfolio = true;
  build(state, 'seaholm', 'parcel');
  build(state, 'seaholm', 'tower', 'compact');
  const limit = heightLimit(state, 'seaholm');
  build(state, 'seaholm', 'bonus');
  assert.equal(heightLimit(state, 'seaholm'), limit + 1);
  build(state, 'congress', 'parcel');
  build(state, 'congress', 'tower', 'compact');
  assert.match(quoteBuild(state, 'congress', 'bonus').reason, /view corridor/);
});

test('towers near a running station keep half their property tax', () => {
  const state = newSandbox({ equity: 200000, rivals: 'off' });
  leasedTower(state, 'seaholm');
  assert.equal(valueCapture(state), 0);
  state.stations.seaholm = { levels: {}, lines: [0], parking: false };
  assert.equal(valueCapture(state), Math.round(towerTax(state.holdings.seaholm) * .5));
});

test('construction luck is repeatable: the same lot and floor always roll the same', () => {
  assert.equal(roll('seaholm', 3, 'overrun'), roll('seaholm', 3, 'overrun'));
  const rolls = Array.from({ length: 400 }, (_, i) => roll('lot-' + i, i, 'overrun'));
  const share = rolls.filter(value => value < .25).length / rolls.length;
  assert.ok(share > .15 && share < .35, `${share}`);
});
