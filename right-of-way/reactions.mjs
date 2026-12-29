// City reactions (Realistic mode): people living beside new above-ground rail
// push back. Hearings delay the start and noise walls, quieter track and
// screening add to the bill. A deep tunnel disturbs nobody, so it becomes a
// real choice beside cheaper surface or elevated track. Buses on existing
// streets add no noise worth a hearing. Pure: no DOM, so node tests, the
// worker and the Unity port can run it.
//
// Rough real figures: European noise barriers run about €1-3M a km a side;
// elevated track needs rail dampers and screens on top (≈ double). Contested
// light rail and tram schemes add months to a year of hearings and design
// changes (Edinburgh, Bergen, Aarhus); heavy objection, up to two years.

// How far each kind of track is heard (m), and how much it is minded.
export const heard = { surface: 150, elevated: 250, cut: 80, deep: 0, road: 60 };
export const minded = { surface: 1, elevated: 1.6, cut: 0.35, deep: 0, road: 0.25 };
// Mitigation, $M per km of track with neighbours along it (both sides).
export const walls = { surface: 4, elevated: 8, cut: 1.5, deep: 0, road: 0 };
// A km counts as lived along at this many residents within earshot.
export const lived = 400;
// One month of hearings per this many objecting residents, up to `most`.
export const perMonth = 2500;
export const most = 24;
// The game's home counts are commuting workers by home zone (engine.mjs
// census); about two residents live in a home per commuting worker.
export const perWorker = 2;
// Buses (mode 0) run in traffic that is already there: no hearings.
export const quiet = (mode) => mode < 1;

// Zones (points) bucketed into 500 m cells, built once per zone list.
const grids = new WeakMap();
const CELL = 500;
function grid(zones) {
  let g = grids.get(zones);
  if (g) return g;
  g = new Map();
  zones.forEach(([x, y], i) => {
    const k = Math.floor(x / CELL) + "," + Math.floor(y / CELL);
    const list = g.get(k);
    list ? list.push(i) : g.set(k, [i]);
  });
  grids.set(zones, g);
  return g;
}
const segDist = (p, a, b) => {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    l2 = dx * dx + dy * dy,
    t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};

// Residents within earshot of one run of track of one kind, each zone counted
// once across the route (seen), and km of it that is lived along.
function along(path, kind, zones, home, seen) {
  const r = heard[kind] ?? 0;
  if (!r || path.length < 2) return { people: 0, km: 0 };
  const g = grid(zones);
  let people = 0,
    km = 0;
  for (let j = 1; j < path.length; j++) {
    const a = path[j - 1],
      b = path[j],
      len = Math.hypot(b[0] - a[0], b[1] - a[1]) / 1000;
    let near = 0;
    const x0 = Math.floor((Math.min(a[0], b[0]) - r) / CELL),
      x1 = Math.floor((Math.max(a[0], b[0]) + r) / CELL),
      y0 = Math.floor((Math.min(a[1], b[1]) - r) / CELL),
      y1 = Math.floor((Math.max(a[1], b[1]) + r) / CELL);
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++)
        for (const i of g.get(x + "," + y) || []) {
          if (!home[i] || segDist(zones[i], a, b) > r) continue;
          near += home[i] * perWorker;
          if (!seen.has(i)) {
            seen.add(i);
            people += home[i] * perWorker;
          }
        }
    // A stretch is lived along when its neighbours reach `lived` a km.
    if (len > 0 && near / len >= lived) km += len;
  }
  return { people, km };
}

// The reaction to a route: runs is a list of { path, kind } for the new track
// only (track already built has had its hearings). Returns objecting
// residents, km lived along, hearing months and mitigation in $M (before
// Settings' cost multiplier, which the caller applies).
export function reaction(mode, runs, zones, home) {
  const out = { people: 0, km: 0, months: 0, cost: 0 };
  if (quiet(mode) || !zones?.length) return out;
  const seen = new Set();
  let minding = 0;
  for (const { path, kind } of runs) {
    const v = along(path, kind, zones, home, seen);
    out.people += v.people;
    out.km += v.km;
    minding += v.people * (minded[kind] ?? 1);
    out.cost += v.km * (walls[kind] ?? 0);
  }
  out.months = Math.min(most, Math.round(minding / perMonth));
  out.people = Math.round(out.people);
  return out;
}
