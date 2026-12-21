// Construction. A confirmed route is built over a few months, then the player
// puts the finished track and stations on a line: a new one, or one it extends.
// Pure state logic, so node tests can run it without a map or a page.
import { distance } from "./engine.mjs";
import { create } from "./lines.mjs";

// Months to build: a base per service plus months per km of new track,
// slower underground and in the air. Bus stops take a month.
const base = [1, 2, 3, 4, 6],
  perKm = [0, 0.3, 0.6, 0.4, 0.2],
  slower = { surface: 1, road: 1, elevated: 1.25, cut: 1.4, deep: 1.7 };
export function buildMonths(mode, method, km) {
  const m = (base[mode] ?? 2) + (perKm[mode] ?? 0.4) * Math.max(0, km || 0);
  const k = mode < 2 ? 1 : (slower[method] ?? 1);
  return Math.max(1, Math.min(24, Math.round(m * k)));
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
  { points, legs, mode, method, fare, line = null, cost = 0, km = 0 },
) {
  migrateWorks(s);
  const months = buildMonths(mode, method, km);
  const w = {
    id: s.nextWork++,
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
});

// Line a and route b joined at a shared end station, in either direction.
// Null when no end meets or a station would repeat.
export function join(a, b) {
  const A = { points: a.points, legs: legsOf(a) },
    B = { points: b.points, legs: legsOf(b) };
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
  return { points, legs: [...first.legs, ...second.legs] };
}

// Where a finished work can go: the line it was built for, or a new line and
// any open line of the same service and construction it extends.
export function targets(s, w) {
  if (w.line != null && s.lines.some((l) => l.id === w.line))
    return [w.line];
  const out = [null];
  for (const l of s.lines)
    if (
      l.mode === w.mode &&
      (w.mode < 2 || l.method === w.method) &&
      join(l, w)
    )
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
    s.lines.push(l);
  } else {
    l = s.lines.find((v) => v.id === target);
    const next = w.line === l.id ? w : join(l, w);
    Object.assign(l, {
      points: next.points,
      legs: next.legs,
      cost: (l.cost || 0) + w.cost,
    });
  }
  s.works.splice(k, 1);
  return l;
}
