// Compares a map cut from a rail region's tiles (right-of-way/cut.mjs) with a
// fresh build of the same shape in the region's layout (area.py build --frame).
// node scripts/right-of-way-cut-check.mjs <fresh dir> <region dir> '<ring JSON>' ['<anchors JSON>']
// Prints one line per map file: "same", or what differs. Run by
// right-of-way-corridors.yml ("corridors: check <id> <ring>").
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { cut, readTile, districtsOf, tilesFor } from "../right-of-way/cut.mjs";

const [fresh, dir, ringText, anchorText] = process.argv.slice(2);
const ring = JSON.parse(ringText),
  anchors = anchorText ? JSON.parse(anchorText) : null;
const read = (d, n) => readFileSync(d + "/" + n);
const gz = (d, n) => gunzipSync(read(d, n));
const json = (d, n) => (existsSync(d + "/" + n) ? JSON.parse(read(d, n)) : null);
const index = json(dir, "cut-index.json");
const got = districtsOf(index, ring);
if (!got) throw Error("the ring reaches past the region");
const tiles = new Map();
let bytes = 0;
for (const n of tilesFor(index, got.keep)) {
  const raw = read(dir, "cut-" + n + ".bin"),
    b = gunzipSync(raw);
  bytes += raw.length;
  tiles.set(n, readTile(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)));
}
const heights = existsSync(dir + "/elevation.z.bin") ? new Int16Array(new Uint8Array(gz(dir, "elevation.z.bin")).buffer) : null;
const t0 = performance.now();
const out = cut(index, tiles, ring, {
  id: "check",
  anchors,
  limits: json(dir, "limits.json") || [],
  rails: json(dir, "rails.json"),
  aero: json(dir, "aeroways.json"),
  heights,
});
console.log("CUT", tiles.size, "tiles", (bytes / 1e6).toFixed(1), "MB gzipped,", Math.round(performance.now() - t0), "ms");

const meta = json(fresh, "area.json");
const rows = [];
const line = (name, ok, note = "") => rows.push([name, ok ? "same" : "DIFF", note]);
const eqBytes = (name, a, b) => {
  const A = Buffer.from(a),
    B = Buffer.from(b);
  let first = -1;
  if (!A.equals(B)) for (let i = 0; i < Math.min(A.length, B.length); i++) if (A[i] !== B[i]) { first = i; break; }
  line(name, A.equals(B), A.equals(B) ? A.length + " bytes" : "cut " + A.length + " vs fresh " + B.length + " bytes, first difference at " + first);
};
const eqJson = (name, a, b, note = "") => {
  const A = JSON.stringify(a ?? null),
    B = JSON.stringify(b ?? null),
    ok = A === B;
  line(name, ok, ok ? note : note + " cut " + (A.length > 60 ? A.length + " chars" : A) + " vs fresh " + (B.length > 60 ? B.length + " chars" : B));
};
eqJson("zones", out.files["zones.json"], json(fresh, "zones.json"), out.files["zones.json"].length + " zones");
eqBytes("commutes", new Uint8Array(out.files["commutes.z.bin"].buffer), gz(fresh, "commutes.z.bin"));
eqBytes("trip rates", new Uint8Array(out.files["trips.bin"]), read(fresh, "trips.bin"));
eqBytes("buildings", new Uint8Array(out.files["buildings.bin"]), Buffer.concat(["buildings.bin", ...meta.region.buildings].map((n) => gz(fresh, n))));
eqBytes("streets", new Uint8Array(out.files["streets.z.bin"]), gz(fresh, "streets.z.bin"));
eqBytes("walking", new Uint8Array(out.files["walk.bin"]), read(fresh, "walk.bin"));
// Map lines: the same lines per district; base.json's transit routes come from
// the whole region's feeds in a cut, so they are counted apart.
const linesOf = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Object.values(v).reduce((n, a) => n + a.length, 0)]));
const freshBase = json(fresh, "base.json"),
  cutBase = out.files["base.json"];
for (const kind of new Set([...Object.keys(freshBase), ...Object.keys(cutBase)])) {
  const a = cutBase[kind] || {},
    b = freshBase[kind] || {};
  eqJson("map " + kind, a, b, (linesOf({ k: a }).k || 0) + " lines (fresh " + (linesOf({ k: b }).k || 0) + ")");
}
eqJson("map road", out.files["road.json"], json(fresh, "road.json"));
const rc = out.area.rates,
  rf = meta.rates;
const keys = new Set([...Object.keys(rc), ...Object.keys(rf)]);
let off = 0,
  worst = 0;
for (const k of keys) if (rc[k] !== rf[k]) off++, (worst = Math.max(worst, Math.abs((rc[k] ?? 0) - (rf[k] ?? 0))));
line("land prices", off === 0, keys.size + " cells" + (off ? ", " + off + " differ, most by $" + worst.toFixed(2) : ""));
for (const k of ["commuters", "km2", "name", "states", "airports", "fields", "runways", "downtowns", "pairs"])
  eqJson(k, out.area[k], meta[k]);
eqJson("towns", out.area.region.towns, meta.region.towns, out.area.region.towns.length + " towns");
eqJson("counties", out.area.region.counties, meta.region.counties, out.area.region.counties.length + " counties");
eqJson("labels", out.area.labels, meta.labels, out.area.labels.length + " labels");
eqJson("transit feeds", out.area.transit, meta.transit);
eqJson("city limits", out.files["limits.json"].map((c) => c.n).sort(), (json(fresh, "limits.json") || []).map((c) => c.n).sort(), out.files["limits.json"].length + " places");
eqJson("rails", out.files["rails.json"], json(fresh, "rails.json"));
eqJson("airport grounds", out.files["aeroways.json"], json(fresh, "aeroways.json"));
// Ground heights: the same value at every point both grids have.
if (out.area.region.terrain && meta.region.terrain) {
  const [ax, ay, C, aw, ah] = out.area.region.terrain,
    [bx, by, , bw, bh] = meta.region.terrain;
  const A = new Int16Array(out.files["elevation.z.bin"]),
    B = new Int16Array(new Uint8Array(gz(fresh, "elevation.z.bin")).buffer);
  let both = 0,
    diff = 0;
  for (let j = 0; j < ah; j++)
    for (let i = 0; i < aw; i++) {
      const x = ax + i * C,
        y = ay + j * C,
        bi = (x - bx) / C,
        bj = (y - by) / C;
      if (bi < 0 || bj < 0 || bi >= bw || bj >= bh) continue;
      both++;
      if (A[j * aw + i] !== B[bj * bw + bi]) diff++;
    }
  line("ground heights", diff === 0, both + " shared points" + (diff ? ", " + diff + " differ" : "") + "; grid " + aw + "x" + ah + " vs " + bw + "x" + bh);
}
for (const [n, ok, note] of rows) console.log((ok === "same" ? "SAME " : "DIFF ") + n.padEnd(16) + note);
