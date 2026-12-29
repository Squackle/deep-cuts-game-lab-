import assert from 'node:assert/strict';
import test from 'node:test';
import { LOT, MAP, PARCELS, parcelAt } from '../austin-below/districts.mjs';
import { buildOnLot, demolitionPrice, loadSandbox, newSandbox, quoteBuild, siteNeedsClearing } from '../austin-below/sandbox.mjs';
import { CURB_DRIVES, INTERSECTIONS, ROAD_WIDTH, SIDEWALK, carPose, civicLand,
  garageDrives, lotWindow, onStreet, parkingBays, walkPath } from '../austin-below/streets.mjs';

const hasStreet = (axis, x, y) => MAP.streets[axis].some(([sx, sy]) => sx === x && sy === y);

test('the map is real downtown: Congress Avenue runs from the lake to the Capitol, whose grounds are not for sale', () => {
  const congress = MAP.corridor.x;
  assert.equal(MAP.columns[congress], 'Congress');
  const first = MAP.rows.indexOf('11th');
  const last = MAP.rows.indexOf('Cesar Chavez');
  for (let y = first; y < last; y++) assert.ok(hasStreet('v', congress, y), `Congress Avenue between rows ${y} and ${y + 1}`);
  const [cx, cy] = MAP.capitol.map(Math.floor);
  assert.ok(civicLand(cx, cy), 'the Capitol stands on its grounds');
  assert.equal(parcelAt(cx, cy), undefined);
  assert.ok(MAP.credit.includes('OpenStreetMap'));
  const tallest = PARCELS.filter(lot => lot.existing).reduce((best, lot) => lot.existing.floors > best.existing.floors ? lot : best);
  assert.ok(tallest.existing.floors >= 50, `${tallest.name} is among the real towers`);
});

test('pedestrians walk alongside the road and cross it at an intersection', () => {
  const pair = PARCELS.find(lot => parcelAt(lot.x, lot.y + 1) && hasStreet('h', lot.x, lot.y + 1) &&
    hasStreet('v', lot.x, lot.y) && hasStreet('v', lot.x + 1, lot.y) && hasStreet('v', lot.x, lot.y + 1) && hasStreet('v', lot.x + 1, lot.y + 1));
  const line = pair.y + 1;
  const points = walkPath({ x: pair.x + .5, y: pair.y + .5 }, { x: pair.x + .5, y: line + .5 });
  assert.ok(points.some((point, i) => i > 0 && Math.abs(point.y - (line - SIDEWALK)) < 1e-9 &&
    points[i - 1].y === point.y && point.x !== points[i - 1].x), 'parallel sidewalk leg before crossing');
  const crossings = points.slice(1).map((point, index) => [points[index], point])
    .filter(([a, b]) => (a.y < line && b.y > line) || (b.y < line && a.y > line));
  assert.equal(crossings.length, 1);
  const [[a, b]] = crossings;
  assert.equal(a.x, b.x);
  assert.ok([pair.x, pair.x + 1].some(x => Math.abs(Math.abs(a.x - x) - SIDEWALK) < .0001));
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
  const window = lotWindow(station.x, station.y);
  for (const bay of parkingBays(station).bays) assert.ok(bay.x > window.x0 && bay.x < window.x1 && bay.y > window.y0 && bay.y < window.y1, 'bays sit on the block');
  const trace = Array.from({ length: 150 }, (_, tick) => carPose(drives[0], tick * .5));
  assert.ok(trace.some(pose => pose?.parked && pose.x === drives[0].parked.x && pose.y === drives[0].parked.y));
  const parking = trace.findIndex(pose => pose?.parked);
  assert.ok(trace.slice(parking + 1).some(pose => pose && !pose.parked), 'parked car leaves again');
  assert.ok(INTERSECTIONS.length > 300);
});

test('every dry block is buyable except civic grounds, with demolition required where real buildings stand', () => {
  for (const cell of MAP.cells) assert.equal(Boolean(parcelAt(cell.x, cell.y)), !cell.civic);
  const lakeRow = MAP.rows.indexOf('Cesar Chavez') + 1;
  assert.equal(parcelAt(Math.floor(MAP.width / 2), lakeRow), undefined, 'the lake is not for sale');
  const state = newSandbox();
  const vacant = PARCELS.find(lot => !lot.existing);
  const occupied = PARCELS.find(lot => lot.existing && lot.existing.floors <= 3 && !lot.featured);
  assert.ok(!vacant.existing && occupied.existing.occupants > 0 && occupied.buildings.length > 0);
  assert.equal(buildOnLot(state, vacant.id, 'parcel').ok, true);
  assert.equal(buildOnLot(state, vacant.id, 'tower', 'compact').ok, true);
  assert.equal(buildOnLot(state, occupied.id, 'parcel').ok, true);
  assert.equal(siteNeedsClearing(state, occupied.id), true);
  assert.match(quoteBuild(state, occupied.id, 'entrance').reason, /Remove/);
  assert.match(quoteBuild(state, occupied.id, 'tower', 'compact').reason, /Remove/);
  const initial = state.cash;
  const removal = demolitionPrice(state, occupied.id);
  assert.ok(removal === occupied.existing.removal && removal >= 500, 'clearing a real block costs real money, by its floor space');
  assert.equal(buildOnLot(state, occupied.id, 'demolish').ok, true);
  assert.equal(state.cash, initial - removal);
  assert.equal(buildOnLot(state, occupied.id, 'demolish').ok, false);
  state.progress.portfolio = true;
  assert.equal(buildOnLot(state, occupied.id, 'tower', 'compact').ok, true);
});

test('station upgrades require their respective modules and retain existing sandbox saves', () => {
  const base = newSandbox();
  base.progress.metro = true;
  const id = 'library';
  assert.equal(buildOnLot(base, id, 'parcel').ok, true);
  if (siteNeedsClearing(base, id)) assert.equal(buildOnLot(base, id, 'demolish').ok, true);
  assert.equal(buildOnLot(base, id, 'entrance').ok, true);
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
