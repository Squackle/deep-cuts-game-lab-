// Rush hour. A weekday's riders don't spread evenly over the day: most travel
// in a morning and an evening rush, and then mostly one way. Vehicles fill at
// the busiest hour, so that is where a line runs out of room. A squeeze puts a
// few riders off before then, riders who can't board drive instead, and packed
// vehicles take longer at every stop, so the line runs late. Worn fleets, and
// fleets worked past full, break down more. Pure: imports fares.mjs only, so
// the engine, the vehicle scaler and the map all read the same rules.
import { relief } from "./fares.mjs";

// The service day: 16 hours from 5:00.
export const day = { start: 5, hours: 16 };
// Share of a weekday's riders boarding in each hour from 5:00. The rush hours
// (6–9 and 15–19) carry 65% of them, as fares.mjs offPeak.share has it.
export const profile = [
  0.02, 0.07, 0.11, 0.095, 0.045, 0.035, 0.035, 0.04, 0.04, 0.045, 0.08, 0.1,
  0.11, 0.085, 0.05, 0.04,
];
export const rush = profile.map((_, h) => (h >= 1 && h <= 3) || (h >= 10 && h <= 13));
const peak = profile.reduce((a, v, h) => a + (rush[h] ? v : 0), 0);
// Share of rush riders travelling the busy way (into town in the morning, out
// in the evening); the rest of the day splits evenly.
export const tide = 0.65;
// Share of a line's boardings still on board along its busiest stretch.
export const stretch = 0.8;
// From 70% full some riders find it too tight and drive; at full, 10% do.
// A line packed past full every rush also loses riders all day, who don't
// try it at all: 30% of them at twice full or more.
export const squeeze = { from: 0.7, lose: 0.1, avoid: 0.3 };
// From 85% full, boarding slows: up to 0.3 minutes more at each stop when
// full, rising to twice that when riders are left on the platform. An
// average rider passes half the line's stops. Past full, riders also wait on
// the platform for later vehicles: half a gap per vehicle that leaves them
// behind, up to two. All of it counts as lateness.
export const slow = { from: 0.85, perStop: 0.3, most: 2 };
// Breakdowns a vehicle has a month when new (Bus, BRT, Light rail, Regional,
// High speed), $M each to clear and repair, how much more often worn fleets
// break down (×(1 + worn × wear)), and the minutes an average rider loses to
// each one in a month.
export const breakdowns = {
  rate: [0.05, 0.05, 0.03, 0.03, 0.02],
  repair: [0.02, 0.025, 0.07, 0.12, 0.3],
  worn: 3,
  late: 0.04,
};
// Freight on a line's own old corridor (corridors.mjs) runs at night and
// takes the last hours of the service day. Riders who would have come home
// then don't ride out in the morning either, so a lost hour's riders count
// twice.
export const night = { hours: 1, lost: 2 };
// One day on the map passes in this many seconds of the moving clock.
export const visual = 48;

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// Each hour's share of the line's riders. An off-peak discount moves some
// rush riders to quieter hours (fares.mjs).
// cut: hours at the end of the day with no trains (freight's).
export function shares(l, cut = 0) {
  const r = relief(l);
  let sh = profile;
  if (r !== 1) {
    const busy = peak / r,
      calm = (1 - busy) / (1 - peak);
    sh = profile.map((v, h) => (rush[h] ? v / r : v * calm));
  }
  if (!cut) return sh;
  const end = sh.length - cut,
    gone = sh.slice(end).reduce((a, v) => a + v, 0),
    keep = Math.max(0, 1 - gone * (night.lost - 1));
  return sh.map((v, h) => (h >= end ? 0 : v * keep));
}
// Hours a line runs: the service day less any freight hours.
export const served = (cut = 0) => day.hours - cut;
// Riders a line can take each hour each way: seats per vehicle (engine.mjs
// modes) × departures an hour.
export const room = (seats, minutes) => (seats * 60) / minutes;
// Riders a day at which the busiest hour is just full: what the Lines and
// Stations tabs call 100% full.
export function full(l, seats, minutes, cut = 0) {
  const sh = shares(l, cut);
  let top = 0;
  sh.forEach((v, h) => (top = Math.max(top, v * (rush[h] ? tide : 0.5))));
  return Math.round(room(seats, minutes) / (stretch * top));
}

// A day on line l at `minutes` between departures when `want` riders a day
// would come with room for all. Returns riders carried, how full the busy way
// is each hour (1 = full), the busiest hour and the average minutes late.
export function crowd(l, seats, minutes, want, cut = 0) {
  const sh = shares(l, cut),
    cap = room(seats, minutes);
  if (cap) {
    let peakFill = 0;
    sh.forEach((v, h) => (peakFill = Math.max(peakFill, (want * v * (rush[h] ? tide : 0.5) * stretch) / cap)));
    want *= 1 - squeeze.avoid * clamp(peakFill - 1, 0, 1);
  }
  const stops = Math.max(1, (l.points?.length || 2) - 1) / 2,
    fill = new Array(sh.length);
  let rides = 0,
    late = 0,
    wait = 0,
    top = 0;
  for (let h = 0; h < sh.length; h++) {
    const n = want * sh[h],
      busy = rush[h] ? tide : 0.5;
    let carried = 0;
    for (const way of [busy, 1 - busy]) {
      const part = n * way,
        f = cap ? (part * stretch) / cap : 0,
        tight = squeeze.lose * clamp((Math.min(1, f) - squeeze.from) / (1 - squeeze.from), 0, 1);
      const on = part * Math.min(1, f ? 1 / f : 1) * (1 - tight);
      // Past full, riders who do get on first watched one or more vehicles
      // leave without them.
      if (f > 1) wait += on * minutes * Math.min(slow.most, f - 1) * 0.5;
      carried += on;
    }
    const f = cap ? (n * busy * stretch) / cap : 0;
    fill[h] = Math.round(f * 100) / 100;
    top = Math.max(top, f);
    late += carried * slow.perStop * stops * clamp((f - slow.from) / (1 - slow.from), 0, slow.most);
    rides += carried;
  }
  return { rides, fill, top, late: rides ? (late + wait) / rides : 0 };
}

// Breakdowns a month for a fleet in this condition (1 = like new) and this
// busiest-hour fill, and what they cost to clear ($M).
export function breaks(mode, fleet, condition = 1, top = 0) {
  const n =
    fleet *
    (breakdowns.rate[mode] ?? 0.05) *
    (1 + breakdowns.worn * (1 - condition)) *
    (1 + Math.max(0, top - 0.9));
  return { n, cost: n * (breakdowns.repair[mode] ?? 0.02), late: n * breakdowns.late };
}

// Once a month: each line carries half of last month's lateness into the
// next, so its timetable slows when it runs packed and recovers when it
// doesn't. Lines with no lateness drop the field (old saves never had it).
export function update(state, results) {
  state.lines.forEach((l, i) => {
    const t = results?.stats?.[i];
    if (!t) return;
    const v = Math.round((0.5 * (l.late || 0) + 0.5 * (t.late || 0)) * 100) / 100;
    if (v >= 0.05) l.late = v;
    else delete l.late;
  });
}

// Time of day on the map's moving clock: hour index into profile (0 = 5:00)
// and minutes since midnight.
export function hourOf(clock) {
  const f = (((clock / visual) % 1) + 1) % 1,
    minutes = day.start * 60 + f * day.hours * 60;
  return { h: Math.min(day.hours - 1, Math.floor(f * day.hours)), minutes, day: Math.floor(clock / visual) };
}
export const clockText = (minutes) =>
  Math.floor(minutes / 60) + ":" + String(Math.floor(minutes % 60)).padStart(2, "0");
// Riders on the map at this hour against the day's average.
export const busyness = (h) => profile[h] * day.hours;

// The odd breakdown on the map: a small deterministic draw per line and map
// day. Returns [vehicle, start, length] in moving-clock seconds, or null.
export function stall(line, dayNo, fleet, perMonth) {
  if (!perMonth || !fleet) return null;
  const r = (k) => {
    const x = Math.sin((line + 1) * 12.9898 + dayNo * 78.233 + k * 37.719) * 43758.5453;
    return x - Math.floor(x);
  };
  if (r(0) > Math.min(0.5, perMonth / 4)) return null;
  return [Math.floor(r(1) * fleet), dayNo * visual + (0.1 + 0.7 * r(2)) * visual, 3];
}
// How far behind its timetable a stalled vehicle is at clock t: it stops for
// `len`, then catches up over three times as long.
export function behind([, start, len], t) {
  if (t <= start) return 0;
  if (t <= start + len) return t - start;
  return Math.max(0, len - (t - start - len) / 3);
}
