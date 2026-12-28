import assert from 'node:assert/strict';
import test from 'node:test';
import { LOT, MONTH_SECONDS, coord } from '../austin-below/districts.mjs';
import { operateTower } from '../austin-below/tower-ops.mjs';
import { LOAN } from '../austin-below/finance.mjs';
import { buildBridge, buildOnLot, connectTrack, ledger, loadSandbox, newSandbox, platformFor,
  platformKey, quoteTrack, railPath, routeBetween, tickSandbox, towerUse } from '../austin-below/sandbox.mjs';

function build(state, id, what, option) {
  const result = buildOnLot(state, id, what, option);
  assert.equal(result.ok, true, result.reason);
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

test('the loan finances independent parcel choices and settles with operating costs and rent', () => {
  const state = newSandbox();
  assert.equal(state.cash, LOAN);
  assert.equal(state.debt, LOAN);
  assert.equal(Object.keys(state.holdings).length, 0);
  assert.equal(buildOnLot(state, 'ut-west', 'tower', 'standard').ok, false);
  build(state, 'ut-west', 'parcel');
  assert.equal(buildOnLot(state, 'ut-west', 'parcel').ok, false);
  build(state, 'ut-west', 'tower', 'compact');
  build(state, 'ut-west', 'floor', 'apartments');
  assert.equal(operateTower(state, 'ut-west', 'lease', 0).ok, true);
  assert.ok(towerUse(state, 'ut-west').homes > 0);
  const snapshot = ledger(state);
  advance(state, MONTH_SECONDS - .5);
  const cash = state.cash;
  advance(state, 1.5);
  const receipt = state.receipt;
  assert.equal(receipt.month, 1);
  assert.equal(receipt.principal, snapshot.principal);
  assert.ok(Math.abs(receipt.rent - snapshot.rent) <= 3, 'rent moves only with tenant happiness');
  assert.equal(receipt.net, receipt.rent - receipt.operating - receipt.principal - receipt.interest);
  assert.equal(state.debt, LOAN - receipt.principal);
  assert.ok(Math.abs(state.cash - (cash + receipt.net)) <= 3, 'fares in the last second are the only other income');
  assert.equal(state.month, 2);
});

test('stacked platforms support two crossing services and a real transfer route', () => {
  const state = newSandbox();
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
  advance(state, 50);
  assert.ok(state.trips > 0);
  assert.ok(state.transfers > 0);
  assert.deepEqual(loadSandbox(JSON.stringify(state)), state);
});

test('player-pinned track is retained and existing lines extend from a terminal', () => {
  const state = newSandbox();
  state.progress.metro = true;
  for (const id of ['seaholm', 'library', 'plaza']) buyEntrance(state, id);
  level(state, 'seaholm', 1, 'x');
  level(state, 'library', 1, 'x');
  level(state, 'plaza', 1, 'y');
  assert.equal(track(state, 'seaholm', 'library', 1).ok, true);
  const bend = { x: 12.5, y: 16.5 };
  const added = track(state, 'library', 'plaza', 1, [coord(LOT.library), bend]);
  assert.equal(added.ok, true, added.reason);
  assert.equal(state.lines.length, 1);
  assert.deepEqual(state.lines[0].segments.at(-1), [coord(LOT.library), bend, coord(LOT.plaza)]);
  assert.deepEqual(state.lines[0].stops, ['seaholm:1', 'library:1', 'plaza:1']);
  assert.match(quoteTrack(state, 'seaholm:1', 'plaza:1', []).reason, /End the track/);
});

test('skybridges carry actual trips and utilities open constructed upper floors', () => {
  const state = newSandbox();
  state.progress.portfolio = true;
  state.cash = 20000;
  for (const id of ['seaholm', 'library']) {
    build(state, id, 'parcel');
    build(state, id, 'tower', 'standard');
    build(state, id, 'floor', id === 'seaholm' ? 'apartments' : 'offices');
    build(state, id, 'floor', 'offices');
    assert.equal(operateTower(state, id, 'lease', 0).ok, true);
    assert.equal(operateTower(state, id, 'lease', 1).ok, true);
  }
  assert.equal(buildBridge(state, 'seaholm', 'library').ok, true);
  assert.equal(routeBetween(state, 'seaholm', 'library')[0].mode, 'bridge');
  advance(state, 50);
  assert.ok(state.bridgeTrips > 0);
  build(state, 'library', 'floor', 'retail');
  build(state, 'library', 'floor', 'offices');
  assert.equal(towerUse(state, 'library').open, 3);
  for (const item of ['water', 'power', 'lift']) build(state, 'library', item);
  assert.equal(towerUse(state, 'library').open, 4);
});
