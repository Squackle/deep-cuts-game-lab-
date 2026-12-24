// Watch mode's goals (Logan, Dec 23 2026: "The goal of the AI should be to
// make the most efficient network where people in the region can get to jobs
// as fast as possible"): one main goal and a few floors it must meet even at
// a loss, with money as a limit (stay solvent) rather than a goal.
// Pure and DOM-free: the worker measures them (simulation.mjs "aims").
import { area } from "./area.mjs";
import { reach, travel } from "./reach.mjs";
import { region } from "./region.mjs";
import { places } from "./places.mjs";

export const aims = {
  // Main goal: jobs a resident reaches by transit in this many minutes.
  minutes: 45,
  // Served: home within this walk of a stop.
  walk: 800,
  // Each city: this share of its residents served, and this share able to
  // reach its own downtown within `minutes`.
  served: 0.5,
  downtown: 0.5,
  // Whole map: this share of everyone served (buses out to small towns).
  map: 0.4,
  // Cities with a floor of their own: incorporated, this many people.
  city: 50000,
  // Of what the computer spends, this share goes to ridership, the rest to
  // coverage, as many real agencies split it.
  ridership: 0.7,
  // Places sampled for the main goal.
  origins: 24,
};
// The scenario's major city pairs that high-speed rail should join (a Twin
// Cities map would list Minneapolis and St. Paul).
export const pairs = area ? area.pairs : [["Austin", "San Antonio"]];

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// A city's downtown: its named place on the map, else its own point.
const alias = area ? {} : { Austin: "Downtown" };
export const downtownOf = (name, at) => places.find((v) => v.name === (alias[name] || name))?.p || at;
// Cities with floors: [{ name, pop, p (downtown) }].
export const cities = () =>
  region.towns
    .filter(([, , , pop]) => pop >= aims.city)
    .map(([name, x, y, pop]) => ({ name, pop, p: downtownOf(name, [x, y]) }));

// Point in a ring given in 10 m units (limits.json).
function inside(ring, x, y) {
  let yes = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const xi = ring[i] * 10,
      yi = ring[i + 1] * 10,
      xj = ring[j] * 10,
      yj = ring[j + 1] * 10;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) yes = !yes;
  }
  return yes;
}
// Which city each zone lies in (index into cities(), or -1), from the city
// limits; without them, within a radius that grows with population.
const homes = new WeakMap();
export function cityZones(data, limits) {
  let out = homes.get(data);
  if (out) return out;
  const list = cities();
  out = new Int16Array(data.zones.length).fill(-1);
  list.forEach((c, k) => {
    const shape = limits?.find((v) => v.n === c.name);
    const rings = shape?.r || [];
    const box = rings.map((r) => {
      let l = Infinity, t = Infinity, rt = -Infinity, b = -Infinity;
      for (let i = 0; i < r.length; i += 2) {
        l = Math.min(l, r[i] * 10); rt = Math.max(rt, r[i] * 10);
        t = Math.min(t, r[i + 1] * 10); b = Math.max(b, r[i + 1] * 10);
      }
      return [l, t, rt, b];
    });
    const reachOf = 1500 + Math.sqrt(c.pop) * 15;
    data.zones.forEach(([x, y], i) => {
      if (out[i] >= 0) return;
      const yes = rings.length
        ? rings.some((r, j) => x >= box[j][0] && x <= box[j][2] && y >= box[j][1] && y <= box[j][3] && inside(r, x, y))
        : dist([x, y], c.p) < reachOf;
      if (yes) out[i] = k;
    });
  });
  homes.set(data, out);
  return out;
}

// Zones within the walk of any stop.
function served(lines, data) {
  const stops = lines.flatMap((l) => l.points || []),
    out = new Uint8Array(data.zones.length),
    cell = 1000,
    grid = new Map();
  for (const p of stops) {
    const k = Math.floor(p[0] / cell) + "," + Math.floor(p[1] / cell);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(p);
  }
  data.zones.forEach(([x, y], i) => {
    const cx = Math.floor(x / cell),
      cy = Math.floor(y / cell);
    for (let a = cx - 1; a <= cx + 1 && !out[i]; a++)
      for (let b = cy - 1; b <= cy + 1 && !out[i]; b++)
        for (const p of grid.get(a + "," + b) || [])
          if (dist(p, [x, y]) <= aims.walk) {
            out[i] = 1;
            break;
          }
  });
  return out;
}

// Where people live, for the main goal: the busiest 4 km cells by residents.
const origins = new WeakMap();
function homesOf(data) {
  let o = origins.get(data);
  if (o) return o;
  const cells = new Map();
  data.zones.forEach(([x, y], i) => {
    const w = data.home[i];
    if (!w) return;
    const k = Math.floor(x / 4000) + "," + Math.floor(y / 4000);
    const c = cells.get(k) || { x: 0, y: 0, w: 0 };
    c.x += x * w;
    c.y += y * w;
    c.w += w;
    cells.set(k, c);
  });
  o = [...cells.values()]
    .sort((a, b) => b.w - a.w)
    .slice(0, aims.origins)
    .map((c) => ({ p: [c.x / c.w, c.y / c.w], w: c.w }));
  origins.set(data, o);
  return o;
}
// Jobs a resident reaches in `minutes`, averaged over the sampled places.
export function access(lines, data, owned = []) {
  let sum = 0,
    w = 0;
  for (const o of homesOf(data)) {
    sum += o.w * reach(lines, data, o.p, { minutes: aims.minutes, owned }).jobs;
    w += o.w;
  }
  return w ? Math.round(sum / w) : 0;
}

// Every goal for a network. limits: limits.json (or null). full: also the
// main goal and each city's downtown reach (slower).
export function measure(lines, data, limits, { owned = [], full = true } = {}) {
  const list = cities(),
    where = cityZones(data, limits),
    on = served(lines, data),
    per = list.map((c) => ({ name: c.name, p: c.p, people: 0, served: 0, downtown: 0, cells: new Map() }));
  let people = 0,
    covered = 0;
  data.zones.forEach((_, i) => {
    const h = data.home[i];
    if (!h) return;
    people += h;
    if (on[i]) covered += h;
    const k = where[i];
    if (k >= 0) {
      per[k].people += h;
      if (on[i]) per[k].served += h;
      else {
        // Unserved residents by 2 km cell, for lines that would reach them.
        const [x, y] = data.zones[i],
          key = Math.floor(x / 2000) + "," + Math.floor(y / 2000),
          c = per[k].cells.get(key) || [0, 0, 0];
        c[0] += x * h;
        c[1] += y * h;
        c[2] += h;
        per[k].cells.set(key, c);
      }
    }
  });
  // Towns of the wider map with nobody served near their centre.
  const stops = lines.flatMap((l) => l.points || []);
  const towns = region.towns
    .filter(([, x, y, pop]) => pop >= 1500 && !stops.some((p) => dist(p, [x, y]) < 2 * aims.walk))
    .sort((a, b) => b[3] - a[3])
    .slice(0, 6)
    .map(([name, x, y, pop]) => ({ name, p: downtownOf(name, [x, y]), pop }));
  if (full)
    per.forEach((c, k) => {
      const r = reach(lines, data, c.p, { minutes: aims.minutes, owned, keep: true });
      // Residents of the city inside the area reached from its downtown.
      let got = 0, walk = 0;
      for (let z = 0; z < r.seen.length; z++) if (r.seen[z] && where[z] === k) {
        got += data.home[z];
        if (dist(data.zones[z], c.p) <= travel.pace * aims.minutes) walk += data.home[z];
      }
      c.walk = walk;
      c.downtown = got;
    });
  const share = (a, b) => (b ? a / b : 0);
  return {
    access: full ? access(lines, data, owned) : null,
    map: share(covered, people),
    cities: per.map((c) => ({
      name: c.name,
      p: c.p,
      served: share(c.served, c.people),
      walk: full ? share(c.walk, c.people) : null,
      downtown: full ? share(c.downtown, c.people) : null,
      // Its three biggest unserved clusters: [x, y, residents].
      gaps: [...c.cells.values()]
        .sort((a, b) => b[2] - a[2])
        .slice(0, 3)
        .map(([x, y, h]) => [Math.round(x / h), Math.round(y / h), h]),
    })),
    towns,
    hsr: pairs.map(([a, b]) => {
      const pa = list.find((c) => c.name === a)?.p,
        pb = list.find((c) => c.name === b)?.p;
      const ok =
        pa &&
        pb &&
        lines.some(
          (l) => l.mode >= 4 && l.points.some((p) => dist(p, pa) < 2500) && l.points.some((p) => dist(p, pb) < 2500),
        );
      return { a, b, pa, pb, ok: !!ok };
    }),
  };
}
// Floors not yet met, worst first: [{ kind: "served"|"downtown"|"map"|"hsr", ... }].
export function short(m) {
  const out = [];
  for (const h of m.hsr) if (!h.ok) out.push({ kind: "hsr", gap: 1, ...h });
  for (const c of m.cities) {
    if (c.served < aims.served) out.push({ kind: "served", gap: aims.served - c.served, city: c });
    if (c.downtown != null && c.downtown < aims.downtown)
      out.push({ kind: "downtown", gap: aims.downtown - c.downtown, city: c });
  }
  if (m.map < aims.map) out.push({ kind: "map", gap: aims.map - m.map });
  return out.sort((a, b) => b.gap - a.gap);
}
