// Construction. A confirmed route is built over months or years, then the player
// puts the finished track and stations on a line: a new one, or one it extends.
// Pure state logic, so node tests can run it without a map or a page.
import { distance } from "./engine.mjs";
import { tune } from "./settings.mjs";
import { months as inMode } from "./modes.mjs";
import { create } from "./lines.mjs";
import { kindsOf, tidy } from "./depth.mjs";
import { oldAlong, reuse } from "./corridors.mjs";

// Months to build, close to real projects: set-up (utility moves, depots,
// stations) plus months per km of new track, slower underground and in the
// air. Bus stops take a month; BRT a year or two; a 15 km tram line about three
// years (Aarhus, Odense, Tampere); a deep metro of that length about six
// (Copenhagen, Helsinki); a new regional line five or more; high speed eight
// to ten. Extensions pay the set-up again, as real ones do. method may be a
// construction kind or, for a line that mixes them, a pace from pace().
const base = [1, 9, 24, 30, 48],
  perKm = [0, 0.4, 1, 0.6, 0.3],
  slower = { surface: 1, road: 1, elevated: 1.25, cut: 1.5, deep: 2 };
export const longest = 180;
export function buildMonths(mode, method, km, streetStops = 0) {
  // Retrofitting mixed-traffic stops, without building a dedicated busway.
  // One setup across the project, then paired stops (calibration/REPORT.md).
  const work = mode === 1 && method === "road" && streetStops > 0
    ? streetStops / 4
    : (perKm[mode] ?? 0.4) * Math.max(0, km || 0);
  const m = (base[mode] ?? 2) + work;
  const k =
    mode < 2
      ? 1
      : typeof method === "number"
        ? method
        : (slower[method] ?? 1);
  // Settings may speed construction up or slow it down (settings.mjs), and
  // Simple mode builds in a short moment (modes.mjs).
  return inMode(Math.max(1, Math.round(Math.min(longest, m * k) * tune.time)));
}

// How much slower than ground-level track a route's new legs build, weighted
// by length. fresh(i): whether leg i is new; old legs are already built.
// Surface rail on an old rail corridor goes down faster (corridors.mjs).
export function pace(r, fresh = () => true) {
  let km = 0,
    t = 0;
  const legs = legsOf(r);
  kindsOf(r).forEach((k, i) => {
    if (!fresh(i)) return;
    const leg = legs[i] || [];
    let l = 0;
    for (let j = 1; j < leg.length; j++) l += distance(leg[j - 1], leg[j]);
    km += l;
    t += l * (slower[k] ?? 1);
    if (r.mode >= 2 && k === "surface") t -= oldAlong(leg) * reuse.faster;
  });
  return km ? t / km : slower[kindsOf(r).at(-1) || r.method] || 1;
}

const same = (a, b) => distance(a, b) < 1;
const legsOf = (r) =>
  r.legs?.length === r.points.length - 1
    ? r.legs
    : r.points.slice(1).map((p, i) => [r.points[i], p]);

// Older saves have no works; their stations all count as built.
export function migrateWorks(s) {
  if (!Array.isArray(s.works)) s.works = [];
  s.works = s.works.filter(
    (w) =>
      w &&
      Number.isInteger(w.id) &&
      Array.isArray(w.points) &&
      w.points.length >= 2,
  );
  s.nextWork = Math.max(s.nextWork || 1, ...s.works.map((w) => w.id + 1));
  return s;
}

// Starts building a confirmed route. line: the open line it changes, if any.
// km: new track to lay, which sets how long it takes.
export function startWork(
  s,
  { points, legs, kinds, design, policy, mode, method, fare, line = null, cost = 0, km = 0, slow, extra = 0 },
) {
  migrateWorks(s);
  // extra: months of hearings before work starts (reactions.mjs).
  const months = buildMonths(mode, slow ?? method, km) + Math.max(0, Math.round(extra || 0));
  const w = {
    id: s.nextWork++,
    ...(design && { design: structuredClone(design) }),
    ...(policy && { policy }),
    line,
    mode,
    method: mode < 2 ? "road" : method,
    fare,
    points: structuredClone(points),
    legs: structuredClone(legsOf({ points, legs })),
    cost,
    km,
    start: s.month,
    months,
    done: s.month + months,
  };
  // A rail route that mixes construction keeps each leg's kind.
  if (mode >= 2) {
    const k = kindsOf({ points, mode, method, kinds });
    if (k.some((v) => v !== k[0])) w.kinds = k;
    else if (k.length) w.method = k[0];
  }
  s.works.push(w);
  return w;
}

// Share built, 0 to 1. part: how far into the current month time has run.
export const progress = (w, month, part = 0) =>
  w.ready
    ? 1
    : Math.max(0, Math.min(1, (month - w.start + part) / w.months));

// Finishes every work whose time is up and builds its planned stations.
// Returns the works that finished this month.
export function advanceWorks(s) {
  const out = [];
  for (const w of s.works || [])
    if (!w.ready && s.month >= w.done) {
      w.ready = true;
      for (const v of s.stations || [])
        if (v.plan && w.points.some((p) => same(p, v.p))) delete v.plan;
      out.push(w);
    }
  return out;
}

// A station planned but not yet built.
export const planned = (v) => !!v?.plan;
// The work, built or not, that a station waits on, if any.
export const workAt = (s, p) =>
  (s.works || []).find((w) => w.points.some((q) => same(q, p))) || null;
// The work changing an open line, if any.
export const workOn = (s, id) =>
  (s.works || []).find((w) => w.line != null && w.line === id) || null;

const reversed = (r) => ({
  points: r.points.slice().reverse(),
  legs: legsOf(r)
    .slice()
    .reverse()
    .map((l) => l.slice().reverse()),
  kinds: r.kinds.slice().reverse(),
});

// Line a and route b joined at a shared end station, in either direction.
// Null when no end meets or a station would repeat.
export function join(a, b) {
  const A = { points: a.points, legs: legsOf(a), kinds: kindsOf(a) },
    B = { points: b.points, legs: legsOf(b), kinds: kindsOf(b) };
  let first, second;
  if (same(A.points.at(-1), B.points[0])) [first, second] = [A, B];
  else if (same(A.points.at(-1), B.points.at(-1)))
    [first, second] = [A, reversed(B)];
  else if (same(A.points[0], B.points.at(-1))) [first, second] = [B, A];
  else if (same(A.points[0], B.points[0])) [first, second] = [reversed(B), A];
  else return null;
  const points = [...first.points, ...second.points.slice(1)];
  if (points.some((p, i) => points.some((q, j) => j < i && same(p, q))))
    return null;
  return {
    points,
    legs: [...first.legs, ...second.legs],
    kinds: [...first.kinds, ...second.kinds],
  };
}

// Where a finished work can go: the line it was built for, or a new line and
// any open line of the same service it extends. Rail lines may mix
// construction, so a tunnel can extend a line built at ground level.
export function targets(s, w) {
  if (w.line != null && s.lines.some((l) => l.id === w.line))
    return [w.line];
  const out = [null];
  for (const l of s.lines)
    if (l.mode === w.mode && join(l, w))
      out.push(l.id);
  return out;
}

// Puts a finished work on a line: null opens a new line. Returns the line,
// or null when that target is not allowed.
export function assign(s, w, target) {
  const k = s.works.indexOf(w);
  if (k < 0 || !w.ready || !targets(s, w).includes(target)) return null;
  let l;
  if (target == null) {
    l = create(s, {
      points: w.points,
      legs: w.legs,
      mode: w.mode,
      fare: w.fare,
      method: w.method,
      cost: w.cost,
      opened: s.month,
    });
    if (w.kinds) l.kinds = w.kinds.slice();
    tidy(l);
    s.lines.push(l);
  } else {
    l = s.lines.find((v) => v.id === target);
    const next = w.line === l.id ? w : join(l, w);
    // An extended real route is yours now (scenario.mjs): the scaler runs it.
    delete l.kept;
    Object.assign(l, {
      points: next.points,
      legs: next.legs,
      cost: (l.cost || 0) + w.cost,
    });
    if (l.mode >= 2) {
      l.kinds = kindsOf(next === w ? { ...w, mode: l.mode } : next);
      tidy(l);
    }
  }
  if (w.design) l.design = { ...l.design, ...w.design };
  if (w.policy) l.policy = w.policy;
  s.works.splice(k, 1);
  return l;
}
