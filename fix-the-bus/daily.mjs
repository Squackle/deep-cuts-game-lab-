// Daily puzzle: everyone gets the same city and bus count on the same date.
// Day #1 is 2027-01-01, counted in US Central time so the puzzle turns over
// at midnight for most US players. No imports.

export const START = Date.UTC(2027, 0, 1);
const DAY = 86400000;

// Calendar date "YYYY-MM-DD" in America/Chicago for a moment.
export function centralDate(now = Date.now()) {
  const f = new Intl.DateTimeFormat("en-CA", {timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit"});
  return f.format(new Date(now));
}

export function dayNumber(now = Date.now()) {
  const [y, m, d] = centralDate(now).split("-").map(Number);
  return Math.floor((Date.UTC(y, m - 1, d) - START) / DAY) + 1;
}

export function dateOf(n) {
  return new Date(START + (n - 1) * DAY).toISOString().slice(0, 10);
}

// Small seeded generator (mulberry32) keyed by text.
export function rng(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a; t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Cities come from data/index.json: {v:1, cities:[{id, file, city, state, ...}]}
// or a plain array of those. Each round of len days visits every city once,
// in an order shuffled per round.
export function listOf(index) {
  const list = Array.isArray(index) ? index : (index?.cities || []);
  return list.filter(c => c && c.id).slice().sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function puzzle(index, n) {
  const list = listOf(index);
  if (!list.length) return null;
  const day = Math.max(1, n | 0), round = Math.floor((day - 1) / list.length), slot = (day - 1) % list.length;
  const order = list.map((c, i) => i), r = rng("fix-the-bus-round-" + round);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const city = list[order[slot]];
  const pick = rng("fix-the-bus-day-" + day);
  return {day, date: dateOf(day), city, buses: busesFor(city, pick())};
}

// Bigger cities get more buses: 8 to 20, nudged ±2 by the day's seed.
export function busesFor(city, roll = 0.5) {
  const homes = +city.homes || 0;
  const base = homes ? Math.round(6 + Math.sqrt(homes / 1000) * 0.9) : 12;
  return Math.max(8, Math.min(20, base + Math.round(roll * 4) - 2));
}
