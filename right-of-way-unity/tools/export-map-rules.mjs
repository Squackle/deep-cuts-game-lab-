// Writes parity fixtures for the map rules the forecast reads: walk.mjs,
// corridors.mjs (with rail-sections.mjs), airports.mjs, operations.mjs,
// area.mjs and region.mjs.
// Usage: node tools/export-map-rules.mjs <path to deep-cuts-game-lab- checkout> [out dir]
// Inputs and the web game's outputs go to fixtures/walk.json (with the street
// sample in walk-streets.bin and walk-flags.bin), corridors.json, airports.json,
// operations.json and area.json. area.json comes from a second node process
// that loads the modules with a drawn play area (globalThis.__rowArea), since
// area.mjs reads it once on import.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const lab = resolve(process.argv[2] || "../deep-cuts-game-lab-");
const out = resolve(process.argv[3] || new URL("../fixtures", import.meta.url).pathname);
const areaRun = process.argv[4] === "--area";
mkdirSync(out, { recursive: true });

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
const save = (name, v) => {
  writeFileSync(out + "/" + name + ".json", JSON.stringify(plain(v)));
  console.log("wrote", name);
};
let seed = 24680;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const range = (a, b) => a + (b - a) * rnd();
const int = (a, b) => Math.round(range(a, b));

// ---- A drawn play area (second process) ----
// A made-up area: two towns, a downtown, a passenger airport with a known curb
// (MSY), one without, airfields with an integer-like code, and a short old line.
const testArea = {
  id: "testarea01",
  name: "Testville Region",
  stamp: "2026-12-29 a/b",
  home: [120, -40],
  origin: [-90.3, 30.05],
  kx: 96400,
  ky: 110900,
  region: {
    counties: ["Test County"],
    bounds: [-20000, -20000, 20000, 20000],
    towns: [["Testville", 0, 0, 80000], ["Elm Grove", 9000, -4000, 3000], ["Tiny", 2000, 2000, 900]],
    buildings: [],
    rings: [[-20000, -20000, 20000, -20000, 20000, 20000, -20000, 20000]],
    terrain: [-20000, -20000, 250, 160, 160],
  },
  rates: {},
  downtowns: [{ name: "Downtown Testville", p: [0, 0], r: 900, edge: 500, trip: 3.25, extra: 1 }],
  airports: [
    { code: "MSY", name: "Test International", p: [500, 4000], terminal: [800, 4200], enplaned: 6000000, year: 2025 },
    { code: "XYZ", name: "Small Field", p: [-6000, -3000], terminal: [-6100, -2900], enplaned: 90000, year: 2025 },
  ],
  fields: { MSY: "Test International", XYZ: "Small Field", 12: "Twelve Strip", "3T": "Three T" },
  runways: [
    ["MSY", "11/29", -500, 5000, 2500, 5600, 46],
    ["XYZ", "18/36", -6000, -4000, -6000, -2500, 30],
    ["12", "9/27", 8000, 8000, 9000, 8000, 18],
  ],
};

if (areaRun) {
  globalThis.__rowArea = structuredClone(testArea);
  const mod = (n) => import(lab + "/right-of-way/" + n + ".mjs");
  const area = await mod("area");
  const { region } = await mod("region");
  const air = await mod("airports");
  const corr = await mod("corridors");
  const ports = air.airports.map((a) => ({ ...a, daily: air.daily(a) }));
  const serves = [];
  for (let i = 0; i < 200; i++) {
    const p = [int(-7000, 2000), int(-4000, 5000)];
    serves.push([p, air.servesAirport(p)?.code ?? null]);
  }
  const runway = [];
  for (let i = 0; i < 200; i++) {
    const p = [int(-7000, 10000), int(-5000, 9000)];
    runway.push([p, air.runwayAt(p, 30)?.[0] ?? null]);
  }
  const old = { "1,1": [[0, 0, 3000, 0, 6000, 1000, 9000, -4000]], "5,5": [[-5000, 1000, -2000, 1500]] };
  corr.setOld({ old });
  save("area", {
    area: testArea,
    region,
    homePoint: area.homePoint(),
    mainTown: area.mainTown(),
    areaKey: area.areaKey("row.city"),
    areaMode: area.areaMode("watch"),
    dataUrl: area.dataUrl("zones.json"),
    ids: ["?area=abc123def", "?play&area=ABCDEFG", "?area=abc", "?x=1&area=abcdefgh1&area=zz", "", "?area=abc%31234"].map((s) => [s, area.areaIdOf(s)]),
    airports: ports,
    fields: Object.entries(air.fields),
    runways: air.runways,
    serves,
    runway,
    old: Object.values(old).flat(),
    corridors: corr.corridors.map((c) => ({ id: c.id, legacy: c.legacy, name: c.name, km: c.km })),
  });
  process.exit(0);
}

const mod = (n) => import(lab + "/right-of-way/" + n + ".mjs");
const walkM = await mod("walk");
const corr = await mod("corridors");
const air = await mod("airports");
const ops = await mod("operations");
const areaM = await mod("area");
const { region } = await mod("region");
const load = (n) => readFileSync(lab + "/right-of-way/" + n);
const commit = execFileSync("git", ["-C", lab, "rev-parse", "HEAD"]).toString().trim();

// ---- area.mjs and region.mjs with no drawn area (Austin) ----
save("region", {
  commit,
  region,
  area: areaM.area,
  homePoint: areaM.homePoint(),
  mainTown: areaM.mainTown(),
  areaKey: areaM.areaKey("row.city"),
  areaMode: areaM.areaMode("watch"),
  dataUrl: areaM.dataUrl("zones.json"),
});
execFileSync(process.execPath, [fileURLToPath(import.meta.url), lab, out, "--area"], { stdio: "inherit" });

// ---- walk.mjs: a sample of the real streets around downtown Austin ----
{
  const streets = load("streets.bin"),
    flags = load("walk.bin"),
    view = new DataView(streets.buffer, streets.byteOffset, streets.byteLength);
  const B = 5500,
    inBox = (x, y) => Math.abs(x) <= B && Math.abs(y) <= B;
  const ids = new Map(),
    renum = (j) => (ids.has(j) ? ids.get(j) : (ids.set(j, ids.size), ids.size - 1));
  const parts = [],
    keepFlags = [];
  let blockedKept = 0;
  for (let k = 4, piece = 0; k < streets.byteLength; piece++) {
    const n = view.getUint32(k + 8, true),
      size = 20 + 2 * (n - 1);
    const x = view.getInt32(k + 12, true),
      y = view.getInt32(k + 16, true);
    if (inBox(x, y)) {
      const bytes = Uint8Array.from(streets.subarray(k, k + size));
      const v = new DataView(bytes.buffer);
      v.setUint32(0, renum(view.getUint32(k, true)), true);
      v.setUint32(4, renum(view.getUint32(k + 4, true)), true);
      parts.push(bytes);
      const b = walkM.blocked(flags, piece) ? 1 : 0;
      keepFlags.push(b);
      blockedKept += b;
    }
    k += size;
  }
  const total = 4 + parts.reduce((n, p) => n + p.length, 0),
    buf = new Uint8Array(total);
  new DataView(buf.buffer).setUint32(0, ids.size, true);
  let at = 4;
  for (const p of parts) (buf.set(p, at), (at += p.length));
  const fl = new Uint8Array(Math.ceil(keepFlags.length / 8));
  keepFlags.forEach((b, i) => b && (fl[i >> 3] |= 1 << (i & 7)));
  writeFileSync(out + "/walk-streets.bin", buf);
  writeFileSync(out + "/walk-flags.bin", fl);
  console.log("wrote walk-streets.bin", parts.length, "pieces,", blockedKept, "not walkable");
  const g = walkM.walkGraph(buf.buffer, fl);

  // Real census cells around the sample (zones.json), renumbered.
  const zones = JSON.parse(load("zones.json")).filter(([x, y]) => Math.abs(x) <= B + 1500 && Math.abs(y) <= B + 1500);
  // The forecast's straight-line candidates (engine.mjs near): every zone within r.
  const candidates = (p, r, visit) => {
    const r2 = r * r;
    for (let id = 0; id < zones.length; id++) {
      const dx = zones[id][0] - p[0],
        dy = zones[id][1] - p[1],
        d2 = dx * dx + dy * dy;
      if (d2 < r2) visit(id, Math.sqrt(d2));
    }
  };
  const stops = [];
  for (let i = 0; i < 260; i++) {
    // A few off the sampled streets, to check the straight-line fallback.
    const off = i % 40 === 39;
    const p = off ? [int(B + 700, B + 1400), int(-B, B)] : [int(-B + 300, B - 300), int(-B + 300, B - 300)];
    const limit = [400, 600, 800, 1200][i % 4] * walkM.walk.detour;
    const crossings =
      i % 7 === 3
        ? [{ to: [p[0] + int(-120, 120), p[1] + int(-120, 120)], kind: i % 2 ? "bridge" : "tunnel" }]
        : i % 11 === 5
          ? [{ to: [p[0] + 80, p[1]], kind: "bridge" }, { to: [p[0], p[1] - 90], kind: "tunnel" }]
          : null;
    const shed = [];
    walkM.walkshed(g, zones, p, limit, candidates, (id, d) => shed.push(id, d), crossings);
    // Asked twice, to check the cache gives the same.
    const again = [];
    walkM.walkshed(g, zones, p, limit, candidates, (id, d) => again.push(id, d), crossings);
    if (JSON.stringify(shed) !== JSON.stringify(again)) throw new Error("walkshed cache differs");
    const row = { p, limit, crossings, join: walkM.join(g, p), shed };
    if (i < 25) row.spread = [...walkM.spread(g, p, limit, crossings)].sort((a, b) => a[0] - b[0]);
    stops.push(row);
  }
  const around = [];
  for (let i = 0; i < 40; i++) {
    const p = [int(-B, B), int(-B, B)],
      r = [1, 60, 250, 700][i % 4],
      seen = [];
    walkM.around(g, p, r, (j, d) => seen.push(j, d));
    around.push({ p, r, seen });
  }
  const crossingLength = [
    [[0, 0], { to: [30, 40], kind: "bridge" }],
    [[10.5, -3], { to: [-7, 22.25], kind: "tunnel" }],
  ].map(([p, c]) => [p, c, walkM.crossingLength(p, c)]);
  save("walk", {
    walk: walkM.walk,
    junctions: ids.size,
    graph: { x: g.x, y: g.y, off: g.off, to: g.to, len: g.len, order: g.order, keys: g.keys },
    zones,
    stops,
    around,
    crossingLength,
  });
}

// ---- corridors.mjs on the real rails.json ----
{
  const rails = JSON.parse(load("rails.json"));
  const old = Object.values(rails.old).flat();
  corr.setOld({ old: rails.old });
  const list = corr.corridors;
  const corridors = list.map((c) => ({ id: c.id, legacy: c.legacy, name: c.name, km: c.km, lines: c.lines, box: c.box, mid: c.mid, price: corr.priceOf(c) }));
  // Points along and near the corridors, and anywhere in their area.
  const at = [];
  for (const c of list)
    for (const l of c.lines)
      for (let k = 0; k < l.length; k += 2) {
        const p = [l[k] + range(-50, 50), l[k + 1] + range(-50, 50)];
        at.push([p, corr.corridorAt(p[0], p[1])?.id ?? null]);
        if (k + 3 < l.length) {
          const q = [(l[k] + l[k + 2]) / 2 + range(-35, 35), (l[k + 1] + l[k + 3]) / 2 + range(-35, 35)];
          at.push([q, corr.corridorAt(q[0], q[1])?.id ?? null]);
        }
      }
  const xs = list.flatMap((c) => [c.box[0], c.box[2]]),
    ys = list.flatMap((c) => [c.box[1], c.box[3]]);
  const X0 = Math.min(...xs), X1 = Math.max(...xs), Y0 = Math.min(...ys), Y1 = Math.max(...ys);
  for (let i = 0; i < 1500; i++) {
    const p = [range(X0, X1), range(Y0, Y1)];
    at.push([p, corr.corridorAt(p[0], p[1])?.id ?? null]);
  }
  const near = [];
  for (let i = 0; i < 300; i++) {
    const c = list[i % list.length],
      p = [range(c.box[0] - 800, c.box[2] + 800), range(c.box[1] - 800, c.box[3] + 800)],
      reach = [100, 500, 2500][i % 3],
      mine = i % 2 === 1;
    const h = corr.nearCorridor(p, reach, mine);
    near.push({ p, reach, mine, hit: h && { id: h.c.id, p: h.p, d: h.d } });
  }
  // Own every third section, and one more by its legacy group id.
  const boughtIds = list.filter((_, i) => i % 3 === 0).map((c) => c.id).concat([list[1].legacy]);
  corr.setBought(boughtIds);
  const owns = list.map((c) => corr.owns(c));
  const paths = [];
  for (let i = 0; i < 80; i++) {
    const c = list[i % list.length],
      l = c.lines[0],
      k = 2 * Math.floor(rnd() * (l.length / 2)),
      start = [l[k] + range(-200, 200), l[k + 1] + range(-200, 200)],
      path = [start];
    for (let s = 0; s < 3; s++) {
      const last = path.at(-1);
      path.push([last[0] + range(-1500, 1500), last[1] + range(-1500, 1500)]);
    }
    paths.push([path, corr.oldAlong(path, true), corr.oldAlong(path, false)]);
  }
  const fees = [];
  for (let t = 0; t < 6; t++) {
    const stats = [];
    for (let s = 0; s < 4; s++) {
      if (rnd() < 0.2) {
        stats.push(rnd() < 0.5 ? null : {});
        continue;
      }
      const carried = {};
      for (let e = 0; e < 3; e++) {
        const c = list[Math.floor(rnd() * list.length)];
        carried[rnd() < 0.1 ? "rail:unknown" : c.id] = Math.round(range(0, c.km * 1.4) * 1000) / 1000;
      }
      stats.push({ carried });
    }
    fees.push([stats, corr.freightFee(stats)]);
  }
  corr.setBought("all");
  const ownsAll = list.every((c) => corr.owns(c));
  corr.setOld(null);
  const afterClear = corr.corridorAt(at[0][0][0], at[0][0][1]);
  save("corridors", {
    reuse: corr.reuse,
    freight: corr.freight,
    old,
    corridors,
    at,
    near,
    bought: boughtIds,
    owns,
    paths,
    fees,
    ownsAll,
    afterClear,
  });
}

// ---- airports.mjs (Austin) ----
{
  const serves = [],
    runway = [],
    crosses = [];
  for (let i = 0; i < 600; i++) {
    const port = air.airports[i % 2],
      p = [port.terminal[0] + range(-600, 600), port.terminal[1] + range(-600, 600)],
      r = [400, 80, 1000][i % 3];
    serves.push([p, r, air.servesAirport(p, r)?.code ?? null]);
  }
  for (let i = 0; i < 1500; i++) {
    const r = air.runways[i % air.runways.length],
      p = [range(Math.min(r[2], r[4]) - 300, Math.max(r[2], r[4]) + 300), range(Math.min(r[3], r[5]) - 300, Math.max(r[3], r[5]) + 300)],
      pad = [0, 20, 200][i % 3],
      hit = air.runwayAt(p, pad);
    runway.push([p, pad, hit ? hit[0] + " " + hit[1] : null]);
    const q = [p[0] + range(-1500, 1500), p[1] + range(-1500, 1500)],
      c = air.crosses(p, q);
    crosses.push([p, q, c ? c[0] + " " + c[1] : null]);
  }
  const grounds = air.airportGrounds.map((g) => ({ code: g.code, ring: g.ring, box: g.box }));
  // Census cells near the airports with made-up homes and jobs.
  const zones = JSON.parse(load("zones.json")).filter(([x, y]) =>
    air.airportGrounds.some((g) => x >= g.box[0] - 500 && x <= g.box[2] + 500 && y >= g.box[1] - 500 && y <= g.box[3] + 500));
  const home = zones.map(() => (rnd() < 0.5 ? 0 : Math.round(range(0, 400)))),
    work = zones.map(() => Math.round(range(0, 3000)));
  const before = structuredClone(zones);
  const moved = air.gatherJobs(zones, home, work);
  const msy = { code: "MSY", name: "x", p: [0, 0], terminal: [1, 2], enplaned: 5, year: 2025 };
  const passenger = [
    [msy, { origin: [-90.3, 30.05], kx: 96400, ky: 110900 }],
    [msy, { origin: [-90.3, 30.05], kx: 0, ky: 110900 }],
    [msy, null],
    [{ ...msy, code: "AUS" }, { origin: [-90.3, 30.05], kx: 96400, ky: 110900 }],
  ].map(([a, f]) => [a, f, air.passengerAirport(a, f).terminal]);
  save("airports", {
    air: air.air,
    airports: air.airports.map((a) => ({ ...a, daily: air.daily(a) })),
    fields: Object.entries(air.fields),
    runways: air.runways,
    serves,
    runway,
    crosses,
    underground: [0, 1, 2, 3, 4].flatMap((m) => ["surface", "cut", "deep", "elevated"].map((k) => [m, k, air.underground(m, k)])),
    grounds,
    gather: { zones: before, home, work, after: zones, moved },
    passenger,
  });
}

// ---- operations.mjs parking on the crash save's lines ----
{
  const save0 = JSON.parse(readFileSync(lab + "/tests/fixtures/right-of-way-crash-save.json"));
  const lines = save0.lines;
  const cases = [];
  for (let t = 0; t < 12; t++) {
    const sites = [];
    for (let s = 0; s < 14; s++) {
      const l = lines[Math.floor(rnd() * lines.length)],
        q = l.points[Math.floor(rnd() * l.points.length)],
        p = [Math.round(q[0] + range(-1100, 1100)), Math.round(q[1] + range(-1100, 1100))];
      const kind = rnd();
      if (kind < 0.45)
        sites.push({
          p,
          phase: rnd() < 0.85 ? "open" : "building",
          spaces: [0, 120, 400, 1500][Math.floor(rnd() * 4)],
          fee: rnd() < 0.3 ? 0 : [2, 5, 9.5][Math.floor(rnd() * 3)],
          shared: rnd() < 0.5,
        });
      else {
        // Most workplaces sit by a garage, so shared garages find tenants.
        const lot = sites.filter((v) => v.spaces).at(-1);
        if (lot && rnd() < 0.7) (p[0] = lot.p[0] + int(-350, 350)), (p[1] = lot.p[1] + int(-350, 350));
        sites.push({
          p,
          phase: rnd() < 0.9 ? "open" : "owned",
          jobs: Math.round(range(0, 2500)),
          ...(rnd() < 0.7 ? { occupancy: Math.round(range(0.3, 1) * 100) / 100 } : {}),
        });
      }
    }
    const stats = lines.map(() => {
      const limit = Math.round(range(0, 60000));
      return { limit, rides: Math.round(range(0, limit * 1.1)) };
    });
    const before = structuredClone(stats);
    const lots = ops.parking(sites, lines, stats);
    cases.push({
      sites,
      stats: before,
      after: stats,
      lots: [...lots.entries()].map(([lot, v]) => ({ site: sites.indexOf(lot), ...v })),
    });
  }
  save("operations", { lines: lines.map((l) => ({ points: l.points, fare: l.fare })), cases });
}
