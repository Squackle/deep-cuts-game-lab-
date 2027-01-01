// Fix the Bus engine: bus routes on real streets and the 30-minute job reach
// score. Pure functions over the arrays from city.mjs, so the same code runs
// in the page, the worker, Node tests and (later) a C# port.
import {RULES, near, walkMinutes, average} from "./city.mjs";

// ---------- street routing ----------

class Heap { // min-heap of [key, value] pairs in two parallel arrays
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) {
    const k = this.k, v = this.v; let i = k.length; k.push(key); v.push(val);
    while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = key; v[i] = val;
  }
  pop() {
    const k = this.k, v = this.v, top = v[0], lk = k.pop(), lv = v.pop(), n = k.length;
    if (n) {
      let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= lk) break; k[i] = k[c]; v[i] = v[c]; i = c; }
      k[i] = lk; v[i] = lv;
    }
    return top;
  }
  topKey() { return this.k[0]; }
}

const minutesPerMetre = RULES.speed.map(kmh => 60 / (kmh * 1000));

// Fastest bus path between two nodes (A*): {nodes, metres, minutes} or null.
export function streetPath(city, a, b) {
  if (a === b) return {nodes: [a], metres: 0, minutes: 0};
  const cache = city.pathCache || (city.pathCache = new Map()), ck = a * city.N + b;
  if (cache.has(ck)) return cache.get(ck);
  const {N, nx, ny, first, to, len, kind} = city;
  const g = city._g || (city._g = new Float64Array(N)), from = city._from || (city._from = new Int32Array(N));
  const seen = city._seen || (city._seen = new Uint32Array(N));
  const stamp = city._stamp = (city._stamp || 0) + 1;
  const fast = minutesPerMetre[0], h = i => Math.hypot(nx[i] - nx[b], ny[i] - ny[b]) * fast;
  const heap = new Heap(); g[a] = 0; from[a] = -1; seen[a] = stamp; heap.push(h(a), a);
  let found = false;
  while (heap.size) {
    const u = heap.pop();
    if (u === b) { found = true; break; }
    for (let e = first[u]; e < first[u + 1]; e++) {
      const v = to[e], cost = g[u] + len[e] * minutesPerMetre[kind[e]];
      if (seen[v] !== stamp || cost < g[v] - 1e-9) { seen[v] = stamp; g[v] = cost; from[v] = u; heap.push(cost + h(v), v); }
    }
  }
  let out = null;
  if (found) {
    const nodes = []; for (let u = b; u !== -1; u = from[u]) nodes.push(u);
    nodes.reverse();
    let metres = 0;
    for (let i = 1; i < nodes.length; i++) metres += Math.hypot(nx[nodes[i]] - nx[nodes[i - 1]], ny[nodes[i]] - ny[nodes[i - 1]]);
    out = {nodes, metres, minutes: g[b]};
  }
  if (cache.size > 4000) cache.clear();
  cache.set(ck, out);
  return out;
}

// ---------- routes ----------

// A route as saved: {stops:[nodeId...], buses, color}. Built form adds the
// street geometry, minutes from the first stop, round-trip cycle and headway.
export function buildRoute(city, route) {
  const stops = route.stops.map(id => city.index.get(id)).filter(i => i !== undefined);
  const path = [], at = [0], legs = [];
  let minutes = 0, metres = 0, ok = stops.length >= 2;
  for (let i = 1; i < stops.length; i++) {
    const p = streetPath(city, stops[i - 1], stops[i]);
    if (!p) { ok = false; legs.push(null); at.push(minutes); continue; }
    legs.push(p);
    for (let k = path.length ? 1 : 0; k < p.nodes.length; k++) path.push(p.nodes[k]);
    minutes += p.minutes + RULES.dwell; metres += p.metres;
    at.push(minutes);
  }
  if (!path.length && stops.length) path.push(stops[0]);
  const buses = Math.max(0, route.buses | 0);
  const cycle = 2 * minutes * (1 + RULES.recovery) + 2 * RULES.layover;
  const headway = buses > 0 && ok ? cycle / buses : Infinity;
  return {stops, at, path, legs, minutes, metres, cycle, buses, headway, ok, color: route.color};
}

// Headway if this route had n buses.
export const headwayWith = (built, n) => n > 0 && built.ok ? built.cycle / n : Infinity;

// ---------- the score ----------

// Everything the search needs that depends on the network, built once per change.
export function network(city, routes) {
  const built = routes.map(r => buildRoute(city, r));
  const live = built.filter(r => r.ok && r.buses > 0);
  const stopOf = new Map(), px = [], py = [], node = [];
  const serve = []; // per platform: [routeIndex, stopIndex, ...]
  live.forEach((r, ri) => r.stops.forEach((s, si) => {
    let p = stopOf.get(s);
    if (p === undefined) { p = px.length; stopOf.set(s, p); px.push(city.nx[s]); py.push(city.ny[s]); node.push(s); serve.push([]); }
    serve[p].push(ri, si);
  }));
  const P = px.length, reachA = RULES.access / RULES.detour, reachT = RULES.transfer / RULES.detour, buf = [];
  const egress = [], swap = [], seeds = new Map();
  for (let p = 0; p < P; p++) {
    const list = [];
    for (const c of near(city.cellGrid, city.cx, city.cy, px[p], py[p], reachA, buf)) {
      const w = walkMinutes(Math.hypot(city.cx[c] - px[p], city.cy[c] - py[p]));
      list.push(c, w);
      if (city.homes[c]) { let s = seeds.get(c); if (!s) seeds.set(c, s = []); s.push(p, w); }
    }
    egress.push(list);
    const t = [];
    for (let q = 0; q < P; q++) if (q !== p) {
      const d = Math.hypot(px[q] - px[p], py[q] - py[p]);
      if (d <= reachT) t.push(q, walkMinutes(d) + 0.5);
    }
    swap.push(t);
  }
  const offset = [0]; live.forEach(r => offset.push(offset[offset.length - 1] + r.stops.length));
  return {built, live, P, px, py, node, serve, egress, swap, seeds, offset,
    platformOfStop: live.map(r => r.stops.map(s => stopOf.get(s)))};
}

// Door-to-door minutes from one home cell to every cell (Infinity = out of reach).
// `scratch` holds reusable arrays so scoring every origin does not allocate.
export function search(city, net, origin, scratch = makeScratch(city, net)) {
  const B = RULES.budget, {best, plat, ride, touched} = scratch;
  const stamp = ++scratch.stamp;
  const mark = (c, t) => {
    if (scratch.cs[c] !== stamp) { scratch.cs[c] = stamp; best[c] = t; touched.push(c); }
    else if (t < best[c]) best[c] = t;
  };
  touched.length = 0;
  // On foot the whole way.
  const r = B * RULES.walk / RULES.detour;
  for (const c of near(city.cellGrid, city.cx, city.cy, city.cx[origin], city.cy[origin], r, scratch.buf))
    mark(c, walkMinutes(Math.hypot(city.cx[c] - city.cx[origin], city.cy[c] - city.cy[origin])));
  const seed = net.seeds.get(origin);
  if (!seed) return touched;
  const heap = scratch.heap; heap.k.length = 0; heap.v.length = 0;
  const ps = scratch.ps, rs = scratch.rs;
  const setPlat = (p, t) => {
    if (ps[p] !== stamp || t < plat[p] - 1e-9) { ps[p] = stamp; plat[p] = t; heap.push(t, p); }
  };
  for (let i = 0; i < seed.length; i += 2) setPlat(seed[i], seed[i + 1]);
  const done = scratch.done;
  while (heap.size) {
    const t = heap.topKey(), p = heap.pop();
    if (t > B) break;
    if (done[p] === stamp || t > plat[p] + 1e-9) continue;
    done[p] = stamp;
    const eg = net.egress[p];
    for (let i = 0; i < eg.length; i += 2) { const a = t + eg[i + 1]; if (a <= B) mark(eg[i], a); }
    const sw = net.swap[p];
    for (let i = 0; i < sw.length; i += 2) { const a = t + sw[i + 1]; if (a <= B) setPlat(sw[i], a); }
    const sv = net.serve[p];
    for (let i = 0; i < sv.length; i += 2) {
      const ri = sv[i], si = sv[i + 1], route = net.live[ri], board = t + route.headway / 2;
      if (board > B) continue;
      const base = net.offset[ri], at = route.at, plats = net.platformOfStop[ri];
      for (let dir = 1; dir >= -1; dir -= 2) { // 1 = forward, -1 = back
        const slot = (dir === 1 ? 0 : 1);
        const here = (base + si) * 2 + slot;
        if (rs[here] === stamp && ride[here] <= board) continue;
        for (let j = si + dir; j >= 0 && j < at.length; j += dir) {
          const arr = board + Math.abs(at[j] - at[si]);
          if (arr > B) break;
          const k = (base + j) * 2 + slot;
          if (rs[k] === stamp && ride[k] <= arr) break;
          rs[k] = stamp; ride[k] = arr;
          setPlat(plats[j], arr);
        }
        rs[here] = stamp; ride[here] = board;
      }
    }
  }
  return touched;
}

export function makeScratch(city, net) {
  const R = net.offset[net.offset.length - 1] * 2;
  return {
    stamp: 0, buf: [], touched: [], heap: new Heap(),
    best: new Float64Array(city.C), cs: new Uint32Array(city.C),
    plat: new Float64Array(net.P), ps: new Uint32Array(net.P), done: new Uint32Array(net.P),
    ride: new Float64Array(R), rs: new Uint32Array(R)
  };
}

// Score a whole network: jobs the average resident reaches in 30 minutes.
export function evaluate(city, routes) {
  const net = network(city, routes), reach = new Float64Array(city.C), scratch = makeScratch(city, net);
  for (let c = 0; c < city.C; c++) {
    if (!city.homes[c]) continue;
    if (!net.seeds.has(c)) { reach[c] = city.walkOnly[c]; continue; }
    let sum = 0;
    for (const d of search(city, net, c, scratch)) sum += city.jobs[d];
    reach[c] = sum;
  }
  const score = average(city, reach);
  let served = 0;
  for (const c of net.seeds.keys()) served += city.homes[c];
  return {score, reach, baseline: city.baseline, gain: city.baseline ? score / city.baseline - 1 : 0,
    served, share: city.totalHomes ? served / city.totalHomes : 0, net};
}

// Minutes from one spot to every cell, for the "where can I get to" view.
export function reachFrom(city, routes, origin, net = network(city, routes)) {
  const scratch = makeScratch(city, net), times = new Float64Array(city.C).fill(Infinity);
  // Treat the tapped cell as home for seeding even if nobody lives there.
  if (!net.seeds.has(origin)) {
    const list = [];
    for (let p = 0; p < net.P; p++) {
      const d = Math.hypot(net.px[p] - city.cx[origin], net.py[p] - city.cy[origin]);
      if (d * RULES.detour <= RULES.access) list.push(p, walkMinutes(d));
    }
    if (list.length) net.seeds.set(origin, list);
  }
  let jobs = 0;
  for (const c of search(city, net, origin, scratch)) { times[c] = scratch.best[c]; jobs += city.jobs[c]; }
  return {times, jobs};
}
