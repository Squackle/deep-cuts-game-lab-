// Goals and pacing: ridership that builds up after opening, city milestones,
// rotating short challenges and the three-step first-visit coach.
// Pure state logic, no DOM, so node tests and a forecast worker can share it.
import { coversFares, fareGate } from "./economy.mjs";
import { region } from "./region.mjs";
import { area, homePoint } from "./area.mjs";
import {
  crossed,
  gap,
  hubPlace,
  lake,
  austin,
  near,
  nearAirport,
  nextTown,
} from "./places.mjs";

// Share of a line's mature ridership it carries `age` months after opening.
// 40% on day one, ~87% after a year, ~97% after two. Lines from older saves
// (no `opened`) and unbuilt drafts count as mature.
export const ramp = (age) =>
  Number.isFinite(age) && age >= 0 ? 1 - 0.6 * Math.exp(-age / 8) : 1;
export const rampMonths = 30;

// Weekday ride milestones and their one-time grants in $M. 10k keeps the
// original $500M regional grant. Past 100k they earn a star and no grant:
// late goals to spend on, not more income.
export const milestones = [
  [1000, 15],
  [2500, 30],
  [5000, 60],
  [10000, 500],
  [25000, 120],
  [50000, 200],
  [100000, 300],
  [150000, 0],
  [250000, 0],
  [400000, 0],
];
// Only grants wait for fares to cover the US average share of running costs (17%).
export const held = ([n, reward], r) =>
  n >= fareGate && reward > 0 && !coversFares(r);
export const short = (n) =>
  n >= 1e6
    ? +(n / 1e6).toFixed(n % 1e6 ? 1 : 0) + "M"
    : n >= 1000
      ? +(n / 1000).toFixed(n % 1000 ? 1 : 0) + "k"
      : String(Math.round(n));
const km = (m) =>
  m < 1000 ? Math.round(m / 50) * 50 + " m" : +(m / 1000).toFixed(1) + " km";
const airRiders = (r, code) =>
  (r.airports || []).find((a) => a.code === code)?.riders || 0;
// The jobs goal counts jobs within this many minutes on foot and the network.
export const jobMinutes = 30;

// Late goals: big projects that earn a star, no money, so a rich network has
// something worth spending on. They show from year 10 or 50k rides.
const sa = [-72200, 93500];
// A drawn area (area.mjs): its two-city pair and its busiest airport stand in
// for Austin to San Antonio and AUS / SAT; the UT and Domain stops and the
// Colorado River are Austin's alone.
const townAt = (name) => {
  const t = region.towns.find((v) => v[0] === name);
  return t ? [t[1], t[2]] : null;
};
const pairEnds = area?.pairs?.[0] ? area.pairs[0].map(townAt) : null;
const linkEnds = area ? (pairEnds?.every(Boolean) ? pairEnds : null) : [austin, sa];
const flyGoal = area
  ? [...(area.airports || [])].sort((a, b) => b.enplaned - a.enplaned).slice(0, 1).map((a) => [a.code, 2000])
  : [["AUS", 2000], ["SAT", 1000]];
const railStop = (s, p, d) =>
  s.lines.some(
    (l) =>
      l.mode >= 2 &&
      l.points.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) <= d),
  );
// Towns of 25,000 or more people in the 13 metro counties.
export const bigTowns = region.towns
  .filter((t) => t[3] >= 25000)
  .map(([name, x, y]) => ({ name, p: [x, y] }));
const townsServed = (s) =>
  bigTowns.filter((t) => gap(s, t.p) <= near.served).length;
const networkKm = (r) => (r.stats || []).reduce((a, t) => a + (t.km || 0), 0);
export const lateGoals = [
  {
    id: "link",
    text: area ? "Rail from " + (area.pairs?.[0] || []).join(" to ") : "Rail from Austin to San Antonio",
    done: (s) =>
      s.lines.some(
        (l) =>
          l.mode >= 2 &&
          linkEnds.every((p) =>
            l.points.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) <= 3000),
          ),
      ),
    where: () => linkEnds[1],
  },
  {
    id: "towns",
    text: "A stop in every town of 25k+",
    done: (s) => townsServed(s) >= bigTowns.length,
    progress: (s) => townsServed(s) + "/" + bigTowns.length,
  },
  {
    id: "fly",
    text: area ? flyGoal.map(([c, n]) => short(n) + " riders to ✈ " + c).join(" and ") : "2k riders to ✈ AUS and 1k to ✈ SAT",
    done: (s, r) => flyGoal.every(([c, n]) => airRiders(r, c) >= n),
    progress: (s, r) => flyGoal.map(([c]) => short(airRiders(r, c))).join(" · "),
  },
  {
    id: "km",
    text: "1,000 km of lines",
    done: (s, r) => networkKm(r) >= 1000,
    progress: (s, r) => Math.round(networkKm(r)) + "/1,000 km",
  },
  {
    id: "rail",
    text: area ? "Rail within 1 km of Downtown" : "Rail within 1 km of Downtown, UT and the Domain",
    done: (s) =>
      (area ? [homePoint()] : [austin, [500, -2050], [2300, -14900]]).every((p) => railStop(s, p, 1000)),
  },
].filter((g) => (g.id !== "link" || linkEnds) && (g.id !== "fly" || flyGoal.length));
export const lateOpen = (s) =>
  !s.sandbox &&
  !s.daily &&
  (s.month >= 120 || (s.reached || []).includes(50000));

export function nextMilestone(s) {
  return milestones.find(([n]) => !(s.reached || []).includes(n)) || null;
}

const shared = (lines) =>
  lines.some((a, i) =>
    lines
      .slice(i + 1)
      .some((b) =>
        a.points.some((p) =>
          b.points.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1),
        ),
      ),
  );
const openSites = (s) => s.sites.filter((v) => v.phase === "open").length;

// Short challenges, issued in rotation once the first line opens. They stay
// open until done; finishing fast pays a speed bonus (speedBonus). `text` stays short: it sits in a chip on the map.
// Optional: fits(s, r) (skip when false), setup(s, r) (fields saved on the
// goal), progress(s, r, g) (a few characters for the chip) and where(g) (the
// map spot a tap on the chip shows). Place goals name real places.
export const challenges = [
  {
    id: "grow",
    setup: (s, r) => ({
      target: Math.max(1500, Math.ceil((r.rides * 1.5) / 500) * 500),
    }),
    text: (g) => "Reach " + g.target.toLocaleString("en-US") + " rides",
    done: (s, r, g) => r.rides >= g.target,
    progress: (s, r, g) => short(r.rides) + "/" + short(g.target),
  },
  {
    id: "hub",
    text: () => "Two lines share a station",
    done: (s) => shared(s.lines),
  },
  {
    id: "cover",
    text: () => "Fares cover running costs",
    done: (s, r) => s.lines.length > 0 && r.farebox >= r.ops,
  },
  {
    id: "expand",
    text: () => "Unlock a new district",
    // Simple mode opens every district from the start (modes.mjs).
    fits: (s) => s.mode !== "simple",
    done: (s, r, g) => s.owned.length > g.base.owned,
  },
  {
    id: "line",
    text: () => "Open another line",
    done: (s, r, g) => s.lines.length > g.base.lines,
  },
  {
    id: "develop",
    text: () => "Open a development by a stop",
    done: (s, r, g) => openSites(s) > g.base.sites,
  },
  // A stop on an open line near a named place close to the network.
  {
    id: "town",
    fits: (s) => !!nextTown(s),
    setup: (s) => ({ place: nextTown(s) }),
    text: (g) => "Reach " + g.place.name,
    done: (s, r, g) => gap(s, g.place.p) <= near.served,
    progress: (s, r, g) => km(Math.max(0, gap(s, g.place.p) - near.served)),
    where: (g) => g.place.p,
  },
  // Riders to and from the nearest passenger airport.
  {
    id: "air",
    fits: (s, r) => !!r.airports && !!nearAirport(s),
    setup: (s, r) => {
      const { code, terminal: p } = nearAirport(s),
        now = airRiders(r, code);
      return {
        code,
        p,
        target: Math.max(300, Math.ceil((now * 1.5) / 100) * 100),
      };
    },
    text: (g) => short(g.target) + " riders to ✈ " + g.code,
    done: (s, r, g) => airRiders(r, g.code) >= g.target,
    progress: (s, r, g) => short(airRiders(r, g.code)) + "/" + short(g.target),
    where: (g) => g.p,
  },
  // A line over the Colorado in Austin.
  {
    id: "river",
    fits: (s) => !area && gap(s, austin) <= near.river,
    text: () => "Cross the Colorado River",
    done: (s) => crossed(s),
    where: () => lake,
  },
  // Jobs within 30 minutes of the network's busiest place. game.mjs measures
  // r.jobsReach = {name, p, jobs} from reachFrom(s) before checking goals.
  {
    id: "jobs",
    fits: (s, r) => r.jobsReach?.jobs > 0,
    setup: (s, r) => ({
      place: { name: r.jobsReach.name, p: r.jobsReach.p },
      target: Math.ceil((r.jobsReach.jobs * 1.2) / 5000) * 5000,
    }),
    text: (g) =>
      g.place.name +
      " · " +
      short(g.target) +
      " jobs in " +
      jobMinutes +
      " min",
    done: (s, r, g) => jobsFor(r, g) >= g.target,
    progress: (s, r, g) => short(jobsFor(r, g)) + "/" + short(g.target),
    where: (g) => g.place.p,
  },
];
const jobsFor = (r, g) =>
  r.jobsReach?.name === g.place.name ? r.jobsReach.jobs : 0;
const byId = Object.fromEntries(challenges.map((c) => [c.id, c]));
// Issue order. Saves from before place goals have no id on their goal; they
// map n onto the first six, the old order.
export const rotation = [
  "grow",
  "town",
  "hub",
  "air",
  "cover",
  "river",
  "expand",
  "jobs",
  "line",
  "develop",
];
const legacy = ["grow", "hub", "cover", "expand", "line", "develop"];
export const challengeAt = (n) => byId[rotation[n % rotation.length]];
export const challengeOf = (g) =>
  byId[g.id] || byId[legacy[g.n % legacy.length]];
// Where the jobs goal measures from: the active goal's place, else the place
// a new one would use. null when no jobs count is needed this month.
export function reachFrom(s) {
  const g = s.goal;
  if (g && !g.over) return g.id === "jobs" ? g.place : null;
  return hubPlace(s);
}
export const challengeReward = (i) => 20 + 5 * Math.min(6, Math.floor(i / 6));

// Goals never run out. Finishing fast adds up to half the reward again; the
// extra shrinks each month from issue and is gone after bonusMonths. Goals
// from saves without a start month get none.
export const bonusMonths = 12;
export const speedBonus = (g, month) =>
  g && !g.over && Number.isFinite(g.start) && g.reward > 0
    ? Math.round(
        g.reward * 0.5 * Math.max(0, 1 - (month - g.start) / bonusMonths),
      )
    : 0;

export function describe(g) {
  return challengeOf(g).text(g);
}
// A few characters of progress for the chip, or "".
export function progress(s, r, g) {
  return (r && challengeOf(g).progress?.(s, r, g)) || "";
}
export function where(g) {
  return challengeOf(g).where?.(g) || null;
}

// Advance milestones and challenges. Mutates `s` (cash, reached, goal) and
// returns events for the UI: {type: "milestone"|"late"|"won"|"new", ...}.
// Older saves can hold a goal marked "missed"; it is replaced next month.
export function checkGoals(s, r) {
  const events = [];
  s.reached ??= s.bonus ? [10000] : [];
  for (const [n, reward] of milestones)
    if (r.rides >= n && !s.reached.includes(n) && !held([n, reward], r)) {
      s.reached.push(n);
      s.cash += reward;
      if (n === 10000) s.bonus = true;
      events.push({ type: "milestone", rides: n, reward });
    }
  if (lateOpen(s)) {
    s.late ??= [];
    for (const v of lateGoals)
      if (!s.late.includes(v.id) && v.done(s, r)) {
        s.late.push(v.id);
        events.push({ type: "late", text: v.text });
      }
  }
  if (!s.lines.length && !s.goal) return events;
  const g = s.goal;
  if (g && !g.over) {
    const c = challengeOf(g);
    if (c.done(s, r, g)) {
      const bonus = speedBonus(g, s.month);
      g.over = "won";
      g.closed = s.month;
      g.bonus = bonus;
      s.cash += g.reward + bonus;
      s.wins = (s.wins || 0) + 1;
      events.push({ type: "won", text: describe(g), reward: g.reward, bonus });
    }
  }
  // A finished challenge stays on screen until the next month ticks over.
  if (!g || (g.over && s.month > g.closed)) {
    let n = g ? g.n + 1 : 0;
    // Skip challenges that are already met so a new one is never free, and
    // place goals with no place close enough.
    for (let k = 0; k < rotation.length; k++, n++) {
      const c = challengeAt(n);
      if (c.fits && !c.fits(s, r)) continue;
      const next = issue(s, r, n);
      if (!c.done(s, r, next)) {
        s.goal = next;
        events.push({ type: "new", text: describe(next) });
        break;
      }
    }
  }
  return events;
}
function issue(s, r, n) {
  const c = challengeAt(n);
  const g = {
    n,
    id: c.id,
    start: s.month,
    reward: challengeReward(n),
    base: { owned: s.owned.length, lines: s.lines.length, sites: openSites(s) },
  };
  if (c.setup) Object.assign(g, c.setup(s, r));
  return g;
}

// First-visit coach: 4 steps, each done when the player has acted.
// ctx: {draft, playing}. A confirmed route is built over months or years, then
// put on a line.
const building = (s) => (s.works || []).length > 0;
export const coach = [
  {
    // A new city has no land yet: its first 5 tiles are free.
    text: "Open Expand and pick up to 5 free tiles",
    target: () => "tab2",
    done: (s) => s.owned.length > 0 || s.lines.length > 0 || building(s),
  },
  {
    text: "Tap near a street to plan 2 stations",
    target: () => "place",
    done: (s, c) => s.lines.length > 0 || building(s) || s.stations.length >= 2,
  },
  {
    text: "Tap Connect, then your stations in order",
    target: () => "connect",
    done: (s, c) =>
      s.lines.length > 0 || building(s) || c.draft.points.length >= 2,
  },
  {
    text: "Tap Build, confirm, then press play",
    target: (s) => (s.lines.length || building(s) ? "sp1" : "open"),
    // Done once time runs with a build under way, or has already run.
    done: (s, c) =>
      s.lines.length > 0 ||
      (s.works || []).some((w) => s.month > w.start) ||
      (building(s) && c.playing),
  },
  {
    text: (s) =>
      (s.works || []).some((w) => w.ready)
        ? "Built! Put it on a line in Lines"
        : "Building… keep time running",
    target: (s) => ((s.works || []).some((w) => w.ready) ? "use" : "sp1"),
    done: (s) => s.lines.length > 0,
  },
];
export function coachStep(s, ctx) {
  if (s.coached) return -1;
  const i = coach.findIndex((step) => !step.done(s, ctx));
  if (i < 0) s.coached = true;
  return i;
}
