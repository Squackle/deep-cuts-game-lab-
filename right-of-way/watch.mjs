// Watch: the computer plays a city of its own (?watch), saved apart from
// yours. Each turn it picks where a new line would reach the most people
// not yet near a station, and builds the best kind it can pay for.
// Pure planning only: game.mjs routes, prices and builds.

export const watchOn = (search = "") =>
  new URLSearchParams(search).has("watch");
// ?watch=mine: the computer takes over your own city from where you left it
// (Logan, Dec 23 2026), after you confirm and a backup is saved.
export const watchMine = (search = "") => new URLSearchParams(search).get("watch") === "mine";
// .2: the city the first planner built is set aside (Dec 23 2026); .3 after
// airports, regional ends and building types changed the same day.
export const watchKey = "right-of-way.watch.3";

// Stop spacing in metres for bus, BRT and light rail.
export const gaps = [700, 1000, 1200];
// Cash the computer keeps back for running costs.
export const reserve = 60;

const CELL = 2000,
  ZONE = 500,
  near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const key = (x, y) => Math.round(x / ZONE) + "," + Math.round(y / ZONE);

import { airports } from "./airports.mjs";
import { places } from "./places.mjs";
import { region } from "./region.mjs";

// Busy places: 2 km cells ranked by homes + jobs, each at its people's centre.
export function hubs(data, n = 40) {
  const cells = new Map();
  data.zones.forEach((p, i) => {
    const w = data.home[i] + data.work[i];
    if (!w) return;
    const k = Math.floor(p[0] / CELL) + "," + Math.floor(p[1] / CELL);
    const c = cells.get(k) || { x: 0, y: 0, w: 0 };
    c.x += p[0] * w;
    c.y += p[1] * w;
    c.w += w;
    cells.set(k, c);
  });
  return [...cells.values()]
    .sort((a, b) => b.w - a.w)
    .slice(0, n)
    .map((c) => ({ p: [Math.round(c.x / c.w), Math.round(c.y / c.w)], w: c.w }));
}

// Homes + jobs per 500 m zone, by zone key.
export function people(data) {
  const m = new Map();
  data.zones.forEach((p, i) => {
    const w = data.home[i] + data.work[i];
    if (w) m.set(key(p[0], p[1]), w);
  });
  return m;
}

// Stops every `gap` metres on the straight line from a to b.
export function stops(a, b, gap) {
  const n = Math.max(1, Math.round(near(a, b) / gap)),
    out = [];
  for (let k = 0; k <= n; k++)
    out.push(a.map((v, j) => Math.round(v + ((b[j] - v) * k) / n)));
  return out;
}

// Stops where people are (Logan, Dec 29 2026: "why are stops so perfectly
// spaced"). Along the straight line from a to b, every 100 m is a possible
// stop. Each 500 m zone of homes and jobs within 600 m of the line counts
// toward its nearest stop, less the further it has to walk (nothing past
// one usual gap), and each stop costs a little: about what a stretch of
// the line's typical density brings in a quarter gap, so dense stretches get
// stops closer together and thin ones further apart. The best set is found
// exactly (dynamic programming): stops land on busy blocks and named places
// (campuses, town centres, terminals), never closer than 70% of the usual
// gap (300 m for a bus), and never more than 35% past it through a stretch
// where people live.
// Ends are fixed. P: people(data); spots: named places [{ p }].
const STEP = 100;
// The same ends come up every time the computer plans: kept per map.
const plannedStops = new WeakMap();
export function placed(a, b, gap, P, spots = []) {
  if (!P || near(a, b) < 1.6 * gap) return stops(a, b, gap);
  let memo = plannedStops.get(P);
  if (!memo) plannedStops.set(P, (memo = new Map()));
  const id = gap + ":" + a.join() + ">" + b.join();
  if (memo.has(id)) return memo.get(id).map((p) => p.slice());
  if (memo.size > 4000) memo.clear();
  const out = placedAlong([a, b], gap, P, spots) || stops(a, b, gap);
  memo.set(id, out);
  return out.map((p) => p.slice());
}
// The same along any path, such as the street a bus follows (ways.mjs):
// stops on the path itself. null when the path is too short to need any.
export function placedAlong(path, gap, P, spots = []) {
  // A point every 100 m along the path.
  const pos = [path[0]];
  let carry = 0;
  for (let j = 1; j < path.length; j++) {
    const p = path[j - 1],
      q = path[j],
      d = near(p, q);
    let t = STEP - carry;
    for (; t <= d; t += STEP) pos.push([p[0] + ((q[0] - p[0]) * t) / d, p[1] + ((q[1] - p[1]) * t) / d]);
    carry = d - (t - STEP);
  }
  if (near(pos.at(-1), path.at(-1)) > 1) pos.push(path.at(-1));
  const n = pos.length - 1,
    L = n * STEP;
  if (!P || L < 1.6 * gap) return null;
  const w = new Float64Array(n + 1),
    at = new Array(n + 1).fill(null);
  // Each zone counts at the point of the path nearest it, within 600 m.
  const nearest = new Map();
  pos.forEach(([x, y], k) => {
    for (let kx = Math.round((x - 600) / ZONE); kx <= Math.round((x + 600) / ZONE); kx++)
      for (let ky = Math.round((y - 600) / ZONE); ky <= Math.round((y + 600) / ZONE); ky++) {
        const id = kx + "," + ky;
        if (!P.has(id)) continue;
        const d = Math.hypot(kx * ZONE - x, ky * ZONE - y),
          o = nearest.get(id);
        if (d <= 600 && (!o || d < o.d)) nearest.set(id, { k, d });
      }
  });
  for (const [id, { k, d }] of nearest) {
    const share = ((d <= 400 ? 1 : 0.5) * P.get(id)) / 3;
    for (let e = -1; e <= 1; e++) w[Math.max(0, Math.min(n, k + e))] += share;
  }
  const R = gap / STEP,
    full = [...w].filter((v) => v > 0),
    lam = Math.max((20 * gap) / 400, ((full.reduce((x, v) => x + v, 0) / (full.length || 1)) * R) / 4);
  // Named places by the line get a stop at the place itself.
  const lo0 = Math.round((0.4 * gap) / STEP);
  for (const sp of spots) {
    let k = -1,
      best = 500;
    for (let i = lo0; i <= n - lo0; i++) {
      const d = near(pos[i], sp.p);
      if (d < best) (best = d), (k = i);
    }
    if (k < 0) continue;
    w[k] += 3 * lam;
    at[k] = sp.p;
  }
  // Prefix sums of w and of index × w: what a stretch is worth to a stop at
  // either end, with the walk taken off, in constant time.
  const S = new Float64Array(n + 2),
    T = new Float64Array(n + 2);
  for (let i = 0; i <= n; i++) (S[i + 1] = S[i] + w[i]), (T[i + 1] = T[i] + i * w[i]);
  const W = (i, j) => (j < i ? 0 : S[Math.min(n, j) + 1] - S[Math.max(0, i)]),
    I = (i, j) => (j < i ? 0 : T[Math.min(n, j) + 1] - T[Math.max(0, i)]);
  // Bins u..v served from a stop at s, walking |b − s| bins, nothing past R.
  const fromLeft = (s, u, v) => ((v = Math.min(v, s + Math.floor(R))), v < u ? 0 : (1 + s / R) * W(u, v) - I(u, v) / R),
    fromRight = (s, u, v) => ((u = Math.max(u, s - Math.floor(R))), v < u ? 0 : (1 - s / R) * W(u, v) + I(u, v) / R);
  const between = (j, i) => {
    const m = Math.floor((i + j) / 2);
    return fromLeft(j, j + 1, m) + fromRight(i, m + 1, i);
  };
  const lo = Math.max(3, Math.round((0.7 * gap) / STEP)),
    hi = Math.max(lo + 1, Math.round((1.35 * gap) / STEP));
  const best = new Float64Array(n + 1).fill(-Infinity),
    from = new Int32Array(n + 1).fill(-1);
  best[0] = w[0];
  for (let i = lo; i <= n; i++) {
    const cost = i === n ? 0 : lam;
    for (let j = i - lo; j >= 0; j--) {
      // Past the usual gap only across a stretch where hardly anyone lives
      // (further back only adds more people skipped).
      if (i - j > hi && W(j + hi, i - hi) > lam) break;
      if (best[j] === -Infinity) continue;
      const v = best[j] + between(j, i) + w[i] - cost;
      if (v > best[i]) (best[i] = v), (from[i] = j);
    }
  }
  if (from[n] < 0) return null;
  const out = [];
  for (let i = n; i > 0; i = from[i]) out.push(i);
  out.push(0);
  return out
    .reverse()
    .map((i) => (i === 0 ? path[0].slice() : i === n ? path.at(-1).slice() : at[i] ? at[i].slice() : pos[i].map(Math.round)));
}

// For ways.mjs: stops along the street a bus or busway follows, by mode,
// with the map's named places and airport terminals as spots.
const placers = new WeakMap();
export function placer(data) {
  let f = placers.get(data);
  if (f) return f;
  const P = people(data),
    spots = [...places, ...airports.map((v) => ({ p: v.terminal }))];
  f = (path, mode) => placedAlong(path, spacing[mode] ?? 400, P, spots);
  placers.set(data, f);
  return f;
}

// Zone keys within about 700 m of any point.
function around(points) {
  const out = new Set();
  for (const [x, y] of points)
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        out.add(key(x + dx * ZONE, y + dy * ZONE));
  return out;
}

// Distance from p to the segment a–b, in metres.
function toSegment(p, a, b) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    k = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return near(p, [a[0] + k * dx, a[1] + k * dy]);
}

// Downtown: the busy place with the most people within 2 km, weighted to
// the biggest cluster (Austin's core on this map).
export function downtown(H) {
  let best = H[0],
    most = -1;
  for (const h of H) {
    const w = H.reduce((a, o) => a + (near(o.p, h.p) < 2500 ? o.w : 0), 0);
    if (w > most) (most = w), (best = h);
  }
  return best.p;
}

// Ideas for the next line, the way a planner would draw them, in Logan's
// order: radials that cut travel time to downtown, crosstown lines that tie
// existing lines together, then regional rail to the next towns. Each idea is
// [{ id, kind, a, b, modes, points(mode) }]; game.mjs prices them, forecasts
// the money and builds the one that earns the most (profit comes first).
// Ideas mostly duplicating stations already built are left out.
// Stop spacing by mode (bus, BRT, light rail, regional), as agencies space
// them: rail stations further apart than bus stops.
export const spacing = [400, 800, 1200, 4000];
// Two lines this close along most of their length run parallel: the second
// extends or branches the first instead (Logan, Dec 23 2026, "Go ahead" to a
// network plan with spacing rules).
export const apart = 3000;
// The long-term network for the region, built a piece at a time in profit
// order (Logan: "make the most efficient network where people in the region
// can get to jobs as fast as possible"), so every new line joins it:
// - in each big city (500k+), radials from its downtown to busy places 3–15 km
//   out, then crosstown lines between them;
// - suburbs and towns of 30k+ 15–130 km out: regional rail from the nearest
//   big downtown, on old or working rail corridors where they run (ways.mjs);
// - high-speed rail between the scenario's big city pairs, in phases;
// - buses from the nearest station to towns and neighbourhoods nobody serves.
// A line that would run within 3 km of an existing one most of its way, in
// the same direction, extends that line instead (or is dropped). Each idea is
// { id, kind, a, b, modes, points(mode), extend? }; game.mjs prices them and
// builds the one that earns the most.
// C: the cities with goals of their own [{ name, pop, p }] (aims.mjs).
// need: the goals not yet met (aims.mjs short()).
// closed: lines the computer closed [{ a, b, month }]; one between the same
// ends isn't offered again for 50 years, so it never builds and closes the
// same line over and over.
export const reopen = 600;
export function ideas(s, data, { skip = new Set(), H, P, D, C = [], need = [], closed = [] } = {}) {
  H ||= hubs(data, 60);
  P ||= people(data);
  D ||= downtown(H);
  // Big downtowns: cities of 500,000 or more, or on a map of smaller cities
  // (Louisiana: New Orleans 363,000, Baton Rouge 221,000, Shreveport 177,000)
  // those of at least 40% of the biggest; with no cities, the busiest place.
  const biggest = C.reduce((a, c) => Math.max(a, c.pop), 0),
    huge = C.filter((c) => c.pop >= Math.min(500000, 0.4 * biggest)).map((c) => c.p),
    big = huge.length ? huge : [D],
    bigOf = (p) => big.reduce((a, c) => (near(c, p) < near(a, p) ? c : a), big[0]);
  const lines = [...s.lines, ...(s.works || [])].filter((l) => l.points?.length > 1),
    built = lines.flatMap((l) => l.points);
  const served = around(built);
  const onNet = (p) => built.some((v) => near(v, p) < 900);
  // Homes + jobs near the stops not yet within walking distance of a station.
  const reach = (pts) => {
    let n = 0;
    for (const k of around(pts)) if (!served.has(k)) n += P.get(k) || 0;
    return n;
  };
  // An existing line this one would run beside: most of its stops within 3 km
  // of that line, heading the same way. null when it runs on its own.
  // Lines of another class (city lines, regional, high speed) don't count.
  const cls = (m) => (m <= 2 ? 0 : m);
  const beside = (pts, mode) => {
    const a = pts[0],
      b = pts.at(-1),
      d = near(a, b);
    for (const l of lines) {
      if (cls(l.mode) !== cls(mode)) continue;
      const close = pts.slice(1).filter((p) => l.points.some((v) => near(v, p) < apart)).length;
      if (close < 0.6 * (pts.length - 1)) continue;
      // Its end furthest from where this one starts, and whether both head
      // the same way (within 30 degrees).
      const far = l.points.reduce((x, v) => (near(v, a) > near(x, a) ? v : x), l.points[0]),
        cos = ((b[0] - a[0]) * (far[0] - a[0]) + (b[1] - a[1]) * (far[1] - a[1])) / (d * (near(far, a) || 1) || 1);
      if (cos > 0.86) return { l, far };
    }
    return null;
  };
  // Lines with a stop near each 500 m zone, to keep new lines off streets
  // that already carry two or more (Logan, Dec 24 2026: downtown had several
  // lines stacked on the same streets).
  const busy = new Map();
  lines.forEach((l, i) => {
    for (const k of around(l.points)) (busy.get(k) || busy.set(k, new Set()).get(k)).add(i);
  });
  const stacked = (pts) =>
    pts.slice(1).filter((p) => (busy.get(key(p[0], p[1]))?.size || 0) >= 2).length > 0.5 * (pts.length - 1);
  const out = [];
  const add = (kind, a, b, modes, points, bonus, least = 3000) => {
    const id = kind + ":" + a.join() + ">" + b.join();
    if (skip.has(id)) return;
    if (kind !== "hsr" && kind !== "extend" && stacked(points(modes[0]))) return;
    const same = (p, q) => near(p, q) < 1500;
    if (closed.some((c) => s.month - c.month < reopen && ((same(c.a, a) && same(c.b, b)) || (same(c.a, b) && same(c.b, a))))) return;
    const pts = points(modes[0]);
    const by = kind === "extend" ? null : beside(pts, modes[0]);
    if (by) {
      // Past the end of the line it would run beside: extend that line.
      if (s.lines.includes(by.l) && near(by.far, b) >= 2000 && near(a, b) > near(a, by.far) + 2000) {
        const n = out.length;
        add("extend", by.far, b, [by.l.mode], (m) => (m >= 3 ? stops(by.far, b, spacing[m] ?? 20000) : straight(by.far, b)(m)), bonus, least / 2);
        if (out.length > n) out.at(-1).extend = by.l.id;
      }
      return;
    }
    const r = reach(pts);
    if (r < least) return;
    out.push({ id, kind, a, b, modes, points, reach: r, score: (bonus * r) / Math.sqrt(near(a, b)) });
  };
  // Stops where people and places are (placed()), worked out once per mode.
  const spots = [...places, ...airports.map((v) => ({ p: v.terminal }))];
  const straight = (a, b) => {
    const memo = new Map();
    return (mode) => (memo.has(mode) ? memo.get(mode) : memo.set(mode, placed(a, b, spacing[mode], P, spots)).get(mode));
  };
  // Radials: a big city's downtown out to a busy place 3–15 km away.
  for (const h of H) {
    const c = bigOf(h.p),
      d = near(c, h.p);
    if (d >= 3000 && d <= 15000) add("radial", c, h.p, [0, 1, 2], straight(c, h.p), 1.3);
  }
  // Airports: downtown straight to the terminal doors, until a station
  // serves it. Few people live there, but every flight brings riders.
  for (const { terminal } of airports) {
    const c = bigOf(terminal),
      d = near(c, terminal);
    if (d >= 3000 && d <= 20000 && !built.some((v) => near(v, terminal) < 400))
      add("radial", c, terminal, [0, 1, 2], straight(c, terminal), 1.5, 0), (out.at(-1) && (out.at(-1).airport = true));
  }
  // Crosstown: two busy places in a big city already on the network.
  if (s.lines.length >= 2)
    for (let i = 0; i < H.length; i++)
      for (let j = i + 1; j < H.length; j++) {
        const a = H[i].p,
          b = H[j].p,
          d = near(a, b),
          c = bigOf(a);
        if (d < 4000 || d > 14000 || near(c, a) > 20000 || toSegment(c, a, b) < 2000) continue;
        if (!onNet(a) || !onNet(b)) continue;
        add("cross", a, b, [0, 1], straight(a, b), 1);
      }
  // Regional rail: a big downtown to the centre of a suburb or town of 30,000+
  // people 15–130 km out (its named downtown where the map has one, else its
  // busiest place within 4 km), stopping only at busy places along the way,
  // at least 4 km apart. Never an airport or a suburb's edge as the end.
  if (s.lines.length >= 3)
    for (const D of big)
    for (const [name, x, y, pop] of region.towns) {
      if (pop < 30000 || pop >= 500000) continue;
      const at = places.find((v) => v.name === name)?.p || [x, y],
        best = H.filter((o) => near(o.p, at) < 4000).sort((u, v) => v.w - u.w)[0],
        h = { p: best ? best.p : at },
        d = near(D, h.p);
      if (d < 15000 || d > 130000 || bigOf(h.p) !== D) continue;
      // Stops only at busy places right by the straight line, in order along
      // it, so the track runs fairly straight instead of zigzagging.
      const ux = (h.p[0] - D[0]) / d,
        uy = (h.p[1] - D[1]) / d,
        along = (o) => (o.p[0] - D[0]) * ux + (o.p[1] - D[1]) * uy;
      const between = H.filter(
        (o) => o !== h && along(o) > 4000 && along(o) < d - 4000 && toSegment(o.p, D, h.p) < 1200,
      ).sort((x, y) => along(x) - along(y));
      const pts = [D];
      for (const o of between) if (along(o) - along({ p: pts.at(-1) }) >= 4000) pts.push(o.p);
      pts.push(h.p);
      const length = pts.slice(1).reduce((a, p, i) => a + near(pts[i], p), 0);
      if (length > 1.1 * d) continue;
      add("regional", D, h.p, [3], () => pts, 0.8);
    }
  // Goals it must meet even at a loss (aims.mjs): high-speed rail between the
  // big city pairs (a first phase it can afford, then on from its end), buses
  // out to the residents and towns nobody serves yet.
  const stopsNear = (p) => (built.length ? built.reduce((a, v) => (near(v, p) < near(a, p) ? v : a), built[0]) : bigOf(p));
  for (const g of need) {
    if (g.kind === "hsr" && g.pa && g.pb && s.lines.length >= 2) {
      const d = near(g.pa, g.pb),
        ux = (g.pb[0] - g.pa[0]) / d,
        uy = (g.pb[1] - g.pa[1]) / d,
        along = (p) => (p[0] - g.pa[0]) * ux + (p[1] - g.pa[1]) * uy;
      // Stops at the cities of its own along the corridor (within 12 km of the
      // straight line, as Austin to San Antonio runs by Kyle and New Braunfels),
      // 20 km apart at least.
      const mid = C.filter((c) => along(c.p) > 20000 && along(c.p) < d - 20000 && toSegment(c.p, g.pa, g.pb) < 12000)
        .sort((a, b) => along(a.p) - along(b.p));
      const pts = [g.pa];
      for (const c of mid) if (along(c.p) - along(pts.at(-1)) >= 20000) pts.push(c.p);
      pts.push(g.pb);
      // Built so far: a high-speed line from one end. The next phase runs on
      // from its far end.
      const hs = s.lines.concat(s.works || []).find((l) => l.mode >= 4 && l.points.some((p) => near(p, g.pa) < 2500));
      if (hs) {
        const end = hs.points.reduce((x, v) => (along(v) > along(x) ? v : x), hs.points[0]),
          rest = [end, ...pts.filter((p) => along(p) > along(end) + 5000)];
        if (rest.length > 1 && s.lines.includes(hs)) {
          const n = out.length;
          add("extend", end, g.pb, [4], () => rest.slice(0, 2), 1, 0);
          if (out.length > n) (out.at(-1).extend = hs.id), (out.at(-1).hsr = true);
        }
      } else {
        add("hsr", g.pa, g.pb, [4], () => pts, 1, 0);
        // A first phase, to its first stop, when the whole line costs too much.
        if (pts.length > 2) add("hsr", g.pa, pts[1], [4], () => pts.slice(0, 2), 1, 0);
      }
    }
    if (g.kind === "served" || g.kind === "downtown")
      for (const [x, y] of g.city.gaps.slice(0, 3)) {
        // From the nearest station, or from the city's own downtown when the
        // network hasn't reached the city yet (its first line).
        let from = stopsNear([x, y]);
        if (near(from, [x, y]) > 20000) from = g.city.p;
        const d = near(from, [x, y]);
        // A city nobody serves yet comes first: its first line is the
        // cheapest step toward its goal.
        const zero = g.city.served < 0.05,
          n = out.length;
        // Coverage is a bus where streets allow (cheap, built in a month); a
        // busway only where they don't (choose() weighs reach per dollar).
        if (d >= 1500 && d <= 20000) add("cover", from, [x, y], [0, 1], straight(from, [x, y]), zero ? 3 : 1, 500);
        if (zero && out.length > n) out.at(-1).zero = true;
      }
    if (g.kind === "map")
      for (const town of g.towns || []) {
        const from = stopsNear(town.p),
          d = near(from, town.p);
        // Out to 80 km: a town far from the network gets a coach to it.
        if (d >= 3000 && d <= 80000) add("cover", from, town.p, [0], straight(from, town.p), 1, 0);
      }
  }
  for (const v of out) if (v.kind === "hsr" || v.kind === "cover" || v.hsr) v.floor = true;
  return out.sort((x, y) => y.score - x.score);
}

// The few ideas worth a forecast: the best radials, crosstown lines and one
// regional line, so every kind gets a look.
export function shortlist(list, n = { radial: 3, cross: 2, regional: 1, cover: 4, hsr: 2, extend: 2 }) {
  const left = { ...n };
  // An airport link and the next piece of high-speed rail always get a look
  // on top of the rest (Logan, Dec 29 2026: $7.22B in the bank and
  // Austin–San Antonio never built: its extension lost its place to city
  // line extensions).
  return list.filter((c) => c.airport || c.hsr || c.kind === "hsr" || left[c.kind]-- > 0);
}

// Picks the idea to build from forecasts: [{ c, mode, o, cost }] with o from
// outlook.mjs. The most profitable line anywhere in the region comes first
// (Logan: "prioritize the most profitable thing it can do in the entire
// region"), fares plus the blocks its stations open; more people newly in
// reach of a stop breaks near ties (within 5%). Fares rarely cover a line on
// their own, so a line may lose a little: the station areas pay for it.
// cover: goals are still unmet and coverage has had less than its share of
// what was spent, so the goal line losing least goes first, as long as the
// network as a whole still breaks even after it (money is a limit, not the aim).
// A network already in profit can carry a line that loses up to half of
// that profit: the blocks by its stations pay for transit that
// doesn't pay for itself (Logan, Dec 25 2026: "use the development to make
// money to build transit"), as Hong Kong's MTR does.
export const loss = 0.1;
// fund: a monthly loss its treasury can carry for 30 years past a $2B
// cushion. A rich network spends on its goals instead of saving (Logan,
// Dec 23 2026: $62B in the bank, goals unmet, still "saving up").
// Lowered Dec 24 2026 (Logan, "Do all of it": with $2.15B and no debt it
// still saved up): past a $300M cushion, 20 years of losses.
export const fundOf = (cash) => Math.max(0, cash - reserve - 300) / 240;
// The agency's pick (Logan, Dec 29 2026: "it's a regional transit agency that
// uses development revenue to expand coverage and reduce travel times").
// Transit isn't there to make money: the blocks by its stations are. So once
// the network earns (or the treasury has a cushion), the line that does the
// most for riders and coverage per dollar goes first, its cost counted as
// what it takes to build plus ten years of whatever it loses running, as
// long as the network can carry that loss: after it, the network still
// earns at least half of what its blocks earn (dev), less what 40 years of
// cushion cover, so transit never takes more than half the engine that
// pays for the next line and its blocks keep growing. Riders stand for travel time
// (people ride where transit is quicker); new people near a stop for
// coverage, the cities nobody serves yet counting double. High-speed rail
// between the big cities comes before all of it once it fits.
// tried: [{ c, mode, o, cost }]; net: what the network earns a month for good.
export const decade = 120;
export function agency(tried, net = 0, { fund = 0, cover = false, dev = net } = {}) {
  const carry = (v) => net + v.o.profit >= Math.min(net, 0.5 * Math.max(0, dev)) - fund / 2,
    ok = tried.filter((v) => v.o && carry(v));
  const hsr = ok.filter((v) => v.c.kind === "hsr" || v.c.hsr);
  if (hsr.length) return hsr.reduce((a, v) => (v.o.profit > a.o.profit ? v : a));
  const good = (v) => (v.o.riders || 0) + 0.25 * (v.c.reach || 0) * (v.c.zero ? 2 : 1),
    price = (v) => Math.max(1, (v.cost || 0) + decade * Math.max(0, -v.o.profit)),
    worth = (v) => good(v) / price(v);
  // Coverage behind its share (30% of what lines cost): the goal lines first.
  const pool = cover && ok.some((v) => v.c.floor) ? ok.filter((v) => v.c.floor) : ok;
  return pool.length ? pool.reduce((a, v) => (worth(v) > worth(a) ? v : a)) : null;
}
export function choose(tried, net = 0, { cover = false, fund = 0, rank = null } = {}) {
  const room = Math.max(loss, 0.5 * net, fund / 2),
    better = (v, best) =>
      !best || (rank && rank(v) !== rank(best) ? rank(v) > rank(best) :
      v.o.profit > best.o.profit + 0.05 * Math.abs(best.o.profit) ||
      (v.o.profit >= best.o.profit - 0.05 * Math.abs(best.o.profit) && (v.c.reach || 0) > (best.c.reach || 0)));
  if (cover) {
    // Goals first: high-speed rail between the big cities once it can carry
    // it, then the goal line that reaches the most people for its cost, the
    // cities nobody serves yet counting double (Logan, Dec 24 2026: Kent and
    // Burien sat at 0% near a stop for 160 years).
    // The network keeps half of what it earns after the line (buildings
    // wear and grants end): the rest of its blocks' profit can carry goals.
    const carry = 0.5 * Math.max(0, net) - loss - fund,
      ok = tried.filter((v) => v.o && v.c.floor && net + v.o.profit >= carry);
    const hsr = ok.filter((v) => v.c.kind === "hsr" || v.c.hsr);
    if (hsr.length) return hsr.reduce((a, v) => (v.o.profit > a.o.profit ? v : a));
    const worth = (v) => ((v.c.reach || 0) * (v.c.zero ? 2 : 1)) / Math.max(1, v.cost || 1);
    if (ok.length) return ok.reduce((a, v) => (rank && rank(v) !== rank(a) ? (rank(v) > rank(a) ? v : a) : worth(v) > worth(a) ? v : a));
  }
  let best = null;
  for (const v of tried) if (v.o && v.o.profit >= -room && better(v, best)) best = v;
  return best;
}
