import { corridor, distance, inside, tile } from "./engine.mjs";
import { region } from "./region.mjs";
import { rules } from "./economy.mjs";
import { kindAt } from "./depth.mjs";
import { curve } from "./curves.mjs";
import { onGrounds } from "./airports.mjs";
import { build, first, kinds } from "./kinds.mjs";
export const sqft = 10.76391;
export function area(p) {
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    a += p[j][0] * p[i][1] - p[i][0] * p[j][1];
  return Math.abs(a / 2);
}
export function contains(ring, [x, y]) {
  let yes = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i],
      [c, d] = ring[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) yes = !yes;
  }
  return yes;
}
function cross(a, b, p) {
  return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
}
function intersects(a, b, c, d) {
  for (let k = 0; k < 2; k++)
    if (
      Math.max(a[k], b[k]) < Math.min(c[k], d[k]) ||
      Math.min(a[k], b[k]) > Math.max(c[k], d[k])
    )
      return false;
  return (
    cross(a, b, c) * cross(a, b, d) <= 0 && cross(c, d, a) * cross(c, d, b) <= 0
  );
}
function pointDist(a, b, p) {
  const x = b[0] - a[0],
    y = b[1] - a[1];
  const t = Math.min(
    1,
    Math.max(0, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1)),
  );
  return Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y);
}
export function band(a, b, ring, r = 10) {
  if (contains(ring, a) || contains(ring, b)) return true;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const c = ring[i],
      d = ring[j];
    if (
      intersects(a, b, c, d) ||
      pointDist(a, b, c) <= r ||
      pointDist(c, d, a) <= r ||
      pointDist(c, d, b) <= r
    )
      return true;
  }
  return false;
}
export function overlaps(a, b) {
  return (
    contains(a, b[0]) || a.some((p, i) => band(p, a[(i + 1) % a.length], b, 0))
  );
}
export function bounds(p) {
  const xs = p.map((v) => v[0]),
    ys = p.map((v) => v[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
export function validSite(p, s, water) {
  if (p.length < 3 || area(p) < 150)
    return "Draw at least 150 m² with three or more corners.";
  if (area(p) > 300000) return "Keep the selection below 30 hectares.";
  const [l, t, r, b] = bounds(p);
  if (r - l > 1800 || b - t > 1800) return "Sites can span up to 1.8 km.";
  for (let i = 0; i < p.length; i++) {
    const a = p[i],
      c = p[(i + 1) % p.length];
    if (distance(a, c) < 3)
      return "Keep corners 3 m apart. Use Review to close the outline.";
    for (let j = i + 2; j < p.length; j++) {
      if (!i && j === p.length - 1) continue;
      if (intersects(a, c, p[j], p[(j + 1) % p.length]))
        return "The outline crosses itself. Undo a corner.";
    }
    const steps = Math.ceil(distance(a, c) / 10);
    for (let j = 0; j < steps; j++) {
      const q = a.map((x, k) => x + ((c[k] - x) * j) / steps);
      if (!s.owned.includes(tile(q)))
        return "Unlock every affected tile first.";
      if (water(q)) return "Move the boundary away from water.";
    }
  }
  for (let x = l; x < r; x += 25)
    for (let y = t; y < b; y += 25)
      if (contains(p, [x, y]) && water([x, y]))
        return "The site contains water.";
  if (s.sites.some((v) => (v.ring ? overlaps(v.ring, p) : contains(p, v.p))))
    return "Another project already owns this area.";
  if (
    (s.growth?.campuses || []).some((c) =>
      c.ring ? overlaps(c.ring, p) || overlaps(p, c.ring) : contains(p, c.p),
    )
  )
    return "An employer's campus stands here.";
  if (s.stations.some((v) => contains(p, v.p)))
    return "Keep the station outside your project.";
  const port = onGrounds(p);
  if (port) return port + " airport land · build beside it.";
  for (const plan of s.alternatives || [])
    if (plan.option && grounded(plan.line).some(t=>t.some((v,i)=>i && band(t[i-1],v,p))))
      return "Reserved transit corridor. Release it in Regional planning to build here.";
  for (const line of s.lines)
    if (
      grounded(line).some((t) => t.some((v, i) => i && band(t[i - 1], v, p)))
    )
      return "Keep clear of track above the ground or in cut and cover.";
  return "";
}

// The compact database stores one cell per first vertex, in metres relative to its 250 m grid.
// No individual building objects are retained outside the viewport or impact review.
// Building outlines (buildings.bin and the files after it, in order, as one
// list). A footprint's id is its offset in that list of 16-bit words, as
// saves keep it. The words are 250 m cells: x, y, a 32-bit word count, then
// footprints [corners, stories, x, y, x, y, …] relative to the cell's corner.
// They are kept packed (varints of each corner's step from the last, about
// half the size) and unpacked cell by cell when asked, so a big map (the
// Northeast holds 285 MB of outlines) never needs them all at once; ids,
// rings and their order are the same as reading the words.
export function footprints(buffers) {
  const parts = Array.isArray(buffers) ? buffers : [buffers];
  let size = 0,
    cellCount = 0;
  for (const b of parts) size += b.byteLength;
  for (const b of parts) {
    const a = new Int16Array(b);
    for (let i = 0; i < a.length; i += 4 + (a[i + 2] & 65535) + 65536 * (a[i + 3] & 65535)) cellCount++;
  }
  const keys = new Float64Array(cellCount),
    orig = new Uint32Array(cellCount + 1),
    cx = new Int16Array(cellCount),
    cy = new Int16Array(cellCount),
    at = new Uint32Array(cellCount + 1);
  let out = new Uint8Array(Math.max(1024, Math.ceil(size * 0.6))),
    o = 0,
    k = 0,
    base = 0;
  const room = (n) => {
    if (o + n <= out.length) return;
    const bigger = new Uint8Array(Math.max(out.length * 2, o + n));
    bigger.set(out.subarray(0, o));
    out = bigger;
  };
  const put = (v) => {
    let u = (v << 1) ^ (v >> 31);
    room(5);
    while (u >= 128) {
      out[o++] = (u & 127) | 128;
      u >>>= 7;
    }
    out[o++] = u;
  };
  for (const b of parts) {
    const a = new Int16Array(b);
    for (let i = 0; i < a.length;) {
      const count = (a[i + 2] & 65535) + 65536 * (a[i + 3] & 65535);
      keys[k] = a[i] * 65536 + a[i + 1];
      cx[k] = a[i];
      cy[k] = a[i + 1];
      orig[k] = base + i;
      at[k++] = o;
      const end = i + 4 + count;
      for (let j = i + 4; j < end;) {
        const n = a[j++];
        put(n);
        put(a[j++]);
        let px = 0,
          py = 0;
        for (let v = 0; v < n; v++) {
          put(a[j] - px);
          put(a[j + 1] - py);
          px = a[j++];
          py = a[j++];
        }
      }
      i = end;
    }
    base += a.length;
  }
  orig[k] = base;
  at[k] = o;
  const data = out.slice(0, o);
  out = null;
  // Cells by key (files are sorted on their own, not one after another);
  // where two files hold the same cell the later one counts, as it did.
  const order = new Uint32Array(cellCount).map((_, i) => i).sort((p, q) => keys[p] - keys[q] || p - q),
    sorted = Float64Array.from(order, (i) => keys[i]);
  function find(q) {
    let l = 0,
      h = cellCount - 1,
      hit = -1;
    while (l <= h) {
      const m = (l + h) >> 1;
      if (sorted[m] <= q) {
        if (sorted[m] === q) hit = m;
        l = m + 1;
      } else h = m - 1;
    }
    return hit < 0 ? -1 : order[hit];
  }
  // World corner of the 250 m cell that stores a footprint id.
  function locate(id) {
    let l = 0,
      h = cellCount - 1;
    while (l < h) {
      const m = (l + h + 1) >> 1;
      if (orig[m] <= id) l = m;
      else h = m - 1;
    }
    return [250 * cx[l], 250 * cy[l]];
  }
  function query([l, t, r, b], fn, pad = 750) {
    for (let x = Math.floor((l - pad) / 250); x <= Math.floor((r + pad) / 250); x++)
      for (let y = Math.floor((t - pad) / 250); y <= Math.floor((b + pad) / 250); y++) {
        const c = find(x * 65536 + y);
        if (c < 0) continue;
        let p = at[c],
          id = orig[c] + 4;
        const end = at[c + 1];
        const next = () => {
          let u = 0,
            s = 0,
            byte;
          do {
            byte = data[p++];
            u |= (byte & 127) << s;
            s += 7;
          } while (byte & 128);
          return (u >>> 1) ^ -(u & 1);
        };
        while (p < end) {
          const n = next(),
            height = next(),
            ring = [];
          let px = 0,
            py = 0;
          for (let j = 0; j < n; j++) {
            px += next();
            py += next();
            ring.push([250 * x + px, 250 * y + py]);
          }
          fn({ id, ring, height });
          id += 2 + 2 * n;
        }
      }
  }
  return { query, locate };
}
import { rates } from "./rates.mjs";
const key = ([x, y]) => [Math.floor(x / 2000), Math.floor(y / 2000)].join(",");
export function hasRate(p) {
  return key(p) in rates;
}
const big = region.towns.filter((t) => t[3] >= 10000);
export function landRate([x, y]) {
  if (hasRate([x, y])) return rates[key([x, y])];
  const km =
    Math.min(Math.hypot(x, y), Math.hypot(x + 72200, y - 93500)) / 1000;
  const town =
    Math.min(
      Math.hypot(x + 19200, y - 42500),
      Math.hypot(x + 36700, y - 62700),
      Math.hypot(x - 6200, y + 26700),
    ) / 1000;
  // Beyond the first corridor, towns of 10,000 or more also lift nearby land.
  let far = Infinity;
  if (!corridor([x, y]))
    for (const [, a, b, n] of big)
      far = Math.min(far, Math.hypot(x - a, y - b) / 1000);
  return (
    1.8 +
    175 * Math.exp(-km / 1.8) +
    20 * Math.exp(-km / 10) +
    24 * Math.exp(-Math.min(town, far) / 3)
  );
}
// Appraised land value of a 4 × 4 km district in $M: one sample per square
// kilometre, counting only land inside the study area.
const values = new Map();
export function districtLand(k) {
  if (values.has(k)) return values.get(k);
  const [x, y] = k.split(",").map((v) => v * 4000);
  let v = 0;
  for (let a = 500; a < 4000; a += 1000)
    for (let b = 500; b < 4000; b += 1000) {
      const p = [x + a, y + b];
      if (inside(p)) v += landRate(p) * sqft;
    }
  values.set(k, v);
  return v;
}
// What unlocking a district costs, in whole $M. people: its resident workers
// plus jobs.
export function districtPrice(k, people = 0) {
  return Math.max(
    rules.districtMin,
    Math.round(districtLand(k) * rules.districtShare),
    Math.round(people / rules.districtPeople),
  );
}
// A rail line's track that needs its own strip of land, as one path per run
// of legs: at ground level, in cut and cover and on a viaduct alike, every
// building in the way is bought and knocked down. Only a deep tunnel passes
// under them (Logan, Dec 23 2026: price track by what it crosses).
export function grounded(line) {
  if (line.mode < 2) return [];
  const legs =
    line.legs?.length === line.points.length - 1
      ? line.legs
      : line.points.slice(1).map((p, i) => [line.points[i], p]);
  const out = [];
  let run = null;
  legs.forEach((leg, i) => {
    if (kindAt(line, i) === "deep") return (run = null);
    if (!run) out.push((run = [leg[0]]));
    run.push(...curve(leg, line.mode).slice(1));
  });
  return out;
}
// Buyout review. A rail path may hold nulls between runs of surface track.
// street(p): true where a rail strip runs along a public street, whose land
// costs nothing to use (cut and cover or a viaduct along a wide road is how
// real lines are built cheaply).
// beside(a, b): true where a stretch runs on a real railway's right of way
// (working or abandoned): the buildings beside the track stay, since the
// railway's own strip is already clear (Logan, Dec 23 2026).
// Land next to an open station costs more, as owners price in the line
// (economy.mjs uplift). game.mjs supplies the multiplier; tests keep 1.
let lift = () => 1;
export function liftLand(f) {
  lift = f || (() => 1);
}
export function impact(path, rail, db, cleared, street = null, beside = null) {
  const hits = new Map();
  let land = 0;
  if (rail) {
    // The 250 m footprint cells the track passes by, each read once, with
    // the stretches of track near each (a street-following route has
    // hundreds of short pieces; reading 2 km around every one stalled the map).
    const near = new Map(),
      C = 250;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      if (!a || !b) continue;
      const m = Math.ceil(distance(a, b) / 100);
      for (let j = 0; j < m; j++) {
        const p = a.map((v, k) => v + ((b[k] - v) * (j + 0.5)) / m);
        if (!street?.(p)) land += (landRate(p) * lift(p) * distance(a, b) * 20 * sqft) / m;
      }
      if (beside?.(a, b)) continue;
      const x0 = Math.floor((Math.min(a[0], b[0]) - 20) / C) - 1,
        x1 = Math.floor((Math.max(a[0], b[0]) + 20) / C) + 1,
        y0 = Math.floor((Math.min(a[1], b[1]) - 20) / C) - 1,
        y1 = Math.floor((Math.max(a[1], b[1]) + 20) / C) + 1;
      // Long straight pieces only mark the cells along their own line.
      const steps = Math.max(1, Math.ceil(distance(a, b) / C));
      for (let s = 0; s <= steps; s++) {
        const px = Math.floor((a[0] + ((b[0] - a[0]) * s) / steps) / C),
          py = Math.floor((a[1] + ((b[1] - a[1]) * s) / steps) / C);
        for (let x = Math.max(x0, px - 1); x <= Math.min(x1, px + 1); x++)
          for (let y = Math.max(y0, py - 1); y <= Math.min(y1, py + 1); y++) {
            const k = x + "," + y;
            let c = near.get(k);
            if (!c) near.set(k, (c = { x, y, list: [] }));
            if (c.list.at(-1) !== i) c.list.push(i);
          }
      }
    }
    for (const { x, y, list } of near.values()) {
      db.query([x * C, y * C, x * C, y * C], (v) => {
        if (cleared.has(v.id) || hits.has(v.id)) return;
        let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
        for (const [px, py] of v.ring) (l = Math.min(l, px)), (r = Math.max(r, px)), (t = Math.min(t, py)), (b = Math.max(b, py));
        for (const i of list) {
          const [ax, ay] = path[i - 1],
            [bx, by] = path[i];
          if (Math.max(ax, bx) < l - 10 || Math.min(ax, bx) > r + 10 || Math.max(ay, by) < t - 10 || Math.min(ay, by) > b + 10) continue;
          if (band(path[i - 1], path[i], v.ring)) {
            hits.set(v.id, v);
            break;
          }
        }
      }, 0);
    }
  } else {
    land =
      (area(path) * sqft * path.reduce((a, v) => a + landRate(v), 0)) /
      path.length;
    db.query(bounds(path), (v) => {
      if (!cleared.has(v.id) && overlaps(path, v.ring)) hits.set(v.id, v);
    });
  }
  return appraise(hits, land);
}

// Adjacent stretches can affect the same building. Charge once per footprint.
export function appraise(hits, land) {
  let improvements = 0,
    clear = 0,
    floor = 0;
  for (const v of hits.values()) {
    const footprint = area(v.ring) * sqft;
    const stories = v.height || (footprint > 12000 ? 2 : 1);
    const sf = footprint * stories;
    floor += sf;
    improvements += sf * (stories >= 6 ? 190 : footprint > 25000 ? 85 : 125);
    clear += Math.max(10000, sf * (stories >= 6 ? 24 : stories >= 3 ? 15 : 8));
  }
  return {
    land: land / 1e6,
    improvements: improvements / 1e6,
    cost: ((land + improvements) * 1.1) / 1e6,
    clear: clear / 1e6,
    floor,
    hits: [...hits.values()],
  };
}
export const uses = [
  "Apartments",
  "Offices",
  "Retail",
  "Mixed use",
  "Park & ride",
  ...kinds.map((k) => k.name),
];
export function project(m2, { use, stories, coverage, share }) {
  if (use >= first) return build(m2, use, stories, coverage);
  const floor = ((m2 * sqft * coverage) / 100) * stories;
  if (use === 4) {
    const spaces = Math.floor(floor / 340),
      hard = (spaces * (stories === 1 ? 7500 : 32000)) / 1e6;
    return {
      spaces,
      name: uses[4],
      floor,
      homes: 0,
      jobs: 0,
      residents: 0,
      hard,
      soft: hard * 0.2,
      cost: hard * 1.2,
      rent: 0,
      time: stories === 1 ? 4 : 9 + 2 * stories,
    };
  }
  const res = use === 0 ? 1 : use === 3 ? share / 100 : 0;
  const retail = use === 2 ? 1 : use === 3 ? Math.min(1 / stories, 1 - res) : 0;
  const office = Math.max(0, 1 - res - retail);
  const rate =
    (res * 198 + retail * 175 + office * 238) *
    (stories <= 4 ? 1 : stories <= 7 ? 1.17 : stories <= 15 ? 1.43 : 1.75);
  const hard = (floor * rate) / 1e6,
    soft = 0.24 * hard;
  const homes = Math.floor((res * floor) / 1050),
    jobs = Math.floor(floor * (office / 225 + retail / 440));
  return {
    name: uses[use],
    floor,
    homes,
    jobs,
    shops: Math.min(jobs, Math.floor((floor * retail) / 440)),
    residents: Math.round(homes * 1.25),
    hard,
    soft,
    rate,
    cost: hard + soft,
    rent:
      ((homes * 1550 + floor * (office * 2.45 + retail * 1.9)) * 0.62) / 1e6,
    time: 10 + Math.ceil(stories * 1.6 + m2 / 3000),
  };
}
