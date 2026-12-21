// Line identity and route editing. Pure functions, so they are testable
// without a map or a page.
import { distance } from "./engine.mjs";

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
export function addStop({ points, legs }, p, k, leg) {
  const next = points.slice(),
    paths = legs.slice();
  next.splice(k, 0, p);
  if (k > 0 && distance(next[k - 1], p) < 150)
    return "Stops must be at least 150 m apart.";
  if (k < next.length - 1 && distance(p, next[k + 1]) < 150)
    return "Stops must be at least 150 m apart.";
  const made = [];
  if (k > 0) made.push(leg(next[k - 1], p));
  if (k < next.length - 1) made.push(leg(p, next[k + 1]));
  if (made.some((m) => !m)) return "No connected path to that stop.";
  // Inside the route, one old leg becomes two; at an end a leg is added.
  paths.splice(
    Math.max(0, k - 1),
    k > 0 && k < next.length - 1 ? 1 : 0,
    ...made,
  );
  return { points: next, legs: paths };
}

// Removes the stop at index k and joins its neighbours.
export function removeStop({ points, legs }, k, leg) {
  if (points.length <= 2) return "A line needs at least 2 stops.";
  const next = points.slice(),
    paths = legs.slice();
  next.splice(k, 1);
  if (k === 0) paths.splice(0, 1);
  else if (k === points.length - 1) paths.splice(k - 1, 1);
  else {
    if (distance(next[k - 1], next[k]) < 150)
      return "Stops must be at least 150 m apart.";
    const joined = leg(next[k - 1], next[k]);
    if (!joined) return "No connected path between the neighbouring stops.";
    paths.splice(k - 1, 2, joined);
  }
  return { points: next, legs: paths };
}

// What an edit costs: new track, platforms and vehicles. Shortening a line
// saves operating cost but refunds nothing already built.
export const editCost = (before, after) =>
  Math.max(0, after.cost - before.cost);
