// Canvas drawing for the play screen. The street map and the reach bubbles are
// drawn once into a cached bitmap and only redrawn when the view settles or
// the score changes; routes and buses are drawn every frame on top.

export const COLORS = ["#ff5a5f", "#1fb6ff", "#ffc53d", "#2ee59d", "#b084ff", "#ff8c42", "#ff7eb6", "#8bd3ff"];
export const INK = "#0d1424";
const STREET = ["rgba(122,146,190,.55)", "rgba(92,112,150,.45)", "rgba(70,86,118,.38)"];

// Reach colour ramp: dim slate → teal → lime → warm yellow.
const RAMP = [[44, 60, 92], [32, 150, 170], [120, 210, 120], [255, 214, 92]];
export function ramp(v) {
  v = Math.max(0, Math.min(1, v)) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(v)), f = v - i, a = RAMP[i], b = RAMP[i + 1];
  return `rgb(${a.map((x, k) => Math.round(x + (b[k] - x) * f)).join(",")})`;
}
const TIME = ["#ffd65c", "#7bd88f", "#2aa6b8"]; // ≤10, ≤20, ≤30 minutes

export class View {
  constructor(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext("2d");
    this.cache = document.createElement("canvas"); this.cctx = this.cache.getContext("2d");
    this.cam = {x: 0, y: 0, s: 0.05}; this.cached = null; this.dirty = true;
    this.dpr = 1; this.w = 1; this.h = 1;
  }
  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    this.canvas.width = Math.round(this.w * this.dpr); this.canvas.height = Math.round(this.h * this.dpr);
    this.cache.width = this.canvas.width; this.cache.height = this.canvas.height;
    this.dirty = true;
  }
  fit(box, pad = {top: 70, bottom: 150, side: 16}) {
    const [x0, y0, x1, y1] = box, w = this.w - 2 * pad.side, h = this.h - pad.top - pad.bottom;
    this.cam.s = Math.min(w / (x1 - x0), h / (y1 - y0));
    this.cam.x = (x0 + x1) / 2; this.cam.y = (y0 + y1) / 2 - (pad.top - pad.bottom) / 2 / this.cam.s;
    this.minS = this.cam.s * 0.6; this.maxS = 0.9; this.dirty = true;
  }
  sx(x) { return (x - this.cam.x) * this.cam.s + this.w / 2; }
  sy(y) { return (y - this.cam.y) * this.cam.s + this.h / 2; }
  wx(px) { return (px - this.w / 2) / this.cam.s + this.cam.x; }
  wy(py) { return (py - this.h / 2) / this.cam.s + this.cam.y; }
  zoomAt(px, py, f) {
    const s = Math.max(this.minS || 0, Math.min(this.maxS || 1, this.cam.s * f));
    const wx = this.wx(px), wy = this.wy(py);
    this.cam.s = s; this.cam.x = wx - (px - this.w / 2) / s; this.cam.y = wy - (py - this.h / 2) / s;
    this.moved();
  }
  pan(dx, dy) { this.cam.x -= dx / this.cam.s; this.cam.y -= dy / this.cam.s; this.moved(); }
  clamp(box) {
    const [x0, y0, x1, y1] = box, m = 400;
    this.cam.x = Math.max(x0 - m, Math.min(x1 + m, this.cam.x));
    this.cam.y = Math.max(y0 - m, Math.min(y1 + m, this.cam.y));
  }
  moved() { this.lastMove = performance.now(); }

  // ---- cached base: streets + reach bubbles ----
  drawBase(city, layer) {
    const c = this.cctx, d = this.dpr, s = this.cam.s;
    c.setTransform(d, 0, 0, d, 0, 0);
    c.fillStyle = INK; c.fillRect(0, 0, this.w, this.h);
    const x0 = this.wx(-20), x1 = this.wx(this.w + 20), y0 = this.wy(-20), y1 = this.wy(this.h + 20);
    const {nx, ny, first, to, kind, N} = city;
    c.lineCap = "round"; c.lineJoin = "round";
    for (let k = 2; k >= 0; k--) {
      if (k === 2 && s < 0.028) continue; // local streets vanish when zoomed far out
      c.beginPath();
      for (let a = 0; a < N; a++) {
        const ax = nx[a], ay = ny[a];
        for (let e = first[a]; e < first[a + 1]; e++) {
          const b = to[e]; if (b < a || kind[e] !== k) continue;
          const bx = nx[b], by = ny[b];
          if ((ax < x0 && bx < x0) || (ax > x1 && bx > x1) || (ay < y0 && by < y0) || (ay > y1 && by > y1)) continue;
          c.moveTo(this.sx(ax), this.sy(ay)); c.lineTo(this.sx(bx), this.sy(by));
        }
      }
      c.strokeStyle = STREET[k];
      c.lineWidth = k === 0 ? Math.max(1.4, Math.min(4, 28 * s)) : k === 1 ? Math.max(1, Math.min(2.6, 18 * s)) : Math.max(.6, Math.min(1.6, 10 * s));
      c.stroke();
    }
    if (layer) this.drawCells(c, city, layer);
    this.cached = {...this.cam}; this.dirty = false;
  }
  drawCells(c, city, layer) {
    const {cx, cy, C} = city, s = this.cam.s, spacing = city.spacing || 400;
    const maxR = spacing * 0.48 * s, x0 = this.wx(-40), x1 = this.wx(this.w + 40), y0 = this.wy(-40), y1 = this.wy(this.h + 40);
    if (layer.kind === "time") {
      for (let i = 0; i < C; i++) {
        const t = layer.times[i]; if (!(t <= 30)) continue;
        if (cx[i] < x0 || cx[i] > x1 || cy[i] < y0 || cy[i] > y1) continue;
        c.globalAlpha = .55; c.fillStyle = TIME[t <= 10 ? 0 : t <= 20 ? 1 : 2];
        c.beginPath(); c.arc(this.sx(cx[i]), this.sy(cy[i]), maxR * 0.95, 0, 7); c.fill();
      }
      c.globalAlpha = 1; return;
    }
    const field = layer.kind === "jobs" ? city.jobs : city.homes, top = layer.kind === "jobs" ? city.topJobs : city.topHomes;
    for (let i = 0; i < C; i++) {
      const v = field[i]; if (!v) continue;
      if (cx[i] < x0 || cx[i] > x1 || cy[i] < y0 || cy[i] > y1) continue;
      const r = Math.max(1.2, maxR * Math.sqrt(Math.min(1, v / top)));
      if (layer.kind === "jobs") { c.globalAlpha = .75; c.fillStyle = "#f4efe4"; }
      else {
        const reach = layer.reach ? layer.reach[i] : city.walkOnly[i];
        c.globalAlpha = .82; c.fillStyle = ramp(Math.sqrt(reach / city.scaleJobs));
      }
      c.beginPath(); c.arc(this.sx(cx[i]), this.sy(cy[i]), r, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
  }

  // ---- per frame ----
  frame(city, scene) {
    const g = this.ctx, d = this.dpr;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = INK; g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.cached) { // cached bitmap moved/scaled to the current camera
      const k = this.cam.s / this.cached.s;
      const ox = (this.cached.x - this.cam.x) * this.cam.s + this.w / 2 - this.w / 2 * k;
      const oy = (this.cached.y - this.cam.y) * this.cam.s + this.h / 2 - this.h / 2 * k;
      g.setTransform(d * k, 0, 0, d * k, ox * d, oy * d);
      g.drawImage(this.cache, 0, 0, this.w * d, this.h * d, 0, 0, this.w, this.h);
    }
    g.setTransform(d, 0, 0, d, 0, 0);
    if (scene.ghost) this.drawRoutes(g, city, scene.ghost, {ghost: true});
    this.drawRoutes(g, city, scene.routes, {selected: scene.selected});
    if (scene.draft) this.drawRoutes(g, city, [scene.draft], {draft: true});
    this.drawBuses(g, city, scene.routes, scene.clock);
    if (scene.pin) this.drawPin(g, scene.pin);
  }

  lineWidth() { return Math.max(3, Math.min(7, 50 * this.cam.s)); }

  drawRoutes(g, city, routes, {selected = -1, draft = false, ghost = false} = {}) {
    const W = this.lineWidth(), lane = W * 0.95;
    g.lineCap = "round"; g.lineJoin = "round";
    routes.forEach((r, i) => {
      if (!r || r.path.length < 1) return;
      const col = COLORS[(r.color ?? i) % COLORS.length], dim = selected >= 0 && selected !== i && !draft;
      const pts = this.points(city, r, lane);
      if (pts.length >= 2) {
        g.globalAlpha = ghost ? .35 : dim ? .35 : 1;
        g.setLineDash(draft ? [W * 1.6, W * 1.1] : r.buses > 0 || ghost ? [] : [W * .9, W * 1.4]);
        g.strokeStyle = INK; g.lineWidth = W + 3.5; this.poly(g, pts); g.stroke();
        g.strokeStyle = ghost ? "#f4efe4" : col; g.lineWidth = selected === i ? W + 1.5 : W; this.poly(g, pts); g.stroke();
        g.setLineDash([]);
      }
      if (ghost) { g.globalAlpha = 1; return; }
      const rr = Math.max(3, W * 0.78);
      r.stops.forEach((s, k) => {
        const x = this.sx(city.nx[s]), y = this.sy(city.ny[s]), shared = (city.stopUse?.get(s) || 0) > 1;
        g.beginPath(); g.arc(x, y, shared ? rr + 2 : rr, 0, 7);
        g.fillStyle = "#f4efe4"; g.fill(); g.lineWidth = shared ? 2.5 : 2; g.strokeStyle = shared ? INK : col; g.stroke();
        if (draft && k === r.stops.length - 1) { g.beginPath(); g.arc(x, y, rr + 5, 0, 7); g.strokeStyle = col; g.lineWidth = 2; g.stroke(); }
      });
      g.globalAlpha = 1;
    });
  }
  poly(g, pts) { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); }
  // Screen points with a sideways lane shift where routes share a street.
  points(city, r, lane) {
    const out = [], off = r.offsets;
    for (let k = 0; k < r.path.length; k++) {
      const n = r.path[k];
      out.push(this.sx(city.nx[n]) + (off ? off[2 * k] * lane : 0), this.sy(city.ny[n]) + (off ? off[2 * k + 1] * lane : 0));
    }
    return out;
  }

  drawBuses(g, city, routes, clock) {
    const W = this.lineWidth(), L = Math.max(9, W * 2.4), H = Math.max(5, W * 1.25), lane = W * 0.95;
    routes.forEach((r, i) => {
      if (!r.ok || !r.buses || !r.track) return;
      const col = COLORS[(r.color ?? i) % COLORS.length];
      for (let b = 0; b < r.buses; b++) {
        const p = busAt(r, (clock + b * r.cycle / r.buses) % r.cycle);
        if (!p) continue;
        const x = this.sx(p.x) + p.ox * lane, y = this.sy(p.y) + p.oy * lane;
        if (x < -20 || y < -20 || x > this.w + 20 || y > this.h + 20) continue;
        g.save(); g.translate(x, y); g.rotate(p.a);
        g.fillStyle = INK; roundRect(g, -L / 2 - 1.5, -H / 2 - 1.5, L + 3, H + 3, H / 2 + 1); g.fill();
        g.fillStyle = col; roundRect(g, -L / 2, -H / 2, L, H, H / 2.2); g.fill();
        g.fillStyle = "rgba(255,255,255,.85)"; roundRect(g, -L / 2 + 2, -H / 2 + 1.3, L - 5, H * .32, 1); g.fill();
        g.fillStyle = "#fff8d6"; g.fillRect(L / 2 - 1.6, -H / 2 + 1, 1.2, H - 2); // headlights
        g.restore();
      }
    });
  }
  drawPin(g, pin) {
    const x = this.sx(pin.x), y = this.sy(pin.y);
    g.beginPath(); g.arc(x, y, 9, 0, 7); g.fillStyle = "#f4efe4"; g.fill();
    g.lineWidth = 3; g.strokeStyle = INK; g.stroke();
    g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fillStyle = INK; g.fill();
  }
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

// Prepare a built route for drawing: lane offsets and a timed track.
export function decorate(city, routes) {
  const use = new Map(), stopUse = new Map();
  routes.forEach((r, i) => {
    new Set(r.stops).forEach(s => stopUse.set(s, (stopUse.get(s) || 0) + 1));
    for (let k = 1; k < r.path.length; k++) {
      const a = r.path[k - 1], b = r.path[k], key = a < b ? a * city.N + b : b * city.N + a;
      let l = use.get(key); if (!l) use.set(key, l = []);
      if (!l.includes(i)) l.push(i);
    }
  });
  city.stopUse = stopUse;
  routes.forEach((r, i) => {
    const n = r.path.length, off = new Float32Array(2 * n), cnt = new Uint8Array(n);
    for (let k = 1; k < n; k++) {
      const a = r.path[k - 1], b = r.path[k], lo = Math.min(a, b), hi = Math.max(a, b);
      const l = use.get(lo * city.N + hi); if (!l || l.length < 2) continue;
      const lane = l.indexOf(i) - (l.length - 1) / 2;
      let dx = city.nx[hi] - city.nx[lo], dy = city.ny[hi] - city.ny[lo]; const m = Math.hypot(dx, dy) || 1;
      dx /= m; dy /= m;
      for (const v of [k - 1, k]) { off[2 * v] += -dy * lane; off[2 * v + 1] += dx * lane; cnt[v]++; }
    }
    for (let v = 0; v < n; v++) if (cnt[v]) { off[2 * v] /= cnt[v]; off[2 * v + 1] /= cnt[v]; }
    r.offsets = off;
    r.track = track(city, r);
  });
  return routes;
}

// Minutes along the route at each path vertex (running time only, by distance within each leg).
function track(city, r) {
  if (!r.ok) return null;
  const n = r.path.length, t = new Float64Array(n), x = new Float64Array(n), y = new Float64Array(n);
  for (let k = 0; k < n; k++) { x[k] = city.nx[r.path[k]]; y[k] = city.ny[r.path[k]]; }
  let k = 0;
  r.legs.forEach((leg, i) => {
    const start = r.at[i], run = leg.minutes, total = leg.metres || 1; let acc = 0;
    for (let j = 1; j < leg.nodes.length; j++) {
      acc += Math.hypot(city.nx[leg.nodes[j]] - city.nx[leg.nodes[j - 1]], city.ny[leg.nodes[j]] - city.ny[leg.nodes[j - 1]]);
      t[k + j] = start + run * acc / total;
    }
    t[k] = start; k += leg.nodes.length - 1;
  });
  return {t, x, y};
}

export function busAt(r, phase) {
  const tr = r.track, half = r.cycle / 2, lay = 3, run = half - lay, M = r.minutes;
  if (!tr || run <= 0) return null;
  let u = phase < half ? phase : phase - half, back = phase >= half;
  u = u < lay ? 0 : (u - lay) / run * M;
  if (back) u = M - u;
  const t = tr.t, n = t.length;
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m] <= u) lo = m; else hi = m; }
  const span = t[hi] - t[lo] || 1, f = Math.max(0, Math.min(1, (u - t[lo]) / span));
  const off = r.offsets;
  let a = Math.atan2(tr.y[hi] - tr.y[lo], tr.x[hi] - tr.x[lo]); if (back) a += Math.PI;
  return {x: tr.x[lo] + (tr.x[hi] - tr.x[lo]) * f, y: tr.y[lo] + (tr.y[hi] - tr.y[lo]) * f, a,
    ox: off ? off[2 * lo] + (off[2 * hi] - off[2 * lo]) * f : 0, oy: off ? off[2 * lo + 1] + (off[2 * hi + 1] - off[2 * lo + 1]) * f : 0};
}
