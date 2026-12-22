// Daily map: one shared start a day (Central time). Everyone gets the same
// town, the same four districts and the same cash, plays ten game years, and
// is scored by what the agency is worth at the end: cash − debt + property.
// Doing nothing scores the starting cash, so a good network beats it.
// Pure helpers, so node tests can run them without a page.
import { inside } from "./engine.mjs";
import { region } from "./region.mjs";
import { isDay, number, shift } from "./days.mjs";
export * from "./days.mjs";

export const dailyKey = "right-of-way.daily.1";
export const statsKey = "right-of-way.daily.stats.1";
export const playerKey = "right-of-way.player";
export const months = 120;
// Starting cash ($M), picked per day.
export const purses = [600, 850, 1200];
// Small seeded generator, so a day always gives the same map.
function seeded(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The four 4 km districts around a point that sit on the map.
export function districtsAt([x, y]) {
  const cx = Math.round(x / 4000),
    cy = Math.round(y / 4000);
  return [
    [cx - 1, cy - 1],
    [cx, cy - 1],
    [cx - 1, cy],
    [cx, cy],
  ]
    .filter(([a, b]) => inside([a * 4000 + 2000, b * 4000 + 2000]))
    .map(([a, b]) => a + "," + b);
}

// Towns big enough to start in, with all four districts on the map.
export const starts = region.towns
  .filter(([, x, y, people]) => people >= 15000 && districtsAt([x, y]).length === 4)
  .map(([name, x, y]) => ({ name, p: [x, y] }));

// Each run through the list is shuffled once, so no town repeats until all
// have had a day.
export function setup(day) {
  const n = Math.max(1, number(day)),
    round = Math.floor((n - 1) / starts.length),
    order = starts.map((_, i) => i),
    rand = seeded("row-order-" + round);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const place = starts[order[(n - 1) % starts.length]],
    cash = purses[Math.floor(seeded("row-cash-" + day)() * purses.length)];
  return {
    day,
    n,
    place: place.name,
    p: place.p,
    cash,
    owned: districtsAt(place.p),
  };
}

export function dailyState(day, practice = false) {
  const m = setup(day);
  return {
    cash: m.cash,
    owned: m.owned,
    lines: [],
    sites: [],
    drawings: [],
    month: 0,
    bonus: false,
    daily: {
      day,
      n: m.n,
      place: m.place,
      p: m.p,
      start: m.cash,
      end: months,
      ...(practice ? { practice: true } : {}),
    },
  };
}

// What the agency is worth ($M): cash less debt, plus what its property
// would sell for. `worth` is the total sale value of its sites.
export const value = (s, worth = 0) =>
  Math.round((s.cash - (s.debt || 0) + worth) * 10) / 10;
export const left = (s) => Math.max(0, (s.daily?.end ?? months) - s.month);
export const over = (s) => !!s.daily && s.month >= s.daily.end;

// Results on this device: {days: {"YYYY-MM-DD": [score, rides, lines]}}.
// The first finished run of a day counts; practice runs never do.
export function readStats(storage) {
  try {
    const x = JSON.parse(storage?.getItem(statsKey) || "null");
    if (x && x.days && typeof x.days === "object") return x;
  } catch {}
  return { days: {} };
}
export function recordResult(storage, day, { score, rides = 0, lines = 0 }) {
  const stats = readStats(storage);
  if (!isDay(day) || !Number.isFinite(score) || stats.days[day]) return stats;
  stats.days[day] = [score, Math.round(rides), lines | 0];
  const days = Object.keys(stats.days).sort();
  for (const old of days.slice(0, Math.max(0, days.length - 400)))
    delete stats.days[old];
  try {
    storage?.setItem(statsKey, JSON.stringify(stats));
  } catch {}
  return stats;
}
// Played, best and streak (days in a row up to today or yesterday).
export function summarize(stats, day) {
  const days = Object.keys(stats.days).filter(isDay).sort();
  let best = null,
    run = 0,
    top = 0,
    prev = "";
  for (const d of days) {
    const [score] = stats.days[d];
    if (best == null || score > best) best = score;
    run = prev && shift(prev, 1) === d ? run + 1 : 1;
    top = Math.max(top, run);
    prev = d;
  }
  const last = days[days.length - 1];
  const streak = last && (last === day || shift(last, 1) === day) ? run : 0;
  return { played: days.length, best, streak, top, today: stats.days[day] || null };
}

// Whole millions with commas: "$1,234M", "−$12M".
export const millions = (n) =>
  (n < 0 ? "−" : "") +
  "$" +
  Math.round(Math.abs(n)).toLocaleString("en-US") +
  "M";
export const compact = (n) =>
  n >= 1e6
    ? +(n / 1e6).toFixed(1) + "M"
    : n >= 1000
      ? +(n / 1000).toFixed(1) + "k"
      : String(Math.round(n));

// Spoiler-free share text: number and town, score, rides and lines, link.
export function shareText({ n, place, start, score, rides, lines, host }) {
  const gain = score - start;
  return [
    "Right of Way daily #" + n + " · " + place,
    "💰 " + millions(score) + " (" + (gain >= 0 ? "+" : "") + millions(gain) + ")",
    "🚆 " + compact(rides) + " rides · " + lines + (lines === 1 ? " line" : " lines"),
    (host || "deep-cuts-game-lab.pages.dev") + "/right-of-way/?daily",
  ].join("\n");
}

// A random id for this browser, used only to keep one score per day.
export function playerId(storage) {
  let id = "";
  try {
    id = storage?.getItem(playerKey) || "";
  } catch {}
  if (!/^[a-z0-9]{16}$/.test(id)) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
      "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36],
    ).join("");
    try {
      storage?.setItem(playerKey, id);
    } catch {}
  }
  return id;
}
