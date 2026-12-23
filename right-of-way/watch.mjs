// Watch: the computer plays a city of its own (?watch), saved apart from
// yours. Each turn it picks where a new line would reach the most people
// not yet near a station, and builds the best kind it can pay for.
// Pure planning only: game.mjs routes, prices and builds.

export const watchOn = (search = "") =>
  new URLSearchParams(search).has("watch");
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
export const spacing = [500, 800, 1000, 5000];
export function ideas(s, data, { skip = new Set(), H, P, D } = {}) {
  H ||= hubs(data, 60);
  P ||= people(data);
  D ||= downtown(H);
  const built = [
    ...s.lines.flatMap((l) => l.points),
    ...(s.works || []).flatMap((w) => w.points),
  ];
  const served = around(built);
  const onNet = (p) => built.some((v) => near(v, p) < 900);
  // Homes + jobs near the stops not yet within walking distance of a station.
  const reach = (pts) => {
    let n = 0;
    for (const k of around(pts)) if (!served.has(k)) n += P.get(k) || 0;
    return n;
  };
  // Mostly on top of what is built: a parallel line, not a new one.
  const doubled = (pts) =>
    pts.length > 2 &&
    pts.slice(1, -1).filter((p) => built.some((v) => near(v, p) < 600)).length >
      0.4 * (pts.length - 2);
  const out = [];
  const add = (kind, a, b, modes, points, bonus, least = 3000) => {
    const id = kind + ":" + a.join() + ">" + b.join();
    if (skip.has(id)) return;
    const pts = points(modes[0]);
    if (doubled(pts)) return;
    const r = reach(pts);
    if (r < least) return;
    out.push({ id, kind, a, b, modes, points, reach: r, score: (bonus * r) / Math.sqrt(near(a, b)) });
  };
  const straight = (a, b) => (mode) => stops(a, b, spacing[mode]);
  // Radials: downtown out to a busy place 3–15 km away.
  for (const h of H) {
    const d = near(D, h.p);
    if (d >= 3000 && d <= 15000) add("radial", D, h.p, [0, 1, 2], straight(D, h.p), 1.3);
  }
  // Airports: downtown straight to the terminal doors, until a station
  // serves it. Few people live there, but every flight brings riders.
  for (const { terminal } of airports) {
    const d = near(D, terminal);
    if (d >= 3000 && d <= 20000 && !built.some((v) => near(v, terminal) < 400))
      add("radial", D, terminal, [0, 1, 2], straight(D, terminal), 1.5, 0), (out.at(-1) && (out.at(-1).airport = true));
  }
  // Crosstown: two busy places already on the network, around downtown.
  if (s.lines.length >= 2)
    for (let i = 0; i < H.length; i++)
      for (let j = i + 1; j < H.length; j++) {
        const a = H[i].p,
          b = H[j].p,
          d = near(a, b);
        if (d < 4000 || d > 14000 || toSegment(D, a, b) < 2000) continue;
        if (!onNet(a) || !onNet(b)) continue;
        add("cross", a, b, [0, 1], straight(a, b), 1);
      }
  // Regional rail: downtown to the centre of a real town of 30,000+ people
  // 20–130 km out (its named downtown where the map has one, else its busiest
  // place within 4 km), stopping only at busy places along the way, at least
  // 4 km apart. Never an airport or a suburb's edge as the end.
  if (s.lines.length >= 3)
    for (const [name, x, y, pop] of region.towns) {
      if (pop < 30000) continue;
      const at = places.find((v) => v.name === name)?.p || [x, y],
        best = H.filter((o) => near(o.p, at) < 4000).sort((u, v) => v.w - u.w)[0],
        h = { p: best ? best.p : at },
        d = near(D, h.p);
      if (d < 20000 || d > 130000) continue;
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
  return out.sort((x, y) => y.score - x.score);
}

// The few ideas worth a forecast: the best radials, crosstown lines and one
// regional line, so every kind gets a look.
export function shortlist(list, n = { radial: 3, cross: 2, regional: 1 }) {
  const left = { ...n };
  // An airport link always gets a look on top of the rest.
  return list.filter((c) => c.airport || left[c.kind]-- > 0);
}

// Picks the idea to build from forecasts: [{ c, mode, o, cost }] with o from
// outlook.mjs. Profit comes first; downtown, citywide and regional links break
// near ties. Fares and grants rarely cover a line on their own, as in real
// cities, so a line may lose up to $100k a month: the station areas it opens
// are where the money is made (develop() in game.mjs).
export const weight = { radial: 1.15, cross: 1.1, regional: 1.05 };
// A network already in profit can carry a line that loses up to a quarter of
// that profit, as real agencies cross-subsidise links that tie it together.
export const loss = 0.1;
export function choose(tried, net = 0) {
  const room = Math.max(loss, 0.25 * net);
  let best = null;
  for (const v of tried) {
    if (!v.o || v.o.profit < -room) continue;
    // Profit, nudged toward the higher priorities: a loss shrinks less for them.
    const k = weight[v.c.kind],
      score = v.o.profit >= 0 ? v.o.profit * k : v.o.profit / k;
    if (!best || score > best.score) best = { ...v, score };
  }
  return best;
}
