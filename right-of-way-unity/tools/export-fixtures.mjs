// Writes parity fixtures for the C# simulation from the web game's own code.
// Usage: node tools/export-fixtures.mjs <path to deep-cuts-game-lab- checkout> [out dir]
// Every fixture holds the inputs and the web game's outputs, so the C# tests
// (RightOfWay.Sim.Tests/Parity*) can check the port number by number.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const lab = resolve(process.argv[2] || "../deep-cuts-game-lab-");
const out = resolve(process.argv[3] || new URL("../fixtures", import.meta.url).pathname);
mkdirSync(out, { recursive: true });
const mod = (n) => import(lab + "/right-of-way/" + n + ".mjs");
const engine = await mod("engine");
const economy = await mod("economy");
const fleet = await mod("fleet");
const rush = await mod("rush");
const fares = await mod("fares");
const market = await mod("market");
const works = await mod("works");
const goals = await mod("goals");
const settings = await mod("settings");
const rules = await mod("service-rules");

const load = (n) => readFileSync(lab + "/right-of-way/" + n);
const clone = (v) => structuredClone(v);
// Typed arrays and Infinity/NaN as plain JSON the C# side reads back.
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
// Seeded random numbers so the fixtures are the same every run.
let seed = 12345;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

// ---- The crash save and a real forecast on it (Austin data) ----
const save0 = JSON.parse(readFileSync(lab + "/tests/fixtures/right-of-way-crash-save.json"));
const zones = JSON.parse(load("zones.json"));
const od = new Uint16Array(load("commutes.bin").buffer.slice(0));
const data = engine.census(zones, od);
const result = engine.forecast(clone(save0), data);
const lines = save0.lines;
const stats = result.stats;
const statKeys = ["times", "rides", "revenue", "expense", "every", "cycle", "limit", "demand", "top",
  "market", "potential", "intercity", "night", "late", "fleet", "grant", "build", "recovery", "extra"];
const pick = (t) => Object.fromEntries(statKeys.filter((k) => t[k] !== undefined).map((k) => [k, t[k]]));
const lineKeys = ["id", "mode", "points", "legs", "fare", "fareKind", "perKm", "perZone", "offPeak", "pass",
  "every", "real", "kept", "cost", "granted", "opened", "late", "hold", "trial", "platforms"];
const pickLine = (l) => Object.fromEntries(lineKeys.filter((k) => l[k] !== undefined).map((k) => [k, l[k]]));

// ---- goals.ramp, works ----
{
  const ramp = [-5, 0, 0.5, 1, 6, 12, 24, 30, 120, NaN].map((a) => [a, goals.ramp(a)]);
  const months = [];
  for (const mode of [0, 1, 2, 3, 4])
    for (const method of ["surface", "road", "elevated", "cut", "deep", 1.37])
      for (const km of [0, 0.4, 3, 15, 80, 400])
        for (const stops of [0, 6])
          months.push([mode, method, km, stops, works.buildMonths(mode, method, km, stops)]);
  const progress = [];
  for (const w of [{ start: 10, months: 24 }, { start: 0, months: 1 }, { ready: true, start: 5, months: 9 }])
    for (const m of [0, 5, 10, 22, 40]) for (const part of [0, 0.5]) progress.push([w, m, part, works.progress(w, m, part)]);
  save("works", { ramp, months, progress });
}

// ---- economy ----
{
  const ride = [];
  for (const trips of [0, 1, 1000, 22000, 5e5, 3e6])
    for (const fares of [0, 0.001, 0.02, 1.5, 20])
      for (const costs of [Infinity, 0, 0.5, 30]) ride.push([trips, fares, costs, economy.rideGrant(trips, fares, costs), economy.grantShare(trips, fares)]);
  const s2 = clone(stats);
  const g = economy.grants(lines, s2);
  const grants = { totals: g, per: s2.map((t) => ({ grant: t.grant, recovery: t.recovery, build: t.build })) };
  const interest = [[0, 0], [500, 0], [500, -40], [0, 120]].map(([debt, cash]) => [debt, cash, economy.interest({ debt, cash })]);
  const credit = [];
  for (const debt of [0, 300, 2000])
    for (const r of [null, { net: 5, interest: 1, build: 2 }, { net: -9, interest: 3, build: 0 }])
      credit.push([debt, r, economy.credit({ debt }, r)]);
  // settle: twelve months in a row on states that swing above and below zero.
  const settle = [];
  for (const start of [{ cash: 50, debt: 0 }, { cash: -20, debt: 380 }, { cash: 5, debt: 4000 }, { cash: 900, debt: 100 }]) {
    const s = { ...clone(start), lines: lines.slice(0, 3).map((l) => ({ granted: l.granted })) };
    const steps = [];
    for (let m = 0; m < 12; m++) {
      const net = Math.round((rnd() - 0.6) * 80 * 100) / 100;
      const res = { net, interest: rnd() * 3, build: rnd() * 2, stats: [{ build: rnd() }, {}, { build: 0.5 }] };
      const before = clone(s);
      const notes = economy.settle(s, res);
      steps.push({ before, results: res, after: clone(s), notes });
    }
    settle.push(steps);
  }
  const uplift = [];
  for (const site of save0.sites.slice(0, 30)) for (const m of [0, 13000, 13858, 14000]) uplift.push([site.p, m, economy.uplift(site.p, lines, m)]);
  // intercity on a made-up region: four towns 45–120 km apart.
  const towns = [[0, 0], [45000, 5000], [90000, -20000], [10000, 120000]];
  const zz = [], home = [], work = [];
  for (const t of towns)
    for (let i = 0; i < 40; i++) {
      zz.push([Math.round(t[0] + (rnd() - 0.5) * 8000), Math.round(t[1] + (rnd() - 0.5) * 8000)]);
      home.push(Math.round(rnd() * 900));
      work.push(Math.round(rnd() * 700));
    }
  const ilines = [
    { mode: 3, fare: 6, points: [towns[0], towns[1], towns[2]] },
    { mode: 4, fare: 25, points: [towns[0], towns[2], towns[3]] },
    { mode: 1, fare: 2, points: [[0, 0], [2000, 0]] },
  ];
  const istats = [{ rides: 100, times: [0, 30, 62] }, { rides: 50, times: [0, 26, 60] }, { rides: 10, times: [0, 5] }];
  const iprice = fares.prices(ilines.map((l, i) => (i === 0 ? { ...l, fareKind: "km", perKm: 0.08 } : l)));
  const a = clone(istats), b = clone(istats);
  economy.intercity(ilines, a, { zones: zz, home, work }, [1, 0.7]);
  economy.intercity(ilines, b, { zones: zz, home, work }, [], iprice);
  const intercity = { lines: ilines, stats: istats, data: { zones: zz, home, work }, scale: [1, 0.7], plain: a, priced: b, price: iprice };
  const cover = [[{ farebox: 17, ops: 100 }], [{ farebox: 16.9, ops: 100 }]].map(([r]) => [r, economy.coversFares(r)]);
  save("economy", { rules: economy.rules, ride, grants, interest, credit, settle, uplift, intercity, cover });
}

// ---- rush ----
{
  const cases = [];
  for (const [i, l] of lines.entries())
    for (const minutes of [3, 10, 15, 30])
      for (const want of [0, 500, 8000, 40000])
        for (const cut of [0, 1]) {
          const seats = fleet.seats[l.mode];
          cases.push({ line: i, minutes, want, cut, crowd: rush.crowd(l, seats, minutes, want, cut), full: rush.full(l, seats, minutes, cut) });
        }
  const shares = lines.map((l) => [rush.shares(l, 0), rush.shares(l, 1)]);
  const breaks = [];
  for (const mode of [0, 2, 4]) for (const c of [1, 0.6]) for (const top of [0.5, 1.4]) breaks.push([mode, 12, c, top, rush.breaks(mode, 12, c, top)]);
  const clocks = [0, 7.3, 48, 100.9, -12].map((c) => [c, rush.hourOf(c)]);
  const stalls = [];
  for (let line = 0; line < 4; line++) for (let day = 0; day < 6; day++) stalls.push([line, day, 9, 2.5, rush.stall(line, day, 9, 2.5)]);
  save("rush", { cases, shares, breaks, clocks, stalls });
}

// ---- fares ----
{
  const variants = [];
  lines.forEach((l, i) => {
    variants.push(l);
    if (i % 3 === 0) variants.push({ ...l, fareKind: "km", perKm: 0.12 });
    if (i % 3 === 1) variants.push({ ...l, fareKind: "zone", perZone: 0.75, pass: "monthly" });
    if (i % 3 === 2) variants.push({ ...l, fareKind: "zone", offPeak: 0.25, pass: "student" });
  });
  const per = variants.map((l) => ({
    line: pickLine(l),
    mult: fares.mult(l),
    relief: fares.relief(l),
    ladder: fares.ladder(l),
    price: fares.prices([l])[0],
    zones: fares.zoneSpan(l),
    first: fares.price(l, 0, l.points.length - 1),
  }));
  const pts = [];
  for (let k = 0; k < 40; k++) {
    const p = [Math.round((rnd() - 0.5) * 160000), Math.round((rnd() - 0.4) * 200000)];
    pts.push([p, fares.zoneOf(p)]);
  }
  save("fares", { per, zones: pts, centers: fares.zone.centers });
}

// ---- fleet ----
{
  // Each line as saved, then pushed off its settled service: run at the
  // edge of its range, and packed with twice the riders, so plan() and
  // settled() have to move.
  const cases = [];
  lines.forEach((l, i) => {
    const t = stats[i], [lo, hi] = fleet.rangeOf(l);
    cases.push([l, t]);
    cases.push([{ ...l, every: lo }, t]);
    cases.push([{ ...l, every: hi }, { ...t, demand: (t.demand ?? t.rides) * 2.2, top: (t.top || 0) + 0.9 }]);
  });
  const per = cases.map(([l, t]) => {
    const est = [];
    for (const m of [2, 5, 10, 15, 30, 45]) est.push(fleet.estimate(l, t, m));
    return {
      line: pickLine(l),
      stats: pick(t),
      every: fleet.every(l),
      estimate: est,
      plan: fleet.plan(l, t, false),
      planHeld: fleet.plan(l, t, true),
      settled: fleet.settled(l, t),
      full: fleet.full(t),
    };
  });
  const s = { month: save0.month, cut: false, lines: clone(lines) };
  // Make one line a fresh trial so adjust() exercises the take-back rule.
  s.lines[1].trial = { from: 20, to: s.lines[1].every, cycle: stats[1].cycle, net: 99, rides: stats[1].rides * 2 };
  s.lines[2].hold = save0.month + 5;
  const before = clone(s);
  const changed = fleet.adjust(s, { stats });
  const adjust = { before: { ...before, lines: before.lines.map(pickLine) }, after: s.lines.map(pickLine), changed: changed.map((c) => ({ line: s.lines.indexOf(c.line), added: c.added })) };
  const tight = [];
  for (const cycle of [20, 64.3, 140]) for (const n of [0, 1, 3, 9, 40]) for (const mode of [0, 3]) tight.push([cycle, n, mode, fleet.tightest(cycle, n, mode)]);
  save("fleet", { crash: { lines: lines.map(pickLine), stats: stats.map(pick) }, per, adjust, tight });
}

// ---- routes: the whole network on the crash save, with the forecast's real times ----
{
  const mk = (ls, st) => {
    const r = engine.routes(ls, st);
    const n = r.n;
    const pairs = [];
    for (let k = 0; k < 400; k++) {
      const s = Math.floor(rnd() * n), e = Math.floor(rnd() * n);
      const p = r.path(s, e);
      pairs.push({ s, e, path: Array.from(p), walks: p.walks, legs: r.legs(s, e, []) });
    }
    // from[] is not returned; paths and legs above stand in for it.
    return { lines: ls.map(pickLine), stats: st.map((t) => ({ times: t.times, every: t.every })), n, base: r.base, time: r.time, ride: r.ride, wait: r.wait, pairs };
  };
  const crash = mk(lines, stats);
  // A small made-up grid with timed connections and dearer fares on one line.
  const A = [0, 0], B = [1000, 0], C = [2000, 0], D = [1000, 1000], E = [1050, -1200];
  const gl = [
    { mode: 0, fare: 1.25, points: [A, B, C] },
    { mode: 2, fare: 2.5, points: [D, [1000, 40], E], platforms: { "1000,40": { pulse: true } } },
    { mode: 1, fare: 2, fareKind: "km", perKm: 0.1, points: [[-300, 900], D, [2600, 900]] },
  ];
  const gs = [{ times: [0, 4, 8], every: 12 }, { times: [0, 0.2, 3.1] }, { times: [0, 2.5, 6], every: 7.5 }];
  save("routes", { crash, grid: mk(gl, gs) });
}

// ---- market ----
{
  const sites = save0.sites.slice(0, 40);
  const per = [];
  for (const site of sites)
    for (const month of [site.opens ?? 0, 13858, 13858 + 12 * 40])
      per.push({
        site, month,
        condition: market.condition(site, month),
        refit: market.refitCost(site, month),
        rebuild: market.rebuildCost(site),
        pastLife: market.pastLife(site, month),
        reserved: market.reserved(site),
        roll: market.rentRoll(site, 1.12, { used: 0.8 }, month),
        rollEmpty: market.rentRoll(site, 1, null, month),
        shopJobs: market.shopJobs(site),
      });
  const fit = [-1, 0, 0.4, 1, 1.5, 2, 3, NaN].map((u) => [u, market.fit(u)]);
  const cyc = [0, 1, 27, 54, 108, 13858].map((m) => [m, market.cycle(m)]);
  const mix = [[0, 0, 0], [100, 50, 10], [10, 400, 300], [500, 200, 0]].map((a) => [a, market.mixRoom(...a)]);
  // areas() + siteMarkets() with a made-up zone grid.
  const zz = [], ppl = [];
  for (let x = -6000; x <= 6000; x += 400) for (let y = -6000; y <= 6000; y += 400) { zz.push([x, y]); ppl.push([Math.round(rnd() * 300), Math.round(rnd() * 200)]); }
  const near = (p, r, visit) => zz.forEach((z, i) => { const d = Math.hypot(z[0] - p[0], z[1] - p[1]); if (d < r) visit(i, d); });
  const al = [
    { opened: 100, points: [[0, 0], [1000, 0], [2000, 100]] },
    { points: [[1050, 40], [1000, 2000], [-3000, -3000]] },
  ];
  const use = [100, 400, 50, 900, 20, 0];
  const list = market.areas(al, use, near, (z) => ppl[z][0] + ppl[z][1], { month: 240, split: (z) => ppl[z] });
  const listWon = market.areas(al, use, near, (z) => ppl[z][0] + ppl[z][1], { month: 240, won: [[0, 0, 500, 40, 9000], [1000, 2000, 80, 5, 1200]] });
  const asites = [
    { p: [10, 10], phase: "open", residents: 300, jobs: 100, plan: { use: 3, stories: 5, share: 60 } },
    { p: [1100, 20], phase: "building", residents: 0, jobs: 800, plan: { use: 2 } },
    { p: [5000, 5000], phase: "open", residents: 50, jobs: 0 },
    { p: [0, 0], spaces: 300, phase: "open" },
  ];
  const before = clone(list);
  const sm = market.siteMarkets(asites, list);
  save("market", { market: market.market, per, fit, cycle: cyc, mix, areas: { zones: zz, people: ppl, lines: al, use, list: before, listWon, sites: asites, after: list, siteMarkets: sm, full: market.fullness(list) } });
}

// ---- service rules ----
{
  const l = { mode: 2, points: [[0, 0], [10, 10]], platforms: { "0,0": { access: true, bike: true, long: true }, "10,10": { pulse: true, long: true } } };
  save("service", {
    line: l,
    radius: [rules.stationRadius(l, [0, 0]), rules.stationRadius(l, [10, 10]), rules.stationRadius(l, [5, 5], 4)],
    wait: [rules.transferWait(l, [10, 10], 7, 100), rules.transferWait(l, [10, 10], 7, 200), rules.transferWait(l, [0, 0], 7, 10)],
    long: rules.longFleet(l),
    standby: [[9, 550, rules.standbyCost(9, 550)], [31, 2650, rules.standbyCost(31, 2650)]],
  });
}
console.log("defaults", JSON.stringify(settings.defaults));
