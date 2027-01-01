// Turns one city JSON ({v:1, city, state, bbox, nodes, edges, cells}) into
// flat arrays the engine can search quickly. Pure: no DOM, no imports, so it
// runs in the page, a worker and Node tests, and ports to C# line for line.

export const KINDS = ["arterial", "collector", "local"];

// Real-world assumptions, kept in one place.
export const RULES = {
  walk: 80,          // metres per minute (4.8 km/h)
  detour: 1.3,       // street walking distance ÷ straight-line distance
  access: 800,       // longest walk to or from a stop, metres on streets
  transfer: 300,     // longest walk between two stops to change buses
  budget: 30,        // minutes door to door
  speed: [21, 18, 15], // bus km/h incl. lights, by street kind
  dwell: 0.35,       // minutes lost per stop (slow, doors, pull out)
  recovery: 0.12,    // extra share of running time kept as layover
  layover: 3,        // minutes at each end of the route
  stopGap: 150       // stops closer than this snap together, metres
};

export function prepare(json) {
  if (!json || json.v !== 1) throw new Error("unknown city format");
  const [w, s, e, n] = json.bbox;
  const lat0 = (s + n) / 2, lon0 = (w + e) / 2;
  const kx = 111320 * Math.cos(lat0 * Math.PI / 180), ky = 110574;
  const px = lon => (lon - lon0) * kx, py = lat => (lat0 - lat) * ky;

  const N = json.nodes.length, nx = new Float64Array(N), ny = new Float64Array(N), ids = new Array(N);
  const index = new Map();
  json.nodes.forEach(([id, lon, lat], i) => { ids[i] = id; index.set(id, i); nx[i] = px(lon); ny[i] = py(lat); });

  // Undirected adjacency in CSR form: first[i]..first[i+1] in to/len/kind.
  const deg = new Int32Array(N + 1), keep = [];
  for (const [a, b, m, k] of json.edges) {
    const ia = index.get(a), ib = index.get(b);
    if (ia === undefined || ib === undefined || ia === ib) continue;
    const kind = Math.max(0, KINDS.indexOf(k));
    keep.push(ia, ib, +m || Math.hypot(nx[ia] - nx[ib], ny[ia] - ny[ib]), kind);
    deg[ia + 1]++; deg[ib + 1]++;
  }
  for (let i = 0; i < N; i++) deg[i + 1] += deg[i];
  const E = deg[N], to = new Int32Array(E), len = new Float32Array(E), kind = new Uint8Array(E);
  const fill = deg.slice(0, N);
  for (let q = 0; q < keep.length; q += 4) {
    const a = keep[q], b = keep[q + 1];
    for (const [u, v] of [[a, b], [b, a]]) { const p = fill[u]++; to[p] = v; len[p] = keep[q + 2]; kind[p] = keep[q + 3]; }
  }

  const C = json.cells.length, cx = new Float64Array(C), cy = new Float64Array(C);
  const homes = new Float64Array(C), jobs = new Float64Array(C), cellIds = new Array(C);
  json.cells.forEach((c, i) => { cellIds[i] = c.id; cx[i] = px(c.lon); cy[i] = py(c.lat); homes[i] = Math.max(0, +c.homes || 0); jobs[i] = Math.max(0, +c.jobs || 0); });

  const city = {
    name: json.city, state: json.state, lat0, lon0, kx, ky,
    box: [px(w), py(n), px(e), py(s)],
    N, nx, ny, ids, index, first: deg, to, len, kind,
    C, cx, cy, homes, jobs, cellIds,
    totalHomes: homes.reduce((a, b) => a + b, 0), totalJobs: jobs.reduce((a, b) => a + b, 0)
  };
  city.nodeGrid = grid(nx, ny, 250);
  city.cellGrid = grid(cx, cy, 400);
  city.walkOnly = walkOnly(city);
  city.baseline = average(city, city.walkOnly);
  return city;
}

// Bucket index so "what is near this point" only looks at a few buckets.
export function grid(xs, ys, size) {
  const map = new Map();
  for (let i = 0; i < xs.length; i++) {
    const k = key(Math.floor(xs[i] / size), Math.floor(ys[i] / size));
    let b = map.get(k); if (!b) map.set(k, b = []); b.push(i);
  }
  return {size, map};
}
const key = (i, j) => i * 100003 + j;

export function near(g, xs, ys, x, y, r, out = []) {
  const s = g.size, i0 = Math.floor((x - r) / s), i1 = Math.floor((x + r) / s);
  const j0 = Math.floor((y - r) / s), j1 = Math.floor((y + r) / s), r2 = r * r;
  out.length = 0;
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const b = g.map.get(key(i, j)); if (!b) continue;
    for (const p of b) { const dx = xs[p] - x, dy = ys[p] - y; if (dx * dx + dy * dy <= r2) out.push(p); }
  }
  return out;
}

export function nearestNode(city, x, y, r = 400) {
  let best = -1, bd = r * r;
  for (const p of near(city.nodeGrid, city.nx, city.ny, x, y, r)) {
    const d = (city.nx[p] - x) ** 2 + (city.ny[p] - y) ** 2;
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

// Walk minutes between two points: straight line × detour at walking pace.
export const walkMinutes = d => d * RULES.detour / RULES.walk;

// Jobs each cell reaches on foot alone within the budget.
function walkOnly(city) {
  const reach = new Float64Array(city.C), r = RULES.budget * RULES.walk / RULES.detour, buf = [];
  for (let c = 0; c < city.C; c++) {
    if (!city.homes[c]) continue;
    let sum = 0;
    for (const d of near(city.cellGrid, city.cx, city.cy, city.cx[c], city.cy[c], r, buf)) sum += city.jobs[d];
    reach[c] = sum;
  }
  return reach;
}

// Jobs the average resident reaches: Σ homes × reach ÷ Σ homes.
export function average(city, reach) {
  let s = 0;
  for (let c = 0; c < city.C; c++) s += city.homes[c] * reach[c];
  return city.totalHomes ? s / city.totalHomes : 0;
}
