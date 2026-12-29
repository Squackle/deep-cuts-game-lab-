import { MAP } from './map-data.mjs';

// Real downtown streets: each grid line is a real street, and a block-long piece of it exists
// where the real street does (data/build.py checks OpenStreetMap). One cell is one city block.
export const ROAD_WIDTH = .13;
export const SIDEWALK = .095;
export const CURB = .12;
const LANE = .033;
const SIDES = [-1, 1];

const civic = new Set(MAP.cells.filter(cell => cell.civic).map(cell => `${cell.x}:${cell.y}`));
const dry = new Set(MAP.cells.map(cell => `${cell.x}:${cell.y}`));
// Parks, the Capitol grounds and the UT campus.
export function civicLand(x, y) {
  return civic.has(`${x}:${y}`);
}
export function dryLand(x, y) {
  return dry.has(`${x}:${y}`);
}

export const ROAD_SEGMENTS = [];
export const INTERSECTIONS = [];
const junctions = new Map();
const roadGraph = new Map();
const footGraph = new Map();
const vertical = new Set(MAP.streets.v.map(([x, y]) => `${x}:${y}`));
const horizontal = new Set(MAP.streets.h.map(([x, y]) => `${x}:${y}`));

// The part of a block inside its sidewalks: buildings and towers stand here.
export function lotWindow(x, y) {
  return {
    x0: x + (vertical.has(`${x}:${y}`) ? CURB : 0), y0: y + (horizontal.has(`${x}:${y}`) ? CURB : 0),
    x1: x + 1 - (vertical.has(`${x + 1}:${y}`) ? CURB : 0), y1: y + 1 - (horizontal.has(`${x}:${y + 1}`) ? CURB : 0),
  };
}

function key(point) { return `${point.x.toFixed(3)},${point.y.toFixed(3)}`; }
function dist(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }

function link(graph, a, b) {
  for (const [from, to] of [[a, b], [b, a]]) {
    const id = key(from);
    if (!graph.has(id)) graph.set(id, []);
    graph.get(id).push(to);
  }
}

function junction(x, y) {
  const id = key({ x, y });
  if (!junctions.has(id)) {
    const point = { x, y, legs: {} };
    junctions.set(id, point);
    INTERSECTIONS.push(point);
  }
  return junctions.get(id);
}

function road(a, b, axis) {
  const segment = { a, b, axis };
  ROAD_SEGMENTS.push(segment);
  link(roadGraph, a, b);
  const horizontal = axis === 'x';
  junction(a.x, a.y).legs[horizontal ? 'east' : 'south'] = true;
  junction(b.x, b.y).legs[horizontal ? 'west' : 'north'] = true;
  const [along, across] = horizontal ? ['x', 'y'] : ['y', 'x'];
  for (const side of SIDES) {
    link(footGraph, { [along]: a[along] + SIDEWALK, [across]: a[across] + side * SIDEWALK },
      { [along]: b[along] - SIDEWALK, [across]: b[across] + side * SIDEWALK });
  }
}

for (const [x, y] of MAP.streets.h) road({ x, y }, { x: x + 1, y }, 'x');
for (const [x, y] of MAP.streets.v) road({ x, y }, { x, y: y + 1 }, 'y');

for (const { x, y } of INTERSECTIONS) {
  for (const offset of SIDES) {
    const dx = x + offset * SIDEWALK;
    const dy = y + offset * SIDEWALK;
    link(footGraph, { x: dx, y: y - SIDEWALK }, { x: dx, y: y + SIDEWALK });
    link(footGraph, { x: x - SIDEWALK, y: dy }, { x: x + SIDEWALK, y: dy });
  }
}

function shortest(graph, start, end) {
  const endKey = key(end);
  const startKey = key(start);
  const points = new Map([[startKey, start]]);
  const from = new Map();
  const costs = new Map([[startKey, 0]]);
  const heap = [[dist(start, end), startKey]];
  const push = item => {
    heap.push(item);
    for (let i = heap.length - 1; i > 0;) {
      const parent = (i - 1) >> 1;
      if (heap[parent][0] <= heap[i][0]) break;
      [heap[parent], heap[i]] = [heap[i], heap[parent]];
      i = parent;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  const closed = new Set();
  while (heap.length) {
    const [, active] = pop();
    if (closed.has(active)) continue;
    closed.add(active);
    if (active === endKey) {
      const route = [end];
      for (let step = endKey; from.has(step);) {
        step = from.get(step);
        route.push(points.get(step));
      }
      return route.reverse();
    }
    for (const point of graph.get(active) ?? []) {
      const next = key(point);
      const cost = costs.get(active) + dist(points.get(active), point);
      if (cost >= (costs.get(next) ?? Infinity)) continue;
      costs.set(next, cost);
      points.set(next, point);
      from.set(next, active);
      push([cost + dist(point, end), next]);
    }
  }
  return [];
}

export function onStreet(point, halfWidth = SIDEWALK + .04) {
  return ROAD_SEGMENTS.some(({ a, b, axis }) => axis === 'x' ?
    point.x >= a.x && point.x <= b.x && Math.abs(point.y - a.y) <= halfWidth :
    point.y >= a.y && point.y <= b.y && Math.abs(point.x - a.x) <= halfWidth);
}

export function nearestStreet(point) {
  let best;
  for (const segment of ROAD_SEGMENTS) {
    const [along, across] = segment.axis === 'x' ? ['x', 'y'] : ['y', 'x'];
    const side = Math.sign(point[across] - segment.a[across]) || 1;
    const projection = {
      [along]: Math.max(segment.a[along] + SIDEWALK, Math.min(segment.b[along] - SIDEWALK, point[along])),
      [across]: segment.a[across] + side * SIDEWALK,
    };
    const cost = dist(point, projection);
    if (!best || cost < best.cost) best = { segment, side, along, across, projection, cost };
  }
  return best;
}

function approach(point) {
  const { segment, side, along, across, projection } = nearestStreet(point);
  const corner = [segment.a, segment.b].map((end, i) => ({
    [along]: end[along] + (i ? -SIDEWALK : SIDEWALK),
    [across]: projection[across],
  })).reduce((best, next) => dist(next, projection) < dist(best, projection) ? next : best);
  const start = { ...point, [across]: Math.floor(point[across]) + (side > 0 ? .2 : .8) };
  return {
    corner,
    path: [start, { ...start, [along]: projection[along] }, projection, corner],
  };
}

const walks = new Map();
export function walkPath(a, b) {
  const id = `${key(a)}:${key(b)}`;
  if (!walks.has(id)) {
    if (walks.size >= 900) walks.clear();
    const first = approach(a);
    const last = approach(b);
    const interior = shortest(footGraph, first.corner, last.corner);
    walks.set(id, dedupe([...first.path, ...interior, ...last.path.reverse()]));
  }
  return walks.get(id);
}

function dedupe(points) {
  return points.filter((point, i) => !i || dist(point, points[i - 1]) > .0001);
}

function offset(a, b) {
  if (a.x !== b.x) return { x: 0, y: Math.sign(b.x - a.x) * LANE };
  return { x: -Math.sign(b.y - a.y) * LANE, y: 0 };
}

function lanePath(path) {
  return path.map((point, i) => {
    const start = i ? offset(path[i - 1], point) : { x: 0, y: 0 };
    const end = i + 1 < path.length ? offset(point, path[i + 1]) : { x: 0, y: 0 };
    const elbow = start.x !== 0 && end.y !== 0 || start.y !== 0 && end.x !== 0;
    return { x: point.x + (elbow ? start.x + end.x : end.x || start.x),
      y: point.y + (elbow ? start.y + end.y : end.y || start.y) };
  });
}

function makeDrive(segment, parkAt, side, index, driveway = null) {
  const [along, across] = segment.axis === 'x' ? ['x', 'y'] : ['y', 'x'];
  // Positive right-hand traffic on x, negative on y. Choose the lane beside this parking bay.
  const direct = segment.axis === 'x' ? side > 0 : side < 0;
  const entrance = direct ? segment.a : segment.b;
  const exit = direct ? segment.b : segment.a;
  const remote = INTERSECTIONS.filter(point => Object.keys(point.legs).length > 1 && dist(point, entrance) > 6 &&
    Math.abs(point.x - entrance.x) + Math.abs(point.y - entrance.y) < 23);
  const origin = remote[(index * 29 + 8) % remote.length];
  const destination = remote[(index * 43 + 19) % remote.length];
  if (!origin || !destination) return null;
  const inbound = shortest(roadGraph, origin, entrance);
  const outbound = shortest(roadGraph, exit, destination);
  const lane = { [along]: parkAt[along], [across]: segment.a[across] + side * LANE };
  const merge = driveway ? { ...lane, [along]: driveway[along] } : lane;
  const enterBay = driveway ? [merge, driveway, { ...driveway, [across]: parkAt[across] }, parkAt] : [lane, parkAt];
  const reach = lanePath([...inbound, exit]).slice(0, -1);
  const leave = lanePath([entrance, ...outbound]).slice(1);
  return { inbound: dedupe([...reach, ...enterBay]), outbound: dedupe([...enterBay].reverse().concat(leave)),
    index, parked: parkAt, heading: segment.axis, bay: Boolean(driveway) };
}

export const CURB_DRIVES = ROAD_SEGMENTS.filter((segment, index) => index % 11 === 4)
  .map((segment, index) => {
    const side = index % 2 ? 1 : -1;
    const [along, across] = segment.axis === 'x' ? ['x', 'y'] : ['y', 'x'];
    const at = { [along]: (segment.a[along] + segment.b[along]) / 2, [across]: segment.a[across] + side * .056 };
    return makeDrive(segment, at, side, index);
  }).filter(Boolean);

export function parkingBays(parcel) {
  const x = parcel.x + .5;
  const y = parcel.y + .5;
  const { segment, side, along, across, projection } = nearestStreet({ x, y });
  const front = along === 'x' ? { x, y: parcel.y + (side > 0 ? .19 : .81) } :
    { x: parcel.x + (side > 0 ? .19 : .81), y };
  const bays = [-.14, 0, .14].map(offset => ({ ...front, [along]: front[along] + offset }));
  const driveway = { ...projection, [along]: front[along] - .24 };
  return { segment, side, along, across, bays, driveway };
}

const garages = new Map();
export function garageDrives(parcel) {
  if (!garages.has(parcel.id)) {
    const { segment, side, bays, driveway } = parkingBays(parcel);
    garages.set(parcel.id, bays.map((bay, i) => makeDrive(segment, bay, side, ROAD_SEGMENTS.length + parcel.x * 5 + parcel.y * 8 + i, driveway)).filter(Boolean));
  }
  return garages.get(parcel.id);
}

function measure(path) { return path.reduce((sum, point, i) => sum + (i ? dist(path[i - 1], point) : 0), 0); }

function alongDrive(path, remaining) {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const length = dist(a, b);
    if (remaining <= length) return {
      x: a.x + (b.x - a.x) * remaining / length, y: a.y + (b.y - a.y) * remaining / length,
      axis: Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? 'x' : 'y', parked: false,
    };
    remaining -= length;
  }
  return null;
}

export function carPose(drive, age) {
  const speed = drive.bay ? .89 : 1.15;
  const inbound = measure(drive.inbound) / speed;
  const outbound = measure(drive.outbound) / speed;
  const stay = drive.bay ? 12 : 8;
  const time = (age + drive.index * .89) % (inbound + stay + outbound + 2 + drive.index % 4);
  const result = time < inbound ? alongDrive(drive.inbound, time * speed) :
    time < inbound + stay ? { ...drive.parked, axis: drive.heading, parked: true } :
      alongDrive(drive.outbound, (time - inbound - stay) * speed);
  return result && { ...result, index: drive.index };
}
