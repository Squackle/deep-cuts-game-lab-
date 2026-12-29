import { mainKind } from './units.mjs';
import { CIVIC, COLORS, FLOORS, FOOTPRINTS, HEIGHT, LOT, MAP, NEIGHBORHOODS, PARCELS, WIDTH,
  cityNoise, coord, parcelAt } from './districts.mjs';
import { existingOf, landPrice } from './city.mjs';
import { personPose, platformKey, siteNeedsClearing, towerUse, trainPose } from './sandbox.mjs';
import { CURB, CURB_DRIVES, INTERSECTIONS, ROAD_SEGMENTS, ROAD_WIDTH, SIDEWALK,
  carPose, garageDrives, lotWindow, onStreet, parkingBays } from './streets.mjs';

const TILE_X = 40;
const TILE_Y = 19;
const DEPTH = 20;
const FOREST = ['#598169', '#779575', '#496e58'];
const [CAP_X, CAP_Y] = MAP.capitol;
const campusTower = { x: MAP.ut[0] - .3, y: MAP.ut[1] - .18, w: .6, d: .36, h: 12, kind: 'ut' };
// Real buildings: top, lit side, shaded side, and window glow for each kind of use.
const KIND_COLORS = {
  tower: ['#7e9097', '#3f5e6b', '#557079', '#b8d2d6a0'], office: ['#87a0ad', '#44606f', '#5a7886', '#c3e2eba0'],
  home: ['#8f9f86', '#4f6658', '#657c69', '#f1d9a090'], hotel: ['#a493a9', '#5d5266', '#766a7c', '#f3d6a8a0'],
  shop: ['#a59380', '#6a5d52', '#82725f', '#efcf9b80'], civic: ['#cbb49a', '#8c7462', '#a58c7a', '#f2deb980'],
  church: ['#d0c0a6', '#8e8270', '#a69986', '#f5e2b880'], campus: ['#b3654c', '#8a6a52', '#a3846a', '#f6dcaa80'],
  garage: ['#8d9393', '#5a6264', '#6e7678', '#cfd6c460'], works: ['#868b7c', '#53594f', '#676d61', '#d9d2b060'],
  crane: ['#c4ae7e', '#7d6e4c', '#988660', '#f0d58a70'],
};
// Each real building piece: its block, outline (grid units), base and roof height (map units).
const pieceOf = (cell, id) => cell.b.map(([kind, low, high, ...flat]) => {
  const points = [];
  for (let i = 0; i < flat.length; i += 2) points.push({ x: flat[i], y: flat[i + 1] });
  const cx = points.reduce((sum, p) => sum + p.x, 0) / points.length;
  const cy = points.reduce((sum, p) => sum + p.y, 0) / points.length;
  return { id, kind: MAP.kinds[kind % 100], frost: kind >= 100, low, high, points, cx, cy };
});
const CIVIC_PIECES = CIVIC.flatMap(cell => pieceOf(cell, null));
const LOT_PIECES = new Map(PARCELS.map(lot => [lot.id, pieceOf({ b: lot.buildings }, lot.id)]));
const polygonPoints = flat => Array.from({ length: flat.length / 2 }, (_, i) => ({ x: flat[i * 2], y: flat[i * 2 + 1] }));
const LAKE_SHAPES = MAP.lake.map(polygonPoints);
const GREEN_SHAPES = MAP.green.map(polygonPoints);
function inside(points, x, y) {
  let found = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i];
    const b = points[j];
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) found = !found;
  }
  return found;
}
const onRoad = (x, y) => ROAD_SEGMENTS.some(({ a, b, axis }) => axis === 'x' ?
  x >= a.x - CURB && x <= b.x + CURB && Math.abs(y - a.y) <= CURB : y >= a.y - CURB && y <= b.y + CURB && Math.abs(x - a.x) <= CURB);
const builtUp = new Set([...CIVIC_PIECES, ...[...LOT_PIECES.values()].flat()].map(p => `${Math.floor(p.cx * 4)}:${Math.floor(p.cy * 4)}`));
// Trees in the parks and on the campus lawns; small waves on the lake.
const TREES = [];
for (let i = 0; TREES.length < 260 && i < 6000; i++) {
  const x = cityNoise(i, 31) * WIDTH;
  const y = cityNoise(i, 57) * HEIGHT;
  if (GREEN_SHAPES.some(shape => inside(shape, x, y)) && !onRoad(x, y) && !builtUp.has(`${Math.floor(x * 4)}:${Math.floor(y * 4)}`)) {
    TREES.push({ x, y, seed: cityNoise(i, 8) });
  }
}
const WAVES = [];
for (let i = 0; WAVES.length < 70 && i < 3000; i++) {
  const x = cityNoise(i, 4) * (WIDTH - 1);
  const y = HEIGHT - 4 + cityNoise(i, 14) * 4;
  if (LAKE_SHAPES.some(shape => inside(shape, x, y) && inside(shape, x + 1, y))) WAVES.push({ x, y, length: .15 + cityNoise(i, 19) * .8, i });
}
const VEHICLE_PALETTES = [
  ['#d7b997', '#86766b', '#ae9782'], ['#add1cd', '#58777f', '#73a3a7'],
  ['#e4ab8e', '#88564e', '#bd7766'], ['#d3d6cc', '#7f8d8b', '#9aa8a1'],
  ['#97b3d3', '#5b6e88', '#748aa4'], ['#d3c484', '#867d51', '#afa266'],
];

export function createMap(canvas) {
  const display = canvas.getContext('2d', { alpha: false });
  let ctx = display;
  const terrainCache = document.createElement('canvas');
  const scratch = document.createElement('canvas').getContext('2d');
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
    const span = WIDTH + HEIGHT;
    return Math.min(frame.width / (span * 40.7), frame.height / (span * 22.4)) * camera.zoom;
  }

  // Hand-drawn landmarks are drawn in their own frame, scaled onto their real spot.
  let local = null;
  function project(x, y, z = 0) {
    if (local) {
      x = local.x + (x - local.cx) * local.k;
      y = local.y + (y - local.cy) * local.k;
      z *= local.kz;
    }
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
    for (const segment of ROAD_SEGMENTS) streetSlab(segment, CURB, .85, curb);
    for (const { x, y } of INTERSECTIONS) slab(x - CURB, y - CURB, CURB * 2, CURB * 2, .92, curb);
    for (const segment of ROAD_SEGMENTS) {
      streetSlab(segment, half + .01, 1, '#53666a');
      streetSlab(segment, half, 1.05, asphalt);
    }
    for (const { x, y, legs } of INTERSECTIONS) {
      slab(x - half, y - half, ROAD_WIDTH, ROAD_WIDTH, 1.15, asphalt);
      if (scale() < .45) continue;
      for (const [direction, active] of Object.entries(legs)) {
        if (!active) continue;
        const alongX = direction === 'west' || direction === 'east';
        const sign = direction === 'west' || direction === 'north' ? -1 : 1;
        for (let stripe = -.05; stripe < .051; stripe += .025) {
          if (alongX) slab(x + sign * (SIDEWALK - .01) - .022, y + stripe - .006, .044, .012, 1.37, '#e0d9c0');
          else slab(x + stripe - .006, y + sign * (SIDEWALK - .01) - .022, .012, .044, 1.37, '#e0d9c0');
        }
      }
      if (Object.keys(legs).length === 4 && (x + y) % 3 !== 0) {
        for (const sign of [-1, 1]) {
          const px = x + sign * .108;
          const py = y - sign * .108;
          block(px, py, .01, .01, 1.4, 8.4, ['#b3a990', '#565e5d', '#6f7670']);
          const lamp = project(px + .005, py + .005, 8.6);
          ctx.fillStyle = sign > 0 ? '#d7a086' : '#c6e4a4';
          ctx.fillRect(lamp.x - .6, lamp.y - .6, 1.2, 1.2);
        }
      }
    }
    if (scale() < .35) return;
    for (const { a, b, axis } of ROAD_SEGMENTS) {
      const horizontal = axis === 'x';
      const at = position => horizontal ? project(position, a.y, 1.3) : project(a.x, position, 1.3);
      const first = horizontal ? a.x : a.y;
      const last = horizontal ? b.x : b.y;
      for (let i = first + .2; i < last - .2; i += .2) {
        line([at(i), at(Math.min(last - .16, i + .08))], '#ddbb787d', Math.max(.65, scale() * .6));
      }
    }
  }

  // The city that doesn't move: ground, lake, streets, and every real building still standing.
  // It is drawn once per camera into a cache; moving things draw over it each frame.
  let staticObjects = [];
  let staticHits = [];
  // While the map pans or zooms, the cached city is moved and scaled as a picture, and redrawn
  // once the camera rests. It is drawn with a margin so a short pan shows no empty edge.
  const MARGIN = .25;
  let cached = null;
  let cameraKey = '';
  let cameraMoved = 0;
  let margin = 0;
  function cacheShift() {
    const k = camera.zoom / cached.zoom;
    const cx = frame.width / 2;
    const cy = centerY();
    return { k, x: cx + camera.panX - (cx + cached.panX) * k, y: cy + camera.panY - (cy + cached.panY) * k };
  }
  const toCache = (point, shift) => ({ x: (point.x - shift.x) / shift.k, y: (point.y - shift.y) / shift.k });

  function terrain(standing = '') {
    const signature = [frame.width, frame.height, frame.ratio, camera.quarter, standing].join(':');
    const now = performance.now();
    const view = [camera.zoom, camera.panX, camera.panY].join(':');
    if (view !== cameraKey) {
      cameraKey = view;
      cameraMoved = now;
    }
    const resting = now - cameraMoved > 140;
    const shift = cached && cacheShift();
    const stale = !cached || signature !== terrainKey ||
      (resting && (shift.k !== 1 || shift.x !== 0 || shift.y !== 0)) ||
      shift.k < .55 || shift.k > 1.8 || Math.abs(shift.x) > frame.width * MARGIN * 1.6 || Math.abs(shift.y) > frame.height * MARGIN * 1.6;
    if (stale) {
      terrainKey = signature;
      cached = { zoom: camera.zoom, panX: camera.panX, panY: camera.panY };
      const { width, height } = frame;
      // Phones cap a canvas near 16M pixels; the cache stays well under that.
      const ratio = Math.min(frame.ratio, Math.sqrt(12e6 / (width * height * (1 + 2 * MARGIN) ** 2)));
      margin = MARGIN;
      terrainCache.width = Math.max(1, Math.round(width * (1 + 2 * MARGIN) * ratio));
      terrainCache.height = Math.max(1, Math.round(height * (1 + 2 * MARGIN) * ratio));
      ctx = terrainCache.getContext('2d');
      ctx.setTransform(ratio, 0, 0, ratio, width * MARGIN * ratio, height * MARGIN * ratio);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      block(0, 0, WIDTH, HEIGHT, -13, 0, ['#65776a', '#37494a', '#283e45'], '#a4b5a64d');
      for (const shape of LAKE_SHAPES) {
        polygon(shape.map(p => project(p.x, p.y, .5)), '#315b66');
        line(shape.map(p => project(p.x, p.y, .6)), '#67846f', Math.max(1, 3 * scale()));
      }
      for (const wave of WAVES) {
        line([project(wave.x, wave.y, 1), project(wave.x + wave.length, wave.y, 1)], wave.i % 3 ? '#659ba349' : '#a7c2ab5e');
      }
      for (const [width, ...flat] of MAP.bridges) {
        const points = polygonPoints(flat);
        line(points.map(p => project(p.x, p.y, 2)), '#526569', Math.max(1.5, width * TILE_X * scale()));
        line(points.map(p => project(p.x, p.y, 3)), '#827c6e', Math.max(1, width * .7 * TILE_X * scale()));
      }
      for (const lot of PARCELS) {
        const w = lotWindow(lot.x, lot.y);
        const tint = cityNoise(lot.x + 2, lot.y + 1) > .62 ? '#647566' : '#596b60';
        slab(w.x0, w.y0, w.x1 - w.x0, w.y1 - w.y0, .52, tint, '#bcc5a53d');
        for (const flat of lot.parking) polygon(polygonPoints(flat).map(p => project(p.x, p.y, .6)), '#46575b', '#7d8b8740');
      }
      for (const cell of CIVIC) {
        const w = lotWindow(cell.x, cell.y);
        slab(w.x0, w.y0, w.x1 - w.x0, w.y1 - w.y0, .52, '#8f9483', '#b2bfa140');
      }
      for (const shape of GREEN_SHAPES) polygon(shape.map(p => project(p.x, p.y, 1.4)), '#6b8967', '#b2bfa140');
      streetArt();
      for (const item of TREES) tree(item.x, item.y, item.seed);
      const pieces = [...CIVIC_PIECES, ...PARCELS.filter(lot => standing.includes(`|${lot.id}|`)).flatMap(lot => LOT_PIECES.get(lot.id))];
      staticObjects = pieces.filter(piece => inFrame(piece.cx, piece.cy, piece.high + 20)).map(piece => ({
        order: project(piece.cx, piece.cy).y, piece, paint: () => paintPiece(piece),
      }));
      staticObjects.push({ order: project(CAP_X, CAP_Y + .3).y, landmark: [CAP_X, CAP_Y, .95, .6, 42], paint: capitol },
        { order: project(MAP.ut[0], MAP.ut[1]).y, landmark: [MAP.ut[0], MAP.ut[1], .4, .3, 42], paint: () => backgroundBuilding(campusTower) });
      staticObjects.sort((a, b) => a.order - b.order);
      const lotHull = new Map();
      for (const item of staticObjects) {
        const drawn = item.paint() ?? landmarkOutline(item.landmark);
        item.box = bounds(drawn);
        if (item.piece?.id) lotHull.set(item.piece.id, [...(lotHull.get(item.piece.id) ?? []), ...drawn]);
      }
      staticHits = [...lotHull].map(([id, points]) => ({ id, points: hull(points) }));
      margin = 0;
      ctx = display;
    }
    const { k, x, y } = cacheShift();
    ctx.drawImage(terrainCache, x - frame.width * MARGIN * k, y - frame.height * MARGIN * k,
      frame.width * (1 + 2 * MARGIN) * k, frame.height * (1 + 2 * MARGIN) * k);
  }

  function landmarkOutline([x, y, w, d, h]) {
    return [project(x - w, y - d), project(x + w, y - d), project(x + w, y + d), project(x - w, y + d),
      project(x - w, y - d, h), project(x + w, y - d, h), project(x + w, y + d, h), project(x - w, y + d, h)];
  }

  function bounds(points) {
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of points) {
      box[0] = Math.min(box[0], p.x);
      box[1] = Math.min(box[1], p.y);
      box[2] = Math.max(box[2], p.x);
      box[3] = Math.max(box[3], p.y);
    }
    return box;
  }

  function hull(points) {
    const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const half = list => {
      const out = [];
      for (const p of list) {
        while (out.length >= 2 && cross(out.at(-2), out.at(-1), p) <= 0) out.pop();
        out.push(p);
      }
      return out.slice(0, -1);
    };
    return [...half(sorted), ...half([...sorted].reverse())];
  }

  // A real building piece: the walls that face the camera, back to front, then the roof.
  function prism(points, low, high, colors, stroke) {
    const uv = points.map(p => rotated(p.x, p.y));
    let area = 0;
    for (let i = 0; i < uv.length; i++) {
      const j = (i + 1) % uv.length;
      area += uv[i][0] * uv[j][1] - uv[j][0] * uv[i][1];
    }
    const sign = area < 0 ? -1 : 1;
    const top = points.map(p => project(p.x, p.y, high));
    const base = points.map(p => project(p.x, p.y, low));
    const walls = [];
    for (let i = 0; i < uv.length; i++) {
      const j = (i + 1) % uv.length;
      const du = uv[j][0] - uv[i][0];
      const dv = uv[j][1] - uv[i][1];
      const nu = sign * dv;
      const nv = -sign * du;
      if (nu + nv <= 0) continue;
      walls.push({ i, j, depth: uv[i][0] + uv[i][1] + uv[j][0] + uv[j][1], tint: nu > nv ? colors[2] : colors[1],
        length: Math.hypot(du, dv) });
    }
    walls.sort((a, b) => a.depth - b.depth);
    for (const wall of walls) polygon([top[wall.i], top[wall.j], base[wall.j], base[wall.i]], wall.tint, stroke);
    polygon(top, colors[0], stroke);
    return { top, base, walls };
  }

  function paintPiece(piece, highlight = null) {
    const colors = KIND_COLORS[piece.kind] ?? KIND_COLORS.tower;
    const { low, high, points } = piece;
    const s = scale();
    const { top, base, walls } = prism(points, low, high, colors, highlight ?? (s > .5 ? '#acb6a54a' : null));
    if (s > .42 && high - low > 10) {
      for (const wall of walls) {
        if (wall.length < .1) continue;
        const a = points[wall.i];
        const b = points[wall.j];
        const count = Math.min(16, Math.round(wall.length * 15));
        for (let i = 0; i < count; i++) {
          const f = (i + .5) / count;
          const x = a.x + (b.x - a.x) * f;
          const y = a.y + (b.y - a.y) * f;
          line([project(x, y, low + 3), project(x, y, high - 2)], i % 5 === 4 ? '#23363c' : colors[3], Math.max(.8, 2.2 * s));
        }
      }
    }
    if (piece.frost) {
      const apex = project(piece.cx, piece.cy, high + 16);
      for (let i = 0; i < top.length; i++) polygon([top[i], top[(i + 1) % top.length], apex], i % 2 ? '#9fbdc1' : '#9ab2b0', '#b7dbd477');
      return [...top, ...base, apex];
    }
    if (piece.kind === 'crane' && high > 30 && s > .3) {
      const mast = [project(piece.cx, piece.cy, high), project(piece.cx, piece.cy, high + 22)];
      line(mast, '#e0b44c', Math.max(1, 1.6 * s));
      line([project(piece.cx - .2, piece.cy, high + 21), project(piece.cx + .12, piece.cy, high + 21)], '#e0b44c', Math.max(1, 1.4 * s));
      return [...top, ...base, mast[1]];
    }
    return [...top, ...base];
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
    local = { x: CAP_X, y: CAP_Y, cx: 12, cy: 8.4, k: .55, kz: .6 };
    try {
      capitolArt();
    } finally {
      local = null;
    }
  }

  function capitolArt() {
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
      block(x + .2, y + .08, w - .4, d - .16, h, h + 28, ['#b2a58b', '#7e7664', '#a29a81'], '#dcc4a0a0');
      block(x + .18, y + .06, w - .36, d - .12, h + 26, h + 30, ['#c9b99a', '#ac9b81', '#94826b']);
      const clock = project(x + .3, y + .3, h + 23);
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
    const pad = 42 * scale() + 24 + Math.max(frame.width, frame.height) * margin;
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
    const w = lotWindow(lot.x, lot.y);
    // A block with real buildings still standing is outlined, not covered.
    const standing = !settings.depth && LOT_PIECES.get(lot.id).length && siteNeedsClearing(state, lot.id) && !state.rivals?.[lot.id];
    slab(w.x0 + .05, w.y0 + .05, w.x1 - w.x0 - .1, w.y1 - w.y0 - .1, z,
      standing ? null : selected ? '#859369b8' : owned ? '#789470a8' : available ? '#7083726e' : '#344c4cb0', tint, selected ? 2 : 1);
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

  // A rival developer's tower.
  function existingBuilding(lot, existing) {
    const { kind, height } = existing;
    const item = { x: lot.x + .22, y: lot.y + .22, w: .56, d: .56, h: height, kind };
    backgroundBuilding(item);
    buildingHit(lot.id, item, height);
    return corners(item.x, item.y, item.w, item.d, 0).concat(corners(item.x, item.y, item.w, item.d, height));
  }

  function playerTower(state, lot, selected) {
    const property = state.holdings[lot.id];
    if (!property?.footprint) return;
    const { size } = FOOTPRINTS[property.footprint];
    const b = { x: lot.x + (1 - size) / 2, y: lot.y + (1 - size) / 2, w: size, d: size };
    const use = towerUse(state, lot.id);
    const rim = selected ? '#ebd69aa0' : '#cee3c797';
    block(b.x, b.y, b.w, b.d, 1, 6, ['#829b91', '#456467', '#587f7b'], rim);
    for (const [i, shell] of property.floors.entries()) {
      const bottom = 6 + i * 12;
      // Floors still under construction show as bare grey frame.
      const type = mainKind(shell);
      const tint = use.floors[i]?.built === false ? '#9ba49e' : type ? FLOORS[type].color : '#8a9693';
      block(b.x, b.y, b.w, b.d, bottom, bottom + 12, [tint, tint + '98', tint + 'b9'], rim);
      if (use.floors[i]?.built !== false) windows(b, bottom + 3, bottom + 9, use.floors[i]?.occupied ? (type === 'offices' ? '#c0e9ef' : '#ffe1a3') : '#243b43', 5);
    }
    const height = 6 + property.floors.length * 12;
    block(b.x + .13, b.y + .13, b.w - .26, b.d - .26, height, height + 3, ['#b7c4a1', '#607772', '#749386']);
    buildingHit(lot.id, b, height + 3);
    return corners(b.x, b.y, b.w, b.d, 0).concat(corners(b.x, b.y, b.w, b.d, height + 3));
  }

  function surfaceStation(state, lot) {
    const station = state.stations[lot.id];
    if (!station) return;
    const x = lot.x + .6;
    const y = lot.y + .48;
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
        const w = along === 'x' ? .11 : .06;
        const d = along === 'x' ? .06 : .11;
        slab(bay.x - w / 2, bay.y - d / 2, w, d, 1.9, '#3a5056', '#d3caa7', .7);
      }
    }
  }

  function drawCar(car) {
    const alongX = car.axis === 'x';
    const w = alongX ? .075 : .036;
    const d = alongX ? .036 : .075;
    const x = car.x - w / 2;
    const y = car.y - d / 2;
    const palette = VEHICLE_PALETTES[car.index % VEHICLE_PALETTES.length];
    block(x, y, w, d, 1.45, 4.55, palette, '#14252c92');
    const insetX = alongX ? .017 : .006;
    const insetY = alongX ? .006 : .017;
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

  // Lots whose real buildings still stand (bought or not), as a key for the cached city.
  function standingKey(state) {
    let key = '|';
    for (const lot of PARCELS) {
      if (LOT_PIECES.get(lot.id).length && siteNeedsClearing(state, lot.id) && !state.rivals?.[lot.id]) key += `${lot.id}|`;
    }
    return key;
  }

  function drawSurface(state, settings) {
    terrain(standingKey(state));
    const objects = [];
    const blockers = [];
    for (const lot of PARCELS) {
      if (!inFrame(lot.x + .5, lot.y + .5, 146)) continue;
      parcelStatus(state, lot, settings);
      const existing = existingOf(state, lot.id);
      const order = project(lot.x + .5, lot.y + .5).y;
      if (existing && siteNeedsClearing(state, lot.id)) {
        if (state.rivals?.[lot.id]) blockers.push({ order, paint: () => existingBuilding(lot, existing) });
        else if (settings.selected === lot.id || settings.hover === lot.id) {
          for (const piece of LOT_PIECES.get(lot.id)) objects.push({ order: project(piece.cx, piece.cy).y, paint: () => paintPiece(piece, '#f6dd9a') });
        }
      } else if (state.holdings[lot.id]) {
        blockers.push({ order: project(lot.x + .55, lot.y + .55).y, paint: () => {
          const drawn = playerTower(state, lot, settings.selected === lot.id);
          surfaceStation(state, lot);
          return drawn ?? corners(lot.x + .2, lot.y + .2, .6, .6, 0).concat(corners(lot.x + .2, lot.y + .2, .6, .6, 16));
        } });
      }
    }
    for (const bridge of state.bridges) {
      const a = LOT[bridge.from];
      const b = LOT[bridge.to];
      blockers.push({ order: project((a.x + b.x) / 2 + .52, (a.y + b.y) / 2 + .52).y, paint: () => {
        bridgeArt(bridge);
        const z = 6 + (bridge.floor - 1) * 12;
        return [project(a.x + .5, a.y + .5, z), project(b.x + .5, b.y + .5, z + 10)];
      } });
    }
    // Things the player builds are drawn over the cached city, so the real buildings in front
    // of them are drawn again on top, keeping the skyline in the right order.
    const front = new Set();
    const shift = cacheShift();
    for (const item of blockers) {
      const [x0, y0, x1, y1] = boxAround(item);
      const a = toCache({ x: x0, y: y0 }, shift);
      const b = toCache({ x: x1, y: y1 }, shift);
      const box = [a.x, a.y, b.x, b.y];
      const order = (item.order - shift.y) / shift.k;
      for (const other of staticObjects) {
        if (other.order > order && other.box && other.box[0] < box[2] && other.box[2] > box[0] &&
            other.box[1] < box[3] && other.box[3] > box[1]) front.add(other);
      }
      objects.push(item);
    }
    for (const other of front) objects.push({ order: other.order * shift.k + shift.y, paint: other.paint });
    const garageTrips = Object.entries(state.stations).filter(([, station]) => station.parking)
      .flatMap(([id]) => garageDrives(LOT[id]));
    for (const drive of [...CURB_DRIVES, ...garageTrips]) {
      const car = carPose(drive, state.age);
      if (car && inFrame(car.x, car.y, 8)) objects.push({ order: project(car.x, car.y).y, paint: () => drawCar(car) });
    }
    for (const person of state.people) {
      const pose = personPose(person);
      if (!pose || pose.depth > .2 || !inFrame(pose.x, pose.y, 140)) continue;
      const edge = person.path[person.edge];
      const bridge = pose.raised && state.bridges.find(item => [item.from, item.to].includes(edge.from) && [item.from, item.to].includes(edge.to));
      objects.push({ order: project(pose.x, pose.y).y, paint: () => drawPerson(pose, bridge ? 6 + (bridge.floor - 1) * 12 + 10 : 3) });
    }
    objects.sort((a, b) => a.order - b.order);
    for (const item of objects) item.paint();

    const zoneLabelSize = frame.width < 650 ? 10 : 13;
    for (const zone of NEIGHBORHOODS) {
      const point = project(...zone.label, 7);
      if (camera.zoom < 2.05) label(zone.name, point, zoneLabelSize, zone.color, true);
    }
    if (camera.zoom >= 2.05) label('TEXAS CAPITOL', project(CAP_X, CAP_Y + .9, 2), zoneLabelSize, '#ecd4a7', true);
    label('LADY BIRD LAKE', project(MAP.lakeLabel[0], MAP.lakeLabel[1], 0), frame.width < 650 ? 8 : 11, '#a7cdd1');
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

  // Screen box of something the player built, measured by drawing it once off screen.
  function boxAround(item) {
    const saved = ctx;
    ctx = scratch;
    const drawn = item.paint();
    ctx = saved;
    return bounds(drawn);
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
    terrain(standingKey(state));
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
    const at = cached ? toCache({ x, y }, cacheShift()) : { x, y };
    const id = hits.findLast(hit => inside(hit.points, x, y))?.id ??
      (depth ? undefined : staticHits.findLast(hit => inside(hit.points, at.x, at.y))?.id);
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
