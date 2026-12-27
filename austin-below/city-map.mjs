import { COLORS, FLOORS, FOOTPRINTS, HEIGHT, LAKE, LOT, NEIGHBORHOODS, PARCELS, ROAD_X, ROAD_Y, WIDTH, coord } from './districts.mjs';
import { personPose, platformKey, towerUse, trainPose } from './sandbox.mjs';

const TILE_X = 40;
const TILE_Y = 19;
const DEPTH = 20;
const FOREST = ['#598169', '#779575', '#496e58'];
const LANDMARKS = [
  { x: 10.1, y: 3, w: .75, d: .8, h: 28, kind: 'ut' },
  { x: 11, y: 8, w: 1.08, d: .65, h: 21, kind: 'capitol' },
  { x: 13.55, y: 12.35, w: .65, d: .7, h: 53, kind: 'frost' },
  { x: 4.88, y: 17.48, w: 1.06, d: .65, h: 13, kind: 'plant' },
];

const fixedNoise = (x, y) => {
  const value = Math.sin(x * 73.41 + y * 91.73) * 8501.31;
  return value - Math.floor(value);
};

const occupied = (x, y) => PARCELS.some(lot => lot.x === x && lot.y === y);
const isRoad = (x, y) => ROAD_X.some(road => Math.abs(x - road) < .52) || ROAD_Y.some(road => Math.abs(y - road) < .51);
const onPark = (x, y) => (x > 9 && x < 12 && y > 1 && y < 5) ||
  (x > 9.6 && x < 13.4 && y > 7.6 && y < 10.4) || (x < 3.3 && y > 13);

const buildings = [];
for (let y = 1; y < LAKE - 1; y++) {
  for (let x = 1; x < WIDTH - 1; x++) {
    const random = fixedNoise(x, y);
    if (random < .28 || occupied(x, y) || isRoad(x + .48, y + .48) || onPark(x + .5, y + .5) ||
        LANDMARKS.some(item => Math.abs(item.x - x) + Math.abs(item.y - y) < 1.25)) continue;
    const tall = x > 6 && x < 17 && y > 10;
    const officeCore = tall && x > 10 && random > .81 &&
      !PARCELS.some(lot => Math.abs(lot.x - x) + Math.abs(lot.y - y) < 2);
    const height = (tall ? 12 : 7) + Math.floor(random * (officeCore ? 53 : tall ? 31 : 13));
    buildings.push({ x: x + .17, y: y + .16, w: .49 + random * .24, d: .51 + random * .15, h: height, kind: Math.floor(random * 4) });
  }
}

export function createMap(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  let frame = { width: 1, height: 1, ratio: 1 };
  let hits = [];
  const camera = { zoom: 1, quarter: 0, panX: 0, panY: 0 };

  function rotated(x, y) {
    const dx = x - WIDTH / 2;
    const dy = y - HEIGHT / 2;
    return [[dx, dy], [dy, -dx], [-dx, -dy], [-dy, dx]][camera.quarter];
  }

  function centerY() {
    return frame.height * (frame.width <= 600 && frame.height <= 650 ? .40 : .51);
  }

  function scale() {
    return Math.min(frame.width / 1710, frame.height / 941) * camera.zoom;
  }

  function project(x, y, z = 0) {
    const [u, v] = rotated(x, y);
    const s = scale();
    return { x: frame.width / 2 + camera.panX + (u - v) * TILE_X * s,
      y: centerY() + camera.panY + ((u + v) * TILE_Y - z) * s };
  }

  function inverse(x, y, z) {
    const s = scale();
    const across = (x - frame.width / 2 - camera.panX) / (TILE_X * s);
    const forward = (y - centerY() - camera.panY + z * s) / (TILE_Y * s);
    const u = (across + forward) / 2;
    const v = (forward - across) / 2;
    const [dx, dy] = [[u, v], [-v, u], [-u, -v], [v, -u]][camera.quarter];
    return { x: dx + WIDTH / 2, y: dy + HEIGHT / 2 };
  }

  function polygon(points, fill, stroke, width = 1) {
    ctx.beginPath();
    points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }

  function line(points, stroke, width = 1) {
    ctx.beginPath();
    points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function corners(x, y, w, d, z) {
    return [project(x, y, z), project(x + w, y, z), project(x + w, y + d, z), project(x, y + d, z)];
  }

  function slab(x, y, w, d, z, fill, stroke, width) {
    polygon(corners(x, y, w, d, z), fill, stroke, width);
  }

  function block(x, y, w, d, low, high, colors, stroke) {
    const top = corners(x, y, w, d, high);
    const base = corners(x, y, w, d, low);
    const visible = [[1, 2], [2, 3], [3, 0], [0, 1]][camera.quarter];
    for (const side of visible) {
      const next = (side + 1) % 4;
      polygon([top[side], top[next], base[next], base[side]], colors[side % 2 + 1], stroke);
    }
    polygon(top, colors[0], stroke);
  }

  function label(string, at, size, tint, bold = false) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${bold ? '750' : '600'} ${size}px system-ui,sans-serif`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#17292de0';
    ctx.strokeText(string, at.x, at.y);
    ctx.fillStyle = tint;
    ctx.fillText(string, at.x, at.y);
  }

  function tree(x, y, seed) {
    const s = scale();
    const at = project(x, y, 8 + seed * 7);
    const base = project(x, y);
    line([at, base], '#514e3b', 1.4 * s);
    const w = (5 + seed * 3) * s;
    polygon([
      { x: at.x - w, y: at.y + w * .3 }, { x: at.x - w * .55, y: at.y - w * .65 },
      { x: at.x + w * .26, y: at.y - w }, { x: at.x + w, y: at.y - w * .26 },
      { x: at.x + w * .5, y: at.y + w * .62 }, { x: at.x - w * .34, y: at.y + w * .68 },
    ], FOREST[Math.floor(seed * FOREST.length)]);
  }

  function terrain() {
    block(0, 0, WIDTH, HEIGHT, -13, 0, ['#506361', '#37494a', '#283e45'], '#a4b5a64d');
    slab(0, LAKE, WIDTH, HEIGHT - LAKE, .5, '#315b66');
    slab(0, LAKE - .25, WIDTH, .3, 1, '#67846f');
    for (let i = 0; i < 69; i++) {
      const x = fixedNoise(i, 4) * (WIDTH - 1);
      const y = LAKE + .18 + fixedNoise(i, 14) * (HEIGHT - LAKE - .4);
      line([project(x, y, 1), project(x + .15 + fixedNoise(i, 19) * .8, y, 1)], i % 3 ? '#659ba349' : '#a7c2ab5e');
    }
    for (const x of [3, 11.65, 17.8]) {
      block(x, LAKE - .34, .42, HEIGHT - LAKE + .33, .5, 3, ['#827c6e', '#526569', '#536063'], '#a5aaa468');
      line([project(x + .31, LAKE, 5), project(x + .31, HEIGHT, 5)], '#b5ad8d', 1.3);
    }
    slab(9.38, .9, 2.63, 4.05, 1, '#69836b');
    slab(9.65, 7.68, 3.6, 2.69, 1, '#6b856a');
    slab(1, 13.9, 1.58, 4.47, 1, '#637e69');
    for (let x = 0; x < WIDTH; x++) {
      for (let y = 0; y < LAKE; y++) {
        const centerX = x + .5;
        const centerY = y + .5;
        if (onPark(centerX, centerY) || occupied(x, y) || isRoad(centerX, centerY)) continue;
        const variant = fixedNoise(x + 2, y + 1);
        slab(x + .07, y + .08, .84, .84, .6, variant > .65 ? '#5e6f6b' : '#566765', '#bdc2a729');
      }
    }
    for (const [list, alongX] of [[ROAD_Y, true], [ROAD_X, false]]) {
      const limit = alongX ? WIDTH : LAKE;
      for (const road of list) {
        if (alongX) slab(0, road - .18, WIDTH, .36, 1.1, '#2d414a', '#99a89b68');
        else slab(road - .18, 0, .36, LAKE, 1, '#2d414a', '#99a89b68');
        for (let i = .13; i < limit - .18; i += .46) {
          const at = position => alongX ? project(position, road, 1.3) : project(road, position, 1.3);
          line([at(i), at(i + .19)], '#c3baa275', .8);
        }
      }
    }
    for (let i = 0; i < 43; i++) {
      const x = .18 + i * .455;
      tree(x, LAKE - .16, fixedNoise(i, 2));
    }
    for (let y = 1; y < 18; y += 1.1) {
      for (let x = 1; x < 19; x += 1.5) {
        if (onPark(x, y) && !isRoad(x, y)) tree(x, y, fixedNoise(x, y));
      }
    }
  }

  function windows(item, low, high, glow, count = 4) {
    if (scale() < .28) return;
    const { x, y, w, d } = item;
    const roof = corners(x, y, w, d, high);
    const bottom = corners(x, y, w, d, low);
    const visible = [[1, 2], [2, 3], [3, 0], [0, 1]][camera.quarter];
    for (const side of visible) {
      const next = (side + 1) % 4;
      for (let i = 0; i < count; i++) {
        const fraction = (i + .51) / count;
        const position = (edge) => ({ x: edge[side].x + (edge[next].x - edge[side].x) * fraction, y: edge[side].y + (edge[next].y - edge[side].y) * fraction });
        line([position(roof), position(bottom)], i % 5 === 0 ? '#23363c' : glow, Math.max(1, 3.2 * scale()));
      }
    }
  }

  function backgroundBuilding(item) {
    const { x, y, w, d, h, kind } = item;
    const palettes = [
      ['#6e7b74', '#364e59', '#465c66'], ['#958982', '#58636a', '#6e7476'],
      ['#74858c', '#3e5d6b', '#526d76'], ['#7c8576', '#4d655d', '#61756a'],
    ];
    const tint = palettes[kind] ?? palettes[1];
    block(x, y, w, d, 1, h, tint, '#acb6a54a');
    if (scale() > .38) {
      for (let z = 7; z < h - 3; z += 7) windows(item, z, z + 2.5, '#b9c7b090', h > 30 ? 5 : 3);
    }
    if (kind === 'plant') {
      for (let i = 0; i < 3; i++) block(x + .11 + i * .27, y + .15, .105, .13, h, h + 14, ['#c6b19a', '#8e7566', '#a58a73']);
    } else if (kind === 'ut') {
      block(x + .19, y + .19, w - .38, d - .38, h, h + 34, ['#b2a58b', '#7e7664', '#a29a81'], '#dcc4a0a0');
      block(x + .14, y + .14, w - .28, d - .28, h + 31, h + 36, ['#c9b99a', '#ac9b81', '#94826b']);
      const clock = project(x + .38, y + .61, h + 29);
      ctx.fillStyle = '#e4c781';
      ctx.beginPath();
      ctx.arc(clock.x, clock.y, Math.max(1.6, 3 * scale()), 0, 2 * Math.PI);
      ctx.fill();
    } else if (kind === 'capitol') {
      block(x + .23, y + .12, .58, .40, h, h + 8, ['#b7a28e', '#a88777', '#967665']);
      const dome = project(x + w / 2, y + d / 2, h + 6);
      ctx.beginPath();
      ctx.ellipse(dome.x, dome.y, 12 * scale(), 12 * scale(), 0, Math.PI, 2 * Math.PI);
      ctx.fillStyle = '#ba9686';
      ctx.fill();
      line([project(x + w / 2, y + d / 2, h + 18), project(x + w / 2, y + d / 2, h + 24)], '#e3bc9a', Math.max(1, 2 * scale()));
    } else if (kind === 'frost') {
      const apex = project(x + w * .5, y + d * .5, h + 18);
      const roof = corners(x, y, w, d, h);
      for (let i = 0; i < roof.length; i++) polygon([roof[i], roof[(i + 1) % 4], apex], i % 2 ? '#9fbdc1' : '#9ab2b0', '#b7dbd477');
    } else if (h > 23) {
      block(x + .14, y + .13, w - .26, d - .26, h, h + 3, ['#8a998c', '#53686b', '#637375']);
    }
  }

  function parcelStatus(state, lot, settings) {
    const owned = Boolean(state.holdings[lot.id]);
    const selected = settings.selected === lot.id;
    const hovered = settings.hover === lot.id;
    const tint = selected || hovered ? '#f6dd9a' : owned ? '#bddc9d' : '#b4cabba0';
    const inset = .08;
    const z = settings.depth ? -DEPTH * settings.depth + .35 : 1.5;
    const points = corners(lot.x + inset, lot.y + inset, .84, .84, z);
    polygon(points, selected ? '#748569cc' : owned ? '#6b8276a8' : '#344c4cb0', tint, selected ? 2 : 1);
    hits.push({ id: lot.id, points });
    if (!owned && settings.depth === 0) {
      const c = coord(lot);
      const position = project(c.x, c.y, 2);
      if (scale() > .33 || selected || hovered) {
        label(selected || hovered ? `$${lot.cost}k` : '+', position, selected || hovered ? 13 : 12, tint, true);
      }
    }
  }

  function playerTower(state, lot, selected) {
    const property = state.holdings[lot.id];
    if (!property?.footprint) return;
    const { size } = FOOTPRINTS[property.footprint];
    const b = { x: lot.x + (.94 - size) / 2, y: lot.y + (.94 - size) / 2, w: size, d: size };
    const use = towerUse(state, lot.id);
    const rim = selected ? '#ebd69aa0' : '#cee3c797';
    block(b.x, b.y, b.w, b.d, 1, 6, ['#829b91', '#456467', '#587f7b'], rim);
    for (const [i, type] of property.floors.entries()) {
      const bottom = 6 + i * 12;
      const tint = FLOORS[type].color;
      block(b.x, b.y, b.w, b.d, bottom, bottom + 12, [tint, tint + '98', tint + 'b9'], rim);
      windows(b, bottom + 3, bottom + 9, i < use.open ? (type === 'offices' ? '#c0e9ef' : '#ffe1a3') : '#243b43', 5);
    }
    const height = 6 + property.floors.length * 12;
    block(b.x + .13, b.y + .13, b.w - .26, b.d - .26, height, height + 3, ['#b7c4a1', '#607772', '#749386']);
    const bottom = corners(b.x, b.y, b.w, b.d, 1);
    const roof = corners(b.x, b.y, b.w, b.d, height + 3);
    hits.push({ id: lot.id, points: roof });
    const visible = [[1, 2], [2, 3], [3, 0], [0, 1]][camera.quarter];
    for (const side of visible) {
      const next = (side + 1) % 4;
      hits.push({ id: lot.id, points: [roof[side], roof[next], bottom[next], bottom[side]] });
    }
  }

  function surfaceStation(state, lot) {
    const station = state.stations[lot.id];
    if (!station) return;
    const x = lot.x + .69;
    const y = lot.y + .74;
    block(x, y, .24, .19, 1, 7, ['#d0e1ac', '#5c8274', '#72998a'], '#b4d39c');
    const at = project(x + .12, y + .16, 9);
    if (scale() >= .35) label('M', at, Math.max(8, 11 * scale()), '#d3f4b3', true);
    if (station.parking) slab(lot.x + .09, lot.y + .7, .3, .19, 2, '#375969', '#aacac8');
  }

  function bridgeArt(bridge) {
    const a = coord(LOT[bridge.from]);
    const b = coord(LOT[bridge.to]);
    const z = 6 + (bridge.floor - 1) * 12 + 3;
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    const w = Math.abs(a.x - b.x) || .17;
    const d = Math.abs(a.y - b.y) || .17;
    block(x - (w === .17 ? .085 : 0), y - (d === .17 ? .085 : 0), w, d, z, z + 7,
      ['#a9cbd0', '#4c7385', '#699ba2'], '#aed9ce');
  }

  function drawPerson(pose, z, fade = 1) {
    const at = project(pose.x, pose.y, z);
    const s = scale();
    const size = Math.max(.9, 2.6 * s);
    ctx.globalAlpha = fade;
    ctx.fillStyle = ['#f2bd93', '#e9ddab', '#abe0c5', '#bcdaf0', '#e2b7c9'][pose.id % 5];
    ctx.fillRect(at.x - size / 2, at.y - size * 2, size, size * 1.7);
    ctx.fillStyle = '#f6d0a9';
    ctx.fillRect(at.x - size * .28, at.y - size * 2.55, size * .56, size * .61);
    ctx.globalAlpha = 1;
  }

  function drawSurface(state, settings) {
    terrain();
    for (const lot of PARCELS) parcelStatus(state, lot, settings);
    const objects = [
      ...buildings.map(item => ({ ...item, paint: () => backgroundBuilding(item) })),
      ...LANDMARKS.map(item => ({ ...item, paint: () => backgroundBuilding(item) })),
      ...PARCELS.map(lot => ({ ...lot, paint: () => { playerTower(state, lot, settings.selected === lot.id); surfaceStation(state, lot); } })),
    ];
    objects.sort((a, b) => project(a.x, a.y).y - project(b.x, b.y).y);
    objects.forEach(item => item.paint());
    for (const bridge of state.bridges) bridgeArt(bridge);
    for (const person of state.people) {
      const pose = personPose(person);
      if (!pose || pose.depth > .2) continue;
      const edge = person.path[person.edge];
      const bridge = pose.raised && state.bridges.find(item => [item.from, item.to].includes(edge.from) && [item.from, item.to].includes(edge.to));
      drawPerson(pose, bridge ? 6 + (bridge.floor - 1) * 12 + 10 : 3);
    }
    for (const zone of NEIGHBORHOODS) {
      const point = project(...zone.label, 7);
      if (camera.zoom < 2.05) label(zone.name, point, frame.width < 650 ? 10 : 13, zone.color, true);
    }
    label('LADY BIRD LAKE', project(10, 20.45, 0), frame.width < 650 ? 8 : 11, '#a7cdd1');
  }

  function trackArt(points, z, color, dry = false) {
    const track = points.map(point => project(point.x, point.y, z));
    if (dry) {
      ctx.setLineDash([6, 5]);
      line(track, color, 2);
      ctx.setLineDash([]);
      return;
    }
    const s = scale();
    line(track, '#11232d', Math.max(6, s * 20));
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length = Math.abs(dx) + Math.abs(dy);
      const offsets = dx ? [0, .11] : [.11, 0];
      const along = (fraction, side) => project(a.x + dx * fraction + offsets[0] * side, a.y + dy * fraction + offsets[1] * side, z);
      line([along(0, -1), along(1, -1)], color, Math.max(1.1, s * 2.5));
      line([along(0, 1), along(1, 1)], color, Math.max(1.1, s * 2.5));
      for (let j = .12; j < length; j += .24) {
        line([along(j / length, -1.32), along(j / length, 1.32)], '#82958bba', Math.max(.65, s * 1.35));
      }
    }
  }

  function stationAtDepth(state, lot, settings, z) {
    const station = state.stations[lot.id];
    const level = station?.levels[settings.depth];
    if (!level) return;
    const { x, y } = coord(lot);
    const platform = level.platform;
    const tint = platform?.line != null ? COLORS[platform.line] : '#b9d2cf';
    slab(x - .40, y - .4, .8, .8, z + 1, '#3b5260', '#90acaf');
    const shaftX = x + .24;
    const shaftY = y - .33;
    block(shaftX, shaftY, .15, .16, z + 1, z + 15, ['#a6bab0', '#527672', '#6d9388'], '#a3c8b078');
    line([project(shaftX + .09, shaftY + .15, z + 3), project(shaftX + .09, shaftY + .15, z + 13)], '#e4d296', .9);
    if (platform) {
      const alongX = platform.axis === 'x';
      const w = alongX ? 1.06 : .35;
      const d = alongX ? .35 : 1.06;
      block(x - w / 2, y - d / 2, w, d, z + 1, z + 4, ['#43555f', '#293d4b', '#344957'], tint);
      const span = (offset) => alongX ? [project(x - .52, y + offset, z + 4), project(x + .52, y + offset, z + 4)] :
        [project(x + offset, y - .52, z + 4), project(x + offset, y + .52, z + 4)];
      line(span(.16), tint, 1.8);
      line(span(-.16), tint, 1.8);
    }
    const at = project(x + .29, y + .28, z + 5);
    label(Object.values(station.levels).filter(item => item.platform?.line != null).length > 1 ? '⇆' : 'M',
      at, Math.max(9, 14 * scale()), tint, true);
  }

  function underground(state, settings) {
    ctx.globalAlpha = .31;
    terrain();
    for (const item of LANDMARKS) backgroundBuilding(item);
    ctx.globalAlpha = 1;
    const z = -DEPTH * settings.depth;
    block(0, 0, WIDTH, HEIGHT, z - 24, z - 14, ['#203440', '#192a33', '#223741'], '#354650');
    block(0, 0, WIDTH, HEIGHT, z - 14, z - 8, ['#474947', '#334047', '#3b4b4d'], '#84908a4c');
    block(0, 0, WIDTH, HEIGHT, z - 8, z, ['#23343c', '#35454c', '#2b3e4a'], '#7a938d89');
    ctx.globalAlpha = .17;
    for (const road of ROAD_X) slab(road - .17, 0, .34, LAKE, z + .10, '#769795');
    for (const road of ROAD_Y) slab(0, road - .17, WIDTH, .34, z + .10, '#769795');
    ctx.globalAlpha = 1;
    for (let x = 1; x < WIDTH; x++) line([project(x, 0, z), project(x, HEIGHT, z)], '#a5bcb51f');
    for (let y = 1; y < HEIGHT; y++) line([project(0, y, z), project(WIDTH, y, z)], '#a5bcb51f');
    for (const lot of PARCELS) parcelStatus(state, lot, settings);
    for (const route of state.lines) {
      if (route.depth === settings.depth) route.segments.forEach(points => trackArt(points, z + 2, COLORS[route.id]));
      else if (settings.xray) route.segments.forEach(points => trackArt(points, z + 1, COLORS[route.id] + '75', true));
    }
    for (const lot of PARCELS) stationAtDepth(state, lot, settings, z);
    for (const person of state.people) {
      const pose = personPose(person);
      if (pose && Math.abs(pose.depth - settings.depth) < .5) drawPerson(pose, z + 6);
    }
    for (const route of state.lines) {
      if (route.depth !== settings.depth) continue;
      const pose = trainPose(route);
      for (const shift of [-.23, .23]) {
        const alongX = pose.axis === 'x';
        const w = alongX ? .43 : .17;
        const d = alongX ? .17 : .43;
        const car = { x: pose.x - w / 2 + (alongX ? shift : 0), y: pose.y - d / 2 + (alongX ? 0 : shift), w, d };
        block(car.x, car.y, car.w, car.d, z + 3, z + 11, ['#e5ead1', COLORS[route.id], '#70978f'], '#f1fae8');
        windows(car, z + 6, z + 8, '#315764', 3);
      }
    }
    if (settings.rail?.length > 1) trackArt(settings.rail, z + 6, settings.railValid ? '#dcf9a3' : '#ffb38c', true);
    if (settings.rail?.length) {
      for (const point of settings.rail) slab(point.x - .1, point.y - .1, .2, .2, z + 6, '#e4d399');
    }
    for (const lot of PARCELS) {
      if (platformKey(lot.id, settings.depth) === settings.railOrigin) {
        slab(lot.x + .07, lot.y + .07, .86, .86, z + 6, null, '#edf9a2', 2);
      }
    }
    for (const zone of NEIGHBORHOODS) {
      const at = project(...zone.label, z + 1);
      if (camera.zoom < 1.8) label(zone.name, at, frame.width < 650 ? 9 : 12, '#839b9d');
    }
  }

  function draw(state, settings) {
    const bounds = canvas.getBoundingClientRect();
    const ratio = Math.min(2, devicePixelRatio || 1);
    frame = { width: bounds.width, height: bounds.height, ratio };
    const width = Math.max(1, Math.round(bounds.width * ratio));
    const height = Math.max(1, Math.round(bounds.height * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const haze = ctx.createRadialGradient(width / ratio * .52, height / ratio * .37, 5, width / ratio * .5, height / ratio * .47, Math.max(frame.width, frame.height) * .7);
    haze.addColorStop(0, settings.depth ? '#2d4b55' : '#53685e');
    haze.addColorStop(.57, '#223842');
    haze.addColorStop(1, '#15262e');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, frame.width, frame.height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    hits = [];
    if (settings.depth) underground(state, settings);
    else drawSurface(state, settings);
    if (settings.keyboard) {
      const point = settings.keyboard;
      slab(point.x + .055, point.y + .055, .89, .89, -settings.depth * DEPTH + 2, null, '#fff5c7', 2);
    }
  }

  function inside(points, x, y) {
    let found = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[i];
      const b = points[j];
      if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) found = !found;
    }
    return found;
  }

  function pick(x, y, depth) {
    const point = inverse(x, y, -DEPTH * depth);
    const cell = { x: Math.floor(point.x), y: Math.floor(point.y) };
    const id = hits.findLast(hit => inside(hit.points, x, y))?.id;
    return { cell, id: id ?? PARCELS.find(lot => lot.x === cell.x && lot.y === cell.y)?.id };
  }

  function zoom(factor, x = frame.width / 2, y = centerY()) {
    const anchor = inverse(x, y, 0);
    camera.zoom = Math.max(.7, Math.min(5, camera.zoom * factor));
    const here = project(anchor.x, anchor.y);
    camera.panX += x - here.x;
    camera.panY += y - here.y;
  }

  function rotate(direction) {
    const center = inverse(frame.width / 2, centerY(), 0);
    camera.quarter = (camera.quarter + direction + 4) % 4;
    const here = project(center.x, center.y);
    camera.panX += frame.width / 2 - here.x;
    camera.panY += centerY() - here.y;
  }

  function pan(x, y) {
    camera.panX += x;
    camera.panY += y;
  }

  function reset() {
    Object.assign(camera, { zoom: 1, quarter: 0, panX: 0, panY: 0 });
  }

  return { draw, pick, zoom, rotate, pan, reset, project, inverse, camera };
}
