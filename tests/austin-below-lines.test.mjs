import assert from 'node:assert/strict';
import test from 'node:test';
import { LOT, coord } from '../austin-below/districts.mjs';
import { TRACK, addStop, buildOnLot, concoursePrice, connectTrack, loadSandbox, newSandbox, platformFor, platformKey, platformPrice,
  quoteAddStop, quoteRemoveStop, railPath, removeStop, routeBetween, stopOptions, tickSandbox } from '../austin-below/sandbox.mjs';

// A straight-ish Mint line on B1: Republic Square (4,20) east to Trinity (13,22), bending at column 9.
function network() {
  const state = newSandbox();
  state.cash = 1e8;
  state.progress.metro = true;
  for (const [id, axis] of [['republic', 'x'], ['trinity', 'x']]) station(state, id, axis);
  const a = platformKey('republic', 1);
  const b = platformKey('trinity', 1);
  assert.equal(connectTrack(state, a, b, railPath([coord(LOT.republic)], coord(LOT.trinity), 'x', 'x')).ok, true);
  return state;
}

function build(state, id, what, option) {
  const result = buildOnLot(state, id, what, option);
  assert.equal(result.ok, true, result.reason);
  if (what === 'parcel') state.holdings[id].cleared = true;
}

function station(state, id, axis = null) {
  build(state, id, 'parcel');
  build(state, id, 'entrance');
  if (!axis) return;
  build(state, id, 'concourse', { depth: 1 });
  build(state, id, 'platform', { depth: 1, axis });
}

const perBlock = TRACK.block + TRACK.depth;

test('a platform built on the tunnel joins the line between its neighbours for nothing', () => {
  const state = network();
  station(state, 'warehouse', 'x');
  const [option] = stopOptions(state, 'warehouse');
  assert.equal(option.line.id, 0);
  assert.equal(option.quote.price, 0);
  assert.equal(option.quote.index, 1);
  const cash = state.cash;
  const length = state.lines[0].length;
  assert.equal(addStop(state, 0, 'warehouse').ok, true);
  assert.equal(state.cash, cash);
  assert.deepEqual(state.lines[0].stops, ['republic:1', 'warehouse:1', 'trinity:1']);
  assert.deepEqual(state.lines[0].segments[0], [coord(LOT.republic), coord(LOT.warehouse)]);
  assert.deepEqual(state.lines[0].segments[1][0], coord(LOT.warehouse));
  assert.equal(state.lines[0].length, length);
  assert.equal(platformFor(state, 'warehouse:1').line, 0);
  assert.deepEqual(state.stations.warehouse.lines, [0]);
  assert.equal(quoteAddStop(state, 0, 'warehouse').reason, 'Already on this line');
});

test('a station a block off the line is reached by a short detour, quoted first and charged once', () => {
  const state = network();
  station(state, 'lot-11-21', 'x');
  const quote = quoteAddStop(state, 0, 'lot-11-21');
  assert.equal(quote.reason, '');
  assert.equal(quote.index, 1);
  assert.ok(quote.blocks > 0 && quote.blocks <= 4, `${quote.blocks} new blocks`);
  assert.equal(quote.price, TRACK.base + quote.blocks * perBlock);
  const cash = state.cash;
  assert.equal(state.cash, cash, 'a quote charges nothing');
  assert.equal(addStop(state, 0, 'lot-11-21').ok, true);
  assert.equal(state.cash, cash - quote.price);
  const [line] = state.lines;
  assert.deepEqual(line.stops, ['republic:1', 'lot-11-21:1', 'trinity:1']);
  line.segments.forEach((segment, i) => {
    assert.deepEqual(segment[0], coord(LOT[line.stops[i].split(':')[0]]));
    assert.deepEqual(segment.at(-1), coord(LOT[line.stops[i + 1].split(':')[0]]));
  });
  assert.equal(line.length, line.segments.reduce((sum, segment) =>
    sum + segment.reduce((run, point, i) => run + (i ? Math.abs(point.x - segment[i - 1].x) + Math.abs(point.y - segment[i - 1].y) : 0), 0), 0));
});

test('a station past the end extends the line at tunnel prices, and a bare entrance includes its boxes', () => {
  const state = network();
  station(state, 'seaholm');
  const quote = quoteAddStop(state, 0, 'seaholm');
  assert.equal(quote.reason, '');
  assert.equal(quote.index, 0);
  assert.deepEqual(quote.works.map(work => work.what), ['concourse', 'platform']);
  assert.equal(quote.price, quote.track + concoursePrice(1) + platformPrice(1));
  assert.equal(quote.track, TRACK.base + quote.blocks * perBlock);
  assert.equal(addStop(state, 0, 'seaholm').ok, true);
  assert.equal(state.lines[0].stops[0], 'seaholm:1');
  assert.ok(platformFor(state, 'seaholm:1'));
  assert.equal(platformFor(state, 'seaholm:1').line, 0);
});

test('only lines that run near a station are offered, and short cash still shows the price', () => {
  const state = network();
  station(state, 'ut-west', 'x');
  assert.deepEqual(stopOptions(state, 'ut-west'), []);
  assert.match(quoteAddStop(state, 0, 'nowhere').reason, /entrance/);
  station(state, 'lot-11-21', 'x');
  state.cash = 10;
  const [offer] = stopOptions(state, 'lot-11-21');
  assert.equal(offer.quote.reason, 'Insufficient cash');
  assert.ok(offer.quote.price > 10);
  assert.equal(addStop(state, 0, 'lot-11-21').ok, false);
  assert.equal(state.cash, 10);
  assert.equal(state.lines[0].stops.length, 2);
});

test('taking a stop off rejoins its neighbours through its platform; terminals drop their tunnel', () => {
  const state = network();
  station(state, 'warehouse', 'x');
  addStop(state, 0, 'warehouse');
  const before = structuredClone(state.lines[0]);
  const cash = state.cash;
  assert.equal(quoteRemoveStop(state, 0, 'warehouse:1').price, 0);
  assert.equal(removeStop(state, 0, 'warehouse:1').ok, true);
  assert.equal(state.cash, cash);
  assert.deepEqual(state.lines[0].stops, ['republic:1', 'trinity:1']);
  assert.equal(state.lines[0].length, before.length);
  assert.deepEqual(state.lines[0].segments, [railPath([coord(LOT.republic)], coord(LOT.trinity), 'x', 'x')]);
  assert.equal(platformFor(state, 'warehouse:1').line, null);
  assert.deepEqual(state.stations.warehouse.lines, []);
  assert.match(removeStop(state, 0, 'trinity:1').reason, /two stops/);
  // Back on for free: the tunnel still runs through the platform.
  assert.equal(quoteAddStop(state, 0, 'warehouse').price, 0);
  addStop(state, 0, 'warehouse');
  assert.equal(removeStop(state, 0, 'trinity:1').ok, true);
  assert.deepEqual(state.lines[0].stops, ['republic:1', 'warehouse:1']);
  assert.equal(state.lines[0].segments.length, 1);
  assert.equal(platformFor(state, 'trinity:1').line, null);
});

test('riders route through a new stop and no one is left waiting for a train that skips them', () => {
  const state = network();
  for (let i = 0; i < 400; i++) tickSandbox(state, .1);
  station(state, 'warehouse', 'x');
  addStop(state, 0, 'warehouse');
  const adjacent = (line, a, b) => line.stops.some((stop, i) => i && [line.stops[i - 1], stop].includes(a) && [line.stops[i - 1], stop].includes(b));
  for (const person of state.people) {
    for (const edge of person.path.slice(person.edge + (person.aboard ? 1 : 0))) {
      if (edge.mode === 'train') assert.ok(adjacent(state.lines[0], edge.from, edge.to));
    }
  }
  assert.ok(routeBetween(state, 'warehouse', 'trinity').some(edge => edge.mode === 'train' && edge.from === 'warehouse:1'));
  const trips = state.trips;
  for (let i = 0; i < 1500; i++) tickSandbox(state, .1);
  assert.ok(state.trips > trips);
  assert.ok(state.lines[0].stop >= 0 && state.lines[0].stop < state.lines[0].stops.length);
});

test('a joined line saves and loads, and saves from before joins still load', () => {
  const state = network();
  station(state, 'lot-11-21', 'x');
  addStop(state, 0, 'lot-11-21');
  const loaded = loadSandbox(JSON.stringify(state));
  assert.deepEqual(loaded.lines[0].stops, state.lines[0].stops);
  assert.deepEqual(loaded.lines[0].segments, state.lines[0].segments);
  assert.equal(quoteAddStop(loaded, 0, 'lot-11-21').reason, 'Already on this line');
  const old = network();
  const reloaded = loadSandbox(JSON.stringify(old));
  station(reloaded, 'warehouse', 'x');
  assert.equal(addStop(reloaded, 0, 'warehouse').ok, true);
});
