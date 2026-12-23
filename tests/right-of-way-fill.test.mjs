// Fill in Develop (right-of-way/fill.mjs): a zone splits into lots and each
// lot gets the plan that scores best, with the station area's room shared.
import test from "node:test";
import assert from "node:assert/strict";
import { assign, clip, kinds, middle, plans, score, split, tidy, totals, zoneFault } from "../right-of-way/fill.mjs";
import { area, contains, project } from "../right-of-way/land.mjs";

const rect = (w, h) => [
  [0, 0],
  [w, 0],
  [w, h],
  [0, h],
];

test("a rectangle splits into whole lots about 50 m a side, covering it", () => {
  const lots = split(rect(200, 100));
  assert.equal(lots.length, 8);
  assert.equal(lots.reduce((a, l) => a + area(l), 0), 20000);
  // Stretched to fit: 230 m by 110 m makes 5 by 2 lots of 46 by 55 m.
  const odd = split(rect(230, 110));
  assert.equal(odd.length, 10);
  for (const l of odd) assert.ok(Math.abs(area(l) - 2530) < 2, area(l));
});

test("an L-shaped zone keeps its shape and leaves slivers open", () => {
  const L = [
    [0, 0],
    [200, 0],
    [200, 100],
    [100, 100],
    [100, 200],
    [0, 200],
  ];
  const lots = split(L);
  const sum = lots.reduce((a, l) => a + area(l), 0);
  assert.equal(sum, area(L));
  for (const l of lots) assert.ok(contains(L, middle(l)));
  // Turned 30°: edges cut cells, and the small corners stay open space.
  const turned = split(L, [Math.cos(0.52), Math.sin(0.52)]);
  const kept = turned.reduce((a, l) => a + area(l), 0);
  assert.ok(kept <= area(L) + 5 && kept > 0.8 * area(L), kept);
  for (const l of turned) assert.ok(area(l) >= 600 && l.length >= 3);
});

test("clip and tidy give clean lots", () => {
  const half = clip(rect(100, 100), [
    [50, -10],
    [150, -10],
    [150, 110],
    [50, 110],
  ]);
  assert.equal(area(half), 5000);
  assert.deepEqual(tidy([[0, 0], [1, 0], [50, 0], [100, 0.2], [100, 100], [0, 100]]), [
    [0, 0],
    [100, 0],
    [100, 100],
    [0, 100],
  ]);
});

test("zones that cross themselves or run too big are refused", () => {
  assert.equal(zoneFault(rect(200, 100)), "");
  assert.match(zoneFault([[0, 0], [100, 100], [100, 0], [0, 100]]), /crosses itself/);
  assert.match(zoneFault(rect(800, 800)), /30 hectares/);
  assert.equal(split(rect(1800, 1800)).length, 0, "too many lots");
});

// A toy market: each lot's area has room for 6,000 homes + jobs; homes rent
// better when offices are around and the other way round.
function market(room = 6000) {
  return (lot, k, add) => {
    // Homes, offices, shops and mixed use only (the added kinds have their
    // own test in right-of-way-kinds.test.mjs).
    if (plans[k].use > 3) return null;
    const q = lot.qs[k],
      used = (add.n + q.residents + q.jobs) / room,
      mix = 1 + 0.5 * Math.min(1, (q.residents ? add.jobs : add.residents) / 2000),
      rent = (q.residents + q.jobs) * 0.001 * mix * (used > 1 ? 0.5 : 1),
      total = q.cost + 5;
    return { rent, used, yearly: (12 * rent) / total };
  };
}
const lotsOf = (n, a = {}) =>
  Array.from({ length: n }, () => ({ area: a, qs: plans.map((p) => project(2500, p)) }));

test("every lot gets a plan, and the area's room is shared", () => {
  const lots = lotsOf(8),
    pick = assign(lots, market());
  assert.equal(pick.length, 8);
  const used = pick.reduce((a, k, i) => a + (k < 0 ? 0 : lots[i].qs[k].residents + lots[i].qs[k].jobs), 0);
  assert.ok(used <= 6000, "stays within the area's room: " + used);
  assert.ok(pick.some((k) => k >= 0));
  // Mixing pays in this market, so not every lot gets the same use.
  const uses = new Set(pick.filter((k) => k >= 0).map((k) => plans[k].use));
  assert.ok(uses.size >= 2, [...uses].join());
});

test("a full area leaves lots open, and a chosen use is kept", () => {
  const lots = lotsOf(6);
  assert.ok(assign(lots, market(0)).every((k) => k === -1));
  lots[0].choice = 2;
  lots[1].choice = -1;
  const pick = assign(lots, market(0));
  assert.equal(plans[pick[0]].use, 2, "shops, as tapped, even when full");
  assert.equal(pick[1], -1);
  assert.deepEqual(kinds, [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, -1]);
});

test("score prefers yield, then homes and jobs", () => {
  const q = { residents: 3000, jobs: 0 };
  assert.ok(score(0.06, q) > score(0.06, { residents: 0, jobs: 100 }));
  assert.ok(score(0.07, { residents: 0, jobs: 0 }) > score(0.06, q));
  const t = totals([
    { plan: plans[0], q: project(2500, plans[0]), total: 10, rent: 0.05 },
    { plan: plans[2], q: project(2500, plans[2]), total: 20, rent: 0.1 },
  ]);
  assert.deepEqual(t.by.slice(0, 4), [1, 1, 0, 0]);
  assert.equal(t.cost, 30);
  assert.ok(Math.abs(t.yearly - (12 * 0.15) / 30) < 1e-12);
});

test("blocks: lots sit inside city blocks, lined up with their streets, never on a street", async () => {
  const { blockAt, lotAt, lotsIn } = await import("../right-of-way/blocks.mjs");
  // Streets every 100 m, turned 37°.
  const rot = ([x, y]) => [x * 0.8 - y * 0.6, x * 0.6 + y * 0.8];
  const segs = [];
  for (let k = -400; k <= 400; k += 100) {
    segs.push([...rot([k, -400]), ...rot([k, 400]), 7.5]);
    segs.push([...rot([-400, k]), ...rot([400, k]), 7.5]);
  }
  const onStreet = (p) =>
    segs.some(([ax, ay, bx, by, hw]) => {
      const dx = bx - ax,
        dy = by - ay,
        t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy)));
      return Math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy) < hw - 0.5;
    });
  const b = blockAt(rot([50, 50]), segs);
  assert.ok(Math.abs(area(b.ring) - 85 * 85) < 900, "one block, inside its streets: " + area(b.ring));
  assert.ok(contains(b.ring, rot([50, 50])));
  assert.equal(blockAt(rot([0, 50]), segs), null, "a street is no block");
  // A big block splits into lots; the lot holds the tap.
  const lot = lotAt(rot([30, 30]), segs, 35);
  assert.ok(area(lot) < area(b.ring) && contains(lot, rot([30, 30])));
  // A zone over three blocks and the streets between: lots only on blocks.
  const zone = [rot([-60, -60]), rot([160, -60]), rot([160, 40]), rot([-60, 40])];
  const xs = zone.map((p) => p[0]),
    ys = zone.map((p) => p[1]);
  const lots = lotsIn([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], (x, y) => contains(zone, [x, y]), segs, 50);
  assert.ok(lots.length >= 4, "lots: " + lots.length);
  for (const r of lots) for (const p of r) assert.ok(!onStreet(p), "corner on a street: " + p);
  assert.equal(blockAt([0, 0], [], 100), null, "open country has no block");
});

test("a lot across a street splits into one piece each side, tied by a sky bridge", async () => {
  const blocks = await import("../right-of-way/blocks.mjs");
  // A 100 x 120 m lot with a local street (7.5 m) through its middle.
  const ring = [[-50, -60], [50, -60], [50, 60], [-50, 60]],
    street = [[-200, 0, 200, 0, blocks.width.road]],
    parts = blocks.splitAt(ring, street);
  assert.equal(parts.length, 2);
  for (const r of parts) {
    const ys = r.map((p) => p[1]);
    assert.ok(Math.min(...ys) > 0 || Math.max(...ys) < 0, "each piece on one side");
  }
  const links = blocks.links(parts);
  assert.equal(links.length, 1);
  assert.ok(links[0].d > 10 && links[0].d < 30, "the bridge spans the street: " + links[0].d);
  assert.ok(Math.abs(links[0].a[0]) < 10, "mid-block: " + links[0].a);
  // Far apart pieces get no bridge.
  assert.equal(blocks.links([parts[0], parts[1].map(([x, y]) => [x + 500, y])]).length, 0);
});
