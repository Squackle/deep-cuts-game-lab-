// How far someone gets from one spot in a set time: walking, plus the network.
// Real minutes only (no fares or hassle penalties): walk to any stop, wait half
// the time between departures, ride, change on foot to stops up to
// change.reach apart, then walk the rest. Pure and DOM-free; runs in the worker.
import { change, distance, quote } from "./engine.mjs";

export const travel = { minutes: 30, pace: change.pace };

// Zones bucketed into 1 km cells.
const grids = new WeakMap();
function grid(zones) {
  let g = grids.get(zones);
  if (g) return g;
  g = new Map();
  zones.forEach(([x, y], id) => {
    const k = (Math.floor(x / 1000) + 2048) * 8192 + Math.floor(y / 1000) + 2048;
    if (!g.has(k)) g.set(k, []);
    g.get(k).push(id);
  });
  grids.set(zones, g);
  return g;
}
function near(zones, [x, y], r, visit) {
  const g = grid(zones);
  for (let a = Math.floor((x - r) / 1000); a <= Math.floor((x + r) / 1000); a++)
    for (let b = Math.floor((y - r) / 1000); b <= Math.floor((y + r) / 1000); b++) {
      const ids = g.get((a + 2048) * 8192 + b + 2048);
      if (ids)
        for (const id of ids) {
          const d = Math.hypot(zones[id][0] - x, zones[id][1] - y);
          if (d < r) visit(id, d);
        }
    }
}

// Minutes from origin to every stop (arriving on foot or off a vehicle).
// Returns { X, Y, at } with one entry per stop across all lines.
export function stops(lines, origin, minutes = travel.minutes, owned = []) {
  const X = [],
    Y = [],
    line = [],
    ride = [],
    wait = [];
  lines.forEach((l, i) => {
    if (!l?.points?.length) return;
    const q = quote(l, owned);
    l.points.forEach(([x, y], k) => {
      X.push(x);
      Y.push(y);
      line.push(i);
      ride.push(q.times[k] ?? 0);
      wait.push(q.every / 2);
    });
  });
  const n = X.length,
    pace = travel.pace,
    // 0..n-1: standing at the stop; n..2n-1: on board there.
    t = new Float64Array(2 * n).fill(Infinity),
    done = new Uint8Array(2 * n);
  for (let u = 0; u < n; u++) {
    const d = distance(origin, [X[u], Y[u]]) / pace;
    if (d < minutes) t[u] = d;
  }
  const reach2 = change.reach * change.reach;
  for (;;) {
    let u = -1,
      best = minutes;
    for (let v = 0; v < 2 * n; v++)
      if (!done[v] && t[v] < best) {
        best = t[v];
        u = v;
      }
    if (u < 0) break;
    done[u] = 1;
    const relax = (v, tv) => {
      if (tv < t[v] && tv < minutes) t[v] = tv;
    };
    if (u < n) {
      relax(u + n, best + wait[u]);
      // Change on foot to another line's stop close by.
      for (let v = 0; v < n; v++) {
        if (line[v] === line[u] || done[v]) continue;
        const d2 = (X[v] - X[u]) ** 2 + (Y[v] - Y[u]) ** 2;
        if (d2 <= reach2) relax(v, best + Math.sqrt(d2) / pace);
      }
    } else {
      const s = u - n;
      relax(s, best);
      for (const v of [s - 1, s + 1])
        if (v >= 0 && v < n && line[v] === line[s])
          relax(v + n, best + Math.abs(ride[v] - ride[s]));
    }
  }
  return { X, Y, at: t.subarray(0, n) };
}

// Area reached in `minutes`, the census jobs and resident workers inside it,
// and jobs at the player's open developments. circles: flat [x, y, radius, ...]
// whose union is the area (the origin's walk plus the walk from each stop).
export function reach(lines, data, origin, opts = {}) {
  const { minutes = travel.minutes, owned = [], sites = [] } = opts,
    { zones, home, work } = data,
    pace = travel.pace,
    { X, Y, at } = stops(lines, origin, minutes, owned),
    circles = [origin[0], origin[1], minutes * pace];
  for (let u = 0; u < at.length; u++)
    if (at[u] < minutes) circles.push(X[u], Y[u], (minutes - at[u]) * pace);
  const seen = new Uint8Array(zones.length);
  let jobs = 0,
    people = 0,
    count = 0;
  for (let i = 0; i < circles.length; i += 3)
    near(zones, [circles[i], circles[i + 1]], circles[i + 2], (id) => {
      if (seen[id]) return;
      seen[id] = 1;
      jobs += work[id];
      people += home[id];
      count++;
    });
  for (const site of sites) {
    if (site.phase !== "open" || !site.jobs) continue;
    for (let i = 0; i < circles.length; i += 3)
      if (
        distance(site.p, [circles[i], circles[i + 1]]) < circles[i + 2]
      ) {
        jobs += site.jobs * (site.occupancy ?? 1);
        break;
      }
  }
  return {
    jobs: Math.round(jobs),
    people: Math.round(people),
    zones: count,
    circles,
    // The zones reached, when asked for (aims.mjs).
    ...(opts.keep ? { seen } : {}),
  };
}

// Now and, when a line is being drawn, with it. plan: the lines as they would be.
export function compare(lines, plan, data, origin, opts = {}) {
  return {
    origin,
    now: reach(lines, data, origin, opts),
    plan: plan ? reach(plan, data, origin, opts) : null,
  };
}
