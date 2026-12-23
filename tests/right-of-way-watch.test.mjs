// Watch mode planning (right-of-way/watch.mjs): realistic ideas (radials to
// downtown, crosstown links, regional rail), and profit first when choosing.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { census } from "../right-of-way/engine.mjs";
import { choose, downtown, hubs, ideas, shortlist, stops, watchOn } from "../right-of-way/watch.mjs";
import { modeUrl } from "../right-of-way/days.mjs";

const load = (n) => readFileSync(new URL("../right-of-way/" + n, import.meta.url));
const b = load("commutes.bin");
const data = census(JSON.parse(load("zones.json")), new Uint16Array(b.buffer, b.byteOffset, b.length / 2));
const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

test("watch flag and links", () => {
  assert.ok(watchOn("?watch"));
  assert.ok(!watchOn("?sandbox"));
  assert.equal(modeUrl("https://lab.dev/right-of-way/", "watch"), "/right-of-way/?watch");
  assert.equal(modeUrl("https://lab.dev/right-of-way/?watch", ""), "/right-of-way/");
});

test("downtown is Austin's core and stops are evenly spaced", () => {
  const D = downtown(hubs(data, 60));
  assert.ok(near(D, [0, 0]) < 2500, "downtown " + D);
  const p = stops([0, 0], [5000, 0], 1000);
  assert.equal(p.length, 6);
  assert.deepEqual(p.at(-1), [5000, 0]);
});

test("first ideas are radials from downtown with sane spacing", () => {
  const s = { lines: [], works: [] };
  const H = hubs(data, 60),
    D = downtown(H),
    list = shortlist(ideas(s, data, { H, D }));
  assert.ok(list.length >= 2);
  for (const c of list) {
    assert.equal(c.kind, "radial");
    assert.deepEqual(c.a, D);
    const pts = c.points(1);
    for (let i = 1; i < pts.length; i++) assert.ok(near(pts[i - 1], pts[i]) < 1100, "BRT stops under 1.1 km apart");
    assert.ok(pts.length <= 20, "at most 15 km");
  }
});

test("later ideas skip parallel duplicates and add crosstown and regional", () => {
  const H = hubs(data, 60),
    D = downtown(H),
    first = ideas({ lines: [], works: [] }, data, { H, D });
  const lines = first.slice(0, 3).map((c) => ({ points: c.points(1) }));
  const later = ideas({ lines, works: [] }, data, { H, D });
  for (const c of later.filter((v) => v.kind === "radial"))
    assert.ok(!lines.some((l) => near(l.points.at(-1), c.b) < 100), "built radial not offered again");
  assert.ok(later.some((c) => c.kind === "regional"), "regional rail once there are three lines");
  for (const c of later.filter((v) => v.kind === "regional")) {
    const pts = c.points(3);
    for (let i = 1; i < pts.length; i++) assert.ok(near(pts[i - 1], pts[i]) >= 4000);
  }
});

test("choose: profit first, nothing that loses much", () => {
  const c = (kind) => ({ kind });
  assert.equal(choose([{ c: c("radial"), o: { profit: -1, payback: null } }]), null);
  // A small loss is fine: the station areas it opens are where money is made.
  assert.equal(choose([{ c: c("radial"), o: { profit: -0.05, payback: null } }]).c.kind, "radial");
  const pick = choose([
    { c: c("regional"), o: { profit: 3, payback: 20 } },
    { c: c("radial"), o: { profit: 1, payback: 10 } },
  ]);
  assert.equal(pick.c.kind, "regional");
  // Near ties go to the line into downtown.
  assert.equal(
    choose([
      { c: c("cross"), o: { profit: 1.02, payback: 10 } },
      { c: c("radial"), o: { profit: 1, payback: 10 } },
    ]).c.kind,
    "radial",
  );
});
