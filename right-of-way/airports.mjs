// Airports: real air passengers become trips to and from each terminal, and
// real runways are drawn black. Nothing at grade or in the air may cross a
// runway: surface track, elevated track, bus roads and stations stay off it,
// while cut & cover and deep tunnels pass underneath. Pure; a drawn area
// (area.mjs) brings its own airports, airfields and runways.
//
// Passengers: FAA CY2025 final enplanements (ACAIS, Sept 24 2026), boardings
// only, so trips a day = 2 x enplanements / 365 (every boarding passenger came
// to the airport, and about as many land and leave it). Connecting passengers
// who never leave the terminal are not taken out.
// Runways: FAA runway end coordinates and widths as published on AirNav
// (FAA information, 2026). See sources.txt.
// p is the FAA airport reference point. terminal is where air passengers are
// picked up and dropped off: the middle of the terminal buildings as mapped
// in OpenStreetMap (aeroways.json; AUS Barbara Jordan Terminal, SAT
// Terminals A and B). The census puts an airport's jobs wherever its big
// census block happens to centre, often between the runways, so the jobs on
// the grounds are gathered here (gatherJobs): one station at the terminal
// doors serves both the travellers and the people who work there.
import { area } from "./area.mjs";
const austinAirports = [
  {
    code: "AUS",
    name: "Austin-Bergstrom",
    p: [7051, 8045],
    terminal: [7300, 7050],
    enplaned: 10651727,
    year: 2025,
  },
  {
    code: "SAT",
    name: "San Antonio International",
    p: [-70054, 81327],
    terminal: [-70390, 82140],
    enplaned: 5237816,
    year: 2025,
  },
];
// Some older map packs identify the largest terminal-shaped footprint,
// even when passenger service has moved. Use the passenger curb in the
// pack's own projection. Keep the same runway and apron checks at every airport.
// MSY: 1 Terminal Drive, north terminal (https://flymsy.com/directions/).
const passengerCurbs = new Map([["MSY", [-90.25698, 29.99715]]]);
export function passengerAirport(port, frame) {
  const curb = passengerCurbs.get(port.code);
  if (!curb || !frame?.origin || !frame.kx || !frame.ky) return port;
  const terminal = [
    Math.round((curb[0] - frame.origin[0]) * frame.kx),
    Math.round((frame.origin[1] - curb[1]) * frame.ky),
  ];
  return { ...port, terminal };
}
export const airports = area ? (area.airports || []).map(a => passengerAirport(a, area)) : austinAirports;
// The passenger airport whose terminal is within a short walk of p (air.walk,
// or r if smaller), or null. Air riders board only at stops at the terminal,
// so this is what serving an airport means.
export function servesAirport(p, r = air.walk) {
  const reach = Math.min(r, air.walk);
  for (const a of airports)
    if (Math.hypot(p[0] - a.terminal[0], p[1] - a.terminal[1]) < reach) return a;
  return null;
}
// Each passenger trip spreads over the region by where people live and work,
// fading with distance (metres). Luggage and unfamiliar routes cost transit
// riders extra minutes against the car.
// walk: how far a station may sit from the terminal doors and still serve it.
export const air = { reach: 20000, bags: 10, min: 0.01, walk: 400 };
export const daily = (a) => (a.enplaned * 2) / 365;
// Every airfield with runways drawn here, so no black runway goes unnamed.
// Only AUS and SAT have airline passengers.
const austinFields = {
  AUS: "Austin-Bergstrom",
  SAT: "San Antonio International",
  SSF: "Stinson",
  EDC: "Austin Executive",
  HYI: "San Marcos Regional",
  BAZ: "New Braunfels National",
  SKF: "Kelly Field",
  RND: "Randolph AFB",
  // Public airfields in the wider metro counties (OurAirports runway ends,
  // from FAA data; see sources.txt). Private ranch strips are left out.
  GTU: "Georgetown Executive",
  T74: "Taylor Municipal",
  RYW: "Lago Vista",
  "3R9": "Lakeway Airpark",
  "50R": "Lockhart Municipal",
  "84R": "Smithville Crawford",
  E70: "Seguin",
  "5C1": "Boerne Stage Field",
  "1T7": "Kestrel Airpark",
  "8T8": "San Geronimo Airpark",
  CVB: "Castroville Municipal",
  HDO: "South Texas Regional",
  "23R": "Devine Municipal",
  PEZ: "Pleasanton Municipal",
};
export const fields = area ? area.fields : austinFields;
// One map label per airfield: passenger airports show their trips a day just
// above the terminal, where riders get on and off; the rest show their name
// just above their runways. The fourth item is the short
// label for zoomed-out views, where airfields sit close together.
export function fieldLabels() {
  return Object.entries(fields).map(([code, name]) => {
    const own = runways.filter((r) => r[0] === code),
      xs = own.flatMap((r) => [r[2], r[4]]),
      ys = own.flatMap((r) => [r[3], r[5]]),
      port = airports.find((a) => a.code === code);
    return [
      "✈ " +
        code +
        " " +
        (port ? Math.round(daily(port) / 1000) + "k/day" : name),
      port ? port.terminal[0] : (Math.min(...xs) + Math.max(...xs)) / 2,
      port ? port.terminal[1] - 330 : Math.min(...ys) - 180,
      "✈ " + code,
    ];
  });
}
// [airport, runway, x1, y1, x2, y2, width in metres]
const austinRunways = [
  ["AUS", "18R/36L", 6141, 5920, 6227, 9655, 46],
  ["AUS", "18L/36R", 8213, 7006, 8276, 9749, 46],
  ["SAT", "4/22", -70146, 82484, -68461, 80520, 46],
  ["SAT", "13R/31L", -71655, 80320, -69726, 82041, 46],
  ["SAT", "13L/31R", -70898, 80591, -69647, 81709, 30],
  ["SSF", "10/28", -71211, 102965, -69733, 103296, 30],
  ["SSF", "14/32", -70350, 102631, -69640, 103667, 30],
  ["EDC", "13/31", 16361, -15150, 17744, -13934, 30],
  ["HYI", "8/26", -12939, 41609, -11013, 41537, 30],
  ["HYI", "13/31", -12258, 41030, -11008, 42192, 30],
  ["HYI", "17/35", -11073, 40513, -11014, 42102, 30],
  ["BAZ", "13/31", -29620, 61205, -28240, 62625, 30],
  ["BAZ", "17/35", -29011, 61825, -29031, 63460, 30],
  ["SKF", "16/34", -81415, 96222, -80342, 99575, 46],
  ["RND", "15L/33R", -51431, 80319, -50165, 82525, 61],
  ["RND", "15R/33L", -53096, 81184, -51830, 83390, 61],
  ["GTU", "11/29", 5481, -45957, 6562, -45325, 23],
  ["GTU", "18/36", 6282, -46456, 6185, -44937, 30],
  ["T74", "17/35", 28921, -34501, 28950, -33281, 23],
  ["RYW", "15/33", -22040, -26228, -21664, -25130, 15],
  ["3R9", "16/34", -24385, -10624, -24154, -9449, 21],
  ["50R", "18/36", 6832, 45602, 6794, 46822, 23],
  ["84R", "17/35", 55494, 25878, 55666, 27086, 23],
  ["E70", "18/36", -23893, 73183, -23884, 74225, 15],
  ["5C1", "17/35", -91905, 59546, -91746, 61064, 18],
  ["1T7", "13/31", -66277, 50207, -65554, 50766, 12],
  ["8T8", "17/35", -101846, 83441, -101846, 84351, 12],
  ["CVB", "16/34", -107189, 101817, -106696, 103259, 23],
  ["HDO", "04/22", -138999, 101085, -137841, 99921, 46],
  ["HDO", "08/26", -139162, 100143, -138100, 100138, 23],
  ["HDO", "13/31", -139153, 100398, -137960, 101591, 46],
  ["HDO", "17/35", -137898, 99877, -137898, 101717, 30],
  ["HDO", "17R/35L", -138989, 100254, -138989, 101241, 43],
  ["23R", "17/35", -115751, 124652, -115645, 125672, 18],
  ["PEZ", "16/34", -75154, 145002, -74807, 146177, 23],
];
export const runways = area ? area.runways : austinRunways;
// Distance from point p to segment a-b.
function toSegment([px, py], ax, ay, bx, by) {
  const dx = bx - ax,
    dy = by - ay,
    len = dx * dx + dy * dy,
    t = len
      ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len))
      : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
function crossing(ax, ay, bx, by, cx, cy, dx, dy) {
  const d1 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax),
    d2 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax),
    d3 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx),
    d4 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  return d1 * d2 < 0 && d3 * d4 < 0;
}
// The runway a point sits on (pad metres beyond its edge), or null.
export function runwayAt(p, pad = 0) {
  for (const r of runways)
    if (toSegment(p, r[2], r[3], r[4], r[5]) <= r[6] / 2 + pad) return r;
  return null;
}
// The first runway the segment a-b touches, or null.
export function crosses(a, b, strips = runways) {
  const minX = Math.min(a[0], b[0]),
    maxX = Math.max(a[0], b[0]),
    minY = Math.min(a[1], b[1]),
    maxY = Math.max(a[1], b[1]);
  for (const r of strips) {
    const half = r[6] / 2;
    if (
      Math.max(r[2], r[4]) + half < minX ||
      Math.min(r[2], r[4]) - half > maxX ||
      Math.max(r[3], r[5]) + half < minY ||
      Math.min(r[3], r[5]) - half > maxY
    )
      continue;
    if (
      crossing(a[0], a[1], b[0], b[1], r[2], r[3], r[4], r[5]) ||
      toSegment(a, r[2], r[3], r[4], r[5]) <= half ||
      toSegment(b, r[2], r[3], r[4], r[5]) <= half ||
      toSegment([r[2], r[3]], a[0], a[1], b[0], b[1]) <= half ||
      toSegment([r[4], r[5]], a[0], a[1], b[0], b[1]) <= half
    )
      return r;
  }
  return null;
}
// Airport grounds: the land an airport holds, which no development may use
// (stations still may, as near the terminal as air.walk). The map's building
// footprints leave out terminals, aprons and hangars, so open-looking land at
// an airport was being built on. Each airport's grounds are drawn around its
// runway ends and terminal, widened by grounds.pad: the airfield and its
// terminal area, not every acre of the property.
export const grounds = { pad: 450 };
function hull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]),
    lo = [],
    hi = [];
  for (const v of p) {
    while (lo.length >= 2 && turn(lo.at(-2), lo.at(-1), v) <= 0) lo.pop();
    lo.push(v);
  }
  for (const v of p.reverse()) {
    while (hi.length >= 2 && turn(hi.at(-2), hi.at(-1), v) <= 0) hi.pop();
    hi.push(v);
  }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}
export const airportGrounds = [...new Set(runways.map((r) => r[0]))].map((code) => {
  const ends = runways.filter((r) => r[0] === code).flatMap((r) => [[r[2], r[3]], [r[4], r[5]]]),
    t = airports.find((a) => a.code === code)?.terminal,
    pts = (t ? [...ends, t] : ends).flatMap(([x, y]) =>
      Array.from({ length: 12 }, (_, k) => [
        Math.round(x + grounds.pad * Math.cos((k * Math.PI) / 6)),
        Math.round(y + grounds.pad * Math.sin((k * Math.PI) / 6)),
      ]),
    );
  const ring = hull(pts),
    xs = ring.map((v) => v[0]),
    ys = ring.map((v) => v[1]);
  return { code, ring, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
});
// OpenStreetMap's airport grounds, buildings and aprons (aeroways.json from
// aeroways.py), loaded at start. Where an airport has its mapped outline, that
// replaces the outline drawn around its runways. Rings arrive flat [x, y, ...].
export const aeroways = { buildings: [], aprons: [], airside: [] };
const pairs = (f) => {
  const out = [];
  for (let i = 0; i + 1 < f.length; i += 2) out.push([f[i], f[i + 1]]);
  return out;
};
const boxOf = (ring) => {
  const xs = ring.map((v) => v[0]),
    ys = ring.map((v) => v[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
export function setAeroways(d) {
  if (!d) return;
  const shape = (list) =>
    (list || []).filter((f) => f.length >= 6).map((f) => {
      const ring = pairs(f);
      return { ring, box: boxOf(ring) };
    });
  aeroways.buildings = shape(d.buildings);
  aeroways.aprons = shape(d.aprons);
  roadIndex = null;
  const mapped = new Set();
  for (const g of d.grounds || []) {
    if (!g.ring || g.ring.length < 6) continue;
    if (!mapped.has(g.code)) {
      mapped.add(g.code);
      for (let i = airportGrounds.length - 1; i >= 0; i--)
        if (airportGrounds[i].code === g.code) airportGrounds.splice(i, 1);
    }
    const ring = pairs(g.ring);
    airportGrounds.push({ code: g.code, ring, box: boxOf(ring), mapped: true });
  }
}
const inside = (ring, [x, y]) => {
  let yes = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i],
      [c, d] = ring[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) yes = !yes;
  }
  return yes;
};
// The airport whose grounds a site (a ring of points) touches, or null.
// Moves the census cells on a passenger airport's grounds that hold jobs
// (and next to no homes) onto its terminal. zones: [x, y] cells, changed in
// place; home, work: people living and working in each. Returns how many
// jobs moved, by airport code.
export function gatherJobs(zones, home, work) {
  const moved = {};
  for (const a of airports)
    for (const g of airportGrounds) {
      if (g.code !== a.code) continue;
      zones.forEach((z, i) => {
        if (work[i] < 10 || home[i] > 0.1 * work[i]) return;
        if (z[0] < g.box[0] || z[0] > g.box[2] || z[1] < g.box[1] || z[1] > g.box[3] || !inside(g.ring, z)) return;
        z[0] = a.terminal[0];
        z[1] = a.terminal[1];
        moved[a.code] = (moved[a.code] || 0) + work[i];
      });
    }
  return moved;
}
export function onGrounds(ring) {
  for (const g of airportGrounds) {
    const r = g.ring;
    if (ring.some((p) => inside(r, p)) || r.some((p) => inside(ring, p))) return g.code;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i],
        b = ring[(i + 1) % ring.length];
      for (let j = 0; j < r.length; j++) {
        const c = r[j],
          d = r[(j + 1) % r.length];
        if (crossing(a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1])) return g.code;
      }
    }
  }
  return null;
}
// Ground-level and elevated track, and every bus or BRT road, stay off runways.
export const underground = (mode, method) =>
  mode >= 2 && (method === "cut" || method === "deep");
// The runway a route's legs would cross, or null. legs: arrays of points.
export function blocked(legs, mode, method) {
  if (underground(mode, method)) return null;
  for (const leg of legs || [])
    for (let j = 1; j < (leg?.length || 0); j++) {
      // Buses already follow mapped streets. The airside grid includes
      // approach buffers and grass, so use actual footprints on roads.
      const r =
        mode < 2
          ? roadConflict(leg[j - 1], leg[j])
          : crosses(leg[j - 1], leg[j]) ||
            apronCrosses(leg[j - 1], leg[j]) ||
            // Viaducts may cross the airfield's grass and roads, not its tarmac
            // or buildings; track on the ground crosses none of it.
            airsideCrosses(leg[j - 1], leg[j], method === "elevated" ? TARMAC : AIRSIDE);
      if (r) return r;
    }
  return null;
}

// Aprons (where aircraft park and taxi, aeroways.json) are as closed as the
// runways: nothing at grade or in the air on them. Returned like a runway,
// [code, "apron"], for why().
const apronOf = (a) => [codeAt(a.ring[0]), "apron"];
function codeAt(p) {
  for (const g of airportGrounds) if (inside(g.ring, p)) return g.code;
  return "airport";
}
export function apronAt(p, pad = 0) {
  for (const a of aeroways.aprons) {
    const [x0, y0, x1, y1] = a.box;
    if (p[0] < x0 - pad || p[0] > x1 + pad || p[1] < y0 - pad || p[1] > y1 + pad) continue;
    if (inside(a.ring, p)) return apronOf(a);
    if (pad && a.ring.some((q, i) => { const n = a.ring[(i + 1) % a.ring.length]; return toSegment(p, q[0], q[1], n[0], n[1]) <= pad; })) return apronOf(a);
  }
  return null;
}
export function apronCrosses(a, b, aprons = aeroways.aprons) {
  const minX = Math.min(a[0], b[0]),
    maxX = Math.max(a[0], b[0]),
    minY = Math.min(a[1], b[1]),
    maxY = Math.max(a[1], b[1]);
  for (const ap of aprons) {
    const [x0, y0, x1, y1] = ap.box;
    if (x1 < minX || x0 > maxX || y1 < minY || y0 > maxY) continue;
    if (inside(ap.ring, a) || inside(ap.ring, b)) return apronOf(ap);
    const r = ap.ring;
    for (let i = 0; i < r.length; i++) {
      const p = r[i],
        q = r[(i + 1) % r.length];
      if (crossing(a[0], a[1], b[0], b[1], p[0], p[1], q[0], q[1])) return apronOf(ap);
    }
  }
  return null;
}
// Index only runway and apron bounds. TIGER edges are delta-encoded
// with signed bytes, so a 128 m margin covers the other endpoint even
// when a road crosses the cell boundary. No per-road graph allocation.
let roadIndex;
const roadCell = (x, y) => Math.floor(x / 1000) * 65536 + Math.floor(y / 1000);
function indexRoadConflicts() {
  const cells = new Map();
  function add([x0, y0, x1, y1], pad, kind, item) {
    for (let x = Math.floor((x0 - pad) / 1000); x <= Math.floor((x1 + pad) / 1000); x++)
      for (let y = Math.floor((y0 - pad) / 1000); y <= Math.floor((y1 + pad) / 1000); y++) {
        const key = roadCell(x * 1000, y * 1000);
        if (!cells.has(key)) cells.set(key, { strips: [], aprons: [] });
        cells.get(key)[kind].push(item);
      }
  }
  for (const r of runways) {
    const [, , x, y, u, v, width] = r;
    add([Math.min(x, u), Math.min(y, v), Math.max(x, u), Math.max(y, v)], 128 + width / 2, "strips", r);
  }
  for (const ap of aeroways.aprons) add(ap.box, 128, "aprons", ap);
  return cells;
}
export function roadZone(x, y) {
  return (roadIndex ??= indexRoadConflicts()).get(roadCell(x, y));
}
export function roadConflict(a, b, zone) {
  if (Math.abs(a[0] - b[0]) > 128 || Math.abs(a[1] - b[1]) > 128)
    return crosses(a, b) || apronCrosses(a, b);
  const cell = zone || roadZone(a[0], a[1]);
  return cell ? crosses(a, b, cell.strips) || apronCrosses(a, b, cell.aprons) : null;
}

// Airside: the whole airfield, where aircraft move (runways with their
// taxiways, aprons and the grass between), drawn light grey. Ground rail
// stays off the grid and tunnels pass under. Mapped bus roads use exact
// runway and apron boundaries instead (roadConflict above). Worked
// out on a 50 m grid over each airfield's grounds: a cell is airside within
// 200 m of a runway (taxiways run alongside) or 60 m of an apron, and
// anywhere else on the grounds more than 120 m from a public street and
// 300 m from the terminal. So the terminal and the airport roads that lead
// to it stay landside, and a line can reach the terminal along them.
// Tarmac (runways with the 200 m beside them for taxiways, aprons and 25 m
// round them, airport buildings) is closed to viaducts and stations too;
// the rest of the airside only to track on the ground, so a viaduct may run
// over the airport's roads and grass (Logan, Dec 23 2026: "The airfields
// can have elevated over the roads. They just can't go over the tarmac and
// stuff, and through the buildings").
export const side = { cell: 50, runway: 200, apron: 60, street: 120, terminal: 300, tarmacApron: 25, road: 20 };
export const AIRSIDE = 1,
  TARMAC = 2;
// streetNear(p, r): whether a public street (road.json, main roads,
// highways) runs within r metres of p. Fills aeroways.airside with one grid
// per airfield: { code, x0, y0, cell, w, h, air: Uint8Array } and its
// outlines (rings) for the map.
export function buildAirside(streetNear) {
  const out = [];
  for (const g of airportGrounds) {
    const { cell } = side,
      [bx0, by0, bx1, by1] = g.box,
      w = Math.ceil((bx1 - bx0) / cell),
      h = Math.ceil((by1 - by0) / cell),
      air = new Uint8Array(w * h),
      t = airports.find((a) => a.code === g.code)?.terminal,
      within = (a) => a.box[2] >= bx0 && a.box[0] <= bx1 && a.box[3] >= by0 && a.box[1] <= by1,
      aprons = aeroways.aprons.filter(within),
      halls = aeroways.buildings.filter(within),
      tarmac = new Uint8Array(w * h),
      near = (a, p, r) =>
        p[0] >= a.box[0] - r && p[0] <= a.box[2] + r && p[1] >= a.box[1] - r && p[1] <= a.box[3] + r &&
        (inside(a.ring, p) || a.ring.some((q, k) => {
          const n = a.ring[(k + 1) % a.ring.length];
          return toSegment(p, q[0], q[1], n[0], n[1]) <= r;
        }));
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const p = [bx0 + (i + 0.5) * cell, by0 + (j + 0.5) * cell];
        if (!inside(g.ring, p)) continue;
        const onApron = aprons.some((a) => near(a, p, side.apron)),
          strip = runwayAt(p, side.runway);
        // Tarmac: the runway itself, its taxiway strip except over a road,
        // aprons, and any airport building in the cell.
        if (
          runwayAt(p, 30) ||
          (strip && !streetNear(p, side.road)) ||
          aprons.some((a) => near(a, p, side.tarmacApron)) ||
          // (The terminal itself takes its station: its buildings stay open.)
          (!(t && Math.hypot(p[0] - t[0], p[1] - t[1]) < side.terminal) &&
            halls.some(
              (a) =>
                p[0] >= a.box[0] - cell && p[0] <= a.box[2] + cell && p[1] >= a.box[1] - cell && p[1] <= a.box[3] + cell &&
                (near(a, p, cell / 2) || a.ring.some((q) => Math.abs(q[0] - p[0]) <= cell / 2 && Math.abs(q[1] - p[1]) <= cell / 2)),
            ))
        )
          tarmac[j * w + i] = 1;
        if (strip || onApron) air[j * w + i] = 2;
        else if (!(t && Math.hypot(p[0] - t[0], p[1] - t[1]) < side.terminal) && !streetNear(p, side.street)) air[j * w + i] = 1;
      }
    // Only open ground joined to the runways and aprons is airfield: car
    // parks and garages between the terminal roads stay landside.
    const stack = [];
    for (let k = 0; k < air.length; k++) if (air[k] === 2) stack.push(k);
    while (stack.length) {
      const c = stack.pop(),
        i = c % w;
      for (const n of [i > 0 ? c - 1 : -1, i < w - 1 ? c + 1 : -1, c - w, c + w])
        if (n >= 0 && n < air.length && air[n] === 1) (air[n] = 2), stack.push(n);
    }
    for (let k = 0; k < air.length; k++) air[k] = (air[k] === 2 ? AIRSIDE : 0) | (tarmac[k] ? TARMAC : 0);
    out.push({ code: g.code, x0: bx0, y0: by0, cell, w, h, air });
  }
  return setAirside(out);
}
// Grids from buildAirside (the simulation worker gets them this way).
export function setAirside(list) {
  aeroways.airside = list || [];
  return aeroways.airside;
}
// The airfield's code when p is airside (mask AIRSIDE) or on its tarmac or
// buildings (TARMAC), else null.
export function airsideAt(p, mask = AIRSIDE) {
  for (const a of aeroways.airside) {
    const i = Math.floor((p[0] - a.x0) / a.cell),
      j = Math.floor((p[1] - a.y0) / a.cell);
    if (i >= 0 && j >= 0 && i < a.w && j < a.h && a.air[j * a.w + i] & mask) return a.code;
  }
  return null;
}
// [code, "airfield"] when the segment a-b runs over airside (or, with mask
// TARMAC, its tarmac or buildings), else null.
export function airsideCrosses(a, b, mask = AIRSIDE) {
  if (!aeroways.airside.length) return null;
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]),
    n = Math.max(1, Math.ceil(d / 20));
  for (const f of aeroways.airside) {
    const x0 = f.x0, y0 = f.y0, x1 = f.x0 + f.w * f.cell, y1 = f.y0 + f.h * f.cell;
    if (Math.max(a[0], b[0]) < x0 || Math.min(a[0], b[0]) > x1 || Math.max(a[1], b[1]) < y0 || Math.min(a[1], b[1]) > y1) continue;
    for (let k = 0; k <= n; k++) {
      const x = a[0] + ((b[0] - a[0]) * k) / n,
        y = a[1] + ((b[1] - a[1]) * k) / n,
        i = Math.floor((x - x0) / f.cell),
        j = Math.floor((y - y0) / f.cell);
      if (i >= 0 && j >= 0 && i < f.w && j < f.h && f.air[j * f.w + i] & mask) return [f.code, "airfield"];
    }
  }
  return null;
}
// Player-facing reason a route is refused.
export function why(r, mode) {
  return (
    (mode < 2 ? "Roads don't cross" : "Track can't cross") +
    " the " +
    r[0] +
    (r[1] === "apron" ? " apron" : r[1] === "airfield" ? " airfield" : " runway " + r[1]) +
    (mode < 2 ? "." : ". Use Cut & cover or Deep tunnel to go under it.")
  );
}

// A terminal marker can be hundreds of metres inside a concourse. Keep
// the station clearances used by the editor and reject isolated loops.
const legalCurb = (p) => !runwayAt(p, 20) && !apronAt(p, 10) && !airsideAt(p, TARMAC);
export function terminalStop(roads, tap, owned) {
  const port = servesAirport(tap, 80);
  return port ? roads.accessStop(port.terminal, air.walk - 0.01, owned, legalCurb) : null;
}

// Map packs use a building centroid as a fallback for the entrance. If
// the nearest connected street is just beyond the walk radius, use the
// street-facing edge of that same building. Never enlarge the walk shed
// or infer an entrance across an apron or runway.
export function resolveEntrances(roads) {
  if (!area) return;
  for (const port of airports) {
    const [x, y] = port.terminal;
    const node = roads.accessStop(port.terminal, air.walk + 128, null, legalCurb);
    if (node < 0) continue;
    const curb = roads.point(node);
    const dist = (p) => Math.hypot(p[0] - curb[0], p[1] - curb[1]);
    if (dist(port.terminal) < air.walk) continue;
    let best = air.walk;
    for (const {
      ring,
      box: [x0, y0, x1, y1],
    } of aeroways.buildings) {
      if (x < x0 || x > x1 || y < y0 || y > y1 || !inside(ring, [x, y])) continue;
      for (const p of ring) {
        if (dist(p) >= best || roadConflict(p, curb)) continue;
        port.terminal = p.slice();
        best = dist(p);
      }
    }
  }
}
