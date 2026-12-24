// Money rules for Right of Way. Every function here is pure or only touches the
// state object it is given, so the forecast can run off the main thread.
// Capital in millions USD, rides are weekday trips, months have 22 weekdays.
// Only imports the settings: goals.mjs and engine.mjs both read these rules.

import { tune } from "./settings.mjs";
export const rules = {
  rideGrant: 15, // most ride grant per weekday ride, paid on 22 days a month
  fareMatch: 3, // ride grant per $1 of fares
  rideBase: 4, // ride grant per ride once riders pay $1 on average (less below)
  // Ride milestones from 10k need network fares covering this share of running
  // costs: the US average, 17% in 2023 (APTA 2025 Fact Book from the National
  // Transit Database: $10.59B in fares against $61.49B to run, all modes).
  recovery: 0.17,
  buildShare: 0.6, // build grants repay up to 60% of what a line cost
  buildPerRide: 40, // ...at $40 per weekday ride delivered
  loanRate: 0.05 / 12,
  overdraftRate: 0.18 / 12,
  loanStep: 100,
  baseCredit: 400,
  creditMonths: 100, // borrow up to about eight years of monthly surplus
  cutAfter: 3, // months below zero before service is cut
  // The most a network may owe, loans and overdraft together, is its credit
  // line (credit() below: $400M plus 100 months of its surplus). Past that
  // the state takes over the rest, as states do for transit agencies that run
  // out of money. Without it unpaid interest was borrowed again and
  // compounded for centuries (Logan, Dec 24 2026: −$72,159,660B in Portland,
  // then a $26,180B loan in Austin once the overdraft was refinanced).
  cutCost: 0.75,
  cutRides: 0.85,
  premium: [0.05, 0.2, 0.4, 0.3, 0.45], // land value gain next to a mature station
  premiumReach: 900,
  premiumMonths: 24,
  capRate: 0.05,
  saleFee: 0.05,
  // A 4 × 4 km district costs this share of its appraised land value: about
  // the land a transit network takes up there (stops, depots, access roads)...
  districtShare: 0.015,
  // ...and at least $1M per 1,000 residents and jobs, since busy centres sell
  // well above the appraisal median of their wider area.
  districtPeople: 1000,
  districtMin: 1,
};
const days = 22;

// Ride grant for a month, per ride: rideBase (in full once riders pay $1 on
// average) plus fareMatch per $1 of fare, up to rideGrant. So $0 a ride at
// free fares, $7 at $1, $10 at $2, $15 from about $3.70. Fares matter: a fare
// rise that loses few riders earns more grant as well as more fares, while
// the cap keeps dear lines (fast trains) at the same grant as before.
// A grant pays toward what running a line costs, never more: fares plus
// grant stop at the running costs (Logan, Dec 23 2026: grants were above
// costs, so lines showed profit at 19–35% fare cover). Only fares above the
// costs earn a line money, as at a real agency.
// trips: rides in the month; fares and costs in $M.
export function rideGrant(trips, fares, costs = Infinity) {
  if (!(trips > 0) || !(fares > 0)) return 0;
  const paid = (fares * 1e6) / trips,
    each = Math.min(rules.rideGrant, rules.rideBase * Math.min(1, paid) + rules.fareMatch * paid);
  return Math.min((trips / 1e6) * each * tune.grants, Math.max(0, costs - fares));
}
// Share of the most ride grant a line earns (1 = full grant).
export const grantShare = (trips, fares) =>
  trips && tune.grants
    ? rideGrant(trips, fares) / ((trips / 1e6) * rules.rideGrant * tune.grants)
    : 0;

// Build grant: 60% of the cost of a line comes back over time, paid per ride
// delivered.
export function grants(lines, stats) {
  let ride = 0,
    build = 0;
  stats.forEach((t, i) => {
    const l = lines[i],
      monthly = (t.rides * days) / 1e6;
    t.grant = rideGrant(t.rides * days, t.revenue, t.expense ?? Infinity);
    t.recovery = t.expense ? t.revenue / t.expense : 0;
    const left = Math.max(0, rules.buildShare * tune.grants * (l.cost || 0) - (l.granted || 0));
    t.build = Math.min(left, monthly * rules.buildPerRide);
    ride += t.grant;
    build += t.build;
  });
  return { ride, build };
}

export function interest({ debt = 0, cash = 0 }) {
  return debt * rules.loanRate + Math.max(0, -cash) * rules.overdraftRate;
}

// Running surplus (before interest, leaving out one-off build grants) sets
// how much the agency can borrow.
export function credit(state, results) {
  const surplus = results ? results.net + results.interest - results.build : 0;
  return Math.max(
    0,
    Math.round(
      rules.baseCredit + rules.creditMonths * Math.max(0, surplus) - (state.debt || 0),
    ),
  );
}
export function borrow(state, results, amount = rules.loanStep) {
  const n = Math.min(amount, credit(state, results));
  if (n <= 0) return 0;
  state.debt = (state.debt || 0) + n;
  state.cash += n;
  return n;
}
export function repay(state, amount = rules.loanStep) {
  const n = Math.min(amount, state.debt || 0, Math.max(0, state.cash));
  if (n <= 0) return 0;
  state.debt -= n;
  state.cash -= n;
  return n;
}

// Close the month: book the net, record build grants, and apply the effects of
// a negative balance. Returns short notices for the player.
export function settle(state, results) {
  const notes = [];
  state.cash += results.net;
  results.stats.forEach((t, i) => {
    const l = state.lines[i];
    if (l && t.build) l.granted = (l.granted || 0) + t.build;
  });
  const surplus = results.net + (results.interest || 0) - (results.build || 0),
    most = rules.baseCredit + rules.creditMonths * Math.max(0, surplus),
    owes = (state.debt || 0) + Math.max(0, -state.cash);
  // Only while broke: a loan taken within credit, with cash in hand, stays.
  if (owes > most && state.cash < 0) {
    // It takes over the overdraft and enough of the loans to leave half the
    // credit line free, so the network can borrow to build again (with a
    // full credit line it stayed stuck paying interest it couldn't earn).
    const debt = Math.min(state.debt || 0, most / 2);
    notes.push("The state took over $" + ((owes - debt) / 1000).toFixed(2) + "B the network couldn't pay");
    state.cash = 0;
    state.debt = debt;
  }
  if (state.cash < 0) {
    state.red = (state.red || 0) + 1;
    if (state.red === 1)
      notes.push("Cash below zero · building paused, overdraft costs 18% a year");
    if (state.red >= rules.cutAfter && !state.cut) {
      state.cut = true;
      notes.push("Three months below zero · service cut by a quarter");
    }
  } else {
    if (state.cut) notes.push("Cash recovered · full service is back");
    state.red = 0;
    state.cut = false;
    const left = results.net < 0 ? state.cash / -results.net : Infinity;
    if (left < 6 && !state.warned) {
      state.warned = true;
      notes.push(
        "Cash runs out in about " +
          Math.max(1, Math.floor(left)) +
          " months · raise fares, borrow or cut a line",
      );
    } else if (left >= 12) state.warned = false;
  }
  return notes;
}

// Land near a station gains value over the two years after it opens.
export function uplift(p, lines, month = 0) {
  let best = 0;
  for (const l of lines) {
    const age = month - (l.opened ?? -Infinity),
      ramp = Math.min(1, Math.max(0, age) / rules.premiumMonths),
      top = rules.premium[l.mode] * ramp;
    if (top <= best) continue;
    for (const q of l.points) {
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      // Full gain within about 400 m, fading to nothing at 900 m.
      if (d < rules.premiumReach)
        best = Math.max(best, top * Math.min(1, (rules.premiumReach - d) / 500));
    }
  }
  return 1 + best;
}

// What a site would sell for today, after a 5% sale cost.
export function saleValue(site, income, lines, month) {
  if (site.phase === "building" || site.phase === "listed") return 0;
  const u = uplift(site.p, lines, month),
    land = (site.land ?? (site.cost || 0) / 1.1) * u;
  let value = land;
  if (site.phase === "open") {
    value += 0.5 * (site.spent || 0);
    if (!site.spaces)
      value = Math.max(value, (income(site, u) * 12) / rules.capRate);
  }
  return value * (1 - rules.saleFee);
}

// Trips that are not commutes: visits, business and leisure between places at
// least 40 km apart, scaled by how many people live and work near each stop.
const reachOf = (mode) => (mode >= 3 ? 5000 : [800, 950, 1100][mode]);
function mass(data, p, r) {
  const cache = (data.mass ??= new Map()),
    k = p[0] + "," + p[1] + "," + r;
  if (cache.has(k)) return cache.get(k);
  let m = 0;
  const { zones, home, work } = data;
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    if (Math.abs(z[0] - p[0]) < r && Math.abs(z[1] - p[1]) < r)
      if (Math.hypot(z[0] - p[0], z[1] - p[1]) < r) m += home[i] + work[i];
  }
  cache.set(k, m);
  return m;
}
// Minutes between departures, as in engine.mjs modes.
export const headways = [15, 10, 10, 30, 60];
export const travel = { gravity: 0.005, minKm: 40, rampKm: 20, scale: 18 };
// price (optional, from fares.mjs prices()): per line { base, ladder }, so a
// distance or zone fare charges long trips more. Without it, line.fare.
export function intercity(lines, stats, data, scale = [], price = null) {
  const best = new Map();
  lines.forEach((l, i) => {
    const pts = l.points;
    if (pts.length < 2) return;
    const interval = headways[l.mode],
      r = reachOf(l.mode),
      access = l.mode >= 3 ? 14 : r / 80,
      wait = Math.min(15, interval / 2),
      { times } = stats[i];
    for (let a = 0; a < pts.length; a++)
      for (let b = a + 1; b < pts.length; b++) {
        const km = Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]) / 1000;
        if (km < travel.minKm) continue;
        const trips =
          (travel.gravity *
            mass(data, pts[a], r) *
            mass(data, pts[b], r) *
            Math.min(1, (km - travel.minKm) / travel.rampKm)) /
          (km * km);
        const P = price?.[i],
          add = P ? Math.abs(P.ladder[b] - P.ladder[a]) : 0,
          t =
          access + wait + Math.abs(times[b] - times[a]) + ((P ? P.base : l.fare) + add) * 1.2,
          car = (km * 60) / 95 + 20,
          rides =
            (trips * (scale[i] ?? 1)) / (1 + Math.exp((t - car) / travel.scale));
        const cell = (p) => Math.floor(p[0] / 10000) + ":" + Math.floor(p[1] / 10000),
          key = [cell(pts[a]), cell(pts[b])].sort().join("|");
        if (!(best.get(key)?.rides >= rides)) best.set(key, { i, rides, add });
      }
  });
  for (const { i, rides, add } of best.values()) {
    stats[i].rides += rides;
    if (add) stats[i].extra = (stats[i].extra || 0) + rides * add;
    stats[i].intercity = (stats[i].intercity || 0) + rides;
  }
}

// Ride milestone grants from 10,000 rides on (the $500M regional grant and
// above) need fares covering the US average share of running costs (rules.recovery)
// across the network.
export const fareGate = 10000;
export function coversFares(results) {
  return results.farebox >= rules.recovery * results.ops;
}
