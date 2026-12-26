// The ground: height every 250 m (elevation.z.bin, built by region.py from
// public elevation tiles, mostly USGS 3DEP), and what it means for track.
// Trains climb only so steeply, so track on the ground or a viaduct can't
// follow every hill: it is laid out at the steepest grade its trains manage,
// and where that line leaves the ground it needs fill, a cut, a viaduct or a
// tunnel, each priced by how far it leaves the ground (Logan, Dec 23 2026:
// "building elevated like this and just ignoring terrain is definitely not
// realistic"). Pure, so the engine, the worker and tests all read it.

let grid = null;
// meta: [x0, y0, cell, w, h] (region.mjs terrain); heights: Int16Array of
// decimetres, rows north to south. null clears it.
export function setTerrain(meta, heights) {
  grid = meta && heights ? { x0: meta[0], y0: meta[1], cell: meta[2], w: meta[3], h: meta[4], v: heights } : null;
  cache = new WeakMap();
}
export const hasTerrain = () => !!grid;

// Ground height in metres at a point (bilinear), 0 off the map or with none.
export function ground(x, y) {
  if (!grid) return 0;
  const { x0, y0, cell, w, h, v } = grid,
    fx = (x - x0) / cell,
    fy = (y - y0) / cell,
    i = Math.max(0, Math.min(w - 2, Math.floor(fx))),
    j = Math.max(0, Math.min(h - 2, Math.floor(fy))),
    u = Math.max(0, Math.min(1, fx - i)),
    t = Math.max(0, Math.min(1, fy - j)),
    k = j * w + i;
  return (
    ((v[k] * (1 - u) + v[k + 1] * u) * (1 - t) + (v[k + w] * (1 - u) + v[k + w + 1] * u) * t) / 10
  );
}

// Steepest sustained grade by mode (bus and BRT run on streets): light rail
// 5%, regional trains 2.5%, high speed 3.5% (as on Germany's Cologne to
// Frankfurt line, built for it).
export { rampGrades as grades } from "./depth.mjs";
import { rampGrades as grades } from "./depth.mjs";

// Earthworks, high-wage Europe prices: $ per cubic metre moved, for a
// double-track formation 14 m wide with 1:1.5 side slopes.
export const earth = { fill: 18, cut: 26, width: 14, slope: 1.5 };
// Fill above this height becomes a viaduct, a cut deeper than this a tunnel.
export const limits = { fill: 12, cut: 15 };

const STEP = 50;
// Samples every 50 m along a path: [x, y, along].
function samples(path) {
  const out = [];
  let along = 0;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1],
      [bx, by] = path[i],
      d = Math.hypot(bx - ax, by - ay),
      n = Math.max(1, Math.ceil(d / STEP));
    for (let k = i === 1 ? 0 : 1; k <= n; k++)
      out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n, along + (d * k) / n]);
    along += d;
  }
  return out;
}

// The track's own profile along path at grade g, as near the ground (plus
// offset) as the grade allows: the middle of the highest and lowest profiles
// that never climb or drop faster than g.
export function fit(path, g, offset = 0) {
  const pts = samples(path),
    n = pts.length,
    want = pts.map(([x, y]) => ground(x, y) + offset),
    up = want.slice(),
    down = want.slice();
  for (let i = 1; i < n; i++) {
    const ds = pts[i][2] - pts[i - 1][2];
    up[i] = Math.max(up[i], up[i - 1] - g * ds);
    down[i] = Math.min(down[i], down[i - 1] + g * ds);
  }
  for (let i = n - 2; i >= 0; i--) {
    const ds = pts[i + 1][2] - pts[i][2];
    up[i] = Math.max(up[i], up[i + 1] - g * ds);
    down[i] = Math.min(down[i], down[i + 1] + g * ds);
  }
  return pts.map((p, i) => ({ p, ground: want[i] - offset, track: (up[i] + down[i]) / 2 }));
}

// What the ground adds to a stretch built as kind, $M, beyond the flat-ground
// rate the engine charges: fill and cuts by volume, viaducts where fill would
// pass 12 m, tunnels where a cut would pass 15 m, taller piers for elevated
// track. rates: { elevated, deep } guideway $M/km. Cached per path array
// (legs are replaced, never changed). { cost, viaduct, tunnel, fill, cut } in
// $M and km.
let cache = new WeakMap();
export function works(path, kind, mode, rates, offset = kind === "elevated" ? 8 : 0) {
  const none = { cost: 0, viaduct: 0, tunnel: 0, fill: 0, cut: 0 };
  if (!grid || mode < 2 || !path || path.length < 2 || (kind !== "surface" && kind !== "elevated")) return none;
  const key = kind + mode + ":" + offset;
  let byKind = cache.get(path);
  if (byKind?.[key]) return byKind[key];
  const prof = fit(path, grades[mode], offset),
    { fill, cut, width, slope } = earth,
    out = { ...none };
  for (let i = 1; i < prof.length; i++) {
    const km = (prof[i].p[2] - prof[i - 1].p[2]) / 1000,
      e = (prof[i].track + prof[i - 1].track) / 2 - (prof[i].ground + prof[i - 1].ground) / 2;
    if (kind === "elevated") {
      // Piers past the usual 8 m cost more; below 3 m it sits on fill.
      if (e > 8) out.cost += km * rates.elevated * 0.03 * (e - 8);
      else if (e < 3) out.cost += km * 1000 * (width * (3 - e)) * fill * 1e-6;
      if (e < -limits.cut) (out.tunnel += km), (out.cost += km * rates.deep);
      continue;
    }
    if (e > limits.fill) (out.viaduct += km), (out.cost += km * rates.elevated * (1 + 0.03 * Math.max(0, e - 8)));
    else if (e > 0.5) (out.fill += km), (out.cost += km * 1000 * (width * e + slope * e * e) * fill * 1e-6);
    else if (e < -limits.cut) (out.tunnel += km), (out.cost += km * rates.deep);
    else if (e < -0.5) (out.cut += km), (out.cost += km * 1000 * (width * -e + slope * e * e) * cut * 1e-6);
  }
  byKind ||= {};
  byKind[key] = out;
  cache.set(path, byKind);
  return out;
}

// The Elevation layer: the height grid as one picture, a pixel a cell, with
// hills shaded from the northwest and a light tint from low green to high
// brown, mostly see-through so the streets still read. RGBA bytes, rows north
// to south, or null with no terrain.
export function relief() {
  if (!grid) return null;
  const { w, h, v, cell } = grid,
    out = new Uint8ClampedArray(w * h * 4);
  let lo = Infinity,
    hi = -Infinity;
  for (let i = 0; i < v.length; i++) (lo = Math.min(lo, v[i])), (hi = Math.max(hi, v[i]));
  const span = Math.max(1, hi - lo),
    // Light from the northwest, 45 degrees up; slopes in decimetres per cell.
    lx = -Math.SQRT1_2 * Math.SQRT1_2,
    ly = -Math.SQRT1_2 * Math.SQRT1_2,
    lz = Math.SQRT1_2,
    k = (1 / (cell * 10)) * 6;
  const at = (i, j) => v[Math.max(0, Math.min(h - 1, j)) * w + Math.max(0, Math.min(w - 1, i))];
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const dx = (at(i + 1, j) - at(i - 1, j)) * k,
        dy = (at(i, j + 1) - at(i, j - 1)) * k,
        n = Math.hypot(dx, dy, 1),
        light = (-dx * lx - dy * ly + lz) / n,
        e = (at(i, j) - lo) / span,
        o = (j * w + i) * 4;
      // Low ground a pale green, high ground a warm brown, darker in shadow.
      const r = 150 + 60 * e,
        g = 172 - 20 * e,
        b = 120 - 30 * e,
        s = 0.45 + 0.75 * light;
      out[o] = r * s;
      out[o + 1] = g * s;
      out[o + 2] = b * s;
      out[o + 3] = 60 + 150 * Math.abs(light - lz) + 50 * e;
    }
  return { pixels: out, w, h, x0: grid.x0, y0: grid.y0, cell };
}

// Steepest the ground makes a stretch between two stations at one level
// (deep and cut track keep their depth below the street): rise over run.
export function steepest(path) {
  if (!grid || !path || path.length < 2) return 0;
  const pts = samples(path),
    h = pts.map(([x, y]) => ground(x, y)),
    span = pts.at(-1)[2] || 1;
  return Math.abs(h.at(-1) - h[0]) / span;
}
