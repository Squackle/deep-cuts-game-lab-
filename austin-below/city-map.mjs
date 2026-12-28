import { COLORS, FLOORS, FOOTPRINTS, HEIGHT, LAKE, LOT, NEIGHBORHOODS, PARCELS, WIDTH,
  cityNoise, coord, parcelAt } from './districts.mjs';
import { existingOf, landPrice } from './city.mjs';
import { personPose, platformKey, siteNeedsClearing, towerUse, trainPose } from './sandbox.mjs';
import { CAMPUS_GREEN, CAPITOL_GROUNDS, CURB_DRIVES, INTERSECTIONS, ROAD_SEGMENTS, ROAD_WIDTH, SIDEWALK,
  carPose, garageDrives, onStreet, parkingBays } from './streets.mjs';

const TILE_X = 40;
const TILE_Y = 19;
const DEPTH = 20;
const FOREST = ['#598169', '#779575', '#496e58'];
const campusTower = { x: 10.1, y: 3, w: .75, d: .8, h: 28, kind: 'ut' };
const VEHICLE_PALETTES = [
  ['#d7b997', '#86766b', '#ae9782'], ['#add1cd', '#58777f', '#73a3a7'],
  ['#e4ab8e', '#88564e', '#bd7766'], ['#d3d6cc', '#7f8d8b', '#9aa8a1'],
  ['#97b3d3', '#5b6e88', '#748aa4'], ['#d3c484', '#867d51', '#afa266'],
];

export function createMap(canvas) {
  const display = canvas.getContext('2d', { alpha: false });
  let ctx = display;
  const terrainCache = document.createElement('canvas');
  let terrainKey = '';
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

  function streetSlab(segment, halfWidth, z, tint) {
    const { a, b, axis } = segment;
    if (axis === 'x') slab(a.x, a.y - halfWidth, b.x - a.x, halfWidth * 2, z, tint);
    else slab(a.x - halfWidth, a.y, halfWidth * 2, b.y - a.y, z, tint);
  }

  function streetArt() {
    const asphalt = '#263c44';
    const curb = '#a7aaa0';
    const half = ROAD_WIDTH / 2;
    for (const segment of ROAD_SEGMENTS) streetSlab(segment, SIDEWALK + .062, .85, curb);
    for (const { x, y } of INTERSECTIONS) slab(x - SIDEWALK - .062, y - SIDEWALK - .062, .764, .764, .92, curb);
    for (const segment of ROAD_SEGMENTS) {
      streetSlab(segment, half + .025, 1, '#53666a');
      streetSlab(segment, half, 1.05, asphalt);
    }
    for (const { x, y, legs } of INTERSECTIONS) {
      if (!Object.keys(legs).length) continue;
      slab(x - half, y - half, ROAD_WIDTH, ROAD_WIDTH, 1.15, asphalt);
      for (const [direction, active] of Object.entries(legs)) {
        if (!active) continue;
        const alongX = direction === 'west' || direction === 'east';
        const sign = direction === 'west' || direction === 'north' ? -1 : 1;
        for (let stripe = -.15; stripe < .16; stripe += .061) {
          if (alongX) slab(x + sign * SIDEWALK - .060, y + stripe, .12, .027, 1.37, '#e0d9c0');
          else slab(x + stripe, y + sign * SIDEWALK - .060, .027, .12, 1.37, '#e0d9c0');
        }
        const stop = sign * (SIDEWALK + .092);
        if (alongX) slab(x + stop - .013, y - sign * .163 - .007, .028, .16, 1.4, '#e5dec698');
        else slab(x + sign * .006 - (sign < 0 ? .14 : 0), y + stop - .013, .14, .028, 1.4, '#e5dec698');
      }
      if (Object.keys(legs).length === 4 && (x + y) % 3 !== 0) {
        for (const sign of [-1, 1]) {
          const px = x + sign * .32;
          const py = y - sign * .32;
          block(px, py, .022, .023, 1.4, 8.4, ['#b3a990', '#565e5d', '#6f7670']);
          block(px - .018, py, .064, .04, 7, 10, ['#385254', '#283d41', '#415754']);
          const lamp = project(px + .024, py + .027, 8.6);
          ctx.fillStyle = sign > 0 ? '#d7a086' : '#c6e4a4';
          ctx.fillRect(lamp.x - .6, lamp.y - .6, 1.2, 1.2);
        }
      }
    }
    for (const { a, b, axis } of ROAD_SEGMENTS) {
      const horizontal = axis === 'x';
      const at = position => horizontal ? project(position, a.y, 1.3) : project(a.x, position, 1.3);
      const first = horizontal ? a.x : a.y;
      const last = horizontal ? b.x : b.y;
      for (let i = first + .48; i < last - .50; i += .42) {
        line([at(i), at(Math.min(last - .45, i + .16))], '#ddbb787d', Math.max(.65, scale()));
      }
    }
  }

  function grounds() {
    for (const area of [CAPITOL_GROUNDS, CAMPUS_GREEN]) {
      slab(area.x + .24, area.y + .24, area.w - .48, area.h - .48, 1.4, '#6b8967', '#b2bfa180');
    }
    // The Capitol's stone promenade continues the Congress Avenue axis through the grounds.
    slab(11.78, 8.15, .43, 1.59, 2, '#b8ad94');
    slab(10.21, 8.38, 3.57, .26, 1.8, '#a7a18b');
    slab(10.8, 9.02, 2.42, .42, 2, '#b8a991');
    slab(9.24, 3.15, 2.5, .35, 2, '#b4a991');
    for (const x of [10.36, 10.83, 13.18, 13.63]) {
      tree(x, 7.46, cityNoise(x, 7));
      tree(x, 9.56, cityNoise(x, 9));
    }
    for (const x of [9.44, 10.05, 11.34]) {
      tree(x, 1.63, cityNoise(x, 3));
      tree(x, 4.43, cityNoise(x, 4));
    }
  }

  function terrain() {
    const signature = [frame.width, frame.height, frame.ratio, camera.zoom, camera.quarter, camera.panX, camera.panY].join(':');
    if (signature !== terrainKey) {
      terrainKey = signature;
      const { width, height, ratio } = frame;
      terrainCache.width = Math.max(1, Math.round(width * ratio));
      terrainCache.height = Math.max(1, Math.round(height * ratio));
      ctx = terrainCache.getContext('2d');
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.lineJoin = 'round';
      block(0, 0, WIDTH, HEIGHT, -13, 0, ['#65776a', '#37494a', '#283e45'], '#a4b5a64d');
      slab(0, LAKE, WIDTH, HEIGHT - LAKE, .5, '#315b66');
      slab(0, LAKE - .15, WIDTH, .25, 1, '#67846f');
      for (let i = 0; i < 61; i++) {
        const x = cityNoise(i, 4) * (WIDTH - 1);
        const y = LAKE + .22 + cityNoise(i, 14) * (HEIGHT - LAKE - .5);
        line([project(x, y, 1), project(x + .15 + cityNoise(i, 19) * .8, y, 1)], i % 3 ? '#659ba349' : '#a7c2ab5e');
      }
      for (const x of [3, 12, 19]) {
        block(x - .18, LAKE - .12, .36, HEIGHT - LAKE + .11, .5, 3, ['#827c6e', '#526569', '#536063'], '#a5aaa468');
        line([project(x + .12, LAKE, 5), project(x + .12, HEIGHT, 5)], '#b5ad8d', 1.3);
      }
      for (const lot of PARCELS) {
        const tint = cityNoise(lot.x + 2, lot.y + 1) > .62 ? '#647566' : '#596b60';
        slab(lot.x + .14, lot.y + .14, .72, .72, .52, tint, '#bcc5a53d');
      }
      streetArt();
      grounds();
      for (let i = 0; i < 43; i++) tree(.18 + i * .455, LAKE + .43, cityNoise(i, 2));
      ctx = display;
    }
    ctx.drawImage(terrainCache, 0, 0, frame.width, frame.height);
  }

  function dome(x, y) {
    const profile = [[.47, 24], [.47, 32], [.49, 33], [.45, 35], [.42, 39],
      [.34, 44], [.23, 48], [.115, 51], [.10, 56], [.075, 57], [0, 60]];
    const faces = [];
    const count = 22;
    const ring = (radius, z, index) => {
      const theta = index / count * Math.PI * 2;
      return { x: x + Math.cos(theta) * radius, y: y + Math.sin(theta) * radius, z };
    };
    for (let tier = 1; tier < profile.length; tier++) {
      for (let i = 0; i < count; i++) {
        const lower = profile[tier - 1];
        const upper = profile[tier];
        const vertices = [ring(...lower, i), ring(...lower, i + 1), ring(...upper, i + 1), ring(...upper, i)];
        const middle = (i + .5) / count * Math.PI * 2;
        const light = Math.round(Math.cos(middle + 1.8) * 19);
        const shade = tier === 2 || tier === 3 ? 20 : tier === 1 && i % 2 ? -8 : 0;
        const rgb = [177, 132, 112].map(value => value + light + shade);
        const order = vertices.reduce((sum, point) => sum + rotated(point.x, point.y).reduce((n, value) => n + value, 0), 0);
        faces.push({ vertices, tint: `rgb(${rgb.join(',')})`, order });
      }
    }
    faces.sort((a, b) => a.order - b.order || a.vertices[0].z - b.vertices[0].z);
    for (const face of faces) polygon(face.vertices.map(point => project(point.x, point.y, point.z)), face.tint);
    const foot = project(x, y, 59);
    const crown = project(x, y, 65);
    line([foot, crown], '#f2d7ad', Math.max(1, scale() * 1.75));
    const hand = project(x + .056, y - .035, 66);
    line([project(x, y, 63), hand], '#e9cea6', Math.max(1, scale()));
  }

  function capitol() {
    const stone = ['#cdab92', '#a97d69', '#ba907c'];
    const trim = ['#e2c0a2', '#b48c74', '#c5a18a'];
    const roof = ['#82947d', '#647d70', '#738c76'];
    const wings = [[10.54, 8.05, 1.09, .67], [12.35, 8.05, 1.09, .67]];
    for (const [x, y, w, d] of wings) {
      block(x, y, w, d, 1, 16, stone, '#edc7aa66');
      for (const level of [5, 11]) windows({ x, y, w, d }, level, level + 3.7, '#5d5753', 6);
      block(x - .025, y - .025, w + .05, d + .05, 16, 18, trim);
      block(x + .06, y + .07, w - .12, d - .14, 18, 21, roof);
    }
    block(11.35, 7.90, 1.28, .96, 1, 22, stone, '#ebc3a789');
    block(11.28, 7.88, 1.42, .99, 22, 24, trim);
    for (let i = 0; i < 4; i++) {
      const y = 8.88 + i * .072;
      block(11.56 - i * .045, y, .86 + i * .09, .30, 1, 5 - i, trim);
    }
    for (let i = 0; i < 6; i++) block(11.57 + i * .154, 8.88, .055, .055, 5, 16, trim, '#e1baa27a');
    block(11.51, 8.77, .95, .25, 16, 18, trim);
    polygon([project(11.49, 9.02, 18), project(12.47, 9.02, 18), project(11.98, 9.02, 24)], '#d7ad91', '#edcbad92');
    dome(12, 8.34);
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
    } else if (kind === 'frost') {
      const apex = project(x + w * .5, y + d * .5, h + 18);
      const roof = corners(x, y, w, d, h);
      for (let i = 0; i < roof.length; i++) polygon([roof[i], roof[(i + 1) % 4], apex], i % 2 ? '#9fbdc1' : '#9ab2b0', '#b7dbd477');
    } else if (h > 23) {
      block(x + .14, y + .13, w - .26, d - .26, h, h + 3, ['#8a998c', '#53686b', '#637375']);
    }
  }

  function inFrame(x, y, height = 0) {
    const foot = project(x, y);
    const pad = 42 * scale() + 24;
    return foot.x > -pad && foot.x < frame.width + pad &&
      foot.y > -pad && foot.y - height * scale() < frame.height + pad;
  }

  function parcelStatus(state, lot, settings) {
    const owned = Boolean(state.holdings[lot.id]);
    const selected = settings.selected === lot.id;
    const hovered = settings.hover === lot.id;
    const available = settings.land && !settings.depth && !existingOf(state, lot.id);
    if (!owned && !selected && !hovered && !available && (!lot.featured || settings.depth)) return;
    const tint = selected || hovered ? '#f6dd9a' : owned ? '#c6e8a8' : available ? '#d6d6a992' : '#c1d2bca0';
    const z = settings.depth ? -DEPTH * settings.depth + .35 : 1.5;
    slab(lot.x + .19, lot.y + .19, .62, .62, z, selected ? '#859369b8' : owned ? '#789470a8' : available ? '#7083726e' : '#344c4cb0',
      tint, selected ? 2 : 1);
  }

  function buildingHit(id, item, height = item.h) {
    const { x, y, w, d } = item;
    const roof = corners(x, y, w, d, height);
    const floor = corners(x, y, w, d, 1);
    hits.push({ id, points: roof });
    for (const side of [[1, 2], [2, 3], [3, 0], [0, 1]][camera.quarter]) {
      const next = (side + 1) % 4;
      hits.push({ id, points: [roof[side], roof[next], floor[next], floor[side]] });
    }
  }

  function existingBuilding(lot, existing) {
    const { kind, height } = existing;
    const item = { x: lot.x + .24, y: lot.y + .225, w: kind === 'plant' ? .61 : .53,
      d: kind === 'plant' ? .44 : .53, h: height, kind };
    backgroundBuilding(item);
    buildingHit(lot.id, item, height + (kind === 'frost' ? 14 : 0));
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
      windows(b, bottom + 3, bottom + 9, use.floors[i]?.occupied ? (type === 'offices' ? '#c0e9ef' : '#ffe1a3') : '#243b43', 5);
    }
    const height = 6 + property.floors.length * 12;
    block(b.x + .13, b.y + .13, b.w - .26, b.d - .26, height, height + 3, ['#b7c4a1', '#607772', '#749386']);
    buildingHit(lot.id, b, height + 3);
  }

  function surfaceStation(state, lot) {
    const station = state.stations[lot.id];
    if (!station) return;
    const x = lot.x + .72;
    const y = lot.y + .59;
    block(x - .05, y - .04, .30, .38, 1.7, 3.4, ['#bbb99f', '#728275', '#92a38e'], '#d7d6ba');
    const count = 6;
    for (let step = 0; step < count; step++) {
      const stepY = y + step * .045;
      slab(x + .01, stepY, .18, .046, 2.4 + step * .51, step % 2 ? '#b8c2aa' : '#8caa9a');
    }
    for (const rail of [x, x + .205]) {
      line([project(rail, y, 5.4), project(rail, y + .28, 8)], '#e0c88c', 1.25);
      for (const support of [0, .13, .26]) line([project(rail, y + support, 3), project(rail, y + support, 5.4 + support * 8)], '#c0c8a3', .7);
    }
    if (station.canopy) {
      for (const px of [x - .015, x + .226]) {
        for (const py of [y - .015, y + .28]) block(px, py, .024, .024, 3, 12, ['#a5c4b3', '#4b7478', '#739b97']);
      }
      block(x - .05, y - .05, .32, .40, 12, 14, ['#8dd2bb', '#4e837e', '#6db49e'], '#c3e6ca');
      slab(x + .015, y, .19, .26, 14.1, '#639c96', '#d0e5be80');
    }
    if (station.elevator) {
      block(x - .24, y + .08, .18, .22, 2, 15, ['#c9d5ad', '#517b89', '#82aeaa'], '#d4e2c798');
      block(x - .25, y + .06, .21, .26, 15, 17, ['#c6daba', '#72948a', '#91ac94']);
      line([project(x - .17, y + .31, 4), project(x - .17, y + .31, 13)], '#b6e1d7', 1.5);
    }
    const pegX = x + .24;
    line([project(pegX, y + .34, 3), project(pegX, y + .34, 13)], '#728f87', 1.5);
    if (scale() >= .34) label('M', project(pegX, y + .34, 14), Math.max(8, 11 * scale()), '#d3f4b3', true);
    if (station.parking) {
      const { bays, along } = parkingBays(lot);
      for (const bay of bays) {
        const w = along === 'x' ? .246 : .13;
        const d = along === 'x' ? .13 : .246;
        slab(bay.x - w / 2, bay.y - d / 2, w, d, 1.9, '#3a5056', '#d3caa7', .7);
      }
    }
  }

  function drawCar(car) {
    const alongX = car.axis === 'x';
    const w = alongX ? .22 : .112;
    const d = alongX ? .112 : .22;
    const x = car.x - w / 2;
    const y = car.y - d / 2;
    const palette = VEHICLE_PALETTES[car.index % VEHICLE_PALETTES.length];
    block(x, y, w, d, 1.45, 4.55, palette, '#14252c92');
    const insetX = alongX ? .05 : .018;
    const insetY = alongX ? .018 : .05;
    block(x + insetX, y + insetY, w - 2 * insetX, d - 2 * insetY, 4.55, 6.2,
      [palette[0], '#35545b', '#506d73'], '#cbd2be50');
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
    const objects = [];
    for (const lot of PARCELS) {
      if (!inFrame(lot.x + .5, lot.y + .5, 146)) continue;
      parcelStatus(state, lot, settings);
      const existing = existingOf(state, lot.id);
      if (existing && siteNeedsClearing(state, lot.id)) {
        objects.push({ x: lot.x + .5, y: lot.y + .5, paint: () => existingBuilding(lot, existing) });
      } else if (state.holdings[lot.id]) {
        objects.push({ x: lot.x + .55, y: lot.y + .55, paint: () => {
          playerTower(state, lot, settings.selected === lot.id);
          surfaceStation(state, lot);
        } });
      }
    }
    objects.push({ x: 12, y: 8.5, paint: capitol }, { x: campusTower.x, y: campusTower.y, paint: () => backgroundBuilding(campusTower) });
    for (const bridge of state.bridges) {
      const a = LOT[bridge.from];
      const b = LOT[bridge.to];
      objects.push({ x: (a.x + b.x) / 2 + .52, y: (a.y + b.y) / 2 + .52, paint: () => bridgeArt(bridge) });
    }
    const garageTrips = Object.entries(state.stations).filter(([, station]) => station.parking)
      .flatMap(([id]) => garageDrives(LOT[id]));
    for (const drive of [...CURB_DRIVES, ...garageTrips]) {
      const car = carPose(drive, state.age);
      if (car && inFrame(car.x, car.y, 8)) objects.push({ ...car, paint: () => drawCar(car) });
    }
    for (const person of state.people) {
      const pose = personPose(person);
      if (!pose || pose.depth > .2 || !inFrame(pose.x, pose.y, 140)) continue;
      const edge = person.path[person.edge];
      const bridge = pose.raised && state.bridges.find(item => [item.from, item.to].includes(edge.from) && [item.from, item.to].includes(edge.to));
      objects.push({ ...pose, paint: () => drawPerson(pose, bridge ? 6 + (bridge.floor - 1) * 12 + 10 : 3) });
    }
    objects.forEach(item => { item.order = project(item.x, item.y).y; });
    objects.sort((a, b) => a.order - b.order);
    objects.forEach(item => item.paint());

    const zoneLabelSize = frame.width < 650 ? 10 : 13;
    for (const zone of NEIGHBORHOODS) {
      const point = project(...zone.label, 7);
      if (camera.zoom < 2.05) label(zone.name, point, zoneLabelSize, zone.color, true);
    }
    if (camera.zoom >= 2.05) label('TEXAS CAPITOL', project(12, 9.58, 2), zoneLabelSize, '#ecd4a7', true);
    label('LADY BIRD LAKE', project(10, 20.45, 0), frame.width < 650 ? 8 : 11, '#a7cdd1');
    for (const lot of PARCELS) {
      if (state.holdings[lot.id] || !inFrame(lot.x + .5, lot.y + .5, 80)) continue;
      const active = settings.hover === lot.id || settings.selected === lot.id;
      const existing = existingOf(state, lot.id);
      const purchasable = lot.featured || (settings.land && !existing && scale() > .52);
      if (!purchasable && !active) continue;
      const at = project(lot.x + .5, lot.y + .5, existing ? existing.height + 3 : 2);
      label(active ? `$${landPrice(state, lot.id)}k` : '+', at, active ? 13 : 10, active ? '#f6dd9a' : '#bcccaf', true);
      if (lot.featured) hits.push({ id: lot.id, points: [
        { x: at.x - 6, y: at.y - 6 }, { x: at.x + 6, y: at.y - 6 },
        { x: at.x + 6, y: at.y + 6 }, { x: at.x - 6, y: at.y + 6 },
      ] });
    }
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
    slab(x - .43, y - .43, .86, .86, z + 1, '#536b70', '#adc0ad');
    for (const offset of [-.25, -.10, .05, .20]) {
      line([project(x - .43, y + offset, z + 1.2), project(x + .43, y + offset, z + 1.2)], '#9eb9b085', .75);
      line([project(x + offset, y - .43, z + 1.2), project(x + offset, y + .43, z + 1.2)], '#9eb9b085', .75);
    }
    const shaftX = x + .23;
    const shaftY = y - .34;
    if (station.elevator) {
      block(shaftX, shaftY, .18, .19, z + 1, z + 16, ['#a9d2c5', '#4d7887', '#70a49f'], '#d3e5c9');
      line([project(shaftX + .10, shaftY + .19, z + 2), project(shaftX + .10, shaftY + .19, z + 14)], '#bce8db', 1.45);
    }
    const stairX = x - .37;
    const stairY = y - .31;
    const stairWidth = level.escalator ? .31 : .16;
    for (let step = 0; step < 7; step++) {
      const py = stairY + step * .042;
      slab(stairX, py, stairWidth, .043, z + 2 + step * 1.25, step % 2 ? '#afc0af' : '#6e8d8b');
    }
    if (level.escalator) {
      for (const offset of [0, .155, .31]) {
        line([project(stairX + offset, stairY, z + 5), project(stairX + offset, stairY + .28, z + 14)], '#f3d897', 1.7);
      }
    }
    if (platform) {
      const alongX = platform.axis === 'x';
      const length = level.extension ? 1.63 : 1.04;
      const width = level.extension ? .46 : .37;
      const w = alongX ? length : width;
      const d = alongX ? width : length;
      const at = (lengthwise, across, rise) => alongX ?
        project(x + lengthwise, y + across, z + rise) : project(x + across, y + lengthwise, z + rise);
      block(x - w / 2, y - d / 2, w, d, z + 1, z + 4, ['#435b65', '#293d4b', '#344957'], '#a8bdb0');
      for (const offset of [-width * .42, width * .42]) {
        line([at(-length / 2, offset, 4), at(length / 2, offset, 4)], tint, 1.9);
      }
      if (level.extension) {
        for (const end of [-.65, .65]) {
          line([at(end - .11, 0, 7.3), at(end + .11, 0, 7.3)], '#a9c2b8', 2.9);
          line([at(end - .09, 0, 4), at(end - .09, 0, 7.3)], '#98b3ac', 1.2);
          line([at(end + .09, 0, 4), at(end + .09, 0, 7.3)], '#98b3ac', 1.2);
        }
      }
    }
    const at = project(x + .29, y + .28, z + 5);
    label(Object.values(station.levels).filter(item => item.platform?.line != null).length > 1 ? '⇆' : 'M',
      at, Math.max(9, 14 * scale()), tint, true);
  }

  function underground(state, settings) {
    ctx.globalAlpha = .31;
    terrain();
    capitol();
    backgroundBuilding(campusTower);
    ctx.globalAlpha = 1;
    const z = -DEPTH * settings.depth;
    block(0, 0, WIDTH, HEIGHT, z - 24, z - 14, ['#203440', '#192a33', '#223741'], '#354650');
    block(0, 0, WIDTH, HEIGHT, z - 14, z - 8, ['#474947', '#334047', '#3b4b4d'], '#84908a4c');
    block(0, 0, WIDTH, HEIGHT, z - 8, z, ['#23343c', '#35454c', '#2b3e4a'], '#7a938d89');
    ctx.globalAlpha = .17;
    for (const street of ROAD_SEGMENTS) streetSlab(street, .17, z + .10, '#769795');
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
    return { cell, id: id ?? (depth || !onStreet(point) ? parcelAt(cell.x, cell.y)?.id : undefined) };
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
