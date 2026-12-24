// Open water: lines follow land and cross water only where a real line
// could (Logan, Dec 24 2026, after watch drew light rail across Elliott Bay
// and the Sound). A crossing is a bridge or viaduct over a short span, as
// Link crosses Lake Washington on the I-90 floating bridge (about 2.3 km of
// water), or a bored or immersed tunnel under a longer one, at a much higher
// price; longer stretches of open water can't be crossed at all.
// Pure: the main thread passes in its water test (map.mjs water()).

// Longest single stretch of open water, in metres, by what the line is built
// as: on the surface or a viaduct it is a bridge; cut & cover can't go
// under water (it's dug from the surface), so it counts as a bridge too; a
// deep tunnel goes under.
export const span = { bridge: 2500, tunnel: 6000 };
// What each km over or under water costs on top of the line itself, in $M:
// a rail bridge about $250M a km (long spans, deep piers), a busway bridge
// $100M, an immersed or bored tunnel under water $700M (Fehmarn Belt,
// Oresund and the Bay Area's second Transbay Tube studies run $500M–1B).
export const rate = { bridge: [100, 100, 250, 250, 300], tunnel: 700 };
// Sampled every 100 m along the track.
const step = 100;

const way = (method) => (method === "deep" ? "tunnel" : "bridge");

// Stretches of open water along a path of points, in metres, in order.
// Kept per path (paths are replaced, never changed in place), so a drag or a
// month of planning doesn't sample the same track twice.
const seen = new WeakMap();
export function wetRuns(path, wet) {
  if (path && seen.has(path) && seen.get(path).wet === wet) return seen.get(path).runs;
  const runs = wetRunsNow(path, wet);
  if (path && typeof path === "object") seen.set(path, { wet, runs });
  return runs;
}
function wetRunsNow(path, wet) {
  const runs = [];
  let run = 0;
  for (let j = 1; j < (path?.length || 0); j++) {
    const a = path[j - 1],
      b = path[j],
      d = Math.hypot(b[0] - a[0], b[1] - a[1]),
      n = Math.max(1, Math.ceil(d / step));
    for (let k = 1; k <= n; k++) {
      const p = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
      if (wet(p)) run += d / n;
      else if (run) (runs.push(run), (run = 0));
    }
  }
  if (run) runs.push(run);
  return runs;
}

// Buses and BRT run on streets, and street bridges are already there.
const counts = (mode) => (mode ?? 0) >= 2;

// ["water", km] when a stretch is longer than the line can bridge or tunnel,
// else null. legs: the track's paths (each a list of points).
export function waterBlock(legs, mode, method, wet) {
  if (!counts(mode)) return null;
  const most = span[way(method)];
  for (const leg of legs || [])
    for (const r of wetRuns(leg, wet)) if (r > most) return ["water", Math.round(r / 100) / 10, way(method)];
  return null;
}

// What crossing water adds to a line's cost, $M.
export function waterCost(legs, mode, method, wet) {
  if (!counts(mode)) return 0;
  const w = way(method),
    per = w === "tunnel" ? rate.tunnel : rate.bridge[mode] ?? rate.bridge[2];
  let m = 0;
  for (const leg of legs || []) for (const r of wetRuns(leg, wet)) m += r;
  return (m / 1000) * per;
}

export const waterWhy = (r) =>
  r[1] +
  " km of open water is too far to " +
  (r[2] === "tunnel" ? "tunnel under" : "bridge") +
  ". Bridges reach " +
  span.bridge / 1000 +
  " km and deep tunnels " +
  span.tunnel / 1000 +
  " km: follow the shore or cross where it's narrow.";
