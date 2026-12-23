// What a planned line would earn, shown while it is drawn: weekday riders once
// they build up, profit a month and years to pay back what it costs. Pure: no
// DOM, so node tests can check it against the engine.
//
// The new line runs the service the monthly vehicle scaler (fleet.mjs) heads
// for: forecast() below picks it and forecasts the line at it. Profit is fares and the ride grant less running costs, plus what the rest
// of the network gains or loses (`others`, from the same forecast), once riders
// have built up. Build grants are one-off, so they count toward payback but not
// toward monthly profit. Payback counts from the day you pay: nothing comes in
// while it is built, then riders build up as goals.mjs ramp() says.
import { rideGrant, rules } from "./economy.mjs";
import { forecast as base } from "./engine.mjs";
import { estimate, every, settled, full } from "./fleet.mjs";
import { ramp } from "./goals.mjs";
import { tune } from "./settings.mjs";

const days = 22;
// Longest payback worth counting, in years. Past it the line never pays back.
export const horizon = 100;

// line: the planned line, with cost (what it will have cost in all) and
// granted (build grants it already had, for an edit). t: its stats from the
// forecast with it drawn. before: the stats of the line being edited, if any,
// and grown: the share of its riders on board yet (engine.mjs adoption()).
// spend: what confirming costs now ($M); months: build time; others: monthly
// change in fares + ride grants − running costs on every other line.
export function outlook({
  line,
  t,
  before = null,
  grown = 1,
  spend,
  months = 0,
  others = 0,
}) {
  if (!t) return null;
  const minutes = t.every ?? every(line),
    run = estimate({ ...line, every: minutes }, t, minutes),
    old = before ? mature(before, grown) : { riders: 0, net: 0 };
  // Monthly money with this share of the line's riders on board.
  const at = (r) => {
    const riders = run.riders * r,
      fares = run.fares * r,
      grant = rideGrant(riders * days, fares, run.costs);
    return {
      riders,
      grant,
      net: fares + grant - run.costs - old.net + others * r,
      extra: riders - old.riders,
    };
  };
  const full = at(1);
  // Build grants the change can still earn: 60% of what it costs, at $40 a
  // weekday ride gained.
  let left = rules.buildShare * tune.grants * spend,
    total = -spend,
    payback = null;
  for (let m = months; m < horizon * 12; m++) {
    const v = at(ramp(m - months)),
      build = Math.min(left, ((Math.max(0, v.extra) * days) / 1e6) * rules.buildPerRide);
    left -= build;
    total += v.net + build;
    if (total >= 0) {
      payback = (m + 1) / 12;
      break;
    }
  }
  return {
    riders: Math.round(run.riders),
    profit: full.net,
    fares: run.fares,
    grant: full.grant,
    costs: run.costs,
    vehicles: run.vehicles,
    every: run.every,
    payback,
  };
}

// The line being edited, once its riders have built up, to compare like with
// like: the plan is forecast as a grown line.
function mature(t, grown) {
  const g = grown > 0 ? grown : 1,
    riders = (t.rides || 0) / g,
    fares = (t.revenue || 0) / g,
    costs = t.expense || 0,
    grant = rideGrant(riders * days, fares, costs);
  return { riders, net: fares + grant - costs };
}

// Forecast with the planned line (the last one) at the service the scaler
// would settle at. Its estimate of how riders follow waits is rough over big
// changes, so the line is forecast again at that
// service and kept there only if it really earns more than the standard one.
export function forecast(state, data) {
  const first = base(state, data),
    i = state.lines.length - 1,
    l = state.lines[i],
    t = first.stats[i];
  if (!t?.cycle) return first;
  const now = every(l),
    pick = settled(l, t);
  if (pick.every === now) return first;
  const lines = state.lines.slice();
  lines[i] = { ...l, every: pick.every };
  const next = base({ ...state, lines }, data),
    u = next.stats[i];
  const a = estimate(lines[i], u, pick.every),
    b = estimate(l, t, now);
  // More money, or the same money and more riders (settled()).
  return a.net > b.net + 1e-6 || (full(t) && a.net >= b.net - 1e-6 && a.riders > 1.02 * b.riders) ? next : first;
}

// "8 y", "9 mo", or "100+ y" when it never pays back.
export function years(p) {
  if (p === null || p === undefined) return horizon + "+ y";
  if (p < 1) return Math.max(1, Math.round(p * 12)) + " mo";
  return (p < 10 ? Math.round(p * 10) / 10 : Math.round(p)) + " y";
}
