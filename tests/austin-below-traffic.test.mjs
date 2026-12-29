import assert from 'node:assert/strict';
import test from 'node:test';
import { FOOTPRINTS, MAP, PARCELS, coord } from '../austin-below/districts.mjs';
import { CAR, CURB, CURB_DRIVES, LANE, PARK, ROAD_WIDTH, STATION_BOX, carPose, createStreets, garageDrives, highwayPose,
  lotWindow, onRoadway, parkingBays, walkPath } from '../austin-below/streets.mjs';

// Every real building piece low enough for a car to hit, indexed by the blocks its outline touches.
function buildingIndex(map, skip = () => false) {
  const index = new Map();
  for (const cell of map.cells) {
    for (const [, low, , ...flat] of cell.b ?? []) {
      if (low > 6 || skip(cell)) continue;
      const xs = flat.filter((_, i) => i % 2 === 0);
      const ys = flat.filter((_, i) => i % 2 === 1);
      const piece = { flat, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), cell };
      for (let x = Math.floor(piece.x0); x <= Math.floor(piece.x1); x++) {
        for (let y = Math.floor(piece.y0); y <= Math.floor(piece.y1); y++) {
          const id = `${x}:${y}`;
          if (!index.has(id)) index.set(id, []);
          index.get(id).push(piece);
        }
      }
    }
  }
  return index;
}

function insidePolygon(flat, x, y) {
  let found = false;
  for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) {
    const [ax, ay, bx, by] = [flat[i], flat[i + 1], flat[j], flat[j + 1]];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) found = !found;
  }
  return found;
}

const hitBuilding = (index, p, skip = () => false) => (index.get(`${Math.floor(p.x)}:${Math.floor(p.y)}`) ?? [])
  .find(piece => !skip(piece) && p.x > piece.x0 && p.x < piece.x1 && p.y > piece.y0 && p.y < piece.y1 && insidePolygon(piece.flat, p.x, p.y));

// Points every .01 along a drive, with the direction the car moves there.
function* samples(path) {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const steps = Math.max(1, Math.ceil((Math.abs(b.x - a.x) + Math.abs(b.y - a.y)) / .01));
    for (let s = 0; s <= steps; s++) {
      yield { x: a.x + (b.x - a.x) * s / steps, y: a.y + (b.y - a.y) * s / steps, dx: Math.sign(b.x - a.x), dy: Math.sign(b.y - a.y) };
    }
  }
}

// Mid-block on a street, a moving car keeps right: east-bound south of the line, south-bound west of it.
function keepsRight(p) {
  if (p.dx && !p.dy) {
    const across = p.y - Math.round(p.y);
    const midBlock = Math.abs(p.x - Math.round(p.x)) > ROAD_WIDTH;
    return !midBlock || Math.abs(across) < .02 || Math.sign(across) === p.dx;
  }
  if (p.dy && !p.dx) {
    const across = p.x - Math.round(p.x);
    const midBlock = Math.abs(p.y - Math.round(p.y)) > ROAD_WIDTH;
    return !midBlock || Math.abs(across) < .02 || Math.sign(across) === -p.dy;
  }
  return true;
}

const BUILDINGS = buildingIndex(MAP);
const ON_ASPHALT = CAR.width / 2;

test('kerb-parked cars sit wholly on the asphalt, never in a travel lane centre', () => {
  assert.ok(PARK + CAR.width / 2 <= ROAD_WIDTH / 2);
  assert.ok(PARK > LANE);
  for (const drive of CURB_DRIVES) assert.ok(onRoadway(drive.parked, ON_ASPHALT), `parked at ${drive.parked.x},${drive.parked.y}`);
});

test('every street car stays on the roadway, in its lane, and out of every standing building', () => {
  assert.ok(CURB_DRIVES.length > 20);
  for (const drive of CURB_DRIVES) {
    assert.ok(drive.inbound.length > 3 && drive.outbound.length > 3, `drive ${drive.index} has a real route`);
    for (const path of [drive.inbound, drive.outbound]) {
      for (const p of samples(path)) {
        assert.ok(onRoadway(p, ON_ASPHALT), `drive ${drive.index} leaves the road at ${p.x.toFixed(3)},${p.y.toFixed(3)}`);
        assert.ok(!hitBuilding(BUILDINGS, p), `drive ${drive.index} enters ${hitBuilding(BUILDINGS, p)?.cell.name}`);
        assert.ok(keepsRight(p), `drive ${drive.index} on the wrong side at ${p.x.toFixed(3)},${p.y.toFixed(3)}`);
      }
    }
  }
});

test('garage cars only leave the road into their own cleared station block, clear of the station and tower', () => {
  const footprints = [undefined, ...Object.keys(FOOTPRINTS)];
  let bayLots = 0;
  let rampLots = 0;
  let stubs = 0;
  for (const [n, lot] of PARCELS.entries()) {
    const footprint = footprints[n % footprints.length];
    const state = { stations: { [lot.id]: { parking: true } }, holdings: { [lot.id]: { cleared: true, footprint } } };
    const { bays, ramp, segment } = parkingBays(lot, state);
    const drives = garageDrives(lot, state);
    if (!segment) { assert.equal(drives.length, 0, `${lot.id} has no street of its own`); continue; }
    if (!drives.length) { stubs++; continue; }
    assert.equal(drives.length, 3);
    if (ramp) rampLots++; else bayLots++;
    const window = lotWindow(lot.x, lot.y);
    for (const bay of bays) {
      assert.ok(bay.x - CAR.width / 2 > window.x0 && bay.x + CAR.width / 2 < window.x1 &&
        bay.y - CAR.width / 2 > window.y0 && bay.y + CAR.width / 2 < window.y1, `${lot.id} bay on the block`);
    }
    const size = FOOTPRINTS[footprint]?.size ?? 0;
    const blocked = [STATION_BOX, { x0: (1 - size) / 2, y0: (1 - size) / 2, x1: (1 + size) / 2, y1: (1 + size) / 2 }];
    for (const drive of drives) {
      for (const p of samples([...drive.inbound, ...drive.outbound])) {
        const own = p.x > lot.x && p.x < lot.x + 1 && p.y > lot.y && p.y < lot.y + 1 && !onRoadway(p, ON_ASPHALT);
        assert.ok(own || onRoadway(p, ON_ASPHALT), `${lot.id} car off road outside its block at ${p.x.toFixed(3)},${p.y.toFixed(3)}`);
        const hit = hitBuilding(BUILDINGS, p, piece => piece.cell.x === lot.x && piece.cell.y === lot.y);
        assert.ok(!hit, `${lot.id} car enters ${hit?.cell.name}`);
        if (!own) continue;
        const rx = p.x - lot.x;
        const ry = p.y - lot.y;
        assert.ok(!blocked.some(b => rx > b.x0 - .018 && rx < b.x1 + .018 && ry > b.y0 - .018 && ry < b.y1 + .018),
          `${lot.id} (${footprint}) car drives through the station or tower at ${p.x.toFixed(3)},${p.y.toFixed(3)}`);
      }
      if (ramp) {
        const trace = Array.from({ length: 400 }, (_, t) => carPose(drive, t * .25));
        assert.ok(trace.some(pose => pose === null) && trace.every(pose => !pose?.parked), 'a garage car is hidden while parked');
      }
    }
  }
  assert.ok(bayLots > 100 && rampLots > 0 && stubs < 10, `${bayLots} lots with bays, ${rampLots} with ramps, ${stubs} cut off`);
});

test('people walk the sidewalks and crosswalks, never through a standing building', () => {
  const spots = PARCELS.map(coord);
  for (let i = 0; i < 600; i++) {
    const a = spots[(i * 7) % spots.length];
    const b = spots[(i * 13 + 5) % spots.length];
    const path = walkPath(a, b);
    assert.ok(path.length > 2, `a walk from ${a.x},${a.y} to ${b.x},${b.y} follows the streets`);
    // Between leaving the first block and reaching the last one: sidewalks only.
    for (const p of samples(path.slice(3, -3))) assert.ok(!hitBuilding(BUILDINGS, p), `walk enters ${hitBuilding(BUILDINGS, p)?.cell.name}`);
  }
});

const fake = {
  width: 4, height: 3,
  cells: Array.from({ length: 12 }, (_, i) => ({ x: i % 4, y: Math.floor(i / 4), b: [] })),
  streets: {
    h: [[0, 1], [1, 1], [2, 1], [3, 1], [0, 2], [1, 2], [2, 2]],
    v: [[1, 1], [2, 1], [3, 1], [0, 0], [0, 1]],
    ph: [[1, 0], [2, 0], [1, 1]],
    pv: [[2, 0]],
  },
  highway: [{ pts: [3.6, 0, 3.6, 1.5, 4.2, 3], z: 9, w: .4, lanes: 4 }],
};

test('pedestrian malls are for walking only', () => {
  const streets = createStreets(fake);
  assert.equal(streets.PED_SEGMENTS.length, 3, 'a mall that is also a street stays a street');
  assert.ok(streets.ROAD_SEGMENTS.every(({ a, axis }) => !(axis === 'x' && a.y === 0)));
  // From the block north of the mall to its neighbour, people walk the mall, not round the streets.
  const walk = streets.walkPath({ x: 1.5, y: .3 }, { x: 2.5, y: .3 });
  assert.ok(walk.length > 1);
  const length = walk.reduce((sum, p, i) => sum + (i ? Math.abs(p.x - walk[i - 1].x) + Math.abs(p.y - walk[i - 1].y) : 0), 0);
  assert.ok(length < 2.5, `walk of ${length.toFixed(2)}`);
  assert.ok(walk.some(p => Math.abs(p.y) < .1), 'walks along the mall');
  const window = streets.lotWindow(1, 0);
  assert.ok(window.y0 === CURB && window.x1 === 2 - CURB, 'buildings stay off the mall');
});

// A ladder of streets with a dead-end spur at x = 8 whose kerb car must turn round on it.
const ladder = {
  cells: Array.from({ length: 48 }, (_, i) => ({ x: i % 16, y: Math.floor(i / 16), b: [] })),
  streets: {
    h: [...Array.from({ length: 16 }, (_, x) => [x, 0]), ...Array.from({ length: 16 }, (_, x) => [x, 1])],
    v: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [8, 1], [8, 2], ...Array.from({ length: 12 }, (_, i) => [i + 5, 0])],
  },
};

test('dead ends turn cars around in their own lanes, and small maps work', () => {
  const streets = createStreets(ladder);
  assert.ok(streets.CURB_DRIVES.length >= 4);
  const uTurn = streets.CURB_DRIVES.flatMap(drive => drive.inbound).some((p, i, all) => i &&
    Math.abs(p.y - 2) < 1e-9 && Math.abs(all[i - 1].y - 2) < 1e-9 && Math.abs(all[i - 1].x - (8 - LANE)) < 1e-9 && Math.abs(p.x - (8 + LANE)) < 1e-9);
  assert.ok(uTurn, 'the spur car turns round across the road, lane to lane');
  for (const drive of streets.CURB_DRIVES) {
    for (const path of [drive.inbound, drive.outbound]) {
      for (const p of samples(path)) {
        assert.ok(streets.onRoadway(p, ON_ASPHALT), `fake drive leaves the road at ${p.x.toFixed(3)},${p.y.toFixed(3)}`);
        assert.ok(keepsRight(p));
      }
    }
  }
  const empty = createStreets({ cells: [], streets: { v: [], h: [] } });
  assert.deepEqual(empty.CURB_DRIVES, []);
  assert.deepEqual(empty.HIGHWAY_DRIVES, []);
  assert.deepEqual(empty.garageDrives({ id: 'x', x: 0, y: 0 }), []);
  assert.equal(empty.walkPath({ x: .5, y: .5 }, { x: 1.5, y: .5 }).length, 2);
});

test('highway cars drive the deck at its height on the right-hand carriageway, in stop-and-go traffic', () => {
  const { HIGHWAY_DRIVES } = createStreets(fake);
  assert.ok(HIGHWAY_DRIVES.length >= 4);
  const deck = fake.highway[0];
  for (const drive of HIGHWAY_DRIVES) {
    const poses = Array.from({ length: 80 }, (_, t) => highwayPose(drive, t * .2));
    for (const pose of poses) {
      assert.equal(pose.z, deck.z);
      // Distance to the deck centre line (two straight pieces).
      const [x0, y0, x1, y1, x2, y2] = deck.pts;
      const near = (ax, ay, bx, by) => {
        const t = Math.max(0, Math.min(1, ((pose.x - ax) * (bx - ax) + (pose.y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
        return Math.hypot(pose.x - ax - t * (bx - ax), pose.y - ay - t * (by - ay));
      };
      const off = Math.min(near(x0, y0, x1, y1), near(x1, y1, x2, y2));
      assert.ok(off > .01 && off < deck.w / 2 + .01, `on the deck, off the centre line (${off.toFixed(3)})`);
      if (Math.abs(pose.y - 1.5) > .3 && pose.y < 1.5) {
        // North piece runs along x = 3.6: south-bound keeps west of it, north-bound east.
        assert.equal(Math.sign(pose.x - 3.6), pose.dy > 0 ? -1 : 1);
      }
    }
    const moved = poses.slice(1).map((pose, i) => Math.hypot(pose.x - poses[i].x, pose.y - poses[i].y));
    assert.ok(Math.min(...moved) < Math.max(...moved) / 3, 'traffic slows and speeds up');
  }
  assert.deepEqual(createStreets({ cells: [], streets: {} }).HIGHWAY_DRIVES, []);
});

test('the street network builds quickly', () => {
  const start = performance.now();
  createStreets(MAP);
  assert.ok(performance.now() - start < 250);
});
