// The fare test for each kind of line under the ride grant rules: which fare
// earns the most a month and which keeps the most riders. Lines are mature
// (opened 10 years ago). Run: node scripts/right-of-way-grant-sim.mjs
import { readFileSync } from "node:fs";
import { census, forecast, quote } from "../right-of-way/engine.mjs";
import { bestFares, fareTrials, steps } from "../right-of-way/finance.mjs";
import { knob, setKind } from "../right-of-way/fares.mjs";
import { rules } from "../right-of-way/economy.mjs";

const load = (n) => readFileSync(new URL("../right-of-way/" + n, import.meta.url));
const bytes = load("commutes.bin");
const data = census(
  JSON.parse(load("zones.json")),
  new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2),
);
const owned = [];
for (let x = -30; x < 10; x++) for (let y = -10; y < 30; y++) owned.push(x + "," + y);
function path(pts, gap) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]],
      n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / gap));
    for (let k = 1; k <= n; k++) out.push(a.map((v, j) => Math.round(v + ((b[j] - v) * k) / n)));
  }
  return out;
}
const corridors = {
  bus: [0, [[-1250, -750], [0, 0], [4000, 2500], [8000, 4500]], 900, 1.25],
  brt: [1, [[-2000, 8000], [0, 0], [1250, -2250], [750, -5750], [1750, -14250], [750, -18250]], 1300, 2],
  light: [2, [[-6000, 9000], [-2000, 8000], [0, 0], [4000, -3000], [9000, -9000]], 1200, 2.5],
  regional: [3, [[6200, -26700], [6750, -23750], [750, -18250], [1750, -14250], [0, 0]], 4000, 6],
  fast: [4, [[0, 0], [-36700, 62700], [-72200, 93500]], 60000, 25],
};
const make = (name, kind) => {
  const [mode, pts, gap, fare] = corridors[name],
    l = { mode, points: path(pts, gap), fare, method: mode < 2 ? "road" : "surface", fareKind: "flat", offPeak: 0 };
  // As in the Money tab: a distance or zone fare starts at half the boarding fare.
  setKind(l, kind, steps[mode]);
  l.cost = quote(l, owned).cost;
  return l;
};
const kinds = process.argv.includes("--flat") ? ["flat"] : ["flat", "km", "zone"];
const only = process.argv.find((a) => a.startsWith("--line="))?.slice(7);
const withBuild = process.argv.includes("--build");
const month = 120;
// --grant=cap,match,base tries other ride grant rules.
const g = process.argv.find((a) => a.startsWith("--grant="));
if (g) [rules.rideGrant, rules.fareMatch, rules.rideBase] = g.slice(8).split(",").map(Number);
console.log(`Ride grant: ${rules.fareMatch ?? "–"} per $1 of fares + $${rules.rideBase ?? 0} a ride, up to $${rules.rideGrant} a ride${withBuild ? " (build grants counted)" : ""}`);
function test(lines, i) {
  const l = lines[i],
    dial = knob(l),
    trials = dial ? dial.trials : fareTrials(l);
  return trials.map((v) => {
    const s = {
      cash: 1000, owned, sites: [], stations: [], month,
      lines: lines.map((x, j) => (j === i ? (dial ? { ...x, [dial.key]: v } : { ...x, fare: v }) : x)),
    };
    const r = forecast(s, data),
      t = r.stats[i];
    // Build grants are paid for rides only until 60% of the cost is back; the
    // total does not depend on the fare, so the test leaves them out.
    return { fare: v, net: withBuild ? r.net : r.net - r.build, rides: r.rides, recovery: t.recovery, grant: t.grant, revenue: t.revenue, expense: t.expense };
  });
}
const m = (n) => (n >= 0 ? "" : "−") + "$" + Math.abs(n).toFixed(2) + "M";
for (const name of Object.keys(corridors)) {
  if (only && only !== name) continue;
  for (const kind of kinds) {
    if (kind !== "flat" && name === "fast" && kind === "zone") continue;
    const l = make(name, kind);
    l.opened = 0;
    l.granted = withBuild ? 0 : rules.buildShare * l.cost;
    const pts = test([l], 0),
      best = bestFares(pts),
      u = kind === "flat" ? "" : kind === "km" ? "/km" : "/zone";
    console.log(`${name.padEnd(8)} ${kind.padEnd(4)} base $${l.fare} money ${("$" + best.money.fare + u).padEnd(10)} net ${m(best.money.net)} rides ${best.money.rides} rec ${Math.round(best.money.recovery * 100)}% | riders ${best.riders ? "$" + best.riders.fare + u + " " + best.riders.rides : "none"}`);
    if (process.argv.includes("--v"))
      for (const p of pts) console.log(`    ${("$" + p.fare).padEnd(7)} net ${m(p.net).padEnd(9)} rides ${String(p.rides).padEnd(7)} fares ${m(p.revenue)} grant ${m(p.grant)} cost ${m(p.expense)} rec ${Math.round(p.recovery * 100)}%`);
  }
}
