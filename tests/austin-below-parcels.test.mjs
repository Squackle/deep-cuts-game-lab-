import assert from 'node:assert/strict';
import test from 'node:test';
import { BLOCK_M2, FLOORS, FOOTPRINTS, LOT, MAP, PARCELS, floorPrice, synthParcels } from '../austin-below/districts.mjs';
import { bookValue, landPrice, ownedParcels, parcelPrice, parcelsOf, removalCost, rivalMonth } from '../austin-below/city.mjs';
import { MEASURES } from '../austin-below/scenarios.mjs';
import { OLD_MONEY, SAVE_VERSION, buildOnLot, loadSandbox, newSandbox, quoteBuild, siteNeedsClearing } from '../austin-below/sandbox.mjs';
import { TENANTS, starRent } from '../austin-below/tenants.mjs';

// A small made-up block: a surface lot, a shop and a mid-rise, each with its own owner.
const FAKE = [
  { a: 2400, land: 30000, bldg: 0, floors: 0, area: 0, name: '', pieces: [] },
  { a: 1800, land: 22000, bldg: 6000, floors: 2, area: 3000, name: '', pieces: [0] },
  { a: 3000, land: 36000, bldg: 60000, floors: 12, area: 18000, name: 'Mid-rise', pieces: [1] },
];
function withFake(id, fn) {
  const saved = LOT[id].parcels;
  LOT[id].parcels = FAKE;
  try { fn(); } finally { LOT[id].parcels = saved; }
}

test('a block is several parcels: buy them one by one or all at once, and build only once you hold them all', () => withFake('trinity', () => {
  const state = newSandbox();
  state.cash = 1e7;
  const each = FAKE.map((_, i) => parcelPrice(state, 'trinity', i));
  assert.equal(landPrice(state, 'trinity'), each.reduce((sum, price) => sum + price, 0));
  assert.equal(quoteBuild(state, 'trinity', 'parcel').price, landPrice(state, 'trinity'));
  assert.equal(quoteBuild(state, 'trinity', 'parcel', 0).price, each[0]);

  assert.equal(buildOnLot(state, 'trinity', 'parcel', 0).ok, true);
  assert.deepEqual(ownedParcels(state, 'trinity'), [0]);
  assert.equal(state.holdings.trinity, undefined, 'one parcel is not the block');
  assert.match(quoteBuild(state, 'trinity', 'tower', 'compact').reason, /every parcel/);
  assert.match(quoteBuild(state, 'trinity', 'parcel', 0).reason, /already owned/);
  // The holdouts know you need them.
  assert.ok(parcelPrice(state, 'trinity', 2) > each[2]);
  assert.ok(landPrice(state, 'trinity') > each[1] + each[2]);

  const cash = state.cash;
  const rest = landPrice(state, 'trinity');
  assert.equal(buildOnLot(state, 'trinity', 'parcel').ok, true, 'buy the rest at once');
  assert.equal(state.cash, cash - rest);
  assert.ok(state.holdings.trinity);
  assert.equal(state.holdings.trinity.basis, each[0] + rest, 'land goes on the books at what it cost');
  assert.deepEqual(state.assembly, {});
  assert.deepEqual(ownedParcels(state, 'trinity'), [0, 1, 2]);
  assert.equal(landPrice(state, 'trinity'), 0);
  assert.deepEqual(loadSandbox(JSON.stringify(state)), state);
}));

test('parcel prices: towers and stations nearby lift them, the view corridor holds them down, a rival asks more', () => {
  const state = newSandbox();
  state.cash = 1e7;
  const before = parcelPrice(state, 'library', 0);
  buildOnLot(state, 'seaholm', 'parcel');
  state.holdings.seaholm.cleared = true;
  buildOnLot(state, 'seaholm', 'tower', 'compact');
  assert.ok(parcelPrice(state, 'library', 0) > before);

  const corridor = PARCELS.find(lot => lot.x === MAP.corridor.x && lot.y > MAP.corridor.from && lot.parcels.some(parcel => !parcel.bldg));
  if (corridor) {
    const i = corridor.parcels.findIndex(parcel => !parcel.bldg);
    const open = newSandbox();
    assert.ok(parcelPrice(open, corridor.id, i) < corridor.parcels[i].land * 1.08 * .9, 'capped height, cheaper land');
  }

  const rivals = newSandbox();
  rivals.holdings.seaholm = { footprint: 'compact', floors: [], power: 3, water: 3, lift: 1, cleared: true, operations: { leases: [] } };
  rivals.month = 4;
  rivalMonth(rivals, []);
  const [taken] = Object.keys(rivals.rivals);
  assert.equal(parcelsOf(rivals, taken).length, 1, 'a rival assembles the whole block');
  const fresh = landPrice(rivals, taken);
  const land = LOT[taken].parcels.reduce((sum, parcel) => sum + parcel.land, 0);
  assert.ok(fresh > land * 1.2, 'a rival wants a premium');
  rivals.month += 36;
  assert.ok(landPrice(rivals, taken) > fresh * 1.5, 'and more once their tower is up');
  assert.ok(removalCost(rivals, taken) > 1000);
});

test('downtown at real values: land in the tens of millions a block, towers in the hundreds of millions', () => {
  const sum = (lot, key) => lot.parcels.reduce((total, parcel) => total + parcel[key], 0);
  const core = PARCELS.filter(lot => lot.zone === 'congress').map(lot => sum(lot, 'land')).sort((a, b) => a - b);
  const median = core[core.length >> 1];
  assert.ok(median > 50000 && median < 150000, `Congress blocks: median land $${median}k`);
  for (const lot of PARCELS) {
    assert.ok(lot.parcels.length >= 1);
    for (const parcel of lot.parcels) assert.ok(parcel.land > 0 && parcel.bldg >= 0 && parcel.a > 0, lot.id);
  }
  const tallest = PARCELS.reduce((best, lot) => Math.max(...lot.parcels.map(p => p.floors)) > Math.max(...best.parcels.map(p => p.floors)) ? lot : best);
  assert.ok(sum(tallest, 'bldg') > 300000, `${tallest.name} is worth hundreds of millions`);
  assert.ok(LOT.trinity.existing === null || removalCost(newSandbox(), 'trinity') < 50000);
  assert.ok(removalCost(newSandbox(), tallest.id) > 50000, 'taking down a skyscraper costs tens of millions');
  // A floor costs millions; a tower foundation tens of millions.
  assert.ok(FLOORS.offices.price >= 10000 && FOOTPRINTS.standard.price >= 10000);
});

test('a supertall block costs more than any tower built on it could earn back in ten years', () => {
  const state = newSandbox();
  const best = Math.max(...Object.values(TENANTS).map(tenant => tenant.rent * FLOORS[tenant.kind].rent));
  // Top tenant, perfectly happy, full demand, 5★, top of the market, on every floor a supertall can have.
  const floorRent = best * FOOTPRINTS.supertall.scale * 1.15 * 1.1 * starRent(5) * 1.12;
  const decade = floorRent * (FOOTPRINTS.supertall.floors + 3) * 120;
  // Buying the block, clearing it and raising your own supertall there.
  const floors = FOOTPRINTS.supertall.floors + 3;
  const build = FOOTPRINTS.supertall.price + floors * FLOORS.offices.price * FOOTPRINTS.supertall.scale;
  const supertalls = PARCELS.filter(lot => lot.parcels.some(parcel => parcel.floors >= 60));
  assert.ok(supertalls.length > 0);
  for (const lot of supertalls) {
    const cost = landPrice(state, lot.id) + removalCost(state, lot.id) + build;
    assert.ok(cost > decade, `${lot.name}: $${Math.round(cost / 1000)}M to buy and clear, $${Math.round(decade / 1000)}M of rent at best`);
  }
});

test('without listed parcels a block is split by its buildings, and the parcels cover the block', () => {
  const tall = [0, 0, 60, .1, .1, .4, .1, .4, .4, .1, .4];
  const shed = [4, 0, 3, .6, .6, .9, .6, .9, .9, .6, .9];
  const parcels = synthParcels({ x: 2, y: 3, name: 'Test', b: [tall, shed] }, 10);
  assert.ok(parcels.length >= 2);
  assert.ok(Math.abs(parcels.reduce((sum, parcel) => sum + parcel.a, 0) - BLOCK_M2) < parcels.length * 2);
  const [tower] = parcels;
  assert.ok(tower.floors >= 30 && tower.bldg > parcels[1].bldg);
  assert.ok(parcels.some(parcel => !parcel.floors), 'open ground is a surface lot of its own');
  const empty = synthParcels({ x: 5, y: 5, name: 'Empty', b: [] }, 10);
  assert.ok(empty.length >= 1 && empty.every(parcel => !parcel.bldg));
  assert.equal(Math.round(empty.reduce((sum, parcel) => sum + parcel.land, 0) / 1000), Math.round(BLOCK_M2 * 10 / 1000));
});

test('equity counts what you built; demolition and overpaying come off it', () => withFake('trinity', () => {
  const state = newSandbox();
  state.cash = 1e6;
  state.debt = 0;
  const start = MEASURES.net(state);
  buildOnLot(state, 'trinity', 'parcel');
  const paid = state.holdings.trinity.basis;
  assert.ok(Math.abs(MEASURES.net(state) - start) < 1, 'buying land at its price keeps equity');
  assert.equal(siteNeedsClearing(state, 'trinity'), Boolean(LOT.trinity.existing));
  state.holdings.trinity.cleared = true;
  buildOnLot(state, 'trinity', 'tower', 'compact');
  const floor = quoteBuild(state, 'trinity', 'floor', 'offices').price;
  assert.ok(Math.abs(floor - floorPrice('compact', 'offices')) <= 100, 'a filled floor costs what a floor of offices does');
  buildOnLot(state, 'trinity', 'floor', 'offices');
  assert.equal(bookValue(state), paid + FOOTPRINTS.compact.price + floor);
  assert.ok(Math.abs(MEASURES.net(state) - start) < 1, 'building at cost keeps equity');
}));

test('version 7 saves move to today\'s money: cash and loans scale up, held lots come with every parcel', () => {
  const old = newSandbox();
  old.version = 7;
  delete old.assembly;
  delete old.loans;
  old.cash = 2500;
  old.debt = 5000;
  old.mode.loan = 6000;
  old.finance.history = [{ month: 3, cash: 2500, net: -40 }];
  old.holdings.seaholm = { footprint: 'standard', floors: ['offices', 'apartments', 'condos'], power: 3, water: 3, lift: 1, cleared: true,
    operations: { leases: [null, null, null], manager: { budget: 80, spent: 20, leaseClock: 0 }, condition: 90, queue: 0, wait: 0, visitors: 0, elevator: 0, clock: 0, stars: 1, fails: 0 } };
  old.holdings.library = { footprint: null, floors: [], power: 3, water: 3, lift: 1 };
  const state = loadSandbox(JSON.stringify(old));
  assert.equal(state.version, SAVE_VERSION);
  assert.equal(state.cash, 2500 * OLD_MONEY);
  assert.equal(state.debt, 5000 * OLD_MONEY);
  assert.equal(state.mode.loan, undefined, 'the opening loan is now a bank loan');
  assert.deepEqual(state.loans.map(loan => loan.balance), [5000 * OLD_MONEY]);
  assert.deepEqual(state.finance.history[0], { month: 3, cash: 2500 * OLD_MONEY, net: -40 * OLD_MONEY });
  assert.deepEqual(state.assembly, {});
  assert.deepEqual(ownedParcels(state, 'library'), LOT.library.parcels.map((_, i) => i));
  const land = id => LOT[id].parcels.reduce((sum, parcel) => sum + parcel.land + (LOT[id].existing && !state.holdings[id].cleared && !state.holdings[id].footprint ? parcel.bldg : 0), 0);
  assert.equal(state.holdings.library.basis, land('library'), 'a held lot is on the books at today\'s value');
  const seaholm = state.holdings.seaholm;
  assert.equal(seaholm.floors.length, 9, 'three old floors are nine real storeys');
  assert.equal(seaholm.built, 9);
  assert.ok(seaholm.basis > land('seaholm') + FOOTPRINTS.standard.price + 8 * floorPrice('standard', 'offices') * .8, 'the tower is on the books at today\'s cost');
  assert.equal(state.holdings.seaholm.operations.manager.budget, 400);
  assert.deepEqual(loadSandbox(JSON.stringify(state)), state);
});
