// Writes the forecast parity fixtures for the C# simulation from the web game's own code.
// Usage: node tools/export-forecast.mjs <path to deep-cuts-game-lab- checkout> [out dir]
//
// engine.mjs census() and forecast() on the crash save and two made-up states.
// Each case stores the state, the stats quote() → aged() → delayed() gave each
// line (commuteNetwork, so the C# test can inject them while Quotes is ported
// elsewhere) and the whole forecast result.
//
// commutes.bin is 8 MB, so fixtures/forecast-commutes.bin keeps only what the
// forecast reads: the home–work rows of every zone any case serves, in their
// order, and for every other zone made-up rows that keep each zone's homes,
// jobs and the total exactly (a north-west corner fill). census() on it gives
// the same home, work, total and served rows as on the real file (checked
// below, and in C# against the real file when the Lab checkout is there).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const lab = resolve(process.argv[2] || "../deep-cuts-game-lab-");
const out = resolve(process.argv[3] || new URL("../fixtures", import.meta.url).pathname);
mkdirSync(out, { recursive: true });
const mod = (n) => import(lab + "/right-of-way/" + n + ".mjs");
const engine = await mod("engine");
const walkM = await mod("walk");
const load = (n) => readFileSync(lab + "/right-of-way/" + n);
const clone = (v) => structuredClone(v);
const plain = (v) =>
  JSON.parse(
    JSON.stringify(v, (k, x) => {
      if (ArrayBuffer.isView(x)) return Array.from(x);
      if (typeof x === "number" && !Number.isFinite(x))
        return Number.isNaN(x) ? "NaN" : x > 0 ? "Infinity" : "-Infinity";
      if (x instanceof Map) return [...x];
      return x;
    }),
  );

const zones = JSON.parse(load("zones.json"));
const od = new Uint16Array(load("commutes.bin").buffer.slice(0));
const tripsBytes = new Uint8Array(load("trips.bin"));
// The downtown street sample the walk fixtures use (tools/export-map-rules.mjs).
const walkStreets = readFileSync(out + "/walk-streets.bin"),
  walkFlags = new Uint8Array(readFileSync(out + "/walk-flags.bin"));
const walkGraph = () =>
  walkM.walkGraph(walkStreets.buffer.slice(walkStreets.byteOffset, walkStreets.byteOffset + walkStreets.byteLength), walkFlags);
const makeData = (flows, { trips, walk }) => {
  const d = engine.census(zones, flows, trips ? tripsBytes : null);
  if (walk) d.walk = walkGraph();
  return d;
};

// ---- States ----
const crash = JSON.parse(readFileSync(lab + "/tests/fixtures/right-of-way-crash-save.json"));
const L = crash.lines;
const near = (p, dx, dy) => [p[0] + dx, p[1] + dy];
// Sites: homes and offices by stations, a shared paid garage, a campus.
const sitesState = {
  lines: [
    { ...clone(L[0]), feeders: true },
    { ...clone(L[1]), reserveFleet: true, late: 1.5 },
    clone(L[2]),
  ],
  sites: [],
  owned: crash.owned,
  month: 400,
  manager: true,
  sandbox: true,
  detail: true,
  debt: 250,
  cash: 120,
  levy: 3.5,
  overhead: 1.25,
  traffic: Object.fromEntries(Object.entries(crash.traffic).slice(0, 40)),
  growth: {
    won: crash.growth.won.slice(0, 30),
    campuses: [
      { p: near(L[1].points[1], 120, -80), jobs: 2400, opens: 380 },
      { p: near(L[2].points[0], -200, 150), jobs: 900, opens: 500 },
    ],
  },
};
{
  const a = L[0].points[0],
    b = L[1].points[2],
    c = L[2].points[1];
  // A platform with every upgrade and a bridge onto the street.
  const pk = L[1].points[1].join(",");
  sitesState.lines[1].platforms = {
    [pk]: { long: true, access: true, bike: true, level: true, pulse: true, crossings: [{ to: near(L[1].points[1], 60, 40), kind: "bridge" }] },
  };
  sitesState.sites = [
    { p: near(a, 90, 60), phase: "open", land: 4, cost: 30, spent: 26, rent: 0.12, residents: 420, jobs: 0, homes: 260, occupancy: 0.92, plan: { use: 0, stories: 6 }, opens: 300, built: 300, months: 24, term: 12 },
    { p: near(b, -110, 40), phase: "open", land: 6, cost: 55, spent: 50, rent: 0.3, residents: 0, jobs: 1300, homes: 0, plan: { use: 1, stories: 12 }, opens: 200, months: 30, term: 24, price: 1.05, draw: 1.1, bridges: 1 },
    { p: near(c, 70, -50), phase: "open", land: 3, cost: 25, spent: 22, rent: 0.1, residents: 180, jobs: 220, homes: 110, plan: { use: 3, stories: 5, share: 60 }, opens: 350, months: 24, term: 12, workforce: true, efficient: true },
    { p: near(b, 200, 200), phase: "building", land: 5, cost: 40, spent: 10, residents: 300, jobs: 0, homes: 200, plan: { use: 0 }, opens: 420, months: 24, term: 12 },
    { p: near(b, -60, 60), phase: "open", land: 2, cost: 12, spent: 12, spaces: 600, fee: 3, shared: true, residents: 0, jobs: 0, opens: 250, term: 12 },
    { p: near(c, -120, 90), phase: "open", land: 2, cost: 9, spent: 9, spaces: 300, fee: 0, residents: 0, jobs: 0, opens: 260, term: 12 },
    { p: near(b, 40, -30), phase: "listed", land: 3, cost: 3.3, residents: 0, jobs: 0, homes: 0, term: 12 },
  ];
}
// Fares: distance and zone fares, an off-peak discount and a pass, a real line
// on its reported accounts, and a service cut while in the red.
const faresState = {
  lines: [
    { ...clone(L[3]), fareKind: "km", perKm: 0.15 },
    { ...clone(L[4]), fareKind: "zone", offPeak: 0.25, pass: "monthly" },
    { ...clone(L[5]), real: true, kept: true, every: L[5].every ?? 15, observed: { hours: 900, hourly: 160, collected: 0.8, every: L[5].every ?? 15, stops: L[5].points.length } },
    clone(L[6]),
  ],
  sites: [],
  owned: crash.owned,
  month: 30,
  cut: true,
  cash: -40,
  debt: 500,
};
const cases = [
  { name: "crash", state: { ...clone(crash), detail: true }, trips: true, walk: true },
  { name: "crash-plain", state: clone(crash), trips: false, walk: false },
  { name: "sites", state: sitesState, trips: true, walk: true },
  { name: "fares", state: faresState, trips: true, walk: false },
];

// ---- Real data: what each case serves ----
const full = {};
const dataFor = (c, flows, cache) => {
  const k = (c.trips ? "t" : "") + (c.walk ? "w" : "");
  return (cache[k] ??= makeData(flows, c));
};
const served = new Set();
for (const c of cases) {
  const net = engine.commuteNetwork(clone(c.state), dataFor(c, od, full));
  for (const id of net.served) served.add(id);
}

// ---- The compact commutes ----
const real = full.t ?? makeData(od, { trips: true });
const Z = zones.length;
const kept = [],
  H = new Float64Array(Z),
  C = new Float64Array(Z);
for (let i = 0; i < od.length; i += 3) {
  if (served.has(od[i])) kept.push(od[i], od[i + 1], od[i + 2]);
  else {
    H[od[i]] += od[i + 2];
    C[od[i + 1]] += od[i + 2];
  }
}
for (let a = 0, b = 0; a < Z; a++) {
  while (H[a] > 0) {
    while (b < Z && C[b] <= 0) b++;
    const x = Math.min(H[a], C[b], 65535);
    kept.push(a, b, x);
    H[a] -= x;
    C[b] -= x;
  }
}
const compact = Uint16Array.from(kept);
writeFileSync(out + "/forecast-commutes.bin", Buffer.from(compact.buffer));
writeFileSync(out + "/forecast-trips.bin", tripsBytes);
writeFileSync(out + "/forecast-zones.json", JSON.stringify(zones));
{
  const d = makeData(compact, { trips: true });
  for (let z = 0; z < Z; z++)
    if (d.home[z] !== real.home[z] || d.work[z] !== real.work[z]) throw new Error("compact census differs at " + z);
  if (d.total !== real.total || d.noCarWorkers !== real.noCarWorkers) throw new Error("compact totals differ");
  for (const a of served) {
    const x = d.links[a],
      y = real.links[a];
    if (x.length !== y.length || x.some((v, i) => v !== y[i])) throw new Error("compact row differs at " + a);
  }
}
console.log("wrote forecast-commutes.bin", compact.length / 3, "pairs of", od.length / 3, "(", served.size, "served zones )");

// ---- The cases on the compact data ----
const small = {};
const lineKeys = ["id", "mode", "points", "legs", "fare", "fareKind", "perKm", "perZone", "offPeak", "pass",
  "every", "real", "kept", "cost", "granted", "opened", "late", "hold", "platforms", "feeders", "reserveFleet", "observed", "kinds", "method", "design", "renewed", "worn", "vintage", "buses", "terminals", "existingTrack", "nofreight"];
const pickLine = (l) => Object.fromEntries(lineKeys.filter((k) => l[k] !== undefined).map((k) => [k, l[k]]));
const statOut = (t) => {
  const o = { ...t };
  // Object.entries is the order freightFee() adds them in.
  if (o.carried) o.carried = Object.entries(o.carried);
  return o;
};
const output = { cases: [] };
for (const c of cases) {
  const data = dataFor(c, compact, small),
    check = dataFor(c, od, full);
  const quotes = engine.commuteNetwork(clone(c.state), data).stats.map(statOut);
  const state = clone(c.state);
  const t0 = performance.now();
  const result = engine.forecast(state, data);
  const ms = performance.now() - t0;
  // Same on the real commutes.
  const again = engine.forecast(clone(c.state), check);
  if (again.net !== result.net || again.rides !== result.rides) throw new Error(c.name + ": compact forecast differs");
  const lots = [...result.lots].map(([site, v]) => [state.sites.indexOf(site), v]);
  const r = { ...result, lots, stats: result.stats.map(statOut) };
  const s = c.state;
  output.cases.push(
    plain({
      name: c.name,
      trips: c.trips,
      walk: c.walk,
      ms,
      state: {
        lines: s.lines.map(pickLine),
        sites: s.sites,
        owned: s.owned,
        month: s.month,
        cut: s.cut,
        manager: s.manager,
        sandbox: s.sandbox,
        detail: s.detail,
        traffic: s.traffic,
        debt: s.debt,
        cash: s.cash,
        levy: s.levy,
        overhead: s.overhead,
        won: s.growth?.won,
        campuses: s.growth?.campuses,
      },
      quotes,
      result: r,
    }),
  );
  console.log(c.name, "forecast", ms.toFixed(0), "ms, net", result.net.toFixed(3), "rides", result.rides);
}
// nearby() and the census totals.
output.census = { total: real.total, noCarWorkers: real.noCarWorkers, zones: Z };
output.nearby = [
  [[0, 0], 800],
  [[-1500, 2500], 1200],
  [L[3].points[0], 3000],
  [[-72400, 93400], 2000],
].map(([p, r]) => [p, r, engine.nearby(real, p, r)]);
writeFileSync(out + "/forecast.json", JSON.stringify(output));
console.log("wrote forecast.json", (JSON.stringify(output).length / 1e6).toFixed(2), "MB");
