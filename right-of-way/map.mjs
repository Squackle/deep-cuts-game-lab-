import {paint as trackPaint} from "./engineering.mjs";
import { studyColors } from "./region-plan.mjs";
import { inside, radius as reachOf, service, tile } from "./engine.mjs";
import { corridors, owns, priceOf } from "./corridors.mjs";
import { track } from "./lines.mjs";
import { curve, slow } from "./curves.mjs";
import { aeroways, air, airportGrounds, airports, fieldLabels, runways, servesAirport } from "./airports.mjs";
import { sharpness } from "./sharp.mjs";
import { below, changes, kindAt } from "./depth.mjs";
import { region } from "./region.mjs";
import { area } from "./area.mjs";
import { offset, ribbons, ringRadius } from "./ribbons.mjs";
import { mids } from "./lot.mjs";
import { field as heatField, palettes, shade as shadeHeat } from "./heat.mjs";
import { jobsWithCampuses } from "./growth.mjs";
import { drawSymbol, kindSymbol, useSymbol } from "./symbols.mjs";
export const colors = [
  "#ed5027",
  "#2365cf",
  "#008268",
  "#b83693",
  "#784ccc",
  "#d28700",
];
const austinPlaces = [
  ["Austin", 0, 0],
  ["Round Rock", 6200, -26700],
  ["Kyle", -12900, 30700],
  ["San Marcos", -19200, 42500],
  ["New Braunfels", -36700, 62700],
  ["San Antonio", -72200, 93500],
  ["Georgetown", 6350, -40620],
  ["Elgin", 35970, -9160],
  ["Bastrop", 41270, 17360],
  ["Dripping Springs", -33150, 8520],
];
// A drawn area (area.mjs) names its biggest towns in capitals instead.
export const places = area
  ? area.region.towns.filter(([, , , n], k) => k < 2 || n >= 150000).slice(0, 8).map(([n, x, y]) => [n, x, y])
  : austinPlaces;
// A drawn area labels its neighbourhoods (OpenStreetMap, area.py).
const labels = area
  ? (area.labels || []).slice(0, 150)
  : [
  ["Downtown", -10, -300],
  ["UT Austin", 500, -2050],
  ["East Austin", 2560, 80],
  ["South Congress", -850, 2410],
  ["Zilker", -2900, 690],
  ["Bouldin Creek", -1650, 1800],
  ["West Campus", -450, -2450],
  ["Mueller", 3950, -3450],
  ["Holly", 3030, 1450],
  ["Clarksville", -1550, -900],
  ["Hyde Park", 1500, -4670],
  ["Barton Hills", -3700, 2750],
  ["Riverside", 3400, 3060],
  ["The Domain", 2300, -14900],
  ["Buda", -9400, 20200],
  ["Schertz", -51600, 78700],
  ["Pflugerville", 12100, -19200],
];
// Towns of the wider metro area (2020 census), named once zoomed in enough for
// their size, skipping any that the lists above already name.
const towns = region.towns.filter(
  ([n, a, v]) =>
    ![...places, ...labels].some(
      ([m, b, w]) => m === n || Math.hypot(a - b, v - w) < 2500,
    ),
);
const [west, north, east, south] = region.bounds;
// An airside grid's rows as runs [x, y, width] in metres.
function runsOf(f) {
  const out = [];
  for (let j = 0; j < f.h; j++)
    for (let i = 0; i < f.w; i++) {
      if (!(f.air[j * f.w + i] & 1)) continue;
      let k = i;
      while (k + 1 < f.w && f.air[j * f.w + k + 1] & 1) k++;
      out.push([f.x0 + i * f.cell, f.y0 + j * f.cell, (k - i + 1) * f.cell]);
      i = k;
    }
  return out;
}
// Airfields are labelled at every zoom, since their runways always show.
const fields = fieldLabels();
// Station area tints: fill, edge, label. Roomy, nearly full, over.
const fills = [
  ["#00877b16", "#00877b66", "#00695f"],
  ["#e7a83a1e", "#b4712088", "#8a5a12"],
  ["#b3261e1a", "#b3261e88", "#b3261e"],
];
export function createMap(canvas, geo, data, s, ui) {
  // The screen canvas; snapshot() points it at another one for a moment.
  let c = canvas.getContext("2d");
  let w,
    h,
    cx,
    cy,
    z = 1,
    x = 0,
    y = 0,
    d = 1,
    dirty = false;
  // Slow phones draw fewer pixels per screen point (sharp.mjs).
  // On compact touch screens, keep the backing store at CSS resolution.
  // Respect the manual precision override and adaptive desktop settings.
  const compact = !new URLSearchParams(location.search).has("sharp") &&
    matchMedia("(pointer: coarse)").matches;
  const sharp = sharpness(() => resize());
  const screen = ([a, b]) => [cx + (a - x) * z, cy + (b - y) * z];
  const world = ([a, b]) => [x + (a - cx) / z, y + (b - cy) / z];
  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    const ratio = compact && w <= 760 ? 1 : sharp.ratio;
    if (ratio !== d) { tiles.clear(); keep.clear(); shown = ""; }
    const changed = d !== ratio;
    if (!changed && canvas.width === Math.floor(w*d) && canvas.height === Math.floor(h*d) && keep.size) return;
    d = ratio;
    canvas.width = w * d;
    canvas.height = h * d;
    c.setTransform(d, 0, 0, d, 0, 0);
    cx = w <= 760 ? w / 2 : (w + 320) / 2;
    cy = h * (w <= 760 ? 0.37 : 0.5);
    if (changed || !keep.size) prewarm();
    render();
  }
  function go(index) {
    const dest = places[index];
    x = dest ? dest[1] : (west + east) / 2;
    y = dest ? dest[2] : (north + south) / 2;
    z = dest
      ? Math.min((w <= 760 ? w * 0.94 : w - 340) / 8800, h / 8500)
      : Math.min(
          (w <= 760 ? w : w - 330) / (east - west + 8000),
          (w <= 760 ? h * 0.74 : h) / (south - north + 8000),
        );
    render();
  }
  // Any point at the same zoom as the city list: a new city's start town.
  function view(p) {
    x = p[0];
    y = p[1];
    z = Math.min((w <= 760 ? w * 0.94 : w - 340) / 8800, h / 8500);
    render();
  }
  let settlePan = 0;
  function pan(dx, dy) {
    // Postpone expensive detailed basemap work while a finger is moving.
    // A cached ancestor covers the missing tile until the gesture settles.
    if (compact && w <= 760) {
      clearTimeout(settlePan);
      settlePan = setTimeout(() => { settlePan = 0; render(); }, 100);
    }
    x = Math.max(west, Math.min(east, x - dx / z));
    y = Math.max(north, Math.min(south, y - dy / z));
    render();
  }
  function zoom(f, p = [cx, cy]) {
    const a = world(p);
    z = Math.max(0.001, Math.min(4, z * f));
    x = a[0] - (p[0] - cx) / z;
    y = a[1] - (p[1] - cy) / z;
    pan(0, 0);
  }
  let reliefImage = null;
  function render() {
    moved = performance.now();
    if (!(compact && w <= 760)) sharp.busy();
    if (!dirty) {
      dirty = true;
      requestAnimationFrame(paint);
    }
  }
  // Overlay helpers draw on g, mapping world points with sp. Live drawing uses the
  // camera; cached overlay tiles use the tile's own origin.
  let g = c,
    ox = 0,
    oy = 0;
  const sp = ([a, b]) => [ox + a * z, oy + b * z];
  // Areas whose commuters would switch from driving to the line being drawn.
  // Drawn live each frame, so it stays out of the cached overlay tiles.
  function switching(l, t, r, b) {
    const v = ui.shift,
      size = 500 * z;
    c.fillStyle = "#18a46f";
    for (let i = 0; i < v.length; i++) {
      if (v[i] < 0.004) continue;
      const [a, y] = data.zones[i];
      if (a < l - 250 || a > r + 250 || y < t - 250 || y > b + 250) continue;
      const [sx, sy] = sp([a - 250, y - 250]);
      c.globalAlpha = Math.min(0.6, 0.15 + v[i] * 4);
      c.fillRect(sx, sy, size, size);
    }
    c.globalAlpha = 1;
  }
  function dot(p, r, fill, stroke, width = 1) {
    g.beginPath();
    g.arc(...sp(p), r, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = width;
      g.stroke();
    }
  }
  // A small airplane badge up and right of a station dot r px across: the
  // station reaches an airport terminal, so air riders board there.
  function plane(p, r) {
    const [u, w] = sp(p),
      bx = u + r * 0.7 + 4,
      by = w - r * 0.7 - 4;
    g.save();
    g.beginPath();
    g.arc(bx, by, 6.5, 0, Math.PI * 2);
    g.fillStyle = "#1f6fb2";
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = "white";
    g.stroke();
    g.translate(bx, by);
    g.rotate(Math.PI / 4);
    g.fillStyle = "white";
    g.beginPath();
    g.moveTo(0, -4.6);
    g.quadraticCurveTo(0.9, -4.2, 0.8, -1.6);
    g.lineTo(4.4, 0.8);
    g.lineTo(4.4, 1.7);
    g.lineTo(0.8, 0.7);
    g.lineTo(0.6, 3);
    g.lineTo(1.8, 4);
    g.lineTo(1.8, 4.6);
    g.lineTo(0, 4.1);
    g.lineTo(-1.8, 4.6);
    g.lineTo(-1.8, 4);
    g.lineTo(-0.6, 3);
    g.lineTo(-0.8, 0.7);
    g.lineTo(-4.4, 1.7);
    g.lineTo(-4.4, 0.8);
    g.lineTo(-0.8, -1.6);
    g.quadraticCurveTo(-0.9, -4.2, 0, -4.6);
    g.fill();
    g.restore();
  }
  // Does any of these lines (bundle stop entries) reach an airport from p?
  const flies = (p, serving) =>
    serving.some((e) => servesAirport(p, reachOf[s.lines[e.i].mode]));
  function path(points, color, width) {
    g.beginPath();
    for (const p of points) g.lineTo(...sp(p));
    g.lineWidth = width;
    g.strokeStyle = color;
    g.stroke();
  }
  // A label anchor moved below any stop dot it would cover, so names like
  // UT Austin don't hide the station the guide asks players to tap.
  function clear(name, p, size) {
    const half = (name.length * size * 0.3 + 10) / z,
      above = (size + 8) / z,
      below = 10 / z;
    const hit = s.stations.find(
      (v) =>
        Math.abs(v.p[0] - p[0]) < half &&
        v.p[1] > p[1] - above &&
        v.p[1] < p[1] + below,
    );
    return hit ? [p[0], hit.p[1] + (size + 12) / z] : p;
  }
  function text(t, p, size, color = "#445456") {
    g.font = "bold " + size + "px system-ui";
    g.textAlign = "center";
    g.lineWidth = 3;
    g.strokeStyle = "#fffff0cd";
    g.strokeText(t, ...sp(p));
    g.fillStyle = color;
    g.fillText(t, ...sp(p));
  }
  const layers = {};
  const index = (key, groups) => {
    layers[key] = Object.values(groups).map((lines) => {
      const path = new Path2D();
      let l = Infinity,
        r = -Infinity,
        t = Infinity,
        b = -Infinity;
      for (const line of lines) {
        path.moveTo(line[0], line[1]);
        for (let i = 0; i < line.length; i += 2) {
          const a = line[i],
            v = line[i + 1];
          l = Math.min(l, a);
          r = Math.max(r, a);
          t = Math.min(t, v);
          b = Math.max(b, v);
          path.lineTo(a, v);
        }
      }
      return { l, r, t, b, path };
    });
  };
  for (const [key, groups] of Object.entries(geo)) index(key, groups);
  // Static geography is drawn once into 512 px bitmaps per zoom level and reused
  // while panning. Levels are powers of two, so a bitmap is never scaled more than
  // about 1.2x. Only tiles touched by a demolition are redrawn.
  const TILE = 512,
    tiles = new Map(),
    blocks = new Map(),
    keep = new Set();
  let frame = 0,
    drawn = 0,
    spent = 0,
    missing = false,
    prewarming = false;
  const level = (zz) => Math.ceil(Math.log2(zz) - 0.25);
  const span = (L) => TILE / (2 ** L * d);
  // Tiles are drawn for one pixel ratio, so the ratio is part of their key.
  const tkey = (name, L, i, j) => name + "|" + L + "|" + i + "|" + j + "|" + d;
  function block(bx, by) {
    // Building outlines per 1 km block, kept with least-recently-used eviction.
    const k = bx * 65536 + by;
    let entry = blocks.get(k);
    if (entry) {
      blocks.delete(k);
      blocks.set(k, entry);
      return entry;
    }
    entry = new Path2D();
    ui.db.query(
      [1000 * bx, 1000 * by, 1000 * bx + 999, 1000 * by + 999],
      ({ ring, id }) => {
        if (ui.cleared.has(id)) return;
        entry.moveTo(...ring[0]);
        for (let i = 1; i < ring.length; i++) entry.lineTo(...ring[i]);
        entry.closePath();
      },
      0,
    );
    blocks.set(k, entry);
    if (blocks.size > 900) blocks.delete(blocks.keys().next().value);
    return entry;
  }
  const painters = {
    base(g, zz, l, t, r, b) {
      g.fillStyle = "#e7e5dc";
      g.fillRect(l, t, r - l, b - t);
      const layer = (k, color, width) => {
        g.strokeStyle = g.fillStyle = color;
        const pad = width ? width / zz : 0;
        if (width) g.lineWidth = width / zz;
        for (const v of layers[k] || [])
          if (
            v.r >= l - pad &&
            v.l <= r + pad &&
            v.t <= b + pad &&
            v.b >= t - pad
          ) {
            if (width) g.stroke(v.path);
            else g.fill(v.path, "evenodd");
          }
      };
      layer("park", "#b9d8b5");
      if (zz >= 0.072) {
        g.fillStyle = zz > 0.16 ? "#cfc7ba" : "#d6cfc4";
        g.strokeStyle = "#bdb5a7";
        g.lineWidth = 0.6 / zz;
        for (
          let bx = Math.floor((l - 300) / 1000);
          bx <= Math.floor((r + 300) / 1000);
          bx++
        )
          for (
            let by = Math.floor((t - 300) / 1000);
            by <= Math.floor((b + 300) / 1000);
            by++
          ) {
            const path = block(bx, by);
            g.fill(path);
            if (zz > 0.35) g.stroke(path);
          }
      }
      // Airside (airports.mjs): the airfield where aircraft move, in a
      // light grey under the roads, aprons and runways.
      g.fillStyle = "#dcdcd5";
      for (const f of aeroways.airside) {
        if (f.x0 + f.w * f.cell < l - 100 || f.x0 > r + 100 || f.y0 + f.h * f.cell < t - 100 || f.y0 > b + 100) continue;
        // Each row's runs of airside cells as one rectangle, worked out once.
        f.runs ||= runsOf(f);
        for (const [x, y, w] of f.runs)
          if (y + f.cell >= t - 100 && y <= b + 100 && x + w >= l - 100 && x <= r + 100) g.fillRect(x, y, w, f.cell + 0.5);
      }
      if (zz > 0.014)
        layer("road", "#fffefa", Math.max(0.65, Math.min(34 * zz, 4 + 8 * zz)));
      layer("water", "#89c9dc");
      if (zz > 0.04) layer("main", "#d1c7ab", Math.max(3, 59 * zz));
      layer("main", "#fffef5", Math.max(1, 46 * zz));
      layer("hwy", "#c9b784", Math.max(2, 80 * zz));
      layer("hwy", "#ffe1a0", Math.max(1, 60 * zz));
      // Airport aprons in grey and airport buildings a lighter black than
      // the runways (OpenStreetMap; the footprint data leaves most out).
      for (const [list, fill] of [
        [aeroways.aprons, "#bdbdb6"],
        [aeroways.buildings, "#3b3d3f"],
      ]) {
        g.fillStyle = fill;
        for (const a of list) {
          const [x0, y0, x1, y1] = a.box;
          if (x1 < l - 100 || x0 > r + 100 || y1 < t - 100 || y0 > b + 100) continue;
          g.beginPath();
          g.moveTo(...a.ring[0]);
          for (let i = 1; i < a.ring.length; i++) g.lineTo(...a.ring[i]);
          g.closePath();
          g.fill();
        }
      }
      // Runways in black at their real width, never thinner than 2 px.
      g.strokeStyle = "#111";
      g.lineCap = "butt";
      for (const [, , x1, y1, x2, y2, width] of runways) {
        if (
          Math.max(x1, x2) < l - 100 ||
          Math.min(x1, x2) > r + 100 ||
          Math.max(y1, y2) < t - 100 ||
          Math.min(y1, y2) > b + 100
        )
          continue;
        g.lineWidth = Math.max(width, 2 / zz);
        g.beginPath();
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
        g.stroke();
      }
      g.lineCap = "round";
    },
    transit(g, zz, l, t, r, b) {
      for (const [k, color, width] of [
        ["bus", "#354bbc", 2.7],
        ["rail", "#b81254", 4],
      ]) {
        g.strokeStyle = color;
        g.lineWidth = width / zz;
        for (const v of layers[k] || [])
          if (v.r >= l - 50 && v.l <= r + 50 && v.t <= b + 50 && v.b >= t - 50)
            g.stroke(v.path);
      }
    },
    // Real rail lines as railroad track (a rail with ties), grey so they
    // never read as one of the player's lines. Old corridors (abandoned,
    // disused, razed) sit under them as a faded dashed brown line.
    rails(g, zz, l, t, r, b) {
      const gone = (layers.old || []).filter(
        (v) => v.r >= l - 50 && v.l <= r + 50 && v.t <= b + 50 && v.b >= t - 50,
      );
      if (gone.length) {
        g.strokeStyle = "rgba(146,92,44,.72)";
        g.lineWidth = 3 / zz;
        g.lineCap = "butt";
        g.setLineDash([10 / zz, 6 / zz]);
        for (const v of gone) g.stroke(v.path);
        g.setLineDash([]);
        g.lineCap = "round";
      }
      for (const [k, color, width] of [
        ["freight", "#6d727a", 1.6],
        ["passenger", "#3f444b", 2],
      ]) {
        g.strokeStyle = color;
        const shown = (layers[k] || []).filter(
          (v) => v.r >= l - 50 && v.l <= r + 50 && v.t <= b + 50 && v.b >= t - 50,
        );
        g.lineCap = "butt";
        g.lineWidth = (width * 4) / zz;
        g.setLineDash([(width * 0.8) / zz, (width * 4) / zz]);
        for (const v of shown) g.stroke(v.path);
        g.setLineDash([]);
        g.lineCap = "round";
        g.lineWidth = width / zz;
        for (const v of shown) g.stroke(v.path);
      }
    },
    home: heat("home"),
    work: heat("work"),
  };
  // Census layers in five log steps with rounded edges (heat.mjs): each tile
  // is shaded at half size and scaled up smoothly, which softens the edges.
  const heats = {};
  let shadeBuf = null,
    campusPrint = "";
  // Open campuses add their jobs to the jobs heat map: redraw it when one opens.
  function campusHeat() {
    const print = (s.growth?.campuses || [])
      .filter((c) => c.opens <= s.month)
      .map((c) => c.p.join() + ":" + c.jobs)
      .join(";");
    if (print === campusPrint) return;
    campusPrint = print;
    delete heats.work;
    for (const k of [...tiles.keys()]) if (k.startsWith("work|")) tiles.delete(k);
  }
  function heat(kind) {
    return (g, zz, l, t, r, b) => {
      const f = (heats[kind] ||= heatField(
        data.zones,
        kind === "work" ? jobsWithCampuses(data, s) : data[kind],
        region.bounds,
      ));
      const T = g.canvas.width,
        S = T / 2;
      shadeBuf ||= document.createElement("canvas");
      if (shadeBuf.width !== S) shadeBuf.width = shadeBuf.height = S;
      const q = shadeBuf.getContext("2d"),
        img = q.createImageData(S, S);
      if (!shadeHeat(f, palettes[kind], l, t, r, b, S, S, img.data)) return;
      q.putImageData(img, 0, 0);
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = "high";
      g.drawImage(shadeBuf, 0, 0, T, T);
      g.restore();
    };
  }
  const pool = [];
  function draw(name, L, i, j) {
    const zz = 2 ** L,
      size = span(L),
      l = i * size,
      t = j * size;
    const canvas = pool.pop() || document.createElement("canvas");
    if (canvas.width !== TILE) canvas.width = canvas.height = TILE;
    const g = canvas.getContext("2d");
    g.setTransform(zz * d, 0, 0, zz * d, -l * zz * d, -t * zz * d);
    if (name !== "base") g.clearRect(l, t, size, size);
    g.lineCap = "round";
    g.lineJoin = "round";
    painters[name](g, zz, l, t, l + size, t + size);
    const tile = { canvas, used: frame, L, l, t, r: l + size, b: t + size };
    drawn++;
    tiles.set(tkey(name, L, i, j), tile);
    return tile;
  }
  function evict() {
    const limit = Math.max(
      64,
      Math.min(160, ((w * h * d * d) / TILE / TILE) * 8),
    );
    if (tiles.size <= limit) return;
    const old = [...tiles].filter(([k, v]) => v.used < frame && !keep.has(k));
    old.sort((a, b) => a[1].used - b[1].used);
    for (const [k, v] of old.slice(0, tiles.size - limit)) {
      tiles.delete(k);
      if (pool.length < 16) pool.push(v.canvas);
      else v.canvas.width = 0; // release the bitmap now rather than at garbage collection
    }
  }
  function get(name, L, i, j, render) {
    const k = tkey(name, L, i, j);
    let tile = tiles.get(k);
    if (!tile && render) {
      const begin = performance.now();
      tile = draw(name, L, i, j);
      spent += performance.now() - begin;
    }
    if (tile) tile.used = frame;
    return tile;
  }
  // Blit one layer for the current camera. Missing tiles borrow a coarser level
  // and are drawn over the next frames within a small time budget.
  function blit(name, alpha = 1) {
    const L = level(z),
      size = span(L),
      [left, top] = world([0, 0]),
      [right, bottom] = world([w, h]);
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = alpha;
    if (name === "base") { c.fillStyle = "#e7e5dc"; c.fillRect(0,0,c.canvas.width,c.canvas.height); }
    const edge = (v, o, s) => Math.round((s + (v - o) * z) * d);
    const i0 = Math.floor(left / size),
      i1 = Math.floor(right / size),
      j0 = Math.floor(top / size),
      j1 = Math.floor(bottom / size),
      ci = (i0 + i1) / 2,
      cj = (j0 + j1) / 2;
    const order = [];
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) order.push([i, j]);
    order.sort(
      (a, b) =>
        Math.hypot(a[0] - ci, a[1] - cj) - Math.hypot(b[0] - ci, b[1] - cj),
    );
    for (const [i, j] of order) {
      const u = edge(i * size, x, cx),
        v = edge(j * size, y, cy),
        u2 = edge((i + 1) * size, x, cx),
        v2 = edge((j + 1) * size, y, cy);
      const coast = settlePan && name === "base" && L > -7;
      const tile = get(name, L, i, j, prewarming || (!coast && spent < 7));
      if (tile) {
        c.drawImage(tile.canvas, u, v, u2 - u, v2 - v);
        continue;
      }
      if (!coast) missing = true;
      for (let up = 1; up <= 14; up++) {
        const f = 2 ** up,
          pi = Math.floor(i / f),
          pj = Math.floor(j / f),
          parent = get(name, L - up, pi, pj, false);
        if (!parent) continue;
        const sx = ((i - pi * f) * TILE) / f,
          sy = ((j - pj * f) * TILE) / f;
        c.drawImage(
          parent.canvas,
          sx,
          sy,
          TILE / f,
          TILE / f,
          u,
          v,
          u2 - u,
          v2 - v,
        );
        break;
      }
    }
    c.restore();
  }
  // Coarse levels for the whole region stay in memory so any view has a fallback.
  function prewarm() {
    prewarming = true;
    // At 2x the previous three levels rasterized 203 Texas tiles and
    // pinned 60 of 64 slots. Reserve only the coarsest fallback.
    const L = Math.min(-8, level(4 * TILE / (Math.max(east-west,south-north) * d)) - 1);
    {
      const size = span(L);
      for (
        let i = Math.floor((west - 25000) / size);
        i <= Math.floor((east + 25000) / size);
        i++
      )
        for (
          let j = Math.floor((north - 25000) / size);
          j <= Math.floor((south + 25000) / size);
          j++
        ) {

          get("base", L, i, j, true);
          keep.add(tkey("base", L, i, j));
        }
    }
    prewarming = false;
  }
  // Fill tiles around the view while the map is idle so the next pan finds them ready.
  let idle = 0,
    moved = 0;
  function ahead() {
    idle = 0;
    if (dirty || performance.now() - moved < 200) return schedule();
    const [left, top] = world([0, 0]),
      [right, bottom] = world([w, h]);
    const begin = performance.now();
    // Overlay tiles at the current zoom first, so the next pan starts from cache.
    if (shown === fingerprint()) {
      const size = TILE / (z * d);
      for (
        let i = Math.floor(left / size) - 1;
        i <= Math.floor(right / size) + 1;
        i++
      )
        for (
          let j = Math.floor(top / size) - 1;
          j <= Math.floor(bottom / size) + 1;
          j++
        ) {
          if (tiles.has("net|" + i + "|" + j)) continue;
          if (performance.now() - begin > 8) return schedule();
          net(i, j, size).used = frame;
        }
      still = Math.max(still, 3);
    }
    for (const [step, ring] of [
      [0, 1],
      [-1, 0],
    ]) {
      const L = level(z) + step,
        size = span(L);
      for (
        let i = Math.floor(left / size) - ring;
        i <= Math.floor(right / size) + ring;
        i++
      )
        for (
          let j = Math.floor(top / size) - ring;
          j <= Math.floor(bottom / size) + ring;
          j++
        ) {
          if (tiles.has(tkey("base", L, i, j))) continue;
          if (performance.now() - begin > 8) return schedule();
          draw("base", L, i, j).used = frame;
        }
    }
  }
  function schedule() {
    if (!idle) idle = setTimeout(ahead, 60);
  }
  let seen = new Set(ui.cleared);
  function demolitions() {
    if (seen.size === ui.cleared.size) return;
    for (const id of ui.cleared) {
      if (seen.has(id)) continue;
      const [a, b] = ui.db.locate(id);
      const l = a - 350,
        t = b - 350,
        r = a + 600,
        bt = b + 600;
      for (let bx = Math.floor(l / 1000); bx <= Math.floor(r / 1000); bx++)
        for (let by = Math.floor(t / 1000); by <= Math.floor(bt / 1000); by++)
          blocks.delete(bx * 65536 + by);
      for (const [k, v] of tiles)
        if (
          k.startsWith("base|") &&
          v.r >= l &&
          v.l <= r &&
          v.b >= t &&
          v.t <= bt
        ) {
          tiles.delete(k);
          keep.delete(k);
        }
    }
    seen = new Set(ui.cleared);
  }
  function polygon(points, fill, stroke, width = 1) {
    if (!points.length) return;
    g.beginPath();
    g.moveTo(...sp(points[0]));
    for (let i = 1; i < points.length; i++) g.lineTo(...sp(points[i]));
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = width;
      g.stroke();
    }
  }
  function clearance() {
    const a = ui.animation;
    if (!a) return;
    const progress = (performance.now() - a.time) / 1650;
    if (progress >= 1) {
      ui.animation = null;
      return;
    }
    c.save();
    if (!a.hits.length) {
      c.globalAlpha = 1 - progress;
      polygon(a.ring, "#ffd381", "#ea8825", 3);
    }
    for (const { id, ring } of a.hits) {
      const t = Math.max(0, Math.min(1, (progress - (id % 101) / 350) * 1.4));
      const [u, v] = sp(ring[0]);
      if (u < -400 || v < -400 || u > w + 400 || v > h + 400) continue;
      c.globalAlpha = 1 - t;
      c.save();
      c.translate(u, v);
      c.scale(1 - 0.8 * t * t, 1 - t * t);
      c.translate(-u, -v);
      polygon(ring, "#be7954", "#864222");
      c.restore();
      if (t > 0)
        for (let j = 0; j < 6; j++) {
          const ang = id + j * 2.4,
            range = (8 + ((id + j) % 13)) * t;
          c.fillStyle = j % 2 ? "#f8e0ba" : "#bf9870";
          c.globalAlpha = Math.sin(Math.PI * t) * 0.55;
          c.beginPath();
          c.arc(
            u + Math.cos(ang) * range,
            v + Math.sin(ang) * range - 18 * t * t,
            2 + 8 * t,
            0,
            Math.PI * 2,
          );
          c.fill();
        }
    }
    c.restore();
    render();
  }

  // Parts of a polyline that cross box, each with its distance along the line in
  // pixels so dashes continue across tile edges.
  function pieces(way, box) {
    if (!box || way.length < 2) return [{ pts: way, offset: 0 }];
    const [l, t, r, b] = box,
      out = [];
    let run = null,
      length = 0;
    for (let k = 1; k < way.length; k++) {
      const p = way[k],
        q = way[k - 1];
      if (
        Math.max(p[0], q[0]) >= l &&
        Math.min(p[0], q[0]) <= r &&
        Math.max(p[1], q[1]) >= t &&
        Math.min(p[1], q[1]) <= b
      ) {
        if (!run) out.push((run = { pts: [q], offset: length }));
        run.pts.push(p);
      } else run = null;
      length += Math.hypot(p[0] - q[0], p[1] - q[1]) * z;
    }
    return out;
  }
  // A line's track as drawn, rail bends rounded into curves. Kept while its
  // legs are the same (the draft grows its legs in place, so count them too).
  const ways = new WeakMap();
  function way(l) {
    if (!l.legs?.length) return l.points;
    const got = ways.get(l.legs);
    if (got && got.n === l.legs.length && got.last === l.legs.at(-1))
      return got.path;
    const path = track(l);
    ways.set(l.legs, { n: l.legs.length, last: l.legs.at(-1), path });
    return path;
  }
  // A line's track, rounded on rail, each leg as drawn: offset onto the line's
  // own ribbon where it shares track with other lines (ribbons.mjs).
  function route(l, i, dashed, box, rib, phase) {
    if (!l.points.length) return;
    const col = l.color || colors[i % colors.length];
    const legs =
      l.legs?.length === l.points.length - 1
        ? l.legs
        : l.points.slice(1).map((p, j) => [l.points[j], p]);
    // Stretches built the same way are drawn as one path; a line may mix
    // ground level, viaduct and tunnel (depth.mjs).
    const groups = [];
    legs.forEach((leg, j) => {
      const k = kindAt(l, j),
        last = groups.at(-1);
      // Rail legs are drawn along their curves (curves.mjs).
      const shaped = rib
        ? offset(rib, z, rib.starts[j], rib.starts[j + 1])
        : curve(leg, l.mode);
      if (last?.k === k) last.way.push(...shaped.slice(1));
      else groups.push({ k, way: shaped.slice() });
    });
    if (!groups.length) groups.push({ k: kindAt(l, 0), way: l.points });
    for (const v of groups) v.runs = pieces(v.way, box);
    const stroke = (runs, color, width) => {
      for (const run of runs) {
        g.lineDashOffset = -run.offset;
        path(run.pts, color, width);
      }
    };
    // Beds and white casing go under every line's colour, so lines side by
    // side on shared track don't cover each other.
    if (phase !== "over") {
      for (const v of groups)
        if (v.k === "surface") stroke(v.runs, "#a84b2955", Math.max(10, 20 * z));
      for (const v of groups)
        if (v.k === "elevated") {
          g.save();
          g.translate(0, 5);
          stroke(v.runs, "#1b283740", 12);
          g.restore();
          stroke(v.runs, "#294246", 10);
        }
      // Deep tunnels sit under a soft grey band (Logan: "a dashed line ...
      // an opaque gray filter"); other track keeps its white casing.
      for (const v of groups) stroke(v.runs, v.k === "deep" ? "#9aa1a9b0" : "#fff", v.k === "deep" ? 10 : 8);
    }
    if (phase === "under") return;
    for (const v of groups) {
      if (dashed) g.setLineDash([]);
      else if (below(v.k)) g.setLineDash(v.k === "cut" ? [14, 3] : [10, 7]);
      if (dashed && v.k === "elevated") stroke(v.runs, "#59477566", 10);
      stroke(v.runs, dashed ? trackPaint[v.k] : col, dashed ? 6 : 5);
      if (dashed) stroke(v.runs, "#ffffffaa", 1.5);
      // A grey wash over a deep tunnel's dashes, so it reads as underground.
      if (v.k === "deep" && !dashed) stroke(v.runs, "rgba(110,118,128,0.5)", 5);
      g.setLineDash([]);
    }
    g.lineDashOffset = 0;
    // Tunnel portals: a dark dome just inside the tunnel, its round side
    // pointing in, so entrances and exits read at any zoom.
    for (const c of changes(l)) {
      if (!c.portal) continue;
      const p = l.points[c.at];
      if (box && !near(p, box[0], box[1], box[2], box[3], 40 / z)) continue;
      const leg = below(c.to) ? legs[c.at] : legs[c.at - 1],
        q = below(c.to) ? leg?.[1] : leg?.at(-2);
      if (!q) continue;
      const [u, v] = sp(p),
        [u2, v2] = sp(q),
        len = Math.hypot(u2 - u, v2 - v) || 1,
        at = Math.min(24, len / 2),
        a = Math.atan2(v2 - v, u2 - u),
        cx = u + ((u2 - u) / len) * at,
        cy = v + ((v2 - v) / len) * at;
      g.save();
      g.beginPath();
      g.arc(cx, cy, 10, a - Math.PI / 2, a + Math.PI / 2);
      g.closePath();
      g.fillStyle = "#1b2837";
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = "#fff";
      g.stroke();
      g.restore();
    }
    // Open lines' stops are drawn once for all lines (stops below).
    if (phase) return;
    for (const p of l.points)
      if (!box || near(p, box[0], box[1], box[2], box[3], 0))
        dot(p, 5, "white", col, 3);
  }
  // Each station on open lines: a white circle ringed in the colour of every
  // line that stops there, each arc facing that line's ribbon.
  function stops(bundle, skip, l, t, r, b) {
    for (const v of bundle.stops.values()) {
      if (!near(v.p, l, t, r, b, 20 / z)) continue;
      const serving = v.lines.filter((e) => !skip.has(e.i));
      if (!serving.length) continue;
      const [u, w] = sp(v.p),
        radius = ringRadius(v.spread),
        n = serving.length;
      g.beginPath();
      g.arc(u, w, radius, 0, Math.PI * 2);
      g.fillStyle = "white";
      g.fill();
      g.lineWidth = v.spread ? 4 : 3;
      // The first line's arc is centred on its left, the next round from it.
      const start = v.angle + Math.PI - Math.PI / n;
      serving.forEach((e, k) => {
        const line = s.lines[e.i];
        g.beginPath();
        g.arc(u, w, radius, start + (k * 2 * Math.PI) / n, start + ((k + 1) * 2 * Math.PI) / n);
        g.strokeStyle = line.color || colors[e.i % colors.length];
        g.stroke();
      });
      // Build draws its own station dots and badges on top.
      if (ui.tab !== 0 && flies(v.p, serving)) plane(v.p, radius);
    }
  }
  // Rail bends on the route being drawn: a handle to drag on each, and the
  // speed of any curve that slows trains below their running speed.
  function bends(draft) {
    const cruise = service[draft.mode][0];
    g.font = "bold 11px system-ui";
    g.textAlign = "center";
    for (const leg of draft.legs) {
      // Track traced along real rail has many points; show them spaced out.
      let last = sp(leg[0]);
      for (let k = 1; k < leg.length - 1; k++) {
        const q = sp(leg[k]);
        if (Math.hypot(q[0] - last[0], q[1] - last[1]) < 18) continue;
        dot(leg[k], 6, "white", "#18a46f", 2.5);
        last = q;
      }
      for (const b of slow(leg, cruise)) {
        const [x, y] = sp(b.mid),
          t = "R " + Math.round(b.r) + " m · " + b.kmh + " km/h",
          w = t.length * 7 + 8;
        g.fillStyle = b.kmh < cruise * 0.6 ? "#c8283f" : "#d28700";
        g.beginPath();
        g.roundRect(x - w / 2, y - 24, w, 15, 7);
        g.fill();
        g.fillStyle = "#fff";
        g.fillText(t, x, y - 13);
      }
    }
    g.textAlign = "start";
  }
  // Avoid measuring the DOM in the paint loop. The thinking panel sits
  // in the upper left, with its height changing as decisions come in.
  let panelHeight = 0;
  const thinking = document.getElementById("think");
  if (thinking && typeof ResizeObserver !== "undefined")
    new ResizeObserver(([entry]) => {
      panelHeight = entry.contentRect.height;
      render();
    }).observe(thinking);
  function cityMarks() {
    g.save();
    g.font = "bold 11px system-ui";
    g.textAlign = "center";
    const occupied = [];
    for (const v of ui.cityGoals) {
      const [x, y] = sp(v.p);
      if (x < 0 || y < 0 || x > w || y > h) continue;
      const color = v.ok ? "#13755c" : "#132d38";
      dot(v.p, 5, color, "white", 2);
      const t = v.ok
          ? "✓ " + v.name
          : v.name + " · " + v.near + " near · " + v.fast + " in 45",
        width = g.measureText(t).width + 12,
        left = Math.max(4, Math.min(w - width - 4, x - width / 2));
      if (z < 0.009 || width > w - 8) continue;
      for (const top of [y - 33, y + 13]) {
        if (
          top < 4 ||
          top + 19 > h ||
          (panelHeight && left < 266 && top < panelHeight + (w <= 760 ? 110 : 36))
        )
          continue;
        if (
          occupied.some(
            ([a, b, c]) => left < c && left + width > a && Math.abs(b - top) < 22,
          )
        )
          continue;
        occupied.push([left, top, left + width]);
        g.fillStyle = color;
        g.beginPath();
        g.roundRect(left, top, width, 19, 8);
        g.fill();
        g.fillStyle = "white";
        g.fillText(t, left + width / 2, top + 13);
        break;
      }
    }
    g.restore();
  }
  function planningMarks() {
    if (ui.flows) {
      const { origin, rows, selected } = ui.flows;
      const max = Math.max(1, ...rows.map((v) => v.n));
      for (const r of rows) {
        path(
          [origin, r.p],
          r.lost > r.n / 2 ? "#c0472e99" : "#087b7799",
          1 + 6 * Math.sqrt(r.n / max),
        );
        dot(r.p, 4, "#183949", "white", 1);
      }
      if (selected) {
        path([origin, selected.p], "#172d46", 3);
        dot(selected.p, 7, "#e04719", "white", 2);
      }
      dot(origin, 7, "white", "#132d38", 3);
    }
    ui.compare?.forEach(({ line }, i) => {
      for (const leg of line.legs) path(leg, studyColors[i], 7 - i * 2);
      for (const p of line.points) dot(p, 4, "white", studyColors[i], 2);
    });
  }
  // Develop: the lot being shaped (lot.mjs), with a handle on each corner, a
  // + dot on each edge long enough to hold one, and a tag with its acres,
  // cost and how full the station area gets. A new lot settles in from a
  // little larger, as if dropped onto the map.
  function lotMarks() {
    if (ui.drawing && ui.fill) return fillMarks();
    const shaping = ui.drawing && ui.ring.length > 0;
    let ring = shaping
      ? ui.ring
      : ui.site?.phase === "listed"
        ? ui.site.ring
        : [];
    if (!ring.length) return;
    // A lot across streets: one building each side, tied by sky bridges.
    const pieces = (cut) => {
      if (!cut) return;
      for (const piece of cut.parts) polygon(piece, "#ffffff59", "#c35018", 1.5);
      g.lineCap = "butt";
      for (const k of cut.links) {
        const [a, b] = [k.a, k.b].map(sp);
        for (const [c, w] of [["#174f73", 8], ["#5bb6e8", 5]]) {
          g.beginPath();
          g.moveTo(...a);
          g.lineTo(...b);
          g.strokeStyle = c;
          g.lineWidth = w;
          g.stroke();
        }
      }
      g.lineCap = "round";
    };
    if (!shaping) {
      const all = [ui.site, ...(ui.site.parts || [])];
      for (const v of all) polygon(v.ring, "#ffad383d", "#c35018", 2);
      pieces(ui.site.links && { parts: [], links: ui.site.links });
      return all.forEach((v) => v.ring.forEach((p) => dot(p, 4, "white", "#c35018", 2)));
    }
    const age = (performance.now() - (ui.dropAt || 0)) / 280;
    if (age < 1) {
      const k = 1 + 0.4 * (1 - age) ** 3,
        mx = ring.reduce((a, p) => a + p[0], 0) / ring.length,
        my = ring.reduce((a, p) => a + p[1], 0) / ring.length;
      ring = ring.map(([a, b]) => [mx + (a - mx) * k, my + (b - my) * k]);
      g.globalAlpha = Math.min(1, 0.25 + age);
      missing = true;
    }
    const bad = !!ui.lotIssue,
      edge = bad ? "#c62828" : "#c35018",
      r = ui.lotHandle || 6;
    polygon(ring, bad ? "#e5484d2e" : "#ffad3846", edge, 2.5);
    if (!bad && age >= 1) pieces(ui.cut);
    const scr = ring.map(sp);
    g.lineWidth = 2;
    for (const m of mids(scr, ui.lotGrab || 14)) {
      const [x, y] = m.p,
        q = r * 0.8;
      g.beginPath();
      g.arc(x, y, q, 0, Math.PI * 2);
      g.fillStyle = "#fff8ef";
      g.fill();
      g.strokeStyle = edge;
      g.stroke();
      g.beginPath();
      g.moveTo(x - q * 0.5, y);
      g.lineTo(x + q * 0.5, y);
      g.moveTo(x, y - q * 0.5);
      g.lineTo(x, y + q * 0.5);
      g.stroke();
    }
    // A corner held long turns red: lifting the finger removes it.
    ring.forEach((p, i) =>
      i === ui.lotDoomed
        ? dot(p, r + 4, "#c62828", "white", 2.5)
        : dot(p, i === ui.lotHeld ? r + 3 : r, "white", edge, 2.5),
    );
    g.globalAlpha = 1;
    const text = ui.lotText;
    if (!text) return;
    const top = scr.reduce((a, p) => (p[1] < a[1] ? p : a)),
      x = scr.reduce((a, p) => a + p[0], 0) / scr.length;
    g.font = "bold 12px system-ui";
    g.textAlign = "center";
    const w = g.measureText(text).width + 14,
      y = Math.max(22, top[1] - r - 12);
    g.fillStyle = bad ? "#c62828" : "#2b2118";
    g.beginPath();
    g.roundRect(x - w / 2, y - 15, w, 20, 10);
    g.fill();
    g.fillStyle = "#fff";
    g.fillText(text, x, y);
    g.textAlign = "start";
  }
  // Fill: the zone's lots, each tinted by the use picked for it, with its
  // symbol; open lots stay light. Lots still being priced show grey.
  const useFill = ["#2f8f7fd9", "#3b6fd1d9", "#d98a1fd9", "#8a55c7d9"],
    useDark = ["#17594f", "#1f4596", "#985a0a", "#58308a"];
  function fillMarks() {
    const f = ui.fill;
    polygon(f.ring, "#ffad3814", "#c35018", 2);
    for (const lot of f.lots) {
      const k = f.busy ? -1 : lot.use;
      polygon(lot.ring, k >= 0 ? useFill[k] : "#ffffff70", k >= 0 ? "#ffffff" : "#9a8f84", k >= 0 ? 1.5 : 1);
      if (k < 0) continue;
      const xs = lot.ring.map((p) => sp(p)[0]),
        w = Math.max(...xs) - Math.min(...xs);
      if (w < 26) continue;
      const [x, y] = sp(lot.p);
      dot(lot.p, 10, useDark[k], "white", 1.5);
      drawSymbol(g, useSymbol(k), x, y, 12);
    }
  }
  const near = (p, l, t, r, b, pad) =>
    p[0] >= l - pad && p[0] <= r + pad && p[1] >= t - pad && p[1] <= b + pad;
  let extents = new WeakMap();
  function extent(l) {
    let e = extents.get(l);
    if (!e) {
      e = [Infinity, Infinity, -Infinity, -Infinity];
      for (const p of way(l)) {
        e[0] = Math.min(e[0], p[0]);
        e[1] = Math.min(e[1], p[1]);
        e[2] = Math.max(e[2], p[0]);
        e[3] = Math.max(e[3], p[1]);
      }
      extents.set(l, e);
    }
    return e;
  }
  // Each corridor's pieces as paths, made once.
  const corridorPath = new WeakMap();
  function corridorPaths(c) {
    let out = corridorPath.get(c);
    if (!out) {
      out = c.lines.map((line) => {
        const path = new Path2D();
        path.moveTo(line[0], line[1]);
        for (let k = 2; k < line.length; k += 2) path.lineTo(line[k], line[k + 1]);
        return path;
      });
      corridorPath.set(c, out);
    }
    return out;
  }
  // Everything that changes only with construction or the open tab, for the area
  // l..r, t..b in world metres.
  function scene(l, t, r, b, tiled) {
    const pad = 140 / z,
      box = tiled ? [l - 40 / z, t - 40 / z, r + 40 / z, b + 40 / z] : null;
    g.save();
    g.translate(ox, oy);
    g.scale(z, z);
    const cells = ui.grid || ui.tab === 2,
      picks = ui.tab === 2 && ui.shown ? ui.shown() : null;
    for (let a = Math.floor(l / 4000); a <= Math.floor(r / 4000); a++)
      for (let v = Math.floor(t / 4000); v <= Math.floor(b / 4000); v++) {
        const key = [a, v].join(","),
          open = s.owned.includes(key),
          valid = inside([a * 4000 + 2000, v * 4000 + 2000]);
        if (!open) {
          g.fillStyle = valid ? "#42596622" : "#42596642";
          g.fillRect(a * 4000, v * 4000, 4000, 4000);
        }
        if (cells && (z > 0.009 || open) && valid) {
          g.strokeStyle = open ? "#277477aa" : "#3e54594a";
          g.lineWidth = (open ? 1.4 : 0.8) / z;
          g.setLineDash([5 / z, 4 / z]);
          g.strokeRect(a * 4000, v * 4000, 4000, 4000);
        }
        if (picks?.has(key)) {
          g.fillStyle = "#ffa12852";
          g.fillRect(a * 4000, v * 4000, 4000, 4000);
          g.strokeStyle = "#e07b00";
          g.lineWidth = 2 / z;
          g.setLineDash([]);
          g.strokeRect(a * 4000 + 1 / z, v * 4000 + 1 / z, 4000 - 2 / z, 4000 - 2 / z);
        }
      }
    // Old rail corridors: in Expand all of them, dashed until bought and
    // orange when picked; elsewhere only the ones you own.
    const railPicks = ui.tab === 2 ? ui.lines : null;
    for (const c of corridors) {
      const mine = owns(c),
        picked = railPicks?.has(c.id) && !mine;
      if ((!mine && !railPicks) || c.box[2] < l - pad || c.box[0] > r + pad || c.box[3] < t - pad || c.box[1] > b + pad)
        continue;
      g.strokeStyle = picked ? "#e07b00" : mine ? "#8a5428" : "rgba(146,92,44,.85)";
      g.lineWidth = (picked ? 6 : mine ? 4 : 3.5) / z;
      g.setLineDash(mine || picked ? [] : [10 / z, 6 / z]);
      g.lineCap = "butt";
      for (const path of corridorPaths(c)) g.stroke(path);
      g.setLineDash([]);
      g.lineCap = "round";
    }
    g.restore();
    // Price on each picked corridor, at its middle.
    if (railPicks)
      for (const c of corridors)
        if (railPicks.has(c.id) && !owns(c)) {
          const line = c.lines[0], price = priceOf(c);
          dot(line.slice(0, 2), 4, "white", "#e07b00", 2);
          dot(line.slice(-2), 4, "white", "#e07b00", 2);
          if (near(c.mid, l, t, r, b, pad))
            text(price < 1 ? "$" + Math.round(price * 1000) + "k" : "$" + +price.toFixed(2) + "M", c.mid, 13, "#8a4a00");
        }
    // Price on each picked tile once tiles are big enough to read it.
    if (picks?.size && 4000 * z > 56)
      for (const key of picks) {
        const [a, v] = key.split(",").map((n) => n * 4000 + 2000);
        if (near([a, v], l, t, r, b, 2000 + pad))
          text("$" + ui.price(key) + "M", [a, v], z * 4000 > 140 ? 15 : 12, "#8a4a00");
      }
    if (z > 0.06 && !area) {
      for (const [name, a, v, angle] of [
        ["Lady Bird Lake", 1250, 1090, 0.6],
        ["Colorado River", -3040, -1900, 1.09],
      ]) {
        if (!near([a, v], l, t, r, b, pad)) continue;
        g.save();
        g.translate(...sp([a, v]));
        g.rotate(angle);
        g.textAlign = "center";
        g.fillStyle = "#29607b";
        g.font = "italic 12px Georgia";
        g.fillText(name, 0, 0);
        g.restore();
      }
    }
    for (const [name, a, v, short] of fields)
      if (near([a, v], l, t, r, b, pad))
        text(z > 0.034 ? name : short, [a, v], z > 0.09 ? 13 : 10, "#111");
    if (z > 0.034) {
      for (const [name, a, v] of labels)
        if (
          near([a, v], l, t, r, b, pad) &&
          (z > 0.077 ||
            !["West Campus", "Bouldin Creek", "Holly", "Clarksville"].includes(
              name,
            ))
        ) {
          const size = z > 0.09 ? 14 : 11;
          text(name, clear(name, [a, v], size), size);
        }
    }
    for (const [name, a, v, people] of towns)
      if (
        z > (people >= 20000 ? 0.006 : people >= 5000 ? 0.012 : 0.024) &&
        near([a, v], l, t, r, b, pad)
      )
        text(name, [a, v], z > 0.09 ? 13 : 11, "#2c4b57");
    for (const [name, a, v] of places)
      if ((area || z <= 0.034 || name !== "Austin") && near([a, v], l, t, r, b, pad))
        text(name.toUpperCase(), [a, v], z < 0.006 ? 10 : 14, "#173b49");
    for (const site of ui.showSites === false ? [] : s.sites) {
      if (!near(site.p, l, t, r, b, pad + 600)) continue;
      const open = site.phase === "open",
        building = site.phase === "building",
        // Zoomed in, the lot fades so the floor plan inside it stands out.
        plan = (open || building) && z > 0.25;
      polygon(
        site.ring,
        open
          ? plan ? "#15977838" : "#15977880"
          : building
            ? plan ? "#f4b74b4d" : "#f4b74b99"
            : "#dca56c88",
        site === ui.site && ui.tab === 3 ? "#dc491f" : "#20504d",
        2,
      );
      if (plan) {
        const size = Math.sqrt(site.plan.coverage / 100);
        g.save();
        g.clip();
        const base = site.ring.map((p) =>
          p.map((v, i) => site.p[i] + (v - site.p[i]) * size),
        );
        // Flat 2D floor plan: the building's footprint inside its lot.
        polygon(
          base,
          open ? "#1f9b7a" : "#e7a83a",
          open ? "#0f4f40" : "#8a5a12",
          1.5,
        );
        g.restore();
      }
      if (z < 0.22) dot(site.p, 4, open ? "#007758" : "#b47120", "white", 1);
    }
    // Employer campuses won with your land (growth.mjs) fill the lot you drew:
    // dark once open, amber while it is built, with its floor plan inside.
    for (const c of ui.showSites === false ? [] : s.growth?.campuses || []) {
      if (!c.ring?.length || !near(c.p, l, t, r, b, pad + 600)) continue;
      const open = c.opens <= s.month,
        plan = z > 0.25;
      polygon(
        c.ring,
        open
          ? plan ? "#2b2f3a40" : "#2b2f3aa6"
          : plan ? "#f4b74b4d" : "#f4b74b99",
        open ? "#1b1e26" : "#8a5a12",
        2,
      );
      if (plan) {
        g.save();
        g.clip();
        polygon(
          c.ring.map((q) => q.map((v, i) => c.p[i] + (v - c.p[i]) * 0.8)),
          open ? "#3b4151" : "#e7a83a",
          open ? "#14161c" : "#8a5a12",
          1.5,
        );
        g.restore();
      }
    }
    // Develop tab: airport grounds, where nothing may be built (airports.mjs).
    if (ui.tab === 3)
      for (const a of airportGrounds) {
        const [x0, y0, x1, y1] = a.box;
        if (x1 < l || x0 > r || y1 < t || y0 > b) continue;
        g.setLineDash([6, 5]);
        polygon(a.ring, "#5d6b7512", "#5d6b7570", 1.5);
        g.setLineDash([]);
      }
    // Develop tab: each station area, tinted by how full it is.
    if (ui.tab === 3)
      for (const a of ui.areas || [])
        if (near(a.p, l, t, r, b, 900)) {
          const k = a.fill > 1 ? 2 : a.fill > 0.75 ? 1 : 0;
          dot(a.p, 900 * z, fills[k][0], fills[k][1]);
          if (z > 0.06 && a.built + a.pipeline > 0)
            text(
              Math.round(((a.built + a.pipeline) / a.room) * 100) + "%",
              [a.p[0], a.p[1] - 22 / z],
              12,
              fills[k][2],
            );
          // An employer is looking: the area's stars, a shade darker than
          // its tint, under the station (fuller where it meets the need).
          // Inside the area's bottom rim, clear of the station's name.
          if (z > 0.03 && a.star)
            text(a.star, [a.p[0], a.p[1] + Math.max(44 / z, 900 - 12 / z)], a.meets ? 12 : 11, a.meets ? "#0b4a43" : "#2f6b63");
        }
    // Lines sharing track sit side by side (ribbons.mjs): every line's bed
    // and casing first, then the colours, then the stations once.
    const bundle = ribbons(s.lines),
      shown = [],
      skip = new Set();
    s.lines.forEach((line, i) => {
      // The line being edited is drawn as the dashed draft instead.
      if (line.id && line.id === ui.draft.editing) return skip.add(i);
      const e = extent(line);
      if (
        e[2] >= l - pad &&
        e[0] <= r + pad &&
        e[3] >= t - pad &&
        e[1] <= b + pad
      )
        shown.push(i);
    });
    if (ui.showLines !== false) {
      for (const i of shown) route(s.lines[i], i, false, box, bundle.lines[i], "under");
      for (const i of shown) route(s.lines[i], i, false, box, bundle.lines[i], "over");
    }
    if (z >= .06 && ui.showStations !== false) {
      for (const i of shown) {
        const line = s.lines[i];
        if (!line.crossingCount) continue;
        for (const p of line.points)
          for (const link of line.platforms?.[p.join(",")]?.crossings || []) {
            g.save();
            if (link.kind === "tunnel") g.setLineDash([5, 3]);
            path([p, link.to], "#075f53", 4);
            path([p, link.to], "#92efc2", 2);
            dot(link.to, 3, "white", "#075f53", 1);
            g.restore();
          }
      }
    }
    const stations = ui.showStations !== false;
    if (stations) stops(bundle, skip, l, t, r, b);
    if (ui.tab === 0 && stations)
      for (const [i, v] of s.stations.entries()) {
        if (!near(v.p, l, t, r, b, pad)) continue;
        const selected = ui.draft.points.some(
          (p) => p[0] === v.p[0] && p[1] === v.p[1],
        );
        // A planned station is a dashed outline until it is built.
        const plan = v.plan && !ui.erasing;
        if (plan) g.setLineDash([3, 2]);
        // Numbers past 99 get a wider dot and smaller digits, so "105"
        // doesn't read as "05" (Logan, Dec 24 2026).
        const wide = i + 1 >= 100;
        dot(
          v.p,
          wide ? (i + 1 >= 1000 ? 11 : 10) : 8,
          ui.erasing
            ? "#b3261e"
            : selected
              ? "#dc491f"
              : plan
                ? "#fffefa"
                : "#173f50",
          plan ? (selected ? "#dc491f" : "#173f50") : "white",
          2,
        );
        g.setLineDash([]);
        const [a, u] = sp(v.p);
        g.font = "bold " + (wide ? (i + 1 >= 1000 ? 7 : 8) : 10) + "px system-ui";
        g.textAlign = "center";
        g.fillStyle = plan && !selected ? "#173f50" : "white";
        g.fillText(i + 1, a, u + (wide ? 2.5 : 3));
        // Badge: a line already stopping here reaches an airport, or a line
        // of the chosen service would once it stops here.
        const on = bundle.stops.get(v.p[0] + "," + v.p[1]);
        if (
          !ui.erasing &&
          (servesAirport(v.p, reachOf[ui.draft.mode]) ||
            (on && flies(v.p, on.lines.filter((e) => !skip.has(e.i)))))
        )
          plane(v.p, 8);
      }
    if (ui.showSites === false) return;
    for (const site of s.sites) {
      if (
        !["building", "open"].includes(site.phase) ||
        !near(site.p, l, t, r, b, pad)
      )
        continue;
      const [a, u] = sp(site.p);
      const park = site.spaces;
      dot(
        site.p,
        10,
        site.phase === "building" ? "#995719" : park ? "#135aa3" : "#134e45",
        "white",
        2,
      );
      // Each kind of development has its own symbol (symbols.mjs).
      drawSymbol(g, park ? "parking" : useSymbol(site.plan.use), a, u, 13);
    }
    // Sky bridges: a thin blue walkway between two buildings over a street.
    for (const v of s.bridges || []) {
      if (!near(v.a, l, t, r, b, pad + 100)) continue;
      g.lineCap = "butt";
      path([v.a, v.b], "#174f73", Math.max(4, 9 * z));
      path([v.a, v.b], "#5bb6e8", Math.max(2, 6 * z));
      g.lineCap = "round";
    }
    // Each campus's mark on its lot: a round badge like the developments',
    // or a square for one with no lot outline, with its kind's symbol (a
    // cross for a hospital, a chip for a chip plant).
    for (const c of s.growth?.campuses || []) {
      if (!near(c.p, l, t, r, b, pad)) continue;
      const [a, u] = sp(c.p),
        k = 11,
        fill = c.opens > s.month ? "#995719" : "#2b2f3a";
      if (c.ring?.length) dot(c.p, 10, fill, "white", 2);
      else {
        g.fillStyle = fill;
        g.strokeStyle = "white";
        g.lineWidth = 2;
        g.beginPath();
        g.rect(a - k, u - k, 2 * k, 2 * k);
        g.fill();
        g.stroke();
      }
      drawSymbol(g, kindSymbol(c.kind), a, u, 13);
    }
  }
  // A short fingerprint of what scene() draws. Any change drops the cached tiles.
  const ids = new WeakMap();
  let made = 0;
  const id = (o) => (o ? ids.get(o) || (ids.set(o, ++made), made) : 0);
  function fingerprint() {
    const parts = [
      z,
      ui.tab,
      ui.grid,
      ui.showLines,
      ui.showStations,
      ui.showSites,
      ui.tab === 2 && ui.shown ? [...ui.shown()].join(";") : "",
      ui.tab === 2 ? [...ui.lines].join(";") : "",
      (s.rails || []).join(";"),
      (s.bridges || []).length,
      ui.erasing,
      s.owned.length,
      s.stations.length,
      s.stations.filter((v) => v.plan).length,
    ];
    for (const l of s.lines)
      parts.push(
        id(l),
        id(l.legs),
        l.crossingCount || 0,
        l.points.length,
        l.mode,
        l.method,
        l.kinds?.join(),
      );
    for (const v of s.sites)
      parts.push(
        id(v),
        v.phase,
        v.ring?.length,
        v.spaces,
        v.plan?.use,
        v.plan?.stories,
        v.plan?.coverage,
      );
    for (const c of s.growth?.campuses || []) parts.push(c.p.join(), c.opens <= s.month, c.kind);
    parts.push(ui.tab === 3 ? id(ui.site) : 0);
    if (ui.tab === 3)
      for (const a of ui.areas || [])
        parts.push(Math.round(((a.built + a.pipeline) / a.room) * 100), a.star || "");
    if (ui.tab === 0) parts.push(ui.draft.points.join(";"), ui.draft.mode);
    parts.push(ui.draft.editing || 0);
    return parts.join("|");
  }
  let shown = "",
    still = 0;
  // Blit the overlay from tiles at the exact zoom. Returns false when the caller
  // must draw it live this frame (zoom moving, or tiles not ready yet).
  function overlay() {
    const print = fingerprint();
    if (print !== shown) {
      for (const [k, v] of [...tiles])
        if (k.startsWith("net|")) {
          tiles.delete(k);
          if (pool.length < 16) pool.push(v.canvas);
          else v.canvas.width = 0;
        }
      extents = new WeakMap();
      shown = print;
      still = 0;
    }
    if (++still < 3) return false;
    const size = TILE / (z * d),
      [left, top] = world([0, 0]),
      [right, bottom] = world([w, h]);
    const i0 = Math.floor(left / size),
      i1 = Math.floor(right / size),
      j0 = Math.floor(top / size),
      j1 = Math.floor(bottom / size);
    const ready = [];
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        let tile = tiles.get("net|" + i + "|" + j);
        if (!tile && spent < 6) {
          const begin = performance.now();
          tile = net(i, j, size);
          spent += performance.now() - begin;
        }
        if (!tile) {
          missing = true;
          return false;
        }
        tile.used = frame;
        ready.push([i, j, tile]);
      }
    const u0 = Math.round((cx - x * z) * d),
      v0 = Math.round((cy - y * z) * d);
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    for (const [i, j, tile] of ready)
      c.drawImage(tile.canvas, u0 + i * TILE, v0 + j * TILE);
    c.restore();
    return true;
  }
  function net(i, j, size) {
    const canvas = pool.pop() || document.createElement("canvas");
    if (canvas.width !== TILE) canvas.width = canvas.height = TILE;
    g = canvas.getContext("2d");
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, TILE, TILE);
    g.lineCap = "round";
    g.lineJoin = "round";
    const keep = [ox, oy];
    ox = -i * size * z;
    oy = -j * size * z;
    scene(i * size, j * size, (i + 1) * size, (j + 1) * size, true);
    g = c;
    [ox, oy] = keep;
    const tile = { canvas, used: frame };
    tiles.set("net|" + i + "|" + j, tile);
    drawn++;
    return tile;
  }
  // Travel-time area (timing.mjs): the union of walking circles from the spot
  // and from every stop reached, drawn at quarter size so the edges come out
  // soft when scaled up. Blue: reached now. Orange: added by the line being
  // drawn. One small canvas, filled each frame while the view is open.
  let shade = null;
  function reached() {
    const r = ui.reach?.result;
    if (!r) return;
    const k = 4,
      W = Math.ceil(w / k),
      H = Math.ceil(h / k);
    shade ||= document.createElement("canvas");
    if (shade.width !== W || shade.height !== H) {
      shade.width = W;
      shade.height = H;
    }
    const q = shade.getContext("2d");
    const fill = (circles, color) => {
      q.beginPath();
      for (let i = 0; i < circles.length; i += 3) {
        const [sx, sy] = screen([circles[i], circles[i + 1]]),
          rr = circles[i + 2] * z;
        if (sx + rr < 0 || sy + rr < 0 || sx - rr > w || sy - rr > h) continue;
        q.moveTo((sx + rr) / k, sy / k);
        q.arc(sx / k, sy / k, Math.max(0.5, rr / k), 0, Math.PI * 2);
      }
      q.fillStyle = color;
      q.fill();
    };
    q.globalCompositeOperation = "source-over";
    q.clearRect(0, 0, W, H);
    fill(r.now.circles, "#2367e0");
    if (r.plan) {
      q.globalCompositeOperation = "destination-over";
      fill(r.plan.circles, "#f08a24");
      q.globalCompositeOperation = "source-over";
    }
    c.save();
    c.globalAlpha = 0.3;
    c.imageSmoothingEnabled = true;
    c.drawImage(shade, 0, 0, W * k, H * k);
    c.restore();
  }
  const scale = document.querySelector("#scale");
  let scaleText = "";
  let limitPath = null;
  // Watch mode times each paint (game.mjs spike).
  function paint() {
    const t0 = performance.now();
    paintNow();
    ui.spike?.("paint", t0);
  }
  function paintNow() {
    dirty = false;
    frame++;
    spent = 0;
    missing = false;
    const [left, top] = world([0, 0]),
      [right, bottom] = world([w, h]);
    demolitions();
    blit("base");
    if (ui.heat) {
      // The map fades back so the heat map reads on its own.
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = "rgba(247, 246, 241, 0.62)";
      c.fillRect(0, 0, c.canvas.width, c.canvas.height);
      c.restore();
      if (ui.heat === "work") campusHeat();
      blit(ui.heat);
    }
    // Elevation: the shaded height picture, stretched over the map.
    if (ui.relief && reliefImage) {
      const { img, x0, y0, cell, w: rw, h: rh } = reliefImage;
      c.save();
      c.translate(cx - x * z, cy - y * z);
      c.scale(z, z);
      c.imageSmoothingEnabled = true;
      c.drawImage(img, x0 - cell / 2, y0 - cell / 2, rw * cell, rh * cell);
      c.restore();
    }
    if (ui.rails && layers.freight) blit("rails");
    if (ui.actual) blit("transit", ui.opacity);
    reached();
    ox = cx - x * z;
    oy = cy - y * z;
    // City limits: incorporated cities and towns, a dashed outline.
    if (ui.limits && limitPath) {
      c.save();
      c.translate(ox, oy);
      c.scale(z * 10, z * 10);
      c.strokeStyle = "#7b4fa6b0";
      c.lineWidth = 1.6 / (z * 10);
      c.setLineDash([7 / (z * 10), 4 / (z * 10)]);
      c.stroke(limitPath);
      c.restore();
    }
    g = c;
    c.lineCap = "round";
    c.lineJoin = "round";
    // Lines, stations, sites and labels only change with construction or the open
    // tab, so while the zoom holds they come from cached tiles at the exact zoom.
    if (!overlay()) scene(left, top, right, bottom);
    ox = cx - x * z;
    oy = cy - y * z;
    g = c;
    const draft = ui.draft;
    if (ui.tab === 0)
      for (const p of draft.points)
        dot(
          p,
          [800, 950, 1100, 2200, 3000][draft.mode] * z,
          "#00877b16",
          "#00877b66",
        );
    // Planning stations: light green where a stop of the chosen service
    // reaches an airport terminal, so air riders board there.
    if (ui.tab === 0 && ui.placing && !ui.erasing)
      for (const a of airports)
        dot(a.terminal, Math.min(reachOf[draft.mode], air.walk) * z, "#5cc46b33", "#2f9a4499", 2);
    if (ui.tab === 0 && ui.shift) switching(left, top, right, bottom);
    // Drawing rail: the track already built glows, since a line between two
    // stations on it runs on it at no track cost.
    if (ui.tab === 0 && draft.mode >= 2 && !ui.sharing?.from) {
      c.globalAlpha = 0.22;
      for (const l of s.lines) if (l.mode >= 2) path(track(l), "#1f2933", 14);
      c.globalAlpha = 1;
    }
    // Ridership view (Realistic, Layers > Riders): each stretch of every line
    // as thick as the weekday riders over it, busiest stretches numbered.
    if (ui.riders && ui.loads) {
      const all = ui.loads() || [];
      let top = 1;
      for (const v of all) for (const n of v || []) top = Math.max(top, n);
      const marks = [];
      c.globalAlpha = 0.55;
      c.lineCap = "round";
      s.lines.forEach((l, i) => {
        const v = all[i];
        if (!v?.length || l.hidden) return;
        const col = l.color || colors[i % colors.length];
        for (let k = 0; k < v.length; k++) {
          if (!(v[k] > 0)) continue;
          const leg = l.legs?.[k] || [l.points[k], l.points[k + 1]],
            pts = l.mode >= 2 ? curve(leg, l.mode) : leg;
          path(pts, col, 3 + 24 * Math.sqrt(v[k] / top));
          marks.push([v[k], pts[Math.floor(pts.length / 2)]]);
        }
      });
      c.globalAlpha = 1;
      marks.sort((a, b) => b[0] - a[0]);
      for (const [n, p] of marks.slice(0, 12))
        text(n >= 1000 ? +(n / 1000).toFixed(1) + "k" : String(n), p, 12, "#132d38");
    }
    // The leg being drawn: through any tunnel bends to the hovered station
    // or the pointer.
    if (ui.tab === 0 && draft.points.length) {
      const via = draft.via || [],
        end = ui.hovered?.p || ui.cursor,
        pending = [draft.points.at(-1), ...via];
      if (end) pending.push(end);
      if (pending.length > 1 && (draft.mode>=2 || ui.sketch)) {
        const fit=ui.sketch && (draft.mode<2 || ui.sketch.end===(end||via.at(-1))) ? ui.sketch : null;
        const track=curve(fit?.leg || pending, draft.mode);
        const col=ui.survey?.problem ? "#d65a10" : trackPaint[fit?.kind || (draft.mode<2?"road":draft.method)];
        path(track,"#fff",10);
        path(track,col,6);
        path(track,"#ffffffb0",1.5);
        if(draft.mode>=2 && via.length) bends({mode:draft.mode,legs:[pending]});
      }
      // Points that follow real track sit between the tapped bends.
      for (const v of via) if (v.length < 3) dot(v, 4, "white", "#18a46f", 2);
    }
    // A track error: a red ring over where the track runs into a project.
    if (ui.fault && performance.now() < ui.fault.until) {
      dot(ui.fault.p, 26, "rgba(214,40,40,0.18)", "#d62828", 4);
    }
    // An end station dragged toward another station: the stretch it would add.
    if (ui.stretch) {
      c.setLineDash([6, 6]);
      path(ui.stretch, "#18a46f", 4);
      c.setLineDash([]);
      dot(ui.stretch[1], 6, "white", "#18a46f", 2);
    }
    // Sharing track: the line to share glows under the draft and the stop
    // tapped first is ringed until the second.
    if (ui.tab === 0 && ui.sharing?.from) {
      c.globalAlpha = 0.35;
      for (const id of ui.sharing.lines) {
        const l = s.lines.find((v) => v.id === id);
        if (l) path(track(l), l.color, 16);
      }
      c.globalAlpha = 1;
    }
    route(draft, s.lines.length, true);
    if (ui.tab === 0 && draft.mode >= 2 && !ui.placing && !ui.erasing && !ui.sharing)
      bends(draft);
    if (ui.tab === 0 && ui.sharing?.from) dot(ui.sharing.from, 11, "#ffffffcc", "#18a46f", 4);
    if (ui.reach) {
      dot(ui.reach.origin, 7, "#132d38", "white", 3);
      dot(ui.reach.origin, 2, "white");
    }
    const affected=ui.survey ? ui.survey.review : ui.review;
    if (affected)
      for (const v of affected.hits) polygon(v.ring, "#ed3438b8", "#a41d2c", 1.5);
    if (ui.tab === 3) lotMarks();
    if (ui.cityGoals) cityMarks();
    planningMarks();
    clearance();
    if (ui.ink) {
      c.globalAlpha = 0.78;
      for (const [color, ...points] of s.drawings) {
        if (points.length === 1) dot(points[0], 2.5, color);
        else path(points, color, 5);
      }
      c.globalAlpha = 1;
    }
    const m =
      [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000].find(
        (n) => n * z > 47,
      ) || 50000;
    if (scale.style.width !== m * z + "px") scale.style.width = m * z + "px";
    const label = m >= 1000 ? m / 1000 + " km" : m + " m";
    if (label !== scaleText) scale.textContent = scaleText = label;
    evict();
    if (missing) render();
    else schedule();
  }
  resize();
  go(0);
  // Prepare just the opening view and a small panning margin before
  // handing control to the player. Other cities populate on demand.
  if (compact && w <= 760) {
    for (const L of new Set([level(z), -6])) {
    const size = span(L);
    const [l,t] = world([0,0]), [r,b] = world([w,h]);
    for (let i = Math.floor(l/size)-1; i <= Math.floor(r/size)+1; ++i)
      for (let j = Math.floor(t/size)-1; j <= Math.floor(b/size)+1; ++j)
        get("base", L, i, j, true);
    }
  }
  new ResizeObserver(resize).observe(canvas);
  // The network framed in a picture: map, lines and stations drawn on another
  // 2D context of W x H points at 2 pixels a point, with none of the editing
  // marks. Every tile is drawn in full. Returns the camera used, for whatever
  // is drawn on top (vehicles).
  function snapshot(target, W, H, box) {
    const camera = [c, w, h, d, cx, cy, x, y, z, g, ox, oy],
      view = [ui.tab, ui.grid, ui.erasing, ui.showLines, ui.showStations, ui.showSites];
    try {
      c = g = target;
      w = W;
      h = H;
      d = 2;
      cx = W / 2;
      cy = H / 2;
      x = (box[0] + box[2]) / 2;
      y = (box[1] + box[3]) / 2;
      z = Math.min(
        0.6,
        W / Math.max(1, box[2] - box[0]),
        H / Math.max(1, box[3] - box[1]),
      );
      ui.tab = 1;
      ui.grid = false;
      ui.erasing = false;
      // A picture shows the whole network, whatever the map layers hide.
      ui.showLines = ui.showStations = ui.showSites = true;
      prewarming = true;
      frame++;
      c.setTransform(d, 0, 0, d, 0, 0);
      c.fillStyle = "#e7e5dc";
      c.fillRect(0, 0, W, H);
      blit("base");
      if (ui.rails && layers.freight) blit("rails");
      ox = cx - x * z;
      oy = cy - y * z;
      c.lineCap = "round";
      c.lineJoin = "round";
      const [left, top] = world([0, 0]),
        [right, bottom] = world([W, H]);
      scene(left, top, right, bottom);
      return { ox, oy, z };
    } finally {
      prewarming = false;
      [c, w, h, d, cx, cy, x, y, z, g, ox, oy] = camera;
      [ui.tab, ui.grid, ui.erasing, ui.showLines, ui.showStations, ui.showSites] = view;
      render();
    }
  }
  function focus(points) {
    x = points[0][0];
    y = points[0][1];
    z = points.length === 1 ? 0.52 : 0.08;
    render();
  }
  function water([x, y]) {
    c.save();
    c.resetTransform();
    const found = layers.water.some(
      (g) =>
        g.r >= x &&
        g.l <= x &&
        g.t <= y &&
        g.b >= y &&
        c.isPointInPath(g.path, x, y, "evenodd"),
    );
    c.restore();
    return found;
  }
  return {
    // Elevation layer (terrain.mjs relief()): the picture, drawn each frame.
    relief(r) {
      const can = document.createElement("canvas");
      can.width = r.w;
      can.height = r.h;
      can.getContext("2d").putImageData(new ImageData(r.pixels, r.w, r.h), 0, 0);
      reliefImage = { img: can, x0: r.x0, y0: r.y0, cell: r.cell, w: r.w, h: r.h };
      render();
    },
    // City limits (limits.json from region.py): one path in 10 m units.
    limits(list) {
      limitPath = new Path2D();
      for (const { r } of list)
        for (const ring of r) {
          limitPath.moveTo(ring[0], ring[1]);
          for (let i = 2; i < ring.length; i += 2) limitPath.lineTo(ring[i], ring[i + 1]);
          limitPath.closePath();
        }
      render();
    },
    go,
    frame(points) {
      const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),
        dx=Math.max(...xs)-Math.min(...xs),dy=Math.max(...ys)-Math.min(...ys);
      z=Math.max(.001,Math.min(.35,(w<=760?w*.83:w*.43)/(dx+300),(w<=760?h*.32:h*.75)/(dy+300)));
      x=Math.min(...xs)+dx/2;
      y=Math.min(...ys)+dy/2+(w<=760?h*.19/z:0);
      render();
    },
    view,
    pan,
    zoom,
    world,
    screen,
    render,
    focus,
    snapshot,
    water,
    // Real rail lines arrive after start, the first time they are shown.
    rails(data) {
      for (const [key, groups] of Object.entries(data)) index(key, groups);
      for (const k of tiles.keys()) if (k.startsWith("rails|")) tiles.delete(k);
      render();
    },
    get tilesDrawn() {
      return drawn;
    },
  };
}
