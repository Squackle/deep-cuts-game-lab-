// Maps cut from a rail region's tiles (right-of-way/cut.mjs), on a made-up region:
// 4 x 2 districts of 4 km at origin lon 0, lat 0, one tile. The check against a
// real fresh build runs in right-of-way-corridors.yml ("check").
import test from "node:test";
import assert from "node:assert/strict";
import { cut, districtsOf, frame, pyRound, pyRound2, readTile } from "../right-of-way/cut.mjs";

const f = frame([0, 0]);
const lonlat = (x, y) => [x / f.kx, -y / f.ky];
// A ring round districts (0,0) and (1,0): x 0–8 km, y 0–4 km, a little inside.
const ring = [lonlat(100, 100), lonlat(7900, 100), lonlat(7900, 3900), lonlat(100, 3900)];
const districts = [];
for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) districts.push(i, j);

function tile() {
  const z = [
    [0, 250, 250, 1, 2, 3, 4], // district 0,0
    [1, 4250, 250, 5, 6, 7, 8], // 1,0
    [2, 8250, 250, 9, 9, 9, 9], // 2,0: dropped
    [3, 250, 4250, 1, 1, 1, 1], // 0,1: dropped
  ];
  const p = [0, 1, 10, 1, 0, 4, 0, 2, 99, 3, 0, 7, 1, 1, 3];
  const g = [
    [0, "road", "0,0", [0, 0, 10, 10], [0, 0]],
    [1, "water", "2,0", [8100, 0, 8200, 0], [2, 0, 1, 0]],
    [2, "road", "3,1", [12100, 4100, 12200, 4100], [3, 1]],
  ];
  const r = { "0,0": 1, "1,0": 2, "4,0": 1, "0,2": 1 };
  // Building cells (250 m): cell 1,1 in district 0,0 and cell 40,1 in district 2,0.
  const cell = (a, c, words) => {
    const b = new Uint8Array(8 + 2 * words.length),
      v = new DataView(b.buffer);
    v.setInt16(0, a, true), v.setInt16(2, c, true), v.setUint32(4, words.length, true);
    words.forEach((w, i) => v.setInt16(8 + 2 * i, w, true));
    return b;
  };
  const b = [cell(1, 1, [1, 0, 5, 5]), cell(40, 1, [1, 0, 6, 6])];
  // Street edges: 0 from district 0,0 to 1,0; 1 only in 2,0.
  const edge = (gid, a, bb, no, touch, pts) => {
    const n = 15 + 4 * touch.length + 12 + 2 * (pts.length - 1),
      u = new Uint8Array(n),
      v = new DataView(u.buffer);
    v.setUint32(0, gid, true), v.setUint32(4, a, true), v.setUint32(8, bb, true), (u[12] = no), v.setUint16(13, touch.length, true);
    touch.forEach(([i, j], k) => (v.setInt16(15 + 4 * k, i, true), v.setInt16(17 + 4 * k, j, true)));
    let o = 15 + 4 * touch.length;
    v.setUint32(o, pts.length, true), v.setInt32(o + 4, pts[0][0], true), v.setInt32(o + 8, pts[0][1], true);
    for (let k = 1; k < pts.length; k++) v.setInt8(o + 12 + 2 * (k - 1), pts[k][0] - pts[k - 1][0]), v.setInt8(o + 13 + 2 * (k - 1), pts[k][1] - pts[k - 1][1]);
    return u;
  };
  const s = [edge(0, 7, 9, 1, [[0, 0], [1, 0]], [[3990, 10], [4010, 10]]), edge(1, 9, 11, 0, [[2, 0]], [[8100, 0], [8150, 0]])];
  const join = (parts) => {
    const out = new Uint8Array(parts.reduce((n, x) => n + x.length, 0));
    let o = 0;
    for (const x of parts) out.set(x, o), (o += x.length);
    return out;
  };
  const bb = join(b),
    ss = join(s),
    head = new TextEncoder().encode(JSON.stringify({ z, p, g, r, nb: bb.length, ns: ss.length }));
  const all = join([new Uint8Array(new Uint32Array([head.length]).buffer), head, bb, ss]);
  return readTile(all.buffer);
}
const index = {
  tile: 8,
  tiles: ["0_0"],
  districts,
  frame: { origin: [0, 0] },
  towns: [["Big", 300, 300, 200000, 0, 0], ["Far", 8300, 300, 50000, 0, 0], ["Small", 4300, 300, 2000, 0, 0]],
  runways: [["ABC", "1/19", 100, 100, 900, 900, 45], ["XYZ", "2/20", 100, 100, 9000, 100, 45]],
  fields: { ABC: "Abc Field", XYZ: "Xyz Field" },
  airports: [{ code: "ABC", p: [500, 500] }],
  labels: [["Uptown", 1000, 1000], ["Away", 9000, 1000]],
  feeds: ["Metro"],
  counties: [["One County, CO", [0, 0, 1, 0]], ["Two County, CO", [3, 1]]],
  terrain: null,
};

test("Python's rounding", () => {
  assert.deepEqual([pyRound(2.5), pyRound(3.5), pyRound(-2.5), pyRound(2.4)], [2, 4, -2, 2]);
  assert.deepEqual([pyRound2(0.125), pyRound2(0.375), pyRound2(1.005), pyRound2(2.345)], [0.12, 0.38, 1, 2.35]);
});

test("a shape keeps the districts whose middle is inside it", () => {
  const got = districtsOf(index, ring);
  assert.deepEqual([...got.keep].sort(), [0, 100000]);
  // Reaching past the region: no cut.
  assert.equal(districtsOf(index, [lonlat(100, 100), lonlat(30000, 100), lonlat(30000, 3900), lonlat(100, 3900)]), null);
});

test("every map file keeps only what the kept districts hold", () => {
  const { area, files } = cut(index, new Map([["0_0", tile()]]), ring, { id: "t1" });
  assert.deepEqual(files["zones.json"], [[250, 250], [4250, 250]]);
  assert.deepEqual([...files["commutes.z.bin"]], [0, 1, 10, 1, 0, 4, 1, 1, 3]);
  assert.deepEqual([...new Uint8Array(files["trips.bin"])], [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(area.commuters, 17);
  assert.equal(new DataView(files["buildings.bin"]).getInt16(0, true), 1);
  assert.equal(files["buildings.bin"].byteLength, 16);
  const sv = new DataView(files["streets.z.bin"]);
  assert.deepEqual([sv.getUint32(0, true), sv.getUint32(4, true), sv.getUint32(8, true), sv.getUint32(12, true)], [2, 0, 1, 2]);
  assert.deepEqual([...new Uint8Array(files["walk.bin"])], [1]);
  assert.deepEqual(Object.keys(files["base.json"]), ["water"]);
  assert.deepEqual(files["road.json"], { road: { "0,0": [[0, 0, 10, 10]] } });
  assert.deepEqual(Object.keys(area.rates), ["0,0", "1,0"]);
  assert.deepEqual(area.region.towns.map((t) => t[0]), ["Big", "Small"]);
  assert.deepEqual(area.runways.map((r) => r[0]), ["ABC"]);
  assert.deepEqual(area.airports.map((a) => a.code), ["ABC"]);
  assert.deepEqual(area.labels.map((l) => l[0]), ["Uptown"]);
  assert.deepEqual(area.region.counties, ["One County, CO"]);
  assert.deepEqual(area.states, ["CO"]);
  assert.equal(area.downtowns[0].name, "Downtown Big");
  assert.deepEqual(area.home, [300, 300]);
  assert.equal(area.km2, 30);
});
