// Property market for developments. Each station area can take a limited
// number of new homes and jobs: a base amount, a share of the people already
// living and working around the stop, and more for every rider using it.
// Build past that and leases and rents fall. Buildings also pay upkeep and
// property tax, wear out after 15 years and can be refitted. After 50 years a
// refit no longer holds them up: rents fall until they are rebuilt. Pure.
// Money in millions USD a month.

export const market = {
  reach: 900, // m: a stop's area is the land closer to it than to other stops
  merge: 150, // m: stops this close count as one station
  base: 1000, // homes + jobs any station area takes
  local: 0.2, // ...plus this share of residents and jobs already there
  riders: 2, // ...plus this many per weekday rider boarding or leaving there
  noi: 0.62, // site.rent is stored as 62% of full gross rent
  upkeep: 0.15, // running costs: share of full gross rent, paid even when empty
  tax: 0.018, // property tax: share of assessed value a year (Travis County ~1.8%)
  wearAfter: 15, // years before a building starts to wear
  wear: 0.015, // condition lost a year after that
  worn: 0.55, // lowest condition
  refit: 0.3, // a full refit costs this share of the original build
  life: 50, // years a building lasts, refits and all
  fade: 0.04, // past that, its best condition falls this much a year
  last: 0.4, // ...down to this
  rebuild: 0.9, // knocking down and rebuilding costs this share of the build
};

// Share of an area's demand already built: below 50% rents are firm, past
// 100% leases fall (×0.67 at 1.5, ×0.44 at 2) and rents slip to 70%.
export function fit(used) {
  const u = Number.isFinite(used) ? Math.max(0, used) : 3;
  return {
    cap: u <= 1 ? 1 : u ** -1.2,
    level: Math.min(1.05, Math.max(0.7, 1.1 - 0.2 * u)),
  };
}

// The wider rental market drifts ±7% over a cycle of about nine years.
export function cycle(month = 0) {
  return (
    1 +
    0.05 * Math.sin((2 * Math.PI * month) / 108) +
    0.02 * Math.sin((2 * Math.PI * month) / 41 + 1)
  );
}

// Month the building opened (or reopened after a rebuild).
const born = (site, month) => site.built ?? site.opens ?? month;
// Years past the building's life (negative while it has life left).
export const pastLife = (site, month = 0) =>
  (month - born(site, month)) / 12 - market.life;
export const expired = (site, month = 0) => pastLife(site, month) >= 0;

// 1 while new, then down 1.5% a year after 15 years, to 55%. A refit resets it.
// Past its life a building's best falls 4% a year, to 40%, refit or not.
export function condition(site, month = 0) {
  const from = site.refit ?? site.opens ?? month,
    years = (month - from) / 12 - market.wearAfter,
    past = pastLife(site, month),
    c = years <= 0 ? 1 : Math.max(market.worn, 1 - market.wear * years);
  return past > 0
    ? Math.min(c, Math.max(market.last, 1 - market.fade * past))
    : c;
}
// No refit once a building is past its life: only a rebuild helps then.
export function refitCost(site, month = 0) {
  const c = condition(site, month);
  return c >= 1 || expired(site, month)
    ? 0
    : ((site.spent || 0) * market.refit * (1 - c)) / (1 - market.worn);
}
export const rebuildCost = (site) => (site.spent || 0) * market.rebuild;
// Start a rebuild: no rent while it is built again, then a new building.
export function rebuild(site, month = 0) {
  site.phase = "building";
  site.opens = month + (site.months || 24);
  delete site.built;
  delete site.refit;
  site.worn = site.old = false;
  site.occupancy = 0.75;
  site.term = 12;
}

// What a site earns this month. m: its area from the forecast ({used}).
// gross: rent collected; upkeep and tax are costs; net what is left.
export function rentRoll(site, uplift = 1, m = null, month = 0) {
  const land = (site.land ?? (site.cost || 0) / 1.1) * uplift;
  if (site.phase === "listed") return { gross: 0, upkeep: 0, tax: 0, net: 0 };
  if (site.phase !== "open" || site.spaces) {
    const value = land + (site.phase === "open" ? site.spent || 0 : 0),
      tax = (value * market.tax) / 12;
    return { gross: 0, upkeep: 0, tax, net: -tax };
  }
  const full = (site.rent || 0) / market.noi,
    c = condition(site, month),
    { level } = fit(m?.used ?? 0.5),
    gross =
      full *
      (site.occupancy ?? 1) *
      (site.price ?? 1) *
      uplift *
      level *
      c *
      cycle(month),
    upkeep = full * market.upkeep,
    tax = ((land + (site.spent || 0) * c) * market.tax) / 12;
  return { gross, upkeep, tax, net: gross - upkeep - tax };
}

// Station areas from the lines' stops, the existing residents and jobs in
// each, and the riders using each stop. near(p, r, visit(zone, d)) walks
// zones; people(zone) gives residents plus jobs; use[node] riders by stop node.
export function areas(lines, use, near, people) {
  const out = [];
  let node = 0;
  for (const l of lines)
    for (const p of l.points) {
      const a = out.find(
        (v) => Math.hypot(v.p[0] - p[0], v.p[1] - p[1]) < market.merge,
      );
      const riders = use ? use[node] || 0 : 0;
      node++;
      if (a) a.riders += riders;
      else out.push({ p, riders, people: 0, built: 0, pipeline: 0 });
    }
  const best = new Map();
  out.forEach((a, i) =>
    near(a.p, market.reach, (z, d) => {
      const b = best.get(z);
      if (!b || d < b[1]) best.set(z, [i, d]);
    }),
  );
  for (const [z, [i]] of best) out[i].people += people(z);
  for (const a of out)
    a.room = market.base + market.local * a.people + market.riders * a.riders;
  return out;
}

// Each site's station area and how much of its demand is built.
export function siteMarkets(sites, list) {
  const of = sites.map((s) => {
    if (s.spaces || !s.p) return -1;
    let best = -1,
      d = 1500;
    list.forEach((a, i) => {
      const e = Math.hypot(a.p[0] - s.p[0], a.p[1] - s.p[1]);
      if (e < d) ((d = e), (best = i));
    });
    return best;
  });
  sites.forEach((s, i) => {
    const a = list[of[i]];
    if (!a) return;
    const n = (s.residents || 0) + (s.jobs || 0);
    if (s.phase === "open") a.built += n;
    else if (s.phase === "building") a.pipeline += n;
  });
  return sites.map((s, i) => {
    if (s.spaces) return null;
    const a = list[of[i]];
    const room = a ? a.room : market.base / 2,
      built = a ? a.built : (s.residents || 0) + (s.jobs || 0),
      used = built / room;
    return {
      area: of[i],
      room: Math.round(room),
      built: Math.round(built),
      pipeline: Math.round(a ? a.pipeline : 0),
      used: Math.round(used * 1000) / 1000,
      ...fit(used),
    };
  });
}
