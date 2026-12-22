// Plays Right of Way networks month by month twice: once with the standard
// number of vehicles on every line (as before Dec 2026), once with vehicles
// following riders (right-of-way/fleet.mjs). Prints cash, rides, running costs
// and vehicles. Run: node scripts/right-of-way-fleet-sim.mjs
import { readFileSync } from "node:fs";
import { setOld } from "../right-of-way/corridors.mjs";
import { census, forecast, quote } from "../right-of-way/engine.mjs";
import { update as rushHour } from "../right-of-way/rush.mjs";
import { borrow, coversFares, settle } from "../right-of-way/economy.mjs";
import { adjust } from "../right-of-way/fleet.mjs";

const load = (n) => readFileSync(new URL("../right-of-way/" + n, import.meta.url));
// Track on old rail corridors costs what the game charges (corridors.mjs).
setOld(JSON.parse(load("rails.json")));
const bytes = load("commutes.bin");
const data = census(
  JSON.parse(load("zones.json")),
  new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2),
);
const owned = [];
for (let x = -30; x < 10; x++) for (let y = -10; y < 30; y++) owned.push(x + "," + y);

// Stops roughly every `gap` metres along a polyline.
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
const line = (mode, pts, gap, fare) => ({
  mode,
  points: path(pts, gap),
  fare,
  method: mode < 2 ? "road" : "surface",
});
// The economy sim's corridors, at its "set" fares.
const corridors = [
  line(0, [[-1250, -750], [0, 0], [4000, 2500], [8000, 4500]], 900, 3),
  line(1, [[-2000, 8000], [0, 0], [1250, -2250], [750, -5750], [1750, -14250], [750, -18250]], 1300, 2),
  line(3, [[6200, -26700], [6750, -23750], [750, -18250], [1750, -14250], [0, 0]], 4000, 1.5),
  line(4, [[0, 0], [-36700, 62700], [-72200, 93500]], 60000, 25),
];
// A 7 × 7 grid of $2 buses 2 km apart across central Austin, plus a light rail
// spine at $2.50: a dense network where some lines fill up.
const grid = [];
for (let k = 0; k < 7; k++) {
  const v = [],
    h = [];
  for (let t = -9000; t <= 9000; t += 1000) {
    v.push([-6000 + k * 2000, t]);
    h.push([t, -6000 + k * 2000]);
  }
  grid.push({ mode: 0, fare: 2, method: "road", points: v }, { mode: 0, fare: 2, method: "road", points: h });
}
grid.push(line(2, [[0, 9000], [0, 0], [2300, -14900]], 800, 2.5));

function play(label, plan, { auto, months = 240, loans = false, cash = 850 }) {
  const s = { cash, owned, lines: [], sites: [], stations: [], month: 0 };
  const queue = plan.map((l) => structuredClone(l));
  const marks = {};
  let r = forecast(s, data);
  for (; s.month < months; s.month++) {
    while (queue.length) {
      const cost = quote(queue[0], s.owned).cost;
      if (loans) while (s.cash < cost && borrow(s, r)) r = forecast(s, data);
      if (s.cash < cost) break;
      s.cash -= cost;
      s.lines.push({ ...queue.shift(), cost, opened: s.month });
      r = forecast(s, data);
    }
    r = forecast(s, data);
    if (!s.bonus && r.rides >= 10000 && coversFares(r)) {
      s.bonus = true;
      s.cash += 500;
    }
    if (auto) adjust(s, r);
    settle(s, r), rushHour(s, r);
    const y = (s.month + 1) / 12;
    if ([1, 5, 10, 20].includes(y)) {
      const fleet = r.stats.reduce((a, t) => a + t.fleet, 0),
        full = r.stats.filter((t) => t.demand > t.limit).length;
      marks[y] =
        `$${Math.round(s.cash)}M${s.debt ? ` (debt ${s.debt})` : ""} · ` +
        `${r.rides.toLocaleString()} rides · net ${r.net.toFixed(1)}/mo · ` +
        `running ${r.ops.toFixed(1)}/mo · ${s.lines.length} lines, ${fleet} vehicles` +
        (full ? ` · ${full} lines leaving riders behind` : "");
    }
  }
  console.log(`\n${label} · ${auto ? "vehicles follow riders" : "standard vehicles"}`);
  for (const [y, t] of Object.entries(marks)) console.log(`  year ${y}: ${t}`);
  if (process.env.LINES)
    r.stats.forEach((t, i) =>
      console.log(`    ${["bus", "brt", "rail", "regional", "fast"][s.lines[i].mode]} every ${t.every} min, ${t.fleet} vehicles, ${t.rides} rides of ${t.demand}, cap ${t.limit}`),
    );
}

for (const auto of [false, true]) play("Four corridors, borrowing", corridors, { auto, loans: true });
// The corridors with cash to build them all at once, so the Austin–San Antonio
// high speed line runs from the start: mostly intercity riders, who plan
// around a timetable and don't follow waits.
for (const auto of [false, true]) play("Four corridors with high speed", corridors, { auto, cash: 12000 });
for (const auto of [false, true])
  play("15-line central grid", grid, { auto, months: 120, cash: 2500 });
