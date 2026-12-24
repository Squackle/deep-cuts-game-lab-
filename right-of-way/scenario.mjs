// Real networks: start as CapMetro (Austin) or VIA (San Antonio) as they run
// in December 2026, with their own routes, service and finances, saved apart
// from your city. Routes come from each agency's public GTFS schedule
// (scenarios.py writes scenarios/<id>.json); money comes from their budgets and
// annual reports, below. Sources: right-of-way/scenarios/SOURCES.md.
// Pure helpers, so node tests can run them without a page. Money in $M.
import { timetable } from "./observed.mjs";
import { inside, tile, quote } from "./engine.mjs";
import { palette } from "./lines.mjs";
import { settle } from "./days.mjs";

// Both agencies run on a dedicated local sales tax; fares cover well under a
// tenth of their costs. Neither starts in deep debt, so neither gets a grant:
// CapMetro has no debt at all and VIA carries bonds it pays from sales tax.
export const agencies = {
  capmetro: {
    name: "CapMetro",
    city: "Austin",
    key: "right-of-way.capmetro.1",
    // Place in the map's city list (index.html #city).
    home: 0,
    // FY2027 approved budget: beginning fund balance, Oct 1 2026.
    cash: 445.3,
    debt: 0,
    // FY2027 sales tax, $426.2M a year.
    levy: 35.52,
    // Paratransit (MetroAccess), Pickup and vanpool: 21.2% of operating
    // costs in the 2024 NTD profile, applied to the FY2027 budget ($497.0M).
    // The game runs the buses and trains itself.
    overhead: 8.77,
    // Local and MetroRapid $1.25 ($1.50 from Jan 10 2027); MetroRail $3.50.
    fares: [1.25, 1.25, 1.25, 3.5, 25],
  },
  via: {
    name: "VIA",
    city: "San Antonio",
    key: "right-of-way.via.1",
    home: 5,
    // FY2025 annual report: unrestricted cash, Sep 30 2025.
    cash: 406.4,
    // FY2025 annual report: bonds payable now plus long-term obligations
    // ($9.3M + $274.7M); some of that may be leases and other liabilities.
    debt: 284,
    // FY2025 net sales tax $272.7M plus the new 1/8 cent's $51.2M (FY2027).
    levy: 26.99,
    // Paratransit (VIAtrans) and vanpool: 21.2% of 2024 NTD operating
    // costs, applied to the FY2027 operating budget ($383.8M).
    overhead: 6.78,
    // Local and Primo $1.30.
    fares: [1.3, 1.3, 1.3, 3.5, 25],
  },
};

// The address flag that opens one: ?real=capmetro or ?real=via.
export function realOn(search = "") {
  const v = new URLSearchParams(search).get("real");
  return Object.hasOwn(agencies, v || "") ? v : null;
}

// Years since each kind of line last renewed its vehicles or track, so real
// networks start part worn: buses about four years in, MetroRail's cars and
// track about eight.
const age = [4, 4, 8, 8, 8];

// One game line from a route in scenarios/<id>.json, trimmed to stops inside
// the map. Null when fewer than two stops are left.
export function realLine(r, i, fares) {
  let a = 0,
    b = r.points.length - 1;
  while (a <= b && !inside(r.points[a])) a++;
  while (b >= a && !inside(r.points[b])) b--;
  if (b - a < 1) return null;
  const points = r.points.slice(a, b + 1),
    legs = r.legs?.length === r.points.length - 1 ? r.legs.slice(a, b) : null;
  return {
    points,
    ...(legs ? { legs } : {}),
    mode: r.mode,
    method: r.mode < 2 ? "road" : "surface",
    fare: fares[r.mode],
    fareKind: "flat",
    // Weekday 6 am to 7 pm average; fleet.mjs keeps it within each mode's
    // range, which for real routes reaches hourly.
    every: r.every,
    real: true,
    // Keeps today's schedule: the monthly vehicle scaler leaves it alone
    // until you edit the route (Logan, Dec 23 2026: "Keep real service").
    kept: true,
    // Long open, so riders are used to them; nothing owed in build grants.
    opened: -120,
    renewed: -12 * age[r.mode],
    cost: 0,
    granted: 0,
    id: i + 1,
    color: palette[i % palette.length],
    name: r.route,
    title: r.name || "",
  };
}

// Saves started before routes kept their schedule: keep it from now on.
export function keepService(s) {
  if (!s?.real || s.keptV1) return s;
  for (const l of s.lines || []) if (l.real) l.kept = true;
  s.keptV1 = true;
  return s;
}

// A new game for an agency from its network file.
export function realState(id, net) {
  const a = agencies[id];
  const lines = (net?.lines || [])
    .map((r) => realLine(r, 0, a.fares))
    .filter(Boolean)
    .map((l, i) => ({ ...l, id: i + 1, color: palette[i % palette.length] }));
  // NTD 2023, by mode. Only unchanged scheduled service uses these
  // accounts. Saved games retain the assumptions they started with.
  const bus = lines.filter((l) => l.mode < 2);
  const rail = lines.filter((l) => l.mode === 3);
  const fleet = (group) => group.map((l) => quote(l, []).fleet);
  timetable(
    bus,
    id === "via"
      ? { boardings: 26460218, fares: 12571182, hours: 1356209, hour: 156.46 }
      : { boardings: 22490883, fares: 13886045, hours: 1312824, hour: 180.29 },
    fleet(bus),
  );
  timetable(
    rail,
    { boardings: 477322, fares: 1310660, hours: 28388, hour: 1227.38 },
    fleet(rail),
  );
  const owned = new Set();
  for (const l of lines)
    for (const p of [...l.points, ...(l.legs || []).flat()])
      if (inside(p)) owned.add(tile(p));
  return {
    real: id,
    cash: a.cash,
    debt: a.debt,
    levy: a.levy,
    overhead: a.overhead,
    owned: [...owned],
    lines,
    sites: [],
    drawings: [],
    month: 0,
    bonus: false,
    coached: true,
    nextLine: lines.length + 1,
    keptV1: true,
    stations: lines.flatMap((l) => l.points.map((p) => ({ p }))),
    // Where the feed came from, for the guide.
    feed: { day: net?.service_day || "", version: net?.feed_version || "" },
  };
}

// The same page in a real network, or back to your city with "".
export function realUrl(href, id) {
  const url = new URL(href);
  for (const k of ["sandbox", "daily", "watch", "real"]) url.searchParams.delete(k);
  if (id) url.searchParams.set("real", id);
  return settle(url);
}
