import { roadConflict, roadZone } from "./airports.mjs";
import { tile } from "./engine.mjs";
// Endpoints share TIGER node IDs. Crossing geometry alone does not create a junction.
// Every point along a street is a node (so a stop can snap anywhere on it),
// but only junctions keep an edge list: a point inside a street piece has the
// next and previous point as its neighbours, in that order, as the old
// per-node lists had them. Ids, routes and their order are unchanged; a big
// map (the Northeast has 10.7M points, 1.6M junctions) keeps 13 bytes a point
// instead of about 28, and the file itself is let go once read.
export function streets(buffer, restricted = null) {
  let view = new DataView(buffer);
  const read = (i) => view.getUint32(i, true);
  const junctions = read(0);
  let total = junctions,
    pieces = 0,
    jcount = 0;
  for (let k = 4; k < buffer.byteLength;) {
    const n = read(k + 8);
    total += n - 2;
    pieces++;
    jcount += 2;
    k += 20 + (n - 1) * 2;
  }
  const x = new Int32Array(total),
    y = new Int32Array(total);
  // Junction edge lists (head insert, as before), only for edges leaving a junction.
  const head = new Int32Array(junctions).fill(-1),
    next = new Int32Array(jcount),
    dest = new Int32Array(jcount);
  // Points inside a piece: bit 1 first in its piece, bit 2 last. The piece's
  // own ends sit in first/startJ/endJ (one entry a piece with inside points).
  // The TIGER walking mask marks S1100 and S1630. These are legal
  // graph edges for vehicles but never stop locations on their own.
  const fastEdges = restricted && new Uint8Array(jcount);
  const flags = new Uint8Array(total),
    first = new Int32Array(pieces),
    startJ = new Int32Array(pieces),
    endJ = new Int32Array(pieces),
    owner = new Int32Array(total - junctions);
  let offset = 0,
    index = junctions,
    inner = 0;
  let segment = 0, fast = false;
  function add(a, b) {
    if (fast) flags[a] |= 4;
    else flags[a] |= 8;
    if (a >= junctions) return;
    if (fastEdges) fastEdges[offset] = +fast;
    dest[offset] = b;
    next[offset] = head[a];
    head[a] = offset++;
  }
  for (let k = 4; k < buffer.byteLength;) {
    fast = !!(restricted?.[segment >> 3] & (1 << (segment & 7)));
    segment++;
    let a = read(k);
    const end = read(k + 4),
      n = read(k + 8);
    x[a] = view.getInt32(k + 12, true);
    y[a] = view.getInt32(k + 16, true);
    k += 20;
    if (n > 2) {
      first[inner] = index;
      startJ[inner] = a;
      endJ[inner++] = end;
      flags[index] |= 1;
      flags[index + n - 3] |= 2;
      owner[index - junctions] = owner[index + n - 3 - junctions] = inner - 1;
    }
    for (let j = 1; j < n; j++) {
      const b = j === n - 1 ? end : index++;
      x[b] = x[a] + view.getInt8(k++);
      y[b] = y[a] + view.getInt8(k++);
      add(a, b);
      add(b, a);
      a = b;
    }
  }
  view = null;
  // The piece holding an inside point at either end of its piece.
  const pieceOf = (i) => owner[i - junctions];
  // Calls fn with each neighbour of i, in the old edge-list order.
  function around(i, fn) {
    if (i < junctions) {
      for (let e = head[i]; e >= 0; e = next[e]) fn(dest[e]);
      return;
    }
    const f = flags[i] & 3;
    const p = f ? pieceOf(i) : -1;
    fn(f & 2 ? endJ[p] : i + 1);
    fn(f & 1 ? startJ[p] : i - 1);
  }
  const point = (i) => [x[i], y[i]];
  // Junctions bucketed in 256 m cells (built the first time it is needed),
  // so snap and near look at the few cells around a point instead of every
  // junction in the region (that took ~5 ms a call).
  const G = 256,
    cellKey = (i, j) => (i + 4000) * 8000 + (j + 4000);
  let cells = null,
    order = null;
  function grid() {
    const keys = new Float64Array(total),
      count = new Map();
    for (let i = 0; i < total; i++) {
      const k = cellKey(Math.floor(x[i] / G), Math.floor(y[i] / G));
      keys[i] = k;
      count.set(k, (count.get(k) || 0) + 1);
    }
    cells = new Map();
    let at = 0;
    for (const [k, n] of count) cells.set(k, [at, 0]), (at += n);
    order = new Int32Array(total);
    for (let i = 0; i < total; i++) {
      const c = cells.get(keys[i]);
      order[c[0] + c[1]++] = i;
    }
  }
  function each(a, b, reach, fn) {
    if (!cells) grid();
    for (let i = Math.floor((a - reach) / G); i <= Math.floor((a + reach) / G); i++)
      for (let j = Math.floor((b - reach) / G); j <= Math.floor((b + reach) / G); j++) {
        const c = cells.get(cellKey(i, j));
        if (c) for (let k = c[0]; k < c[0] + c[1]; k++) fn(order[k]);
      }
  }
  const canStop = i => i >= 0 && !(flags[i] & 4 && !(flags[i] & 8));
  function snap([a, b], limit = 160, owned = null, stop = false, accept = null) {
    let best = -1,
      dist = limit * limit;
    each(a, b, limit, (i) => {
      if (stop && !canStop(i)) return;
      const dx = x[i] - a;
      if (dx * dx > dist) return;
      const d = dx * dx + (y[i] - b) ** 2;
      if (d <= dist && (!owned || owned.includes(tile(point(i)))) && (!accept || accept(point(i), i))) {
        best = i;
        dist = d;
      }
    });
    return best;
  }
  // The street piece [a, b] nearest p within limit metres, or null. Points
  // along a street sit at most 128 m apart, so ends that far out still count.
  function near([a, b], limit = 120) {
    let best = null,
      dist = limit;
    const reach = limit + 128;
    each(a, b, reach, (i) => {
      around(i, (j) => {
        const dx = x[j] - x[i],
          dy = y[j] - y[i],
          t = Math.max(
            0,
            Math.min(1, ((a - x[i]) * dx + (b - y[i]) * dy) / (dx * dx + dy * dy || 1)),
          ),
          d = Math.hypot(a - x[i] - t * dx, b - y[i] - t * dy);
        if (d < dist && (dx || dy)) {
          dist = d;
          best = [point(i), point(j)];
        }
      });
    });
    return best;
  }
  // A* with a binary min-heap. Disconnected components must never fall back to a chord.
  // Search buffers are made once and reused: a junction's length counts only
  // when its stamp is this search's, so no route clears or allocates them
  // (allocating them per route cost ~20 ms and stalled frames).
  let lengths = null,
    parent = null,
    stamps = null,
    search = 0;
  function route(start, end, owned, policy = "") {
    // Cost in equivalent street metres. A* uses a lower bound even on
    // express runs. Unspecified policy preserves the distance-only router.
    const weight = !policy || policy === "manual" ? 1 : policy === "local" ? 8 :
      policy === "express" ? 0.2 : 26 / 80;
    if (start < 0 || end < 0) return null;
    if (!lengths) {
      lengths = new Float64Array(total);
      parent = new Int32Array(total);
      stamps = new Uint32Array(total);
    }
    if (++search === 0xffffffff) (stamps.fill(0), (search = 1));
    const now = search,
      length = {
        get: (i) => (stamps[i] === now ? lengths[i] : Infinity),
        set: (i, v) => ((stamps[i] = now), (lengths[i] = v)),
      };
    const heap = [];
    const dist = (a, b) => Math.hypot(x[a] - x[b], y[a] - y[b]);
    function push(i, cost) {
      let k = heap.length;
      while (k && heap[(k - 1) >> 1][0] > cost) {
        heap[k] = heap[(k - 1) >> 1];
        k = (k - 1) >> 1;
      }
      heap[k] = [cost, i, length.get(i)];
    }
    function pop() {
      const result = heap[0],
        end = heap.pop();
      if (heap.length) {
        let k = 0;
        while (k * 2 + 1 < heap.length) {
          let j = k * 2 + 1;
          if (j + 1 < heap.length && heap[j + 1][0] < heap[j][0]) j++;
          if (end[0] <= heap[j][0]) break;
          heap[k] = heap[j];
          k = j;
        }
        heap[k] = end;
      }
      return result;
    }
    length.set(start, 0);
    push(start, 0);
    while (heap.length) {
      const [, a, cost] = pop();
      if (cost > length.get(a)) continue;
      if (a === end) {
        const path = [point(a)];
        let motorway = 0;
        for (let b = a; b !== start; b = parent[b]) {
          if (flags[b] & 16) motorway += dist(b, parent[b]);
          path.push(point(parent[b]));
        }
        if (policy && motorway) path.highway = motorway / 1000;
        return path.reverse();
      }
      // Neighbours as the old edge lists gave them: a junction's list, or the
      // next then the previous point along the piece.
      let e = a < junctions ? head[a] : -1,
        side = a < junctions ? 2 : 0;
      const f = side ? 0 : flags[a] & 3,
        p = f ? pieceOf(a) : -1;
      const zone = policy && roadZone(x[a], y[a]);
      while (side < 2 || e >= 0) {
        const hwy = side < 2 ? flags[a] & 4 : fastEdges?.[e];
        let b;
        if (side === 0) (b = f & 2 ? endJ[p] : a + 1), (side = 1);
        else if (side === 1) (b = f & 1 ? startJ[p] : a - 1), (side = 3);
        else (b = dest[e]), (e = next[e]);
        const d = cost + dist(a, b) * (hwy ? weight : 1);
        if (d >= (stamps[b] === now ? lengths[b] : Infinity) || (owned && !owned.includes(tile(point(b))))) continue;
        // Policies are used by road services. Unweighted searches also
        // serve cut-and-cover rail, which may pass under an airport.
        if (zone && roadConflict(point(a), point(b), zone)) continue;
        stamps[b] = now;
        lengths[b] = d;
        parent[b] = a;
        flags[b] = (flags[b] & ~16) | (hwy ? 16 : 0);
        push(b, d + dist(b, end) * Math.min(1, weight));
      }
    }
    return null;
  }
  // Airport loops can be disconnected or cut off by an apron. Only
  // search the local graph on a terminal tap, never during rendering.
  function accessStop(center, reach, owned, eligible) {
    const isolated = new Set();
    function connected(p, start) {
      if (isolated.has(start) || !eligible(p)) return false;
      const seen = new Set([start]);
      for (const a of seen) {
        if (Math.hypot(x[a]-center[0], y[a]-center[1]) > reach * 2) return true;
        around(a, b => {
          if (!seen.has(b) && !roadConflict(point(a), point(b))) seen.add(b);
        });
      }
      for (const id of seen) isolated.add(id);
      return false;
    }
    return snap(center, reach, owned, true, connected);
  }
  return { snap, point, route, near, canStop, accessStop };
}
