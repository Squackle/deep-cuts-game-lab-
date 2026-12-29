// Writes the parity fixture for engine.mjs quote() and what it leans on:
// carMinutes, parkingAt, tile, corridor, metro, inside, the price tables, and
// the private aged() and delayed() (fixtures/quote.json).
// Usage: node tools/export-quote.mjs <path to deep-cuts-game-lab- checkout> [out dir]
// The map is set up as the web game does on load (game.mjs): real Austin
// elevation (cut to a window around the lines, the same window on both sides),
// rails.json's old corridors and the crash save's bought ones. A second node
// process loads the modules with a drawn play area (globalThis.__rowArea),
// since area.mjs, region.mjs and engine.mjs's drive.parking read it on import.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const lab = resolve(process.argv[2] || "../deep-cuts-game-lab-");
const out = resolve(process.argv[3] || new URL("../fixtures", import.meta.url).pathname);
const areaRun = process.argv[4] === "--area";
const mod = (n) => import(lab + "/right-of-way/" + n + ".mjs");
const load = (n) => readFileSync(lab + "/right-of-way/" + n);
const clone = (v) => structuredClone(v);
const plain = (v) =>
  JSON.parse(
    JSON.stringify(v, (k, x) => {
      if (ArrayBuffer.isView(x)) return Array.from(x);
      if (typeof x === "number" && !Number.isFinite(x))
        return Number.isNaN(x) ? "NaN" : x > 0 ? "Infinity" : "-Infinity";
      if (x instanceof Map) return Object.fromEntries(x);
      return x;
    }),
  );
let seed = 97531;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const range = (a, b) => a + (b - a) * rnd();

// Every field quote() returns, as JSON.
const pickQuote = (q) => ({ ...q });

// A made-up drawn area (the same one tools/export-map-rules.mjs uses, trimmed).
const testArea = {
  id: "testarea01",
  name: "Testville Region",
  stamp: "2026-12-29 a/b",
  home: [120, -40],
  region: {
    counties: ["Test County"],
    bounds: [-20000, -20000, 20000, 20000],
    towns: [["Testville", 0, 0, 80000], ["Elm Grove", 9000, -4000, 3000], ["Tiny", 2000, 2000, 900]],
    buildings: [],
    rings: [
      [-20000, -20000, 20000, -20000, 20000, 20000, -20000, 20000],
      [-5000, -5000, 5000, -5000, 0, 5000],
    ],
    terrain: [-20000, -20000, 250, 160, 160],
  },
  rates: {},
  downtowns: [
    { name: "Downtown Testville", p: [0, 0], r: 900, edge: 500, trip: 3.25, extra: 1 },
    { name: "Elm Grove", p: [9000, -4000], r: 400, edge: 300, trip: 1.5 },
  ],
  airports: [],
  fields: {},
  runways: [],
};

if (areaRun) {
  globalThis.__rowArea = structuredClone(testArea);
  const engine = await mod("engine");
  const points = [];
  for (let i = 0; i < 300; i++) points.push([Math.round(range(-24000, 24000)), Math.round(range(-24000, 24000))]);
  points.push([0, 0], [900, 0], [1400, 0], [9000, -4000], [20000, 20000], [-20000, 0], [0, 4999]);
  const car = [];
  for (let i = 0; i < 100; i++) {
    const a = points[i], b = points[(i * 7 + 3) % points.length];
    const jobs = i % 3 ? 0 : Math.round(range(0, 12000)),
      jam = i % 2 ? 1 : range(0.6, 1.2);
    car.push([a, b, jobs, jam, engine.carMinutes(a, b, jobs, jam)]);
  }
  const lines = [
    { id: 1, mode: 0, points: [[-3000, 0], [0, 0], [4000, 2000]], fare: 1.25 },
    { id: 2, mode: 2, method: "elevated", points: [[-6000, -1000], [0, 0], [6000, 500]], fare: 2 },
  ];
  process.stdout.write(
    JSON.stringify(
      plain({
        area: testArea,
        parking: engine.drive.parking,
        places: points.map((p) => [p, engine.parkingAt(p), engine.tile(p), engine.corridor(p), engine.metro(p), engine.inside(p)]),
        car,
        quotes: lines.map((l) => ({ line: l, owned: ["0,0"], q: pickQuote(engine.quote(l, ["0,0"])) })),
      }),
    ),
  );
  process.exit(0);
}

mkdirSync(out, { recursive: true });
const engine = await mod("engine");
const terrain = await mod("terrain");
const corr = await mod("corridors");
const renewal = await mod("renewal");
const settings = await mod("settings");
const fleet = await mod("fleet");
const observed = await mod("observed");
const { realState } = await mod("scenario");
const { region } = await mod("region");
const commit = execFileSync("git", ["-C", lab, "rev-parse", "HEAD"]).toString().trim();

// aged() and delayed() are private to engine.mjs: take their source as it is.
const src = readFileSync(lab + "/right-of-way/engine.mjs", "utf8");
const from = src.indexOf("function aged(q, w)"),
  to = src.indexOf("\n}\n", src.indexOf("function delayed(q, l)")) + 3;
if (from < 0 || to < from) throw new Error("aged/delayed not found in engine.mjs");
const { aged, delayed } = new Function("cycleOf", "vehicles", src.slice(from, to) + "\nreturn { aged, delayed };")(
  fleet.cycleOf,
  fleet.vehicles,
);

const save0 = JSON.parse(readFileSync(lab + "/tests/fixtures/right-of-way-crash-save.json"));
const rails = JSON.parse(load("rails.json"));
const old = Object.values(rails.old).flat();
corr.setOld(rails);

// Old corridors around Austin to build along: a few bought, one left unbought.
const near = corr.corridors.filter((c) => c.box[0] > -35000 && c.box[2] < 35000 && c.box[1] > -50000 && c.box[3] < 25000);
if (near.length < 3) throw new Error("expected old corridors near Austin");
const bought = [...(save0.rails || []), ...near.slice(0, near.length - 1).map((c) => c.id)];
const unbought = near.at(-1);
corr.setBought(bought);

// ---- Made-up lines ----
const owned = save0.owned;
const made = [];
const add = (name, line, opts = {}) => made.push({ name, line: { fare: 2, ...line }, ...opts });
const zig = (x0, y0, n, step, wob) => {
  const pts = [[x0, y0]];
  for (let i = 1; i < n; i++) pts.push([x0 + i * step, y0 + (i % 2 ? wob : -wob)]);
  return pts;
};
// Every mode, straight stops.
for (let m = 0; m < 5; m++) {
  add("mode " + m, { mode: m, method: m < 2 ? "road" : "surface", points: zig(-6000, -2000, 6, 1800, 300) });
  add("mode " + m + " long", { mode: m, method: m < 2 ? "road" : "surface", points: zig(-14000, 6000, 5, 6500, 1200), every: m === 4 ? 30 : undefined });
}
// Curved legs: drawn bends between stations.
const bendy = {
  points: [[-4000, -6000], [0, -3000], [5000, -4000]],
  legs: [
    [[-4000, -6000], [-3000, -4200], [-1400, -3600], [0, -3000]],
    [[0, -3000], [2000, -2100], [3800, -3300], [5000, -4000]],
  ],
};
for (let m = 0; m < 5; m++) add("bendy mode " + m, { mode: m, method: m < 2 ? "road" : "surface", ...clone(bendy) });
// Every construction kind for rail modes.
for (const m of [2, 3, 4])
  for (const k of ["surface", "elevated", "cut", "deep", "road"])
    add("mode " + m + " " + k, { mode: m, method: k, points: zig(-9000, -9000, 5, 2500, 600) });
// Mixed kinds (with "road" on rail, as old saves have), and every-leg kinds.
add("mixed lr", { mode: 2, method: "surface", kinds: ["surface", "cut", "deep", "elevated", "surface"], points: zig(-8000, 1000, 6, 1500, 200) });
add("mixed regional", { mode: 3, method: "cut", kinds: ["road", "road", "cut", "surface", "elevated"], points: zig(-12000, -12000, 6, 3000, 900) });
add("mixed hsr", { mode: 4, method: "elevated", kinds: ["elevated", "deep", null, "surface"], points: zig(-15000, 3000, 5, 5000, 1000) });
// Designs: heights, a level change with no room, and bus legs on motorways.
{
  const pts = zig(-5000, 4000, 5, 1200, 150);
  const line = { mode: 2, method: "elevated", kinds: ["elevated", "elevated", "deep", "cut"], points: pts, design: {} };
  const key = (a, b) => {
    const x = a.join(), y = b.join();
    return x <= y ? x + "|" + y : y + "|" + x;
  };
  line.design[key(pts[0], pts[1])] = { kind: "elevated", height: 22 };
  line.design[key(pts[1], pts[2])] = { kind: "elevated", height: 6 };
  line.design[key(pts[2], pts[3])] = { kind: "deep", height: -48 };
  line.design[key(pts[3], pts[4])] = { kind: "cut", height: -15 };
  add("designs", line);
  add("designs flat", clone(line), { flat: true });
  add("designs us", clone(line), { tune: { prices: "us", cost: 1.5 } });
  const bus = { mode: 0, method: "road", points: zig(-20000, -20000, 4, 4000, 500), design: {} };
  bus.design[key(bus.points[0], bus.points[1])] = { highway: 2.5 };
  bus.design[key(bus.points[1], bus.points[2])] = { highway: 99 };
  bus.design[key(bus.points[2], bus.points[3])] = { highway: -3 };
  add("bus on motorway", bus);
  add("brt on motorway", { ...clone(bus), mode: 1 });
  const wrong = { mode: 3, method: "surface", points: zig(0, 9000, 3, 3000, 0), design: {} };
  wrong.design[key(wrong.points[0], wrong.points[1])] = { kind: "elevated", height: 30 };
  add("design for another kind", wrong);
}
// Elevated past the default pier height with and without terrain.
for (const flat of [false, true]) {
  const pts = zig(2000, -8000, 4, 2000, 400);
  const k = (a, b) => [a.join(), b.join()].sort().join("|");
  const design = { [k(pts[0], pts[1])]: { kind: "elevated", height: 30 }, [k(pts[1], pts[2])]: { kind: "elevated", height: 4 } };
  add("tall piers" + (flat ? " flat" : ""), { mode: 3, method: "elevated", points: pts, design }, { flat });
}
// Platform upgrades.
{
  const pts = zig(-3000, 2000, 5, 1100, 100);
  const all = (u) => Object.fromEntries(pts.map((p) => [p.join(), { ...u }]));
  add("long platforms", { mode: 2, method: "surface", points: pts, platforms: all({ long: true }) });
  add("long platforms bus", { mode: 0, method: "road", points: pts, platforms: all({ long: true }) });
  add("level boarding", { mode: 1, method: "road", points: pts, platforms: all({ level: true }) });
  add("pulse", { mode: 0, method: "road", points: pts, platforms: all({ pulse: true, access: true, bike: true }) });
  const some = all({ long: true, level: true });
  delete some[pts[2].join()];
  some[pts[3].join()].pulse = true;
  add("some platforms", { mode: 2, method: "cut", points: pts, platforms: some });
  add("empty platforms", { mode: 3, method: "surface", points: pts, platforms: {} });
}
// Timetables, reserve fleet, freight off.
add("every 5", { mode: 2, method: "surface", points: zig(-7000, -1000, 6, 1700, 0), every: 5 });
add("every 100", { mode: 1, method: "road", points: zig(-7000, -1000, 6, 1700, 0), every: 100 });
add("every 100 real", { mode: 1, method: "road", points: zig(-7000, -1000, 6, 1700, 0), every: 100, real: true });
add("reserve fleet", { mode: 2, method: "elevated", points: zig(-7000, -1000, 6, 1700, 0), reserveFleet: true });
add("off peak", { mode: 3, method: "surface", points: zig(-7000, -1000, 6, 1700, 0), offPeak: 0.3 });
// Odd shapes.
add("one stop", { mode: 2, method: "deep", points: [[100, 200]] });
add("one stop bus", { mode: 0, points: [[100, 200]] });
add("no stops", { mode: 3, method: "elevated", points: [] });
add("same point twice", { mode: 2, method: "surface", points: [[0, 0], [0, 0], [1500, 0]] });
add("no method", { mode: 2, points: zig(-1000, -1000, 3, 900, 0) });
// Owned districts: none, the save's, everything along the line.
{
  const line = { mode: 2, method: "surface", points: zig(-30000, -20000, 6, 9000, 2000) };
  add("owned none", line, { owned: [] });
  add("owned all", line, { owned: "all" });
}
// Old corridors: along bought ones (freight at night), with freight off, by
// bus, elevated, at US prices, and along one not bought.
for (const [i, c] of near.entries()) {
  const l = c.lines[0],
    path = [];
  for (let k = 0; k < l.length; k += 2) path.push([l[k], l[k + 1]]);
  const ends = [path[0], path.at(-1)];
  const tag = c === unbought ? " (not bought)" : "";
  add("corridor " + i + tag, { mode: 3, method: "surface", points: ends, legs: [path] });
  if (i > 2 && c !== unbought) continue;
  add("corridor " + i + " lr" + tag, { mode: 2, method: "surface", points: ends, legs: [path] });
  add("corridor " + i + " straight" + tag, { mode: 2, method: "surface", points: ends });
  add("corridor " + i + " nofreight" + tag, { mode: 3, method: "surface", points: ends, legs: [path], nofreight: true });
  add("corridor " + i + " bus" + tag, { mode: 1, method: "road", points: ends, legs: [path] });
  add("corridor " + i + " elevated" + tag, { mode: 3, method: "elevated", points: ends, legs: [path] });
  add("corridor " + i + " hsr" + tag, { mode: 4, method: "surface", points: ends, legs: [path] });
  add("corridor " + i + " us" + tag, { mode: 3, method: "surface", points: ends, legs: [path] }, { tune: { prices: "us" } });
  add("corridor " + i + " owned" + tag, { mode: 3, method: "surface", points: ends, legs: [path] }, { owned: "all" });
}
// Real projects priced from what they cost (observed.mjs historicalCost).
add("historic brt", { mode: 1, method: "road", points: zig(-6000, 0, 5, 2000, 0), real: true, vintage: 2014, buses: 30, terminals: 2 });
add("historic brt no terminals", { mode: 1, method: "road", points: zig(-6000, 0, 5, 2000, 0), real: true, vintage: 2014, buses: 30 });
add("historic commuter", { mode: 3, method: "surface", points: zig(-20000, -30000, 5, 8000, 0), real: true, vintage: 2010, existingTrack: true });
add("historic light rail", { mode: 2, method: "surface", points: zig(-6000, 0, 5, 2000, 0), real: true, vintage: 1979 });
add("historic light rail late", { mode: 2, method: "surface", points: zig(-6000, 0, 5, 2000, 0), real: true, vintage: 2024 }, { tune: { prices: "us" } });
add("historic not real", { mode: 2, method: "surface", points: zig(-6000, 0, 5, 2000, 0), vintage: 2000 });
add("historic deep", { mode: 2, method: "deep", points: zig(-6000, 0, 5, 2000, 0), real: true, vintage: 2000 });
// Reported accounts: kept, changed timetable, changed stops.
{
  const pts = zig(-4000, 3000, 5, 1500, 200);
  const l = { mode: 0, method: "road", points: pts, every: 15, kept: true, fare: 1.25 };
  observed.timetable([l], { boardings: 100000, fares: 80000, hours: 12000, hour: 150 }, [4]);
  add("observed", clone(l));
  add("observed changed every", { ...clone(l), every: 12 });
  add("observed not kept", { ...clone(l), kept: false });
  add("observed more stops", { ...clone(l), points: [...pts, [4000, 3000]] });
}

const allTiles = (line) => {
  const s = new Set();
  const pts = line.legs ? line.legs.flat() : line.points;
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (const [x, y] of pts.length ? pts : [[0, 0]]) {
    lo = [Math.min(lo[0], x), Math.min(lo[1], y)];
    hi = [Math.max(hi[0], x), Math.max(hi[1], y)];
  }
  for (let x = lo[0] - 8000; x <= hi[0] + 8000; x += 4000)
    for (let y = lo[1] - 8000; y <= hi[1] + 8000; y += 4000) s.add(engine.tile([x, y]));
  return [...s];
};

// Real lines from the CapMetro and VIA starts (reported accounts, real flag).
const realCases = [];
for (const id of ["capmetro", "via"]) {
  const s = realState(id, JSON.parse(load("scenarios/" + id + ".json")));
  const seen = new Map();
  for (const l of s.lines) {
    const n = seen.get(l.mode) || 0;
    if (n >= 3) continue;
    seen.set(l.mode, n + 1);
    realCases.push({ name: id + " " + l.id, line: l, owned: s.owned });
  }
}

// ---- Terrain: real elevation, cut to a window around every line ----
const everyPoint = [
  ...save0.lines.flatMap((l) => [...l.points, ...(l.legs || []).flat()]),
  ...made.flatMap((c) => [...c.line.points, ...(c.line.legs || []).flat()]),
  ...realCases.flatMap((c) => [...c.line.points, ...(c.line.legs || []).flat()]),
];
const [x0, y0, cell, w, h] = region.terrain;
const all = new Int16Array(gunzipSync(load("elevation.z.bin")).buffer.slice(0));
if (all.length !== w * h) throw new Error("elevation size");
const lo = [Math.min(...everyPoint.map((p) => p[0])) - 3000, Math.min(...everyPoint.map((p) => p[1])) - 3000];
const hi = [Math.max(...everyPoint.map((p) => p[0])) + 3000, Math.max(...everyPoint.map((p) => p[1])) + 3000];
const i0 = Math.max(0, Math.floor((lo[0] - x0) / cell)),
  j0 = Math.max(0, Math.floor((lo[1] - y0) / cell)),
  cw = Math.min(w - i0, Math.ceil((hi[0] - lo[0]) / cell) + 2),
  ch = Math.min(h - j0, Math.ceil((hi[1] - lo[1]) / cell) + 2);
const heights = new Int16Array(cw * ch);
for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) heights[j * cw + i] = all[(j0 + j) * w + i0 + i];
const meta = [x0 + i0 * cell, y0 + j0 * cell, cell, cw, ch];
const gz = gzipSync(Buffer.from(heights.buffer)).toString("base64");

const withTerrain = (flat) => (flat ? terrain.setTerrain(null, null) : terrain.setTerrain(meta, heights));
const withTune = (t) => settings.setTune({ ...settings.defaults, ...(t || {}) });

const run = (c) => {
  withTerrain(!!c.flat);
  withTune(c.tune);
  const own = c.owned === "all" ? allTiles(c.line) : c.owned ?? owned;
  const q = engine.quote(clone(c.line), own);
  withTune(null);
  return { name: c.name, line: c.line, owned: c.owned === "all" ? own : c.owned === undefined ? undefined : own, flat: !!c.flat, tune: c.tune, q: pickQuote(q) };
};

// ---- The crash save, every line, at both price bases ----
const crash = [];
for (const l of save0.lines) {
  crash.push(run({ name: "crash " + l.id, line: l }));
  crash.push(run({ name: "crash " + l.id + " us", line: l, tune: { prices: "us" } }));
}
const cases = [...crash, ...made.map(run), ...realCases.map(run)];

// ---- aged() and delayed() on the crash save, a month on and years on ----
withTerrain(false);
const wear = [];
for (const [n, l] of save0.lines.entries())
  for (const month of [save0.month, save0.month + 12 * 25, save0.month + 12 * 40]) {
    for (const off of [false, true]) {
      if (off && month !== save0.month + 12 * 40) continue;
      const lw = renewal.lineWear(l, month, off);
      const late = [0, 1.5, 7, l.late ?? 0][(n + month) % 4];
      const line = { ...l, late };
      const q = engine.quote(clone(line), save0.owned);
      const a = aged(clone(q), lw);
      const d = delayed(clone(a), line);
      wear.push({ line: n, month, off, late, wear: lw, aged: { condition: a.condition, expense: a.expense, times: a.times }, delayed: { expense: d.expense, times: d.times, cycle: d.cycle, fleet: d.fleet } });
    }
  }
// delayed() on hand-made quotes: no times, a zero end, no fleet.
const delays = [
  [{ times: [], expense: 3, every: 10, fleet: 4, cycle: 10 }, { late: 2 }],
  [{ times: [0, 0], expense: 3, every: 10, fleet: 4, cycle: 10 }, { late: 2 }],
  [{ times: [0, 6, 13.5], expense: 3, every: 10, fleet: 0, cycle: 37 }, { late: 2 }],
  [{ times: [0, 6, 13.5], expense: 3, every: 7.5, fleet: 5, cycle: 37 }, { late: -1 }],
  [{ times: [0, 6, 13.5], expense: 3, every: 7.5, fleet: 5, cycle: 37 }, {}],
].map(([q, l]) => [q, l, delayed(clone(q), l)]);

// ---- carMinutes and parkingAt around the two downtowns ----
const places = [];
for (let i = 0; i < 400; i++) {
  const c = i % 2 ? [-72400, 93400] : [0, 0],
    r = [300, 1500, 4000, 40000][i % 4];
  places.push([Math.round(c[0] + range(-r, r)), Math.round(c[1] + range(-r, r))]);
}
places.push([0, 0], [1200, 0], [1800, 0], [1500, 0], [-72400, 94600], [-72400, 95200], [-72400, 94900]);
const car = [];
for (let i = 0; i < 300; i++) {
  const a = places[i], b = places[(i * 13 + 5) % places.length];
  const jobs = [0, 2500, 7500, 20000][i % 4],
    jam = [1, 0.95, 1.1][i % 3];
  car.push([a, b, jobs, jam, engine.carMinutes(a, b, jobs, jam)]);
}
car.push([[0, 0], [5000, 0], undefined, undefined, engine.carMinutes([0, 0], [5000, 0])]);
// tile, corridor, metro and inside across the whole Austin map.
const map = [];
const [l, t, r, b] = region.bounds;
for (let i = 0; i < 3000; i++) {
  const p = [Math.round(range(l - 10000, r + 10000)), Math.round(range(t - 10000, b + 10000))];
  map.push([p, engine.tile(p), engine.corridor(p), engine.metro(p), engine.inside(p)]);
}
for (const p of [[0, 0], [-1, -1], [3999.5, -0.5], [-4000, 4000], [-24000, -32000], [-24001, -32000], [0, 116000], [-72000, 115999]])
  map.push([p, engine.tile(p), engine.corridor(p), engine.metro(p), engine.inside(p)]);

const areaRun0 = JSON.parse(
  execFileSync(process.execPath, [fileURLToPath(import.meta.url), lab, out, "--area"], { maxBuffer: 1 << 28 }).toString(),
);

const s = JSON.stringify(
  plain({
    commit,
    tables: {
      guideway: engine.guideway,
      platform: engine.platform,
      usToday: engine.usToday,
      memo: engine.memo,
      drive: { ...engine.drive, parking: engine.drive.parking },
      usOf: [0, 1, 2, 3, 4].flatMap((m) => ["surface", "elevated", "cut", "deep", "road", "other"].map((k) => [m, k, engine.usTrackOf(m, k)])),
    },
    meta,
    gz,
    old,
    bought,
    owned,
    cases,
    wear,
    delays,
    places: places.map((p) => [p, engine.parkingAt(p)]),
    car,
    map,
    area: areaRun0,
  }),
);
writeFileSync(out + "/quote.json", s);
console.log("wrote quote", (s.length / 1024).toFixed(0) + " KB,", cases.length, "quotes");
