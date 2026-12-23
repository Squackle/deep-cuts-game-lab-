// Lines sharing track. A line can be moved onto another line's track
// between two of its stops, so both serve the same stations; a line drawn
// from one stop to the next stop of another line runs on that line's track;
// and track that another line already runs on is not paid for again. Pure,
// so node tests can run it.
import { distance, guideway, modes } from "./engine.mjs";
import { beside, curve } from "./curves.mjs";
import { unspike } from "./repair.mjs";

const same = (p, q) => distance(p, q) < 1;
const copy = (p) => [p[0], p[1]];
const gap = 150;

// Rail runs on any rail line's track; buses and BRT follow the same streets.
export const shares = (host, mode) => (mode >= 2 ? host >= 2 : host < 2);
// Track worth having already: rail on rail, a bus on a bus or BRT route, BRT
// only on BRT (a bus route has no busway).
const carries = (host, mode) => (mode >= 2 ? host >= 2 : host < 2 && host >= mode);

// A route's legs, straight where it has none that fit.
export function legsOf(r) {
  const n = r.points.length - 1;
  return r.legs?.length === n && r.legs.every((l) => l?.length > 1)
    ? r.legs
    : r.points.slice(1).map((p, j) => [r.points[j], p]);
}
// How leg i is built, as rail track ("road" on old regional saves is ground).
function built(r, i) {
  if (r.mode < 2) return undefined;
  const k = r.kinds?.[i] || r.method || "surface";
  return k === "road" ? "surface" : k;
}

// Another line's stops and track from its stop a to its stop b, in that order.
export function section(other, a, b) {
  const i = other.points.findIndex((p) => same(p, a)),
    j = other.points.findIndex((p) => same(p, b));
  if (i < 0 || j < 0 || i === j) return null;
  const legs = legsOf(other),
    lo = Math.min(i, j),
    hi = Math.max(i, j),
    out = {
      points: other.points.slice(lo, hi + 1).map(copy),
      legs: legs.slice(lo, hi).map((l) => l.map(copy)),
      kinds: legs.slice(lo, hi).map((_, k) => built(other, lo + k)),
    };
  if (i > j) {
    out.points.reverse();
    out.legs = out.legs.reverse().map((l) => l.reverse());
    out.kinds.reverse();
  }
  return out;
}

// What a stop left off the line weighs against new track, in metres.
const DROP = 1200;
// Each metre a kept stop adds by sending the line out of its way, weighed
// double: doubling back is what a reroute should never do.
const BACK = 2;

// Moves route r onto line other's track between two of other's stops, a and
// b, in whichever direction fits. r leaves one of its stops for the shared
// stretch and rejoins at a later one; its stops in between come off (they
// stay on the map). The stops are chosen for the least new track and the
// fewest stops lost, with no doubling back: a stop that would send the line
// past the shared stretch and back again is left off. Where r's stop is the
// shared station the track simply joins; where it is within 150 m, r's track
// runs on into the shared station instead; otherwise a new straight stretch
// (or a street path from leg(p, q), for buses) joins them, built like the
// line's own track beside it. The shared stretch
// may also carry the line on past either end.
// Returns { points, legs, kinds, shared, dropped, km } or a reason it can't.
export function reroute(r, other, a, b, leg = (p, q) => [p, q]) {
  if (!shares(other.mode, r.mode))
    return r.mode >= 2
      ? "Rail can only share rail track."
      : "Buses can only share bus or BRT routes.";
  const P = r.points,
    n = P.length;
  if (n < 2) return "A line needs at least 2 stops.";
  const ways = [section(other, a, b), section(other, b, a)];
  // Stop-to-stop length of r up to each stop, for how much longer a choice
  // makes the line: a loop out along the shared track and back is long.
  const cum = [0];
  for (let k = 1; k < n; k++) cum.push(cum[k - 1] + distance(P[k - 1], P[k]));
  if (!ways[0]) return "Tap two different stops on the same line.";
  const options = [];
  for (const S of ways) {
    const s0 = S.points[0],
      se = S.points.at(-1),
      onS = P.map((p) => S.points.some((q) => same(p, q))),
      span = S.points.reduce((t, p, k) => (k ? t + distance(S.points[k - 1], p) : 0), 0);
    const conn = (p, q) => (same(p, q) ? 0 : distance(p, q));
    for (let i = -1; i < n; i++) {
      // Kept head stops must not be on the shared stretch, but its first.
      if (i >= 0 && onS[i] && !same(P[i], s0)) break;
      const head =
        i < 0
          ? 0
          : conn(P[i], s0) +
            (i > 0 ? BACK * (distance(P[i - 1], P[i]) + conn(P[i], s0) - distance(P[i - 1], s0)) : 0);
      let lost = 0;
      for (let j = i + 1; j <= n; j++) {
        if (i < 0 && j === n) break;
        // Kept tail stops must not be on it, but its last.
        let clash = false;
        for (let k = j + (j < n && same(P[j], se) ? 1 : 0); k < n && !clash; k++)
          clash = onS[k];
        const tail =
          j === n
            ? 0
            : conn(se, P[j]) +
              (j < n - 1 ? BACK * (conn(se, P[j]) + distance(P[j], P[j + 1]) - distance(se, P[j + 1])) : 0);
        // Cutting off an end of the line loses its stops for good, so that
        // weighs more than skipping a few on the way.
        const end = i < 0 || j === n ? 10 : 1,
          longer =
            (i < 0 ? 0 : cum[i] + conn(P[i], s0)) +
            span +
            (j === n ? 0 : conn(se, P[j]) + cum[n - 1] - cum[j]) -
            cum[n - 1];
        if (!clash)
          options.push({ S, i, j, cost: head + tail + Math.max(0, longer) + end * DROP * lost });
        if (j < n && !onS[j]) lost++;
      }
    }
  }
  options.sort((x, y) => x.cost - y.cost);
  let why = "That route would pass a station twice. Tap other stops.";
  for (const o of options.slice(0, 12)) {
    const out = join(r, o.S, o.i, o.j, leg);
    if (typeof out !== "string") return out;
    why = out;
  }
  return why;
}

// Route r's stops 0..i, the shared stretch S, then r's stops j.. onward.
function join(r, S, head, tail, leg) {
  const P = r.points,
    n = P.length,
    L = legsOf(r),
    K = L.map((_, i) => built(r, i)),
    method = r.mode >= 2 ? built(r, n - 2) : undefined;
  const points = [],
    legs = [],
    kinds = [];
  const push = (p, l, k) => {
    if (points.length) {
      legs.push(l);
      kinds.push(k);
    }
    points.push(copy(p));
  };
  for (let i = 0; i <= head; i++) push(P[i], L[i - 1]?.map(copy), K[i - 1]);
  let fresh = 0;
  // Into the shared stretch.
  const s0 = S.points[0];
  if (points.length) {
    const h = points.at(-1);
    if (!same(h, s0)) {
      if (distance(h, s0) < gap) {
        // r's stop is beside the shared one: its track runs on into it.
        points.pop();
        if (points.length) {
          const l = legs.pop(),
            k = kinds.pop();
          push(s0, unspike([...l, copy(s0)]), k);
        } else push(s0);
      } else {
        const l = leg(h, s0);
        if (!l) return "No connected path to that stop.";
        fresh += track(l);
        // New track is built like the line's own track beside it.
        push(s0, l.map(copy), K[head - 1] ?? K[head] ?? method);
      }
    }
  } else push(s0);
  S.legs.forEach((l, i) => push(S.points[i + 1], l.map(copy), r.mode >= 2 ? S.kinds[i] : undefined));
  // Out of it and back onto r's own stops.
  if (tail < n) {
    const e = S.points.at(-1),
      t = P[tail];
    let from;
    if (same(e, t)) from = tail + 1;
    else if (distance(e, t) < gap) {
      // r's stop beside the shared one comes off; its track carries on.
      if (tail + 1 < n) push(P[tail + 1], unspike([copy(e), ...L[tail].slice(1).map(copy)]), K[tail]);
      from = tail + 2;
    } else {
      const l = leg(e, t);
      if (!l) return "No connected path back to the line.";
      fresh += track(l);
      push(t, l.map(copy), K[tail] ?? K[tail - 1] ?? method);
      from = tail + 1;
    }
    for (let i = from; i < n; i++) push(P[i], L[i - 1].map(copy), K[i - 1]);
  }
  if (points.length < 2) return "A line needs at least 2 stops.";
  for (let i = 0; i < points.length; i++)
    for (let j = i + 1; j < points.length; j++)
      if (same(points[i], points[j]))
        return "That route would pass a station twice. Tap other stops.";
  for (let i = 1; i < points.length; i++)
    if (distance(points[i - 1], points[i]) < gap)
      return "Stops must be at least 150 m apart.";
  for (let i = 0; i < legs.length; i++) {
    const l = legs[i];
    if (!l || l.length < 2 || !same(l[0], points[i]) || !same(l.at(-1), points[i + 1]))
      return "That route doesn't join up. Tap other stops.";
  }
  const kept = new Set(points.map(String)),
    dropped = P.filter((p) => !kept.has(String(p))).length;
  const out = { points, legs, shared: S.points.length, dropped, km: fresh / 1000 };
  if (r.mode >= 2) out.kinds = kinds.map((k) => k || method);
  return out;
}
const track = (l) => l.reduce((a, v, i) => (i ? a + distance(l[i - 1], v) : 0), 0);

// The track between two stops when another line already runs it, stop to
// stop: { leg, kind }, or null. Used when a line is drawn along another.
export function sharedLeg(lines, a, b, mode) {
  for (const l of lines) {
    if (!shares(l.mode, mode) || !l.points?.length) continue;
    const i = l.points.findIndex((p) => same(p, a)),
      j = l.points.findIndex((p) => same(p, b));
    if (i < 0 || j < 0 || Math.abs(i - j) !== 1) continue;
    const g = legsOf(l)[Math.min(i, j)].map(copy);
    return { leg: i < j ? g : g.reverse(), kind: built(l, Math.min(i, j)) };
  }
  return null;
}

// Rail lines run over one shared network of track (Logan, Dec 23 2026: lines
// are the stations you tap; each finds the best path over the track already
// built and only builds what's missing). The track between two stations over
// every rail line's track, through other lines' stations where they meet:
// { leg, kind } (kind: how most of it is built), or null when there's no path
// or it runs over 1.6 times the straight distance. Two lines meet where a
// stop or a bend of one is within 1 m of the other's.
function network(lines) {
  const id = new Map(),
    pts = [],
    edges = [];
  const node = (p) => {
    const k = Math.round(p[0]) + "," + Math.round(p[1]);
    if (!id.has(k)) {
      id.set(k, pts.length);
      pts.push([p[0], p[1]]);
      edges.push([]);
    }
    return id.get(k);
  };
  for (const l of lines) {
    if (l.mode < 2 || !(l.points?.length > 1)) continue;
    legsOf(l).forEach((leg, i) => {
      const kind = built(l, i);
      for (let j = 1; j < leg.length; j++) {
        const a = node(leg[j - 1]),
          b = node(leg[j]),
          w = distance(leg[j - 1], leg[j]);
        if (a === b) continue;
        edges[a].push([b, w, kind]);
        edges[b].push([a, w, kind]);
      }
    });
  }
  return { id, pts, edges };
}
export function networkLeg(lines, a, b, mode) {
  if (mode < 2) return null;
  const g = network(lines.filter((l) => l.mode >= 2)),
    key = (p) => Math.round(p[0]) + "," + Math.round(p[1]),
    s = g.id.get(key(a)),
    e = g.id.get(key(b));
  if (s == null || e == null || s === e) return null;
  const limit = 1.6 * distance(a, b) + 200,
    dist = new Map([[s, 0]]),
    prev = new Map(),
    heap = [[0, s]];
  while (heap.length) {
    let m = 0;
    for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[m][0]) m = i;
    const [d, u] = heap.splice(m, 1)[0];
    if (d > (dist.get(u) ?? Infinity) || d > limit) continue;
    if (u === e) break;
    for (const [v, w, kind] of g.edges[u]) {
      const nd = d + w;
      if (nd < (dist.get(v) ?? Infinity)) dist.set(v, nd), prev.set(v, [u, kind, w]), heap.push([nd, v]);
    }
  }
  if (!prev.has(e) || dist.get(e) > limit) return null;
  const leg = [copy(b)],
    by = {};
  for (let v = e; v !== s; ) {
    const [u, kind, w] = prev.get(v);
    by[kind] = (by[kind] || 0) + w;
    leg.push(copy(g.pts[u]));
    v = u;
  }
  leg.reverse();
  leg[0] = copy(a);
  const kind = Object.entries(by).sort((x, y) => y[1] - x[1])[0][0];
  return { leg, kind };
}

// What a route's track costs that isn't built yet. own: the line's present
// track when it is being edited; others: lines already open. Track within
// 15 m of a line that can carry this one is already there. Returns
// { off: km of new track, borrowed: km run on other lines' track, saved: $M
// of that borrowed track }.
export function sharing(route, own, others) {
  const mode = route.mode,
    hosts = others.filter((l) => carries(l.mode, mode) && l.points?.length > 1),
    mine = own ? beside([own]) : null,
    all = beside([...(own ? [own] : []), ...hosts.map(path)]),
    rate = (k) => modes[mode][2] + (mode < 2 ? 0 : (guideway[k] ?? 0));
  let off = 0,
    borrowed = 0,
    saved = 0;
  legsOf(route).forEach((l, i) => {
    const way = curve(l, mode),
      whole = mine ? mine(way) : track(way) / 1000,
      fresh = all(way),
      b = Math.max(0, whole - fresh);
    off += fresh;
    borrowed += b;
    saved += b * rate(built(route, i));
  });
  return { off, borrowed, saved };
}
// A line's track as one path.
export function path(l) {
  const legs = legsOf(l);
  const out = [];
  legs.forEach((g, i) => {
    const c = curve(g, l.mode);
    for (let j = i ? 1 : 0; j < c.length; j++) out.push(c[j]);
  });
  return out;
}
