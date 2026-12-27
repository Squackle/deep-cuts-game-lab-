import assert from 'node:assert/strict';
import test from 'node:test';
import { LAKE, LOT, WIDTH, parcelAt } from '../austin-below/districts.mjs';
import { buildOnLot, loadSandbox, newSandbox, quoteBuild, siteNeedsClearing } from '../austin-below/sandbox.mjs';
import { CAPITOL_GROUNDS, CURB_DRIVES, INTERSECTIONS, ROAD_WIDTH, SIDEWALK, carPose, civicLand,
  garageDrives, onStreet, parkingBays, walkPath } from '../austin-below/streets.mjs';

test('Congress Avenue meets a real junction and ends at the Capitol lawn', () => {
  const squared = INTERSECTIONS.find(point => point.x === 3 && point.y === 5);
  assert.equal(Object.keys(squared.legs).length, 4);
  const northGate = INTERSECTIONS.find(point => point.x === 12 && point.y === 7);
  assert.ok(northGate.legs.north && !northGate.legs.south);
  for (let y = CAPITOL_GROUNDS.y + .4; y < 9.7; y += .2) {
    assert.equal(onStreet({ x: 12, y }, ROAD_WIDTH / 2), false, 'Capitol axis through lawn is pedestrian-only');
  }
});

test('pedestrians walk alongside the road and cross it at an intersection', () => {
  const points = walkPath({ x: 4.5, y: 4.5 }, { x: 4.5, y: 5.5 });
  assert.ok(points.some((point, i) => i > 0 && point.y === 5 - SIDEWALK &&
    points[i - 1].y === point.y && point.x !== points[i - 1].x), 'parallel sidewalk leg before crossing');
  const crossings = points.slice(1).map((point, index) => [points[index], point])
    .filter(([a, b]) => (a.y < 5 && b.y > 5) || (b.y < 5 && a.y > 5));
  assert.equal(crossings.length, 1);
  const [[a, b]] = crossings;
  assert.equal(a.x, b.x);
  assert.ok([3, 7].some(x => Math.abs(Math.abs(a.x - x) - SIDEWALK) < .0001));
});

test('drivers use many road routes and spend time parked at matching station bays', () => {
  assert.ok(CURB_DRIVES.length > 20);
  const streetCar = Array.from({ length: 130 }, (_, tick) => carPose(CURB_DRIVES[1], tick * .5)).filter(Boolean);
  assert.ok(streetCar.some(pose => !pose.parked && onStreet(pose, ROAD_WIDTH / 2)));
  assert.ok(streetCar.some(pose => pose.parked));
  const station = LOT.seaholm;
  const drives = garageDrives(station);
  assert.equal(drives.length, 3);
  assert.deepEqual(drives.map(drive => drive.parked), parkingBays(station).bays);
  const trace = Array.from({ length: 150 }, (_, tick) => carPose(drives[0], tick * .5));
  assert.ok(trace.some(pose => pose?.parked && pose.x === drives[0].parked.x && pose.y === drives[0].parked.y));
  const parking = trace.findIndex(pose => pose?.parked);
  assert.ok(trace.slice(parking + 1).some(pose => pose && !pose.parked), 'parked car leaves again');
});

test('all dry city grid lots are buyable except civic grounds, with demolition required on occupied land', () => {
  for (let y = 0; y < LAKE; y++) {
    for (let x = 0; x < WIDTH; x++) assert.equal(Boolean(parcelAt(x, y)), !civicLand(x, y));
  }
  assert.equal(parcelAt(7, LAKE), undefined);
  const state = newSandbox();
  const vacant = parcelAt(5, 16);
  const occupied = parcelAt(3, 15);
  assert.ok(!vacant.existing && occupied.existing.occupants > 0);
  assert.equal(buildOnLot(state, vacant.id, 'parcel').ok, true);
  assert.equal(buildOnLot(state, vacant.id, 'tower', 'compact').ok, true);
  assert.equal(buildOnLot(state, occupied.id, 'parcel').ok, true);
  assert.equal(siteNeedsClearing(state, occupied.id), true);
  assert.match(quoteBuild(state, occupied.id, 'entrance').reason, /Remove/);
  assert.match(quoteBuild(state, occupied.id, 'tower', 'compact').reason, /Remove/);
  const initial = state.cash;
  assert.equal(buildOnLot(state, occupied.id, 'demolish').ok, true);
  assert.equal(state.cash, initial - occupied.existing.removal);
  assert.equal(buildOnLot(state, occupied.id, 'demolish').ok, false);
  state.progress.portfolio = true;
  assert.equal(buildOnLot(state, occupied.id, 'tower', 'compact').ok, true);
});

test('station upgrades require their respective modules and retain existing sandbox saves', () => {
  const base = newSandbox();
  base.progress.metro = true;
  const id = 'library';
  for (const what of ['parcel', 'entrance']) assert.equal(buildOnLot(base, id, what).ok, true);
  const state = loadSandbox(JSON.stringify(base));
  assert.deepEqual(state, base);
  assert.equal(siteNeedsClearing(state, id), false);
  for (const what of ['canopy', 'elevator', 'parking']) {
    assert.equal(buildOnLot(state, id, what).ok, true);
    assert.equal(buildOnLot(state, id, what).ok, false);
    assert.equal(state.stations[id][what], true);
  }
  assert.match(quoteBuild(state, id, 'extension', { depth: 1 }).reason, /concourse/);
  assert.equal(buildOnLot(state, id, 'concourse', { depth: 1 }).ok, true);
  assert.match(quoteBuild(state, id, 'extension', { depth: 1 }).reason, /platform/);
  assert.equal(buildOnLot(state, id, 'escalator', { depth: 1 }).ok, true);
  assert.equal(buildOnLot(state, id, 'platform', { depth: 1, axis: 'x' }).ok, true);
  assert.equal(buildOnLot(state, id, 'extension', { depth: 1 }).ok, true);
  assert.equal(state.stations[id].levels[1].extension, true);
});
