import test from "node:test";
import assert from "node:assert/strict";
import { quote } from "../right-of-way/engine.mjs";
import {
  changes,
  kindAt,
  kindsOf,
  portalCost,
  summary,
  tidy,
} from "../right-of-way/depth.mjs";
import {
  addStop,
  removeStop,
  withoutStation,
} from "../right-of-way/lines.mjs";
import { grounded } from "../right-of-way/land.mjs";
import {
  advanceWorks,
  assign,
  buildMonths,
  pace,
  startWork,
} from "../right-of-way/works.mjs";

const a = [0, 0],
  b = [2000, 0],
  c = [4000, 0],
  e = [6000, 0];
const owned = ["0,0", "1,0", "0,-1", "1,-1", "-1,0", "-1,-1"];
const legs = (pts) => pts.slice(1).map((p, i) => [pts[i], p]);
const rail = (pts, method, kinds) => ({
  points: pts,
  legs: legs(pts),
  mode: 2,
  method,
  ...(kinds ? { kinds } : {}),
});

test("a line built one way costs what it did before kinds existed", () => {
  for (const m of ["surface", "elevated", "cut", "deep"]) {
    const one = quote(rail([a, b, c], m), owned),
      same = quote(rail([a, b, c], m, [m, m]), owned);
    assert.equal(one.cost.toFixed(6), same.cost.toFixed(6));
    assert.equal(one.portals, 0);
    assert.deepEqual(one.levels, []);
  }
  // A bus line has no kinds and no portals.
  assert.equal(kindAt({ mode: 0, points: [a, b], method: "road" }, 0), "road");
  assert.equal(portalCost("surface", "deep", 0), 0);
});

test("going into a tunnel needs a portal, paid once per change of level", () => {
  const mixed = rail([a, b, c, e], "surface", ["surface", "deep", "surface"]);
  const q = quote(mixed, owned);
  assert.equal(q.levels.length, 2);
  assert.ok(q.levels.every((v) => v.portal));
  // Portals plus the ramps down to the tunnel (depth.mjs ramps).
  assert.ok(q.portals > 2 * portalCost("surface", "deep", 2));
  // Mixed sits between all-surface and all-deep, and the portals are on top
  // of each stretch's own price.
  const flat = quote(rail([a, b, c, e], "surface"), owned).cost,
    deep = quote(rail([a, b, c, e], "deep"), owned).cost;
  assert.ok(q.cost > flat && q.cost < deep);
  // A viaduct dropping into a tunnel costs more than ground into a tunnel;
  // ground onto a viaduct is a ramp, not a portal.
  assert.ok(portalCost("elevated", "cut", 2) > portalCost("surface", "cut", 2));
  const ramp = changes(rail([a, b, c], "surface", ["surface", "elevated"]));
  assert.equal(ramp.length, 1);
  assert.equal(ramp[0].portal, false);
  assert.ok(ramp[0].cost > 0);
  // Heavier trains need bigger portals.
  assert.ok(portalCost("surface", "deep", 4) > portalCost("surface", "deep", 2));
  // A station is built for the deepest track it serves.
  const end = quote(rail([a, b, c], "surface", ["surface", "deep"]), owned);
  const allDeep = quote(rail([a, b, c], "deep"), owned);
  const allFlat = quote(rail([a, b, c], "surface"), owned);
  assert.ok(end.station > allFlat.station && end.station < allDeep.station);
});

test("tidy drops kinds when every leg is built the same way", () => {
  const l = rail([a, b, c], "surface", ["deep", "deep"]);
  tidy(l);
  assert.equal(l.method, "deep");
  assert.equal(l.kinds, undefined);
  const m = tidy(rail([a, b, c], "surface", ["deep", "cut"]));
  assert.deepEqual(m.kinds, ["deep", "cut"]);
  assert.deepEqual(kindsOf(rail([a, b, c], "cut")), ["cut", "cut"]);
  assert.deepEqual(
    summary(m, (i) => [1, 3][i]),
    ["cut", "deep"],
    "most track first",
  );
});

test("edits keep each stretch's construction in step with its legs", () => {
  const r = rail([a, b, c], "elevated", ["surface", "deep"]);
  // A new end leg takes the chosen method; a stop inside splits its leg.
  const end = addStop(r, e, 3, (p, q) => [p, q]);
  assert.deepEqual(end.kinds, ["surface", "deep", "elevated"]);
  const split = addStop(r, [3000, 0], 2, (p, q) => [p, q], true);
  assert.deepEqual(split.kinds, ["surface", "deep", "deep"]);
  const start = addStop(r, [-2000, 0], 0, (p, q) => [p, q]);
  assert.deepEqual(start.kinds, ["elevated", "surface", "deep"]);
  // Taking out the stop between two legs keeps the longer one's kind.
  const long = rail([a, b, [9000, 0]], "surface", ["surface", "deep"]);
  long.legs = legs(long.points);
  assert.deepEqual(removeStop(long, 1, null, true).kinds, ["deep"]);
  assert.deepEqual(withoutStation(long, b).kinds, ["deep"]);
  assert.deepEqual(removeStop(r, 0, null, true).kinds, ["deep"]);
  // Routes without kinds come back without them.
  assert.equal(addStop(rail([a, b], "cut"), c, 2, (p, q) => [p, q]).kinds, undefined);
});

test("every stretch but a deep tunnel needs its own strip of land", () => {
  const r = rail([a, b, c, e], "surface", ["surface", "deep", "surface"]);
  const runs = grounded(r);
  assert.equal(runs.length, 2);
  assert.deepEqual(runs[0], [a, b]);
  assert.deepEqual(runs[1], [c, e]);
  assert.deepEqual(grounded(rail([a, b], "deep")), []);
  // Viaducts and cut and cover knock down what is in the way too.
  assert.equal(grounded(rail([a, b, c], "elevated", ["elevated", "cut"])).length, 1);
  assert.deepEqual(grounded({ mode: 0, points: [a, b], method: "road" }), []);
});

test("a mixed route is built at its pace and opens as one line", () => {
  const s = { month: 0, lines: [], stations: [], works: [], nextLine: 1 };
  const kinds = ["surface", "deep", "surface"];
  const slow = pace(rail([a, b, c, e], "surface", kinds));
  assert.ok(slow > 1 && slow < 1.7);
  assert.ok(buildMonths(2, slow, 6) > buildMonths(2, "surface", 6));
  assert.ok(buildMonths(2, slow, 6) < buildMonths(2, "deep", 6));
  // Only new legs count when editing.
  assert.equal(
    pace(rail([a, b, c], "surface", ["deep", "surface"]), (i) => i === 1),
    1,
  );
  const w = startWork(s, {
    ...rail([a, b, c, e], "surface"),
    kinds,
    cost: 10,
    km: 6,
    slow,
  });
  assert.deepEqual(w.kinds, kinds);
  assert.equal(w.months, buildMonths(2, slow, 6));
  s.month = w.done;
  advanceWorks(s);
  const l = assign(s, w, null);
  assert.deepEqual(l.kinds, kinds);
  // A single-kind work opens a line with no kinds.
  const one = startWork(s, { ...rail([e, [8000, 0]], "cut"), kinds: ["cut"], km: 2 });
  assert.equal(one.kinds, undefined);
  assert.equal(one.method, "cut");
  // It may extend the mixed line; the joined line keeps every stretch.
  s.month = one.done;
  advanceWorks(s);
  const joined = assign(s, one, l.id);
  assert.deepEqual(joined.kinds, [...kinds, "cut"]);
  assert.equal(quote(joined, owned).levels.length, 3);
});

test("a change of level needs room for its ramp at the trains' grade", async () => {
  const { ramps } = await import("../right-of-way/depth.mjs");
  // Viaduct (+8 m) into a deep station (-28 m): 36 m at 2.5% is 1.44 km.
  const km = (lengths) => (i) => lengths[i];
  const r = { mode: 3, points: [[0, 0], [1000, 0], [5000, 0]], kinds: ["elevated", "deep"] };
  const [one] = ramps(r, km([1, 4]));
  assert.equal(one.need, 1440);
  assert.equal(one.leg, 0, "the ramp is in the stretch nearer the street");
  assert.equal(one.ok, false);
  assert.equal(ramps(r, km([2, 4]))[0].ok, true);
  // Light rail climbs 5%: 720 m.
  assert.equal(ramps({ ...r, mode: 2 }, km([1, 4]))[0].ok, true);
  const q = quote({ ...r, legs: [[[0, 0], [1000, 0]], [[1000, 0], [5000, 0]]] }, owned);
  assert.equal(q.steep.length, 1);
});
