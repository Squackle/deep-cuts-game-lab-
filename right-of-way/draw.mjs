// Draw: pick any US area to play, from the main menu (menu.mjs). Search a town
// or a two-city region, or draw round the area by hand on the map; the Lab
// asks for it to be built (functions/api/right-of-way/areas.mjs) and this
// shows how the build goes until the map is ready to play (?area=<id>).
// US outline: us-map.json; towns: us-places.json (both from area.py us).

import { art, rotate } from "./loading.mjs";

import { MAX_KM2, MAX_PEOPLE } from "./limits.mjs";
import { districtsOf } from "./cut.mjs";
export { MAX_KM2, MAX_PEOPLE };
export function peopleIn(ring, places) {
  let w = 180, e = -180, s = 90, n = -90, sum = 0;
  for (const [x, y] of ring) (w = Math.min(w, x)), (e = Math.max(e, x)), (s = Math.min(s, y)), (n = Math.max(n, y));
  for (const p of places) if (p[2] >= w && p[2] <= e && p[3] >= s && p[3] <= n && inRing(ring, [p[2], p[3]])) sum += p[4];
  return sum;
}
export const listKey = "right-of-way.areas.1";
const API = "/api/right-of-way/areas";
// The rail region a shape lies inside, if one is cut into tiles (cut.mjs): the
// game then cuts the map from it in seconds instead of building it.
export async function regionFor(ring, corridors, fetcher = fetch) {
  const r = ring.map(([lon, lat]) => [Math.round(lon * 1000) / 1000, Math.round(lat * 1000) / 1000]);
  for (const c of corridors) {
    if (!r.every((p) => c.outline.some((o) => inRing(o, p)))) continue;
    try {
      const res = await fetcher("/api/right-of-way/area-file/" + c.id + "/cut-index.json");
      if (res.ok && districtsOf(await res.json(), r)) return c.id;
    } catch {}
  }
  return null;
}

// Two-city regions that could anchor high-speed rail, US only for now: each
// map is built from US Census data. [name, [lon, lat], [lon, lat]].
export const regions = [
  ["Austin–San Antonio", [-97.743, 30.267], [-98.494, 29.424]],
  ["Dallas–Fort Worth", [-96.797, 32.777], [-97.331, 32.755]],
  ["Houston–Galveston", [-95.37, 29.76], [-94.797, 29.301]],
  ["Portland–Seattle", [-122.676, 45.523], [-122.335, 47.608]],
  ["Bay Area", [-122.419, 37.775], [-121.886, 37.338]],
  ["Los Angeles–San Diego", [-118.244, 34.052], [-117.161, 32.716]],
  ["Phoenix–Tucson", [-112.074, 33.448], [-110.975, 32.222]],
  ["Kansas City–St. Louis", [-94.579, 39.1], [-90.199, 38.627]],
  ["Denver–Boulder", [-104.99, 39.739], [-105.27, 40.015]],
  ["Minneapolis–St. Paul", [-93.265, 44.978], [-93.09, 44.954]],
  ["Chicago–Milwaukee", [-87.63, 41.878], [-87.906, 43.039]],
  ["New York–Philadelphia", [-74.006, 40.713], [-75.165, 39.953]],
  ["Washington–Baltimore", [-77.037, 38.907], [-76.612, 39.29]],
  ["Boston–Providence", [-71.059, 42.36], [-71.413, 41.824]],
  ["Raleigh–Durham", [-78.638, 35.78], [-78.899, 35.994]],
  ["Tampa–Orlando", [-82.458, 27.951], [-81.379, 28.538]],
  ["Salt Lake City–Provo", [-111.891, 40.761], [-111.659, 40.234]],
  ["Cleveland–Akron", [-81.694, 41.499], [-81.519, 41.081]],
  ["Atlanta", [-84.388, 33.749]],
  ["Miami–Fort Lauderdale", [-80.192, 25.762], [-80.137, 26.122]],
].map(([name, a, b]) => ({ name, anchors: b ? [a, b] : [a] }));

// Map maths: lon/lat <-> km on a plane at the area's latitude.
const K = 111.32;
const kmOf = ([lon, lat], lat0) => [lon * K * Math.cos((lat0 * Math.PI) / 180), -lat * 110.9];
export function km2(ring) {
  if (ring.length < 3) return 0;
  const lat0 = ring.reduce((a, p) => a + p[1], 0) / ring.length,
    pts = ring.map((p) => kmOf(p, lat0));
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  return Math.abs(a / 2);
}
// A drawn area's name: "Seattle–Eugene" when it is long (the biggest town near
// each end), else "Austin area" after the biggest town in it. places are
// [name, state, lon, lat, people], biggest first.
export function nameFor(ring, places) {
  const inside = places.filter((p) => inRing(ring, [p[2], p[3]]));
  if (!inside.length) return { name: "Your area", anchors: [] };
  const lat0 = ring.reduce((a, p) => a + p[1], 0) / ring.length,
    pts = ring.map((p) => kmOf(p, lat0));
  let far = 0,
    ends = [0, 0];
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) {
      const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
      if (d > far) (far = d), (ends = [i, j]);
    }
  const big = inside[0],
    one = { name: big[0] + " area", anchors: [[big[2], big[3]]] };
  if (far < 120) return one;
  const near = (e) =>
    inside.find((p) => {
      const q = kmOf([p[2], p[3]], lat0);
      return Math.hypot(q[0] - pts[e][0], q[1] - pts[e][1]) < far * 0.16;
    });
  const a = near(ends[0]),
    b = near(ends[1]);
  if (!a || !b || a === b) return one;
  // West or north first, as people say Seattle–Portland and Dallas–Houston.
  const [w, e] = Math.abs(a[3] - b[3]) > Math.abs(a[2] - b[2]) ? (a[3] > b[3] ? [a, b] : [b, a]) : a[2] < b[2] ? [a, b] : [b, a];
  return { name: w[0] + "–" + e[0], anchors: [[w[2], w[3]], [e[2], e[3]]] };
}
// A circle round a town, bigger for bigger towns, as [lon, lat] points.
export function around([lon, lat], people) {
  const r = Math.min(45, Math.max(12, 12 + 18 * Math.sqrt(people / 1e6))),
    c = Math.cos((lat * Math.PI) / 180);
  // 16 corners: round enough, and few enough to drag.
  return Array.from({ length: 16 }, (_, k) => {
    const t = (k / 16) * 2 * Math.PI;
    return [lon + (r * Math.cos(t)) / (K * c), lat + (r * Math.sin(t)) / 110.9];
  }).map(round3);
}
// A band joining two towns, rounded at both ends, as wide as fits the limit.
export function band(a, b) {
  const lat0 = (a[1] + b[1]) / 2,
    c = Math.cos((lat0 * Math.PI) / 180),
    [ax, ay] = [a[0] * K * c, a[1] * 110.9],
    [bx, by] = [b[0] * K * c, b[1] * 110.9],
    len = Math.hypot(bx - ax, by - ay) || 1;
  // L * 2w + pi w^2 = cap at most, and never wider than 40 km a side.
  const w = Math.min(40, (-2 * len + Math.sqrt(4 * len * len + 4 * Math.PI * MAX_KM2 * 0.95)) / (2 * Math.PI)),
    ux = (bx - ax) / len,
    uy = (by - ay) / len,
    pts = [];
  const cap = ([x, y], from) => {
    for (let k = 0; k <= 6; k++) {
      const t = from + (k / 6) * Math.PI;
      pts.push([x + w * Math.cos(t), y + w * Math.sin(t)]);
    }
  };
  const ang = Math.atan2(uy, ux);
  cap([bx, by], ang - Math.PI / 2);
  cap([ax, ay], ang + Math.PI / 2);
  return pts.map(([x, y]) => round3([x / (K * c), y / 110.9]));
}
const round3 = ([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000];
// A drawn edge kept to about a metre, so a corner set at street level stays put.
const round5 = ([x, y]) => [Math.round(x * 1e5) / 1e5, Math.round(y * 1e5) / 1e5];
// Web Mercator, as the street map under the drawing uses: degrees of
// longitude for a latitude, so shapes sit on the streets at every zoom.
const merc = (lat) => (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI;
const unmerc = (m) => (Math.atan(Math.exp((m * Math.PI) / 180)) * 360) / Math.PI - 90;
// The street map: MapLibre (BSD-3-Clause, vendor/maplibre) with OpenFreeMap's
// OpenStreetMap tiles, free and with no key. Loaded once, the first time Draw
// opens; without it Draw keeps its own outline map.
const BASE_STYLE = "https://tiles.openfreemap.org/styles/dark";
let libre = null;
function loadLibre() {
  if (globalThis.maplibregl) return Promise.resolve(globalThis.maplibregl);
  return (libre ||= new Promise((ok, fail) => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = new URL("vendor/maplibre/maplibre-gl.css", import.meta.url).href;
    document.head.append(css);
    const js = document.createElement("script");
    js.src = new URL("vendor/maplibre/maplibre-gl.js", import.meta.url).href;
    js.onload = () => (globalThis.maplibregl ? ok(globalThis.maplibregl) : fail(Error("no map")));
    js.onerror = () => ((libre = null), fail(Error("no map")));
    document.head.append(js);
  }));
}
// Douglas-Peucker on [lon, lat] points, tolerance in degrees.
export function simplify(pts, tol) {
  if (pts.length < 4) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop();
    const [ax, ay] = pts[i],
      [bx, by] = pts[j],
      L = Math.hypot(bx - ax, by - ay);
    let best = -1,
      d = tol;
    for (let k = i + 1; k < j; k++) {
      // A closed loop's ends meet, so there it is the distance to that point.
      const e = L < 1e-8 ? Math.hypot(pts[k][0] - ax, pts[k][1] - ay) : Math.abs((bx - ax) * (ay - pts[k][1]) - (ax - pts[k][0]) * (by - ay)) / L;
      if (e > d) (d = e), (best = k);
    }
    if (best >= 0) {
      keep[best] = 1;
      stack.push([i, best], [best, j]);
    }
  }
  return pts.filter((_, k) => keep[k]);
}
// + dots at each edge's middle when the edge is long enough on screen (lot.mjs).
function mids(screen, r) {
  const out = [];
  for (let i = 0; i < screen.length; i++) {
    const a = screen[i],
      b = screen[(i + 1) % screen.length];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) >= r * 4.5) out.push({ i, p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] });
  }
  return out;
}
const inRing = (ring, [x, y]) => {
  let yes = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
    if (ring[i][1] > y !== ring[j][1] > y && x < ((ring[j][0] - ring[i][0]) * (y - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) yes = !yes;
  return yes;
};
const fold = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// Search: towns whose name starts with the words typed (biggest first), and
// the two-city regions any of them sits in or whose name matches.
export function suggest(q, places, max = 7, corridors = []) {
  const t = fold(q.trim()).replace(/,/g, " ").replace(/\s+/g, " ");
  if (t.length < 2) return [];
  const [name, st] = t.match(/^(.*?)(?:\s([a-z]{2}))?$/).slice(1);
  const towns = [];
  for (const p of places) {
    const n = fold(p[0]);
    if (n.startsWith(t) || (st && n.startsWith(name) && p[1].toLowerCase() === st)) towns.push(p);
    if (towns.length >= 40) break;
  }
  const near = (p, r) => r.anchors.some(([lon, lat]) => Math.hypot((p[2] - lon) * Math.cos((lat * Math.PI) / 180), p[3] - lat) < 0.45);
  const regionHits = regions.filter((r) => {
    const shape = r.anchors.length > 1 ? band(...r.anchors) : null;
    return fold(r.name).includes(t) || towns.slice(0, 1).some((p) => near(p, r) || (shape && inRing(shape, [p[2], p[3]])));
  });
  const out = towns.slice(0, max).map((p) => ({ kind: "town", name: p[0], state: p[1], p: [p[2], p[3]], people: p[4] }));
  for (const r of regionHits.slice(0, 2)) out.splice(Math.min(1, out.length), 0, { kind: "region", name: r.name, anchors: r.anchors });
  // Ready-made high-speed rail corridors (corridors.json): by name, or the top town inside one.
  const lines = corridors.filter((c) => fold(c.name).includes(t) || towns.slice(0, 1).some((p) => c.outline.some((r) => inRing(r, [p[2], p[3]]))));
  for (const c of lines.slice(0, 3).reverse()) out.splice(Math.min(1, out.length), 0, { kind: "corridor", ...c });
  return out.slice(0, max + 2);
}
// The area a pick draws: a circle round a town, or a band between two towns.
export const ringFor = (pick) =>
  pick.kind === "region"
    ? pick.anchors.length > 1
      ? band(...pick.anchors)
      : around(pick.anchors[0], 4e6)
    : around(pick.p, pick.people);

// Areas this device asked for: [{ id, name, km2, ring (small copy), at }].
export function readList(store = localStorage) {
  try {
    const v = JSON.parse(store.getItem(listKey) || "[]");
    return Array.isArray(v) ? v.filter((a) => a && /^[a-z0-9]{6,32}$/.test(a.id)) : [];
  } catch {
    return [];
  }
}
export function remember(entry, store = localStorage) {
  const list = readList(store).filter((a) => a.id !== entry.id);
  list.unshift(entry);
  try {
    store.setItem(listKey, JSON.stringify(list.slice(0, 12)));
  } catch {}
}
// Takes a drawn area off this device's list (its saves: saves.mjs forgetArea).
// The built map stays on the server for anyone else who drew it.
export function drop(id, store = localStorage) {
  try {
    store.setItem(listKey, JSON.stringify(readList(store).filter((a) => a.id !== id)));
  } catch {}
}

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const short = (n) => (n >= 1e6 ? +(n / 1e6).toFixed(1) + "M" : n >= 1e3 ? Math.round(n / 1e3) + "k" : String(n));
const svg = (d, s = 22) =>
  '<svg aria-hidden="true" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
const penPath = "M4 20l4-1 11-11-3-3L5 16zM14 6l3 3";
const play = "M7 4l13 8-13 8z";
const person = "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0";
const rail = "M7 3h10a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM4 10h16M8 21l2-4M16 21l-2-4";
const steps = { starting: "Starting", places: "Towns", commutes: "Commutes", trips: "Trips", "roads and water": "Roads", streets: "Streets", buildings: "Buildings", "rail and airports": "Rail · airports", "city limits": "City limits", terrain: "Terrain", done: "Ready" };

// The Draw screen inside the menu. open(id) shows a build already asked for.
export function openDraw({ el, store = localStorage, go = (u) => location.assign(u), onClose, id: watching = null, fetcher = fetch } = {}) {
  el.innerHTML =
    '<div class="dtop"><button id="d-back" class="mround" aria-label="Back">‹</button>' +
    '<div class="dsearch"><input id="d-q" type="search" placeholder="Town or region" autocomplete="off" aria-label="Town or region" /><div id="d-list" role="listbox" hidden></div></div></div>' +
    '<div class="dview"><div id="d-base" aria-hidden="true"></div><canvas id="d-map" aria-label="Map of the US"></canvas></div>' +
    '<div class="dbar"><button id="d-pen" class="mround" title="Draw round an area" aria-label="Draw round an area" aria-pressed="false">' +
    svg(penPath) +
    '</button><button id="d-clear" class="mround" title="Clear" aria-label="Clear the shape" hidden>' +
    svg("M6 6l12 12M18 6L6 18") +
    '</button><div id="d-size"></div><button id="d-go" class="primary" disabled>' +
    svg("M12 3v12M6 9l6 6 6-6M4 21h16") +
    "<span>Build</span></button></div>" +
    '<div id="d-status" hidden></div>';
  const canvas = $("d-map"),
    g = canvas.getContext("2d");
  let states = [],
    places = [],
    ring = [],
    name = "",
    anchors = [],
    drawing = null,
    pen = false,
    timer = 0,
    stopLines = () => {},
    crowded = false,
    corridors = [],
    ready = null, // a map that needs no build (Austin, a corridor): { url, extra }
    extra = [];
  // View: centre lon/lat and px per degree of latitude at the centre, in Web
  // Mercator to match the street map (px per degree of longitude, s, is the
  // same everywhere on screen).
  const view = { lon: -97, lat: 38.5, z: 9 };
  const cosv = () => Math.cos((view.lat * Math.PI) / 180);
  const toPx = ([lon, lat]) => {
    const s = view.z * cosv();
    return [canvas.clientWidth / 2 + (lon - view.lon) * s, canvas.clientHeight / 2 - (merc(lat) - merc(view.lat)) * s];
  };
  const toLl = ([x, y]) => {
    const s = view.z * cosv();
    return [view.lon + (x - canvas.clientWidth / 2) / s, unmerc(merc(view.lat) - (y - canvas.clientHeight / 2) / s)];
  };
  // Moves the centre to ll, keeping the map's scale.
  const recentre = (ll) => {
    const s = view.z * cosv();
    view.lon = ll[0];
    view.lat = Math.max(-80, Math.min(80, ll[1]));
    view.z = s / cosv();
  };
  // Street level: about 16 px a metre-wide street, zoom 17.
  const ZMAX = 300000;
  let base = null;
  function sync() {
    if (!base) return;
    const s = view.z * cosv();
    base.jumpTo({ center: [view.lon, view.lat], zoom: Math.log2((s * 360) / 512) });
  }
  loadLibre()
    .then((ml) => {
      if (!document.body.contains(canvas)) return;
      base = new ml.Map({
        container: $("d-base"),
        style: BASE_STYLE,
        interactive: false,
        attributionControl: { compact: false },
        fadeDuration: 0,
        center: [view.lon, view.lat],
        zoom: 2,
      });
      base.on("load", () => (el.classList.add("streets"), paint()));
      base.on("error", () => {});
      sync();
    })
    .catch(() => {});
  function fit(pts, pad = 0.15) {
    const lons = pts.map((p) => p[0]),
      lats = pts.map((p) => p[1]);
    view.lon = (Math.min(...lons) + Math.max(...lons)) / 2;
    view.lat = (Math.min(...lats) + Math.max(...lats)) / 2;
    const w = (Math.max(...lons) - Math.min(...lons)) * cosv() || 0.5,
      h = Math.max(...lats) - Math.min(...lats) || 0.5;
    view.z = Math.min(ZMAX, Math.min(canvas.clientWidth / w, canvas.clientHeight / h) * (1 - 2 * pad));
  }
  function size() {
    const r = window.devicePixelRatio || 1;
    canvas.width = Math.round(canvas.clientWidth * r);
    canvas.height = Math.round(canvas.clientHeight * r);
    g.setTransform(r, 0, 0, r, 0, 0);
  }
  let queued = false;
  const paint = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => ((queued = false), draw()));
  };
  function draw() {
    const W = canvas.clientWidth,
      H = canvas.clientHeight;
    g.clearRect(0, 0, W, H);
    sync();
    // Over the street map only the state lines stay, faint, as it has its own
    // towns and names.
    const streets = el.classList.contains("streets");
    g.lineJoin = "round";
    g.fillStyle = streets ? "transparent" : "#ffffff12";
    g.strokeStyle = streets ? "#9fc2c680" : "#9fc2c6";
    g.lineWidth = 1;
    for (const st of streets && view.z > 400 ? [] : states)
      for (const r of st.r) {
        g.beginPath();
        for (let i = 0; i < r.length; i += 2) {
          const [x, y] = toPx([r[i] / 100, r[i + 1] / 100]);
          i ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.closePath();
        g.fill();
        g.stroke();
      }
    // Towns: dots sized by people, names for the big ones once zoomed in.
    const min = view.z < 15 ? 500000 : view.z < 40 ? 100000 : view.z < 120 ? 20000 : view.z < 300 ? 5000 : 1000;
    g.font = "600 12px system-ui, sans-serif";
    g.textAlign = "center";
    const named = [];
    for (const p of streets ? [] : places) {
      if (p[4] < min) break;
      const [x, y] = toPx([p[2], p[3]]);
      if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
      g.fillStyle = "#9fc2c6";
      g.beginPath();
      g.arc(x, y, Math.max(1.5, Math.min(6, Math.sqrt(p[4]) / 300)), 0, 7);
      g.fill();
      if (p[4] >= min * 8 && named.every(([a, b]) => Math.abs(a - x) > 90 || Math.abs(b - y) > 20)) {
        named.push([x, y]);
        g.fillStyle = "#dbe8e9";
        g.fillText(p[0], x, y - 8);
      }
    }
    // A corridor's other pieces (a metro apart from the main shape).
    for (const r of drawing ? [] : extra) {
      g.beginPath();
      r.forEach((p, i) => (i ? g.lineTo(...toPx(p)) : g.moveTo(...toPx(p))));
      g.closePath();
      g.fillStyle = "#ff693d38";
      g.strokeStyle = "#ff693d";
      g.lineWidth = 2.5;
      g.fill();
      g.stroke();
    }
    const pts = drawing || ring;
    if (pts.length > 1) {
      const over = km2(pts) > MAX_KM2 || (!drawing && crowded);
      g.beginPath();
      pts.forEach((p, i) => (i ? g.lineTo(...toPx(p)) : g.moveTo(...toPx(p))));
      if (!drawing) g.closePath();
      // A lighter fill over the street map, so its streets read through it.
      g.fillStyle = over ? "#ff3b3044" : el.classList.contains("streets") ? "#ff693d1c" : "#ff693d38";
      g.strokeStyle = over ? "#ff5a50" : "#ff693d";
      g.lineWidth = 2.5;
      if (!drawing) g.fill();
      g.stroke();
      // Corners and + dots while the shape can be stretched.
      if (!drawing && !el.classList.contains("following") && !ready && ring.length > 2) {
        const s = ring.map(toPx);
        g.fillStyle = "#fff";
        g.strokeStyle = over ? "#ff5a50" : "#ff693d";
        g.lineWidth = 2;
        for (const [x, y] of s) {
          g.beginPath();
          g.arc(x, y, 6, 0, 7);
          g.fill();
          g.stroke();
        }
        // + dots: small orange rings with a cross, apart from the grey town dots.
        g.lineWidth = 1.6;
        for (const m of mids(s, 11)) {
          const [x, y] = m.p;
          g.fillStyle = "#1d2f38";
          g.beginPath();
          g.arc(x, y, 5.5, 0, 7);
          g.fill();
          g.stroke();
          g.beginPath();
          g.moveTo(x - 2.6, y);
          g.lineTo(x + 2.6, y);
          g.moveTo(x, y - 2.6);
          g.lineTo(x, y + 2.6);
          g.stroke();
        }
      }
    }
  }
  function setRing(r, n = "", a = []) {
    ring = r;
    name = n;
    anchors = a;
    meter();
    paint();
  }
  // Size against the limit, live while a shape is stretched.
  function meter() {
    const k = km2(ring),
      n = ring.length > 2 ? peopleIn(ring, places) : 0,
      crowd = n / MAX_PEOPLE > k / MAX_KM2,
      over = k > MAX_KM2 || n > MAX_PEOPLE,
      _ = (crowded = n > MAX_PEOPLE),
      f = Math.min(1, Math.max(k / MAX_KM2, n / MAX_PEOPLE));
    // The meter fills by whichever limit is closer: ground or people.
    $("d-size").innerHTML = ring.length
      ? '<b class="' + (k > MAX_KM2 ? "over" : "") + '">' + Math.round(k).toLocaleString("en-US") + "</b><small> / " + MAX_KM2.toLocaleString("en-US") + " km²</small>" +
        // People show only once they, not ground, are close to the limit.
        (crowd && n > MAX_PEOPLE / 2
          ? ' <span class="dpeople' + (n > MAX_PEOPLE ? " over" : "") + '">' + svg(person, 13) + short(n) + "<small> / " + short(MAX_PEOPLE) + "</small></span>"
          : "") +
        '<i class="dmeter' + (over ? " over" : f > 0.8 ? " near" : "") + '"><u style="width:' + (100 * f).toFixed(1) + '%"></u></i>'
      : '<small class="dhint">Tap the map</small>';
    $("d-clear").hidden = !ring.length;
    $("d-go").disabled = !ring.length || over || k < 40;
  }

  // Pointer. A tap on empty map drops a shape there, like a development lot:
  // drag a corner to stretch it, drag a + dot to add a corner, drag inside to
  // move it, hold a corner to remove it. Elsewhere a drag pans; the pen draws
  // round an area by hand; two fingers or the wheel zoom.
  const touches = new Map();
  let pinch = null,
    edit = null,
    held = 0;
  const grab = (e) => (e.pointerType === "mouse" ? 11 : 22);
  function hitShape(q, r) {
    if (ring.length < 3) return null;
    const s = ring.map(toPx);
    let best = null,
      near = r;
    s.forEach((p, i) => {
      const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (d < near) (near = d), (best = { kind: "corner", i });
    });
    if (best) return best;
    near = r * 0.9;
    for (const m of mids(s, r)) {
      const d = Math.hypot(m.p[0] - q[0], m.p[1] - q[1]);
      if (d < near) (near = d), (best = { kind: "mid", i: m.i });
    }
    return best || (inRing(s, q) ? { kind: "body" } : null);
  }
  // Commit an edit: tidy the points, name the shape, update the meter.
  function settle() {
    const r = ring.map(round5);
    const n = nameFor(r, places);
    setRing(r, n.name, n.anchors);
  }
  // Leave a ready-made map: what is on screen is a new shape to build.
  function unready() {
    if (!ready) return;
    ready = null;
    extra = [];
    el.classList.remove("ready");
    $("d-status").hidden = true;
    $("d-status").innerHTML = "";
  }
  function drop(q) {
    unready();
    // About 70 px across on screen, 5 to 40 km from the middle.
    const [lon, lat] = toLl(q),
      c = Math.cos((lat * Math.PI) / 180),
      km = Math.max(5, Math.min(40, (70 / view.z) * 110.9));
    ring = Array.from({ length: 8 }, (_, k) => {
      const a = ((k + 0.5) / 8) * 2 * Math.PI;
      return [lon + (km * Math.cos(a)) / (K * c), lat + (km * Math.sin(a)) / 110.9];
    });
    settle();
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    const q = [e.offsetX, e.offsetY];
    touches.set(e.pointerId, q);
    clearTimeout(held);
    if (touches.size === 2) {
      drawing = null;
      edit = null;
      const [a, b] = [...touches.values()];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: view.z, mid: toLl([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]) };
      return;
    }
    if (pen) return void (drawing = [toLl(q)]);
    if (el.classList.contains("following") || ready) return void (edit = { kind: "pan", at: q });
    const h = hitShape(q, grab(e));
    edit = { ...(h || { kind: "pan" }), at: q, moved: false, ring0: ring };
    if (h?.kind === "corner")
      held = setTimeout(() => {
        if (edit && !edit.moved && ring.length > 3) {
          ring = ring.filter((_, k) => k !== h.i);
          edit = null;
          settle();
        }
      }, 550);
    if (e.button === 2 && h?.kind === "corner" && ring.length > 3) {
      e.preventDefault();
      ring = ring.filter((_, k) => k !== h.i);
      edit = null;
      settle();
    }
  };
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.onpointermove = (e) => {
    const last = touches.get(e.pointerId);
    if (!last) return;
    const now = [e.offsetX, e.offsetY];
    touches.set(e.pointerId, now);
    if (pinch && touches.size === 2) {
      const [a, b] = [...touches.values()];
      view.z = Math.max(4, Math.min(ZMAX, (pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1])) / pinch.d));
      keep(pinch.mid, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
    } else if (drawing) drawing.push(toLl(now));
    else if (edit) {
      if (!edit.moved && Math.hypot(now[0] - edit.at[0], now[1] - edit.at[1]) < 6) return;
      edit.moved = true;
      clearTimeout(held);
      if (edit.kind === "mid") {
        ring = [...ring.slice(0, edit.i + 1), toLl(now), ...ring.slice(edit.i + 1)];
        edit = { kind: "corner", i: edit.i + 1, at: now, moved: true };
      }
      if (edit.kind === "corner" && ring.length < 400) ring = ring.map((p, k) => (k === edit.i ? toLl(now) : p));
      else if (edit.kind === "body") {
        const [a, b] = toLl(edit.at),
          [c, d] = toLl(now);
        ring = edit.ring0.map(([x, y]) => [x + c - a, y + d - b]);
      } else if (edit.kind === "pan") recentre(toLl([canvas.clientWidth / 2 - now[0] + last[0], canvas.clientHeight / 2 - now[1] + last[1]]));
      if (edit.kind !== "pan") meter();
    }
    paint();
  };
  canvas.onpointerup = canvas.onpointercancel = (e) => {
    touches.delete(e.pointerId);
    clearTimeout(held);
    if (touches.size < 2) pinch = null;
    if (drawing && touches.size === 0) {
      const r = simplify(drawing, 1.5 / view.z).map(round5);
      drawing = null;
      setPen(false);
      if (r.length >= 3 && km2(r) > 1) {
        unready();
        const n = nameFor(r, places);
        setRing(r.slice(0, 400), n.name, n.anchors);
      } else paint();
      return;
    }
    if (!edit || touches.size) return;
    const was = edit;
    edit = null;
    if (was.kind === "pan" && !was.moved && e.type === "pointerup" && !ring.length && !el.classList.contains("following")) drop([e.offsetX, e.offsetY]);
    else if (was.moved && was.kind !== "pan") settle();
  };
  canvas.onwheel = (e) => {
    e.preventDefault();
    const at = toLl([e.offsetX, e.offsetY]);
    view.z = Math.max(4, Math.min(ZMAX, view.z * Math.exp(-e.deltaY / 400)));
    keep(at, [e.offsetX, e.offsetY]);
    paint();
  };
  // After a zoom, moves the map so the point ll sits at screen q again.
  function keep(ll, q) {
    for (let k = 0; k < 3; k++) {
      const [x, y] = toPx(ll);
      recentre(toLl([canvas.clientWidth / 2 + x - q[0], canvas.clientHeight / 2 + y - q[1]]));
    }
  }
  function setPen(on) {
    pen = on;
    $("d-pen").setAttribute("aria-pressed", String(on));
    canvas.classList.toggle("pen", on);
  }
  $("d-pen").onclick = () => setPen(!pen);
  $("d-clear").onclick = () => (unready(), ($("d-q").value = ""), setRing([]));
  $("d-back").onclick = () => {
    clearTimeout(timer);
    stopLines();
    onClose?.();
  };

  // Search box.
  const list = $("d-list");
  let hits = [];
  $("d-q").oninput = () => {
    hits = suggest($("d-q").value, places, 7, corridors);
    list.hidden = !hits.length;
    list.innerHTML = hits
      .map(
        (h, i) =>
          '<button role="option" data-i="' +
          i +
          '" class="' +
          h.kind +
          '">' +
          (h.kind === "corridor"
            ? svg(rail, 18)
            : h.kind === "region"
              ? svg("M5 18a2 2 0 1 0 0-4 2 2 0 0 0 0 4M19 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4M6.5 14.5l11-6", 18)
              : svg("M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z", 18)) +
          "<b>" +
          esc(h.name) +
          "</b><small>" +
          (h.kind === "corridor" ? "Ready · " + short(h.commuters) + " " + svg(person, 12) : h.kind === "region" ? "Region" : esc(h.state) + " · " + short(h.people)) +
          "</small></button>",
      )
      .join("");
  };
  // A map that is already built: its shape, and Play in place of Build.
  function showReady(h, r, url, more = []) {
    $("d-q").value = h.name;
    setRing(r, h.name, h.anchors || []);
    extra = more;
    ready = { url };
    el.classList.add("ready");
    fit([r, ...more].flat());
    $("d-go").disabled = true;
    const box = $("d-status");
    box.hidden = false;
    box.innerHTML = '<div class="dprog"><b>' + esc(h.name) + '</b><small>Ready</small><i><u style="width:100%"></u></i></div><button id="d-play" class="primary">' + svg(play) + "<span>Play</span></button>";
    $("d-play").onclick = () => {
      if (h.kind === "corridor") remember({ id: h.id, name: h.name, km2: h.km2, ring: simplify(r, 0.02), full: r, at: Date.now(), ready: true }, store);
      go(url);
    };
    paint();
  }
  const pickHit = (h) => {
    list.hidden = true;
    ready = null;
    extra = [];
    el.classList.remove("ready");
    if (h.kind === "corridor") {
      const [main, ...more] = [...h.outline].sort((a, b) => km2(b) - km2(a));
      return showReady(h, main, location.pathname + "?area=" + h.id + "&play", more);
    }
    // Austin–San Antonio is the game's own map: nothing to build.
    if (h.kind === "region" && h.name === regions[0].name) return showReady(h, ringFor(h), location.pathname + "?play");
    $("d-status").hidden = true;
    $("d-q").value = h.kind === "region" ? h.name : h.name + ", " + h.state;
    const r = ringFor(h);
    setRing(r, h.kind === "region" ? h.name : h.name, h.kind === "region" ? h.anchors : [h.p]);
    fit(r);
    paint();
  };
  list.onclick = (e) => {
    const b = e.target.closest("button");
    if (b) pickHit(hits[+b.dataset.i]);
  };
  $("d-q").onkeydown = (e) => {
    if (e.key === "Enter" && hits[0]) pickHit(hits[0]);
    if (e.key === "Escape") list.hidden = true;
  };

  // Build and follow.
  async function follow(id) {
    clearTimeout(timer);
    let st;
    try {
      st = await (await fetcher(API + "?id=" + id)).json();
    } catch {
      st = { state: "offline" };
    }
    showStatus(id, st);
    if (st.state === "queued" || st.state === "building" || st.state === "offline") timer = setTimeout(() => follow(id), 15000);
  }
  function showStatus(id, st) {
    const box = $("d-status");
    box.hidden = false;
    el.classList.add("following");
    const of = st.of || 9,
      done = st.state === "ready" ? of : st.done || 0;
    const line =
      st.state === "ready"
        ? "Ready"
        : st.state === "building"
          ? steps[st.step] || st.step
          : st.state === "queued"
            ? "In line" + (st.ahead ? " · " + st.ahead + " ahead" : "")
            : st.state === "failed"
              ? "Couldn't build: " + (st.why || "")
              : st.state === "offline"
                ? "Can't reach the Lab. Trying again."
                : "Not found";
    // While it waits or builds: the little scene and a light line above the bar.
    const busy = st.state === "queued" || st.state === "building" || st.state === "offline";
    if (busy && !$("d-load")) {
      box.innerHTML = '<div id="d-load">' + art() + '<p id="d-line"></p></div><div id="d-row"></div>';
      stopLines = rotate($("d-line"));
    } else if (!busy && $("d-load")) {
      stopLines();
      box.innerHTML = '<div id="d-row"></div>';
    } else if (!$("d-row")) box.innerHTML = '<div id="d-row"></div>';
    $("d-row").innerHTML =
      '<div class="dprog' + (st.state === "queued" || st.state === "offline" ? " wait" : "") + '"><b>' +
      esc(st.name || name || "Your map") +
      "</b><small>" +
      esc(line) +
      '</small><i><u style="width:' +
      Math.round((100 * done) / of) +
      '%"></u></i></div>' +
      (st.state === "ready"
        ? '<button id="d-play" class="primary">' + svg(play) + "<span>Play</span></button>"
        : st.state === "failed"
          ? '<button id="d-retry">Try again</button>'
          : "");
    if (st.state === "ready") {
      const entry = readList(store).find((a) => a.id === id);
      if (entry) remember({ ...entry, ready: true, name: st.name || entry.name, km2: st.km2 || entry.km2 }, store);
      $("d-play").onclick = () => go(location.pathname + "?area=" + id + "&play");
    }
    if (st.state === "failed") $("d-retry").onclick = () => ask({ retry: true, ring: readList(store).find((a) => a.id === id)?.full });
  }
  async function ask(extra = {}) {
    $("d-go").disabled = true;
    try {
      const region = extra.retry ? null : await regionFor(ring, corridors, fetcher);
      const res = await fetcher(API, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ring, name, anchors, ...(region ? { region } : {}), ...extra }),
      });
      const st = await res.json();
      if (!res.ok || !st.id) throw Error(st.error || "Couldn't ask for the map.");
      remember({ id: st.id, name: st.name || name, km2: Math.round(km2(extra.ring || ring)), ring: simplify(extra.ring || ring, 0.02), full: extra.ring || ring, at: Date.now() }, store);
      watching = st.id;
      history.replaceState(null, "", location.pathname + "?draw=" + st.id);
      showStatus(st.id, st);
      timer = setTimeout(() => follow(st.id), 15000);
    } catch (err) {
      $("d-size").innerHTML = '<span class="derr">' + esc(err.message) + "</span>";
      $("d-go").disabled = false;
    }
  }
  $("d-go").onclick = () => ask();

  // The map keeps its pixels in step with its box (a status bar below it
  // changes its height, as does turning a phone).
  new ResizeObserver(() => (size(), paint())).observe(canvas);
  size();
  meter();
  if (watching) {
    const mine = readList(store).find((a) => a.id === watching);
    if (mine?.ring) (ring = mine.full || mine.ring), (name = mine.name), fit(ring);
    follow(watching);
  }
  paint();
  Promise.all([
    fetcher(new URL("us-map.json", import.meta.url)).then((r) => r.json()),
    fetcher(new URL("us-places.json", import.meta.url)).then((r) => r.json()),
    fetcher(new URL("corridors.json", import.meta.url))
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => []),
  ])
    .then(([s, p, c]) => {
      states = s;
      places = p;
      corridors = Array.isArray(c) ? c : [];
      paint();
      if ($("d-q").value) $("d-q").oninput();
    })
    .catch(() => {});
  const api = { pick: pickHit, setRing, stop: () => (clearTimeout(timer), stopLines()), get ring() { return ring; }, screen: () => ring.map(toPx) };
  el.draw = api; // for the browser checks
  return api;
}
