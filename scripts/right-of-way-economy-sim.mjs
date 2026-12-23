// Plays scripted Right of Way strategies month by month under the money rules
// and prints cash, rides and monthly net. Run: node scripts/right-of-way-economy-sim.mjs
import { readFileSync } from "node:fs";
import { setOld } from "../right-of-way/corridors.mjs";
import { census, forecast, quote, tile } from "../right-of-way/engine.mjs";
import { update as rushHour } from "../right-of-way/rush.mjs";
import { borrow, coversFares, settle, uplift } from "../right-of-way/economy.mjs";
import { condition, expired, rebuild, rebuildCost, refitCost, worthRebuild } from "../right-of-way/market.mjs";
import { lineCondition, renew, renewCost } from "../right-of-way/renewal.mjs";
import { advance, income } from "../right-of-way/operations.mjs";
import { districtPrice, landRate, project, sqft } from "../right-of-way/land.mjs";
import { yearly } from "../right-of-way/growth.mjs";
import { buildMonths } from "../right-of-way/works.mjs";
// Lines open once built (works.mjs); --instant opens them on the day they are
// paid for, as the sim did before Dec 23 2026.
const instant = process.argv.includes("--instant");
const building = new WeakMap();
// Pays for line l now and opens it once its build time has passed.
function begin(s, l, km) {
  const done = s.month + (instant ? 0 : buildMonths(l.mode, l.method, km));
  if (!building.has(s)) building.set(s, []);
  building.get(s).push({ ...l, opened: done });
}
// Lines whose build time is up join the network.
function finish(s) {
  const list = building.get(s) || [];
  for (const l of list.filter((v) => v.opened <= s.month)) {
    s.lines.push(l);
    list.splice(list.indexOf(l), 1);
  }
}
// Regional growth pool (growth.mjs); --no-pool keeps the old per-stop growth.
const pool = !process.argv.includes("--no-pool");

const load = (n) => readFileSync(new URL("../right-of-way/" + n, import.meta.url));
// Track on old rail corridors costs what the game charges (corridors.mjs).
setOld(JSON.parse(load("rails.json")));
const bytes = load("commutes.bin");
// Errand trips and riders with no car (trips.bin), as the game loads them.
let others = null;
try {
  others = new Uint8Array(load("trips.bin"));
} catch {}
const data = census(
  JSON.parse(load("zones.json")),
  new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2),
  others,
);
const owned = [];
for (let x = -30; x < 10; x++)
  for (let y = -10; y < 30; y++) owned.push(x + "," + y);
// Buying districts: the game starts with four around downtown Austin.
const start = ["-1,-1", "0,-1", "-1,0", "0,0"];
const people = {};
data.zones.forEach((p, i) => {
  const k = tile(p);
  people[k] = (people[k] || 0) + data.home[i] + data.work[i];
});
const prices = {
  // Before Dec 2026: $1M per 1,400 residents and jobs, at most $75M.
  old: (k) => Math.min(75, 1 + Math.round((people[k] || 0) / 1400)),
  new: (k) => districtPrice(k, people[k] || 0),
};
// Districts a line needs: every tile its track crosses for buses, BRT and
// light rail; only its station tiles for regional and fast trains (corridor
// rights cover the rest).
function needs(l, have) {
  const out = new Set();
  const pts = l.points;
  for (let i = 0; i < pts.length; i++) {
    out.add(tile(pts[i]));
    if (l.mode >= 3 || !i) continue;
    const [a, b] = [pts[i - 1], pts[i]],
      n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 250);
    for (let k = 1; k < n; k++)
      out.add(tile(a.map((v, j) => v + ((b[j] - v) * k) / n)));
  }
  return [...out].filter((k) => !have.includes(k));
}

// Stops roughly every `gap` metres along a few real Austin–San Antonio corridors.
function path(pts, gap) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]],
      n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / gap));
    for (let k = 1; k <= n; k++)
      out.push(a.map((v, j) => Math.round(v + ((b[j] - v) * k) / n)));
  }
  return out;
}
const corridors = {
  bus: [0, [[-1250, -750], [0, 0], [4000, 2500], [8000, 4500]], 900],
  brt: [1, [[-2000, 8000], [0, 0], [1250, -2250], [750, -5750], [1750, -14250], [750, -18250]], 1300],
  regional: [3, [[6200, -26700], [6750, -23750], [750, -18250], [1750, -14250], [0, 0]], 4000],
  fast: [4, [[0, 0], [-36700, 62700], [-72200, 93500]], 60000],
};
const line = (name, fare) => {
  const [mode, pts, gap] = corridors[name];
  return { mode, points: path(pts, gap), fare, method: mode < 2 ? "road" : "surface" };
};
const plan = ["bus", "brt", "regional", "fast"];
const fares = {
  free: { bus: 0, brt: 0, regional: 0, fast: 0 },
  set: { bus: 3, brt: 2, regional: 1.5, fast: 25 },
};
// The old rule: $4M a month plus $450 per daily rider, up to $36M.
// Lines below 80% condition are renewed when cash allows (twice the cost).
// --no-aging plays as before Dec 22 2026: lines never wear and buildings
// never reach the end of their life.
const aging = !process.argv.includes("--no-aging");
let renewals = 0,
  rebuilds = 0;
function renewLines(s, r) {
  if (!aging) return;
  s.lines.forEach((l, i) => {
    const cost = renewCost(l, r.stats[i], s.month);
    if (lineCondition(l, s.month) < 0.8 && s.cash > 2 * cost)
      (s.cash -= cost), renew(l, s.month), (renewals += cost);
  });
}
const oldNet = (r) =>
  r.net - r.grant - r.build + r.interest + 4 + Math.min(32, r.rides * 0.00045);

function play(label, { old = false, pricing = "set", loans = false, homes = 0, months = 240, buy = null }) {
  const s = { cash: 850, owned: buy ? start.slice() : owned, lines: [], sites: [], stations: [], month: 0 };
  let land = 0;
  const queue = old || pricing ? plan.slice() : [];
  const marks = {};
  let r = forecast(s, data);
  for (; s.month < months; s.month++) {
    while (pricing && queue.length) {
      const l = line(queue[0], fares[pricing][queue[0]]),
        need = buy ? needs(l, s.owned) : [],
        price = need.reduce((a, k) => a + prices[buy](k), 0),
        cost = quote(l, [...s.owned, ...need]).cost + price;
      if (loans) while (s.cash < cost && borrow(s, r)) r = forecast(s, data);
      if (s.cash < cost) break;
      s.cash -= cost;
      if (need.length) s.owned = [...s.owned, ...need];
      land += price;
      begin(s, { ...l, cost: cost - price }, quote(l, s.owned).km);
      queue.shift();
    }
    finish(s);
    r = forecast(s, data);
    // Mixed-use blocks next to regional rail stops, started once cash allows.
    const rail = s.lines.find((l) => l.mode === 3);
    if (rail && s.sites.length < homes && s.cash > 300) {
      const p = rail.points[1 + s.sites.length].map((v) => v + 300),
        q = project(10000, { use: 3, stories: 6, coverage: 60, share: 70 });
      s.cash -= q.cost + 3;
      s.sites.push({ p, phase: "building", opens: s.month + q.time, occupancy: 0.9, ...q, spent: q.cost });
    }
    for (const v of s.sites) if (v.phase === "building" && v.opens <= s.month) v.phase = "open";
    r = forecast(s, data);
    if (!s.bonus && r.rides >= 10000 && (old || coversFares(r))) {
      s.bonus = true;
      s.cash += 500;
    }
    if (old) s.cash += oldNet(r);
    else settle(s, r), rushHour(s, r), renewLines(s, r);
    const y = (s.month + 1) / 12;
    if ([1, 5, 10, 20].includes(y))
      marks[y] = `$${Math.round(s.cash)}M${s.debt ? ` (debt ${s.debt})` : ""} · ${r.rides.toLocaleString()} rides · ${(old ? oldNet(r) : r.net).toFixed(1)}/mo · ${s.lines.length} lines`;
  }
  const rent = s.sites.length
    ? ` · rent premium +${Math.round((uplift(s.sites[0].p, s.lines, s.month) - 1) * 100)}%, block worth ${Math.round(income(s.sites[0], uplift(s.sites[0].p, s.lines, s.month)) * 12 / 0.05)}M vs ${Math.round(s.sites[0].spent)}M cost`
    : "";
  const bought = buy ? ` · ${s.owned.length - start.length} districts bought for $${land}M` : "";
  console.log(`\n${label}${rent}${bought}`);
  for (const [y, t] of Object.entries(marks)) console.log(`  year ${y}: ${t}`);
}

const only = process.argv.includes("--long") || process.argv.includes("--dev");
if (!only) {
play("Wait with no lines · old rules", { old: true, pricing: null });
play("Wait with no lines · new rules", { pricing: null });
play("Free fares · old rules", { old: true, pricing: "free" });
play("Free fares · new rules", { pricing: "free" });
play("Fares $1.50–$3 (fast train $25) · old rules", { old: true });
play("Fares $1.50–$3 (fast train $25) · new rules", {});
play("Same fares, borrowing · new rules", { loans: true });
play("Same fares, borrowing, 3 blocks by regional stations · new rules", { loans: true, homes: 3 });
play("Same fares, borrowing, buying districts at old prices", { loans: true, buy: "old" });
play("Same fares, borrowing, buying districts at new prices", { loans: true, buy: "new" });
}

// A developer: the four lines with loans, then a mixed-use block by a stop
// every month cash allows, up to 12 per stop, with a manager running leases.
// This is the long game that ran up a $43B treasury in Dec 2026.
const rings = [250, 500].flatMap((d) =>
  [0, 1, 2, 3, 4, 5].map((k) => [
    Math.round(d * Math.cos((k * Math.PI) / 3 + d)),
    Math.round(d * Math.sin((k * Math.PI) / 3 + d)),
  ]),
);
// Most-built station area: homes and jobs built against what it takes.
function demand(r) {
  const m = (r.markets || []).filter(Boolean);
  if (!m.length) return "";
  const top = m.reduce((a, v) => (v.used > a.used ? v : a));
  const leased = m.reduce((a, v) => a + v.cap, 0) / m.length;
  return ` · busiest area ${top.built.toLocaleString()}/${top.room.toLocaleString()} · avg lease cap ${Math.round(leased * 100)}%`;
}
function developer(label, months, years, smart = true) {
  renewals = rebuilds = 0;
  const s = { cash: 850, owned, lines: [], sites: [], stations: [], month: 0, manager: true };
  // The fast train never pays for itself in time, so the developer skips it.
  const queue = plan.slice(0, 3),
    marks = {};
  let r = forecast(s, data),
    turn = 0;
  for (; s.month < months; s.month++) {
    while (queue.length) {
      const l = line(queue[0], fares.set[queue[0]]),
        cost = quote(l, s.owned).cost;
      while (s.cash < cost && borrow(s, r)) r = forecast(s, data);
      if (s.cash < cost) break;
      s.cash -= cost;
      begin(s, { ...l, cost }, quote(l, s.owned).km);
      queue.shift();
    }
    finish(s);
    r = forecast(s, data);
    const stops = s.lines.flatMap((l) => l.points);
    for (let tries = 0; !queue.length && tries < stops.length && s.cash > 300; tries++) {
      const k = turn++ % stops.length,
        at = s.sites.filter((v) => v.stop === k).length;
      if (at >= rings.length) continue;
      // Under the market rules a sensible developer stops where the station
      // area's demand is used up.
      const i = s.sites.findIndex((v) => v.stop === k),
        m = smart && i >= 0 ? r.markets?.[i] : null;
      if (m && (m.built + m.pipeline + 700) / m.room > 1) continue;
      const p = stops[k].map((v, j) => v + rings[at][j]),
        q = project(10000, { use: 3, stories: 6, coverage: 60, share: 70 }),
        land = (landRate(p) * 10000 * sqft) / 1e6,
        cost = land * 1.1 * uplift(p, s.lines, s.month) + q.cost + 1;
      s.cash -= cost;
      s.sites.push({ p, stop: k, land, phase: "building", opens: s.month + q.time, occupancy: 0.75, term: 12, ...q, spent: q.cost, months: q.time });
      break;
    }
    s.sites.forEach((v, i) => {
      if (v.phase === "building" && v.opens <= s.month) (v.phase = "open"), (v.refit = s.month);
      else if (v.phase === "open") {
        advance(v, true, r.markets?.[i]?.cap);
        // The manager refits below 80% condition, as in the game, and
        // rebuilds past the building's life.
        const c = condition(v, s.month);
        if (aging && expired(v, s.month)) {
          if (c < 0.8 && worthRebuild(v, s.month, s.cash, income(v)))
            (s.cash -= rebuildCost(v)), (rebuilds += rebuildCost(v)), rebuild(v, s.month);
        } else if (c < 0.8 && s.cash > 2 * refitCost(v, s.month))
          (s.cash -= refitCost(v, s.month)), (v.refit = s.month);
      }
    });
    r = forecast(s, data);
    if (!s.bonus && r.rides >= 10000 && coversFares(r)) (s.bonus = true), (s.cash += 500);
    settle(s, r), rushHour(s, r);
    renewLines(s, r);
    // The game closes each year on the first month of the next.
    if (pool && (s.month + 1) % 12 === 0) s.month++, yearly(s, r.areas, data, s.owned), s.month--;
    const y = (s.month + 1) / 12;
    if (years.includes(y))
      marks[y] = `$${Math.round(s.cash).toLocaleString()}M · ${s.sites.length} blocks · rent ${r.rent.toFixed(1)}${r.tax != null ? ` − tax ${r.tax.toFixed(1)} − upkeep ${r.upkeep.toFixed(1)}` : ""} · fares ${r.farebox.toFixed(1)} · ${r.rides.toLocaleString()} rides · net ${r.net.toFixed(1)}/mo${demand(r)}${s.growth ? ` · region ${(s.growth.people / 1e6).toFixed(2)}M, +${Math.round(s.growth.units / 1000)}k/yr, stations ${(s.growth.share * 100).toFixed(1)}%, pace ${s.growth.pace}` : ""}`;
  }
  console.log(`\n${label}${aging ? ` · renewals $${Math.round(renewals).toLocaleString()}M · rebuilds $${Math.round(rebuilds).toLocaleString()}M` : " · no aging"}`);
  for (const [y, t] of Object.entries(marks)) console.log(`  year ${y}: ${t}`);
}
if (process.argv.includes("--long"))
  developer("Developer, 300 years", 3600, [1, 5, 10, 25, 50, 100, 150, 200, 300]);
else developer("Developer, 25 years", 300, [1, 5, 10, 25]);
