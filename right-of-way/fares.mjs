// Fare types for each line. Pure: no imports and no DOM, so the engine, the
// worker, the vehicle scaler and the Money tab all read the same rules.
//
// flat: one price per ride (line.fare).
// km:   line.fare to board, plus line.perKm for each km ridden on the line.
// zone: line.fare to board, plus line.perZone for each zone line crossed.
//       Zones are 6 km rings around downtown Austin and downtown San Antonio,
//       numbered 1 in the middle; a ride pays for every ring edge it crosses.
// Any type can give an off-peak discount (line.offPeak, a share off). About a
// third of rides are off peak; a discount brings more of them and moves some
// peak riders to quieter hours, which frees room on full peak vehicles.
// Lines from older saves have none of these fields and ride as flat fares.

import { area } from "./area.mjs";
export const kinds = ["flat", "km", "zone"];
export const zone = {
  width: 6000,
  centers: area
    ? area.downtowns.map((d) => d.p)
    : [
        [-10, -300],
        [-72200, 93500],
      ],
};
// Starting rate per km and per zone (Bus, BRT, Light rail, Regional, High
// speed), one tap on − or + of each, and the most either can be.
export const perKm = [0.1, 0.1, 0.12, 0.1, 0.15];
export const perZone = [0.5, 0.5, 0.75, 0.5, 0.75];
export const kmStep = 0.01;
export const zoneStep = 0.25;
export const maxRate = 25;
// share: rides off peak with no discount. shift: share of peak riders who move
// off peak per 100% off. steps: the discounts on offer.
export const offPeak = { share: 0.35, shift: 0.4, steps: [0, 0.1, 0.25, 0.5] };

const round = (n) => Math.round(n * 100) / 100;
const clampRate = (n) => Math.min(maxRate, Math.max(0, round(n)));
export const kindOf = (l) => (kinds.includes(l?.fareKind) ? l.fareKind : "flat");
export const offOf = (l) => {
  const o = l?.offPeak;
  return Number.isFinite(o) && o > 0 ? Math.min(0.5, o) : 0;
};
export const rateOf = (l) => {
  const k = kindOf(l),
    mode = l?.mode ?? 0;
  if (k === "km")
    return Number.isFinite(l.perKm) && l.perKm >= 0 ? l.perKm : perKm[mode] ?? perKm[0];
  if (k === "zone")
    return Number.isFinite(l.perZone) && l.perZone >= 0
      ? l.perZone
      : perZone[mode] ?? perZone[0];
  return 0;
};
// The fields that make up a line's fare, to copy onto a draft or a test line.
export const fareOf = (l) => ({
  fareKind: kindOf(l),
  perKm: l?.perKm,
  perZone: l?.perZone,
  offPeak: offOf(l),
  ...(l?.pass ? { pass: l.pass } : {}),
});

// Zone number of a point: 1 within 6 km of either downtown, 2 to 12 km, …
export function zoneOf([x, y]) {
  let d = Infinity;
  for (const [cx, cy] of zone.centers) d = Math.min(d, Math.hypot(x - cx, y - cy));
  return Math.floor(d / zone.width) + 1;
}

// Share of rides off peak once the discount has moved some peak riders.
const offShare = (off) => offPeak.share + (1 - offPeak.share) * offPeak.shift * off;
// What the average rider pays against the full price.
export const mult = (l) => {
  const off = offOf(l);
  // Approximate a pass as its average effect across all boardings.
  // 40% receive a 25% commuter discount or 30% receive half-price study passes.
  const pass = l?.pass === "monthly" ? 0.9 : l?.pass === "student" ? 0.85 : 1;
  return pass * (off ? 1 - offShare(off) * off : 1);
};
// Room for more riders a day: vehicles fill at the peak, and riders moved off
// peak ride in seats that would run empty. 1 with no discount.
export const relief = (l) => {
  const off = offOf(l);
  return off ? (1 - offPeak.share) / (1 - offShare(off)) : 1;
};

// Dollars added on top of line.fare, counted from the first stop: a ride from
// stop a to stop b adds |ladder[b] − ladder[a]|. All zeros on a flat fare.
export function ladder(l) {
  const n = l.points?.length || 0,
    out = new Float64Array(n),
    k = kindOf(l);
  if (k === "flat" || n < 2) return out;
  const rate = rateOf(l);
  for (let i = 1; i < n; i++) {
    const leg = l.legs?.[i - 1]?.length >= 2 ? l.legs[i - 1] : [l.points[i - 1], l.points[i]];
    let add = 0;
    for (let j = 1; j < leg.length; j++) {
      const [ax, ay] = leg[j - 1],
        [bx, by] = leg[j],
        len = Math.hypot(bx - ax, by - ay);
      if (k === "km") add += len / 1000;
      else {
        // Look every km along the stretch, so a long straight one still
        // counts the rings it passes through.
        const n = Math.max(1, Math.ceil(len / 1000));
        let z = zoneOf(leg[j - 1]);
        for (let q = 1; q <= n; q++) {
          const next = zoneOf([ax + ((bx - ax) * q) / n, ay + ((by - ay) * q) / n]);
          add += Math.abs(next - z);
          z = next;
        }
      }
    }
    out[i] = out[i - 1] + add * rate;
  }
  return out;
}

// Everything the forecast needs to price rides on each line: m (off-peak
// average against full price), base (boarding price riders weigh and pay on
// average) and ladder (add-ons per stop, already times m).
export function prices(lines) {
  return lines.map((l) => {
    const m = mult(l),
      L = ladder(l);
    if (m !== 1) for (let i = 0; i < L.length; i++) L[i] *= m;
    return { m, base: (l.fare || 0) * m, ladder: L, flat: kindOf(l) === "flat" };
  });
}

// Price of one ride from stop a to stop b at full (peak) fare.
export function price(l, a, b) {
  const L = ladder(l);
  return round((l.fare || 0) + Math.abs((L[b] || 0) - (L[a] || 0)));
}

// Lowest and highest zone a line's stops sit in.
export function zoneSpan(l) {
  const z = (l.points || []).map(zoneOf);
  return z.length ? [Math.min(...z), Math.max(...z)] : [1, 1];
}

// Switching type: a distance or zone fare starts at half the flat fare to
// board, with the mode's usual rate on top. Back to flat keeps the fare.
export function setKind(l, k, step = 0.25) {
  if (!kinds.includes(k) || kindOf(l) === k) return l;
  if (kindOf(l) === "flat" && k !== "flat")
    l.fare = Math.max(0, Math.round((l.fare * 0.5) / step) * step);
  else if (k === "flat")
    // Back to one price: about what a typical ride paid.
    l.fare = Math.round((l.fare * 2) / step) * step;
  l.fareKind = k;
  if (k === "km" && !Number.isFinite(l.perKm)) l.perKm = perKm[l.mode] ?? perKm[0];
  if (k === "zone" && !Number.isFinite(l.perZone)) l.perZone = perZone[l.mode] ?? perZone[0];
  return l;
}

// One tap on the rate's − or +.
export function stepRate(l, dir) {
  const k = kindOf(l);
  if (k === "flat") return 0;
  const step = k === "km" ? kmStep : zoneStep,
    v = rateOf(l),
    on = Math.round(v / step) * step,
    next = dir > 0 ? (on > v + 1e-9 ? on : on + step) : on < v - 1e-9 ? on : on - step;
  return clampRate(next);
}
export const setRate = (l, v) => {
  const k = kindOf(l);
  if (k === "km") l.perKm = clampRate(v);
  if (k === "zone") l.perZone = clampRate(v);
  return l;
};

// The next off-peak discount on the list, round to none.
export function nextOff(l) {
  const s = offPeak.steps,
    i = s.findIndex((v) => Math.abs(v - offOf(l)) < 1e-9);
  return s[(i + 1) % s.length];
}

// What a fare test varies: the flat fare, or the distance or zone rate.
const rateTrials = {
  km: [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5],
  zone: [0, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4],
};
export function knob(l) {
  const k = kindOf(l);
  if (k === "flat") return null;
  const v = clampRate(rateOf(l));
  return {
    key: k === "km" ? "perKm" : "perZone",
    value: v,
    unit: k === "km" ? "/km" : "/zone",
    trials: [...new Set([...rateTrials[k], v])].sort((a, b) => a - b),
  };
}

// Old saves: every line gets a type (flat) and no off-peak discount.
export function migrateKinds(s) {
  for (const l of s.lines || []) {
    if (!kinds.includes(l.fareKind)) l.fareKind = "flat";
    if (!Number.isFinite(l.offPeak) || l.offPeak < 0) l.offPeak = 0;
  }
  return s;
}
