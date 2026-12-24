// Property market for developments. Each station area can take a limited
// number of new homes and jobs: a base amount, a share of the people already
// living and working around the stop, more for every rider using it, and the
// share of the region's yearly growth it has won (growth.mjs; saves from
// before Dec 22 2026 grow by stop age until their first year ends). New homes and
// jobs at one stop feed each other (offices bring people who want to live
// nearby and homes bring workers), and shops are carried by the residents
// around them. Build past that and leases and rents fall. Buildings also pay upkeep and
// property tax, wear out after 15 years and can be refitted. After 50 years a
// refit no longer holds them up: rents fall until they are rebuilt. Pure.
// Money in millions USD a month.

export const market = {
  reach: 900, // m: a stop's area is the land closer to it than to other stops
  merge: 150, // m: stops this close count as one station
  base: 1000, // homes + jobs any station area takes
  local: 0.1, // ...plus this share of residents and jobs already there
  riders: 1, // ...plus this many per weekday rider boarding or leaving there
  grow: 40, // ...plus this many a year since the stop opened
  growRiders: 0.04, // ...and this many a year per weekday rider there
  growYears: 20, // growth stops after this many years
  mix: 0.25, // each new home or job adds room for this many of the other kind
  shops: 0.1, // shop jobs each new resident keeps busy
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
// A manager rebuilds only when cash covers three times the cost and the
// building, new again, pays the rebuild back within 20 years. rent: what it
// earns now (worn), scaled back up by its condition.
export function worthRebuild(site, month, cash, rent) {
  const cost = rebuildCost(site),
    c = Math.max(condition(site, month), market.worn);
  return cost > 0 && cash > 3 * cost && (Math.max(0, rent) / c) * 12 * 20 >= cost;
}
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

// A permanent housing agreement reserves whole homes at 70% of market.
// Restricted units stay let even during a downturn. Single-use housing only.
export function reserved(site) {
  return site.workforce && [0, 5].includes(site.plan?.use) && site.homes >= 5
    ? Math.floor(site.homes / 5) / site.homes
    : 0;
}

// What a site earns this month. m: its area from the forecast ({used}).
// gross: rent collected; upkeep and tax are costs; net what is left.
export function rentRoll(site, uplift = 1, m = null, month = 0) {
  const land = (site.land ?? (site.cost || 0) / 1.1) * uplift;
  if (site.phase === "listed") return { gross: 0, upkeep: 0, tax: 0, net: 0 };
  // Sale-leaseback transfers title and land taxes to the lessor. The
  // building owner owes ground rent even while rebuilding.
  const ground = site.groundRent || 0;
  if (site.phase !== "open" || site.spaces) {
    const value = land + (site.phase === "open" ? site.spent || 0 : 0),
      tax = (value * market.tax) / 12;
    return { gross: 0, upkeep: ground, tax, net: -tax - ground };
  }
  const full = (site.rent || 0) / market.noi,
    c = condition(site, month),
    { level } = fit(m?.used ?? 0.5),
    guaranteed = reserved(site),
    gross =
      full *
      (Math.max(0, (site.occupancy ?? 1) - guaranteed) * (site.price ?? 1) + guaranteed * 0.7) *
      uplift *
      level *
      c *
      // How well the people around support one more of its kind (kinds.mjs).
      (site.draw ?? 1) *
      (site.obstructedUntil > month ? 0.9 : 1) *
      // Sky bridges to neighbours: +3% each, two at most (game.mjs).
      (1 + 0.03 * Math.min(2, site.bridges || 0)) *
      cycle(month),
    upkeep = ground + full * market.upkeep * (site.efficient ? 0.75 : 1),
    tax = ((land + (site.spent || 0) * c) * market.tax) / 12;
  return { gross, upkeep, tax, net: gross - upkeep - tax };
}

// Room an area gains from mixing: new homes and non-shop jobs feed each
// other up to the smaller of the two, and new residents keep shops busy.
// (Shoppers already living there count in the area's base room.)
// homes: new residents, jobs: new jobs (shops included), shops: new shop jobs.
export function mixRoom(homes = 0, jobs = 0, shops = 0) {
  const s = Math.min(shops, jobs);
  return (
    market.mix * 2 * Math.min(homes, jobs - s) +
    Math.min(s, market.shops * homes)
  );
}

// Shop jobs in a site: stored since Dec 2026, else worked out from its plan.
export function shopJobs(site) {
  if (site.shops != null) return site.shops;
  const p = site.plan,
    jobs = site.jobs || 0;
  if (!p || !jobs) return 0;
  if (p.use === 2) return jobs;
  if (p.use !== 3) return 0;
  const res = (p.share ?? 70) / 100,
    retail = Math.min(1 / (p.stories || 1), 1 - res),
    office = Math.max(0, 1 - res - retail),
    per = retail / 440 + office / 225;
  return per > 0 ? Math.round((jobs * retail) / 440 / per) : 0;
}

// Years of growth a stop opened at month `since` has had by `month`.
export function grown(since, month, riders = 0) {
  const years = Math.min(
    market.growYears,
    Math.max(0, (month - since) / 12),
  );
  return years * (market.grow + market.growRiders * riders);
}

// Room won from regional growth near p: won is growth.mjs's list of
// [x, y, total, last year's gain, jobs within 30 min], one per station area.
export function wonAt(won, p) {
  let total = 0,
    gain = 0,
    jobs = 0;
  for (const w of won || [])
    if (Math.hypot(w[0] - p[0], w[1] - p[1]) < market.merge)
      (total += w[2] || 0), (gain += w[3] || 0), (jobs = Math.max(jobs, w[4] || 0));
  return { total, gain, jobs };
}

// Station areas from the lines' stops, the existing residents and jobs in
// each, and the riders using each stop. near(p, r, visit(zone, d)) walks
// zones; people(zone) gives residents plus jobs; use[node] riders by stop node.
// o.month is today (for growth); o.won the regional growth won so far
// (growth.mjs); o.split(zone) gives [residents, jobs] to keep them apart.
export function areas(lines, use, near, people, o = {}) {
  const out = [],
    month = o.month ?? 0;
  let node = 0;
  for (const l of lines) {
    const since = l.opened ?? month - market.growYears * 12;
    for (const p of l.points) {
      const a = out.find(
        (v) => Math.hypot(v.p[0] - p[0], v.p[1] - p[1]) < market.merge,
      );
      const riders = use ? use[node] || 0 : 0;
      node++;
      if (a) (a.riders += riders), (a.since = Math.min(a.since, since));
      else
        out.push({
          p,
          riders,
          since,
          people: 0,
          home: 0,
          work: 0,
          built: 0,
          pipeline: 0,
        });
    }
  }
  const best = new Map();
  out.forEach((a, i) =>
    near(a.p, market.reach, (z, d) => {
      const b = best.get(z);
      if (!b || d < b[1]) best.set(z, [i, d]);
    }),
  );
  for (const [z, [i]] of best) {
    out[i].people += people(z);
    if (o.split) {
      const [h, w] = o.split(z);
      (out[i].home += h), (out[i].work += w);
    }
  }
  for (const a of out) {
    if (o.won) {
      const w = wonAt(o.won, a.p);
      a.grown = w.total;
      a.gain = w.gain;
      a.reach = w.jobs;
    } else a.grown = grown(a.since, month, a.riders);
    a.room =
      market.base +
      market.local * a.people +
      market.riders * a.riders +
      a.grown;
  }
  return out;
}

// Each site's station area and how much of its demand is built. Areas gain
// room from the mix of what is open there (mixRoom).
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
  for (const a of list)
    Object.assign(a, { homes: 0, jobs: 0, shops: 0, ph: 0, pj: 0, ps: 0 });
  sites.forEach((s, i) => {
    const a = list[of[i]];
    if (!a) return;
    const h = s.residents || 0,
      j = s.jobs || 0,
      k = shopJobs(s);
    if (s.phase === "open")
      (a.built += h + j), (a.homes += h), (a.jobs += j), (a.shops += k);
    else if (s.phase === "building")
      (a.pipeline += h + j), (a.ph += h), (a.pj += j), (a.ps += k);
  });
  for (const a of list) {
    a.mixed = mixRoom(a.homes, a.jobs, a.shops);
    a.fill = a.built / (a.room + a.mixed);
  }
  return sites.map((s, i) => {
    if (s.spaces) return null;
    const a = list[of[i]];
    const room = a ? a.room + a.mixed : market.base / 2,
      built = a ? a.built : (s.residents || 0) + (s.jobs || 0),
      used = built / room;
    return {
      area: of[i],
      room: Math.round(room),
      built: Math.round(built),
      pipeline: Math.round(a ? a.pipeline : 0),
      used: Math.round(used * 1000) / 1000,
      // For what-ifs (roomWith): the area's room before mixing, what is
      // open and under way there by kind.
      base: Math.round(a ? a.room : market.base / 2),
      homes: a ? a.homes + a.ph : 0,
      jobs: a ? a.jobs + a.pj : 0,
      shops: a ? a.shops + a.ps : 0,
      ...fit(used),
    };
  });
}

// An area's room once everything under way there and a new building
// (residents, jobs, shops) are open. m: a siteMarkets entry.
export function roomWith(m, add = {}) {
  if (!m) return market.base / 2;
  return (
    (m.base ?? m.room) +
    mixRoom(
      (m.homes || 0) + (add.residents || 0),
      (m.jobs || 0) + (add.jobs || 0),
      (m.shops || 0) + (add.shops || 0),
    )
  );
}

// Station areas for the map and for regional growth (growth.mjs): where
// each is, how full, its riders, the residents and jobs already there, what
// is open there by kind, and the growth it has won.
export function fullness(list) {
  return list.map((a) => ({
    p: a.p,
    room: Math.round(a.room + (a.mixed || 0)),
    built: Math.round(a.built),
    pipeline: Math.round(a.pipeline),
    fill: Math.round((a.fill || 0) * 100) / 100,
    riders: Math.round(a.riders || 0),
    home: Math.round(a.home || 0),
    work: Math.round(a.work || 0),
    homes: Math.round(a.homes || 0),
    jobs: Math.round(a.jobs || 0),
    won: Math.round(a.grown || 0),
    gain: Math.round(a.gain || 0),
    reach: Math.round(a.reach || 0),
  }));
}
