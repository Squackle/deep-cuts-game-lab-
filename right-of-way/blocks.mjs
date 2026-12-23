// City blocks: the land between streets, found by painting the streets (with
// their width) onto a fine grid and filling the space a point sits in. Every
// development fits inside a block and lines up with its own streets, so no
// building covers a street (Logan, Dec 23 2026). Pure, no imports.
//
// segments: [x1, y1, x2, y2, half width] in metres; half width is half the
// street's right of way: a local street ~15 m kerb line to kerb line plus
// sidewalks, a main road ~28 m, a highway ~60 m.
export const width = { road: 7.5, main: 14, hwy: 30 };
const CELL = 3;

// A grid over box [x0, y0, x1, y1] with the streets painted in (1).
export function paint(segments, box, cell = CELL) {
  const [x0, y0, x1, y1] = box,
    w = Math.max(1, Math.ceil((x1 - x0) / cell)),
    h = Math.max(1, Math.ceil((y1 - y0) / cell)),
    street = new Uint8Array(w * h);
  // Painted a cell wider than the street, so lot corners (cell corners) and
  // the simplified outline stay off the right of way.
  for (const [ax, ay, bx, by, half] of segments) {
    const hw = half + cell,
      i0 = Math.max(0, Math.floor((Math.min(ax, bx) - hw - x0) / cell)),
      i1 = Math.min(w - 1, Math.floor((Math.max(ax, bx) + hw - x0) / cell)),
      j0 = Math.max(0, Math.floor((Math.min(ay, by) - hw - y0) / cell)),
      j1 = Math.min(h - 1, Math.floor((Math.max(ay, by) + hw - y0) / cell)),
      dx = bx - ax,
      dy = by - ay,
      len = dx * dx + dy * dy || 1;
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const px = x0 + (i + 0.5) * cell,
          py = y0 + (j + 0.5) * cell,
          t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)),
          ex = px - ax - t * dx,
          ey = py - ay - t * dy;
        if (ex * ex + ey * ey < hw * hw) street[j * w + i] = 1;
      }
  }
  return { x0, y0, w, h, cell, street };
}

// Cells reachable from cell k without crossing a street (4-connected), where
// open[k] allows it. Returns the list, or null when it runs into the grid's
// edge (the block is bigger than the grid: open country, not a city block).
export function flood(g, k, open = null, edge = true) {
  const { w, h, street } = g,
    seen = new Uint8Array(w * h),
    out = [],
    stack = [k];
  if (street[k] || (open && !open[k])) return [];
  seen[k] = 1;
  while (stack.length) {
    const c = stack.pop(),
      i = c % w,
      j = (c - i) / w;
    out.push(c);
    if (edge && (i === 0 || j === 0 || i === w - 1 || j === h - 1)) return null;
    for (const n of [i > 0 ? c - 1 : -1, i < w - 1 ? c + 1 : -1, j > 0 ? c - w : -1, j < h - 1 ? c + w : -1])
      if (n >= 0 && !seen[n] && !street[n] && (!open || open[n])) {
        seen[n] = 1;
        stack.push(n);
      }
  }
  return out;
}

// The outline of a set of cells (its outer edge), in metres, simplified to
// within tolerance metres: a block's straight sides come out as few corners.
export function outline(g, cells, tolerance = 4) {
  const { x0, y0, w, cell } = g,
    inside = new Set(cells),
    next = new Map();
  const add = (a, b) => {
    const list = next.get(a);
    list ? list.push(b) : next.set(a, [b]);
  };
  // Corner points are numbered (i + j * (w + 1)); edges run clockwise
  // (screen y down), the region on their right.
  const W = w + 1;
  for (const c of inside) {
    const i = c % w,
      j = (c - i) / w,
      tl = i + j * W,
      tr = tl + 1,
      bl = tl + W,
      br = bl + 1;
    if (j === 0 || !inside.has(c - w)) add(tl, tr);
    if (i === w - 1 || !inside.has(c + 1)) add(tr, br);
    if (!inside.has(c + w)) add(br, bl);
    if (i === 0 || !inside.has(c - 1)) add(bl, tl);
  }
  // Link edges into loops; keep the one around the most area (outer edge).
  let best = null,
    most = -1;
  while (next.size) {
    const start = next.keys().next().value,
      loop = [];
    let at = start;
    for (let guard = 0; guard < 1e6; guard++) {
      const list = next.get(at);
      if (!list) break;
      const to = list.pop();
      if (!list.length) next.delete(at);
      loop.push(at);
      at = to;
      if (at === start) break;
    }
    const pts = loop.map((v) => [x0 + (v % W) * cell, y0 + Math.floor(v / W) * cell]);
    const a = Math.abs(signed(pts));
    if (a > most) (most = a), (best = pts);
  }
  return best ? simplify(best, tolerance) : [];
}
function signed(p) {
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1];
  return a / 2;
}
// Douglas–Peucker on a closed ring.
export function simplify(ring, tol) {
  if (ring.length < 4) return ring;
  // Split at the two points farthest apart so the closed ring has ends.
  let far = 0,
    d0 = 0;
  for (let i = 1; i < ring.length; i++) {
    const d = Math.hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]);
    if (d > d0) (d0 = d), (far = i);
  }
  const line = (pts) => {
    if (pts.length < 3) return pts;
    const [a, b] = [pts[0], pts[pts.length - 1]],
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      n = Math.hypot(dx, dy) || 1;
    let k = 0,
      dmax = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = Math.abs((pts[i][0] - a[0]) * dy - (pts[i][1] - a[1]) * dx) / n;
      if (d > dmax) (dmax = d), (k = i);
    }
    if (dmax <= tol) return [a, b];
    const left = line(pts.slice(0, k + 1)),
      right = line(pts.slice(k));
    return left.slice(0, -1).concat(right);
  };
  const first = line(ring.slice(0, far + 1)),
    second = line(ring.slice(far).concat([ring[0]]));
  return first.slice(0, -1).concat(second.slice(0, -1)).map((p) => p.map(Math.round));
}

// The main direction of a set of cells (its long axis), as a unit vector.
export function axis(g, cells) {
  const { w } = g;
  let mx = 0,
    my = 0;
  for (const c of cells) (mx += c % w), (my += Math.floor(c / w));
  mx /= cells.length;
  my /= cells.length;
  let xx = 0,
    yy = 0,
    xy = 0;
  for (const c of cells) {
    const dx = (c % w) - mx,
      dy = Math.floor(c / w) - my;
    xx += dx * dx;
    yy += dy * dy;
    xy += dx * dy;
  }
  const a = 0.5 * Math.atan2(2 * xy, xx - yy);
  return [Math.cos(a), Math.sin(a)];
}

// Splits cells into lots about `side` metres a side, in a grid along the
// cells' own long axis, stretched to fit. Returns lists of cells.
export function divide(g, cells, side) {
  const { x0, y0, w, cell } = g,
    [ux, uy] = axis(g, cells),
    at = (c) => {
      const x = x0 + ((c % w) + 0.5) * cell,
        y = y0 + (Math.floor(c / w) + 0.5) * cell;
      return [x * ux + y * uy, -x * uy + y * ux];
    },
    uv = cells.map(at),
    lo = [0, 1].map((k) => Math.min(...uv.map((v) => v[k]))),
    hi = [0, 1].map((k) => Math.max(...uv.map((v) => v[k]))),
    n = [0, 1].map((k) => Math.max(1, Math.round((hi[k] - lo[k]) / side))),
    step = [0, 1].map((k) => (hi[k] - lo[k]) / n[k] || 1),
    out = new Map();
  cells.forEach((c, i) => {
    const a = Math.min(n[0] - 1, Math.floor((uv[i][0] - lo[0]) / step[0])),
      b = Math.min(n[1] - 1, Math.floor((uv[i][1] - lo[1]) / step[1])),
      key = a * 1000 + b;
    const list = out.get(key);
    list ? list.push(c) : out.set(key, [c]);
  });
  return [...out.values()];
}

// The block a point sits in, as a ring, or null on a street or out in open
// country (no closed block within reach metres).
export function blockAt(p, segments, reach = 260) {
  const g = paint(segments, [p[0] - reach, p[1] - reach, p[0] + reach, p[1] + reach]),
    i = Math.floor((p[0] - g.x0) / g.cell),
    j = Math.floor((p[1] - g.y0) / g.cell),
    cells = flood(g, j * g.w + i);
  if (!cells || !cells.length) return null;
  return { g, cells, ring: outline(g, cells) };
}

// A lot about side metres a side at p inside a set of cells (a block, or open
// land): a square along dir (default the cells' own long axis), slid to sit
// inside the cells' extent so it fronts the block's edge, then cut to the
// cells it covers. null when p's cell is not among them.
export function pieceAt(g, cells, p, side, dir = null) {
  const [ux, uy] = dir || axis(g, cells),
    { x0, y0, w, cell } = g,
    at = (c) => {
      const x = x0 + ((c % w) + 0.5) * cell,
        y = y0 + (Math.floor(c / w) + 0.5) * cell;
      return [x * ux + y * uy, -x * uy + y * ux];
    },
    uv = cells.map(at),
    lo = [0, 1].map((k) => Math.min(...uv.map((v) => v[k]))),
    hi = [0, 1].map((k) => Math.max(...uv.map((v) => v[k]))),
    q = [p[0] * ux + p[1] * uy, -p[0] * uy + p[1] * ux],
    half = side / 2,
    mid = [0, 1].map((k) =>
      hi[k] - lo[k] <= side ? (lo[k] + hi[k]) / 2 : Math.max(lo[k] + half, Math.min(hi[k] - half, q[k])),
    ),
    open = new Uint8Array(g.w * g.h);
  cells.forEach((c, i) => {
    if (Math.abs(uv[i][0] - mid[0]) <= half && Math.abs(uv[i][1] - mid[1]) <= half) open[c] = 1;
  });
  const start = cells.find((c, i) => open[c] && Math.abs(uv[i][0] - q[0]) <= cell && Math.abs(uv[i][1] - q[1]) <= cell) ??
    cells.find((c) => open[c]);
  if (start == null) return null;
  const part = flood(g, start, open, false);
  return part.length ? outline(g, part) : null;
}

// The lot for a tap or a planner at p: the whole block when it is no bigger
// than most (m²), else a square piece of it about side metres across lined
// up with the block. Out in open country (no closed block), a square along
// dir with any street cut out of it. null on a street. block: blockAt(p)
// when already known.
export function lotAt(p, segments, side = 50, dir = null, block = undefined, most = 2.2 * side * side) {
  const b = block === undefined ? blockAt(p, segments) : block;
  if (b) {
    const area = b.cells.length * b.g.cell * b.g.cell;
    return area <= most ? b.ring : pieceAt(b.g, b.cells, p, side) || b.ring;
  }
  const r = side * 1.2,
    g = paint(segments, [p[0] - r, p[1] - r, p[0] + r, p[1] + r]),
    k = Math.floor((p[1] - g.y0) / g.cell) * g.w + Math.floor((p[0] - g.x0) / g.cell);
  if (g.street[k]) return null;
  const cells = flood(g, k, null, false);
  return cells.length ? pieceAt(g, cells, p, side, dir || [1, 0]) : null;
}

// A zone split into lots: the parts of each block inside the zone, cut into
// pieces about side metres across. inZone(x, y) says whether a point is in
// the zone; box is the zone's bounds. Slivers under least m² stay open.
export function lotsIn(box, inZone, segments, side = 50, least = 600) {
  const pad = 20,
    span = Math.max(box[2] - box[0], box[3] - box[1]) + 2 * pad,
    cell = Math.max(CELL, span / 600),
    g = paint(segments, [box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad], cell),
    open = new Uint8Array(g.w * g.h);
  for (let j = 0; j < g.h; j++)
    for (let i = 0; i < g.w; i++)
      if (inZone(g.x0 + (i + 0.5) * cell, g.y0 + (j + 0.5) * cell)) open[j * g.w + i] = 1;
  const done = new Uint8Array(g.w * g.h),
    out = [];
  for (let k = 0; k < open.length; k++) {
    if (!open[k] || done[k] || g.street[k]) continue;
    const part = flood(g, k, open, false);
    for (const c of part) done[c] = 1;
    if (part.length * cell * cell < least) continue;
    for (const piece of divide(g, part, side)) {
      if (piece.length * cell * cell < least) continue;
      const ring = outline(g, piece);
      if (ring.length >= 3) out.push(ring);
    }
  }
  return out;
}

// A lot drawn across streets, cut at each street into the pieces on either
// side (the streets stay open). Pieces under least m² are dropped.
export function splitAt(ring, segments, least = 150) {
  const xs = ring.map((p) => p[0]),
    ys = ring.map((p) => p[1]),
    g = paint(segments, [Math.min(...xs) - 6, Math.min(...ys) - 6, Math.max(...xs) + 6, Math.max(...ys) + 6]),
    open = new Uint8Array(g.w * g.h),
    inside = (x, y) => {
      let yes = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [a, b] = ring[i],
          [c, d] = ring[j];
        if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) yes = !yes;
      }
      return yes;
    };
  for (let j = 0; j < g.h; j++)
    for (let i = 0; i < g.w; i++)
      if (inside(g.x0 + (i + 0.5) * g.cell, g.y0 + (j + 0.5) * g.cell)) open[j * g.w + i] = 1;
  const done = new Uint8Array(g.w * g.h),
    out = [];
  for (let k = 0; k < open.length; k++) {
    if (!open[k] || done[k] || g.street[k]) continue;
    const part = flood(g, k, open, false);
    for (const c of part) done[c] = 1;
    if (part.length * g.cell * g.cell < least) continue;
    const r = outline(g, part, 2.5);
    if (r.length >= 3) out.push(r);
  }
  return out;
}

// Closest points between two rings: { d, a, b } (a on the first).
export function nearest(r1, r2) {
  let best = null;
  const foot = (a, b, p) => {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return [a[0] + t * dx, a[1] + t * dy];
  };
  for (const [ra, rb, flip] of [[r1, r2, false], [r2, r1, true]])
    for (const p of ra)
      for (let i = 0; i < rb.length; i++) {
        const q = foot(rb[i], rb[(i + 1) % rb.length], p),
          d = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (!best || d < best.d) best = { d, a: flip ? q : p, b: flip ? p : q };
      }
  return best;
}

// Sky bridges that tie pieces of one lot together across the streets between
// them: the shortest links (no longer than most metres) that join them all.
// Returns [{ i, j, d, a, b }].
export function links(parts, most = 45) {
  const pairs = [];
  for (let i = 0; i < parts.length; i++)
    for (let j = i + 1; j < parts.length; j++) {
      const n = nearest(parts[i], parts[j]);
      if (n && n.d <= most) pairs.push({ i, j, ...middle(parts[i], parts[j], n) });
    }
  pairs.sort((x, y) => x.d - y.d);
  const root = parts.map((_, i) => i),
    find = (i) => (root[i] === i ? i : (root[i] = find(root[i]))),
    out = [];
  for (const e of pairs) {
    const a = find(e.i),
      b = find(e.j);
    if (a !== b) (root[a] = b), out.push(e);
  }
  return out;
}

// The middle of where two rings face each other across a gap of about n.d:
// the bridge sits mid-block, not at a corner.
function middle(r1, r2, n) {
  const pts = [];
  for (let i = 0; i < r1.length; i++) {
    const a = r1[i],
      b = r1[(i + 1) % r1.length],
      len = Math.hypot(b[0] - a[0], b[1] - a[1]),
      steps = Math.max(1, Math.ceil(len / 3));
    for (let k = 0; k <= steps; k++) {
      const p = [a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps];
      if (nearest([p], r2).d <= n.d + 2) pts.push(p);
    }
  }
  if (!pts.length) return n;
  const m = [0, 1].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length),
    q = nearest([m], r2);
  return { d: q.d, a: m.map(Math.round), b: q.b.map(Math.round) };
}
