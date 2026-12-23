// Watch: the computer plays a city of its own (?watch), saved apart from
// yours. Each turn it picks where a new line would reach the most people
// not yet near a station, and builds the best kind it can pay for.
// Pure planning only: game.mjs routes, prices and builds.

export const watchOn = (search = "") =>
  new URLSearchParams(search).has("watch");
export const watchKey = "right-of-way.watch";

// Stop spacing in metres for bus, BRT and light rail.
export const gaps = [700, 1000, 1200];
// Cash the computer keeps back for running costs.
export const reserve = 60;

const CELL = 2000,
  ZONE = 500,
  near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const key = (x, y) => Math.round(x / ZONE) + "," + Math.round(y / ZONE);

// Busy places: 2 km cells ranked by homes + jobs, each at its people's centre.
export function hubs(data, n = 40) {
  const cells = new Map();
  data.zones.forEach((p, i) => {
    const w = data.home[i] + data.work[i];
    if (!w) return;
    const k = Math.floor(p[0] / CELL) + "," + Math.floor(p[1] / CELL);
    const c = cells.get(k) || { x: 0, y: 0, w: 0 };
    c.x += p[0] * w;
    c.y += p[1] * w;
    c.w += w;
    cells.set(k, c);
  });
  return [...cells.values()]
    .sort((a, b) => b.w - a.w)
    .slice(0, n)
    .map((c) => ({ p: [Math.round(c.x / c.w), Math.round(c.y / c.w)], w: c.w }));
}

// Homes + jobs per 500 m zone, by zone key.
export function people(data) {
  const m = new Map();
  data.zones.forEach((p, i) => {
    const w = data.home[i] + data.work[i];
    if (w) m.set(key(p[0], p[1]), w);
  });
  return m;
}

// Stops every `gap` metres on the straight line from a to b.
export function stops(a, b, gap) {
  const n = Math.max(1, Math.round(near(a, b) / gap)),
    out = [];
  for (let k = 0; k <= n; k++)
    out.push(a.map((v, j) => Math.round(v + ((b[j] - v) * k) / n)));
  return out;
}

// Zone keys within about 700 m of any point.
function around(points) {
  const out = new Set();
  for (const [x, y] of points)
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        out.add(key(x + dx * ZONE, y + dy * ZONE));
  return out;
}

// Ranked ideas for the next line: [{ a, b, mode, points, reach }]. `budget`
// is what the computer can spend; `price(mode, points)` estimates a line.
// Lines join the network once there is one, so riders can transfer.
export function ideas(s, data, { budget, price, skip = new Set(), H, P }) {
  H ||= hubs(data);
  P ||= people(data);
  const built = [
    ...s.lines.flatMap((l) => l.points),
    ...(s.works || []).flatMap((w) => w.points),
  ];
  const served = around(built);
  const joins = (p) => !built.length || built.some((v) => near(v, p) < 900);
  const list = [];
  for (let i = 0; i < H.length; i++)
    for (let j = i + 1; j < H.length; j++) {
      const a = H[i].p,
        b = H[j].p,
        d = near(a, b);
      if (d < 3000 || d > 15000 || skip.has(i + "|" + j)) continue;
      // Start from the end already on the network, if either is.
      const [from, to] = joins(b) && !joins(a) ? [b, a] : [a, b];
      if (!joins(from)) continue;
      let reach = 0;
      for (const k of around(stops(from, to, 800)))
        if (!served.has(k)) reach += P.get(k) || 0;
      if (reach < 2000) continue;
      list.push({ id: i + "|" + j, a: from, b: to, reach, score: reach / Math.sqrt(d) });
    }
  list.sort((x, y) => y.score - x.score);
  const out = [];
  // Light rail once there are two lines, then BRT, then bus: the best kind
  // the budget allows for each of the top ideas.
  for (const c of list.slice(0, 10))
    for (let mode = s.lines.length >= 2 ? 2 : 1; mode >= 0; mode--) {
      const points = stops(c.a, c.b, gaps[mode]);
      if (price(mode, points) <= budget) {
        out.push({ ...c, mode, points });
        break;
      }
    }
  return out;
}
