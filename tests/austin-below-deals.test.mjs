import assert from 'node:assert/strict';
import test from 'node:test';
import { FLOOR_Z, FOOTPRINTS, MONTH_SECONDS, PARCELS } from '../austin-below/districts.mjs';
import { CAP_RATE, PARTNER, buyout, capRate } from '../austin-below/finance.mjs';
import { BONUS_FEE_FLOORS, existingOf, heightLimit, landPrice } from '../austin-below/city.mjs';
import { roll } from '../austin-below/construction.mjs';
import { RENO, operateTower, towerTax } from '../austin-below/tower-ops.mjs';
import { SAVE_VERSION, buildOnLot, ledger, loadSandbox, newSandbox, partnerDeal, quoteBuild, quoteSell, refinance, renoArea, renoRent, saveKind, sellLot, tickSandbox, valueCapture } from '../austin-below/sandbox.mjs';
import { finish } from './austin-below-helpers.mjs';
import { eachUnit } from '../austin-below/units.mjs';
import { offers } from '../austin-below/tenants.mjs';

function build(state, id, type, choice) {
  const result = buildOnLot(state, id, type, choice);
  assert.equal(result.ok, true, result.reason);
  if (type === 'parcel' && !state.rivals?.[id]) state.holdings[id].cleared = true;
}
const tick = (state, seconds) => { for (let i = 0; i < seconds * 10; i++) tickSandbox(state, .1); };

// Eight floors of flats: what one set of services serves, and enough rent to borrow against.
function leasedTower(state, id, floors = Array(8).fill('apartments')) {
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

test('downtown land costs tens of millions a block, and its price follows the map', () => {
  const state = newSandbox();
  // Blocks of low-rise buildings: $30M to $300M for every parcel on them.
  const prices = PARCELS.filter(lot => lot.parcels.every(parcel => parcel.floors <= 12)).map(lot => landPrice(state, lot.id));
  assert.ok(Math.min(...prices) >= 30000 && Math.max(...prices) <= 300000, `${Math.min(...prices)} to ${Math.max(...prices)}`);
  for (const lot of PARCELS) assert.ok(landPrice(state, lot.id) >= lot.parcels.reduce((sum, parcel) => sum + parcel.land, 0) * .8, lot.id);
  assert.equal(landPrice(state, 'seaholm') % 10, 0);
});

test('a leased tower sells at its appraised value, and the bank is paid down from the sale', () => {
  const state = newSandbox({ equity: 2000000, rivals: 'off' });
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
  const state = newSandbox({ equity: 2000000, rivals: 'off' });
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
  const state = newSandbox({ equity: 2000000, rivals: 'off' });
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
  const state = newSandbox({ equity: 2000000, rivals: 'off' });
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
  const state = newSandbox({ equity: 2000000, rivals: 'off' });
  const lot = PARCELS.find(item => item.existing && item.existing.floors >= 3 && item.existing.floors <= 6);
  assert.equal(buildOnLot(state, lot.id, 'parcel').ok, true);
  const quote = quoteBuild(state, lot.id, 'renovate');
  assert.ok(existingOf(state, lot.id).floors <= 6);
  assert.equal(quote.price, Math.round(RENO.price * renoArea(lot.id) / 50) * 50);
  build(state, lot.id, 'renovate');
  assert.equal(renoRent(state, lot.id), 0);
  tick(state, MONTH_SECONDS * RENO.months + 1);
  assert.ok(renoRent(state, lot.id) > 0);
  assert.ok(ledger(state).rent > 0);
  assert.match(quoteBuild(state, lot.id, 'renovate').reason, /Already/);
});

test('the density bonus buys extra floors for a fee, except on the Capitol view corridor', () => {
  const state = newSandbox({ equity: 2000000, rivals: 'off' });
  state.progress.portfolio = true;
  build(state, 'seaholm', 'parcel');
  build(state, 'seaholm', 'tower', 'compact');
  const limit = heightLimit(state, 'seaholm');
  build(state, 'seaholm', 'bonus');
  assert.equal(heightLimit(state, 'seaholm'), limit + BONUS_FEE_FLOORS);
  build(state, 'congress', 'parcel');
  build(state, 'congress', 'tower', 'compact');
  assert.match(quoteBuild(state, 'congress', 'bonus').reason, /view corridor/);
});

test('towers near a running station keep half their property tax', () => {
  const state = newSandbox({ equity: 2000000, rivals: 'off' });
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

test('saves from Lab main (version 8 with partners, renovations, presales and sold towers) load on the real scale', () => {
  const old = newSandbox();
  delete old.assembly;
  old.version = 8;
  old.month = 30;
  old.cash = 20000;
  old.debt = 12000;
  old.loans = [{ id: 'loan-20-refi-0', kind: 'refi', balance: 12000, taken: 20, due: 140, amort: 300, fixed: .07, tower: 'seaholm' }];
  old.partners = [{ id: 'partner-12-0', amount: 10000, share: .1, taken: 12 }];
  old.sold = 1;
  old.rivals = { library: { kind: 1, height: 8, occupants: 19, removal: 114, rival: true, sold: true } };
  const condo = presold => ({ units: [{ type: 'condos', at: 0, w: 5, tenant: null, presold }, { type: 'condos', at: 5, w: 5, tenant: null, presold: 0 }] });
  const flats = () => ({ units: [{ type: 'apartments', at: 0, w: 5, tenant: { type: 'singles', mood: .7, months: 2, low: 0 } }, { type: 'apartments', at: 5, w: 5, tenant: null }] });
  old.holdings.seaholm = { footprint: 'standard', floors: [flats(), flats(), flats(), flats(), flats(), flats(), condo(4000), condo(0)], garage: 0,
    power: 9, water: 9, lift: 3, cleared: true, basis: 60000, built: 6, ready: 0, work: 0, permitted: true, bonus: 1,
    operations: { manager: null, condition: 90, queue: 0, wait: 0, visitors: 0, elevator: 0, clock: 0, stars: 1, fails: 0, leads: {} } };
  const lot = PARCELS.find(item => item.existing && item.existing.floors >= 3 && item.existing.floors <= 6 && !item.featured);
  old.holdings[lot.id] = { footprint: null, floors: [], garage: 0, power: 3, water: 3, lift: 1, basis: 5000, reno: { floors: 3, ready: 25, open: true } };
  assert.equal(saveKind(old), 'units8');

  const state = loadSandbox(JSON.stringify(old));
  assert.equal(state.version, SAVE_VERSION);
  assert.equal(state.cash, 200000, 'money is in today\'s dollars');
  assert.deepEqual(state.loans.map(loan => [loan.kind, loan.balance, loan.tower]), [['refi', 120000, 'seaholm']]);
  assert.equal(state.partners[0].amount, PARTNER.amount, 'a partner\'s stake scales with the money');
  const tower = state.holdings.seaholm;
  assert.equal(tower.floors.length, 25);
  assert.equal(tower.bonus, 1);
  assert.ok(heightLimit(state, 'seaholm') >= FOOTPRINTS.standard.floors + BONUS_FEE_FLOORS, 'the bonus fee paid still buys its floors');
  const contracts = tower.floors.flatMap(floor => floor.units).reduce((sum, item) => sum + (item.presold ?? 0), 0);
  assert.ok(Math.abs(contracts - 40000) <= 25, `the presale contract is shared by its storeys: ${contracts}`);
  assert.equal(state.holdings[lot.id].reno.area, renoArea(lot.id));
  assert.ok(renoRent(state, lot.id) > 0, 'the renovation still rents');
  assert.equal(state.rivals.library.floors, 24, 'a sold tower stands as tall in real storeys');
  assert.equal(state.rivals.library.height, Math.round(24 * FLOOR_Z + 2));
  assert.deepEqual(loadSandbox(JSON.stringify(state)), state);
  assert.ok(Number.isFinite(ledger(state).net));
  tick(state, 2);
  assert.ok(Number.isFinite(state.cash));
});
