// Old rail corridors: abandoned, disused and razed railways from rails.json
// (its "old" group, built by rails.py), such as the MoKan line from Austin to
// Georgetown. Expand sells individual rail sections.
// The land is already a clear, graded strip, so rail built along a corridor
// you own buys no rights and no districts, costs less at surface level and
// goes up faster. Surface rail on it also carries freight at night: a fee per
// km, and the line's last hour goes to the freight trains.
// Pure: no DOM. The index is module state, set once from rails.json on load
// (game and worker alike); with nothing set no track counts as old.
import { sections } from "./rail-sections.mjs";
import { region } from "./region.mjs";

const CELL = 30;
const key = (i, j) => (i + 20000) * 40000 + (j + 20000);
// Cell key -> corridor index, or candidates where sections overlap.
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

// Reproduce the old 250 m groups solely for legacy ownership and the
// minimum map length. A saved purchase must still cover every old piece.
// New purchases always use independent, bounded sections.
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
        if (j === i || x < b[0] - 250 || x > b[2] + 250 || y < b[1] - 250 || y > b[3] + 250) continue;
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
  const named = new Map(),
    used = new Set();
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
    const legacy = Math.round(far[0][0] / 100) + "," + Math.round(far[0][1] / 100);
    for (const line of sections(ls)) {
      const metres = length(line);
      const [a, b] = [town(line[0], line[1]), town(line.at(-2), line.at(-1))];
      const base = (a === b ? a : a + " – " + b) || "Old rail";
      const n = (named.get(base) || 0) + 1;
      named.set(base, n);
      const box = [Infinity, Infinity, -Infinity, -Infinity];
      let mid,
        remaining = metres / 2;
      for (let i = 0; i < line.length; i += 2) {
        const x = line[i],
          y = line[i + 1];
        box[0] = Math.min(box[0], x);
        box[1] = Math.min(box[1], y);
        box[2] = Math.max(box[2], x);
        box[3] = Math.max(box[3], y);
        if (i && !mid) {
          const dx = x - line[i - 2],
            dy = y - line[i - 1],
            d = Math.hypot(dx, dy);
          if (remaining <= d)
            mid = [line[i - 2] + (dx * remaining) / d, line[i - 1] + (dy * remaining) / d];
          remaining -= d;
        }
      }
      // An old save contains the unprefixed group ID. New IDs depend on
      // section geometry, not on sort position or the nearest town name.
      const ends = [line.slice(0, 2), line.slice(-2)].map((p) => p.map(Math.round).join()).sort();
      const key = "rail:" + ends.join("|") + "|" + mid.map(Math.round).join();
      let id = key,
        suffix = 1;
      while (used.has(id)) id = key + ":" + suffix++;
      used.add(id);
      corridors.push({
        id,
        legacy,
        name: n > 1 ? base + " " + n : base,
        km: metres / 1000,
        lines: [line],
        box,
        mid,
      });
    }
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
            for (let v = -1; v <= 1; v++) {
              const cell = key(i + u, j + v),
                prev = cells.get(cell);
              if (prev === undefined) cells.set(cell, index);
              else if (Array.isArray(prev)) {
                if (prev.at(-1) !== c) prev.push(c);
              } else if (prev !== index) cells.set(cell, [corridors[prev], c]);
            }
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
export const owns = (c) => !!c && (every || bought.has(c.id) || bought.has(c.legacy));
export const byId = (id) => corridors.find((c) => c.id === id) || null;
export const priceOf = (c) => Math.max(0.001, Math.round(c.km * reuse.price * 1000) / 1000);

// The corridor at (x, y), bought or not, or null.
export function corridorAt(x, y) {
  if (!cells) return null;
  const i = cells.get(key(Math.floor(x / CELL), Math.floor(y / CELL)));
  // A longer neighbour must not take the last 30 m of a bought section.
  if (Array.isArray(i)) return nearCorridor([x, y], Infinity, false, i)?.c ?? null;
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
      const c = corridorAt(a[0] + ((b[0] - a[0]) * (k + 0.5)) / n, a[1] + ((b[1] - a[1]) * (k + 0.5)) / n);
      if (c && (!mine || owns(c))) m += len / n;
    }
  }
  return m;
}

// The nearest point on a corridor within reach metres of p (only corridors
// you own with mine true): { c, p, d } or null.
export function nearCorridor(p, reach, mine = false, candidates = corridors) {
  let best = null;
  for (const c of candidates) {
    if (mine && !owns(c)) continue;
    const b = c.box;
    if (p[0] < b[0] - reach || p[0] > b[2] + reach || p[1] < b[1] - reach || p[1] > b[3] + reach) continue;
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
    for (const [id, v] of Object.entries(t?.carried || {})) km.set(id, (km.get(id) || 0) + v);
  let fee = 0;
  for (const [id, v] of km) fee += Math.min(v, byId(id)?.km ?? v) * freight.fee;
  return fee;
}
