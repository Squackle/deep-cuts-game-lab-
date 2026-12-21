// Real rail lines (OpenStreetMap, built by rails.py) as a graph, so rail
// bends can snap onto them and a route can follow the track between taps.
// Pure: no DOM. rails.json is { freight|passenger: { cell: [[x, y, ...]] } }.
const CELL = 500;

export function railGraph(data) {
  const xs = [],
    ys = [],
    edges = [],
    at = new Map();
  const node = (x, y) => {
    const k = x + "," + y;
    let i = at.get(k);
    if (i === undefined) {
      i = xs.length;
      at.set(k, i);
      xs.push(x);
      ys.push(y);
      edges.push([]);
    }
    return i;
  };
  const segs = [];
  const link = (a, b) => {
    if (a === b) return;
    const len = Math.hypot(xs[a] - xs[b], ys[a] - ys[b]);
    edges[a].push(b, len);
    edges[b].push(a, len);
    segs.push(a, b);
  };
  const ends = [];
  for (const groups of Object.values(data || {}))
    for (const lines of Object.values(groups))
      for (const line of lines) {
        let prev = node(line[0], line[1]);
        ends.push(prev);
        for (let i = 2; i < line.length; i += 2) {
          const next = node(line[i], line[i + 1]);
          link(prev, next);
          prev = next;
        }
        ends.push(prev);
      }
  const grid = new Map();
  const index = (s) => {
    const a = segs[s],
      b = segs[s + 1];
    for (
      let i = Math.floor(Math.min(xs[a], xs[b]) / CELL);
      i <= Math.floor(Math.max(xs[a], xs[b]) / CELL);
      i++
    )
      for (
        let j = Math.floor(Math.min(ys[a], ys[b]) / CELL);
        j <= Math.floor(Math.max(ys[a], ys[b]) / CELL);
        j++
      ) {
        const k = i * 100003 + j;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(s);
      }
  };
  for (let s = 0; s < segs.length; s += 2) index(s);
  const g = { xs, ys, edges, segs, grid };
  // A line end within 100 m of another line joins it there: branches drawn
  // up to its side, and gaps left where a parallel track was dropped.
  for (const e of ends) {
    if (edges[e].length > 2) continue;
    const hit = nearest(g, [xs[e], ys[e]], 100, e);
    if (!hit || hit.d < 0.5) continue;
    const a = segs[hit.s],
      b = segs[hit.s + 1];
    const m = node(...hit.p);
    if (m !== a && m !== b) {
      for (const [u, v] of [
        [a, b],
        [b, a],
      ]) {
        const list = edges[u];
        for (let i = 0; i < list.length; i += 2)
          if (list[i] === v) {
            list[i] = m;
            list[i + 1] = Math.hypot(xs[u] - xs[m], ys[u] - ys[m]);
            break;
          }
        edges[m].push(u, Math.hypot(xs[u] - xs[m], ys[u] - ys[m]));
      }
      segs[hit.s + 1] = m;
      segs.push(m, b);
      index(segs.length - 2);
    }
    link(e, m);
    index(segs.length - 2);
  }
  return g;
}

// The closest point on any rail line within reach of p.
export function nearest(g, p, reach, skip = -1) {
  if (!g) return null;
  const { xs, ys, segs, grid } = g;
  let best = null;
  const seen = new Set();
  for (
    let i = Math.floor((p[0] - reach) / CELL);
    i <= Math.floor((p[0] + reach) / CELL);
    i++
  )
    for (
      let j = Math.floor((p[1] - reach) / CELL);
      j <= Math.floor((p[1] + reach) / CELL);
      j++
    )
      for (const s of grid.get(i * 100003 + j) || []) {
        if (seen.has(s)) continue;
        seen.add(s);
        const a = segs[s],
          b = segs[s + 1];
        if (a === skip || b === skip) continue;
        const ax = xs[a],
          ay = ys[a],
          dx = xs[b] - ax,
          dy = ys[b] - ay,
          l2 = dx * dx + dy * dy,
          t = l2
            ? Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / l2))
            : 0,
          q = [Math.round(ax + t * dx), Math.round(ay + t * dy)],
          d = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (d <= reach && (!best || d < best.d)) best = { p: q, d, s };
      }
  return best;
}

// Points along the real track from a to b, both within reach of it, with a
// and b themselves left out. Null when no track joins them without a long
// detour, so the caller falls back to a straight leg.
export function follow(g, a, b, reach = 0) {
  const from = nearest(g, a, Math.max(reach, 2)),
    to = nearest(g, b, Math.max(reach, 2));
  if (!from || !to) return null;
  const { xs, ys, edges, segs } = g;
  const straight = Math.hypot(to.p[0] - from.p[0], to.p[1] - from.p[1]);
  const extra = (pts) =>
    [
      from.d > 1 ? from.p : null,
      ...pts,
      to.d > 1 ? to.p : null,
    ].filter(Boolean);
  if (from.s === to.s) return extra([]);
  const limit = straight * 2.5 + 2000;
  // Dijkstra from the two ends of a's segment to the ends of b's.
  const dist = new Map(),
    prev = new Map(),
    heap = [];
  const push = (n, v, from) => {
    if (v > limit || (dist.has(n) && dist.get(n) <= v)) return;
    dist.set(n, v);
    prev.set(n, from);
    heap.push([v, n]);
    let i = heap.length - 1;
    while (i) {
      const up = (i - 1) >> 1;
      if (heap[up][0] <= heap[i][0]) break;
      [heap[up], heap[i]] = [heap[i], heap[up]];
      i = up;
    }
  };
  const pop = () => {
    const top = heap[0],
      last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1,
          r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  const gap = (n, p) => Math.hypot(xs[n] - p[0], ys[n] - p[1]);
  for (const n of [segs[from.s], segs[from.s + 1]]) push(n, gap(n, from.p), -1);
  const goal = new Map(
    [segs[to.s], segs[to.s + 1]].map((n) => [n, gap(n, to.p)]),
  );
  let best = Infinity,
    end = -1;
  while (heap.length) {
    const [v, n] = pop();
    if (v > dist.get(n) || v >= best) continue;
    if (goal.has(n) && v + goal.get(n) < best) {
      best = v + goal.get(n);
      end = n;
    }
    const list = edges[n];
    for (let i = 0; i < list.length; i += 2) push(list[i], v + list[i + 1], n);
  }
  if (end < 0) return null;
  const pts = [];
  for (let n = end; n >= 0; n = prev.get(n)) pts.push([xs[n], ys[n]]);
  pts.reverse();
  // Drop route points that sit on the snapped ends themselves.
  const same = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1;
  if (same(pts[0], from.p)) pts.shift();
  if (pts.length && same(pts.at(-1), to.p)) pts.pop();
  return extra(pts);
}
