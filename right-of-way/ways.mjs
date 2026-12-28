// Watch mode's track search (game.mjs botPlan): where a planned line's track
// would run. It runs in the forecast worker (simulation.mjs), so the map
// keeps moving while the computer plans; the main thread uses it only when
// there is no worker. Pure: no DOM.
import { quote } from "./engine.mjs";
import { follow } from "./rails.mjs";
import { blocked } from "./airports.mjs";
import { byId, corridorAt, owns, priceOf, setBought } from "./corridors.mjs";

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const length = (leg) => leg.slice(1).reduce((s, v, j) => s + distance(leg[j], v), 0);

// Bus and BRT on real streets: each stop snapped to a street within 300 m and
// routed stop to stop, else stops spaced along the best route end to end.
// Null when it can't be, or when the route runs over 1.5 times the straight
// line. 1.3 was too tight where
// streets go round water and hills: Seattle's coverage buses never fit.
export function streetLine(roads, points) {
  const at = points.map((p) => roads.snap(p, 300)).filter((v, i, a) => v >= 0 && v !== a[i - 1]);
  if (at.length < 2) return null;
  const legs = [];
  for (let i = 1; i < at.length; i++) {
    const r = roads.route(at[i - 1], at[i], null);
    if (!(r?.length > 1)) return null;
    legs.push(r);
  }
  const stops = at.map((i) => roads.point(i)),
    km = legs.reduce((a, g) => a + length(g), 0);
  if (km <= 1.5 * distance(stops[0], stops.at(-1))) return { points: stops, legs };
  return along(roads, at, stops);
}
// Stops dropped on a straight line and routed one to the next zigzag over
// side streets (Dec 25 2026: 4 in 5 coverage buses on the Louisiana map ran
// over 1.5 times the straight line, so it never covered it). A real bus
// follows the one best road between its ends and stops along it: the
// shortest street route end to end, with stops as far apart as planned.
function along(roads, at, stops) {
  const r = roads.route(at[0], at.at(-1), null);
  if (!(r?.length > 1)) return null;
  const km = length(r);
  if (km > 1.5 * distance(stops[0], stops.at(-1))) return null;
  const n = Math.max(1, stops.length - 1),
    gap = km / n,
    points = [r[0]],
    legs = [];
  let leg = [r[0]],
    run = 0;
  for (let i = 1; i < r.length; i++) {
    let a = r[i - 1];
    const b = r[i];
    let d = distance(a, b);
    while (legs.length < n - 1 && run + d >= gap) {
      const f = (gap - run) / d,
        p = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      leg.push(p);
      legs.push(leg);
      points.push(p);
      (leg = [p]), (a = p), (d = distance(a, b)), (run = 0);
    }
    run += d;
    leg.push(b);
  }
  legs.push(leg);
  points.push(r.at(-1));
  return { points, legs };
}

// Prices as if these old corridors were bought too. mine: the ids owned now.
export function withBought(mine, ids, fn) {
  if (!ids.length) return fn();
  setBought([...mine, ...ids]);
  try {
    return fn();
  } finally {
    setBought(mine);
  }
}

// One stretch of rail between two stations, the way an agency would (Logan,
// Dec 23 2026: "prioritize following existing rail corridors or abandoned,
// and then cut and cover following roads, and then doing deep underground
// directly underneath everything. All depending on cost"): along an old
// corridor (bought) or beside a working railway, cut and cover under the
// streets (city stretches up to 8 km), or on the ground, in a deep tunnel or
// on a viaduct straight. Of the ways within 15% of the fastest, the cheapest wins; a way
// over 1.35 times the straight distance is a detour and isn't weighed.
// ctx: { roads, rails (railGraph of working lines), old (railGraph of old
// corridors), owned (district ids), mine (corridor ids owned) }.
// railWays gives every way that works; pick() chooses, after the main thread
// adds what each way's strip of land and buildings costs (land.mjs impact).
export function railWays(ctx, a, b, mode) {
  const straight = distance(a, b),
    ways = [];
  const tryLeg = (leg, kind, buy = []) => {
    leg = leg.map((p) => [Math.round(p[0]), Math.round(p[1])]);
    if (leg.length < 2 || length(leg) > 1.35 * straight + 200) return;
    if (blocked([leg], mode, kind)) return;
    const l = { mode, points: [a, b], legs: [leg], kinds: [kind], method: kind },
      q = withBought(ctx.mine, buy, () => quote(l, ctx.owned));
    ways.push({
      leg,
      kind,
      buy,
      cost: q.cost + buy.reduce((s, id) => s + priceOf(byId(id)), 0),
      time: q.times.at(-1),
    });
  };
  const o = ctx.old && follow(ctx.old, a, b, 400);
  if (o) {
    const ids = new Set();
    for (const [x, y] of o) {
      const c = corridorAt(x, y);
      if (c && !owns(c)) ids.add(c.id);
    }
    tryLeg([a, ...o, b], "surface", [...ids]);
  }
  const r = ctx.rails && follow(ctx.rails, a, b, 400);
  if (r) tryLeg([a, ...r, b], "surface");
  if (ctx.roads && straight < 8000) {
    const i = ctx.roads.snap(a, 300),
      j = i >= 0 ? ctx.roads.snap(b, 300) : -1;
    if (j >= 0 && i !== j) {
      const g = ctx.roads.route(i, j, null);
      if (g?.length > 1) tryLeg([a, ...g, b], "cut");
    }
  }
  // Straight on the ground, fenced, the cheap way out of town: the main
  // thread adds its strip of land, buildings and street crossings, and the
  // engine the earthworks the hills need (terrain.mjs).
  tryLeg([a, b], "surface");
  tryLeg([a, b], "deep");
  tryLeg([a, b], "elevated");
  return ways;
}
// Of the ways within 15% of the fastest, the one that costs least with extra
// (w) added: what its strip of land and buildings cost. Null with none.
export function pick(ways, extra = () => 0) {
  if (!ways?.length) return null;
  const fast = Math.min(...ways.map((w) => w.time));
  let best = null;
  for (const w of ways) {
    if (w.time > fast * 1.15 + 0.5) continue;
    const total = w.cost + extra(w);
    if (!best || total < best.total) best = { ...w, total };
  }
  return best;
}
export const railWay = (ctx, a, b, mode) => pick(railWays(ctx, a, b, mode));

// A whole planned line's track. Bus and BRT: { points, legs, kinds, buy }.
// Rail: { points, options } with every way for each stretch, for the main
// thread to pick from (choose()). Null when it can't be built.
export function track(ctx, mode, points) {
  if (mode < 2) {
    const s = ctx.roads && streetLine(ctx.roads, points);
    return s && { ...s, kinds: s.legs.map(() => "road"), buy: [] };
  }
  const options = [];
  for (let i = 1; i < points.length; i++) {
    const w = railWays(ctx, points[i - 1], points[i], mode);
    if (!w.length) return null;
    options.push(w);
  }
  return { points, options };
}
// One way for each stretch, picked with extra(w), as a track.
export function choose(t, extra) {
  const legs = [],
    kinds = [],
    buy = new Set();
  let more = 0;
  for (const ways of t.options) {
    const w = pick(ways, extra);
    if (!w) return null;
    legs.push(w.leg);
    kinds.push(w.kind);
    more += w.total - w.cost;
    w.buy.forEach((id) => buy.add(id));
  }
  return { points: t.points, legs, kinds, buy: [...buy], more };
}
