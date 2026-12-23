import { tile } from "./engine.mjs";
// Endpoints share TIGER node IDs. Crossing geometry alone does not create a junction.
export function streets(buffer) {
  const view = new DataView(buffer);
  const read = (i) => view.getUint32(i, true);
  const junctions = read(0);
  let total = junctions,
    count = 0;
  for (let k = 4; k < buffer.byteLength;) {
    const n = read(k + 8);
    total += n - 2;
    count += n - 1;
    k += 20 + (n - 1) * 2;
  }
  const x = new Int32Array(total),
    y = new Int32Array(total);
  const head = new Int32Array(total).fill(-1),
    next = new Int32Array(count * 2),
    dest = new Int32Array(count * 2);
  let offset = 0,
    index = junctions;
  function add(a, b) {
    dest[offset] = b;
    next[offset] = head[a];
    head[a] = offset++;
  }
  for (let k = 4; k < buffer.byteLength;) {
    let a = read(k);
    const end = read(k + 4),
      n = read(k + 8);
    x[a] = view.getInt32(k + 12, true);
    y[a] = view.getInt32(k + 16, true);
    k += 20;
    for (let j = 1; j < n; j++) {
      const b = j === n - 1 ? end : index++;
      x[b] = x[a] + view.getInt8(k++);
      y[b] = y[a] + view.getInt8(k++);
      add(a, b);
      add(b, a);
      a = b;
    }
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
  function snap([a, b], limit = 160, owned = null) {
    let best = -1,
      dist = limit * limit;
    each(a, b, limit, (i) => {
      const dx = x[i] - a;
      if (dx * dx > dist) return;
      const d = dx * dx + (y[i] - b) ** 2;
      if (d <= dist && (!owned || owned.includes(tile(point(i))))) {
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
      for (let e = head[i]; e >= 0; e = next[e]) {
        const j = dest[e];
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
      }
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
  function route(start, end, owned) {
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
        for (let b = a; b !== start;) path.push(point((b = parent[b])));
        return path.reverse();
      }
      for (let e = head[a]; e >= 0; e = next[e]) {
        const b = dest[e],
          d = cost + dist(a, b);
        if (d >= length.get(b) || (owned && !owned.includes(tile(point(b)))))
          continue;
        length.set(b, d);
        parent[b] = a;
        push(b, d + dist(b, end));
      }
    }
    return null;
  }
  return { snap, point, route, near };
}
