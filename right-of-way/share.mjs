// Share links: a network and its key stats packed into the address itself
// (#net=z.<deflate-raw, base64url>), so nothing is stored on a server. Opening
// one shows the network in a copy that is never saved; Remix puts that copy in
// the sandbox. The career save is never read or written either way.
// Everything a link carries is checked and capped before use: only numbers in
// range and known names come through, never text from the link.
import { fares, clampFare } from "./finance.mjs";
import { kinds as fareKinds, kindOf, maxRate, offOf, offPeak, rateOf } from "./fares.mjs";
import { range, standard } from "./fleet.mjs";
import { palette, track } from "./lines.mjs";
import { distance } from "./engine.mjs";
import { tidy } from "./depth.mjs";

export const version = 1;
export const methods = ["surface", "cut", "deep", "elevated"];
// What one link may hold.
export const caps = {
  code: 150000, // characters after #net=
  bytes: 2000000, // unpacked JSON
  lines: 80,
  stops: 2500, // every line's stops together
  points: 80000, // every line's track points together
  stations: 3000,
  far: 400000, // metres from Austin
};
const color = /^(#[0-9a-f]{6}|hsl\(\d{1,3} \d{1,3}% \d{1,3}%\))$/;

// The code in an address hash, or null.
export function codeFrom(hash = "") {
  const m = /^#?(?:.*&)?net=(z\.[A-Za-z0-9_-]+)/.exec(hash);
  return m && m[1].length <= caps.code + 2 ? m[1] : null;
}
export const hasLink = (hash = "") => /(^#?|&)net=/.test(hash);

// Flat whole-metre deltas: [[x,y],…] → [x0,y0,dx1,dy1,…].
function flat(pts) {
  const out = [];
  let px = 0,
    py = 0;
  for (const [x, y] of pts) {
    const rx = Math.round(x),
      ry = Math.round(y);
    out.push(rx - px, ry - py);
    px = rx;
    py = ry;
  }
  return out;
}
function unflat(a, budget) {
  if (!Array.isArray(a) || a.length % 2) throw new Error("points");
  if (a.length / 2 > budget.points) throw new Error("too many points");
  budget.points -= a.length / 2;
  const out = [];
  let x = 0,
    y = 0;
  for (let i = 0; i < a.length; i += 2) {
    if (!Number.isInteger(a[i]) || !Number.isInteger(a[i + 1]))
      throw new Error("points");
    x += a[i];
    y += a[i + 1];
    if (Math.abs(x) > caps.far || Math.abs(y) > caps.far)
      throw new Error("too far");
    out.push([x, y]);
  }
  return out;
}

const round = (p) => [Math.round(p[0]), Math.round(p[1])];
const num = (v, lo, hi, d = 0) =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;

// Key stats of a network: rides and net from the game's own forecast.
export function stats(s, results) {
  const lines = s.lines || [];
  const km = lines.reduce((t, l) => {
    const p = track(l);
    let k = 0;
    for (let i = 1; i < p.length; i++) k += distance(p[i - 1], p[i]);
    return t + k / 1000;
  }, 0);
  const stops = new Set(
    lines.flatMap((l) => l.points.map((p) => round(p).join())),
  ).size;
  return {
    rides: Math.round(results?.rides || 0),
    net: Math.round((results?.net || 0) * 100) / 100,
    lines: lines.length,
    stops,
    km: Math.round(km * 10) / 10,
    month: s.month || 0,
    sandbox: !!s.sandbox,
  };
}

// The compact object a link carries.
// [type, rate in cents, off-peak %] for a distance, zone or discounted fare.
function ticket(l) {
  const k = kindOf(l),
    off = offOf(l);
  if (k === "flat" && !off) return null;
  return [fareKinds.indexOf(k), Math.round(rateOf(l) * 100), Math.round(off * 100)];
}

export function pack(s, results) {
  const st = stats(s, results);
  return {
    v: version,
    m: st.month,
    r: st.rides,
    n: st.net,
    b: st.sandbox ? 1 : 0,
    L: (s.lines || []).map((l) => {
      const legs =
        l.legs?.length === l.points.length - 1 &&
        l.legs.every((g) => g?.length > 1)
          ? l.legs
          : null;
      return [
        l.mode,
        Math.max(0, methods.indexOf(l.method)),
        Math.round(l.fare * 100),
        Number.isFinite(l.every) ? Math.round(l.every * 2) : 0,
        palette.indexOf(l.color) >= 0 ? palette.indexOf(l.color) : l.color,
        l.opened ?? -1000,
        Math.round((l.cost || 0) * 100),
        flat(l.points),
        legs ? legs.map(flat) : 0,
        // Mixed construction: one alignment per leg.
        ...(Array.isArray(l.kinds) && l.mode >= 2
          ? [l.kinds.map((k) => Math.max(0, methods.indexOf(k)))]
          : ticket(l)
            ? [null]
            : []),
        // Distance or zone fare and off-peak discount, when not plain flat.
        ...(ticket(l) ? [ticket(l)] : []),
      ];
    }),
    S: flat(
      (s.stations || []).filter((t) => !t.plan).map((t) => t.p),
    ),
  };
}

// The network a checked link holds: { lines, stations, month, stats }.
// Throws when anything is out of shape or over a cap.
export function unpack(o) {
  if (!o || typeof o !== "object" || o.v !== version) throw new Error("version");
  if (!Array.isArray(o.L) || o.L.length > caps.lines) throw new Error("lines");
  const budget = { points: caps.points },
    month = Math.round(num(o.m, 0, 12000));
  let stops = 0;
  const lines = o.L.map((a, i) => {
    if (!Array.isArray(a) || a.length < 9 || a.length > 11)
      throw new Error("line");
    const [mode, method, fare, every, col, opened, cost, pts, legs, kinds, tk] = a;
    if (!Number.isInteger(mode) || mode < 0 || mode > 4) throw new Error("mode");
    const points = unflat(pts, budget);
    if (points.length < 2) throw new Error("stops");
    stops += points.length;
    if (stops > caps.stops) throw new Error("too many stops");
    let paths = null;
    if (legs) {
      if (!Array.isArray(legs) || legs.length !== points.length - 1)
        throw new Error("legs");
      paths = legs.map((g) => {
        const leg = unflat(g, budget);
        if (leg.length < 2) throw new Error("leg");
        return leg;
      });
    }
    const l = {
      id: i + 1,
      color:
        Number.isInteger(col) && palette[col]
          ? palette[col]
          : typeof col === "string" && color.test(col)
            ? col
            : palette[i % palette.length],
      mode,
      method: methods[method] ?? "cut",
      fare: Number.isFinite(fare) ? clampFare(fare / 100) : fares[mode],
      points,
      legs: paths || points.slice(1).map((p, j) => [points[j], p]),
      opened: Math.round(num(opened, -1000, month)),
      cost: Math.round(num(cost, 0, 1e9)) / 100,
    };
    if (Number.isFinite(every) && every > 0)
      l.every = num(every / 2, range[mode][0], range[mode][1], standard[mode]);
    if (tk !== undefined) {
      if (
        !Array.isArray(tk) ||
        tk.length !== 3 ||
        !(Number.isInteger(tk[0]) && fareKinds[tk[0]]) ||
        !Number.isInteger(tk[1]) ||
        !Number.isInteger(tk[2])
      )
        throw new Error("fare type");
      l.fareKind = fareKinds[tk[0]];
      if (l.fareKind === "km") l.perKm = Math.min(maxRate, Math.max(0, tk[1] / 100));
      if (l.fareKind === "zone") l.perZone = Math.min(maxRate, Math.max(0, tk[1] / 100));
      l.offPeak = offPeak.steps.includes(tk[2] / 100) ? tk[2] / 100 : 0;
    }
    if (kinds !== undefined && kinds !== null && mode >= 2) {
      if (
        !Array.isArray(kinds) ||
        kinds.length !== points.length - 1 ||
        !kinds.every((k) => Number.isInteger(k) && methods[k])
      )
        throw new Error("kinds");
      l.kinds = kinds.map((k) => methods[k]);
      tidy(l);
    }
    return l;
  });
  // Every stop is a station; other built stations come along too.
  const seen = new Set(),
    stations = [];
  const add = (p) => {
    const k = p.join();
    if (seen.has(k)) return;
    seen.add(k);
    stations.push({ p });
  };
  for (const l of lines) l.points.forEach(add);
  const extra = unflat(o.S || [], { points: caps.stations });
  extra.forEach(add);
  if (stations.length > caps.stations) throw new Error("stations");
  const st = {
    rides: Math.round(num(o.r, 0, 1e8)),
    net: Math.round(num(o.n, -1e6, 1e6) * 100) / 100,
    lines: lines.length,
    stops: new Set(lines.flatMap((l) => l.points.map((p) => p.join()))).size,
    km: 0,
    month,
    sandbox: o.b === 1,
  };
  st.km = stats({ lines }, null).km;
  return {
    lines,
    stations,
    month,
    nextLine: lines.length + 1,
    stats: st,
  };
}

// Bytes ↔ base64url.
function toB64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromB64(t) {
  const s = atob(t.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export async function encode(o) {
  const raw = new TextEncoder().encode(JSON.stringify(o));
  const zipped = await new Response(
    new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate-raw")),
  ).arrayBuffer();
  return "z." + toB64(new Uint8Array(zipped));
}

// Unpacks a code, stopping as soon as it grows past the byte cap.
export async function decode(code) {
  if (typeof code !== "string" || !code.startsWith("z.")) throw new Error("code");
  if (code.length > caps.code + 2) throw new Error("too long");
  const reader = new Blob([fromB64(code.slice(2))])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"))
    .getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > caps.bytes) {
      reader.cancel().catch(() => {});
      throw new Error("too big");
    }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) (all.set(p, at), (at += p.length));
  return unpack(JSON.parse(new TextDecoder().decode(all)));
}

// The network in an address hash: { lines, … }, null when there is no link,
// or { error } when the link is broken or over a cap.
export async function fromHash(hash) {
  if (!hasLink(hash)) return null;
  const code = codeFrom(hash);
  if (!code) return { error: "bad link" };
  try {
    // A link that never finishes unpacking counts as broken.
    return await Promise.race([
      decode(code),
      new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 4000)),
    ]);
  } catch (e) {
    return { error: String(e?.message || e) };
  }
}

// A full share address for this page.
// A drawn area's link keeps ?area=, so it opens on the same map.
export const linkFor = (href, code) =>
  href.split(/[?#]/)[0] + (globalThis.__rowArea ? "?area=" + globalThis.__rowArea.id : "") + "#net=" + code;

// One line of text to go with the link.
export function blurb(st) {
  const n = (v) => Math.round(v).toLocaleString("en-US");
  return (
    "My Right of Way network: " +
    n(st.rides) +
    " weekday rides · " +
    st.lines +
    (st.lines === 1 ? " line · " : " lines · ") +
    st.stops +
    " stops · " +
    st.km.toFixed(1) +
    " km"
  );
}
