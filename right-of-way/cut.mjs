// A map cut from a rail region instead of built (area.py write_tiles). Each of
// the ready-made high-speed rail regions (corridors.json) also ships in 32 km
// tiles (cut-<tx>_<ty>.bin) with an index (cut-index.json). A shape drawn inside
// one becomes a playable map here in seconds: the 4 km districts whose middle is
// inside the shape are kept, exactly as area.py keeps them, and every map file
// is made from the tiles in the region's own layout (origin and averages), so a
// map built inside the region with --frame comes out the same.
//
// Coordinates are metres from the region's origin; districts are 4 km squares.
import { MAX_COMMUTERS } from "./limits.mjs";

const FIT_A = -3.8525,
  FIT_B = 0.9449,
  D = 4000;
const fdiv = (a, b) => Math.floor(a / b);
// Python's round(): halves go to the even number.
export const pyRound = (x) => {
  const r = Math.round(x);
  return Math.abs(x - Math.trunc(x)) === 0.5 ? 2 * Math.round(x / 2) : r;
};
// Python's round(x, 2): the nearest hundredth of the exact value, even on a tie.
export const pyRound2 = (x) => {
  const s = Number(x.toFixed(2)),
    h = x * 100;
  if (Number.isInteger(h * 2) && !Number.isInteger(h) && Math.abs(h) < 2 ** 50) return (2 * Math.round(h / 2)) / 100;
  return s;
};

// The projection area.py uses: metres east and south of the origin.
export function frame(origin) {
  const [lon0, lat0] = origin,
    kx = 111320 * Math.cos(lat0 * (Math.PI / 180)),
    ky = 110900;
  return { lon0, lat0, kx, ky, xy: (lon, lat) => [(lon - lon0) * kx, (lat0 - lat) * ky], round: (lon, lat) => [pyRound((lon - lon0) * kx), pyRound((lat0 - lat) * ky)] };
}

function insidePoly(x, y, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i],
      [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const dkey = (i, j) => i * 100000 + j;

// The districts a drawn ring keeps, or null when it reaches past the region.
export function districtsOf(index, ring) {
  const f = frame(index.frame.origin),
    pts = ring.map(([lon, lat]) => f.xy(lon, lat)),
    region = new Set();
  for (let k = 0; k < index.districts.length; k += 2) region.add(dkey(index.districts[k], index.districts[k + 1]));
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (const [x, y] of pts) (l = Math.min(l, x)), (t = Math.min(t, y)), (r = Math.max(r, x)), (b = Math.max(b, y));
  const keep = new Set();
  for (let i = fdiv(l, D) - 1; i <= fdiv(r, D) + 1; i++)
    for (let j = fdiv(t, D) - 1; j <= fdiv(b, D) + 1; j++)
      if (insidePoly(i * D + D / 2, j * D + D / 2, pts)) {
        if (!region.has(dkey(i, j))) return null;
        keep.add(dkey(i, j));
      }
  return keep.size ? { keep, pts, f } : null;
}

// One tile: its JSON part, building cells and street edges.
export function readTile(buf) {
  const v = new DataView(buf),
    n = v.getUint32(0, true),
    head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  head.b = new Uint8Array(buf, 4 + n, head.nb);
  head.s = new Uint8Array(buf, 4 + n + head.nb, head.ns);
  return head;
}

// tiles: Map "tx_ty" -> readTile() result; region: the region's area.json, and
// its limits, rails and aeroways files and elevation grid (Int16Array).
export function cut(index, tiles, ring, { id, name = "", anchors = null, regionId = "", region = {}, limits = [], rails = null, aero = null, heights = null, keep: only = null } = {}) {
  // keep: the districts to keep instead of the ring's (tests cut a whole region).
  const got = only ? { keep: only, f: frame(index.frame.origin), pts: ring.map(([lon, lat]) => frame(index.frame.origin).xy(lon, lat)) } : districtsOf(index, ring);
  if (!got) throw Error("outside the region");
  const { keep, pts, f } = got,
    kept = (x, y) => keep.has(dkey(fdiv(x, D), fdiv(y, D)));

  // Zones and commuters, as area.py demand(): pairs with both ends kept.
  const zone = new Map();
  for (const tl of tiles.values()) for (const z of tl.z) if (kept(z[1], z[2])) zone.set(z[0], z);
  const pairs = [];
  for (const tl of tiles.values())
    for (let k = 0; k < tl.p.length; k += 3) {
      const a = zone.get(tl.p[k]),
        b = zone.get(tl.p[k + 1]);
      if (a && b) pairs.push(a, b, tl.p[k + 2]);
    }
  const used = new Set();
  for (let k = 0; k < pairs.length; k += 3) used.add(pairs[k]), used.add(pairs[k + 1]);
  const cells = [...used].sort((a, b) => a[1] - b[1] || a[2] - b[2]),
    ids = new Map(cells.map((z, i) => [z, i])),
    wide = cells.length >= 65536,
    flat = [];
  for (let k = 0; k < pairs.length; k += 3) flat.push([ids.get(pairs[k]), ids.get(pairs[k + 1]), Math.min(65535, pairs[k + 2])]);
  flat.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  const od = wide ? new Uint32Array(flat.length * 3) : new Uint16Array(flat.length * 3);
  flat.forEach((p, i) => od.set(p, i * 3));
  const home = new Float64Array(cells.length),
    work = new Float64Array(cells.length);
  let commuters = 0;
  for (let k = 0; k < pairs.length; k += 3) {
    const n = pairs[k + 2];
    home[ids.get(pairs[k])] += n;
    work[ids.get(pairs[k + 1])] += n;
    commuters += n;
  }
  if (commuters > MAX_COMMUTERS) throw Error("too many people");
  const zones = cells.map((z) => [z[1], z[2]]),
    trips = new Uint8Array(cells.length * 4);
  cells.forEach((z, i) => trips.set(z.slice(3, 7), i * 4));

  // Land prices, as area.py rates(): density from the kept commuters.
  const dens = new Map();
  cells.forEach((z, i) => {
    const k = fdiv(z[1], 2000) + "," + fdiv(z[2], 2000);
    dens.set(k, (dens.get(k) || 0) + home[i] + work[i]);
  });
  const factor = new Map();
  for (const tl of tiles.values()) for (const k in tl.r) factor.set(k, tl.r[k]);
  const cellsKept = [];
  for (const k of keep) {
    const i = Math.round(k / 100000),
      j = k - i * 100000;
    for (const a of [0, 1]) for (const b of [0, 1]) cellsKept.push([2 * i + a, 2 * j + b]);
  }
  cellsKept.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const rates = {};
  for (const [i, j] of cellsKept) {
    const k = i + "," + j,
      fac = factor.get(k);
    if (fac === undefined) continue;
    const d = (dens.get(k) || 0) / 4,
      price = Math.exp(FIT_A) * (d + 20) ** FIT_B * fac;
    rates[k] = pyRound2(Math.max(0.05, Math.min(500, price)));
  }

  // Building outlines: whole 250 m cells in kept districts, sorted as area.py writes them.
  const chunks = [];
  for (const tl of tiles.values()) {
    const v = new DataView(tl.b.buffer, tl.b.byteOffset, tl.b.byteLength);
    for (let o = 0; o < tl.b.byteLength; ) {
      const a = v.getInt16(o, true),
        c = v.getInt16(o + 2, true),
        len = 8 + 2 * v.getUint32(o + 4, true);
      if (keep.has(dkey(fdiv(a, 16), fdiv(c, 16)))) chunks.push([a, c, tl.b.subarray(o, o + len)]);
      o += len;
    }
  }
  chunks.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const buildings = new Uint8Array(chunks.reduce((n, c) => n + c[2].length, 0));
  let bo = 0;
  for (const c of chunks) buildings.set(c[2], bo), (bo += c[2].length);

  // Street edges touching a kept district, in the region's order; nodes renumbered.
  const edges = new Map();
  for (const tl of tiles.values()) {
    const s = tl.s,
      v = new DataView(s.buffer, s.byteOffset, s.byteLength);
    for (let o = 0; o < s.byteLength; ) {
      const gid = v.getUint32(o, true),
        nt = v.getUint16(o + 13, true);
      let touch = false;
      for (let q = 0; q < nt; q++) if (keep.has(dkey(v.getInt16(o + 15 + 4 * q, true), v.getInt16(o + 17 + 4 * q, true)))) touch = true;
      const at = o + 15 + 4 * nt,
        n = v.getUint32(at, true),
        end = at + 12 + 2 * (n - 1);
      if (touch && !edges.has(gid)) edges.set(gid, { a: v.getUint32(o + 4, true), b: v.getUint32(o + 8, true), no: s[o + 12], rec: s.subarray(at, end) });
      o = end;
    }
  }
  const order = [...edges.keys()].sort((p, q) => p - q),
    nodes = new Map(),
    node = (n) => (nodes.has(n) ? nodes.get(n) : (nodes.set(n, nodes.size), nodes.size - 1));
  const streetLen = 4 + order.reduce((n, g) => n + 8 + edges.get(g).rec.length, 0),
    streets = new Uint8Array(streetLen),
    sv = new DataView(streets.buffer),
    walk = new Uint8Array((order.length + 7) >> 3);
  let so = 4;
  order.forEach((g, k) => {
    const e = edges.get(g);
    sv.setUint32(so, node(e.a), true);
    sv.setUint32(so + 4, node(e.b), true);
    streets.set(e.rec, so + 8);
    so += 8 + e.rec.length;
    if (e.no) walk[k >> 3] |= 1 << (k & 7);
  });
  sv.setUint32(0, nodes.size, true);

  // Roads, water, parks and today's transit lines: base.json and road.json.
  const lines = new Map();
  for (const tl of tiles.values())
    for (const g of tl.g) {
      if (lines.has(g[0])) continue;
      for (let q = 0; q < g[4].length; q += 2)
        if (keep.has(dkey(g[4][q], g[4][q + 1]))) {
          lines.set(g[0], g);
          break;
        }
    }
  const geo = {};
  for (const lid of [...lines.keys()].sort((p, q) => p - q)) {
    const [, kind, key, coords] = lines.get(lid);
    ((geo[kind] ||= {})[key] ||= []).push(coords);
  }
  const base = {},
    road = {};
  for (const k in geo) (k === "road" ? road : base)[k] = geo[k];

  // Places, airports and labels in the kept districts.
  // Towns are kept by their census point ([6], [7]), as area.py towns() keeps them.
  const towns = index.towns.filter((t) => kept(t[6] ?? t[1], t[7] ?? t[2])),
    big = towns.filter((t) => t[3] >= 1500).length ? towns.filter((t) => t[3] >= 1500) : towns.slice(0, 20);
  const runways = index.runways.filter((r) => kept(r[2], r[3]) && kept(r[4], r[5])),
    codes = new Set(runways.map((r) => r[0])),
    fields = Object.fromEntries(Object.entries(index.fields).filter(([c]) => codes.has(c))),
    airports = index.airports.filter((a) => codes.has(a.code));
  const anchorXY = anchors?.length ? anchors.map(([lon, lat]) => f.round(lon, lat)) : [];
  let tpairs = [];
  if (anchors && anchors.length > 1) {
    const ends = towns.length
      ? anchors.slice(0, 2).map((a, k) => towns.reduce((m, t) => (Math.hypot(anchorXY[k][0] - t[1], anchorXY[k][1] - t[2]) < Math.hypot(anchorXY[k][0] - m[1], anchorXY[k][1] - m[2]) ? t : m))[0])
      : [];
    if (new Set(ends).size === 2) tpairs = [ends];
  } else if (big.length > 1) {
    const far = big.slice(1).filter((t) => t[3] >= 100000 && Math.hypot(t[1] - big[0][1], t[2] - big[0][2]) > 40000);
    if (far.length) tpairs = [[big[0][0], far[0][0]]];
  }
  const downtowns = [];
  for (const [tname, x, y, pop] of towns)
    if (pop >= 250000 || (anchorXY.length && Math.min(...anchorXY.map((p) => Math.hypot(x - p[0], y - p[1]))) < 6000) || (!anchorXY.length && !downtowns.length)) {
      if (downtowns.some((o) => Math.hypot(x - o.p[0], y - o.p[1]) < 8000)) continue;
      downtowns.push({ name: "Downtown " + tname, p: [x, y], r: 1200, edge: 600, trip: pyRound2(Math.min(6, Math.max(1, 4.75 * (pop / 1e6) ** 0.5))), town: tname });
    }
  const counties = index.counties.filter(([, ds]) => {
    for (let q = 0; q < ds.length; q += 2) if (keep.has(dkey(ds[q], ds[q + 1]))) return true;
    return false;
  }).map(([n]) => n);

  // The outline, its size and the ground heights under it.
  const ringXY = pts.map(([x, y]) => [pyRound(x), pyRound(y)]);
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity, area2 = 0;
  for (const [x, y] of ringXY) (l = Math.min(l, x)), (t = Math.min(t, y)), (r = Math.max(r, x)), (b = Math.max(b, y));
  // area.py measures the size in the shape's own layout (origin at its middle).
  let cx = 0, cy = 0, a2 = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const c = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    (a2 += c), (cx += (ring[j][0] + ring[i][0]) * c), (cy += (ring[j][1] + ring[i][1]) * c);
  }
  const own = frame([cx / (3 * a2), cy / (3 * a2)]),
    mine = ring.map(([lon, lat]) => own.xy(lon, lat));
  for (let i = 0, j = mine.length - 1; i < mine.length; j = i++) area2 += mine[j][0] * mine[i][1] - mine[i][0] * mine[j][1];
  const km2 = pyRound(Math.abs(area2) / 2 / 1e6),
    bounds = [l, t, r, b];
  let terrain = null,
    elevation = null;
  if (heights && index.terrain) {
    const [cx0, cy0, C, cw, ch] = index.terrain,
      x0 = fdiv(l, C) * C,
      y0 = fdiv(t, C) * C,
      w = fdiv(r - x0, C) + 1,
      h = fdiv(b - y0, C) + 1;
    elevation = new Int16Array(w * h);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const ci = (x0 - cx0) / C + i,
          cj = (y0 - cy0) / C + j;
        if (ci >= 0 && cj >= 0 && ci < cw && cj < ch) elevation[j * w + i] = heights[cj * cw + ci];
      }
    terrain = [x0, y0, C, w, h];
  }
  const near = (rg) => {
    for (let q = 0; q < rg.length; q += 2) if (insidePoly(rg[q] * 10, rg[q + 1] * 10, ringXY)) return true;
    return false;
  };
  const cityLimits = limits.filter((c) => insidePoly(c.p[0], c.p[1], ringXY) || c.r.some(near) || ringXY.some(([x, y]) => c.r.some((rg) => insidePoly(x / 10, y / 10, ringPairs(rg)))));
  let railsOut = null;
  if (rails) {
    railsOut = {};
    for (const kind in rails) {
      railsOut[kind] = {};
      for (const k in rails[kind]) {
        const [i, j] = k.split(",").map(Number);
        if (keep.has(dkey(i, j))) railsOut[kind][k] = rails[kind][k];
      }
    }
  }
  let aeroOut = null;
  if (aero && runways.length) {
    const first = (rg) => kept(rg[0], rg[1]);
    aeroOut = { grounds: aero.grounds.filter((g) => codes.has(g.code)), buildings: aero.buildings.filter(first), aprons: aero.aprons.filter(first) };
  }
  // Neighbourhood names, as area.py pick_labels(): 700 m apart, no repeats, 400 at most.
  const labels = [];
  for (const [n, x, y] of index.labels || []) {
    if (!kept(x, y) || labels.some((o) => Math.hypot(x - o[1], y - o[2]) < 700 || o[0] === n)) continue;
    labels.push([n, x, y]);
    if (labels.length === 400) break;
  }
  const states = [...new Set(counties.map((c) => c.slice(-2)))];
  const area = {
    id,
    name: name || (big.length ? big[0][0] : "Your area"),
    km2,
    origin: index.frame.origin,
    kx: f.kx,
    ky: f.ky,
    states,
    region: { counties, bounds, towns: big.map((t) => t.slice(0, 4)), buildings: [], rings: [ringXY.flat()], terrain },
    rates,
    airports,
    fields,
    runways,
    downtowns: downtowns.slice(0, 6),
    pairs: tpairs,
    transit: index.feeds || [],
    commuters,
    labels,
    ...(wide ? { wide: true } : {}),
    built: region.built || "",
    cut: regionId || true,
    home: towns[0] ? [towns[0][1], towns[0][2]] : downtowns[0]?.p || [0, 0],
  };
  const files = {
    "zones.json": zones,
    "commutes.z.bin": od,
    "trips.bin": trips.buffer,
    "buildings.bin": buildings.buffer,
    "streets.z.bin": streets.buffer,
    "walk.bin": walk.buffer,
    "base.json": base,
    "road.json": road,
    "limits.json": cityLimits,
    ...(railsOut ? { "rails.json": railsOut } : {}),
    ...(aeroOut ? { "aeroways.json": aeroOut } : {}),
    ...(elevation ? { "elevation.z.bin": elevation.buffer } : {}),
  };
  return { area, files, tiles: tilesFor(index, keep) };
}
const ringPairs = (rg) => {
  const out = [];
  for (let q = 0; q < rg.length; q += 2) out.push([rg[q], rg[q + 1]]);
  return out;
};

// The tile names a set of districts needs.
export function tilesFor(index, keep) {
  const T = index.tile,
    out = new Set();
  for (const k of keep) {
    const i = Math.round(k / 100000),
      j = k - i * 100000;
    out.add(fdiv(i, T) + "_" + fdiv(j, T));
  }
  return [...out].sort();
}

// Everything a cut needs, fetched from the region's files (get(name) -> Response).
export async function load(index, ring, get) {
  const got = districtsOf(index, ring);
  if (!got) return null;
  const names = tilesFor(index, got.keep);
  const gun = async (res) => new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const tiles = new Map();
  await Promise.all(
    names.map(async (n) => {
      const res = await get("cut-" + n + ".bin");
      if (!res.ok) throw Error("tile " + n);
      tiles.set(n, readTile(await gun(res)));
    }),
  );
  const json = (n) => get(n).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [region, limits, rails, aero, elev] = await Promise.all([
    json("area.json"),
    json("limits.json"),
    json("rails.json"),
    json("aeroways.json"),
    get("elevation.z.bin").then((r) => (r.ok ? gun(r) : null)).catch(() => null),
  ]);
  return { tiles, region, limits: limits || [], rails, aero, heights: elev ? new Int16Array(elev) : null };
}

// The game's way in (boot.mjs): a cut map's area and files from its row in the
// Lab's queue (functions/api/right-of-way/areas.mjs, state "cut").
export async function cutArea(st, id, fetcher = fetch) {
  const base = "/api/right-of-way/area-file/" + st.cut + "/";
  const res = await fetcher(base + "cut-index.json");
  if (!res.ok) return null;
  const index = await res.json(),
    // The region's other files at this build's stamp (a region can be rebuilt).
    get = (n) => fetcher(base + n + "?v=" + encodeURIComponent(index.stamp || "")),
    t0 = performance.now(),
    got = await load(index, st.ring, get);
  if (!got) return null;
  const out = cut(index, got.tiles, st.ring, { id, name: st.name, anchors: st.anchors?.length ? st.anchors : null, regionId: st.cut, ...got });
  // The forecast worker reads city limits by address.
  out.area.urls = { "limits.json": URL.createObjectURL(new Blob([JSON.stringify(out.files["limits.json"])], { type: "application/json" })) };
  out.area.cutMs = Math.round(performance.now() - t0);
  return out;
}
