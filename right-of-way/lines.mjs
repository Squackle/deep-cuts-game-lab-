// Line identity and route editing. Pure functions, so they are testable
// without a map or a page.
import { distance } from "./engine.mjs";
import { curve } from "./curves.mjs";
import { unspike } from "./repair.mjs";

// Routes may carry kinds: how each leg is built (depth.mjs). Edits keep them
// in step with the legs; a new end leg takes the route's chosen method.
const length = (leg) =>
  (leg || []).reduce((a, v, i) => (i ? a + distance(leg[i - 1], v) : 0), 0);
// The kind a leg keeps when the stop between two legs goes: the longer one's.
const longer = (kinds, legs, k) =>
  length(legs[k - 1]) >= length(legs[k]) ? kinds[k - 1] : kinds[k];

// The first six match the colours older saves were drawn with.
export const palette = [
  "#ed5027",
  "#2365cf",
  "#008268",
  "#b83693",
  "#784ccc",
  "#d28700",
  "#0b8fb3",
  "#c8283f",
  "#5a8a00",
  "#8a5a2b",
  "#e0609a",
  "#3c4aa8",
];

// A colour no open line uses. Past the palette, hues step by the golden
// angle so neighbours stay apart.
export function nextColor(lines) {
  const used = new Set(lines.map((l) => l.color));
  const free = palette.find((c) => !used.has(c));
  if (free) return free;
  for (let n = lines.length; ; n++) {
    const c = "hsl(" + Math.round((n * 137.508) % 360) + " 62% 42%)";
    if (!used.has(c)) return c;
  }
}

// Gives every line a fixed number and colour. Lines from older saves keep
// the number and colour they were shown with.
export function migrate(s) {
  let top = 0;
  s.lines.forEach((l, i) => {
    if (!Number.isInteger(l.id)) l.id = i + 1;
    // Lines 1 to 6 keep the colour they were drawn with; later ones, which
    // used to repeat those, get a free colour.
    if (!/^(#[0-9a-f]{6}|hsl\(\d{1,3} \d{1,3}% \d{1,3}%\))$/.test(l.color))
      l.color = i < 6 ? palette[i] : nextColor(s.lines.slice(0, i));
    top = Math.max(top, l.id);
  });
  s.nextLine = Math.max(s.nextLine || 1, top + 1);
  return s;
}

// Numbers and colours a new line; later retirements never change them.
export function create(s, draft) {
  migrate(s);
  return { ...draft, id: s.nextLine++, color: nextColor(s.lines) };
}

// Where a new stop adds the least length: before the first stop, between two
// stops, or after the last one.
export function insertion(points, p) {
  if (!points.length) return 0;
  let best = 0,
    added = distance(p, points[0]);
  for (let i = 1; i < points.length; i++) {
    const extra =
      distance(points[i - 1], p) +
      distance(p, points[i]) -
      distance(points[i - 1], points[i]);
    if (extra < added) {
      added = extra;
      best = i;
    }
  }
  if (distance(points.at(-1), p) < added) best = points.length;
  return best;
}

// Adds stop p at index k of a route. leg(a, b) returns the path from a to b,
// or null when none exists. Returns the new { points, legs }, or a reason.
// With split, a stop inside the route cuts the leg it sits on at its nearest
// stretch, so drawn bends either side stay.
export function addStop({ points, legs, kinds, method }, p, k, leg, split = false) {
  const next = points.slice(),
    paths = legs.slice(),
    built = Array.isArray(kinds) ? kinds.slice() : null;
  next.splice(k, 0, p);
  if (k > 0 && distance(next[k - 1], p) < 150)
    return "Stops must be at least 150 m apart.";
  if (k < next.length - 1 && distance(p, next[k + 1]) < 150)
    return "Stops must be at least 150 m apart.";
  const made = [];
  if (split && k > 0 && k < next.length - 1 && legs[k - 1])
    made.push(...splitLeg(legs[k - 1], p));
  else {
    if (k > 0) made.push(leg(next[k - 1], p));
    if (k < next.length - 1) made.push(leg(p, next[k + 1]));
  }
  if (made.some((m) => !m)) return "No connected path to that stop.";
  // Inside the route, one old leg becomes two; at an end a leg is added.
  const inner = k > 0 && k < next.length - 1;
  paths.splice(Math.max(0, k - 1), inner ? 1 : 0, ...made);
  if (!built) return { points: next, legs: paths };
  // A stop inside a leg splits it, both halves built as it was.
  built.splice(
    Math.max(0, k - 1),
    inner ? 1 : 0,
    ...made.map(() => (inner ? (kinds[k - 1] ?? method) : method)),
  );
  return { points: next, legs: paths, kinds: built };
}

// Removes the stop at index k and joins its neighbours. With keep, the two
// legs either side join along the track already there (a drawn tunnel keeps
// its bends); otherwise leg() finds a new path.
export function removeStop({ points, legs, kinds }, k, leg, keep = false) {
  if (points.length <= 2) return "A line needs at least 2 stops.";
  const next = points.slice(),
    paths = legs.slice(),
    built = Array.isArray(kinds) ? kinds.slice() : null;
  next.splice(k, 1);
  if (k === 0) (paths.splice(0, 1), built?.splice(0, 1));
  else if (k === points.length - 1)
    (paths.splice(k - 1, 1), built?.splice(k - 1, 1));
  else {
    if (distance(next[k - 1], next[k]) < 150)
      return "Stops must be at least 150 m apart.";
    // Where the track ran into the station and straight back out, the joined
    // leg skips that spur instead of keeping it as a bend.
    const joined = keep
      ? unspike(legs[k - 1].concat(legs[k].slice(1)))
      : leg(next[k - 1], next[k]);
    if (!joined) return "No connected path between the neighbouring stops.";
    paths.splice(k - 1, 2, joined);
    built?.splice(k - 1, 2, longer(kinds, legs, k));
  }
  return built
    ? { points: next, legs: paths, kinds: built }
    : { points: next, legs: paths };
}

// A route with the station at p taken out. Trains keep running on the track
// that is there, so the legs either side simply join. Returns the route
// unchanged when it doesn't stop at p; it may be left with fewer than 2 stops.
export function withoutStation({ points, legs, kinds }, p) {
  const k = points.findIndex((q) => distance(q, p) < 1);
  const paths =
    legs?.length === points.length - 1
      ? legs
      : points.slice(1).map((q, j) => [points[j], q]);
  const built = Array.isArray(kinds) ? kinds.slice() : null;
  if (k < 0) return built ? { points, legs: paths, kinds: built } : { points, legs: paths };
  const next = points.slice(),
    out = paths.slice();
  next.splice(k, 1);
  if (k === 0) (out.splice(0, 1), built?.splice(0, 1));
  else if (k === points.length - 1)
    (out.splice(k - 1, 1), built?.splice(k - 1, 1));
  else {
    out.splice(k - 1, 2, unspike(paths[k - 1].concat(paths[k].slice(1))));
    built?.splice(k - 1, 2, longer(kinds, paths, k));
  }
  const r = { points: next, legs: next.length > 1 ? out : [] };
  if (built) r.kinds = next.length > 1 ? built : [];
  return r;
}

// A leg drawn from a, through the waypoints, to b.
export const drawn = (a, via, b) => [
  a,
  ...(via || []).map((v) => (v.length > 2 ? [v[0], v[1]] : v)),
  b,
];

// Road paths that meet end to end, as one path.
export const joined = (parts) =>
  parts.reduce((a, b) => a.concat(b.slice(1)), [parts[0][0]]);

// A route's track as one path: the stations joined through each leg's bends,
// rounded into curves on rail (curves.mjs).
export function track({ points, legs, mode }) {
  if (
    !legs?.length ||
    legs.length !== points.length - 1 ||
    !legs.every((l) => l?.length > 1)
  )
    return points.slice();
  return joined(legs.map((l) => curve(l, mode)));
}

// Cuts a leg at p, a new stop beside it: up to the nearest stretch, then on
// from it.
export function splitLeg(leg, p) {
  let best = 0,
    gap = Infinity;
  for (let j = 1; j < leg.length; j++) {
    const a = leg[j - 1],
      b = leg[j],
      x = b[0] - a[0],
      y = b[1] - a[1],
      t = Math.min(
        1,
        Math.max(
          0,
          ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1),
        ),
      ),
      g = Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y);
    if (g < gap) ((gap = g), (best = j));
  }
  return [
    [...leg.slice(0, best), p],
    [p, ...leg.slice(best)],
  ];
}

// What an edit costs: new track, platforms and vehicles. Shortening a line
// saves operating cost but refunds nothing already built.
export const editCost = (before, after) =>
  Math.max(0, after.cost - before.cost);
