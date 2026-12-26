// Rail track curves. A rail leg is stored as its control path: a station, the
// bends the player placed, the next station. Each bend is drawn and run as the
// widest circular curve that fits between its neighbours while staying within
// `hug` metres of the bend, so the track still goes where it was drawn. A turn
// spread over several bends, further apart, makes a gentler, faster curve.
// Pure functions, no imports.

// Sideways push a rider accepts (m/s², with banked track) and the rate trains
// brake and speed up at. Stations keep a straight platform before any curve.
export const comfort = { lateral: 1, brake: 0.8, platform: 80, hug: 40 };
// Fastest a curve of radius r (m) can be run, km/h.
export const limit = (r) => 3.6 * Math.sqrt(comfort.lateral * r);

const step = Math.PI / 36;
const shapes = new WeakMap();

// The curves fitted to a control path: for each bend its radius, the corner,
// the arc's centre and its two ends. Bends that barely turn get none.
export function fillets(leg) {
  const n = leg.length - 1,
    len = [];
  for (let j = 1; j <= n; j++)
    len.push(Math.hypot(leg[j][0] - leg[j - 1][0], leg[j][1] - leg[j - 1][1]));
  // How much of a stretch a bend may use: half when a bend sits at each end,
  // all but the platform when it runs to a station.
  const room = (j, toStation) =>
    toStation ? Math.max(len[j] / 2, len[j] - comfort.platform) : len[j] / 2;
  const out = [];
  for (let k = 1; k < n; k++) {
    const b = leg[k],
      a = leg[k - 1],
      c = leg[k + 1],
      la = len[k - 1],
      lc = len[k];
    if (la < 0.5 || lc < 0.5) continue;
    const u1 = [(a[0] - b[0]) / la, (a[1] - b[1]) / la],
      u2 = [(c[0] - b[0]) / lc, (c[1] - b[1]) / lc],
      dot = Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1])),
      turn = Math.PI - Math.acos(dot);
    if (turn < 0.004) continue;
    // The arc's ends sit `reach` from the bend, never past the room there:
    // a bend that doubles back (turn near 180°) gets a tiny radius, not
    // ends thrown far off down the track (Dec 2026 crash).
    const half = Math.tan(turn / 2),
      t = Math.min(room(k - 1, k === 1), room(k, k === n - 1)),
      r = Math.max(
        Math.min(1, t / half),
        Math.min(t / half, comfort.hug / (1 / Math.cos(turn / 2) - 1)),
      ),
      reach = Math.min(r * half, t),
      s = [u1[0] + u2[0], u1[1] + u2[1]],
      sl = Math.hypot(s[0], s[1]) || 1,
      off = Math.hypot(r, reach);
    out.push({
      k,
      p: b,
      r,
      turn,
      from: [b[0] + u1[0] * reach, b[1] + u1[1] * reach],
      to: [b[0] + u2[0] * reach, b[1] + u2[1] * reach],
      o: [b[0] + (s[0] / sl) * off, b[1] + (s[1] / sl) * off],
    });
  }
  return out;
}

// The path a train runs, with the top speed (m/s) at each point: Infinity on
// straight track. Cached per leg, so legs are replaced, never changed in place.
export function shape(leg) {
  let got = shapes.get(leg);
  if (got) return got;
  const path = [leg[0]],
    caps = [Infinity],
    bends = fillets(leg);
  let at = 0;
  for (let k = 1; k < leg.length - 1; k++) {
    const f = bends[at]?.k === k ? bends[at++] : null;
    if (!f) {
      path.push(leg[k]);
      caps.push(Infinity);
      continue;
    }
    const a0 = Math.atan2(f.from[1] - f.o[1], f.from[0] - f.o[0]),
      a1 = Math.atan2(f.to[1] - f.o[1], f.to[0] - f.o[0]);
    let sweep = a1 - a0;
    while (sweep > Math.PI) sweep -= 2 * Math.PI;
    while (sweep < -Math.PI) sweep += 2 * Math.PI;
    const n = Math.max(1, Math.ceil(Math.abs(sweep) / step)),
      v = Math.sqrt(comfort.lateral * f.r);
    for (let i = 0; i <= n; i++) {
      const a = a0 + (sweep * i) / n;
      path.push([f.o[0] + f.r * Math.cos(a), f.o[1] + f.r * Math.sin(a)]);
      caps.push(v);
    }
  }
  path.push(leg.at(-1));
  caps.push(Infinity);
  got = { path, caps, bends };
  shapes.set(leg, got);
  return got;
}

// A leg as drawn: rail legs curve, bus and BRT legs follow the streets as stored.
export const curve = (leg, mode) => (mode >= 2 ? shape(leg).path : leg);

// Seconds to run a path whose points cap the speed, braking and speeding up
// at comfort.brake and never above cruise (m/s). ends: speed at both stations.
function run(path, caps, cruise, ends) {
  const n = path.length,
    v = new Float64Array(n),
    len = new Float64Array(n),
    a = comfort.brake;
  for (let i = 0; i < n; i++) v[i] = Math.min(cruise, caps[i]);
  v[0] = Math.min(v[0], ends);
  v[n - 1] = Math.min(v[n - 1], ends);
  for (let i = 1; i < n; i++)
    len[i] = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  for (let i = 1; i < n; i++)
    v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * a * len[i]));
  for (let i = n - 2; i >= 0; i--)
    v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * a * len[i + 1]));
  let time = 0;
  for (let i = 1; i < n; i++) {
    const L = len[i],
      p = v[i - 1],
      q = v[i];
    if (!L) continue;
    // Speed up toward cruise, hold it, brake for what comes next.
    const up = (cruise * cruise - p * p) / (2 * a),
      down = (cruise * cruise - q * q) / (2 * a);
    if (up + down <= L)
      time += (cruise - p) / a + (cruise - q) / a + (L - up - down) / cruise;
    else {
      const top = Math.sqrt((2 * a * L + p * p + q * q) / 2);
      time += (top - p) / a + (top - q) / a;
    }
  }
  return time;
}

// Track length (m) and minutes lost to curves on one leg, at cruise km/h.
// Stopping at stations is counted elsewhere, so trains pass them at cruise.
export function slowdown(leg, cruise) {
  const { path, caps } = shape(leg),
    c = cruise / 3.6;
  let length = 0;
  for (let i = 1; i < path.length; i++)
    length += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  if (!caps.some((v) => v < c)) return { length, lost: 0 };
  return { length, lost: Math.max(0, run(path, caps, c, c) - length / c) / 60 };
}

// The bends that slow trains below cruise, for tags while drawing: where,
// and the curve's speed in km/h.
export const slow = (leg, cruise) =>
  shape(leg).bends
    .map((f) => ({ p: f.p, r: f.r, kmh: Math.round(limit(f.r)), mid: mid(f) }))
    .filter((b) => b.kmh < cruise);
const mid = (f) => {
  const x = (f.from[0] + f.to[0]) / 2 - f.o[0],
    y = (f.from[1] + f.to[1]) / 2 - f.o[1],
    l = Math.hypot(x, y) || 1;
  return [f.o[0] + (x / l) * f.r, f.o[1] + (y / l) * f.r];
};

// Where a train is a share u of the way through a leg's running time, starting
// and ending stopped, for animation: u → [x, y, heading].
export function glide(leg, cruise) {
  const { path, caps } = shape(leg),
    pts = [path[0]],
    cap = [caps[0]];
  // Long straights are cut up so trains visibly speed up and brake on them.
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      L = Math.hypot(b[0] - a[0], b[1] - a[1]),
      n = Math.min(60, Math.max(1, Math.ceil(L / 40)));
    for (let j = 1; j < n; j++) {
      pts.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]);
      // Inside a curve the cap holds; a straight runs free.
      cap.push(Math.max(caps[i - 1], caps[i]));
    }
    pts.push(b);
    cap.push(caps[i]);
  }
  const c = cruise / 3.6,
    a = comfort.brake,
    n = pts.length,
    v = new Float64Array(n),
    t = new Float64Array(n);
  for (let i = 0; i < n; i++) v[i] = Math.min(c, cap[i]);
  v[0] = v[n - 1] = 0;
  const len = (i) => Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  for (let i = 1; i < n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * a * len(i)));
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * a * len(i + 1)));
  for (let i = 1; i < n; i++) t[i] = t[i - 1] + (2 * len(i)) / (v[i - 1] + v[i] || 1e-6);
  const total = t[n - 1] || 1,
    run = new Float64Array(n);
  for (let i = 1; i < n; i++) run[i] = run[i - 1] + len(i);
  return (u) => {
    const target = u * total;
    let l = 0,
      h = n - 1;
    while (h - l > 1) {
      const m = (h + l) >> 1;
      if (t[m] < target) l = m;
      else h = m;
    }
    const f = Math.max(0, Math.min(1, (target - t[l]) / (t[h] - t[l] || 1))),
      [x, y] = pts[l],
      dx = pts[h][0] - x,
      dy = pts[h][1] - y;
    // Fourth: metres along the leg, so vehicles can follow a line's ribbon.
    return [x + dx * f, y + dy * f, Math.atan2(dy, dx), run[l] + (run[h] - run[l]) * f];
  };
}

// Kilometres of the new track that don't run within 15 m of the old: what a
// realignment has to build even when the line gets no longer.
export const moved = (before, after) => beside([before])(after);

// An index of existing track (one path or several). The function it returns
// gives the kilometres of a path that don't run within 15 m of any of it.
export function beside(paths) {
  const cell = 20;
  const key = (x, y) => Math.floor(x / cell) + "," + Math.floor(y / cell);
  const walk = (path, each) => {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i],
        L = Math.hypot(b[0] - a[0], b[1] - a[1]),
        n = Math.max(1, Math.ceil(L / 10));
      for (let j = 0; j < n; j++)
        each(a[0] + ((b[0] - a[0]) * (j + 0.5)) / n, a[1] + ((b[1] - a[1]) * (j + 0.5)) / n, L / n);
    }
  };
  const old = new Map();
  for (const before of paths)
    walk(before || [], (x, y) => {
      const k = key(x, y);
      if (!old.has(k)) old.set(k, []);
      old.get(k).push(x, y);
    });
  return (after) => {
    let km = 0;
    walk(after || [], (x, y, d) => {
      const cx = Math.floor(x / cell),
        cy = Math.floor(y / cell);
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          const pts = old.get(cx + i + "," + (cy + j));
          if (pts)
            for (let q = 0; q < pts.length; q += 2)
              if ((pts[q] - x) ** 2 + (pts[q + 1] - y) ** 2 < 225) return;
        }
      km += d / 1000;
    });
    return km;
  };
}
