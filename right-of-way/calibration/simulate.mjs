// Each process loads one geography before the engine reads the region.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
const [id, dir, months = "120"] = process.argv.slice(2);
const root = fileURLToPath(new URL("../", import.meta.url));
const read = (f) => readFileSync(join(dir, f));
const json = (f) => JSON.parse(read(f));
const builtIn = ["capmetro", "via"].includes(id);
const area = builtIn ? null : (globalThis.__rowArea = json("area.json"));
await import("../area.mjs");
const { census, forecast, quote } = await import("../engine.mjs");
const { walkGraph } = await import("../walk.mjs");
const { realState } = await import("../scenario.mjs");
const { update } = await import("../rush.mjs");
const { reuse } = await import("../corridors.mjs");
const { buildMonths } = await import("../works.mjs");
const feeds = JSON.parse(
  readFileSync(join(root, "calibration/alignments.json")),
);
const specs = JSON.parse(
  readFileSync(join(root, "calibration/benchmarks.json")),
).systems.filter((b) => b.id === id);
const b = specs[0];
function rail() {
  const lines = Object.entries(feeds[b.feed].lines).map(([name, r], i) => {
    const project = ([x, y]) => [
      Math.round((r.origin[0] - area.origin[0] + x / r.scale) * area.kx),
      Math.round((area.origin[1] - r.origin[1] + y / 110900) * area.ky),
    ];
    const legs = r.legs.map((l) => l.map(project));
    return {
      name,
      legs,
      points: [legs[0][0], ...legs.map((l) => l.at(-1))],
      mode: 2,
      feeders: true,
      method: "surface",
      real: true,
      kept: true,
      every: r.every,
      id: i + 1,
      opened: -120,
      fare: b.fare,
      fareKind: "flat",
    };
  });
  return { lines, sites: [], owned: [] };
}
const s = builtIn ? realState(id, json("scenarios/" + id + ".json")) : rail();
const { timetable, anchorReceipts } = await import("../observed.mjs");
if (!builtIn)
  timetable(
    s.lines,
    b.accounts2023,
    s.lines.map((l) => quote(l, []).fleet),
  );
const bytes = (f) => Uint8Array.from(gunzipSync(read(f + ".z.bin"))).buffer;
const data = census(
  json("zones.json"),
  new (area?.wide ? Uint32Array : Uint16Array)(bytes("commutes")),
  read("trips.bin"),
);
data.walk = walkGraph(bytes("streets"), read("walk.bin"));
s.month = 0;
anchorReceipts(s.lines, forecast(s, data).stats);
let out;
for (s.month = 0; s.month < Number(months); s.month++) {
  const result = forecast(s, data);
  s.traffic = result.traffic;
  update(s, result);
  if (s.month + 1 !== Number(months)) continue;
  out = specs.map((b) => {
    const indices = s.lines.flatMap((l, i) =>
      l.mode === b.mode || (b.mode === 1 && l.mode === 0) ? [i] : [],
    );
    const sum = (f) => indices.reduce((v, i) => v + f(result.stats[i]), 0);
    const expense = sum((t) => t.expense + t.repairs);
    const l = s.lines.find((l) => l.name === b.route);
    const [a, z] = b.slice || [0, l.points.length - 1];
    const method = b.method || l.method;
    const project = {
      ...l,
      vintage: b.project.opening,
      buses: b.buses,
      terminals: b.terminals,
      existingTrack: l.mode === 3,
      points: l.points.slice(a, z + 1),
      legs: l.legs.slice(a, z),
      method,
    };
    const q = quote(project, s.owned);
    const extra = s.lines.find((l) => l.name === b.additionalRoute);
    const other = extra
      ? quote(
          { ...extra, vintage: b.project.opening, buses: b.additionalBuses },
          s.owned,
        )
      : null;
    return {
      id: id + "/" + b.route,
      km: q.km + (other?.km || 0),
      stops: project.points.length + (extra?.points.length || 0),
      every: l.every,
      rides: sum((t) => t.rides),
      cost: q.us + (other?.us || 0),
      // Mixed-traffic work is at stops. Count both branches under one setup.
      months: buildMonths(
        l.mode,
        project.existingTrack ? 1 - reuse.faster : method,
        q.km,
        b.buses ? project.points.length + (extra?.points.length || 0) : 0,
      ),
      recovery: (100 * sum((t) => t.revenue)) / expense,
      hour:
        (1e6 * sum((t) => t.expense)) /
        indices.reduce((a, i) => a + s.lines[i].observed.hours, 0),
    };
  });
}
console.log(JSON.stringify(out));
