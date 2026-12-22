// Lines that share track drawn side by side, like a transit map: each line on
// its own ribbon, offset a fixed number of screen pixels from the track, so
// every colour shows at any zoom. Stations served by several lines are drawn
// once, ringed in each of their colours. Pure functions; map.mjs and
// movement.mjs draw from the same result.
import { curve } from "./curves.mjs";

// Screen pixels between neighbouring ribbons (lines are 5 px wide).
export const SPACING = 6;
// Track within this many metres, running the same way, counts as shared.
const NEAR = 14;
// Long straights are cut so a line can join or leave part way along them.
const STEP = 50;
const CELL = 64;

function densify(path) {
  const out = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      n = Math.min(400, Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / STEP)));
    for (let j = 1; j < n; j++)
      out.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]);
    out.push(b);
  }
  return out;
}

// One line's track as one polyline, with where each leg starts in it.
function trace(l) {
  const legs =
    l.legs?.length === l.points.length - 1 && l.legs.every((g) => g?.length > 1)
      ? l.legs
      : l.points.slice(1).map((p, j) => [l.points[j], p]);
  const pts = [],
    starts = [];
  for (const leg of legs) {
    const part = densify(curve(leg, l.mode));
    starts.push(Math.max(0, pts.length - 1));
    for (let j = pts.length ? 1 : 0; j < part.length; j++) pts.push(part[j]);
  }
  if (!legs.length) for (const p of l.points) pts.push(p);
  starts.push(Math.max(0, pts.length - 1));
  const n = pts.length,
    cum = new Float64Array(n),
    dir = new Float64Array(2 * n);
  for (let j = 1; j < n; j++)
    cum[j] = cum[j - 1] + Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]);
  for (let j = 0; j < n; j++) {
    const a = pts[Math.max(0, j - 1)],
      b = pts[Math.min(n - 1, j + 1)];
    let x = b[0] - a[0],
      y = b[1] - a[1];
    const len = Math.hypot(x, y) || 1;
    dir[2 * j] = x / len;
    dir[2 * j + 1] = y / len;
  }
  return { pts, starts, cum, dir };
}

const sig = new WeakMap();
let made = 0,
  lastKey = "",
  last = null;
const tag = (o) => (o ? sig.get(o) || (sig.set(o, ++made), made) : 0);

// For each line: its track (pts, cum, starts per leg), and per point the lane
// (ribbons across from the track, + to the left of travel) and the unit
// offset direction scaled for corners (ox, oy). stops: per station point the
// lines that stop there, in the order their ribbons sit, and the ring size.
export function ribbons(lines) {
  const key = lines
    .map((l) => [tag(l), tag(l.legs), tag(l.points), l.points.length, l.mode].join(":"))
    .join(",");
  if (key === lastKey && last) return last;
  const traces = lines.map(trace);
  // Every stretch of track, in cells, to find the lines beside each point.
  const grid = new Map();
  traces.forEach((t, i) => {
    for (let j = 1; j < t.pts.length; j++) {
      const a = t.pts[j - 1],
        b = t.pts[j];
      const x0 = Math.floor((Math.min(a[0], b[0]) - NEAR) / CELL),
        x1 = Math.floor((Math.max(a[0], b[0]) + NEAR) / CELL),
        y0 = Math.floor((Math.min(a[1], b[1]) - NEAR) / CELL),
        y1 = Math.floor((Math.max(a[1], b[1]) + NEAR) / CELL);
      // Densified track spans a few cells; a stretch that doesn't (a point
      // far off or not a number) is left out rather than filling memory.
      if (!((x1 - x0 + 1) * (y1 - y0 + 1) <= 4096)) continue;
      for (let gx = x0; gx <= x1; gx++)
        for (let gy = y0; gy <= y1; gy++) {
          const k = gx * 1e6 + gy;
          let list = grid.get(k);
          if (!list) grid.set(k, (list = []));
          list.push(i, j);
        }
    }
  });
  const out = traces.map((t, i) => {
    const n = t.pts.length,
      lane = new Float64Array(n);
    if (lines.length < 2) return { ...t, lane, shared: false };
    for (let j = 0; j < n; j++) {
      const [px, py] = t.pts[j],
        dx = t.dir[2 * j],
        dy = t.dir[2 * j + 1];
      const list = grid.get(Math.floor(px / CELL) * 1e6 + Math.floor(py / CELL));
      if (!list) continue;
      // Other lines beside this point, each with which way it runs here.
      let near = null;
      for (let q = 0; q < list.length; q += 2) {
        const m = list[q];
        if (m === i || near?.has(m)) continue;
        const o = traces[m],
          a = o.pts[list[q + 1] - 1],
          b = o.pts[list[q + 1]],
          sx = b[0] - a[0],
          sy = b[1] - a[1],
          len = Math.hypot(sx, sy);
        if (!len) continue;
        const along = Math.max(0, Math.min(1, ((px - a[0]) * sx + (py - a[1]) * sy) / (len * len)));
        if (Math.hypot(px - a[0] - along * sx, py - a[1] - along * sy) > NEAR) continue;
        const same = (dx * sx + dy * sy) / len;
        if (Math.abs(same) < 0.87) continue;
        (near ||= new Map()).set(m, same > 0 ? 1 : -1);
      }
      if (!near) continue;
      // Ribbons sit in line order across the first line's direction of travel.
      const group = [i, ...near.keys()].sort((a, b) => a - b),
        first = group[0],
        at = group.indexOf(i) - (group.length - 1) / 2;
      // Lines running the other way have their left on the first line's right.
      lane[j] = first === i ? at : at * near.get(first);
    }
    // A lone point that disagrees with both neighbours is noise at a junction.
    for (let j = 1; j < n - 1; j++)
      if (lane[j - 1] === lane[j + 1] && lane[j] !== lane[j - 1]) lane[j] = lane[j - 1];
    return { ...t, lane, shared: lane.some((v) => v !== 0) };
  });
  // Offset direction per point: the left normal, longer at corners so
  // ribbons stay evenly spaced round them.
  for (const t of out) {
    const n = t.pts.length;
    t.ox = new Float64Array(n);
    t.oy = new Float64Array(n);
    if (!t.shared) continue;
    for (let j = 0; j < n; j++) {
      let nx = -t.dir[2 * j + 1],
        ny = t.dir[2 * j];
      if (j > 0 && j < n - 1) {
        const a = t.pts[j - 1],
          b = t.pts[j],
          l1 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
          // How far the miter reaches: 1 / cos(half the turn), capped.
          cos = Math.max(0.5, (-(b[1] - a[1]) / l1) * nx + ((b[0] - a[0]) / l1) * ny);
        nx /= cos;
        ny /= cos;
      }
      t.ox[j] = nx * t.lane[j];
      t.oy[j] = ny * t.lane[j];
    }
  }
  last = { lines: out, stops: stops(lines, out) };
  lastKey = key;
  return last;
}

// Each station point and the lines that stop there, ordered as their ribbons
// sit across the track, so each colour's arc faces its own ribbon.
function stops(lines, traces) {
  const at = new Map();
  lines.forEach((l, i) => {
    const t = traces[i];
    l.points.forEach((p, k) => {
      const key = p[0] + "," + p[1];
      let v = at.get(key);
      if (!v) at.set(key, (v = { p, lines: [] }));
      if (v.lines.some((e) => e.i === i)) return;
      const j = t.starts[Math.min(k, t.starts.length - 1)] ?? 0;
      v.lines.push({
        i,
        lane: t.lane[j] || 0,
        dx: t.dir[2 * j] || 1,
        dy: t.dir[2 * j + 1] || 0,
      });
    });
  });
  for (const v of at.values()) {
    const ref = v.lines.reduce((a, b) => (b.i < a.i ? b : a));
    for (const e of v.lines) {
      const same = e.dx * ref.dx + e.dy * ref.dy >= 0 ? 1 : -1;
      e.across = e.lane * same;
    }
    v.lines.sort((a, b) => a.across - b.across || a.i - b.i);
    // Ring angle facing the first line's left, so arcs line up with ribbons.
    v.angle = Math.atan2(ref.dx, -ref.dy);
    v.spread = Math.max(...v.lines.map((e) => Math.abs(e.lane)));
  }
  return at;
}

// A line's track offset for zoom z, as world points; the track itself when
// it shares nothing. from/to: point range, for one leg.
export function offset(t, z, from = 0, to = t.pts.length - 1) {
  if (!t.shared) return t.pts.slice(from, to + 1);
  const k = SPACING / z,
    out = new Array(to - from + 1);
  for (let j = from; j <= to; j++)
    out[j - from] = [t.pts[j][0] + t.ox[j] * k, t.pts[j][1] + t.oy[j] * k];
  return out;
}

// Lane (in ribbons) at distance d along leg k of a line, for vehicles.
export function laneAt(t, k, d) {
  if (!t?.shared) return 0;
  const a = t.starts[k],
    b = t.starts[k + 1];
  if (a === undefined || b === undefined) return 0;
  const target = t.cum[a] + d;
  let lo = a,
    hi = b;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (t.cum[m] < target) lo = m;
    else hi = m;
  }
  const span = t.cum[hi] - t.cum[lo] || 1,
    f = Math.max(0, Math.min(1, (target - t.cum[lo]) / span));
  return t.lane[lo] + (t.lane[hi] - t.lane[lo]) * f;
}

// Ring radius (px) for a station whose ribbons spread `spread` lanes out.
export const ringRadius = (spread) => (spread ? spread * SPACING + 6 : 5);
