// Watch mode planning (right-of-way/watch.mjs): realistic ideas (radials to
// downtown, crosstown links, regional rail), and profit first when choosing.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { census } from "../right-of-way/engine.mjs";
import { agency, choose, downtown, hubs, ideas, people, placed, shortlist, stops, watchOn } from "../right-of-way/watch.mjs";
import { places } from "../right-of-way/places.mjs";
import { modeUrl } from "../right-of-way/days.mjs";

const load = (n) => readFileSync(new URL("../right-of-way/" + n, import.meta.url));
const b = load("commutes.bin");
const data = census(JSON.parse(load("zones.json")), new Uint16Array(b.buffer, b.byteOffset, b.length / 2));
const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

test("watch flag and links", () => {
  assert.ok(watchOn("?watch"));
  assert.ok(!watchOn("?sandbox"));
  assert.equal(modeUrl("https://lab.dev/right-of-way/", "watch"), "/right-of-way/?watch");
  assert.equal(modeUrl("https://lab.dev/right-of-way/?watch", ""), "/right-of-way/?play");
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
    for (let i = 1; i < pts.length; i++) assert.ok(near(pts[i - 1], pts[i]) >= 550, "BRT stops at least 560 m apart");
    assert.ok(pts.length <= 20, "at most 15 km");
  }
});

test("later ideas skip parallel duplicates and add crosstown and regional", () => {
  const H = hubs(data, 60),
    D = downtown(H),
    first = ideas({ lines: [], works: [] }, data, { H, D });
  const lines = first.slice(0, 3).map((c, i) => ({ id: i + 1, mode: 1, points: c.points(1) }));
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
  // Near ties go to the line that brings more people near a stop.
  assert.equal(
    choose([
      { c: { kind: "cross", reach: 9000 }, o: { profit: 1.02, payback: 10 } },
      { c: { kind: "radial", reach: 20000 }, o: { profit: 1, payback: 10 } },
    ]).c.kind,
    "radial",
  );
  // Goals not met and coverage behind its share: the goal line losing least,
  // while the network still breaks even.
  const tried = [
    { c: { kind: "radial" }, o: { profit: 2 } },
    { c: { kind: "cover", floor: true }, o: { profit: -0.4 } },
    { c: { kind: "hsr", floor: true }, o: { profit: -3 } },
  ];
  assert.equal(choose(tried, 1, { cover: true }).c.kind, "cover");
  assert.equal(choose(tried, 0.2, { cover: true }).c.kind, "radial");
  assert.equal(choose(tried, 1).c.kind, "radial");
});

test("ideas: lines from every city's downtown, and lines for goals not met", async () => {
  const { cities, measure, short } = await import("../right-of-way/aims.mjs");
  const C = cities(),
    H = hubs(data, 60),
    D = downtown(H),
    sa = C.find((c) => c.name === "San Antonio").p;
  const list = ideas({ lines: [], works: [] }, data, { H, D, C });
  assert.ok(list.some((c) => c.kind === "radial" && near(c.a, sa) < 1), "radials out of downtown San Antonio");
  const lines = [
    { mode: 2, points: [[-10, -300], [500, -2050]], method: "elevated" },
    { mode: 0, points: [[-10, -300], [2560, 80]], method: "road" },
  ];
  const m = measure(lines, data, null, { full: false });
  const need = short(m);
  assert.ok(need.some((g) => g.kind === "hsr"), "Austin to San Antonio not joined yet");
  const more = ideas({ lines, works: [] }, data, { H, D, C, need });
  assert.ok(more.some((c) => c.kind === "hsr" && c.modes[0] === 4 && c.floor));
  assert.ok(more.some((c) => c.kind === "cover" && c.floor));
});

test("watch=mine: the computer takes over your own city", async () => {
  const { watchMine } = await import("../right-of-way/watch.mjs");
  const { modeUrl } = await import("../right-of-way/days.mjs");
  assert.equal(watchMine("?watch=mine"), true);
  assert.equal(watchMine("?watch"), false);
  assert.equal(watchOn("?watch=mine"), true);
  assert.equal(modeUrl("https://x.dev/right-of-way/?daily", "watch=mine"), "/right-of-way/?watch=mine");
  assert.equal(modeUrl("https://x.dev/right-of-way/", "watch"), "/right-of-way/?watch");
});

test("the network plan: radials only from big downtowns, parallel lines extend instead", async () => {
  const { cities } = await import("../right-of-way/aims.mjs");
  const C = cities(),
    H = hubs(data, 60),
    D = downtown(H),
    big = C.filter((c) => c.pop >= 500000).map((c) => c.p);
  const list = ideas({ lines: [], works: [] }, data, { H, D, C });
  for (const c of list.filter((v) => v.kind === "radial"))
    assert.ok(big.some((p) => near(p, c.a) < 1), "radials start at a big downtown, not a suburb's");
  // A line already runs north from downtown 6 km: a radial further out the
  // same way becomes an extension of it.
  const far = H.find((h) => near(D, h.p) > 10000 && near(D, h.p) < 15000);
  const dir = [(far.p[0] - D[0]) / near(D, far.p), (far.p[1] - D[1]) / near(D, far.p)];
  const end = [Math.round(D[0] + dir[0] * 6000), Math.round(D[1] + dir[1] * 6000)];
  const line = { id: 7, mode: 2, points: stops(D, end, 1200) };
  const later = ideas({ lines: [line], works: [] }, data, { H, D, C });
  assert.ok(!later.some((c) => c.kind === "radial" && near(c.b, far.p) < 1), "no parallel radial");
  assert.ok(later.some((c) => c.kind === "extend" && c.extend === 7), "extends the line instead");
});

test("a line it closed isn't offered again for 50 years", () => {
  const H = hubs(data, 60),
    D = downtown(H),
    first = ideas({ lines: [], works: [], month: 100 }, data, { H, D }).find((c) => c.kind === "radial");
  const closed = [{ a: first.b, b: first.a, month: 90 }];
  const again = ideas({ lines: [], works: [], month: 100 }, data, { H, D, closed });
  assert.ok(!again.some((c) => c.id === first.id), "not rebuilt soon after closing");
  const soon = ideas({ lines: [], works: [], month: 90 + 241 }, data, { H, D, closed });
  assert.ok(!soon.some((c) => c.id === first.id), "not 20 years on either");
  const later = ideas({ lines: [], works: [], month: 90 + 601 }, data, { H, D, closed });
  assert.ok(later.some((c) => c.id === first.id), "offered again 50 years on");
});

test("a map with no city of 500,000 still gets ideas (a drawn New Orleans map)", () => {
  const H = hubs(data, 60),
    D = downtown(H),
    C = [
      { name: "Small", pop: 90000, p: [20000, 5000] },
      { name: "Big", pop: 360000, p: [0, 0] },
    ];
  const list = ideas({ lines: [], works: [] }, data, { H, D, C });
  assert.ok(list.length > 0);
  assert.ok(list.some((v) => v.kind === "radial" && v.a[0] === 0 && v.a[1] === 0));
});

// Logan, Dec 29 2026: "why are stops so perfectly spaced".
test("stops sit where people and places are, not at even gaps", () => {
  const P = people(data),
    H = hubs(data, 60),
    D = downtown(H),
    spread = (pts) => {
      const g = pts.slice(1).map((p, i) => near(pts[i], p)),
        m = g.reduce((a, v) => a + v, 0) / g.length;
      return Math.sqrt(g.reduce((a, v) => a + (v - m) ** 2, 0) / g.length) / m;
    };
  const outs = H.filter((h) => near(h.p, D) > 4000 && near(h.p, D) < 15000).slice(0, 5);
  for (const h of outs)
    for (const gap of [400, 800, 1200]) {
      const pts = placed(D, h.p, gap, P, places);
      assert.deepEqual(pts[0], D);
      assert.deepEqual(pts.at(-1), h.p);
      for (let i = 1; i < pts.length - 1; i++) assert.ok(near(pts[i - 1], pts[i]) >= Math.max(300, 0.7 * gap) - 1, "not crowded");
    }
  const all = outs.flatMap((h) => [400, 800].map((g) => spread(placed(D, h.p, g, P, places))));
  assert.ok(all.filter((v) => v > 0.1).length >= 0.6 * all.length, "most lines have uneven gaps: " + all.map((v) => v.toFixed(2)));
  // A line passing UT Austin stops at UT itself.
  const ut = places.find((v) => v.name === "UT Austin").p,
    north = [ut[0] + (ut[0] - D[0]) * 2, ut[1] + (ut[1] - D[1]) * 2];
  assert.ok(placed(D, north, 800, P, places).some((p) => near(p, ut) < 1), "a stop at UT");
  // Through empty country it doesn't stop every 400 m.
  const coach = placed([-12900, 30700], [-36700, 62700], 400, P, places);
  assert.ok(coach.length < 0.5 * stops([-12900, 30700], [-36700, 62700], 400).length, coach.length + " stops");
});

test("the agency: high-speed rail first once carried, then riders and coverage per dollar", () => {
  const tried = [
    { c: { kind: "radial", reach: 5000 }, cost: 300, o: { profit: 2, riders: 4000 } },
    { c: { kind: "cross", reach: 20000 }, cost: 120, o: { profit: -0.5, riders: 9000 } },
    { c: { kind: "hsr", floor: true }, cost: 1900, o: { profit: -12, riders: 15000 } },
  ];
  // Earning $16.55M a month with $7B in the bank: high-speed rail.
  assert.equal(agency(tried, 16.55, { fund: 28 }).c.kind, "hsr");
  // It can't carry high-speed rail's loss: the most riders per dollar.
  assert.equal(agency(tried, 3, { fund: 0 }).c.kind, "cross");
  // Nothing it can carry.
  assert.equal(agency([{ c: { kind: "radial" }, cost: 50, o: { profit: -5, riders: 100 } }], 1), null);
  // Coverage behind its share: goal lines first.
  const goals = [...tried.slice(0, 2), { c: { kind: "cover", floor: true, reach: 8000 }, cost: 20, o: { profit: -0.2, riders: 300 } }];
  assert.equal(agency(goals, 5, { cover: true }).c.kind, "cover");
});

test("the next piece of high-speed rail always makes the shortlist", () => {
  const list = [
    ...[1, 2, 3, 4].map((i) => ({ kind: "extend", id: "e" + i })),
    { kind: "extend", id: "hsr", hsr: true },
  ];
  assert.ok(shortlist(list).some((c) => c.id === "hsr"));
});

test("a bus on its one best street stops where people are along that street", async () => {
  const { streets } = await import("../right-of-way/streets.mjs");
  const { streetLine } = await import("../right-of-way/ways.mjs");
  const { placer } = await import("../right-of-way/watch.mjs");
  const road = streets(load("streets.bin").buffer),
    P = people(data),
    H = hubs(data, 60),
    D = downtown(H),
    place = placer(data),
    onPath = (p, legs) => legs.some((l) => l.some((q) => near(p, q) < 1));
  let checked = 0,
    uneven = 0;
  for (const h of H.filter((h) => near(h.p, D) > 5000 && near(h.p, D) < 15000).slice(0, 6)) {
    const t = streetLine(road, placed(D, h.p, 400, P, places), (path) => place(path, 0));
    if (!t) continue;
    checked++;
    assert.equal(t.legs.length, t.points.length - 1);
    for (const p of t.points) assert.ok(onPath(p, t.legs), "stop on its street");
    const g = t.points.slice(1).map((p, i) => near(t.points[i], p));
    for (const v of g.slice(0, -1)) assert.ok(v >= 150, "stops " + Math.round(v) + " m apart");
    const m = g.reduce((a, v) => a + v, 0) / g.length;
    if (Math.sqrt(g.reduce((a, v) => a + (v - m) ** 2, 0) / g.length) / m > 0.1) uneven++;
  }
  assert.ok(checked >= 3);
  assert.ok(uneven >= checked - 1, uneven + " of " + checked + " uneven");
});
