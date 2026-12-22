// Old rail corridors: abandoned, disused and razed railways from rails.json
// (its "old" group, built by rails.py), such as the MoKan line from Austin to
// Georgetown. Pieces that touch are one corridor, bought whole in Expand.
// The land is already a clear, graded strip, so rail built along a corridor
// you own buys no rights and no districts, costs less at surface level and
// goes up faster. Surface rail on it also carries freight at night: a fee per
// km, and the line's last hour goes to the freight trains.
// Pure: no DOM. The index is module state, set once from rails.json on load
// (game and worker alike); with nothing set no track counts as old.
import { region } from "./region.mjs";

const CELL = 30;
const key = (i, j) => (i + 20000) * 40000 + (j + 20000);
// Cell key -> index into corridors.
let cells = null;
// { id, name, km, lines: [[x, y, ...]], box: [l, t, r, b] }, longest first.
export let corridors = [];
let bought = new Set(),
  every = false;

// Rail rules on an old corridor (engine.mjs quote, works.mjs pace).
export const reuse = {
  // Share of the base track rate saved at surface level (grade and bed exist).
  surface: 0.3,
  // Share of build time saved on surface stretches.
  faster: 0.3,
  // $M per km to buy a corridor outright: half the $2M/km of corridor rights.
  price: 1,
  // Shorter pieces are left alone.
  least: 1,
};
// Freight on your own track: $M a month per km of surface light rail or
// regional track on a corridor you own (each corridor km paid once), and the
// hours at the end of the day the freight trains take (rush.mjs).
export const freight = { fee: 0.005, least: 0.5, modes: [2, 3] };

const segment = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax,
    dy = by - ay,
    l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
  return [ax + t * dx, ay + t * dy, Math.hypot(px - ax - t * dx, py - ay - t * dy)];
};
const length = (l) => {
  let m = 0;
  for (let k = 2; k < l.length; k += 2) m += Math.hypot(l[k] - l[k - 2], l[k + 1] - l[k - 1]);
  return m;
};
function town(x, y) {
  let best = "",
    d = Infinity;
  for (const [name, tx, ty, people] of region.towns) {
    if (people < 2500) continue;
    const v = Math.hypot(tx - x, ty - y);
    if (v < d) [best, d] = [name, v];
  }
  return best;
}

// Groups touching pieces (an end within 250 m of another piece) into
// corridors, names each after the towns nearest its two far ends, and marks
// every 30 m cell within about a cell of one.
export function setOld(data) {
  const groups = data?.old;
  corridors = [];
  if (!groups) return (cells = null);
  const lines = Object.values(groups).flat();
  const up = lines.map((_, i) => i),
    find = (i) => (up[i] === i ? i : (up[i] = find(up[i])));
  const boxes = lines.map((l) => {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (let k = 0; k < l.length; k += 2) {
      b[0] = Math.min(b[0], l[k]);
      b[1] = Math.min(b[1], l[k + 1]);
      b[2] = Math.max(b[2], l[k]);
      b[3] = Math.max(b[3], l[k + 1]);
    }
    return b;
  });
  lines.forEach((l, i) => {
    for (const e of [0, l.length - 2]) {
      const x = l[e],
        y = l[e + 1];
      for (let j = 0; j < lines.length; j++) {
        const b = boxes[j],
          L = lines[j];
        if (j === i || x < b[0] - 250 || x > b[2] + 250 || y < b[1] - 250 || y > b[3] + 250)
          continue;
        for (let k = 2; k < L.length; k += 2)
          if (segment(x, y, L[k - 2], L[k - 1], L[k], L[k + 1])[2] < 250) {
            up[find(i)] = find(j);
            break;
          }
      }
    }
  });
  const sets = new Map();
  lines.forEach((l, i) => {
    const r = find(i);
    if (!sets.has(r)) sets.set(r, []);
    sets.get(r).push(i);
  });
  const named = new Map();
  for (const ids of sets.values()) {
    const ls = ids.map((i) => lines[i]),
      km = ls.reduce((a, l) => a + length(l), 0) / 1000;
    if (km < reuse.least) continue;
    const ends = ls.flatMap((l) => [
      [l[0], l[1]],
      [l[l.length - 2], l[l.length - 1]],
    ]);
    let far = [ends[0], ends[0]],
      d = -1;
    for (const a of ends)
      for (const b of ends) {
        const v = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (v > d) [far, d] = [[a, b], v];
      }
    far.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const [a, b] = far.map((p) => town(...p)),
      base = a === b ? a : a + " – " + b,
      n = (named.get(base) || 0) + 1;
    named.set(base, n);
    const box = ids.reduce(
      (o, i) => [
        Math.min(o[0], boxes[i][0]),
        Math.min(o[1], boxes[i][1]),
        Math.max(o[2], boxes[i][2]),
        Math.max(o[3], boxes[i][3]),
      ],
      [Infinity, Infinity, -Infinity, -Infinity],
    );
    const long = ls.reduce((a, l) => (l.length > a.length ? l : a)),
      at = Math.floor(long.length / 4) * 2;
    corridors.push({
      id: Math.round(far[0][0] / 100) + "," + Math.round(far[0][1] / 100),
      name: n > 1 ? base + " " + n : base,
      km: Math.round(km * 10) / 10,
      lines: ls,
      box,
      // A vertex near the middle of its longest piece, for its price tag.
      mid: [long[at], long[at + 1]],
    });
  }
  corridors.sort((a, b) => b.km - a.km);
  cells = new Map();
  corridors.forEach((c, index) => {
    for (const line of c.lines)
      for (let k = 2; k < line.length; k += 2) {
        const ax = line[k - 2],
          ay = line[k - 1],
          dx = line[k] - ax,
          dy = line[k + 1] - ay,
          n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (CELL / 2)));
        for (let s = 0; s <= n; s++) {
          const i = Math.floor((ax + (dx * s) / n) / CELL),
            j = Math.floor((ay + (dy * s) / n) / CELL);
          for (let u = -1; u <= 1; u++)
            for (let v = -1; v <= 1; v++)
              if (!cells.has(key(i + u, j + v))) cells.set(key(i + u, j + v), index);
        }
      }
  });
  return cells;
}

export const hasOld = () => !!cells;

// The corridors you own, by id; "all" in the sandbox and shared views.
export function setBought(ids) {
  every = ids === "all";
  bought = new Set(every ? [] : ids || []);
}
export const owns = (c) => !!c && (every || bought.has(c.id));
export const byId = (id) => corridors.find((c) => c.id === id) || null;
export const priceOf = (c) => Math.max(1, Math.round(c.km * reuse.price));

// The corridor at (x, y), bought or not, or null.
export function corridorAt(x, y) {
  if (!cells) return null;
  const i = cells.get(key(Math.floor(x / CELL), Math.floor(y / CELL)));
  return i === undefined ? null : corridors[i];
}
export const onOld = (x, y) => !!corridorAt(x, y);
// On a corridor you own.
export const onMine = (x, y) => owns(corridorAt(x, y));

// Metres of a path (a leg's points) that run along a corridor you own (any
// corridor with mine false), sampled every 20 m like the corridor rights in
// quote().
export function oldAlong(path, mine = true) {
  if (!cells || !path) return 0;
  let m = 0;
  for (let j = 1; j < path.length; j++) {
    const a = path[j - 1],
      b = path[j],
      len = Math.hypot(b[0] - a[0], b[1] - a[1]),
      n = Math.ceil(len / 20);
    for (let k = 0; k < n; k++) {
      const c = corridorAt(
        a[0] + ((b[0] - a[0]) * (k + 0.5)) / n,
        a[1] + ((b[1] - a[1]) * (k + 0.5)) / n,
      );
      if (c && (!mine || owns(c))) m += len / n;
    }
  }
  return m;
}

// The nearest point on a corridor within reach metres of p (only corridors
// you own with mine true): { c, p, d } or null.
export function nearCorridor(p, reach, mine = false) {
  let best = null;
  for (const c of corridors) {
    if (mine && !owns(c)) continue;
    const b = c.box;
    if (p[0] < b[0] - reach || p[0] > b[2] + reach || p[1] < b[1] - reach || p[1] > b[3] + reach)
      continue;
    for (const l of c.lines)
      for (let k = 2; k < l.length; k += 2) {
        const [x, y, d] = segment(p[0], p[1], l[k - 2], l[k - 1], l[k], l[k + 1]);
        if (d <= reach && (!best || d < best.d)) best = { c, p: [Math.round(x), Math.round(y)], d };
      }
  }
  return best;
}

// Freight fees for a month ($M): each owned corridor km under surface light
// rail or regional track pays once, however many lines share it. stats carry
// quote()'s `carried` ({ corridor id: km }).
export function freightFee(stats) {
  const km = new Map();
  for (const t of stats)
    for (const [id, v] of Object.entries(t?.carried || {}))
      km.set(id, (km.get(id) || 0) + v);
  let fee = 0;
  for (const [id, v] of km) fee += Math.min(v, byId(id)?.km ?? v) * freight.fee;
  return fee;
}
