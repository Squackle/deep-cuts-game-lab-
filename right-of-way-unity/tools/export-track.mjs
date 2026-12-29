// Writes parity fixtures for the track modules: terrain, depth, curves,
// renewal and observed (fixtures/terrain.json, depth.json, curves.json,
// renewal.json, observed.json).
// Usage: node tools/export-track.mjs <path to deep-cuts-game-lab- checkout> [out dir]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";

const lab = resolve(process.argv[2] || "../deep-cuts-game-lab-");
const out = resolve(process.argv[3] || new URL("../fixtures", import.meta.url).pathname);
mkdirSync(out, { recursive: true });
const mod = (n) => import(lab + "/right-of-way/" + n + ".mjs");
const terrain = await mod("terrain");
const depth = await mod("depth");
const curves = await mod("curves");
const renewal = await mod("renewal");
const observed = await mod("observed");
const { region } = await mod("region");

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
const save = (name, v) => {
  const s = JSON.stringify(plain(v));
  writeFileSync(out + "/" + name + ".json", s);
  console.log("wrote", name, (s.length / 1024).toFixed(0) + " KB");
};
let seed = 12345;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (a) => a[Math.floor(rnd() * a.length)];

const save0 = JSON.parse(readFileSync(lab + "/tests/fixtures/right-of-way-crash-save.json"));
const legsOf = (l) => l.legs || l.points.slice(1).map((p, i) => [l.points[i], p]);
const allLegs = save0.lines.flatMap(legsOf);
const railLegs = save0.lines.filter((l) => l.mode >= 2).flatMap(legsOf);

// Made-up legs that test the edges: hairpins, doubling back, repeated points,
// near-straight bends, long sweeping curves.
const odd = [
  [[0, 0], [500, 0], [500, 500]],
  [[0, 0], [1000, 0], [0, 10]],
  [[0, 0], [1000, 0], [1000, 0], [2000, 300]],
  [[0, 0], [400, 1], [800, 0], [1200, 2]],
  [[0, 0], [300, 300], [600, 0], [900, 300], [1200, 0]],
  [[0, 0], [20, 0], [20, 20], [40, 20]],
  [[0, 0], [5000, 0], [5000, 5000], [0, 5000], [0, 200]],
  [[0, 0], [100, 0]],
  [[0, 0], [0.3, 0], [600, 600]],
];
for (let n = 0; n < 25; n++) {
  const pts = [[Math.round(rnd() * 20000 - 10000), Math.round(rnd() * 20000 - 10000)]];
  const m = 2 + Math.floor(rnd() * 7);
  for (let i = 0; i < m; i++) {
    const [x, y] = pts.at(-1),
      d = 30 + rnd() * 3000,
      a = rnd() * 2 * Math.PI;
    pts.push([x + Math.cos(a) * d, y + Math.sin(a) * d]);
  }
  odd.push(pts);
}

// ---- curves ----
{
  // Every rail leg, every third bus leg (the fixture stays small).
  const busLegs = save0.lines.filter((l) => l.mode < 2).flatMap(legsOf).filter((_, i) => i % 3 === 0);
  const legs = [...railLegs, ...busLegs, ...odd];
  const cruises = [35, 80, 120, 160, 300];
  const rows = legs.map((leg, i) => {
    const sh = curves.shape(leg);
    const c1 = cruises[i % cruises.length],
      c2 = cruises[(i + 2) % cruises.length];
    const g = curves.glide(leg, c1);
    return {
      leg,
      fillets: curves.fillets(leg),
      path: sh.path,
      caps: sh.caps,
      slowdown: cruises.map((c) => [c, curves.slowdown(leg, c)]),
      slow: [c1, c2].map((c) => [c, curves.slow(leg, c)]),
      glide: [c1, [0, 0.01, 0.1, 0.25, 0.37, 0.5, 0.75, 0.99, 1].map((u) => [u, g(u)])],
    };
  });
  const moved = [];
  for (let i = 0; i + 1 < legs.length; i += 3) moved.push([legs[i], legs[i + 1], curves.moved(legs[i], legs[i + 1])]);
  for (let i = 0; i < railLegs.length; i += 4) {
    const shifted = railLegs[i].map(([x, y]) => [x + 9, y - (i % 3) * 8]);
    moved.push([railLegs[i], shifted, curves.moved(railLegs[i], shifted)]);
  }
  const index = railLegs.slice(0, 20).map((l) => curves.curve(l, 3));
  const near = curves.beside(index);
  const beside = { index, probes: allLegs.slice(0, 60).map((p) => [p, near(p)]) };
  const limit = [0, 1, 50, 300, 1200, 7000].map((r) => [r, curves.limit(r)]);
  save("curves", { rows, moved, beside, limit });
}

// ---- terrain ----
{
  const [x0, y0, cell, w, h] = region.terrain;
  const all = new Int16Array(gunzipSync(load("elevation.z.bin")).buffer.slice(0));
  if (all.length !== w * h) throw new Error("elevation size");
  // A window over Austin's core and western hills keeps the fixture small.
  const i0 = Math.floor((-32000 - x0) / cell),
    j0 = Math.floor((-46000 - y0) / cell),
    cw = 190,
    ch = 230;
  const heights = new Int16Array(cw * ch);
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) heights[j * cw + i] = all[(j0 + j) * w + i0 + i];
  const meta = [x0 + i0 * cell, y0 + j0 * cell, cell, cw, ch];
  const gz = gzipSync(Buffer.from(heights.buffer)).toString("base64");
  terrain.setTerrain(meta, heights);
  const lo = [meta[0], meta[1]],
    hi = [meta[0] + cw * cell, meta[1] + ch * cell];
  const ground = [];
  for (let n = 0; n < 2000; n++) {
    const x = lo[0] - 3000 + rnd() * (hi[0] - lo[0] + 6000),
      y = lo[1] - 3000 + rnd() * (hi[1] - lo[1] + 6000);
    ground.push([x, y, terrain.ground(x, y)]);
  }
  ground.push([meta[0], meta[1], terrain.ground(meta[0], meta[1])]);
  ground.push([hi[0], hi[1], terrain.ground(hi[0], hi[1])]);
  // Random straight runs across the hills, plus the crash save's legs (rail
  // legs curved, as the engine passes them).
  const paths = [];
  for (let n = 0; n < 60; n++) {
    const pts = [[lo[0] + rnd() * (hi[0] - lo[0]), lo[1] + rnd() * (hi[1] - lo[1])]];
    const m = 1 + Math.floor(rnd() * 4);
    for (let i = 0; i < m; i++) {
      const [x, y] = pts.at(-1),
        d = 200 + rnd() * 9000,
        a = rnd() * 2 * Math.PI;
      pts.push([x + Math.cos(a) * d, y + Math.sin(a) * d]);
    }
    paths.push(pts);
  }
  for (const l of save0.lines) for (const leg of legsOf(l)) paths.push(l.mode >= 2 && leg.length > 2 ? curves.curve(leg, l.mode) : leg);
  const rates = [{ elevated: 35, deep: 115 }, { elevated: 50, deep: 160 }];
  const works = [];
  paths.forEach((p, i) => {
    for (const kind of ["surface", "elevated", "cut"])
      for (const mode of [1, 2, 3, 4]) {
        if (kind === "cut" && mode !== 2) continue;
        const r = rates[i % 2],
          offsets = kind === "elevated" ? [undefined, 8, 4 + (i % 30)] : [undefined, 0];
        for (const off of offsets) {
          // A fresh copy each call, so the web game's per-path cache never
          // answers for another set of rates.
          const q = p.map((x) => x.slice());
          works.push([i, kind, mode, r, off ?? null, terrain.works(q, kind, mode, r, off)]);
        }
      }
  });
  const fit = [];
  for (let i = 0; i < paths.length; i += 5) {
    const g = [0.05, 0.025, 0.035][i % 3],
      off = [0, 8, -3.5][i % 3],
      f = terrain.fit(paths[i], g, off);
    fit.push([i, g, off, f.map((s) => [s.p[2], s.ground, s.track])]);
  }
  const steepest = paths.map((p) => terrain.steepest(p));
  // With no terrain: flat, nothing extra.
  terrain.setTerrain(null);
  const flat = {
    has: terrain.hasTerrain(),
    ground: terrain.ground(1000, 2000),
    works: terrain.works(paths[0], "surface", 3, rates[0]),
    steepest: terrain.steepest(paths[0]),
  };
  save("terrain", { meta, gz, ground, paths, works, fit, steepest, flat, earth: terrain.earth, limits: terrain.limits });
}

// ---- depth ----
{
  const kinds = ["surface", "elevated", "cut", "deep"];
  const lines = [];
  for (const l0 of save0.lines) {
    lines.push(clone(l0));
    for (let v = 0; v < 3; v++) {
      const l = clone(l0);
      if (l.mode >= 2 || v === 2) {
        if (v === 2 && l.mode < 2) l.mode = 2 + (l.id % 3);
        const legs = l.points.length - 1;
        l.kinds = Array.from({ length: legs }, () => (rnd() < 0.15 ? "" : pick(kinds)));
        if (rnd() < 0.3) l.kinds.length = Math.max(0, legs - 2);
        if (rnd() < 0.3) l.method = pick(kinds);
        for (let i = 0; i < legs; i++) {
          if (rnd() < 0.4) {
            const kind = depth.kindAt(l, i);
            if (!depth.rangeOf[kind]) continue;
            const [a, b] = depth.rangeOf[kind];
            const height = rnd() < 0.2 ? depth.levels[kind] : Math.round(a + rnd() * (b - a));
            depth.putDesign(l, l.points[i], l.points[i + 1], rnd() < 0.15 ? { kind: pick(kinds), height } : { kind, height });
          }
        }
      } else {
        for (let i = 0; i < l.points.length - 1; i++)
          if (rnd() < 0.5) depth.putDesign(l, l.points[i + 1], l.points[i], { highway: Math.round(rnd() * 3000) / 1000 });
      }
      lines.push(l);
    }
  }
  const rows = lines.map((l) => {
    const n = l.points.length - 1;
    const legKm = Array.from({ length: n }, () => (rnd() < 0.3 ? rnd() * 0.5 : rnd() * 4));
    const t = depth.tidy(clone(l));
    return {
      line: l,
      kindAt: Array.from({ length: n }, (_, i) => depth.kindAt(l, i)),
      kindsOf: depth.kindsOf(l),
      heightAt: Array.from({ length: n }, (_, i) => depth.heightAt(l, i)),
      design: Array.from({ length: n }, (_, i) => depth.designAt(l, i) ?? null),
      changes: depth.changes(l),
      legKm,
      ramps: depth.ramps(l, (i) => legKm[i] || 0),
      tidy: { kinds: t.kinds ?? null, method: t.method ?? null },
      summary: depth.summary(l),
      summaryKm: depth.summary(l, (i) => legKm[i] || 0),
    };
  });
  const portal = [];
  for (const a of [...kinds, "road"]) for (const b of [...kinds, "road"]) for (const m of [0, 1, 2, 3, 4, 5]) portal.push([a, b, m, depth.portalCost(a, b, m)]);
  const keys = [
    [[1, 2], [3, 4]],
    [[-5, 10.5], [-5, 9]],
    [[100, 2], [20, 3]],
    [[0, 0], [-0.25, 7]],
  ].map(([a, b]) => {
    const l = { points: [a, b] };
    depth.putDesign(l, a, b, { highway: 1 });
    return [a, b, Object.keys(l.design)[0]];
  });
  save("depth", { rows, portal, keys });
}

// ---- renewal ----
{
  const rows = [];
  for (const mode of [0, 1, 2, 3, 4])
    for (const start of [[null, null], [-120, null], [5, null], [null, 40], [-96, -120], [200, 3]])
      for (const month of [0, 12, 100, 300, 420, 700, 1200]) {
        const l = { mode };
        if (start[0] != null) l.renewed = start[0];
        if (start[1] != null) l.opened = start[1];
        const q = [null, { cost: 120 }, { cost: 300, rights: 40 }, { cost: 10, rights: 9 }][rows.length % 4];
        rows.push({
          l,
          month,
          q,
          since: renewal.since(l, month),
          condition: renewal.lineCondition(l, month),
          wear: renewal.lineWear(l, month),
          off: renewal.lineWear(l, month, true),
          cost: renewal.renewCost(l, q, month),
        });
      }
  const r = { mode: 3, worn: true };
  renewal.renew(r, 77);
  save("renewal", { rows, renewed: r, constants: renewal.renewal });
}

// ---- observed ----
{
  const net = JSON.parse(load("scenarios/capmetro.json"));
  const lines = net.lines.slice(0, 40).map((r, i) => ({
    id: i + 1,
    mode: r.mode,
    points: r.points,
    every: r.every,
    fare: [1.25, 1.25, 1.25, 3.5, 25][r.mode],
    real: true,
    kept: true,
    method: r.mode < 2 ? "road" : "surface",
  }));
  const bus = lines.filter((l) => l.mode < 2),
    rail = lines.filter((l) => l.mode === 3);
  const fb = bus.map(() => 1 + Math.floor(rnd() * 14)),
    fr = rail.map(() => 2 + Math.floor(rnd() * 6));
  const accBus = { boardings: 22490883, fares: 13886045, hours: 1312824, hour: 180.29 },
    accRail = { boardings: 477322, fares: 1310660, hours: 28388, hour: 1227.38 };
  const input = clone(lines);
  observed.timetable(bus, accBus, fb);
  observed.timetable(rail, accRail, fr);
  const timetabled = clone(lines);
  // Some changed after: new headway, a stop added, not kept.
  lines.forEach((l, i) => {
    if (i % 7 === 3) l.every = l.every + 2;
    if (i % 11 === 5) l.points = [...l.points, [0, 0]];
    if (i % 13 === 4) l.kept = false;
    if (i % 17 === 6) delete l.every;
  });
  const changed = clone(lines);
  const observedFor = lines.map((l) => clone(observed.observedFor(l) ?? null));
  const stats = lines.map(() => ({ rides: rnd() < 0.1 ? 0 : Math.round(rnd() * 9000) }));
  observed.anchorReceipts(lines, stats);
  const anchored = lines.map((l) => l.observed ?? null);
  // A second run where the model has fewer riders than reported.
  const lines2 = clone(timetabled);
  const stats2 = lines2.map(() => ({ rides: Math.round(rnd() * 50) }));
  observed.anchorReceipts(lines2, stats2);
  const anchored2 = lines2.map((l) => l.observed ?? null);
  const hist = [];
  for (const mode of [0, 1, 2, 3, 4])
    for (const method of ["road", "surface", "cut"])
      for (const extra of [{}, { vintage: 2010 }, { vintage: 1975, buses: 40 }, { vintage: 2024, buses: 12, terminals: 2 }, { vintage: 2000, existingTrack: true }, { vintage: 0, buses: 3 }])
        for (const real of [true, false]) {
          const l = { mode, method, real, points: [[0, 0], [1, 1], [2, 2]], ...extra };
          const km = Math.round(rnd() * 400) / 10,
            fleet = Math.floor(rnd() * 30);
          hist.push([l, km, fleet, observed.historicalCost(l, km, fleet)]);
        }
  save("observed", {
    input, fleetBus: fb, fleetRail: fr, accBus, accRail, timetabled, changed, observedFor, stats, anchored,
    stats2, anchored2, hist,
  });
}
