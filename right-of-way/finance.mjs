// Books for the Money tab: per-line accounts, the monthly ledger kept in the
// save, fare steps and fare tests, and small SVG charts. Pure: no DOM, so it
// runs in tests and in the worker alike. Money in millions USD.
import { grantShare, rules } from "./economy.mjs";
import { migrateKinds } from "./fares.mjs";

// Starting fare for each mode (Bus, BRT, Light rail, Regional, High speed).
export const fares = [1.25, 2, 2.5, 6, 25];
export const maxFare = 250;
// One tap on − or + moves a fare by this much.
export const steps = [0.25, 0.25, 0.25, 0.5, 2.5];
const days = 22;
const round = (n, d = 3) => Math.round(n * 10 ** d) / 10 ** d;
export const clampFare = (n) =>
  Math.min(maxFare, Math.max(0, Math.round(n * 100) / 100));

// Lines from any older save get a usable fare, and the ledger an array.
export function migrateFares(s) {
  for (const l of s.lines || [])
    if (!Number.isFinite(l.fare) || l.fare < 0)
      l.fare = fares[l.mode] ?? fares[0];
  if (!Array.isArray(s.ledger)) s.ledger = [];
  // Older lines ride as flat fares with no off-peak discount.
  migrateKinds(s);
  return s;
}

export function stepFare(line, dir) {
  const step = steps[line.mode] ?? 0.25;
  // Snap onto the step grid first, so $1.30 + goes to $1.50.
  const on = Math.round(line.fare / step) * step,
    next =
      dir > 0
        ? on > line.fare + 1e-9
          ? on
          : on + step
        : on < line.fare - 1e-9
          ? on
          : on - step;
  return clampFare(next);
}

// Every line's fare times factor, rounded to 5 cents.
export function scaleFares(lines, factor) {
  for (const l of lines)
    l.fare = clampFare(Math.round(l.fare * factor * 20) / 20);
}

// One account per line, from a forecast's stats (after grants()).
export function books(lines, stats) {
  return lines.map((l, i) => {
    const t = stats[i] || {},
      revenue = t.revenue || 0,
      // Running costs plus clearing breakdowns (rush.mjs).
      expense = (t.expense || 0) + (t.repairs || 0),
      grant = t.grant || 0,
      build = t.build || 0,
      trips = (t.rides || 0) * days;
    return {
      id: l.id,
      fare: l.fare,
      rides: t.rides || 0,
      revenue,
      expense,
      grant,
      build,
      profit: revenue + grant + build - expense,
      recovery: expense ? revenue / expense : 0,
      // Share of the most ride grant a ride can earn.
      grantShare: grantShare(trips, revenue),
      // Dollars per ride: what riders pay after transfer discounts, and what a ride costs to run.
      paid: trips ? (revenue * 1e6) / trips : 0,
      cost: trips ? (expense * 1e6) / trips : 0,
    };
  });
}

// Income and costs for a month, largest first within each side.
export function breakdown(r) {
  const park = r.parkingNet || 0;
  const income = [
    ["levy", "Sales tax", r.levy || 0],
    ["fares", "Fares", r.farebox || 0],
    ["grant", "Ride grants", r.grant || 0],
    ["build", "Build grants", r.build || 0],
    ["rent", "Rent", r.rent || 0],
    ["freight", "Freight", r.freight || 0],
    ["park", "Parking", Math.max(0, park)],
  ].filter((x) => x[2] > 0);
  const costs = [
    ["ops", "Running lines", r.ops || 0],
    ["overhead", "Paratransit", r.overhead || 0],
    ["interest", "Interest", r.interest || 0],
    ["fee", "Management", r.fee || 0],
    ["tax", "Property tax", r.tax || 0],
    ["upkeep", "Building upkeep", r.upkeep || 0],
    ["park", "Parking", Math.max(0, -park)],
  ].filter((x) => x[2] > 0);
  const sum = (a) => a.reduce((t, x) => t + x[2], 0);
  income.sort((a, b) => b[2] - a[2]);
  costs.sort((a, b) => b[2] - a[2]);
  return { income, costs, totalIn: sum(income), totalOut: sum(costs) };
}

// Land pays for transit (Realistic): what the lines lose after fares and
// grants, what the land you develop earns after tax, upkeep and management,
// and the share of the loss that land covers (1 when lines don't lose).
export function landPays(r) {
  const gap = Math.max(0, (r.ops || 0) + (r.overhead || 0) - (r.farebox || 0) - (r.grant || 0) - (r.build || 0) - (r.freight || 0)),
    land = (r.rent || 0) + (r.parkingNet || 0) - (r.tax || 0) - (r.upkeep || 0) - (r.fee || 0);
  return { gap, land, share: gap > 0 ? Math.max(0, land) / gap : 1 };
}

// Months of cash left at this rate; Infinity while the network earns.
export function runway(cash, net) {
  if (net >= 0) return Infinity;
  return Math.max(0, cash) / -net;
}

// One ledger entry for the month just booked. Short keys keep the save small.
export function snapshot(state, r, month = (state.month || 1) - 1) {
  const pl = {};
  books(state.lines, r.stats).forEach((b) => {
    if (Number.isInteger(b.id)) pl[b.id] = round(b.profit);
  });
  return {
    m: month,
    f: round(r.farebox || 0),
    g: round(r.grant || 0),
    b: round(r.build || 0),
    rent: round(r.rent || 0),
    fr: round(r.freight || 0),
    ...(r.levy ? { lv: round(r.levy) } : {}),
    ...(r.overhead ? { oh: round(r.overhead) } : {}),
    fee: round(r.fee || 0),
    tax: round(r.tax || 0),
    up: round(r.upkeep || 0),
    park: round(r.parkingNet || 0),
    ops: round(r.ops || 0),
    i: round(r.interest || 0),
    net: round(r.net || 0),
    cash: round(state.cash || 0),
    debt: round(state.debt || 0),
    rides: Math.round(r.rides || 0),
    pl,
  };
}

// Ten years of months are kept.
export const keep = 120;
export function record(state, r) {
  if (!Array.isArray(state.ledger)) state.ledger = [];
  const e = snapshot(state, r);
  if (state.ledger.at(-1)?.m === e.m) state.ledger.pop();
  state.ledger.push(e);
  if (state.ledger.length > keep)
    state.ledger.splice(0, state.ledger.length - keep);
  return e;
}
export const incomeOf = (e) =>
  e.f + e.g + e.b + e.rent + (e.fr || 0) + (e.lv || 0) + Math.max(0, e.park);
export const costsOf = (e) =>
  e.ops + e.i + e.fee + (e.tax || 0) + (e.up || 0) + (e.oh || 0) + Math.max(0, -e.park);

// Totals over the last n months of the ledger.
export function totals(ledger, n = 12) {
  const part = ledger.slice(-n);
  const t = {
    months: part.length,
    income: 0,
    costs: 0,
    net: 0,
    fares: 0,
    grants: 0,
    ops: 0,
    interest: 0,
    rides: 0,
  };
  for (const e of part) {
    t.income += incomeOf(e);
    t.costs += costsOf(e);
    t.net += e.net;
    t.fares += e.f;
    t.grants += e.g + e.b;
    t.ops += e.ops;
    t.interest += e.i;
    t.rides += e.rides;
  }
  return t;
}

// Fares to try for a line, from free to well above the usual price, with
// the current fare always included.
const trials = [
  [0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5],
  [0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5],
  [0, 1, 1.5, 2, 2.5, 3, 4, 5, 6],
  [0, 2, 4, 6, 8, 10, 12, 15, 20],
  [0, 10, 20, 30, 40, 50, 60, 80, 100],
];
export function fareTrials(line) {
  const set = new Set([
    ...(trials[line.mode] || trials[0]),
    clampFare(line.fare),
  ]);
  return [...set].sort((a, b) => a - b);
}
// The network with one line's fare changed; other lines are shared, not copied.
export const withFare = (lines, i, fare) =>
  lines.map((l, j) => (j === i ? { ...l, fare } : l));

// points: [{ fare, net, rides, recovery }]. Most money: highest monthly net.
// Most riders: most rides while fares still cover the US average share of running costs
// (what ride milestones from 10,000 need across the network).
export function bestFares(points) {
  if (!points.length) return {};
  const money = points.reduce((a, b) => (b.net > a.net ? b : a));
  const full = points.filter((p) => p.recovery >= rules.recovery);
  const riders = full.length
    ? full.reduce((a, b) => (b.rides > a.rides ? b : a))
    : null;
  return { money, riders };
}

// ---- Charts (SVG strings) ----
const label = (m) =>
  new Date(2026, m, 1).toLocaleDateString("en-US", {
    month: "short",
    year: "2-digit",
  });
const fmt = (n) => {
  const a = Math.abs(n);
  const t =
    a >= 100
      ? a.toFixed(0)
      : a >= 10
        ? a.toFixed(1)
        : a >= 1
          ? a.toFixed(2)
          : Math.round(a * 1000) + "k";
  return (n < 0 ? "−" : "") + "$" + (a >= 1 ? t + "M" : t);
};
const count = (n) =>
  n >= 1e6
    ? +(n / 1e6).toFixed(1) + "M"
    : n >= 1000
      ? +(n / 1000).toFixed(1) + "k"
      : String(Math.round(n));
const esc = (n) => (Number.isFinite(n) ? +n.toFixed(1) : 0);

// view: "net" (income up, costs down, net line), "cash" (cash and debt) or
// "rides". span: months shown, 0 for all.
export function chart(
  ledger,
  { view = "net", span = 24, w = 320, h = 130 } = {},
) {
  const part = span ? ledger.slice(-span) : ledger.slice();
  if (part.length < 2) return "";
  const top = 10,
    bottom = h - 16,
    left = 4,
    right = w - 4,
    n = part.length,
    slot = (right - left) / n,
    x = (i) => left + slot * (i + 0.5);
  let lo = 0,
    hi = 0;
  const series =
    {
      net: () => part.map((e) => [incomeOf(e), -costsOf(e), e.net]),
      cash: () => part.map((e) => [e.cash, -e.debt]),
      rides: () => part.map((e) => [e.rides]),
    }[view]?.() ?? [];
  for (const v of series)
    for (const k of v) ((lo = Math.min(lo, k)), (hi = Math.max(hi, k)));
  if (hi === lo) hi = lo + 1;
  const y = (v) => top + ((hi - v) / (hi - lo)) * (bottom - top);
  let body = "";
  const line = (pts, cls) =>
    '<polyline class="' +
    cls +
    '" points="' +
    pts.map(([a, b]) => esc(a) + "," + esc(b)).join(" ") +
    '"/>';
  if (view === "net") {
    const bw = Math.max(1, slot * 0.7);
    series.forEach(([inc, out], i) => {
      body +=
        '<rect class="in" x="' +
        esc(x(i) - bw / 2) +
        '" y="' +
        esc(y(inc)) +
        '" width="' +
        esc(bw) +
        '" height="' +
        esc(y(0) - y(inc)) +
        '"/>' +
        '<rect class="out" x="' +
        esc(x(i) - bw / 2) +
        '" y="' +
        esc(y(0)) +
        '" width="' +
        esc(bw) +
        '" height="' +
        esc(y(out) - y(0)) +
        '"/>';
    });
    body += line(
      series.map((v, i) => [x(i), y(v[2])]),
      "net",
    );
  } else if (view === "cash") {
    body += line(
      series.map((v, i) => [x(i), y(v[0])]),
      "cash",
    );
    if (series.some((v) => v[1]))
      body += line(
        series.map((v, i) => [x(i), y(v[1])]),
        "debt",
      );
  } else
    body += line(
      series.map((v, i) => [x(i), y(v[0])]),
      "rides",
    );
  const tag = view === "rides" ? count : fmt;
  return (
    '<svg class="chart" viewBox="0 0 ' +
    w +
    " " +
    h +
    '" role="img" aria-label="' +
    {
      net: "Income, costs and net by month",
      cash: "Cash and debt by month",
      rides: "Weekday rides by month",
    }[view] +
    '"><line class="zero" x1="' +
    left +
    '" x2="' +
    right +
    '" y1="' +
    esc(y(0)) +
    '" y2="' +
    esc(y(0)) +
    '"/>' +
    body +
    '<text x="' +
    left +
    '" y="9">' +
    tag(hi) +
    "</text>" +
    (lo < 0
      ? '<text x="' + left + '" y="' + (bottom - 2) + '">' + tag(lo) + "</text>"
      : "") +
    '<text x="' +
    left +
    '" y="' +
    (h - 3) +
    '">' +
    label(part[0].m) +
    "</text>" +
    '<text x="' +
    right +
    '" y="' +
    (h - 3) +
    '" text-anchor="end">' +
    label(part.at(-1).m) +
    "</text></svg>"
  );
}

// Tiny trend of one line's monthly profit, for wide screens.
export function spark(ledger, id, n = 24, w = 64, h = 18) {
  const v = ledger
    .slice(-n)
    .map((e) => e.pl?.[id])
    .filter((p) => p !== undefined);
  if (v.length < 2) return "";
  let lo = Math.min(0, ...v),
    hi = Math.max(0, ...v);
  if (hi === lo) hi = lo + 1;
  const y = (p) => 1 + ((hi - p) / (hi - lo)) * (h - 2),
    x = (i) => (i * w) / (v.length - 1);
  return (
    '<svg class="spark" viewBox="0 0 ' +
    w +
    " " +
    h +
    '" aria-hidden="true"><line class="zero" x1="0" x2="' +
    w +
    '" y1="' +
    esc(y(0)) +
    '" y2="' +
    esc(y(0)) +
    '"/><polyline class="' +
    (v.at(-1) >= 0 ? "up" : "down") +
    '" points="' +
    v.map((p, i) => esc(x(i)) + "," + esc(y(p))).join(" ") +
    '"/></svg>'
  );
}

// Fare test: monthly net (line) and rides (bars) at each fare tried.
export function fareCurve(points, current, best = {}, w = 300, h = 96, unit = "") {
  if (points.length < 2) return "";
  const lo = Math.min(0, ...points.map((p) => p.net)),
    hi = Math.max(0, ...points.map((p) => p.net)) || 1,
    most = Math.max(1, ...points.map((p) => p.rides)),
    top = 8,
    bottom = h - 14,
    maxF = points.at(-1).fare || 1,
    x = (f) => 6 + (f / maxF) * (w - 12),
    y = (v) => top + ((hi - v) / (hi - lo || 1)) * (bottom - top),
    yr = (r) => bottom - (r / most) * (bottom - top);
  let s =
    '<svg class="chart curve" viewBox="0 0 ' +
    w +
    " " +
    h +
    '" role="img" aria-label="Monthly net and rides at each fare">';
  s +=
    '<line class="zero" x1="6" x2="' +
    (w - 6) +
    '" y1="' +
    esc(y(0)) +
    '" y2="' +
    esc(y(0)) +
    '"/>';
  for (const p of points)
    s +=
      '<rect class="rides' +
      (p.recovery >= rules.recovery ? "" : " thin") +
      '" x="' +
      esc(x(p.fare) - 3) +
      '" y="' +
      esc(yr(p.rides)) +
      '" width="6" height="' +
      esc(bottom - yr(p.rides)) +
      '"/>';
  s +=
    '<polyline class="net" points="' +
    points.map((p) => esc(x(p.fare)) + "," + esc(y(p.net))).join(" ") +
    '"/>';
  for (const [k, p] of Object.entries(best))
    if (p)
      s +=
        '<circle class="' +
        k +
        '" cx="' +
        esc(x(p.fare)) +
        '" cy="' +
        esc(y(p.net)) +
        '" r="4"/>';
  s +=
    '<line class="now" x1="' +
    esc(x(current)) +
    '" x2="' +
    esc(x(current)) +
    '" y1="' +
    top +
    '" y2="' +
    bottom +
    '"/>';
  s +=
    '<text x="6" y="' +
    (h - 2) +
    '">$0</text><text x="' +
    (w - 6) +
    '" y="' +
    (h - 2) +
    '" text-anchor="end">$' +
    maxF +
    unit +
    "</text></svg>";
  return s;
}
