// Save repair. A save is plain JSON the game wrote, but a crash mid-edit, an
// old bug or a hand-edited save can leave a route out of step with itself: a
// leg that doesn't end at its stations, one leg too many or too few, a point
// that isn't a number, a stop listed twice in a row. Drawing or forecasting
// such a route can fail or run away, so every route is checked on load and
// mended in place, keeping as much of the player's city as can be kept.
// Pure, so node tests can run it.

// Coordinates are metres from central Austin; the map spans a few hundred km.
const FAR = 1e6;
// More points than any drawn or traced leg needs.
const MOST = 20000;

const finite = (p) =>
  Array.isArray(p) &&
  p.length >= 2 &&
  Number.isFinite(p[0]) &&
  Number.isFinite(p[1]) &&
  Math.abs(p[0]) < FAR &&
  Math.abs(p[1]) < FAR;
const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1;
// A leg that runs from station a to station b through finite points.
const sound = (leg, a, b) =>
  Array.isArray(leg) &&
  leg.length >= 2 &&
  leg.length <= MOST &&
  leg.every(finite) &&
  near(leg[0], a) &&
  near(leg.at(-1), b);

// Points where a leg doubles straight back on itself within a short way, like
// a station 2 m off the track that a deleted stop left behind: the train
// would run out and back. They are dropped, as are repeats of a point.
export function unspike(leg) {
  if (!Array.isArray(leg) || leg.length < 3) return leg;
  const out = [leg[0]];
  for (let i = 1; i < leg.length; i++) {
    const p = leg[i],
      a = out.at(-1);
    if (Math.hypot(p[0] - a[0], p[1] - a[1]) < 0.5 && i < leg.length - 1) continue;
    out.push(p);
    // Each new point may expose a spike behind it.
    while (out.length >= 3) {
      const [x, y, z] = out.slice(-3),
        ax = x[0] - y[0],
        ay = x[1] - y[1],
        bx = z[0] - y[0],
        by = z[1] - y[1],
        la = Math.hypot(ax, ay),
        lb = Math.hypot(bx, by);
      const back = la && lb ? (ax * bx + ay * by) / (la * lb) : 1;
      if (!(back > 0.94 && Math.min(la, lb) < 60)) break;
      out.splice(-2, 1);
    }
  }
  // A leg ends where it ended.
  if (out.at(-1) !== leg.at(-1)) out.push(leg.at(-1));
  if (out.length < 2) return [leg[0], leg.at(-1)];
  return out.length === leg.length ? leg : out;
}

// Mends one route ({ points, legs, kinds, ... }) in place. Returns true when
// anything changed. Afterwards points are finite and no two in a row are the
// same stop, legs has one sound leg per gap (a straight one replaces any that
// can't be kept), and kinds, when present, has one entry per leg.
export function repairRoute(r) {
  if (!r || typeof r !== "object") return false;
  let changed = false;
  const points = Array.isArray(r.points) ? r.points : [];
  const legs =
    Array.isArray(r.legs) && r.legs.length === points.length - 1 ? r.legs : null;
  const kinds = Array.isArray(r.kinds) ? r.kinds : null;
  if (!Array.isArray(r.points) || (r.legs !== undefined && !legs && points.length))
    changed = true;
  const keep = [],
    outLegs = [],
    outKinds = [];
  // Track from the last kept stop up to point i, when the legs are usable.
  let carry = null,
    carryKind = null;
  points.forEach((p, i) => {
    const leg = legs?.[i - 1];
    if (!finite(p)) {
      changed = true;
      carry = null;
      return;
    }
    const pt = [p[0], p[1]];
    if (pt.length !== p.length) changed = true;
    if (!keep.length) {
      keep.push(pt);
      return;
    }
    const last = keep.at(-1);
    // Legs either side of a dropped stop join along their track.
    const along =
      carry && leg && sound(leg, points[i - 1], p)
        ? carry.concat(leg.slice(1))
        : !carry && leg && sound(leg, last, p)
          ? leg
          : null;
    if (near(last, pt)) {
      // The same stop twice in a row: drop the second, keep the track to it.
      changed = true;
      carry = along && along.length > 1 ? along : null;
      carryKind ??= kinds?.[i - 1];
      return;
    }
    if (legs && !along) changed = true;
    else if (carry) changed = true;
    let kept = along && along.length <= MOST ? along : [last, pt];
    const smooth = unspike(kept);
    if (smooth !== kept) ((changed = true), (kept = smooth));
    outLegs.push(kept);
    outKinds.push(carryKind ?? kinds?.[i - 1]);
    carry = null;
    carryKind = null;
    keep.push(pt);
  });
  if (keep.length !== points.length) changed = true;
  r.points = keep;
  if (legs || r.legs !== undefined || changed) r.legs = outLegs;
  if (kinds) {
    if (kinds.length !== outLegs.length || changed) {
      const k = outKinds.map((v) => (typeof v === "string" ? v : undefined));
      if (k.some((v) => v === undefined)) {
        const fill = k.find((v) => v) || r.method;
        for (let i = 0; i < k.length; i++) k[i] ??= fill;
      }
      if (kinds.length !== k.length || k.some((v, i) => v !== kinds[i]))
        changed = true;
      r.kinds = k;
    }
  }
  return changed;
}

// Mends a whole save in place: open lines, construction, the route being
// drawn and the station list. Lines left with fewer than 2 stops can't run, so
// they retire, as when their last station is deleted. Returns the number of
// things mended.
export function repairSave(s) {
  let fixed = 0;
  if (!s || typeof s !== "object") return 0;
  if (!Array.isArray(s.lines)) ((s.lines = []), fixed++);
  s.lines = s.lines.filter((l) => {
    if (!l || typeof l !== "object") return (fixed++, false);
    if (repairRoute(l)) fixed++;
    if (l.points.length < 2) return (fixed++, false);
    if (!Number.isFinite(l.fare) || l.fare < 0) ((l.fare = 0), fixed++);
    if (l.every !== undefined && !(Number.isFinite(l.every) && l.every > 0))
      (delete l.every, fixed++);
    if (l.late !== undefined && !(Number.isFinite(l.late) && l.late >= 0))
      (delete l.late, fixed++);
    return true;
  });
  if (Array.isArray(s.works))
    s.works = s.works.filter((w) => {
      if (!w || typeof w !== "object") return (fixed++, false);
      if (repairRoute(w)) fixed++;
      if (w.points.length < 2) return (fixed++, false);
      return true;
    });
  if (Array.isArray(s.stations)) {
    const n = s.stations.length;
    s.stations = s.stations.filter((v) => v && finite(v.p));
    fixed += n - s.stations.length;
  }
  const d = s.draft;
  if (d && typeof d === "object") {
    if (repairRoute(d)) fixed++;
    if (d.via !== undefined && !(Array.isArray(d.via) && d.via.every(finite)))
      ((d.via = []), fixed++);
    // An edit of a line that no longer runs is dropped; the line is untouched.
    if (d.editing != null && !s.lines.some((l) => l.id === d.editing)) {
      for (const k of ["points", "legs", "kinds", "via"]) d[k] = [];
      delete d.editing;
      fixed++;
    }
  }
  return fixed;
}
