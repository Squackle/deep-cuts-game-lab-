// Fill: a zone drawn in Develop splits into small lots, and each lot gets the
// building that pays best there, the way a developer would lay out a block.
// The same plans and the same yield-plus-riders score the watch computer uses
// (game.mjs develop()). Pure maths: game.mjs prices each lot (land, clearing,
// rent) and builds them; map.mjs draws them.
import { area, contains } from "./land.mjs";
import { SIDE } from "./lot.mjs";

// Building plans weighed on every lot: homes, offices, shops and mixed use,
// low and tall (use as in land.mjs uses).
export const plans = [
  { use: 0, stories: 5, coverage: 55, share: 100 },
  { use: 0, stories: 12, coverage: 45, share: 100 },
  { use: 1, stories: 8, coverage: 60, share: 0 },
  { use: 1, stories: 20, coverage: 50, share: 0 },
  { use: 2, stories: 2, coverage: 55, share: 0 },
  { use: 3, stories: 6, coverage: 60, share: 70 },
  { use: 3, stories: 12, coverage: 55, share: 50 },
  // More kinds (kinds.mjs), at their usual size. Catchment kinds earn less
  // where others of their kind already serve the people around.
  { use: 5, stories: 3, coverage: 45, share: 0 },
  { use: 6, stories: 1, coverage: 40, share: 0 },
  { use: 7, stories: 2, coverage: 35, share: 0 },
  { use: 8, stories: 3, coverage: 45, share: 0 },
  { use: 9, stories: 10, coverage: 50, share: 0 },
  { use: 10, stories: 1, coverage: 50, share: 0 },
  { use: 11, stories: 2, coverage: 45, share: 0 },
  { use: 12, stories: 3, coverage: 65, share: 0 },
  { use: 13, stories: 6, coverage: 45, share: 0 },
  { use: 14, stories: 1, coverage: 50, share: 0 },
];
// What a tap on a lot cycles through: each use (park & ride aside), then none.
export const kinds = [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, -1];

// Yield first; more homes and jobs by a station (more riders) break near ties.
export const score = (yearly, q) =>
  yearly * (1 + 0.1 * Math.min(1, (q.residents + q.jobs) / 3000));

// Zones bigger than this are split into more lots than anyone would want.
export const MOST = 160;

// Why a zone can't be filled, or "".
export function zoneFault(ring) {
  if (ring.length < 3) return "Draw at least 150 m².";
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      b = ring[(i + 1) % ring.length];
    for (let j = i + 2; j < ring.length; j++) {
      if (!i && j === ring.length - 1) continue;
      if (crosses(a, b, ring[j], ring[(j + 1) % ring.length]))
        return "The outline crosses itself. Undo a corner.";
    }
  }
  if (area(ring) < 150) return "Draw at least 150 m².";
  if (area(ring) > 300000) return "Keep the zone below 30 hectares.";
  return "";
}
const side = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
function crosses(a, b, c, d) {
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

// The part of ring inside the convex polygon cut (Sutherland–Hodgman, ring
// may be any simple shape).
export function clip(ring, cut) {
  let out = ring;
  const turn = Math.sign(signed(cut)) || 1;
  for (let i = 0; i < cut.length && out.length; i++) {
    const a = cut[i],
      b = cut[(i + 1) % cut.length],
      inside = (p) => turn * side(a, b, p) >= -1e-9,
      list = out;
    out = [];
    for (let j = 0; j < list.length; j++) {
      const p = list[j],
        q = list[(j + 1) % list.length],
        pin = inside(p),
        qin = inside(q);
      if (pin) out.push(p);
      if (pin !== qin) {
        const u = side(a, b, p),
          v = side(a, b, q),
          t = u / (u - v);
        out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
  }
  return out;
}
function signed(p) {
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    a += p[j][0] * p[i][1] - p[i][0] * p[j][1];
  return a / 2;
}
// Rounds to whole metres and drops corners closer than 3 m or in a straight
// line, so every lot passes the site rules.
export function tidy(ring) {
  let r = ring.map((p) => p.map(Math.round));
  const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) >= 3;
  for (let pass = 0; pass < 4; pass++) {
    // Corners closer than 3 m become one.
    let out = [];
    for (const p of r) if (!out.length || far(p, out[out.length - 1])) out.push(p);
    while (out.length > 1 && !far(out[0], out[out.length - 1])) out.pop();
    // Corners on a straight line between their neighbours go.
    r = out.filter((p, i) => {
      const prev = out[(i + out.length - 1) % out.length],
        next = out[(i + 1) % out.length];
      return Math.abs(side(prev, p, next)) / (Math.hypot(next[0] - prev[0], next[1] - prev[1]) || 1) >= 0.5;
    });
  }
  return r.length >= 3 ? r : [];
}

// Splits a zone into lots about `size` metres a side, in a grid turned to
// `along` (a direction, usually the nearest street). The cells stretch to
// fit the zone's length and width exactly, so a rectangle splits into whole
// lots. Slivers under a third of a cell (or 600 m²) are left as open space.
export function split(ring, along = [1, 0], size = SIDE) {
  const n = Math.hypot(...along) || 1,
    u = [along[0] / n, along[1] / n],
    v = [-u[1], u[0]],
    a = ring.map((p) => [p[0] * u[0] + p[1] * u[1], p[0] * v[0] + p[1] * v[1]]),
    lo = [0, 1].map((k) => Math.min(...a.map((p) => p[k]))),
    hi = [0, 1].map((k) => Math.max(...a.map((p) => p[k]))),
    count = [0, 1].map((k) => Math.max(1, Math.round((hi[k] - lo[k]) / size))),
    step = [0, 1].map((k) => (hi[k] - lo[k]) / count[k]),
    back = ([x, y]) => [x * u[0] + y * v[0], x * u[1] + y * v[1]],
    least = Math.max(600, (step[0] * step[1]) / 3),
    out = [];
  if (count[0] * count[1] > MOST * 4) return out;
  for (let i = 0; i < count[0]; i++)
    for (let j = 0; j < count[1]; j++) {
      const x0 = lo[0] + i * step[0],
        y0 = lo[1] + j * step[1],
        cell = [
          [x0, y0],
          [x0 + step[0], y0],
          [x0 + step[0], y0 + step[1]],
          [x0, y0 + step[1]],
        ].map(back);
      const piece = tidy(clip(ring, cell));
      if (piece.length >= 3 && area(piece) >= least) out.push(piece);
    }
  return out.slice(0, MOST);
}

// The lot's middle (its area centroid), inside the lot.
export function middle(ring) {
  let x = 0,
    y = 0,
    a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    a += f;
    x += (ring[j][0] + ring[i][0]) * f;
    y += (ring[j][1] + ring[i][1]) * f;
  }
  if (!a) return ring[0];
  const c = [Math.round(x / (3 * a)), Math.round(y / (3 * a))];
  return contains(ring, c) ? c : ring[0];
}

// Picks a building for every lot. lots: [{ area, qs }] where qs[k] is plan
// k's project() on the lot, area is its station area (any object, shared by
// lots at the same stop), and lot.choice, when a number, is a use the player
// chose (-1 for none). weigh(lot, k, add) prices plan k on the lot with
// `add` = { residents, jobs, shops, n } already planned in its area, and
// returns { yearly, rent, used } or null. Lots are filled nearest the
// station first, then each is weighed again against all the others twice,
// so homes and offices find their mix. Returns each lot's plan index or -1.
export function assign(lots, weigh, order = lots.map((_, i) => i)) {
  const pick = lots.map(() => -1),
    adds = new Map(),
    // Every lot's pick so far, for the catchments (shops, schools, clinics…)
    // of the lots weighed after it, in any station area.
    planned = [],
    addOf = (a) => {
      let v = adds.get(a);
      if (!v) adds.set(a, (v = { residents: 0, jobs: 0, shops: 0, n: 0, planned }));
      return v;
    },
    put = (i, k, sign) => {
      if (k < 0) return;
      const q = lots[i].qs[k],
        v = addOf(lots[i].area);
      v.residents += sign * q.residents;
      v.jobs += sign * q.jobs;
      v.shops += sign * (q.shops || 0);
      v.n += sign * (q.residents + q.jobs);
      if (sign > 0) planned.push({ ...plannedOf(lots[i], plans[k], q), i });
      else planned.splice(planned.findIndex((v) => v.i === i), 1);
    };
  const best = (i) => {
    const lot = lots[i],
      add = addOf(lot.area),
      chosen = Number.isInteger(lot.choice) ? lot.choice : null;
    if (chosen === -1) return -1;
    let top = -1,
      most = -Infinity,
      fallback = -1,
      least = Infinity;
    plans.forEach((plan, k) => {
      if (chosen != null && plan.use !== chosen) return;
      const w = weigh(lot, k, add);
      if (!w) return;
      // A use the player picked always gets its least crowded plan at worst.
      if (fallback < 0 || w.used < least) (least = w.used), (fallback = k);
      if (w.used > 1 || w.rent <= 0) return;
      const sc = score(w.yearly, lot.qs[k]);
      if (sc > most) (most = sc), (top = k);
    });
    return top >= 0 ? top : chosen != null ? fallback : -1;
  };
  for (const i of order) {
    pick[i] = best(i);
    put(i, pick[i], 1);
  }
  for (let pass = 0; pass < 2; pass++)
    for (const i of order) {
      put(i, pick[i], -1);
      pick[i] = best(i);
      put(i, pick[i], 1);
    }
  return pick;
}

// A picked lot as a neighbour for catchments: its use, place, size, shop
// floor (ft²) and the people moving in.
export function plannedOf(lot, plan, q) {
  return { use: plan.use, p: lot.p, floor: q.floor, rooms: q.rooms, ft: (q.shops || 0) * 440, people: (q.residents || 0) / 0.47 };
}

// Totals for the picked lots: [{ total, q, rent }] → counts by use and sums.
export function totals(rows) {
  const by = Array(15).fill(0);
  let cost = 0,
    rent = 0,
    homes = 0,
    jobs = 0,
    months = 0;
  for (const r of rows) {
    by[r.plan.use]++;
    cost += r.total;
    rent += r.rent;
    homes += r.q.homes;
    jobs += r.q.jobs;
    months = Math.max(months, r.q.time);
  }
  return { by, n: rows.length, cost, rent, homes, jobs, months, yearly: cost ? (12 * rent) / cost : 0 };
}
