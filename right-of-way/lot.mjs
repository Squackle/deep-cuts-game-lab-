// Development lots in Develop: a tap drops a square lot facing the nearest
// street, then it is shaped by hand. Drag a corner to reshape, drag the
// middle to move, tap or drag the + dot on an edge to add a corner (on a PC
// a click anywhere on an edge adds one too), long-press or right-click a
// corner to remove it. Pure maths in metres and screen pixels; game.mjs
// wires it to the pointer and map.mjs draws it.
import { area, contains } from "./land.mjs";

// A typical city lot: 50 m square, about 0.6 acres, its front 12 m from the
// street's centre line (half a street plus a sidewalk).
export const SIDE = 50;
export const SETBACK = 12;
// Streets this close to the tap set the lot's front; farther ones only turn it.
export const FRONT = 90;
export const acres = (ring) => area(ring) / 4046.86;

const unit = ([x, y]) => {
  const n = Math.hypot(x, y) || 1;
  return [x / n, y / n];
};
// Nearest point to p on segment a–b, with t along it (0–1).
export function foot(a, b, p) {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    t = Math.max(
      0,
      Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1)),
    );
  return { q: [a[0] + t * x, a[1] + t * y], t };
}
export const gap = (a, b, p) => {
  const { q } = foot(a, b, p);
  return Math.hypot(p[0] - q[0], p[1] - q[1]);
};

// A square lot for a tap at p. street: the nearest street segment [a, b], or
// null. Within FRONT of the street, the lot's front edge runs along it, set
// back, on the side of the tap; farther away the lot is centred on the tap
// and only turned to match the street.
export function square(p, street, side = SIDE) {
  let along = [1, 0],
    out = [0, 1],
    centre = p;
  if (street) {
    const [a, b] = street;
    along = unit([b[0] - a[0], b[1] - a[1]]);
    out = [-along[1], along[0]];
    const { q } = foot(a, b, p);
    const off = (p[0] - q[0]) * out[0] + (p[1] - q[1]) * out[1];
    if (off < 0) out = [-out[0], -out[1]];
    if (Math.abs(off) <= FRONT) {
      const d = SETBACK + side / 2;
      // Keep the tap's place along the street, even past a segment's end.
      const s = (p[0] - q[0]) * along[0] + (p[1] - q[1]) * along[1];
      centre = [q[0] + along[0] * s + out[0] * d, q[1] + along[1] * s + out[1] * d];
    }
  }
  const h = side / 2;
  return [
    [-h, -h],
    [h, -h],
    [h, h],
    [-h, h],
  ].map(([u, v]) =>
    [
      centre[0] + along[0] * u + out[0] * v,
      centre[1] + along[1] * u + out[1] * v,
    ].map(Math.round),
  );
}

// Plus dots sit at each edge's middle, when the edge is long enough on screen
// to hold one between its corners. screen: the ring in screen pixels.
export function mids(screen, r) {
  const out = [];
  for (let i = 0; i < screen.length; i++) {
    const a = screen[i],
      b = screen[(i + 1) % screen.length];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) >= r * 4.5)
      out.push({ i, p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] });
  }
  return out;
}

// What a press at screen point q lands on: a corner, an edge's + dot, the
// edge itself (edges: true, for a mouse), the lot's middle, or nothing.
// r: the corner hit radius in pixels.
export function hit(screen, q, r, edges = false) {
  if (screen.length < 3) return null;
  let best = null,
    near = r;
  screen.forEach((p, i) => {
    const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (d < near) ((near = d), (best = { kind: "corner", i }));
  });
  if (best) return best;
  near = r * 0.9;
  for (const m of mids(screen, r)) {
    const d = Math.hypot(m.p[0] - q[0], m.p[1] - q[1]);
    if (d < near) ((near = d), (best = { kind: "mid", i: m.i }));
  }
  if (best) return best;
  if (edges) {
    near = Math.max(6, r * 0.5);
    for (let i = 0; i < screen.length; i++) {
      const d = gap(screen[i], screen[(i + 1) % screen.length], q);
      if (d < near) ((near = d), (best = { kind: "edge", i }));
    }
    if (best) return best;
  }
  return contains(screen, q) ? { kind: "body" } : null;
}

// Edits return a new ring and leave the old one as it was (it sits in Undo).
export const put = (ring, i, p) =>
  ring.map((v, k) => (k === i ? p.map(Math.round) : v));
export const insert = (ring, i, p) => [
  ...ring.slice(0, i + 1),
  p.map(Math.round),
  ...ring.slice(i + 1),
];
export const remove = (ring, i) =>
  ring.length > 3 ? ring.filter((_, k) => k !== i) : ring;
export const shift = (ring, dx, dy) =>
  ring.map(([x, y]) => [Math.round(x + dx), Math.round(y + dy)]);

// Where the zoom bubble sits for a finger at (x, y): above and to the left,
// or below when that would leave the top of the screen, always on screen.
export function bubble(x, y, size, w, h, lift = 84) {
  let left = x - size / 2,
    top = y - lift - size;
  if (top < 4) top = y + lift * 0.6;
  left = Math.max(4, Math.min(w - size - 4, left));
  top = Math.max(4, Math.min(h - size - 4, top));
  return [Math.round(left), Math.round(top)];
}
