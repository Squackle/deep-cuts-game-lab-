// The "planner": a quick greedy network built from the same rules, used as the
// day's target (★★★ = beat it) and shown after you finish. Deterministic, so
// every player on a day gets the same target.
import {RULES, near} from "./city.mjs";
import {streetPath, buildRoute, evaluate} from "./engine.mjs";

const SPACING = 420; // metres between planner stops, a common US target

function sumNear(city, c, r, field, buf) {
  let s = 0;
  for (const d of near(city.cellGrid, city.cx, city.cy, city.cx[c], city.cy[c], r, buf)) s += field[d];
  return s;
}

function nodeNear(city, c) {
  let best = -1, bd = Infinity;
  for (const p of near(city.nodeGrid, city.nx, city.ny, city.cx[c], city.cy[c], 600)) {
    // Prefer nodes on bigger streets: count arterial/collector edges.
    let big = 0;
    for (let e = city.first[p]; e < city.first[p + 1]; e++) if (city.kind[e] < 2) big++;
    const d = Math.hypot(city.nx[p] - city.cx[c], city.ny[p] - city.cy[c]) - big * 60;
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

// Stops every SPACING metres along the fastest street path through `points`.
export function stopsAlong(city, points) {
  const out = [];
  for (let i = 1; i < points.length; i++) {
    const p = streetPath(city, points[i - 1], points[i]);
    if (!p) return null;
    let run = SPACING;
    if (!out.length) out.push(p.nodes[0]);
    for (let k = 1; k < p.nodes.length; k++) {
      const a = p.nodes[k - 1], b = p.nodes[k];
      run += Math.hypot(city.nx[b] - city.nx[a], city.ny[b] - city.ny[a]);
      const last = k === p.nodes.length - 1;
      if ((run >= SPACING && !last) || (last && i === points.length - 1)) {
        if (out[out.length - 1] !== b) out.push(b);
        run = 0;
      }
    }
  }
  return out.length >= 2 ? out : null;
}

export function candidates(city) {
  const buf = [];
  let hub = 0, hv = -1;
  for (let c = 0; c < city.C; c++) {
    if (city.jobs[c] <= 0) continue;
    const v = sumNear(city, c, 1000, city.jobs, buf);
    if (v > hv) { hv = v; hub = c; }
  }
  const hx = city.cx[hub], hy = city.cy[hub];
  const people = [];
  for (let c = 0; c < city.C; c++) {
    if (!city.homes[c] && !city.jobs[c]) continue;
    const d = Math.hypot(city.cx[c] - hx, city.cy[c] - hy);
    if (d < 2200) continue;
    people.push([sumNear(city, c, 900, city.homes, buf) + 0.5 * sumNear(city, c, 900, city.jobs, buf), c, d]);
  }
  people.sort((a, b) => b[0] - a[0]);
  const ends = [];
  for (const [, c] of people) {
    if (ends.every(e => Math.hypot(city.cx[e] - city.cx[c], city.cy[e] - city.cy[c]) > 2000)) ends.push(c);
    if (ends.length >= 12) break;
  }
  const hubNode = nodeNear(city, hub), endNodes = ends.map(c => nodeNear(city, c));
  const list = [];
  endNodes.forEach(n => { const s = stopsAlong(city, [n, hubNode]); if (s) list.push(s); });
  const ang = ends.map(c => Math.atan2(city.cy[c] - hy, city.cx[c] - hx));
  for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) {
    let d = Math.abs(ang[i] - ang[j]); if (d > Math.PI) d = 2 * Math.PI - d;
    if (d < 2.1) continue;
    const s = stopsAlong(city, [endNodes[i], hubNode, endNodes[j]]);
    if (s) list.push(s);
  }
  return {hub, list};
}

// Greedy: add the route or bus that gains the most jobs per bus, until the
// buses run out. Capped by number of scorings (not time) so every device
// gets the same target.
export function plan(city, buses, {limit = 700} = {}) {
  const {list} = candidates(city);
  let evals = 0;
  const ids = s => s.map(i => city.ids[i]);
  let routes = [], left = buses, score = city.baseline;
  const test = rs => (evals++, evaluate(city, rs).score);
  while (left > 0 && evals < limit) {
    let best = null;
    for (const s of list) {
      if (routes.some(r => r.src === s)) continue;
      const cycle = buildRoute(city, {stops: ids(s), buses: 1}).cycle;
      const k = Math.max(1, Math.min(left, Math.round(cycle / 15)));
      const v = test([...routes, {stops: ids(s), buses: k}]);
      const per = (v - score) / k;
      if (!best || per > best.per) best = {per, v, k, add: {stops: ids(s), buses: k, src: s}};
    }
    routes.forEach((r, i) => {
      const v = test(routes.map((q, j) => j === i ? {...q, buses: q.buses + 1} : q));
      const per = v - score;
      if (!best || per > best.per) best = {per, v, k: 1, bump: i};
    });
    if (!best || best.per <= 0) break;
    if (best.add) routes.push(best.add); else routes[best.bump] = {...routes[best.bump], buses: routes[best.bump].buses + 1};
    left -= best.k; score = best.v;
  }
  // Shift single buses between routes while that helps (or drop a route).
  for (let moved = true; moved && evals < limit;) {
    moved = false;
    for (let i = 0; i < routes.length && !moved; i++) for (let j = 0; j < routes.length && !moved; j++) {
      if (i === j || routes[i].buses < 1 || evals >= limit) continue;
      const trial = routes.map((q, k) => k === i ? {...q, buses: q.buses - 1} : k === j ? {...q, buses: q.buses + 1} : q);
      const v = test(trial);
      if (v > score + 1) { routes = trial; score = v; moved = true; }
    }
    if (!moved && left > 0) { // spend leftovers where they help most, even a little
      let best = -1, bv = score;
      routes.forEach((r, i) => { if (evals < limit) { const v = test(routes.map((q, k) => k === i ? {...q, buses: q.buses + 1} : q)); if (v > bv) { bv = v; best = i; } } });
      if (best >= 0) { routes[best] = {...routes[best], buses: routes[best].buses + 1}; left--; score = bv; moved = true; }
    }
  }
  routes = routes.filter(r => r.buses > 0).map((r, i) => ({stops: r.stops, buses: r.buses, color: i}));
  return {routes, score, used: buses - left, evals};
}

// Stars from the share of the planner's gain over walking that you matched.
export function stars(score, baseline, target) {
  const mine = score - baseline, theirs = Math.max(1, target - baseline);
  if (mine >= theirs) return 3;
  if (mine >= 0.7 * theirs) return 2;
  if (mine >= 0.35 * theirs) return 1;
  return 0;
}

export {RULES};
