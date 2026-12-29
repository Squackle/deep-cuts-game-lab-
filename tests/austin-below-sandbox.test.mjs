import assert from 'node:assert/strict';
import test from 'node:test';
import { LOT, MONTH_SECONDS, SERVICE_FLOORS, coord } from '../austin-below/districts.mjs';
import { operateTower } from '../austin-below/tower-ops.mjs';
import { EQUITY, LOANS } from '../austin-below/finance.mjs';
import { finish } from './austin-below-helpers.mjs';
import { SAVE_VERSION, borrowLoan, buildBridge, buildOnLot, connectTrack, ledger, loadSandbox, newSandbox, platformFor,
  platformKey, quoteTrack, railPath, routeBetween, siteNeedsClearing, tickSandbox, towerUse } from '../austin-below/sandbox.mjs';

// The map's blocks are real and most have buildings on them. To keep the money checks simple, a bought
// block in these tests comes cleared, so the checks below stay about what they test.
function build(state, id, what, option) {
  const result = buildOnLot(state, id, what, option);
  assert.equal(result.ok, true, result.reason);
  if (what === 'parcel' && !state.rivals?.[id]) state.holdings[id].cleared = true;
}

function buyEntrance(state, id) {
  build(state, id, 'parcel');
  build(state, id, 'entrance');
}

function level(state, id, depth, axis) {
  build(state, id, 'concourse', { depth });
  build(state, id, 'platform', { depth, axis });
}

function track(state, from, to, depth, draft = [coord(LOT[from])]) {
  const a = platformKey(from, depth);
  const b = platformKey(to, depth);
  return connectTrack(state, a, b, railPath(draft, coord(LOT[to]), platformFor(state, a).axis, platformFor(state, b).axis));
}

function advance(state, seconds) {
  for (let i = 0; i < seconds * 10; i++) tickSandbox(state, .1);
}

test('investors fund the first parcel; the month settles rent, running costs and a loan payment', () => {
  const state = newSandbox();
  assert.equal(state.cash, EQUITY);
  assert.equal(state.debt, 0);
  assert.equal(Object.keys(state.holdings).length, 0);
  assert.equal(buildOnLot(state, 'ut-west', 'tower', 'standard').ok, false);
  build(state, 'ut-west', 'parcel');
  assert.equal(buildOnLot(state, 'ut-west', 'parcel').ok, false);
  build(state, 'ut-west', 'tower', 'compact');
  build(state, 'ut-west', 'floor', 'apartments');
  assert.match(operateTower(state, 'ut-west', 'lease', { floor: 0, unit: 0 }).reason, /construction/);
  finish(state, 'ut-west');
  assert.equal(operateTower(state, 'ut-west', 'lease', { floor: 0, unit: 0 }).ok, true);
  assert.equal(borrowLoan(state, 'small').ok, true);
  assert.ok(towerUse(state, 'ut-west').homes > 0);
  const snapshot = ledger(state);
  advance(state, MONTH_SECONDS - .5);
  const cash = state.cash;
  advance(state, 1.5);
  const receipt = state.receipt;
  assert.equal(receipt.month, 1);
  assert.equal(receipt.principal, snapshot.principal);
  assert.ok(Math.abs(receipt.rent - snapshot.rent) <= 20, 'rent moves only with tenant happiness');
  assert.equal(receipt.net, receipt.rent - receipt.operating - receipt.principal - receipt.interest);
  assert.ok(receipt.principal > 0 && receipt.interest > 0);
  assert.equal(state.debt, LOANS.small.amount - receipt.principal);
  assert.ok(Math.abs(state.cash - (cash + receipt.net)) <= 3, 'fares in the last second are the only other income');
  assert.equal(state.month, 2);
});

test('stacked platforms support two crossing services and a real transfer route', () => {
  const state = newSandbox();
  state.cash = 1e7;
  state.progress.metro = true;
  for (const id of ['seaholm', 'congress', 'plaza']) buyEntrance(state, id);
  assert.match(buildOnLot(state, 'plaza', 'platform', { depth: 2, axis: 'y' }).reason, /concourse/);
  assert.match(buildOnLot(state, 'plaza', 'concourse', { depth: 2 }).reason, /B1/);
  level(state, 'seaholm', 1, 'x');
  level(state, 'congress', 1, 'x');
  build(state, 'plaza', 'concourse', { depth: 1 });
  level(state, 'congress', 2, 'y');
  level(state, 'plaza', 2, 'y');
  assert.equal(track(state, 'seaholm', 'congress', 1).ok, true);
  assert.equal(track(state, 'congress', 'plaza', 2).ok, true);
  assert.deepEqual(state.stations.congress.lines, [0, 1]);
  assert.deepEqual(routeBetween(state, 'seaholm', 'plaza').map(edge => edge.mode),
    ['stairs', 'train', 'transfer', 'train', 'stairs']);
  advance(state, 120);
  assert.ok(state.trips > 0);
  assert.ok(state.transfers > 0);
  assert.deepEqual(loadSandbox(JSON.stringify(state)), state);
});

test('player-pinned track is retained and existing lines extend from a terminal', () => {
  const state = newSandbox();
  state.cash = 1e7;
  state.progress.metro = true;
  for (const id of ['seaholm', 'library', 'plaza']) buyEntrance(state, id);
  // Seaholm and the library block share a street: platforms along it, then a bend toward Congress
  // from whichever of the two lies on the plaza's side.
  const along = LOT.seaholm.y === LOT.library.y ? 'x' : 'y';
  level(state, 'seaholm', 1, along);
  level(state, 'library', 1, along);
  level(state, 'plaza', 1, along === 'x' ? 'y' : 'x');
  const toPlaza = id => along === 'x' ? Math.abs(LOT[id].x - LOT.plaza.x) : Math.abs(LOT[id].y - LOT.plaza.y);
  const [first, last] = toPlaza('seaholm') < toPlaza('library') ? ['library', 'seaholm'] : ['seaholm', 'library'];
  assert.equal(track(state, first, last, 1).ok, true);
  const bend = along === 'x' ? { x: coord(LOT.plaza).x, y: coord(LOT[last]).y } : { x: coord(LOT[last]).x, y: coord(LOT.plaza).y };
  const added = track(state, last, 'plaza', 1, [coord(LOT[last]), bend]);
  assert.equal(added.ok, true, added.reason);
  assert.equal(state.lines.length, 1);
  assert.deepEqual(state.lines[0].segments.at(-1), [coord(LOT[last]), bend, coord(LOT.plaza)]);
  assert.deepEqual(state.lines[0].stops, [`${first}:1`, `${last}:1`, 'plaza:1']);
  assert.match(quoteTrack(state, `${first}:1`, 'plaza:1', []).reason, /End the track/);
});

test('skybridges carry actual trips and utilities open constructed upper floors', () => {
  const state = newSandbox();
  state.progress.portfolio = true;
  state.cash = 1e7;
  for (const id of ['seaholm', 'library']) {
    build(state, id, 'parcel');
    build(state, id, 'tower', 'standard');
    build(state, id, 'floor', id === 'seaholm' ? 'apartments' : 'offices');
    build(state, id, 'floor', 'offices');
    finish(state, id);
    assert.equal(operateTower(state, id, 'lease', { floor: 0, unit: 0 }).ok, true);
    assert.equal(operateTower(state, id, 'lease', { floor: 1, unit: 0 }).ok, true);
  }
  assert.equal(buildBridge(state, 'seaholm', 'library').ok, true);
  assert.equal(routeBetween(state, 'seaholm', 'library')[0].mode, 'bridge');
  advance(state, 50);
  assert.ok(state.bridgeTrips > 0);
  build(state, 'library', 'floor', 'retail');
  while (state.holdings.library.floors.length < SERVICE_FLOORS + 1) build(state, 'library', 'floor', 'offices');
  assert.equal(towerUse(state, 'library').open, 2, 'new floors open once built');
  finish(state, 'library');
  assert.equal(towerUse(state, 'library').open, SERVICE_FLOORS);
  for (const item of ['water', 'power', 'lift']) build(state, 'library', item);
  assert.equal(towerUse(state, 'library').open, SERVICE_FLOORS + 1);
});

test('saves from the old made-up map move onto real blocks, metro and all', () => {
  const donor = newSandbox();
  donor.cash = 1e7;
  build(donor, 'seaholm', 'parcel');
  build(donor, 'seaholm', 'tower', 'standard');
  build(donor, 'seaholm', 'floor', 'offices');
  const tower = () => JSON.parse(JSON.stringify(donor.holdings.seaholm));
  const old = newSandbox();
  old.version = 6;
  old.holdings = { 'lot-14-15': tower(), 'lot-5-15': tower(), 'lot-14-13': tower(), congress: tower() };
  old.progress.lead = 'lot-14-15';
  old.stations = {
    'lot-5-15': { levels: { 1: { platform: { axis: 'x', line: 0 } } }, lines: [0], parking: false },
    'lot-14-15': { levels: { 1: { platform: { axis: 'x', line: 0 } } }, lines: [0], parking: false },
  };
  old.lines = [{ id: 0, name: 'Mint', depth: 1, stops: ['lot-5-15:1', 'lot-14-15:1'],
    segments: [[{ x: 5.5, y: 15.5 }, { x: 14.5, y: 15.5 }]], length: 9, stop: 0, next: 1, direction: 1, time: 2 }];
  old.bridges = [{ from: 'lot-14-15', to: 'lot-14-13', floor: 2 }];
  old.rivals = { 'lot-3-3': { kind: 1, height: 30, occupants: 70, removal: 180, rival: true } };
  const state = loadSandbox(JSON.stringify(old));
  assert.equal(state.version, SAVE_VERSION);
  const ids = [...Object.keys(state.holdings), ...Object.keys(state.stations), ...Object.keys(state.rivals)];
  for (const id of ids) assert.ok(LOT[id], `${id} is a real block`);
  assert.equal(new Set(Object.keys(state.holdings)).size, 4);
  assert.ok(state.holdings.congress, 'named lots keep their names');
  assert.ok(state.holdings[state.progress.lead]);
  for (const id of Object.keys(state.holdings)) assert.equal(siteNeedsClearing(state, id), false, 'towers stand on cleared ground');
  const [line] = state.lines;
  assert.ok(line.stops.every(key => state.stations[key.split(':')[0]]));
  line.segments.forEach((segment, i) => {
    assert.deepEqual(segment[0], coord(LOT[line.stops[i].split(':')[0]]));
    assert.deepEqual(segment.at(-1), coord(LOT[line.stops[i + 1].split(':')[0]]));
    for (let j = 1; j < segment.length; j++) assert.ok(segment[j].x === segment[j - 1].x || segment[j].y === segment[j - 1].y);
    for (const point of segment) assert.ok(point.x % 1 === .5 && point.y % 1 === .5, 'tunnels follow the grid');
  });
  assert.deepEqual(loadSandbox(JSON.stringify(state)), state);
  advance(state, 20);
});

test('only real lots can be bought or built on', () => {
  const state = newSandbox();
  for (const id of ['__proto__', 'constructor', 'toString']) {
    assert.match(buildOnLot(state, id, 'parcel').reason, /outlined parcel/);
    assert.match(buildOnLot(state, id, 'entrance').reason, /outlined parcel/);
  }
  assert.deepEqual(Object.keys(state.holdings), []);
  assert.equal(Object.getPrototypeOf(state.stations), Object.prototype);
});
