// Plays scripted Right of Way strategies month by month under the money rules
// and prints cash, rides and monthly net. Run: node scripts/right-of-way-economy-sim.mjs
import { readFileSync } from "node:fs";
import { census, forecast, quote } from "../right-of-way/engine.mjs";
import { borrow, earnsMilestone, settle, uplift } from "../right-of-way/economy.mjs";
import { income } from "../right-of-way/operations.mjs";
import { project } from "../right-of-way/land.mjs";

const load = (n) => readFileSync(new URL("../right-of-way/" + n, import.meta.url));
const bytes = load("commutes.bin");
const data = census(
  JSON.parse(load("zones.json")),
  new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2),
);
const owned = [];
for (let x = -30; x < 10; x++)
  for (let y = -10; y < 30; y++) owned.push(x + "," + y);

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
const oldNet = (r) =>
  r.net - r.grant - r.build + r.interest + 4 + Math.min(32, r.rides * 0.00045);

function play(label, { old = false, pricing = "set", loans = false, homes = 0, months = 240 }) {
  const s = { cash: 850, owned, lines: [], sites: [], stations: [], month: 0 };
  const queue = old || pricing ? plan.slice() : [];
  const marks = {};
  let r = forecast(s, data);
  for (; s.month < months; s.month++) {
    while (pricing && queue.length) {
      const l = line(queue[0], fares[pricing][queue[0]]),
        cost = quote(l, owned).cost;
      if (loans) while (s.cash < cost && borrow(s, r)) r = forecast(s, data);
      if (s.cash < cost) break;
      s.cash -= cost;
      s.lines.push({ ...l, cost, opened: s.month });
      queue.shift();
      r = forecast(s, data);
    }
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
    if (!s.bonus && (old ? r.rides >= 10000 : earnsMilestone(r))) {
      s.bonus = true;
      s.cash += 500;
    }
    if (old) s.cash += oldNet(r);
    else settle(s, r);
    const y = (s.month + 1) / 12;
    if ([1, 5, 10, 20].includes(y))
      marks[y] = `$${Math.round(s.cash)}M${s.debt ? ` (debt ${s.debt})` : ""} · ${r.rides.toLocaleString()} rides · ${(old ? oldNet(r) : r.net).toFixed(1)}/mo · ${s.lines.length} lines`;
  }
  const rent = s.sites.length
    ? ` · rent premium +${Math.round((uplift(s.sites[0].p, s.lines, s.month) - 1) * 100)}%, block worth ${Math.round(income(s.sites[0], uplift(s.sites[0].p, s.lines, s.month)) * 12 / 0.05)}M vs ${Math.round(s.sites[0].spent)}M cost`
    : "";
  console.log(`\n${label}${rent}`);
  for (const [y, t] of Object.entries(marks)) console.log(`  year ${y}: ${t}`);
}

play("Wait with no lines · old rules", { old: true, pricing: null });
play("Wait with no lines · new rules", { pricing: null });
play("Free fares · old rules", { old: true, pricing: "free" });
play("Free fares · new rules", { pricing: "free" });
play("Fares $1.50–$3 (fast train $25) · old rules", { old: true });
play("Fares $1.50–$3 (fast train $25) · new rules", {});
play("Same fares, borrowing · new rules", { loans: true });
play("Same fares, borrowing, 3 blocks by regional stations · new rules", { loans: true, homes: 3 });
