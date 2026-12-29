// Vehicles per line. Each line keeps `every`: minutes between departures.
// The vehicles a line needs follow from it (one round trip plus a 10 minute
// layover, divided by `every`), and so do its running costs and capacity.
// Once a month each line picks the service that earns the most: more vehicles
// when riders are left behind or shorter waits would win more fares and grants
// than they cost to run, fewer when vehicles run near empty. Pure: no DOM.
import { rideGrant, rules } from "./economy.mjs";
import { crowd, served } from "./rush.mjs";
import { tune } from "./settings.mjs";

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
// Intercity riders (stops 40 km or more apart, economy.mjs intercity()) plan
// around a timetable and don't follow the wait, so only the rest react.
export const react = 25;
// The scaler only moves when it gains at least this much a month ($M), or
// this share of the line's running costs, whichever is more.
export const margin = { least: 0.005, share: 0.02 };
// Vehicles added are checked a month later: if the line earns less than it
// did before them, they come off again and the line adds none for a year.
export const hold = 12;
// Steps it tries each month: fewer vehicles, the same, more.
export const tries = [0.67, 0.8, 1, 1.25, 1.5];

// Riders left behind: the busiest hour over full, or riders who would come
// if there were room (engine.mjs demand) above those carried.
export const full = (t) => (t?.top || 0) > 1.05 || (t?.demand || 0) > 1.05 * (t?.rides || 0);
const clamp = (n, [lo, hi]) => Math.min(hi, Math.max(lo, n));
// Routes imported from a real schedule (scenario.mjs) may run as rarely as
// they do today: hourly at most.
export const sparse = 60;
export const rangeOf = (l) => {
  const r = range[l?.mode] ?? range[0];
  return l?.real ? [r[0], Math.max(r[1], sparse)] : r;
};
export const every = (l) =>
  clamp(Number.isFinite(l?.every) ? l.every : standard[l?.mode] ?? 15, rangeOf(l));
export const cycleOf = (times) => 2 * (times.at(-1) || 0) + 10;
export const vehicles = (cycle, minutes) => Math.ceil(cycle / minutes);
// Vehicles a line would run at its mode's standard service.
export const standardFleet = (mode, cycle) => vehicles(cycle, standard[mode] ?? 15);
// Timetables: the minutes between departures a player can hold a line at,
// inside its range. A held line keeps them (l.kept, as Service in Regional
// planning sets) until the player hands it back to the scaler.
export const ladder = [2, 3, 4, 5, 6, 7.5, 8, 10, 12, 15, 20, 22.5, 30, 45, 60, 90];
export const choices = (l) => {
  const [lo, hi] = rangeOf(l);
  return [...new Set([lo, ...ladder.filter((m) => m > lo && m < hi), hi])];
};
// The next choice more often (dir −1) or less often (dir +1) than now.
export function step(l, dir) {
  const list = choices(l),
    now = every(l);
  if (dir < 0) return list.filter((m) => m < now - 1e-9).at(-1) ?? now;
  return list.find((m) => m > now + 1e-9) ?? now;
}
// Holds a line at `minutes` between departures; null follows demand again.
export function holdAt(l, minutes) {
  delete l.trial;
  delete l.hold;
  if (minutes == null) delete l.kept;
  else (l.kept = true), (l.every = minutes);
  return l;
}
export const capacity = (mode, minutes) =>
  Math.round(((seats[mode] * 16 * 120) / minutes) * 0.55);

// t: the line's stats from the last forecast (demand, rides, limit, revenue,
// expense, cycle). Estimates the line's monthly money at `minutes` between
// departures, under the same rules as economy.mjs grants(): fares, the ride
// grant (economy.mjs rideGrant()), build grants
// still owed, minus running costs. All in $M a month; riders a weekday.
export function estimate(l, t, minutes) {
  const now = every(l),
    mode = l.mode ?? 0,
    days = 22,
    paid = t.rides ? (t.revenue || 0) / (t.rides * days) : l.fare || 0,
    want = t.demand ?? t.rides ?? 0,
    left = Math.max(0, rules.buildShare * tune.grants * (l.cost || 0) - (l.granted || 0)),
    perVehicle = (hourly[mode] * served(t.night) * 30) / 1e6,
    market = t.market ? Math.min(0.9, (t.potential ?? t.rides) / (1.6 * t.market)) : 0,
    slope = react / (1 - Math.max(0, market));
  // Intercity riders don't follow waits. Rush hour decides how many fit
  // (rush.mjs).
  const fixed = Math.min(want, t.intercity || 0),
    riders = crowd(l, seats[mode], minutes, fixed + (want - fixed) * Math.exp((now - minutes) / slope), t.night).rides,
    trips = riders * days,
    fares = trips * paid,
    fleet = t.cycle ? vehicles(t.cycle, minutes) : 0,
    costs = fleet * perVehicle,
    grant = rideGrant(trips, fares, costs),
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

// A fleet of n vehicles runs as often as one round trip shared out over them
// allows: paying for a vehicle and leaving it parked earns nothing.
export const tightest = (cycle, n, mode = 0, r = range[mode] ?? range[0]) =>
  clamp(Math.ceil((cycle / Math.max(1, n)) * 2) / 2, r);

// Returns the best minutes between departures for this month: a step from
// today's fleet (each run as often as it can), and only when it gains enough
// to be worth the change. held: true while the line may not add vehicles.
export function plan(l, t, held = false) {
  const now = every(l);
  if (!t || !t.limit || !t.cycle) return now;
  const mode = l.mode ?? 0,
    have = vehicles(t.cycle, now),
    fleets = new Set([have, have - 1, have + 1, ...tries.map((f) => Math.round(have / f))]);
  const cur = estimate(l, t, now),
    here = cur.net;
  let best = now,
    top = here,
    more = null;
  // Grants make up what a line's fares don't cover, up to a limit, so a
  // subsidised line often earns the same at several services. Then a line
  // leaving riders behind at the busiest hour runs the service that carries
  // the most (2% more at least) without losing money, as an agency would
  // (Logan, Dec 23 2026: a full airport line never added vehicles; a small
  // loss allowed each month added up, Dec 24). Any other changes only for
  // more money: thinning at the same money lost riders on connecting lines
  // that a line's own estimate doesn't see (VIA, Dec 24).
  const need = Math.max(margin.least, margin.share * (t.expense || 0)),
    crowded = full(t);
  for (const n of fleets) {
    if (n < 1 || (held && n > have)) continue;
    const m = tightest(t.cycle, n, mode, rangeOf(l));
    if (m === now || (held && vehicles(t.cycle, m) > have)) continue;
    const v = estimate(l, t, m);
    if (v.net > top) {
      top = v.net;
      best = m;
    }
    if (crowded) {
      if (m < now && v.net >= here - 1e-6 && v.riders >= 1.02 * cur.riders && (!more || v.riders > more.riders)) more = v;
    }
  }
  if (top - here >= need) return best;
  return more ? more.every : now;
}

// The service a line settles at once the monthly scaler has had its way: every
// half minute in the mode's range, best estimate wins. For previews of new
// lines, which start at the standard service.
export function settled(l, t) {
  const mode = l.mode ?? 0,
    [lo, hi] = rangeOf(l);
  if (!t || !t.cycle) return estimate(l, t || {}, every(l));
  // Most money first; at the same money (a grant topping fares up to the
  // running costs), the most riders on a line leaving riders behind, as
  // plan() does.
  const crowded = full(t);
  let top = estimate(l, t, every(l));
  for (let m = lo; m <= hi; m += 0.5) {
    const v = estimate(l, t, m);
    if (v.net > top.net + 1e-6 || (crowded && v.net >= top.net - 1e-6 && v.riders > 1.02 * top.riders)) top = v;
  }
  return top;
}

// Run once a month on the last forecast. Returns the lines that changed, with
// the vehicles added (+) or dropped (−). Vehicles added last month stay only
// if the line now earns at least what it did before them (l.trial). A line
// edited since (its round trip changed) isn't judged.
export function adjust(state, results) {
  const changed = [],
    month = state.month ?? 0;
  state.lines.forEach((l, i) => {
    const t = results?.stats?.[i];
    // Real routes keep their schedule (scenario.mjs) until the player edits them.
    if (!t || l.kept) return;
    const before = every(l),
      trial = l.trial;
    delete l.trial;
    if (trial && trial.to === before && t.cycle && Math.abs(t.cycle - trial.cycle) < 1) {
      const need = Math.max(margin.least, margin.share * (t.expense || 0));
      const now = estimate(l, t, before).net;
      // Off again when the line earns less, or earns no more and carries no
      // more riders: vehicles that carry nobody new aren't worth a grant.
      if (now < trial.net - need || (now <= trial.net + need && (t.rides || 0) < 1.02 * (trial.rides || 0))) {
        l.every = trial.from;
        l.hold = month + hold;
        const added = vehicles(t.cycle, trial.from) - vehicles(t.cycle, before);
        if (added) changed.push({ line: l, added });
        return;
      }
    }
    if (l.hold <= month) delete l.hold;
    // No vehicles are added while service is cut for want of money: riders
    // left behind then are the cut's, not the line's (Dec 24 2026: lines
    // piled up vehicles while the network sat below zero).
    const next = plan(l, t, l.hold > month || !!state.cut);
    if (next === before) return;
    const was = vehicles(t.cycle, before),
      now = vehicles(t.cycle, next);
    l.every = next;
    if (now > was) l.trial = { from: before, to: next, cycle: t.cycle, net: estimate(l, t, before).net, rides: t.rides || 0 };
    changed.push({ line: l, added: now - was });
  });
  return changed;
}
