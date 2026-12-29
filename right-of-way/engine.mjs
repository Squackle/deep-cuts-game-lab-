import { hasTerrain } from "./terrain.mjs";
import { historicalCost, observedFor } from "./observed.mjs";
import { area } from "./area.mjs";
import { at as platformAt, longFleet, standbyCost, stationRadius, transferWait } from "./service-rules.mjs";
import { tune } from "./settings.mjs";
import { parking } from "./operations.mjs";
import { grants, interest, intercity, rules, uplift } from "./economy.mjs";
import { areas, cycle, fullness, rentRoll, siteMarkets } from "./market.mjs";
import { ramp } from "./goals.mjs";
import { cycleOf, every, vehicles } from "./fleet.mjs";
import { airports, air, daily } from "./airports.mjs";
import { prices } from "./fares.mjs";
import { breaks, crowd, full, night } from "./rush.mjs";
import { designAt, heightAt, changes, kindAt, levels as depthOf, ramps } from "./depth.mjs";
import { works as groundWorks } from "./terrain.mjs";
import { region } from "./region.mjs";
import { curve, slowdown } from "./curves.mjs";
import { lineWear } from "./renewal.mjs";
import { corridorAt, freight, freightFee, owns, reuse } from "./corridors.mjs";
import { walk, walkshed } from "./walk.mjs";
// Distances in metres, capital in millions USD, time in minutes.
// Build costs follow high-wage Europe (the Nordic countries and Switzerland),
// where transit is built for a fraction of US prices with strong labour laws:
// mostly in-house engineers, standard designs and stations no bigger than the
// trains. usToday gives the same line at today's US prices. Sources and the
// figures behind them: right-of-way/costs.md.
export const modes = [
  // name, km/h including stops, $M/km, $M/stop, minutes between departures, $/vehicle hour, capacity
  ["Bus", 19, 0.4, 0.08, 15, 155, 60],
  ["BRT", 29, 9, 0.8, 10, 200, 105],
  ["Light rail", 36, 30, 3, 10, 550, 380],
  ["Regional", 85, 22, 10, 30, 970, 600],
  ["High speed", 205, 35, 60, 60, 2650, 740],
];
// Running speed between stops (km/h) and minutes each stop adds (dwell, braking, pulling out).
// Close stops reach more people but slow everyone riding through them.
export const service = [
  [26, 0.6],
  [40, 0.7],
  [55, 0.75],
  [120, 1.5],
  [280, 4],
];
// Riders change lines at stations up to 800 m apart when it gets them there
// sooner. Changing costs the walk (80 m a minute, as to and from a stop), half
// the next line's wait and a small penalty for the hassle, in minutes.
// Stations closer than `apart` count as one stop: no walk is drawn between them.
export const change = { reach: 800, pace: 80, penalty: 2, apart: 25 };
// How far riders come to a stop, by mode, in straight-line metres. Bus, BRT
// and light rail riders walk, and when the game has the street network
// (data.walk) the walk follows the streets up to radius × walk.detour
// (walk.mjs). Regional and high-speed riders mostly drive or cycle to the
// station, so theirs stays a straight-line reach at 150 m a minute.
export { radius } from "./service-rules.mjs";
export const walked = (mode) => mode < 3;

// The car trip each rider weighs a transit trip against, in minutes, with
// money at the same 3 minutes a dollar as fares. Assumed values, kept here to
// tune; sources in costs.md.
// detour: road distance per straight-line km (US metro road circuity).
// town/open: minutes per road km for the first `near` road km (signals and
//   arterials) and beyond it (freeway), as the game always drove.
// start: minutes to get going and park. busy: up to `most` extra minutes at
//   busy job cells (one a 500 jobs), times the district's traffic.
// fuel: $ per road km (AAA 2025: 13 cents a mile for an average car).
// parking: $ per one-way trip ending in a paid downtown: about half a day of a
//   monthly contract (Austin city garages $200 a month; San Antonio's county
//   garage $12 a day, taken at the same monthly share as Austin's $33 daily
//   maximum), fading to nothing `edge` metres past `r`.
export const drive = {
  detour: 1.25,
  near: 18.75,
  town: 1.92,
  open: 0.784,
  start: 7,
  busy: { per: 500, most: 15 },
  fuel: 0.081,
  minutesPerDollar: 3,
  // A drawn area (area.mjs) has its own downtowns, priced by size in area.py.
  parking: area
    ? area.downtowns.map(({ name, p, r, edge, trip }) => ({ name, p, r, edge, trip }))
    : [
        { name: "Downtown Austin", p: [0, 0], r: 1200, edge: 600, trip: 4.75 },
        { name: "Downtown San Antonio", p: [-72400, 93400], r: 1200, edge: 600, trip: 1.75 },
      ],
};
// Parking a driver pays at the end of a trip to p, in dollars.
export function parkingAt(p) {
  let most = 0;
  for (const z of drive.parking) {
    const d = distance(p, z.p),
      share = d <= z.r ? 1 : Math.max(0, 1 - (d - z.r) / z.edge);
    most = Math.max(most, z.trip * share);
  }
  return most;
}
// Minutes the car trip from a to b costs, money included. jam: the
// destination district's traffic (1 when no line has taken cars off).
export function carMinutes(a, b, jobs = 0, jam = 1) {
  const road = (distance(a, b) / 1000) * drive.detour,
    money = road * drive.fuel + parkingAt(b);
  return (
    drive.start +
    Math.min(drive.busy.most, jobs / drive.busy.per) * jam +
    Math.min(drive.near, road) * drive.town +
    Math.max(0, road - drive.near) * drive.open +
    money * drive.minutesPerDollar
  );
}
// Share of a line's eventual riders who have switched from driving, by months open.
// goals.mjs ramp(): 40% on opening, about 87% at a year, 97% at two.
export const growth = ramp;
// The one adoption layer: share of a line's eventual riders on board in a month.
// Lines saved before opening dates existed count as fully grown.
export const adoption = (line, month) => growth(month - (line.opened ?? -1e3));
// Plain square root: Math.hypot guards against overflow that map distances
// never reach, and costs about a fifth of a forecast (Dec 29 2026).
export const distance = (a, b) => {
  const x = a[0] - b[0],
    y = a[1] - b[1];
  return Math.sqrt(x * x + y * y);
};
export const tile = ([x, y]) =>
  [Math.floor(x / 4000), Math.floor(y / 4000)].join(",");
// The first study area: a 48 km band along I-35 from Round Rock to San Antonio.
// Kept so every district bought in an old save stays inside.
export const corridor = ([x, y]) =>
  !area &&
  y >= -32000 &&
  y < 116000 &&
  Math.abs(x + Math.min(72000, Math.max(0, y * 0.78))) < 24000;
// Guideway $M per km and extra station $M for each way rail track is built.
export const guideway = { surface: 0, cut: 60, deep: 115, elevated: 35 };
export const platform = { surface: 0, cut: 14, deep: 32, elevated: 7 };
// What the same work costs in the US today, as a multiple of the above: about
// 3× for track at ground level, 3.5× on viaducts and in cut-and-cover, 4× in
// deep tunnels (bigger stations, consultants, slow procurement), 1.3× for
// vehicles (Buy America). Bus stops and lanes cost much the same.
export const usToday = {
  road: [1.3, 2],
  surface: 3,
  cut: 3.5,
  elevated: 3.5,
  deep: 4,
  portal: 4,
  fleet: 1.3,
};
// US regional rail track is the average of those multiples and the Travis
// County passenger rail memo (HNTB, 2026: Austin airport to San Antonio on
// new 79-125 mph track in the SH 130 and I-10 medians). The memo's $40M a mile
// at ground level and $80M a mile elevated, plus 45% contingency and 25% soft
// costs, come to about $45M and $90M a km all-in, against the multiples'
// $66M and $200M. Averaged: about $56M and $145M a km. The memo has no
// station, tunnel or cut-and-cover figure, so those keep the multiples.
export const memo = { surface: 45.05, elevated: 90.1 };
usToday.regional = Object.fromEntries(
  Object.entries(memo).map(([k, v]) => {
    const eu = modes[3][2] + guideway[k];
    return [k, (eu * usToday[k] + v) / 2 / eu];
  }),
);
const usOf = (mode, k) => (mode < 2 ? usToday.road[mode] : (usToday[k] ?? 3));
// Track (and the ground works under it) at US prices; stations stay on usOf.
export const usTrackOf = (mode, k) => (mode === 3 && usToday.regional[k]) || usOf(mode, k);
// The 13 counties of the Austin-Round Rock-San Marcos and San Antonio-New
// Braunfels metro areas (region.mjs). Edges are bucketed into 1 km rows so a
// point only casts its ray against the few edges in its row.
const rows = new Map();
for (const r of region.rings)
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const e = [r[i], r[i + 1], r[j], r[j + 1]];
    for (
      let k = Math.floor(Math.min(e[1], e[3]) / 1000);
      k <= Math.floor(Math.max(e[1], e[3]) / 1000);
      k++
    ) {
      if (!rows.has(k)) rows.set(k, []);
      rows.get(k).push(e);
    }
  }
export function metro([x, y]) {
  const [l, t, r, b] = region.bounds;
  if (x < l || x > r || y < t || y > b) return false;
  let yes = false;
  for (const [a, c, e, d] of rows.get(Math.floor(y / 1000)) || [])
    if (c > y !== d > y && x < ((e - a) * (y - c)) / (d - c) + a) yes = !yes;
  return yes;
}
export const inside = (p) => corridor(p) || metro(p);
export function quote(line, owned) {
  const { points, mode, legs } = line;
  const [, , perKm, stop, interval, hour, seats] = modes[mode];
  const longer = longFleet(line), capacity = longer ? Math.floor(seats * 1.4) : seats;
  const [cruise, dwell] = service[mode];
  let km = 0,
    rights = 0,
    track = 0,
    usTrack = 0,
    old = 0,
    saved = 0,
    locked = 0,
    // km on old corridors you don't own yet, and freight km by corridor id.
    spare = 0,
    // $M the ground adds, and km of viaduct and tunnel it forces.
    earth = 0,
    viaduct = 0,
    bored = 0,
    carried = {};
  // A rail line may change construction from leg to leg; a station is built
  // for the deepest (dearest) track it serves.
  const rateOf = (k) => perKm + (mode < 2 ? 0 : (guideway[k] ?? 0));
  const stationOf = (k) => stop + (mode < 2 ? 0 : (platform[k] ?? 0));
  const times = [0],
    legKm = [],
    mine = new Set(owned);
  // Rail runs the curves fitted to its bends, slowing for tight ones.
  let highway = 0, lost = 0, dwellSaved = 0, dispatch = 0;
  if (line.platforms) {
    for (const p of points) if (platformAt(line, p)?.pulse) dispatch += 0.006;
  }
  for (let i = 1; i < points.length; i++) {
    const before = km;
    let leg = legs?.[i - 1] || [points[i - 1], points[i]];
    if (mode >= 2 && leg.length > 2) {
      leg = curve(leg, mode);
      lost += slowdown(legs[i - 1], cruise).lost;
    }
    const kind = kindAt(line, i - 1),
      height = mode >= 2 ? heightAt(line, i-1) : 0,
      // Deeper shafts and excavation. Elevated pier height is priced
      // against actual ground by terrain. Flat maps use the same 3%/m.
      extra = kind === "deep" || kind === "cut"
        ? Math.max(0, Math.abs(height) - Math.abs(depthOf[kind])) * guideway[kind] * 0.03
        : kind === "elevated" && !hasTerrain() ? Math.max(0,height-8) * guideway.elevated * 0.03 : 0,
      rate = rateOf(kind) + extra,
      // Rail along an old corridor you own needs no rights or districts; at
      // surface level the graded bed is there too, so the base track costs
      // less, and light rail or regional track carries freight at night.
      cut = kind === "surface" ? perKm * reuse.surface : 0,
      haul = kind === "surface" && freight.modes.includes(mode) && !line.nofreight;
    // The ground: fill, cuts, viaducts and tunnels where hills and valleys
    // are steeper than its trains climb (terrain.mjs).
    if (mode >= 2) {
      const g = groundWorks(leg, kind, mode, guideway, height);
      if (g.cost) {
        track += g.cost;
        usTrack += g.cost * usTrackOf(mode, kind);
        earth += g.cost;
        viaduct += g.viaduct;
        bored += g.tunnel;
      }
    }
    for (let j = 1; j < leg.length; j++) {
      const a = leg[j - 1],
        b = leg[j],
        length = distance(a, b) / 1000;
      km += length;
      track += length * rate;
      usTrack += length * rate * usTrackOf(mode, kind);
      const n = Math.ceil(length * 50);
      for (let k = 0; k < n; k++) {
        const x = a[0] + ((b[0] - a[0]) * (k + 0.5)) / n,
          y = a[1] + ((b[1] - a[1]) * (k + 0.5)) / n;
        const free = mine.has(tile([x, y])),
          c = mode >= 2 ? corridorAt(x, y) : null;
        if (c && owns(c)) {
          old += length / n;
          track -= (length / n) * cut;
          usTrack -= (length / n) * cut * usTrackOf(mode, kind);
          saved += (length / n) * (cut + (free ? 0 : 2));
          if (haul) carried[c.id] = (carried[c.id] || 0) + length / n;
          continue;
        }
        if (c) spare += length / n;
        if (!free) {
          locked += length / n;
          rights += length / n;
        }
      }
    }
    legKm.push(km - before);
    // Each segment gets half the boarding time at either end.
    if (line.platforms) {
      if (platformAt(line, points[i - 1])?.level) dwellSaved += dwell * 0.15;
      if (platformAt(line, points[i])?.level) dwellSaved += dwell * 0.15;
    }
    if (mode < 2) highway += Math.min(km-before, Math.max(0, designAt(line,i-1)?.highway || 0));
    times.push(((km-highway)*60)/cruise + highway*60/80 + i*dwell + lost - dwellSaved);
  }
  let stations = 0,
    usStations = 0;
  for (let i = 0; i < points.length; i++) {
    const at = [
      i > 0 ? kindAt(line, i - 1) : null,
      i < points.length - 1 ? kindAt(line, i) : null,
      points.length < 2 ? kindAt(line, 0) : null,
    ].filter(Boolean);
    let best = 0,
      us = 0;
    for (const k of at)
      if (stationOf(k) >= best) (best = stationOf(k)), (us = best * usOf(mode, k));
    stations += best;
    usStations += us;
  }
  const levels = changes(line),
    // Each change of level also needs its ramp, built like the track at the
    // station's level (a retained cut down, or a rising viaduct), at 60%.
    slopes = mode >= 2 ? ramps(line, (i) => legKm[i] || 0) : [],
    portals =
      levels.reduce((a, v) => a + v.cost, 0) +
      slopes.reduce((a, v) => {
        const k = Math.abs(depthOf[v.from]) > Math.abs(depthOf[v.to]) ? v.from : v.to;
        return a + (Math.min(v.need, Math.max(0, v.have)) / 1000) * (guideway[k] ?? 0) * 0.6;
      }, 0);
  // Per-km and per-stop figures average over the line; before any track they
  // show the construction chosen.
  const rate = km ? track / km : rateOf(kindAt(line, 0)),
    station = points.length ? stations / points.length : stationOf(kindAt(line, 0));
  // Build cost buys the standard fleet. Running costs and capacity follow the
  // line's own minutes between departures (fleet.mjs), which change with demand.
  const cycle = cycleOf(times),
    fleet = vehicles(cycle, interval),
    minutes = every(line),
    running = vehicles(cycle, minutes),
    hauled = Object.values(carried).reduce((a, v) => a + v, 0),
    // Freight takes the last hour: no trains then (rush.mjs night).
    late = hauled >= freight.least ? night.hours : 0;
  const eu =
      (track + stations + portals + rights * 2 + fleet * [0.65, 1, 5, 9, 32][mode]) * tune.cost,
    us = (historicalCost(line, km, running) ??
      (usTrack +
        usStations +
        portals * usToday.portal +
        rights * 2 +
        fleet * [0.65, 1, 5, 9, 32][mode] * usToday.fleet)) *
      tune.cost;
  return {
    km,
    highway,
    rate,
    station,
    times,
    rights,
    // km over districts not yet unlocked, old corridors included.
    locked,
    // km on old rail corridors you own and $M those saved, km on ones you
    // don't, and freight km by corridor (corridors.mjs).
    old,
    saved,
    spare,
    carried: late ? carried : {},
    freight: late ? hauled : 0,
    night: late,
    portals,
    levels,
    // Level changes whose ramp has no room in its stretch.
    steep: slopes.filter((v) => !v.ok),
    earth,
    viaduct,
    bored,
    // Settings (settings.mjs) pick the price basis and scale the work; the
    // defaults are high-wage Europe prices as they are.
    cost: tune.prices === "us" ? us : eu,
    // The same line at today's US prices, and at high-wage Europe prices.
    us,
    eu,
    expense: (observedFor(line)
      ? observedFor(line).hourly * observedFor(line).hours
      : running * hour * (16 - late) * 30) / 1e6 * (longer ? 1.19 : 1)
      + dispatch + (line.reserveFleet ? standbyCost(running, hour) : 0),
    capacity,
    // Riders a day that fill the busiest rush hour (rush.mjs). An off-peak
    // discount spreads riders out, so more fit.
    limit: full(line, capacity, minutes, late),
    cycle,
    every: minutes,
    fleet: running,
    curves: lost,
  };
}

function aged(q, w) {
  q.condition = w.condition;
  if (w.condition < 1) {
    q.expense *= w.cost;
    q.times = q.times.map((t) => t * w.slow);
  }
  return q;
}

function delayed(q, l) {
  const late = l.late || 0,
    end = q.times.at(-1) || 0;
  if (late > 0 && end > 0) {
    q.times = q.times.map((t) => t * (1 + late / end));
    const cycle = cycleOf(q.times),
      fleet = vehicles(cycle, q.every);
    q.expense *= fleet / (q.fleet || 1);
    q.cycle = cycle;
    q.fleet = fleet;
  }
  return q;
}

// Who rides besides commuters (region.py trips(), trips.bin: 4 bytes a zone).
// noCar: workers with no car at home; homes: households with no car; rate:
// errand trips (shops, school, doctor) against the region; draw: how much a
// zone's jobs are shops, food, schools, health care and leisure.
// Calibrated in Dec 2026 so the CapMetro and VIA starts (scenario.mjs) come
// near the weekday boardings in their 2024 NTD profiles.
export const others = {
  // Errand trips for every commute trip, before rate and draw.
  errands: 0.6,
  // Minutes a rider with no car would give up before driving was an option
  // (a lift, a taxi, walking): their trips mostly go by transit if it serves them.
  nocar: 55,
};
export function decodeTrips(bytes, n) {
  if (!bytes || bytes.length < 4 * n) return null;
  const noCar = new Float32Array(n),
    homes = new Float32Array(n),
    rate = new Float32Array(n),
    draw = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    noCar[i] = bytes[4 * i] / 255;
    homes[i] = bytes[4 * i + 1] / 255;
    rate[i] = bytes[4 * i + 2] / 40;
    draw[i] = bytes[4 * i + 3] / 60;
  }
  return { noCar, homes, rate, draw };
}
// flows: [home, work, count, …] triples (commutes.bin), or the packed links
// another census made ({ start, flat }), which is what goes to the worker.
// links[a] is a view [work, count, work, count, …] into one flat array: a big
// map (the Northeast has 12M home–work pairs) keeps them in about 8 bytes a
// pair instead of hundreds of thousands of small arrays, in the same order.
export function census(zones, flows, trips = null) {
  const Z = zones.length,
    home = zones.map(() => 0),
    work = home.slice();
  // (Plain arrays have a flat() method, so the packed form is told by start.)
  let start = flows?.start,
    flat = start && flows.flat;
  if (!start) {
    start = new Uint32Array(Z + 1);
    for (let i = 0; i < flows.length; i += 3) start[flows[i] + 1]++;
    for (let a = 0; a < Z; a++) start[a + 1] += start[a];
    const whole = ArrayBuffer.isView(flows) && !(flows instanceof Float32Array || flows instanceof Float64Array);
    flat = whole ? new Uint32Array(2 * start[Z]) : new Float64Array(2 * start[Z]);
    const at = start.slice(0, Z);
    for (let i = 0; i < flows.length; i += 3) {
      const k = 2 * at[flows[i]]++;
      flat[k] = flows[i + 1];
      flat[k + 1] = flows[i + 2];
    }
  }
  let total = 0;
  const links = new Array(Z);
  for (let a = 0; a < Z; a++) {
    const row = (links[a] = flat.subarray(2 * start[a], 2 * start[a + 1]));
    for (let j = 0; j < row.length; j += 2) {
      home[a] += row[j + 1];
      work[row[j]] += row[j + 1];
      total += row[j + 1];
    }
  }
  const survey=decodeTrips(trips, zones.length);
  const noCarWorkers=survey ? home.reduce((n,h,i)=>n+h*survey.noCar[i],0) : 0;
  return { zones, home, work, links, total, trips: survey, noCarWorkers, packed: { start, flat } };
}

// Zones bucketed into 1 km cells so each stop only checks nearby zones.
const grids = new WeakMap();
function grid(zones) {
  let g = grids.get(zones);
  if (g) return g;
  g = new Map();
  zones.forEach(([x, y], id) => {
    const k = cell(x, y);
    if (!g.has(k)) g.set(k, []);
    g.get(k).push(id);
  });
  grids.set(zones, g);
  return g;
}
const cell = (x, y) =>
  (Math.floor(x / 1000) + 2048) * 8192 + Math.floor(y / 1000) + 2048;
function near(zones, [x, y], r, visit) {
  const g = grid(zones),
    r2 = r * r;
  for (let a = Math.floor((x - r) / 1000); a <= Math.floor((x + r) / 1000); a++)
    for (
      let b = Math.floor((y - r) / 1000);
      b <= Math.floor((y + r) / 1000);
      b++
    ) {
      const ids = g.get((a + 2048) * 8192 + b + 2048);
      if (ids)
        for (const id of ids) {
          const dx = zones[id][0] - x,
            dy = zones[id][1] - y,
            d2 = dx * dx + dy * dy;
          if (d2 < r2) visit(id, Math.sqrt(d2));
        }
    }
}
function nearest(zones, p) {
  for (let r = 400; r < 400000; r *= 2) {
    let best = Infinity,
      id = -1;
    near(zones, p, r, (k, d) => {
      if (d < best) {
        best = d;
        id = k;
      }
    });
    if (id >= 0) return id;
  }
  return -1;
}

// Riders route over the whole network: walk to a stop, wait, ride, change
// lines where stations sit close together, and walk from the last stop.
// Generalized minutes include fares (3 minutes per dollar): the boarding fare,
// what distance or zone fares add for each stretch ridden, and on a change the
// difference to a dearer boarding fare. Off-peak discounts count at the
// average price riders pay (fares.mjs). Pure and DOM-free.
export function routes(lines, stats, price = prices(lines)) {
  const base = [];
  let n = 0;
  lines.forEach((l) => {
    base.push(n);
    n += l.points.length;
  });
  const line = new Int16Array(n),
    stop = new Int16Array(n),
    X = new Float64Array(n),
    Y = new Float64Array(n),
    adj = Array.from({ length: n }, () => []);
  lines.forEach((l, i) => {
    const { times } = stats[i];
    for (let k = 0; k < l.points.length; k++) {
      const u = base[i] + k;
      line[u] = i;
      stop[u] = k;
      [X[u], Y[u]] = l.points[k];
      if (k) {
        const t = times[k] - times[k - 1],
          L = price[i].ladder,
          c = t + Math.abs(L[k] - L[k - 1]) * 3;
        adj[u].push(u - 1, c, t);
        adj[u - 1].push(u, c, t);
      }
    }
  });
  const wait = lines.map((l, i) => (stats[i].every ?? modes[l.mode][4]) / 2);
  const r2 = change.reach * change.reach;
  for (let u = 0; u < n; u++) {
    const x = X[u],
      y = Y[u];
    for (let v = u + 1; v < n; v++) {
      if (line[u] === line[v]) continue;
      const d2 = (X[v] - x) ** 2 + (Y[v] - y) ** 2;
      if (d2 > r2) continue;
      const distance = Math.sqrt(d2),
        walk = distance / change.pace + change.penalty,
        fu = price[line[u]].base,
        fv = price[line[v]].base;
      adj[u].push(v, walk + transferWait(lines[line[v]], lines[line[v]].points[stop[v]], wait[line[v]], distance) + Math.max(0, fv - fu) * 3, 0);
      adj[v].push(u, walk + transferWait(lines[line[u]], lines[line[u]].points[stop[u]], wait[line[u]], distance) + Math.max(0, fu - fv) * 3, 0);
    }
  }
  const time = new Float32Array(n * n).fill(Infinity),
    ride = new Float32Array(n * n),
    from = new Int32Array(n * n).fill(-1),
    heap = new Int32Array(n * 8 + 8),
    done = new Uint8Array(n);
  for (let s = 0; s < n; s++) {
    const o = s * n;
    done.fill(0);
    time[o + s] = 0;
    let size = 0;
    const push = (v) => {
      let i = size++;
      heap[i] = v;
      while (i) {
        const p = (i - 1) >> 1;
        if (time[o + heap[p]] <= time[o + v]) break;
        heap[i] = heap[p];
        i = p;
      }
      heap[i] = v;
    };
    const pop = () => {
      const top = heap[0],
        last = heap[--size];
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= size) break;
        if (c + 1 < size && time[o + heap[c + 1]] < time[o + heap[c]]) c++;
        if (time[o + heap[c]] >= time[o + last]) break;
        heap[i] = heap[c];
        i = c;
      }
      heap[i] = last;
      return top;
    };
    push(s);
    while (size) {
      const u = pop();
      if (done[u]) continue;
      done[u] = 1;
      const e = adj[u],
        tu = time[o + u];
      for (let j = 0; j < e.length; j += 3) {
        const v = e[j],
          t = tu + e[j + 1];
        if (t < time[o + v] && !done[v] && size < heap.length) {
          time[o + v] = t;
          ride[o + v] = ride[o + u] + e[j + 2];
          from[o + v] = u;
          push(v);
        }
      }
    }
  }
  const paths = new Map();
  // Lines boarded on the best path from node s to node e, in order.
  // p.walks lists [from node, to node] for each change made on foot between
  // stations apart (not a shared stop).
  function path(s, e) {
    const key = s * n + e;
    let p = paths.get(key);
    if (p) return p;
    p = [line[e]];
    const walks = [],
      o = s * n,
      apart = change.apart * change.apart;
    for (let v = e; v !== s; ) {
      const u = from[o + v];
      if (u < 0) break;
      if (line[u] !== line[v]) {
        p.push(line[u]);
        if ((X[v] - X[u]) ** 2 + (Y[v] - Y[u]) ** 2 > apart) walks.push(v, u);
      }
      v = u;
    }
    p.reverse();
    p.walks = walks.reverse();
    paths.set(key, p);
    return p;
  }
  // The stretches ridden from node s to node e: out gets [on, off, on, off, ...]
  // in travel order, one pair per line. Not cached: read once per trip.
  function legs(s, e, out) {
    out.length = 0;
    const o = s * n;
    let off = e;
    for (let v = e; v !== s; ) {
      const u = from[o + v];
      if (u < 0) break;
      if (line[u] !== line[v]) {
        out.push(off, v);
        off = u;
      }
      v = u;
    }
    out.push(off, s);
    return out.reverse();
  }
  return { n, base, line, stop, X, Y, time, ride, path, legs, wait, price };
}

// Each zone's 4 km district, for traffic.
const districts = new WeakMap();
function district(zones) {
  let d = districts.get(zones);
  if (d) return d;
  const keys = [],
    index = new Map(),
    of = new Int32Array(zones.length);
  zones.forEach((z, i) => {
    const k = tile(z);
    if (!index.has(k)) index.set(k, keys.push(k) - 1);
    of[i] = index.get(k);
  });
  d = { keys, of };
  districts.set(zones, d);
  return d;
}

// Each airport's terminal zone (its own jobs cell, see airports.mjs) and the
// share of its passengers from every zone: people who live or work there,
// fading over air.reach metres. Shares
// below air.min of the busiest zone's are dropped to keep forecasts quick.
const catchments = new WeakMap();
function catchment(data, zones) {
  let c = catchments.get(data);
  if (c) return c;
  c = airports.map(({ terminal: p }) => {
    const weight = new Float32Array(zones.length);
    let total = 0,
      top = 0;
    for (let b = 0; b < zones.length; b++) {
      const w =
        (data.home[b] + data.work[b]) *
        Math.exp(
          -Math.hypot(zones[b][0] - p[0], zones[b][1] - p[1]) / air.reach,
        );
      weight[b] = w;
      total += w;
      top = Math.max(top, w);
    }
    for (let b = 0; b < zones.length; b++)
      weight[b] = weight[b] < top * air.min ? 0 : weight[b] / total;
    return { id: nearest(zones, p), weight };
  });
  catchments.set(data, c);
  return c;
}

// state.traffic is last forecast's result.traffic: the share of each district's
// commuters still driving. Fewer cars make driving there a little quicker.
// Each zone's pull on new homes and jobs from across the region: the same sum
// every month and every fare tried, so it is worked out once per zone.
const pulls = new WeakMap();
function pull(data, id) {
  let m = pulls.get(data);
  if (!m) pulls.set(data, (m = new Map()));
  let t = m.get(id);
  if (t) return t;
  const { zones, home, work } = data,
    [x, y] = zones[id],
    near = new Float64Array(zones.length);
  t = [0, 0, near];
  for (let b = 0; b < zones.length; b++) {
    const d = (near[b] = Math.exp(
      -Math.hypot(zones[b][0] - x, zones[b][1] - y) / 11000,
    ));
    t[0] += work[b] * d;
    t[1] += home[b] * d;
  }
  // About 185 KB a zone: keep the newest 64.
  if (m.size >= 64) m.delete(m.keys().next().value);
  m.set(id, t);
  return t;
}
// Share routing, street access and traffic with the on-demand trip inspector.
export function commuteNetwork(state, data) {
  const { lines, owned, month = 0, traffic = {} } = state, { zones } = data;
  const area = district(zones),
    jam = area.keys.map((k) => traffic[k] ?? 1);
  // Worn lines cost more to run and run slower until renewed (renewal.mjs).
  // Lines that ran late last month (rush.mjs) keep part of it: slower trips
  // and more vehicles to hold the timetable.
  const stats = lines.map((l) => ({
    ...delayed(aged(quote(l, owned), lineWear(l, month, state.sandbox)), l),
    rides: 0,
    market: 0,
    transfers: 0,
    potential: 0,
    discount: 0,
    extra: 0,
  }));
  const price = prices(lines),
    net = routes(lines, stats, price);
  // access[zone] = flat [node, minutes to stand on the platform, ...]
  const access = new Array(zones.length),
    served = [],
    seen = new Float64Array(zones.length).fill(Infinity),
    stopOf = new Int32Array(zones.length);
  // Riders walk along the streets when the game has them (walk.mjs).
  const onFoot = data.walk,
    within = (p, r, visit) => near(zones, p, r, visit);
  lines.forEach(({ points, mode }, i) => {
    const touched = [],
      commuter = mode === 3 && lines[i].real,
      pace = mode >= 3 && !commuter ? 150 : 80,
      fare = price[i].base;
    points.forEach((p, k) => {
      const reach = (id, d) => {
        if (seen[id] === Infinity) touched.push(id);
        if (d < seen[id]) {
          seen[id] = d;
          stopOf[id] = k;
        }
      };
      // Commuter services in a local network use station walks and
      // explicit bus transfers, not regional drive access at both ends.
      const r = stationRadius(lines[i], p, commuter ? 2 : mode);
      // Rail-only scenarios lack the local bus network. Allow a feeder
      // journey including access walk, half a headway and a transfer.
      if (lines[i].feeders)
        near(zones, p, 4828, (id, d) => {
          const bus = d * walk.detour * 60 / (modes[0][1] * 1000);
          reach(id, 80 * (10 + 15 + change.penalty + bus));
        });
      if (onFoot && (walked(mode) || commuter))
        walkshed(onFoot, zones, p, r * walk.detour, within, reach, platformAt(lines[i], p)?.crossings);
      else near(zones, p, r, reach);
    });
    for (const id of touched) {
      const k = stopOf[id],
        d = seen[id];
      seen[id] = Infinity;
      if (!access[id]) (served.push(id), (access[id] = []));
      access[id].push(
        net.base[i] + k,
        d / pace + net.wait[i] + fare * 3,
        d / pace,
      );
    }
  });
  return { area, jam, stats, price, net, access, served };
}
// One forecast's trips between zones, in a form that helper workers
// (pairs.mjs) can share: each zone's stops as flat rows of [node, minutes to
// stand on the platform, minutes walking], and the network's best times.
export function pairContext(net, access, zones, work, jam, of, T) {
  const start = new Int32Array(zones.length + 1);
  let size = 0;
  for (let z = 0; z < zones.length; z++) {
    start[z] = size;
    size += access[z] ? access[z].length : 0;
  }
  start[zones.length] = size;
  const vals = new Float64Array(size);
  for (let z = 0; z < zones.length; z++) if (access[z]) vals.set(access[z], start[z]);
  return { N: net.n, time: net.time, ride: net.ride, start, vals, zones, work, jam, of, T };
}
// n people (commuters: 1.6 trips a weekday) from zone a to zone b: the best
// transit trip and the share who take it against driving. Pure, so helper
// workers give the very same numbers. Fills out with [riders to b's
// district, riders, market, work trips, no-car trips, car km] (the last three
// only when cw, the census commuting pass) and returns the trip's
// boarding * N + alighting node key, or −1 with no trip.
export function pairTrip(c, a, b, n, cw, out) {
  if (a === b) return -1;
  const { N, time, ride, start: S, vals: V, zones, T } = c,
    a0 = S[a],
    a1 = S[a + 1],
    e0 = S[b],
    e1 = S[b + 1];
  if (a0 === a1 || e0 === e1) return -1;
  let best = Infinity,
    key = -1;
  for (let i = a0; i < a1; i += 3) {
    const o = V[i] * N,
      first = V[i + 1];
    for (let j = e0; j < e1; j += 3) {
      const k = o + V[j];
      if (!(ride[k] > 0)) continue;
      const t = first + time[k] + V[j + 2];
      if (t < best) {
        best = t;
        key = k;
      }
    }
  }
  if (key < 0) return -1;
  const k = 1.6,
    car = carMinutes(zones[a], zones[b], c.work[b], c.jam[c.of[b]]),
    gap = best - car,
    pick = 1 / (1 + Math.exp(gap / 10));
  let r = n * k * pick,
    market = n,
    reach = r;
  // Riders with no car mostly go by transit when it serves them at all
  // (trips.bin, census()).
  if (T) {
    const free = 1 / (1 + Math.exp((gap - others.nocar) / 10)),
      z = T.noCar[a],
      h = T.homes[a],
      more = others.errands * T.rate[a] * T.draw[b];
    r = n * k * ((1 - z) * pick + z * free);
    reach = r;
    r += n * k * more * ((1 - h) * pick + h * free);
    market = n * (1 + more);
  }
  out[0] = reach;
  out[1] = r;
  out[2] = market;
  if (cw) {
    const w = n * k,
      noCar = T ? T.noCar[a] : 0,
      drove = w * (1 - noCar) * pick,
      free = noCar ? (w * noCar) / (1 + Math.exp((gap - others.nocar) / 10)) : 0;
    out[3] = drove + free;
    out[4] = free;
    out[5] = (drove * distance(zones[a], zones[b])) / 1000;
  }
  return key;
}
// Helper workers for pairTrip (pairs.mjs), set by the forecast worker when
// the page can share memory between threads. null: every trip on this thread.
let pairRunner = null;
export function setPairs(runner) {
  pairRunner = runner;
}

export function forecast(state, data) {
  const { lines, sites, owned, manager, month = 0, cut } = state;
  const { zones, home, work, links } = data,
    T = data.trips;
  const { area, jam, stats, price, net, access, served } = commuteNetwork(state, data),
    arrive = new Float64Array(area.keys.length),
    jobs = new Float64Array(area.keys.length),
    // A service cut below zero cash loses riders on every line.
    ages = lines.map(
      (l) => adoption(l, month) * (cut ? rules.cutRides : 1) * tune.riders,
    );
  const
    // Distance or zone fares on any line: work out what each stretch added.
    staged = price.some((v) => !v.flat),
    stretch = [];
  const added = new Map();
  for (const s of sites) {
    if (s.phase !== "open") continue;
    const id = nearest(zones, s.p);
    const a = added.get(id) || [0, 0];
    a[0] += s.residents * (s.occupancy ?? 1);
    a[1] += s.jobs * (s.occupancy ?? 1);
    added.set(id, a);
  }
  // Employers that picked a site by your stations (growth.mjs) bring their
  // jobs once the campus opens.
  for (const c of state.growth?.campuses || []) {
    if (c.opens > month) continue;
    const id = nearest(zones, c.p);
    const a = added.get(id) || [0, 0];
    a[1] += c.jobs;
    added.set(id, a);
  }
  const N = net.n,
    // Riders and potential riders by boarding node * N + alighting node.
    flow = new Float64Array(N * N),
    pool = new Float64Array(N * N),
    zoneTrips = new Float32Array(zones.length);
  // Only detailed forecasts need the regional report. Count the census
  // commuting pass before adding development, errands and air passengers.
  let countWork = !!state.detail, workTrips = 0, noCarTrips = 0, carKm = 0;
  // Commuters, then new development's trips, each from zone a to zone b over
  // the best transit trip against driving (pairTrip). With helper workers
  // (pairs.mjs) the trips are worked out on several cores, then added up
  // here in the same order, so the totals don't change.
  const pc = pairContext(net, access, zones, work, jam, area.of, T),
    one = new Float64Array(6);
  function take(a, b, key, o, cw) {
    arrive[area.of[b]] += o[0];
    if (cw) {
      workTrips += o[3];
      noCarTrips += o[4];
      carKm += o[5];
    }
    flow[key] += o[1];
    pool[key] += o[2];
    zoneTrips[a] += o[1];
  }
  function eachTrip(visit) {
    for (const a of served) {
      const row = links[a];
      for (let j = 0; j < row.length; j += 2) visit(a, row[j], row[j + 1], countWork);
    }
    // New projects use a separate gravity approximation, including unreachable destinations.
    for (const [id, counts] of added) {
      if (!access[id]) continue;
      counts.forEach((count, k) => {
        if (!count) return;
        const from = k ? home : work,
          p = pull(data, id),
          total = p[k],
          near = p[2];
        if (!total) return;
        for (const b of served) {
          const w = (from[b] * near[b]) / total;
          visit(k ? b : id, k ? id : b, count * w, false);
        }
      });
    }
  }
  const shared = pairRunner && pairRunner.ready() ? pairRunner : null;
  let done = false;
  if (shared) {
    let J = 0,
      jobs = new Float64Array(4 * 65536);
    eachTrip((a, b, n, cw) => {
      if (4 * J + 4 > jobs.length) {
        const more = new Float64Array(jobs.length * 2);
        more.set(jobs);
        jobs = more;
      }
      jobs[4 * J] = a;
      jobs[4 * J + 1] = b;
      jobs[4 * J + 2] = n;
      jobs[4 * J + 3] = cw ? 1 : 0;
      J++;
    });
    const res = J >= shared.least ? shared.run(pc, jobs, J) : null;
    if (res) {
      const { keys, vals } = res;
      for (let q = 0; q < J; q++) {
        const key = keys[q];
        if (key >= 0) take(jobs[4 * q], jobs[4 * q + 1], key, vals.subarray(6 * q, 6 * q + 6), jobs[4 * q + 3] === 1);
      }
      done = true;
    } else {
      for (let q = 0; q < J; q++) {
        const a = jobs[4 * q], b = jobs[4 * q + 1], cw = jobs[4 * q + 3] === 1,
          key = pairTrip(pc, a, b, jobs[4 * q + 2], cw, one);
        if (key >= 0) take(a, b, key, one, cw);
      }
      done = true;
    }
  }
  if (!done)
    eachTrip((a, b, n, cw) => {
      const key = pairTrip(pc, a, b, n, cw, one);
      if (key >= 0) take(a, b, key, one, cw);
    });
  countWork = false;
  // Riders from zone a to zone b over the best transit trip (best minutes,
  // boarding * N + alighting node key) against driving, for air passengers:
  // one trip each way, tallied by node pair in into.
  function settle(a, b, n, best, key, k = 1.6, into = null) {
    const car = carMinutes(zones[a], zones[b], work[b], jam[area.of[b]]),
      gap = best - car,
      pick = 1 / (1 + Math.exp(gap / 10));
    let r = n * k * pick,
      market = n;
    // Commuters and errands (not air passengers): riders with no car mostly
    // go by transit when it serves them at all (trips.bin, census()).
    if (T && !into) {
      const free = 1 / (1 + Math.exp((gap - others.nocar) / 10)),
        z = T.noCar[a],
        h = T.homes[a],
        more = others.errands * T.rate[a] * T.draw[b];
      r = n * k * ((1 - z) * pick + z * free);
      arrive[area.of[b]] += r;
      r += n * k * more * ((1 - h) * pick + h * free);
      market = n * (1 + more);
    } else arrive[area.of[b]] += r;
    flow[key] += r;
    pool[key] += market;
    zoneTrips[a] += r;
    if (into) into[key] += r;
    return r;
  }
  // Air passengers: half arrive at the terminal from across the region, half
  // leave it, spread by where people live and work. Every trip shares the
  // terminal end, so each node's best time to and from it is found once.
  // Air riders board only at a stop at the terminal itself (air.walk), the
  // way real airport stations sit at the terminal doors.
  const atGate = (port) => {
    const T = [];
    lines.forEach(({ points }, i) => {
      let k = -1,
        d = air.walk;
      points.forEach((p, j) => {
        const e = Math.hypot(p[0] - port.terminal[0], p[1] - port.terminal[1]);
        if (e < d) (d = e), (k = j);
      });
      if (k >= 0) T.push(net.base[i] + k, d / 80 + net.wait[i] + price[i].base * 3, d / 80);
    });
    return T.length ? T : null;
  };
  const flights = airports.map((port, i) => {
    const { id, weight } = catchment(data, zones)[i],
      trips = daily(port),
      T = atGate(port),
      into = T ? new Float32Array(N * N) : null;
    if (into) {
      const to = new Float64Array(N).fill(Infinity),
        toKey = new Int32Array(N).fill(-1),
        from = new Float64Array(N).fill(Infinity),
        fromKey = new Int32Array(N).fill(-1);
      for (let u = 0; u < N; u++)
        for (let j = 0; j < T.length; j += 3) {
          const k = u * N + T[j];
          if (net.ride[k] > 0 && net.time[k] + T[j + 2] < to[u]) {
            to[u] = net.time[k] + T[j + 2];
            toKey[u] = k;
          }
          const q = T[j] * N + u;
          if (net.ride[q] > 0 && T[j + 1] + net.time[q] < from[u]) {
            from[u] = T[j + 1] + net.time[q];
            fromKey[u] = q;
          }
        }
      for (const b of served) {
        const w = weight[b];
        if (!w || b === id) continue;
        const n = (trips * w) / 2,
          A = access[b];
        let go = Infinity,
          goKey = -1,
          back = Infinity,
          backKey = -1;
        for (let j = 0; j < A.length; j += 3) {
          const u = A[j];
          if (A[j + 1] + to[u] < go) {
            go = A[j + 1] + to[u];
            goKey = toKey[u];
          }
          if (from[u] + A[j + 2] < back) {
            back = from[u] + A[j + 2];
            backKey = fromKey[u];
          }
        }
        if (goKey >= 0) settle(b, id, n, go + air.bags, goKey, 1, into);
        if (backKey >= 0) settle(id, b, n, back + air.bags, backKey, 1, into);
      }
    }
    return { code: port.code, trips: Math.round(trips), riders: 0, into };
  });
  const flying = flights.filter((v) => v.into);
  const used = [];
  let settled = 0;
  for (let key = 0; key < flow.length; key++) {
    if (!pool[key]) continue;
    const p = net.path(Math.floor(key / N), key % N);
    let g = 1;
    for (const i of p) g = Math.min(g, ages[i]);
    const r = flow[key] * g;
    settled += flow[key];
    used.push(key, r, p);
    let up = 0;
    for (const v of flying) up += v.into[key];
    up = (up / flow[key]) * r;
    let paid = 0;
    if (staged) net.legs(Math.floor(key / N), key % N, stretch);
    for (let q = 0; q < p.length; q++) {
      const i = p[q],
        st = stats[i],
        fare = price[i].base;
      if (staged && !price[i].flat) {
        const L = price[i].ladder;
        st.extra +=
          r * Math.abs(L[net.stop[stretch[2 * q + 1]]] - L[net.stop[stretch[2 * q]]]);
      }
      st.market += pool[key];
      st.rides += r;
      st.potential += flow[key];
      if (p.length > 1) st.transfers += r;
      if (up) st.air = (st.air || 0) + up;
      st.discount += r * (fare - Math.max(0, fare - paid));
      paid = Math.max(paid, fare);
    }
  }
  intercity(lines, stats, data, ages, price);
  if (cut) for (const t of stats) t.expense *= rules.cutCost;
  const lots = parking(sites, lines, stats);
  let rides = 0,
    trips = 0,
    farebox = 0,
    ops = 0;
  const kept = stats.map((s, i) => {
    // Rush hour (rush.mjs): vehicles fill at the busiest hours, riders who
    // can't board or find it too tight drive instead, and packed vehicles run
    // late. Worn or overworked fleets break down more.
    const raw = s.rides,
      l = lines[i],
      seats = s.capacity,
      day = crowd(l, seats, s.every, raw, s.night),
      fault = breaks(l.mode, s.fleet, s.condition ?? 1, day.top),
      capped = Math.round(day.rides);
    // Riders who would come if there were room: the fleet scaler reads this.
    s.demand = Math.round(raw);
    s.rides = capped;
    s.potential = Math.round(crowd(l, seats, s.every, s.potential, s.night).rides);
    s.rush = day.fill;
    s.top = Math.round(day.top * 100) / 100;
    s.late = Math.round((day.late + fault.late * (l.reserveFleet ? 0.25 : 1)) * 100) / 100;
    s.breakdowns = Math.round(fault.n * 100) / 100;
    // Clearing and repairing breakdowns: counted with running costs in ops.
    s.repairs = fault.cost;
    s.transfers = Math.round(s.transfers * (raw ? capped / raw : 0));
    if (s.air) s.air = Math.round(s.air * (raw ? capped / raw : 0));
    return raw ? capped / raw : 1;
  });
  // Riders who walk between nearby stations to change lines, by from/to node.
  const walking = new Map(),
    // Riders boarding or leaving at each stop node.
    use = new Float64Array(N);
  for (let j = 0; j < used.length; j += 3) {
    let f = 1;
    const p = used[j + 2];
    for (const i of p) f = Math.min(f, kept[i]);
    // Rides count like the agencies count them: one each time a rider
    // boards (a trip with a change is two rides). Fares are paid once.
    rides += used[j + 1] * f * p.length;
    trips += used[j + 1] * f;
    use[Math.floor(used[j] / N)] += used[j + 1] * f;
    use[used[j] % N] += used[j + 1] * f;
    for (const v of flying)
      if (v.into[used[j]])
        v.riders += (used[j + 1] * f * v.into[used[j]]) / flow[used[j]];
    for (let w = 0; w < p.walks.length; w += 2) {
      const k = p.walks[w] * N + p.walks[w + 1];
      walking.set(k, (walking.get(k) || 0) + used[j + 1] * f);
    }
  }
  // Station numbers cost a few milliseconds, so only full monthly forecasts
  // (state.detail) work them out, not route previews or fare tests.
  const stations = state.detail ? board(lines, stats, net, used, kept) : null;
  // Air passengers riding, after ramp-up and crowding, per airport.
  const ports = flights.map(({ code, trips, riders }) => ({
    code,
    trips,
    riders: Math.round(riders),
  }));
  // [from x, from y, to x, to y, riders], busiest first.
  const walks = [...walking]
    .filter(([, r]) => r >= 1)
    .map(([k, r]) => {
      const u = Math.floor(k / N),
        v = k % N;
      return [net.X[u], net.Y[u], net.X[v], net.Y[v], Math.round(r)];
    })
    .sort((a, b) => b[4] - a[4]);
  stats.forEach((s, i) => {
    rides += ((s.park || 0) + (s.intercity || 0)) * kept[i];
    trips += ((s.park || 0) + (s.intercity || 0)) * kept[i];
    const raw = s.rides / (kept[i] || 1);
    s.revenue =
      (s.rides *
        22 *
        (price[i].base + (raw ? (s.extra - s.discount) / raw : 0))) /
      1e6;
    // Prior receipts per boarding already include free transfers and passes.
    if (observedFor(lines[i]) && price[i].flat)
      s.revenue = s.rides * 22 * price[i].base * lines[i].observed.collected / 1e6;
    delete s.discount;
    delete s.extra;
    farebox += s.revenue;
    ops += s.expense + s.repairs;
  });
  rides = Math.round(rides);
  for (let z = 0; z < zones.length; z++) jobs[area.of[z]] += work[z];
  const share = {};
  area.keys.forEach((k, i) => {
    if (arrive[i]) {
      const w = jobs[i];
      const left = Math.max(0, 1 - arrive[i] / 1.6 / w);
      if (left < 0.999) share[k] = Math.round(left * 1000) / 1000;
    }
  });
  // Station areas take a limited amount of new homes and jobs (market.mjs).
  const stopAreas = areas(
      lines,
      use,
      (p, r, visit) => near(zones, p, r, visit),
      (z) => home[z] + work[z],
      {
        month,
        won: state.growth?.won,
        split: (z) => [home[z], work[z]],
      },
    ),
    markets = siteMarkets(sites, stopAreas);
  let rent = 0,
    upkeep = 0,
    tax = 0;
  sites.forEach((s, i) => {
    const r = rentRoll(s, uplift(s.p, lines, month), markets[i], month);
    rent += r.gross;
    upkeep += r.upkeep;
    tax += r.tax;
  });
  const fee = manager ? rent * 0.06 : 0,
    parkingNet = [...lots.values()].reduce((sum, v) => sum + v.net, 0);
  const { ride: grant, build } = grants(lines, stats),
    owed = interest(state),
    // Freight trains on your old corridors pay a fee per km (corridors.mjs).
    hauls = freightFee(stats),
    // Real networks (scenario.mjs): the agency's local sales tax, and what it
    // spends on services the game doesn't run (paratransit, vanpool).
    levy = state.levy || 0,
    overhead = state.overhead || 0;
  return {
    stats,
    rides,
    // Whole journeys, however many lines each one boards.
    trips: Math.round(trips),
    settled: Math.round(settled),
    // Commuters who leave the car at home on a weekday.
    cars: Math.round(trips / 1.6),
    commute: state.detail ? {
      share:workTrips / Math.max(1,data.total*1.6), km:carKm,
      without:T && data.noCarWorkers ? noCarTrips/(data.noCarWorkers*1.6) : null,
    } : null,
    traffic: share,
    zoneTrips,
    walks,
    stations,
    airports: ports,
    farebox,
    ops,
    rent,
    upkeep,
    tax,
    markets,
    areas: fullness(stopAreas),
    market: cycle(month),
    grant,
    build,
    interest: owed,
    fee,
    lots,
    parkingNet,
    freight: hauls,
    levy,
    overhead,
    net:
      levy -
      overhead +
      hauls +
      grant +
      build +
      farebox +
      rent -
      upkeep -
      tax -
      ops -
      fee +
      parkingNet -
      owed,
  };
}

// Station by station: riders getting on and off each line there, changing
// lines, walking to or from a nearby station, and how full the busiest
// vehicles leaving it are (riders who want to travel over the next stretch,
// against what the line carries a day; above 100% some are left behind).
// Stops on different lines at the same spot are one station.
function board(lines, stats, net, used, kept) {
  const { n, line, stop, X, Y } = net,
    legs = [],
    on = new Float64Array(n),
    off = new Float64Array(n),
    changes = new Float64Array(n),
    walked = new Float64Array(n),
    // Riders over each stretch between stops, as a running sum per line.
    load = lines.map((l) => new Float64Array(l.points.length + 1)),
    apart = change.apart * change.apart;
  for (let j = 0; j < used.length; j += 3) {
    const key = used[j],
      want = used[j + 1],
      p = used[j + 2];
    if (!want) continue;
    let f = 1;
    for (const i of p) f = Math.min(f, kept[i]);
    const r = want * f;
    net.legs(Math.floor(key / n), key % n, legs);
    let last = -1;
    for (let k = 0; k < legs.length; k += 2) {
      const x = legs[k],
        y = legs[k + 1];
      if (x === y) continue;
      on[x] += r;
      off[y] += r;
      const lo = Math.min(stop[x], stop[y]),
        hi = Math.max(stop[x], stop[y]),
        L = load[line[x]];
      L[lo] += want;
      L[hi] -= want;
      if (last >= 0) {
        changes[last] += r;
        if ((X[x] - X[last]) ** 2 + (Y[x] - Y[last]) ** 2 > apart) {
          walked[last] += r;
          walked[x] += r;
        }
      }
      last = y;
    }
  }
  const full = lines.map((l, i) => {
    const L = load[i],
      out = new Float64Array(l.points.length);
    let sum = 0;
    for (let k = 0; k < l.points.length - 1; k++) {
      sum += L[k];
      // Stretch k runs from stop k to k + 1: it counts for both of them.
      const f = stats[i].limit ? sum / stats[i].limit : 0;
      out[k] = Math.max(out[k], f);
      out[k + 1] = Math.max(out[k + 1], f);
    }
    return out;
  });
  const at = new Map(),
    list = [];
  for (let u = 0; u < n; u++) {
    const k = X[u] + "," + Y[u];
    let st = at.get(k);
    if (!st) {
      st = { p: [X[u], Y[u]], lines: [], on: 0, off: 0, change: 0, walk: 0, full: 0, wait: Infinity };
      at.set(k, st);
      list.push(st);
    }
    const i = line[u];
    if (!st.lines.includes(i)) st.lines.push(i);
    st.on += on[u];
    st.off += off[u];
    st.change += changes[u];
    st.walk += walked[u];
    st.full = Math.max(st.full, full[i][stop[u]]);
    st.wait = Math.min(st.wait, (stats[i].every ?? modes[lines[i].mode][4]) / 2);
  }
  for (const st of list) {
    st.on = Math.round(st.on);
    st.off = Math.round(st.off);
    st.change = Math.round(st.change);
    st.walk = Math.round(st.walk);
    st.full = Math.round(st.full * 100) / 100;
  }
  return list;
}

// Residents and jobs within r metres of p.
const around = new WeakMap();
export function nearby(data, p, r) {
  let cache = around.get(data);
  if (!cache) around.set(data, (cache = new Map()));
  const k = p[0] + "," + p[1] + "," + r;
  if (cache.has(k)) return cache.get(k);
  const v = { home: 0, work: 0 };
  near(data.zones, p, r, (id) => {
    v.home += data.home[id];
    v.work += data.work[id];
  });
  cache.set(k, v);
  return v;
}
