// Regional growth. The Austin–San Antonio region adds people and jobs every
// year, and station areas compete for a share of them: room for new homes
// and jobs (market.mjs) comes from what each area has won. A great station
// doesn't create growth, it wins more of it. An area's pull rises with the
// jobs reachable from it in 30 minutes, its riders and what is already built
// there, so strong stations snowball while the region's total stays bounded.
// The region grows a little faster when transit puts more jobs within 30
// minutes of where people live and when homes get built; tight housing slows
// it. Now and then a big employer looks for a campus site and picks land
// you offer near a strong station. Pure: game.mjs and the economy sim call
// yearly() at the end of each game year. Room in homes + jobs.
import { area } from "./area.mjs";
import { change, quote } from "./engine.mjs";
import { market, wonAt } from "./market.mjs";
import { airports } from "./airports.mjs";

export const regional = {
  // Both metros' 13 counties, 2025 (Census estimates, rounded).
  people: 5.3e6,
  jobs: 2.6e6,
  cap: 9e6, // where the region levels off (logistic; ~2060 projections)
  rate: 0.05, // about 100k new residents a year at the start
  jobsPer: 0.55, // new jobs per new resident
  rest: 8000, // pull of everywhere that isn't a station area, in weights
  scale: 1e5, // jobs within 30 minutes that make a station's access 1
  riders: 1000, // weekday riders that double a station's pull
  built: 2000, // homes + jobs built there that start to snowball
  snowball: 0.6, // exponent on what is built
  minutes: 30,
  walk: 5, // minutes from a stop into its area
  boost: 0.3, // up to 30% faster growth from transit access...
  access: 40000, // ...at this many jobs within 30 minutes per resident worker
  tight: 0.9, // growth with no new homes from you
  homes: 2.5, // each new home as a share of the year's new residents adds this
  roomy: 1.15, // most housing can lift growth
  lift: 0.5, // the region's level-off point rises half as much as its pace
  campusHomes: 0.6, // room for homes and shops a campus job adds nearby
};

// A drawn area (area.mjs) grows from its own size: the same pace, scaled by
// its commuters against the 1,771,745 of the Austin and San Antonio map.
export const scale = area?.commuters ? area.commuters / 1771745 : 1;
if (scale !== 1)
  for (const k of ["people", "jobs", "cap", "rest"]) regional[k] *= scale;

// Big employers looking for a campus site.
export const employers = {
  first: 4, // years before the first search
  every: [3, 6], // years between searches
  jobs: [1500, 8000],
  kinds: [
    "Tech campus",
    "Chip plant",
    "Headquarters",
    "Hospital",
    "Battery plant",
    "Film studio",
  ],
  // A station fits when its score (workers within 30 minutes and riders,
  // times the kind's pull below) reaches 1 + jobs / bar.
  bar: 4000,
  perAcre: 3000, // campus jobs an acre of your land holds
  premium: 1.5, // they pay this many times what the land cost you
  build: 24, // months to build the campus
};

// Downtown Austin and downtown San Antonio, game metres.
export const downtowns = area
  ? area.downtowns.map((d) => d.p)
  : [
      [0, 0],
      [-71700, 93300],
    ];
const near = (p, pts) => Math.min(...pts.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])));
const clamp = (v) => Math.max(0, Math.min(1, v));
// What each kind of employer looks for beyond workers and riders. like(a):
// 0..1 for a station area (market.mjs fullness: riders, home, work). An area's
// pull runs from low (like 0) to high (like 1) and multiplies its score, so a
// chip plant shuns downtown and a hospital looks where people live. Tuned on
// the economy sim's city so every kind still fits somewhere mid-game.
export const pulls = {
  low: 0.25,
  high: 2,
  kinds: {
    // Lots of people already riding there.
    "Tech campus": { icon: "⇄", say: "busy stations", why: "Wants stations with lots of riders", like: (a) => clamp((a.riders || 0) / 3000) },
    // Cheap land far from either downtown.
    "Chip plant": {
      icon: "◌",
      say: "outer land",
      why: "Wants cheap land far from downtown",
      like: (a) => clamp((near(a.p, downtowns) - 4000) / 12000),
    },
    // Where the jobs already are.
    Headquarters: { icon: "▥", say: "job hubs", why: "Wants stations among lots of jobs", like: (a) => clamp((a.work || 0) / 20000) },
    // Close to where people live.
    Hospital: { icon: "⌂", say: "near homes", why: "Wants stations near lots of homes", like: (a) => clamp((a.home || 0) / 2500) },
    // Room to spread out: few homes and jobs around yet.
    "Battery plant": {
      icon: "▭",
      say: "open land",
      why: "Wants open land with few homes or jobs",
      like: (a) => 1 - clamp(((a.home || 0) + (a.work || 0) - 2000) / 10000),
    },
    // A short trip from the airport.
    "Film studio": {
      icon: "✈",
      say: "near airport",
      why: "Wants stations close to the airport",
      like: (a) => clamp(1 - (near(a.p, airports.map((v) => v.terminal)) - 4000) / 12000),
    },
  },
};
// Kinds that serve a catchment spread out: within `spread` metres of a campus
// of the same kind, an area's score falls with the square of the distance
// (to 5% at the same spot), so a second hospital looks across town. Austin's
// big general hospitals sit about 5-10 km apart (St. David's, Dell Seton,
// Ascension Seton, Baylor Scott & White). Tech and headquarters cluster.
export const spread = { Hospital: 8000, "Film studio": 15000, "Chip plant": 5000, "Battery plant": 5000 };
export function apart(kind, a, campuses = []) {
  const r = spread[kind];
  if (!r) return 1;
  let f = 1;
  for (const c of campuses)
    if (c.kind === kind) {
      const d = Math.hypot(c.p[0] - a.p[0], c.p[1] - a.p[1]);
      if (d < r) f *= Math.max(0.05, (d / r) ** 2);
    }
  return f;
}
// The kind's pull on an area: low..high, 1 for kinds with no preference.
export function pull(kind, a) {
  const k = pulls.kinds[kind];
  return k ? pulls.low + (pulls.high - pulls.low) * k.like(a) : 1;
}

// Seeded 0..1 so every save sees the same searches.
const rand = (k) => {
  const v = Math.sin(k * 12.9898 + 78.233) * 43758.5453;
  return v - Math.floor(v);
};
const total = new WeakMap();
function people(data) {
  let t = total.get(data);
  if (t == null) {
    t = data.home.reduce((a, b) => a + b, 0);
    total.set(data, t);
  }
  return t || 1;
}

// Small binary heap of [time, node].
function heap() {
  const t = [],
    v = [];
  return {
    get size() {
      return t.length;
    },
    push(time, node) {
      let i = t.length;
      t.push(time);
      v.push(node);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (t[p] <= t[i]) break;
        [t[p], t[i]] = [t[i], t[p]];
        [v[p], v[i]] = [v[i], v[p]];
        i = p;
      }
    },
    pop() {
      const time = t[0],
        node = v[0],
        lt = t.pop(),
        lv = v.pop();
      if (t.length) {
        t[0] = lt;
        v[0] = lv;
        let i = 0;
        for (;;) {
          const a = 2 * i + 1,
            b = a + 1;
          let m = i;
          if (a < t.length && t[a] < t[m]) m = a;
          if (b < t.length && t[b] < t[m]) m = b;
          if (m === i) break;
          [t[m], t[i]] = [t[i], t[m]];
          [v[m], v[i]] = [v[i], v[m]];
          i = m;
        }
      }
      return [time, node];
    },
  };
}

// Jobs and resident workers within 30 minutes of each station area by
// walking and the network (real minutes, as the travel-time map: wait half
// the time between departures, change on foot to stops up to change.reach
// apart). An area counts once any of its stops is reached with time left to
// walk in. list: forecast areas (market.mjs fullness); campuses add jobs.
export function access(lines, list, owned = [], campuses = [], minutes = regional.minutes) {
  const X = [],
    Y = [],
    line = [],
    ride = [],
    wait = [],
    of = [];
  lines.forEach((l, i) => {
    if (!l?.points?.length) return;
    const q = quote(l, owned);
    l.points.forEach(([x, y], k) => {
      X.push(x);
      Y.push(y);
      line.push(i);
      ride.push(q.times[k] ?? 0);
      wait.push(q.every / 2);
      let best = -1,
        d = market.merge * 1.5;
      list.forEach((a, j) => {
        const e = Math.hypot(a.p[0] - x, a.p[1] - y);
        if (e < d) ((d = e), (best = j));
      });
      of.push(best);
    });
  });
  const n = X.length,
    pace = change.pace,
    jobsAt = list.map((a) => (a.work || 0) + (a.jobs || 0)),
    peopleAt = list.map((a) => (a.home || 0) + (a.homes || 0));
  for (const c of campuses) {
    let best = -1,
      d = market.reach;
    list.forEach((a, j) => {
      const e = Math.hypot(a.p[0] - c.p[0], a.p[1] - c.p[1]);
      if (e < d) ((d = e), (best = j));
    });
    if (best >= 0) jobsAt[best] += c.jobs;
  }
  // Stops within walking reach of each other, for changes on foot.
  const walks = Array.from({ length: n }, () => []),
    r2 = change.reach * change.reach,
    cells = new Map(),
    key = (a, b) => a * 65536 + b;
  for (let u = 0; u < n; u++) {
    const k = key(Math.floor(X[u] / 1000) + 30000, Math.floor(Y[u] / 1000) + 30000);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(u);
  }
  for (let u = 0; u < n; u++) {
    const a = Math.floor(X[u] / 1000) + 30000,
      b = Math.floor(Y[u] / 1000) + 30000;
    for (let i = a - 1; i <= a + 1; i++)
      for (let j = b - 1; j <= b + 1; j++)
        for (const v of cells.get(key(i, j)) || []) {
          if (v === u || line[v] === line[u]) continue;
          const d2 = (X[v] - X[u]) ** 2 + (Y[v] - Y[u]) ** 2;
          if (d2 <= r2) walks[u].push(v, Math.sqrt(d2) / pace);
        }
  }
  const t = new Float64Array(2 * n),
    seen = new Uint8Array(list.length),
    limit = minutes - regional.walk;
  return list.map((a, i) => {
    t.fill(Infinity);
    seen.fill(0);
    seen[i] = 1;
    const h = heap(),
      far = minutes * pace;
    for (let u = 0; u < n; u++) {
      const d = Math.hypot(X[u] - a.p[0], Y[u] - a.p[1]);
      if (d < far) (t[u] = d / pace), h.push(t[u], u);
    }
    while (h.size) {
      const [time, u] = h.pop();
      if (time > t[u] || time > limit) continue;
      const relax = (v, tv) => {
        if (tv < t[v] && tv <= limit) (t[v] = tv), h.push(tv, v);
      };
      if (u < n) {
        if (of[u] >= 0) seen[of[u]] = 1;
        relax(u + n, time + wait[u]);
        const w = walks[u];
        for (let k = 0; k < w.length; k += 2) relax(w[k], time + w[k + 1]);
      } else {
        const s = u - n;
        relax(s, time);
        for (const v of [s - 1, s + 1])
          if (v >= 0 && v < n && line[v] === line[s])
            relax(v + n, time + Math.abs(ride[v] - ride[s]));
      }
    }
    let jobs = 0,
      workers = 0;
    seen.forEach((v, j) => {
      if (v) (jobs += jobsAt[j]), (workers += peopleAt[j]);
    });
    return { jobs, workers };
  });
}

// How strongly an area pulls regional growth: access to jobs, riders and
// what is already built there (the snowball).
export function weight(a, jobs) {
  const r = regional;
  return (
    Math.sqrt(Math.max(0, jobs) / r.scale) *
    (1 + (a.riders || 0) / r.riders) *
    (1 + (a.built || 0) / r.built) ** r.snowball
  );
}
// What employers look for: workers within 30 minutes and riders (each kind
// then weighs it by its pull).
export const score = (a, workers) =>
  Math.sqrt(Math.max(0, workers) / regional.scale) *
  (1 + (a.riders || 0) / regional.riders);
// Score a station needs for a campus of this many jobs.
export const need = (jobs) => 1 + jobs / employers.bar;
export const acresFor = (jobs) =>
  Math.max(0.5, Math.ceil((jobs / employers.perAcre) * 4) / 4);

// A new state's growth: legacy room (stop age) carries over as won room.
export function start(state, list = []) {
  return {
    people: regional.people,
    jobs: regional.jobs,
    won: list.map((a) => [a.p[0], a.p[1], Math.round(a.won || 0), 0, 0]),
    homes: openHomes(state),
    units: 0,
    share: 0,
    pace: regional.tight,
    year: 0,
    next: employers.first,
    search: null,
    campuses: [],
    wins: 0,
  };
}
// Residents in your open buildings.
const openHomes = (state) =>
  (state.sites || []).reduce(
    (a, v) =>
      a + (v.phase === "open" && !v.spaces ? (v.residents || 0) * (v.occupancy ?? 1) : 0),
    0,
  );

// The region's growth this year: new residents and the pace multiplier from
// transit access (A: jobs within 30 minutes per resident worker) and from
// homes you opened this year.
export function pace(g, A, homes) {
  const r = regional,
    lastNew = Math.max(1, g.lastPeople || r.rate * r.people * 0.5),
    fa = 1 + r.boost * Math.min(1, Math.max(0, A) / r.access),
    fh = Math.min(r.roomy, r.tight + (r.homes * Math.max(0, homes)) / lastNew);
  const f = fa * fh,
    K = r.cap * (1 + r.lift * (f / r.tight - 1)),
    add = Math.max(0, r.rate * g.people * (1 - g.people / K) * f);
  return { f, fa, fh, K, add };
}

// End of a game year. list: the latest forecast's areas. Grows the region,
// shares the year's new homes + jobs out among station areas, and opens or
// closes employer searches. Returns short notices.
export function yearly(state, list, data, owned = state.owned || []) {
  const notes = [],
    g = (state.growth ||= start(state, list));
  g.year = Math.floor((state.month || 0) / 12);
  const reach = access(state.lines, list, owned, g.campuses);
  // Jobs within 30 minutes by transit for the average resident worker.
  let A = 0;
  list.forEach((a, i) => (A += (a.home || 0) * reach[i].jobs));
  A /= people(data);
  const homes = openHomes(state),
    p = pace(g, A, homes - (g.homes || 0));
  g.homes = homes;
  g.people += p.add;
  g.jobs += p.add * regional.jobsPer;
  g.lastPeople = p.add;
  g.pace = Math.round(p.f * 1000) / 1000;
  g.access = Math.round(A);
  const units = p.add * (1 + regional.jobsPer),
    w = list.map((a, i) => weight(a, reach[i].jobs)),
    W = w.reduce((a, b) => a + b, 0);
  g.units = Math.round(units);
  g.share = W / (W + regional.rest);
  for (const e of g.won) e[3] = 0;
  list.forEach((a, i) => {
    const gain = (units * w[i]) / (W + regional.rest);
    let e = g.won.find((v) => Math.hypot(v[0] - a.p[0], v[1] - a.p[1]) < market.merge);
    if (!e) g.won.push((e = [a.p[0], a.p[1], 0, 0, 0]));
    e[2] = Math.round(e[2] + gain);
    e[3] = Math.round(gain);
    e[4] = Math.round(reach[i].jobs);
  });
  // Employer searches last one game year.
  const was = g.search;
  if (was) {
    notes.push(was.kind + " went elsewhere");
    g.search = null;
    g.next = g.year + employers.every[0] + Math.floor(rand(g.year) * (employers.every[1] - employers.every[0] + 1));
  } else if (g.year >= g.next) {
    const k = g.year * 7 + 3,
      [lo, hi] = employers.jobs,
      jobs = Math.round((lo + rand(k) * (hi - lo)) / 500) * 500,
      bar = need(jobs),
      fits = [];
    const kind = employers.kinds[Math.floor(rand(k + 1) * employers.kinds.length)],
      scores = list.map((a, i) => score(a, reach[i].workers) * pull(kind, a) * apart(kind, a, g.campuses));
    list.forEach((a, i) => {
      const v = scores[i];
      if (v >= bar) fits.push([a.p[0], a.p[1], Math.round(v * 100) / 100]);
    });
    fits.sort((a, b) => b[2] - a[2]);
    g.search = {
      kind,
      jobs,
      need: Math.round(bar * 100) / 100,
      acres: acresFor(jobs),
      from: state.month || 0,
      ends: (state.month || 0) + 12,
      best: list.length ? Math.round(Math.max(...scores) * 100) / 100 : 0,
      fits,
      // Every area's score, so Develop can show each one's stars.
      stars: list.map((a, i) => [a.p[0], a.p[1], Math.round(scores[i] * 100) / 100]),
    };
    notes.push(
      g.search.kind + " · " + jobs.toLocaleString("en-US") + " jobs · looking for land near a strong station",
    );
  }
  return notes;
}

// The fitting station area a lot sits in, or null. lot: a site you own.
export function fitFor(g, lot) {
  const s = g?.search;
  if (!s || !lot?.p) return null;
  let best = null,
    d = market.reach;
  for (const f of s.fits) {
    const e = Math.hypot(f[0] - lot.p[0], f[1] - lot.p[1]);
    if (e < d) ((d = e), (best = f));
  }
  return best;
}
// Each station area's stars for the employer that is looking, as of the
// search (fitFor goes by the same scores): [x, y, score], or [] with no search.
// Searches saved before scores were kept get them from scores(list).
export function starsFor(g, list, scores) {
  const s = g?.search;
  if (!s) return [];
  if (!s.stars && scores) {
    s.stars = list.map((a, i) => [a.p[0], a.p[1], Math.round(scores[i] * 100) / 100]);
    // The search's own fits keep the scores they were picked with.
    for (const f of s.fits) {
      const v = s.stars.find((e) => Math.hypot(e[0] - f[0], e[1] - f[1]) < market.merge);
      if (v) v[2] = f[2];
    }
  }
  return s.stars || s.fits;
}
// What each area in list scores for kind today (workers within 30 minutes).
export function areaScores(state, list, kind) {
  const reach = access(state.lines, list, state.owned || [], state.growth?.campuses || []);
  return list.map((a, i) => score(a, reach[i].workers) * pull(kind, a) * apart(kind, a, state.growth?.campuses));
}
// A star label: one decimal, or two where one would round across the need.
export function starText(v, need) {
  const one = Math.round(v * 10) / 10;
  return (one >= need !== v >= need ? +v.toFixed(2) : one) + "★";
}
// Price an employer pays for your lot. cost: what the land cost you.
export const offerPrice = (lot) =>
  Math.round(((lot.cost || 0) + (lot.clear || 0)) * employers.premium * 100) / 100;

// Offer a lot of bare land you own to the employer. Returns what they paid, or
// an issue string when the lot doesn't qualify. acres: the lot's size.
export function offer(state, lot, acres) {
  const g = state.growth,
    s = g?.search;
  if (!s) return "No employer is looking";
  if (!fitFor(g, lot)) return "Needs a station scoring " + s.need;
  if (acres < s.acres) return "Needs " + s.acres + " acres";
  const f = fitFor(g, lot),
    paid = offerPrice(lot);
  state.cash += paid;
  state.sites.splice(state.sites.indexOf(lot), 1);
  g.campuses.push({
    p: lot.p,
    ring: lot.ring,
    jobs: s.jobs,
    kind: s.kind,
    opens: (state.month || 0) + employers.build,
  });
  // People want to live and shop near the new jobs.
  const e =
    g.won.find((v) => Math.hypot(v[0] - f[0], v[1] - f[1]) < market.merge) ||
    (g.won.push([f[0], f[1], 0, 0, 0]), g.won.at(-1));
  e[2] = Math.round(e[2] + s.jobs * regional.campusHomes);
  g.wins = (g.wins || 0) + 1;
  g.search = null;
  g.next = g.year + 1 + employers.every[0];
  return paid;
}

// Open campuses as job sites, in the shape reach.mjs takes for developments.
export const openCampuses = (state) =>
  (state.growth?.campuses || [])
    .filter((c) => c.opens <= (state.month || 0))
    .map(({ p, jobs }) => ({ phase: "open", p, jobs, occupancy: 1 }));

// Jobs at open campuses by census zone (the nearest 500 m cell), for the jobs
// heat map and its counts. zones: [x, y] cell centres. Returns zone -> jobs.
export function campusZones(zones, state) {
  const out = new Map();
  for (const c of openCampuses(state)) {
    let best = -1,
      d = Infinity;
    zones.forEach(([x, y], i) => {
      const e = (x - c.p[0]) ** 2 + (y - c.p[1]) ** 2;
      if (e < d) ((d = e), (best = i));
    });
    if (best >= 0) out.set(best, (out.get(best) || 0) + c.jobs);
  }
  return out;
}
// Census jobs per zone plus the open campuses' jobs.
export function jobsWithCampuses(data, state) {
  const add = campusZones(data.zones, state);
  if (!add.size) return data.work;
  const out = Array.from(data.work);
  for (const [i, n] of add) out[i] += n;
  return out;
}

// Room near p from campuses won (for the area row).
export const campusesNear = (g, p) =>
  (g?.campuses || []).filter((c) => Math.hypot(c.p[0] - p[0], c.p[1] - p[1]) < market.reach);

export { wonAt };
