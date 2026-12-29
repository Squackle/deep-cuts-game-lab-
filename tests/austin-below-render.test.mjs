import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

// The city renderer runs here on a recording stand-in for the browser's 2D canvas: what it
// checks is the drawing order, the depth rules and picking, not pixels.
function fakeContext() {
  const target = { calls: {} };
  return new Proxy(target, {
    get(store, key) {
      if (key in store) return store[key];
      if (key === 'createRadialGradient' || key === 'createLinearGradient') return () => ({ addColorStop() {} });
      return () => {
        store.calls[key] = (store.calls[key] ?? 0) + 1;
      };
    },
    set(store, key, value) {
      store[key] = value;
      return true;
    },
  });
}
function fakeCanvas(width = 1, height = 1) {
  const ctx = fakeContext();
  return { width, height, ctx, getContext: () => ctx, getBoundingClientRect: () => ({ width, height }) };
}
globalThis.document ??= { createElement: () => fakeCanvas() };
globalThis.devicePixelRatio ??= 1;
globalThis.Path2D ??= class { moveTo() {} lineTo() {} closePath() {} };

const SOURCE = fileURLToPath(new URL('../austin-below/', import.meta.url));
const { MAP } = await import(pathToFileURL(join(SOURCE, 'map-data.mjs')));

// A copy of the game whose map data is swapped for a test map.
const copies = [];
async function gameWith(map) {
  const dir = mkdtempSync(join(tmpdir(), 'austin-below-render-'));
  copies.push(dir);
  for (const name of readdirSync(SOURCE).filter(file => file.endsWith('.mjs'))) cpSync(join(SOURCE, name), join(dir, name));
  writeFileSync(join(dir, 'map-data.mjs'), `export const MAP = ${JSON.stringify(map)};\n`);
  return load(dir);
}
async function load(dir) {
  const url = file => pathToFileURL(join(dir, file)).href;
  const { createMap } = await import(url('city-map.mjs'));
  const { newSandbox, tickSandbox } = await import(url('sandbox.mjs'));
  const districts = await import(url('districts.mjs'));
  return { createMap, newSandbox, tickSandbox, districts };
}
test.after(() => copies.forEach(dir => rmSync(dir, { recursive: true, force: true })));

const SETTINGS = { selected: null, depth: 0, hover: null, keyboard: null, xray: false, land: false };
function view(game, { width = 1400, height = 900, quarter = 0, zoom = 1, at = null, seconds = 30 } = {}) {
  const canvas = fakeCanvas(width, height);
  const map = game.createMap(canvas);
  const state = game.newSandbox();
  for (let t = 0; t < seconds * 10; t++) game.tickSandbox(state, .1);
  map.camera.quarter = quarter;
  map.camera.zoom = zoom;
  map.draw(state, SETTINGS);
  if (at) {
    const point = map.project(...at);
    map.pan(width / 2 - point.x, height / 2 - point.y);
    // Rebuild the cached city at the new camera (the quarter is part of its key).
    map.camera.quarter = (quarter + 1) % 4;
    map.draw(state, SETTINGS);
    map.camera.quarter = quarter;
    map.draw(state, SETTINGS);
  }
  return { map, state, canvas };
}
const overlap = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
function inside(points, x, y) {
  let found = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i];
    const b = points[j];
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) found = !found;
  }
  return found;
}

const real = await load(SOURCE);

test('in all four views, everything that overlaps on screen is drawn back to front', () => {
  for (let quarter = 0; quarter < 4; quarter++) {
    const { map } = view(real, { quarter });
    const { statics, compare } = map.inspect();
    assert.ok(statics.length > 500, 'the real city is drawn');
    let pairs = 0;
    let wrong = 0;
    statics.forEach((a, i) => {
      for (let j = i + 1; j < statics.length; j++) {
        const b = statics[j];
        if (!overlap(a.box, b.box)) continue;
        pairs++;
        if (compare(a, b) > 0) wrong++;
      }
    });
    // Only odd footprints that hide each other both ways can break the rule.
    assert.ok(wrong <= pairs * .005, `view ${quarter}: ${wrong} of ${pairs} overlapping pairs out of order`);
  }
});

test('the Capitol\'s wings sit beside the rotunda in every view, with the dome on top and trees around it in order', () => {
  for (let quarter = 0; quarter < 4; quarter++) {
    const { map } = view(real, { quarter, zoom: 6, at: MAP.capitol });
    const { statics, compare } = map.inspect();
    const index = name => statics.findIndex(item => item.name === name);
    const centre = index('capitol:centre');
    const dome = index('capitol:dome');
    assert.ok(centre >= 0 && dome > centre, `view ${quarter}: the dome is drawn after the building under it`);
    for (const wing of ['capitol:west-wing', 'capitol:east-wing']) {
      const at = index(wing);
      const nearer = compare(statics[at], statics[centre]) > 0;
      assert.equal(at > centre, nearer, `view ${quarter}: ${wing} is drawn ${nearer ? 'after' : 'before'} the centre`);
    }
    const parts = statics.filter(item => item.name?.startsWith('capitol'));
    for (const tree of statics.filter(item => item.canopy)) {
      for (const part of parts) {
        if (!overlap(tree.box, part.box)) continue;
        const treeFirst = statics.indexOf(tree) < statics.indexOf(part);
        assert.equal(treeFirst, compare(tree, part) < 0, `view ${quarter}: a tree and the Capitol overlap in the wrong order`);
      }
    }
  }
});

test('cars and walkers behind a building are covered by it', () => {
  let checked = 0;
  for (let quarter = 0; quarter < 4; quarter++) {
    const { map } = view(real, { quarter, zoom: 4, at: [8, 21], seconds: 45 });
    const { statics, layers, compare, shift } = map.inspect();
    const movers = layers.filter(item => item.kind === 'car' || item.kind === 'walker');
    assert.ok(movers.length > 10, 'traffic and walkers are drawn');
    for (const mover of movers) {
      const [x0, y0, x1, y1] = mover.box;
      const cx = ((x0 + x1) / 2 - shift.x) / shift.k;
      const cy = ((y0 + y1) / 2 - shift.y) / shift.k;
      const at = layers.indexOf(mover);
      for (const item of statics) {
        if (!item.cover || cx < item.box[0] || cx > item.box[2] || cy < item.box[1] || cy > item.box[3]) continue;
        if (compare(mover, item) >= 0 || !inside(item.cover, cx, cy)) continue;
        const copy = layers.findIndex(layer => layer.of === item);
        assert.ok(copy > at, `view ${quarter}: a ${mover.kind} shows through the building in front of it`);
        checked++;
      }
    }
  }
  assert.ok(checked > 0, 'some moving thing passed behind a building');
});

test('every standing real building can be picked by its roof, front to back, in every view', () => {
  for (let quarter = 0; quarter < 4; quarter++) {
    const { map } = view(real, { quarter, seconds: 0 });
    const { hits } = map.inspect();
    const tallest = [...hits].sort((a, b) => b.piece.top - a.piece.top).slice(0, 12);
    let found = 0;
    for (const item of tallest) {
      const { piece } = item;
      const roof = map.project(piece.cx, piece.cy, piece.high - 1);
      const picked = map.pick(roof.x, roof.y, 0).id;
      if (picked === piece.id) found++;
      // Whatever was picked instead stands in front of it, or is a named lot's marker.
      else assert.ok(real.districts.LOT[picked]?.featured || hits.slice(hits.indexOf(item) + 1).some(other => other.piece.id === picked),
        `view ${quarter}: ${piece.id} hidden by nothing`);
    }
    assert.ok(found >= 10, `view ${quarter}: ${found} of the 12 tallest towers picked by their roofs`);
  }
  const waterline = real.districts.PARCELS.find(lot => lot.x === 14 && lot.y === 25 && lot.existing);
  if (waterline) {
    for (let quarter = 0; quarter < 4; quarter++) {
      const { map } = view(real, { quarter, seconds: 0 });
      const piece = map.inspect().hits.filter(item => item.piece.id === waterline.id).map(item => item.piece)
        .sort((a, b) => b.top - a.top)[0];
      assert.ok(piece, 'Waterline is drawn and pickable');
      const top = map.project(piece.cx, piece.cy, piece.top - 1);
      assert.equal(map.pick(top.x, top.y, 0).id, waterline.id, `view ${quarter}: Waterline picked by its crown`);
    }
  }
});

test('a lot hidden behind a tower is reached by tapping again, or by turning the map', () => {
  const { map } = view(real, { zoom: 5, at: [8, 21] });
  const { hits } = map.inspect();
  // Tap low on a tall tower's front: the tower first, then what's behind it, then the block.
  const tower = [...hits].reverse().find(item => item.piece.high > 60);
  const point = map.project(tower.piece.cx, tower.piece.cy, 4);
  const first = map.pick(point.x, point.y, 0, { cycle: true });
  const second = map.pick(point.x, point.y, 0, { cycle: true });
  assert.ok(first.id);
  if (first.behind > 0) assert.notEqual(second.id, first.id, 'a second tap steps behind');
  assert.equal(map.pick(point.x, point.y, 0).id, first.id, 'hovering never steps');

  // Lots whose block can't be tapped in one view are tappable in another.
  const lots = real.districts.PARCELS.filter(lot => lot.existing);
  const views = [0, 1, 2, 3].map(quarter => view(real, { quarter, seconds: 0 }).map);
  const pickedAt = (quarter, lot) => {
    const ground = views[quarter].project(lot.x + .5, lot.y + .5, 1);
    return views[quarter].pick(ground.x, ground.y, 0).id;
  };
  const hidden = lots.filter(lot => pickedAt(0, lot) !== lot.id).slice(0, 25);
  assert.ok(hidden.length, 'some lots are hidden behind towers in the first view');
  const reached = hidden.filter(lot => [1, 2, 3].some(quarter => pickedAt(quarter, lot) === lot.id));
  assert.ok(reached.length >= hidden.length * .8, `${reached.length} of ${hidden.length} hidden lots reached by turning`);
});

test('the compass follows true north as the map turns', () => {
  const { map } = view(real, { seconds: 0 });
  const angles = [0, 1, 2, 3].map(quarter => {
    map.camera.quarter = quarter;
    return map.north();
  });
  assert.ok(angles[0] > 30 && angles[0] < 70, `north is up and to the right in the first view (${angles[0]})`);
  assert.equal(new Set(angles.map(Math.round)).size, 4);
});

test('the new map layers are optional, and a bigger map still draws', async () => {
  const bare = structuredClone(MAP);
  delete bare.highway;
  delete bare.grounds;
  delete bare.streets.pv;
  delete bare.streets.ph;
  for (const cell of bare.cells) delete cell.icon;
  const plain = await gameWith(bare);
  for (let quarter = 0; quarter < 4; quarter++) {
    const { map } = view(plain, { quarter, seconds: 5 });
    assert.ok(!map.inspect().statics.some(item => item.deck === 'highway'));
  }

  const grown = structuredClone(MAP);
  grown.width += 4;
  grown.height += 6;
  grown.highway = [{ pts: [grown.width - 1, 1, grown.width - 1, grown.height - 2], z: 8, w: .5, lanes: 6 }];
  grown.streets.pv = [[2, 3], [2, 4]];
  grown.streets.ph = [[3, 5]];
  grown.grounds = { lawn: [[9, 13.5, 11, 13.5, 11, 15, 9, 15]], walks: [[10, 13.7, 10, 15]], trees: [[9.4, 14.2], [10.6, 14.4]] };
  const tall = grown.cells.find(cell => !cell.civic && cell.b?.length && cell.existing);
  tall.icon = { piece: 0, style: 'independent', crown: 0 };
  const big = await gameWith(grown);
  for (let quarter = 0; quarter < 4; quarter++) {
    const { map } = view(big, { quarter, seconds: 5 });
    const { statics } = map.inspect();
    assert.ok(statics.some(item => item.deck === 'highway'), 'I-35 is drawn as a deck');
    assert.ok(statics.some(item => item.deck === 'bridge'), 'the lake bridges are drawn');
  }
});

test('the player\'s towers, a selected block and the underground draw in every view', async () => {
  const { buildOnLot } = await import(pathToFileURL(join(SOURCE, 'sandbox.mjs')));
  for (let quarter = 0; quarter < 4; quarter++) {
    const { map, state } = view(real, { quarter, zoom: 5, at: [8, 21], seconds: 0 });
    state.cash = 1e9;
    for (const [what, option] of [['parcel'], ['tower', 'standard'], ['floor', 'offices'], ['floor', 'apartments']]) {
      const result = buildOnLot(state, 'congress', what, option);
      assert.equal(result.ok, true, result.reason);
      if (what === 'parcel') state.holdings.congress.cleared = true;
    }
    const standing = real.districts.PARCELS.find(lot => lot.existing && !state.holdings[lot.id]);
    map.draw(state, { ...SETTINGS, selected: 'congress', hover: standing.id });
    const { layers } = map.inspect();
    assert.ok(layers.some(item => !item.kind && !item.of), 'the player\'s tower is drawn with the moving things');
    map.draw(state, { ...SETTINGS, depth: 1, xray: true });
  }
});

test('a demolition sinks the building into dust over the cached city, then clears; reduced motion skips it', async () => {
  const { buildOnLot } = await import(pathToFileURL(join(SOURCE, 'sandbox.mjs')));
  const { existingOf } = await import(pathToFileURL(join(SOURCE, 'city.mjs')));
  const lot = real.districts.PARCELS.find(item => item.existing && item.existing.floors >= 20 && item.buildings?.length);
  const realNow = performance.now.bind(performance);
  let clock = realNow();
  performance.now = () => clock;
  try {
    const { map, state } = view(real, { zoom: 5, at: [lot.x + .5, lot.y + .5], seconds: 0 });
    state.cash = 1e9;
    buildOnLot(state, lot.id, 'parcel');
    const standing = existingOf(state, lot.id);
    assert.equal(buildOnLot(state, lot.id, 'demolish').ok, true);
    assert.equal(map.demolish(lot.id, standing), true);
    clock += 300;
    map.draw(state, SETTINGS);
    const cached = map.inspect().statics;
    assert.ok(!cached.some(item => item.piece?.id === lot.id), 'the cached city is redrawn once without the building');
    const pieces = map.inspect().layers.filter(item => item.kind === 'wreck').length;
    assert.equal(pieces, lot.buildings.length, 'the falling building is drawn over the cached city, piece by piece');
    assert.ok(map.inspect().layers.some(item => item.kind === 'dust'), 'with dust');
    for (const step of [400, 400, 400, 400]) {
      clock += step;
      map.draw(state, SETTINGS);
      assert.equal(map.inspect().statics, cached, 'and the cache is not rebuilt while it falls');
    }
    clock += 600;
    map.draw(state, SETTINGS);
    assert.equal(map.demolishing(), false, 'the site is clear in under 2.5 seconds');
    assert.ok(!map.inspect().layers.some(item => item.kind === 'dust'));

    globalThis.matchMedia = () => ({ matches: true });
    assert.equal(map.demolish(lot.id, standing), false, 'reduced motion shows the cleared site at once');
  } finally {
    performance.now = realNow;
    delete globalThis.matchMedia;
  }
});
