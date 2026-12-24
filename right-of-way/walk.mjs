// Walking on real streets. Riders walk to a stop along the street network,
// not in a straight line, so a freeway, river or rail yard between a home and
// a stop makes the walk as long as the way round it. Interstates and their
// ramps (TIGER S1100 and S1630) can't be walked: walk.bin marks them, one bit
// per street piece in streets.bin's order (region.py roads()).
//
// The graph keeps street junctions only, with each piece's length along its
// bends, so it is small enough to copy into every forecast worker. A point
// joins the network at the junctions within `join` metres, in a straight
// line. Pure and DOM-free: the game, the worker and node tests share it.
//
// A stop serves the census cells whose centres are within its walk limit along
// the streets. The limit is the mode's radius (engine.mjs) times `detour`, the
// usual ratio of street to straight-line distance in a US city grid, so an
// open grid serves about as far as before and barriers cut it short.
export const walk = { detour: 1.3, join: 250, far: 600 };

// One bit per street piece: set means no walking on it.
export const blocked = (flags, k) =>
  !!flags && k >> 3 < flags.length && (flags[k >> 3] >> (k & 7)) & 1;

// Street junctions and the walkable pieces between them, in compressed rows:
// junction i's neighbours are to[off[i]..off[i+1]) at len metres.
export function walkGraph(buffer, flags = null) {
  const view = new DataView(buffer),
    junctions = view.getUint32(0, true),
    x = new Int32Array(junctions),
    y = new Int32Array(junctions),
    has = new Uint8Array(junctions),
    from = [],
    dest = [],
    size = [];
  for (let k = 4, piece = 0; k < buffer.byteLength; piece++) {
    const a = view.getUint32(k, true),
      b = view.getUint32(k + 4, true),
      n = view.getUint32(k + 8, true);
    let px = view.getInt32(k + 12, true),
      py = view.getInt32(k + 16, true),
      length = 0;
    x[a] = px;
    y[a] = py;
    has[a] = 1;
    k += 20;
    for (let j = 1; j < n; j++) {
      const dx = view.getInt8(k++),
        dy = view.getInt8(k++);
      length += Math.hypot(dx, dy);
      px += dx;
      py += dy;
    }
    x[b] = px;
    y[b] = py;
    has[b] = 1;
    if (a === b || blocked(flags, piece)) continue;
    from.push(a, b);
    dest.push(b, a);
    size.push(length, length);
  }
  const off = new Int32Array(junctions + 1);
  for (const a of from) off[a + 1]++;
  for (let i = 0; i < junctions; i++) off[i + 1] += off[i];
  const to = new Int32Array(dest.length),
    len = new Float32Array(dest.length),
    fill = off.slice(0, junctions);
  for (let e = 0; e < from.length; e++) {
    const at = fill[from[e]]++;
    to[at] = dest[e];
    len[at] = size[e];
  }
  // Junctions bucketed into 250 m cells, sorted so each cell is one run.
  const cells = [];
  for (let i = 0; i < junctions; i++)
    if (has[i] && off[i + 1] > off[i]) cells.push(i);
  const key = (i) => cellOf(x[i], y[i]);
  cells.sort((p, q) => key(p) - key(q));
  const order = Int32Array.from(cells),
    keys = Float64Array.from(cells, key);
  return { x, y, off, to, len, order, keys };
}

const CELL = 250;
const cellOf = (x, y) =>
  (Math.floor(x / CELL) + 4000) * 8192 + Math.floor(y / CELL) + 4000;

// First index in g.keys at or after k.
function lower(keys, k) {
  let lo = 0,
    hi = keys.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (keys[mid] < k) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// Junctions within r metres of p: visit(junction, straight metres).
export function around(g, [px, py], r, visit) {
  const r2 = r * r;
  for (let a = Math.floor((px - r) / CELL); a <= Math.floor((px + r) / CELL); a++) {
    const b0 = Math.floor((py - r) / CELL),
      b1 = Math.floor((py + r) / CELL),
      k0 = (a + 4000) * 8192 + b0 + 4000;
    for (let i = lower(g.keys, k0); i < g.keys.length; i++) {
      if (g.keys[i] > k0 + (b1 - b0)) break;
      const j = g.order[i],
        dx = g.x[j] - px,
        dy = g.y[j] - py,
        d2 = dx * dx + dy * dy;
      if (d2 <= r2) visit(j, Math.sqrt(d2));
    }
  }
}

// Where a point joins the streets: junctions within walk.join metres, or the
// nearest one within walk.far. Flat [junction, metres, ...]; empty off-grid.
export function join(g, p) {
  const out = [];
  around(g, p, walk.join, (j, d) => out.push(j, d));
  if (out.length) return out;
  let best = -1,
    dist = Infinity;
  around(g, p, walk.far, (j, d) => {
    if (d < dist) ((best = j), (dist = d));
  });
  return best < 0 ? out : [best, dist];
}

// Street metres from p to every junction within limit: a Map junction → metres.
export function spread(g, p, limit, crossings) {
  const seen = new Map(),
    heap = [];
  const push = (j, d) => {
    if (d > limit || d >= (seen.get(j) ?? Infinity)) return;
    seen.set(j, d);
    let k = heap.length;
    heap.push(null);
    while (k && heap[(k - 1) >> 1][0] > d) {
      heap[k] = heap[(k - 1) >> 1];
      k = (k - 1) >> 1;
    }
    heap[k] = [d, j];
  };
  const pop = () => {
    const top = heap[0],
      end = heap.pop();
    if (heap.length) {
      let k = 0;
      for (;;) {
        let c = k * 2 + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
        if (end[0] <= heap[c][0]) break;
        heap[k] = heap[c];
        k = c;
      }
      heap[k] = end;
    }
    return top;
  };
  const start = join(g, p);
  for (let i = 0; i < start.length; i += 2) push(start[i], start[i + 1]);
  // A paid platform link enters the street graph at its far junction.
  // Store coordinates rather than unstable vertex ids across data updates.
  for (const link of crossings || []) {
    const metres = crossingLength(p, link);
    around(g, link.to, 1, (j, d) => push(j, metres + d));
  }
  while (heap.length) {
    const [d, j] = pop();
    if (d > seen.get(j)) continue;
    for (let e = g.off[j]; e < g.off[j + 1]; e++) push(g.to[e], d + g.len[e]);
  }
  return seen;
}

// Each zone's way onto the streets, worked out once per graph and zone list.
const joins = new WeakMap();
function zoneJoin(g, zones, id) {
  let m = joins.get(g);
  if (!m) joins.set(g, (m = new WeakMap()));
  let list = m.get(zones);
  if (!list) m.set(zones, (list = new Array(zones.length)));
  return (list[id] ??= join(g, zones[id]));
}

// Census cells a stop at p serves on foot, with the street metres to each:
// visit(zone, metres) for every zone within limit, where candidates(p, r,
// visit) lists the zones within r metres in a straight line. A stop with no
// street near it falls back to straight lines. Cached by stop and limit, since
// stops rarely move and forecasts run many times a month.
const sheds = new WeakMap();
export function walkshed(g, zones, p, limit, candidates, visit, crossings) {
  let cache = sheds.get(g);
  if (!cache) sheds.set(g, (cache = new WeakMap()));
  let mine = cache.get(zones);
  if (!mine) cache.set(zones, (mine = new Map()));
  const key = p[0] + "," + p[1] + "," + limit +
    (crossings?.length ? "|" + JSON.stringify(crossings) : "");
  let list = mine.get(key);
  if (!list) {
    list = [];
    if (!crossings?.length && !join(g, p).length)
      candidates(p, limit / walk.detour, (id, d) => list.push(id, d));
    else {
      const reached = spread(g, p, limit, crossings);
      candidates(p, limit, (id) => {
        const z = zoneJoin(g, zones, id);
        let best = Infinity;
        for (let i = 0; i < z.length; i += 2) {
          const d = reached.get(z[i]);
          if (d !== undefined && d + z[i + 1] < best) best = d + z[i + 1];
        }
        if (best <= limit) list.push(id, best);
      });
    }
    if (mine.size > 20000) mine.clear();
    mine.set(key, list);
  }
  for (let i = 0; i < list.length; i += 2) visit(list[i], list[i + 1]);
}

// Approach distance includes ramps or stairs at both ends.
export function crossingLength(p, { to, kind }) {
  return Math.hypot(p[0] - to[0], p[1] - to[1]) + (kind === "bridge" ? 90 : 45);
}
