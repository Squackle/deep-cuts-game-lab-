// Heat map shading for the census layers (worker homes, workplaces). Pure: no
// DOM, so the tests run it in Node.
//
// Counts per 500 m cell run from 1 to over 20,000, so a straight scale shows
// only the downtowns. Here each count maps to a level on a log scale: 1 at the
// quiet end (a low percentile of the layer), 5 at the busy end, and the map
// paints five steps of one colour. Between cell centres the level is blended
// with a small Gaussian, so the steps come out as rounded blobs rather than
// squares.

export const CELL = 500;
export const palettes = {
  home: ["#bfe6e2", "#7dccc5", "#33a6a0", "#0f7d7b", "#064f57"],
  work: ["#fddcbf", "#f8ab7c", "#ec7440", "#c44516", "#82270b"],
};

// Two significant figures: 7, 23, 480, 2,500.
export function nice(v) {
  if (!(v > 0)) return 1;
  const p = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1);
  return Math.max(1, Math.round(v / p) * p);
}

// Five thresholds, evenly spaced in log between the 20th percentile and the
// 99.5th percentile of the non-zero cells.
export function steps(values) {
  const v = [...values].filter((x) => x > 0).sort((a, b) => a - b);
  if (!v.length) return [1, 2, 5, 10, 20];
  const q = (p) => v[Math.floor(p * (v.length - 1))];
  const lo = Math.max(1, q(0.2)),
    hi = Math.max(lo * 16, q(0.995));
  const out = [];
  for (let k = 0; k < 5; k++) {
    const t = nice(lo * (hi / lo) ** (k / 4));
    out.push(Math.max(t, (out.at(-1) || 0) + 1));
  }
  return out;
}

// Continuous level: 0 for nothing, 1 at the first threshold, 5 at the last,
// the same distance between thresholds in log.
export function levelOf(v, t) {
  if (!(v > 0)) return 0;
  if (v < t[0]) return v / t[0];
  for (let k = 1; k < t.length; k++)
    if (v < t[k]) return k + Math.log(v / t[k - 1]) / Math.log(t[k] / t[k - 1]);
  return 5 + Math.log(v / t[4]) / Math.log(t[4] / t[3]);
}

// The step a level paints: 0 (none) to 5.
export const band = (lv) => (lv < 1 ? 0 : lv >= 5 ? 5 : Math.floor(lv));

// Levels on a regular grid of cell centres, plus coarser copies (each cell the
// mean of 2 × 2 below) for zoomed-out tiles.
export function field(zones, values, bounds) {
  const t = steps(values);
  const [west, north, east, south] = bounds;
  const ox = Math.floor((west - CELL / 2) / CELL) * CELL + CELL / 2,
    oy = Math.floor((north - CELL / 2) / CELL) * CELL + CELL / 2,
    w = Math.ceil((east - ox) / CELL) + 2,
    h = Math.ceil((south - oy) / CELL) + 2,
    v = new Float32Array(w * h);
  zones.forEach(([x, y], i) => {
    const a = Math.round((x - ox) / CELL),
      b = Math.round((y - oy) / CELL);
    if (a >= 0 && b >= 0 && a < w && b < h) v[b * w + a] = levelOf(values[i], t);
  });
  const mips = [{ ox, oy, size: CELL, w, h, v }];
  while (mips.length < 7) {
    const p = mips.at(-1),
      W = Math.ceil(p.w / 2),
      H = Math.ceil(p.h / 2),
      q = new Float32Array(W * H);
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        let sum = 0;
        for (let dj = 0; dj < 2; dj++)
          for (let di = 0; di < 2; di++) {
            const a = 2 * i + di,
              b = 2 * j + dj;
            if (a < p.w && b < p.h) sum += p.v[b * p.w + a];
          }
        q[j * W + i] = sum / 4;
      }
    mips.push({
      ox: p.ox + p.size / 2,
      oy: p.oy + p.size / 2,
      size: p.size * 2,
      w: W,
      h: H,
      v: q,
    });
  }
  return { steps: t, mips };
}

// Gaussian weights (sigma 0.45 cell) for the four samples around fraction f,
// scaled to add up to 1. A Gaussian is the one kernel that is both separable
// (cheap) and round, so a lone cell paints a circle, not a square.
const SIGMA2 = 2 * 0.45 * 0.45;
function weights(f, out, o) {
  let sum = 0;
  for (let k = 0; k < 4; k++) {
    const dx = f + 1 - k;
    sum += out[o + k] = Math.exp((-dx * dx) / SIGMA2);
  }
  for (let k = 0; k < 4; k++) out[o + k] /= sum;
}

// Level at one world point (finest grid). Used by tests and spot checks.
export function sample(f, x, y, m = f.mips[0]) {
  const u = (x - m.ox) / m.size,
    v = (y - m.oy) / m.size,
    i = Math.floor(u),
    j = Math.floor(v),
    wx = new Float32Array(4),
    wy = new Float32Array(4);
  weights(u - i, wx, 0);
  weights(v - j, wy, 0);
  let s = 0;
  for (let b = 0; b < 4; b++) {
    const r = j - 1 + b;
    if (r < 0 || r >= m.h) continue;
    for (let a = 0; a < 4; a++) {
      const q = i - 1 + a;
      if (q >= 0 && q < m.w) s += wx[a] * wy[b] * m.v[r * m.w + q];
    }
  }
  return s;
}

// Fills an RGBA buffer (W × H) covering world box l, t, r, b with the five
// steps. alpha: 0–255 for painted steps. Returns how many pixels were painted.
const EDGE = 0.06;
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export function shade(f, colors, l, t, r, b, W, H, out, alpha = 215) {
  const sx = (r - l) / W,
    sy = (b - t) / H;
  // Pick the grid whose cells are about as big as a sample.
  let m = f.mips[0];
  for (const g of f.mips) if (g.size <= Math.max(sx, sy) * 1.5) m = g;
  const pal = colors.map(rgb);
  const ci = new Int32Array(W),
    cw = new Float32Array(W * 4),
    rj = new Int32Array(H),
    rw = new Float32Array(H * 4);
  for (let p = 0; p < W; p++) {
    const u = (l + (p + 0.5) * sx - m.ox) / m.size,
      i = Math.floor(u);
    ci[p] = i - 1;
    weights(u - i, cw, p * 4);
  }
  for (let q = 0; q < H; q++) {
    const v = (t + (q + 0.5) * sy - m.oy) / m.size,
      j = Math.floor(v);
    rj[q] = j - 1;
    weights(v - j, rw, q * 4);
  }
  const grid = m.v,
    gw = m.w,
    gh = m.h;
  let painted = 0;
  out.fill(0);
  for (let q = 0; q < H; q++) {
    const j0 = rj[q];
    if (j0 + 3 < 0 || j0 >= gh) continue;
    for (let p = 0; p < W; p++) {
      const i0 = ci[p];
      if (i0 + 3 < 0 || i0 >= gw) continue;
      let s = 0,
        any = false;
      for (let b2 = 0; b2 < 4; b2++) {
        const row = j0 + b2;
        if (row < 0 || row >= gh) continue;
        const yw = rw[q * 4 + b2],
          base = row * gw;
        for (let a = 0; a < 4; a++) {
          const col = i0 + a;
          if (col < 0 || col >= gw) continue;
          const g = grid[base + col];
          if (g) {
            any = true;
            s += cw[p * 4 + a] * yw * g;
          }
        }
      }
      if (!any || s < 1 - EDGE) continue;
      // Within EDGE of a step's edge the colour blends across it, so edges
      // come out smooth rather than in stairs.
      const fl = Math.floor(s),
        fr = s - fl,
        o = (q * W + p) * 4;
      let lo, hi, t;
      if (fl >= 5) (lo = hi = pal[4]), (t = 1);
      else if (fr > 1 - EDGE) (lo = fl ? pal[fl - 1] : null), (hi = pal[fl]), (t = (fr - 1 + EDGE) / (2 * EDGE));
      else if (fr < EDGE && fl >= 1)
        (lo = fl > 1 ? pal[fl - 2] : null), (hi = pal[fl - 1]), (t = 0.5 + fr / (2 * EDGE));
      else (lo = hi = pal[fl - 1]), (t = 1);
      if (!hi) continue;
      if (!lo) {
        // Fading in from nothing at the quietest step's edge.
        out[o] = hi[0];
        out[o + 1] = hi[1];
        out[o + 2] = hi[2];
        out[o + 3] = alpha * t;
      } else {
        out[o] = lo[0] + (hi[0] - lo[0]) * t;
        out[o + 1] = lo[1] + (hi[1] - lo[1]) * t;
        out[o + 2] = lo[2] + (hi[2] - lo[2]) * t;
        out[o + 3] = alpha;
      }
      painted++;
    }
  }
  return painted;
}
