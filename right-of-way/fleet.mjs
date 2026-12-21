// Vehicles per line. Each line keeps `every`: minutes between departures.
// The vehicles a line needs follow from it (one round trip plus a 10 minute
// layover, divided by `every`), and so do its running costs and capacity.
// Once a month each line picks the service that earns the most: more vehicles
// when riders are left behind or shorter waits would win more fares and grants
// than they cost to run, fewer when vehicles run near empty. Pure: no DOM.
import { rules } from "./economy.mjs";
import { relief } from "./fares.mjs";

// Standard minutes between departures (Bus, BRT, Light rail, Regional, High
// speed), as in engine.mjs modes. Lines from older saves run at these.
export const standard = [15, 10, 10, 30, 60];
// The most and least frequent each mode can run. Quiet lines thin out to at
// most half as often again as standard, so they keep a usable service.
export const range = [
  [3, 22.5],
  [2, 15],
  [3, 15],
  [8, 45],
  [15, 90],
];
// What one vehicle costs to run for a month (16 hours a day, 30 days), in $M,
// and riders it can carry: as in engine.mjs modes.
export const hourly = [155, 200, 550, 970, 2650];
export const seats = [60, 105, 380, 600, 740];
// Riders react to waits: each extra minute between departures (half of it
// spent waiting) loses about 1 rider in 25 on a line few people use, fewer on
// one that already carries a large share of its market (the forecast's
// choice curve flattens there). Measured against the forecast in Dec 2026.
export const react = 25;
// The scaler only moves when it gains at least this much a month ($M), or
// this share of the line's running costs, whichever is more.
export const margin = { least: 0.005, share: 0.02 };
// Steps it tries each month: fewer vehicles, the same, more.
export const tries = [0.67, 0.8, 1, 1.25, 1.5];

const clamp = (n, [lo, hi]) => Math.min(hi, Math.max(lo, n));
export const every = (l) =>
  clamp(Number.isFinite(l?.every) ? l.every : standard[l?.mode] ?? 15, range[l?.mode] ?? range[0]);
export const cycleOf = (times) => 2 * (times.at(-1) || 0) + 10;
export const vehicles = (cycle, minutes) => Math.ceil(cycle / minutes);
// Vehicles a line would run at its mode's standard service.
export const standardFleet = (mode, cycle) => vehicles(cycle, standard[mode] ?? 15);
export const capacity = (mode, minutes) =>
  Math.round(((seats[mode] * 16 * 120) / minutes) * 0.55);

// t: the line's stats from the last forecast (demand, rides, limit, revenue,
// expense, cycle). Estimates the line's monthly money at `minutes` between
// departures, under the same rules as economy.mjs grants(): fares, the ride
// grant (cut when fares cover under a quarter of running costs), build grants
// still owed, minus running costs. All in $M a month; riders a weekday.
export function estimate(l, t, minutes) {
  const now = every(l),
    mode = l.mode ?? 0,
    days = 22,
    paid = t.rides ? (t.revenue || 0) / (t.rides * days) : l.fare || 0,
    want = t.demand ?? t.rides ?? 0,
    left = Math.max(0, rules.buildShare * (l.cost || 0) - (l.granted || 0)),
    perVehicle = (hourly[mode] * 16 * 30) / 1e6,
    market = t.market ? Math.min(0.9, (t.potential ?? t.rides) / (1.6 * t.market)) : 0,
    slope = react / (1 - Math.max(0, market));
  const riders = Math.min(capacity(mode, minutes) * relief(l), want * Math.exp((now - minutes) / slope)),
    trips = riders * days,
    fares = trips * paid,
    fleet = t.cycle ? vehicles(t.cycle, minutes) : 0,
    costs = fleet * perVehicle,
    share = costs ? Math.min(1, fares / (rules.recovery * costs)) : 0,
    grant = (trips / 1e6) * rules.rideGrant * share,
    build = Math.min(left, (trips / 1e6) * rules.buildPerRide);
  return {
    every: minutes,
    vehicles: fleet,
    riders,
    fares,
    grant,
    build,
    costs,
    net: fares + grant + build - costs,
  };
}

// Returns the best minutes between departures for this month: a step from
// today's service, and only when it gains enough to be worth the change.
export function plan(l, t) {
  const now = every(l);
  if (!t || !t.limit || !t.cycle) return now;
  const mode = l.mode ?? 0;
  const here = estimate(l, t, now).net;
  let best = now,
    top = here;
  for (const f of tries) {
    const m = clamp(Math.round(now * f * 2) / 2, range[mode] ?? range[0]);
    if (vehicles(t.cycle, m) === vehicles(t.cycle, now)) continue;
    const v = estimate(l, t, m).net;
    if (v > top) {
      top = v;
      best = m;
    }
  }
  const need = Math.max(margin.least, margin.share * (t.expense || 0));
  return top - here >= need ? best : now;
}

// The service a line settles at once the monthly scaler has had its way: every
// half minute in the mode's range, best estimate wins. For previews of new
// lines, which start at the standard service.
export function settled(l, t) {
  const mode = l.mode ?? 0,
    [lo, hi] = range[mode] ?? range[0];
  if (!t || !t.cycle) return estimate(l, t || {}, every(l));
  let top = estimate(l, t, every(l));
  for (let m = lo; m <= hi; m += 0.5) {
    const v = estimate(l, t, m);
    if (v.net > top.net) top = v;
  }
  return top;
}

// Run once a month on the last forecast. Returns the lines that changed, with
// the vehicles added (+) or dropped (−).
export function adjust(state, results) {
  const changed = [];
  state.lines.forEach((l, i) => {
    const t = results?.stats?.[i];
    if (!t) return;
    const before = every(l),
      next = plan(l, t);
    if (next === before) return;
    const was = vehicles(t.cycle, before),
      now = vehicles(t.cycle, next);
    l.every = next;
    changed.push({ line: l, added: now - was });
  });
  return changed;
}
