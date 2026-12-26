// How rail track is built along a line, stretch by stretch. One line may run
// at ground level, climb onto a viaduct and drop into a tunnel. Where track
// goes from ground or a viaduct into a tunnel it needs a portal: a ramp, a
// retained cut and the tunnel mouth. Pure, with no imports, so the engine,
// the line editor and tests all read it.

// Track level in metres, relative to the street.
export const levels = { surface: 0, elevated: 8, cut: -10, deep: -28, road: 0 };
export const names = {
  surface: "Ground level",
  elevated: "Elevated",
  cut: "Cut & cover",
  deep: "Deep tunnel",
  road: "Street",
};
export const below = (k) => k === "cut" || k === "deep";

// Construction of leg i (station i to station i + 1). Buses and BRT run on
// roads; rail legs keep their own kind, or the line's.
export const kindAt = (r, i) =>
  r.mode < 2 ? "road" : r.kinds?.[i] || r.method || "surface";
const legCount = (r) => Math.max(0, (r.points?.length || 0) - 1);
export const kindsOf = (r) =>
  Array.from({ length: legCount(r) }, (_, i) => kindAt(r, i));

// Key by the two stations, so reversing or extending does not move a
// height or motorway distance onto another stretch.
const designKey = (a,b) => [a.slice(0,2).join(),b.slice(0,2).join()].sort().join("|");
export function putDesign(line, a, b, value) {
  (line.design ??= {})[designKey(a,b)] = value;
}
export const designAt = (line, i) => line.design?.[designKey(line.points[i],line.points[i+1])];
export const rangeOf = {surface:[0,0],elevated:[4,40],cut:[-16,-4],deep:[-60,-17]};
export function heightAt(line, i) {
  const k = kindAt(line,i), spec = designAt(line,i);
  return spec?.kind === k && Number.isFinite(spec.height) ? spec.height : levels[k];
}
// Portal and ramp structures, $M, where track changes level at a station.
// Deep tunnels need a long ramp and a boring launch box; leaving a viaduct
// for a tunnel needs the ramp down as well as the portal.
// High-wage Europe prices, as for track (engine.mjs).
const costs = {
  "surface|cut": 9,
  "surface|deep": 22,
  "elevated|cut": 14,
  "elevated|deep": 28,
  "cut|deep": 12,
  "surface|elevated": 4,
};
// Heavier, longer structures for regional and high-speed trains.
const scale = [0, 0, 1, 1.3, 1.6];
export function portalCost(a, b, mode) {
  if (mode < 2 || a === b) return 0;
  const c = costs[a + "|" + b] ?? costs[b + "|" + a] ?? 0;
  return c * (scale[mode] ?? 1);
}
// Every change of level along a route: at stop i, from the leg before to the
// leg after. portal is true where track enters or leaves a tunnel.
export function changes(r) {
  const out = [];
  if (r.mode < 2) return out;
  for (let i = 1; i < legCount(r); i++) {
    const a = kindAt(r, i - 1),
      b = kindAt(r, i);
    if (a !== b || heightAt(r,i-1) !== heightAt(r,i))
      out.push({
        at: i,
        from: a,
        to: b,
        portal: below(a) !== below(b),
        cost: portalCost(a, b, r.mode),
      });
  }
  return out;
}

// Ramps: where track changes level at a station it climbs or drops at its
// trains' steepest grade (terrain.mjs grades), outside the platform, in the
// stretch built nearer the street; a station is built at the level of the
// deepest or highest track it serves. From +8 m on a viaduct to a deep
// station at -28 m a regional train needs 1.4 km (Logan, Dec 23 2026: "There
// is no way a train is able to handle that"). km(i): length of leg i in km.
// [{ at, need, have, ok, leg }] in metres; leg is the stretch the ramp is in.
export const rampGrades = [0, 0, 0.05, 0.025, 0.035];
export const platformRoom = 100;
export function ramps(r, km) {
  const out = [];
  for (const c of changes(r)) {
    const a = heightAt(r,c.at-1),
      b = heightAt(r,c.at),
      // The ramp lies in the stretch nearer the street.
      leg = Math.abs(a) <= Math.abs(b) ? c.at - 1 : c.at,
      need = Math.abs(a - b) / rampGrades[r.mode],
      have = km(leg) * 1000 - platformRoom;
    out.push({ at: c.at, need: Math.round(need), have: Math.round(have), ok: have >= need, leg, from: c.from, to: c.to });
  }
  // Two ramps sharing a short leg cannot each use its entire length.
  for (let i = 1; i < out.length; i++) {
    const a = out[i-1], b = out[i];
    if (a.leg === b.leg && a.need + b.need > a.have) a.ok = b.ok = false;
  }
  return out;
}

// Keeps a line's kinds tidy: none on roads, one entry per leg, and none at
// all when every leg is built the same way (then method says it).
export function tidy(r) {
  if (r.mode < 2) {
    delete r.kinds;
    return r;
  }
  const k = kindsOf(r);
  if (k.length && k.every((v) => v === k[0])) {
    r.method = k[0];
    delete r.kinds;
  } else if (k.length) r.kinds = k;
  return r;
}

// The kinds on a line, in plain words, most track first.
export function summary(r, km = () => 1) {
  const by = new Map();
  kindsOf(r).forEach((k, i) => by.set(k, (by.get(k) || 0) + km(i)));
  return [...by].sort((a, b) => b[1] - a[1]).map(([k]) => k);
}
