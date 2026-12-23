// More building kinds (right-of-way/kinds.mjs): numbers in range, and
// catchment kinds earn less where their kind already serves the people.
import test from "node:test";
import assert from "node:assert/strict";
import { build, draw, first, kinds, shopDraw } from "../right-of-way/kinds.mjs";
import { project, uses } from "../right-of-way/land.mjs";
import { labels } from "../right-of-way/operations.mjs";

test("ten more kinds, each with a name in Develop and in the books", () => {
  assert.equal(kinds.length, 10);
  assert.equal(uses.length, first + 10);
  assert.deepEqual(labels, uses);
});

test("every kind costs, rents and employs in a sensible range", () => {
  kinds.forEach((k, i) => {
    const use = first + i,
      m2 = Math.max(k.least, 4000),
      q = project(m2, { use, stories: k.stories, coverage: k.coverage, share: 0 });
    assert.equal(q.name, k.name);
    assert.ok(q.cost > 0 && q.rent > 0, k.name);
    // Yield on building cost alone, before land: 2-12% a year; arenas
    // rarely pay their way (most are publicly funded), about 1.5%.
    const y = (12 * q.rent) / q.cost;
    assert.ok(y > (k.name === "Arena" ? 0.01 : 0.02) && y < 0.12, k.name + " yields " + y.toFixed(3));
    assert.ok(q.jobs > 0 || q.homes > 0, k.name);
  });
  const t = build(4000, 5, 3, 45);
  assert.ok(t.homes > 20 && t.homes < 60, "townhouses on an acre: " + t.homes);
  assert.equal(build(4000, 6, 1, 40).shops, build(4000, 6, 1, 40).jobs, "grocery jobs are shop jobs");
});

test("a second grocery next to the first earns less; far away it doesn't", () => {
  const people = () => 9000;
  const q = { floor: 45000 };
  assert.equal(draw(6, [0, 0], q, [], people), 1);
  assert.equal(draw(6, [0, 0], q, [{ p: [500, 0], floor: 45000 }], people), 0.5);
  assert.equal(draw(6, [0, 0], q, [{ p: [5000, 0], floor: 45000 }], people), 1);
  assert.equal(draw(10, [0, 0], q, [{ p: [0, 0] }], people), 1, "warehouses have no catchment");
  // Hotels go by jobs: 40 jobs a room.
  assert.equal(draw(9, [0, 0], { rooms: 100 }, [], () => 2000), 0.5);
});

test("shops pay only as far as shoppers around them go", () => {
  const shop = project(2500, { use: 2, stories: 2, coverage: 55, share: 0 }),
    ft = shop.shops * 440;
  const near = (a, b) => Math.abs(a - b) < 0.01;
  // Enough shoppers for twice the floor: full rent and a little more.
  assert.ok(near(shopDraw([0, 0], shop, [], ft / 10), 1.1));
  // Five more shops nearby and shoppers for two: a third of the rent each.
  const others = Array.from({ length: 5 }, () => ({ p: [300, 0], ft }));
  assert.ok(near(shopDraw([0, 0], shop, others, ft / 10), 1 / 3));
  // Far away they don't count.
  assert.ok(near(shopDraw([0, 0], shop, [{ p: [5000, 0], ft }], ft / 20), 1));
  // Mixed use: only the shop floor's share of the rent changes.
  const mixed = project(2500, { use: 3, stories: 6, coverage: 60, share: 70 });
  const d = shopDraw([0, 0], mixed, others, 0);
  assert.ok(d > 0.6 && d < 1, "mixed use keeps its homes' rent: " + d);
  assert.equal(shopDraw([0, 0], project(2500, { use: 0, stories: 5, coverage: 55, share: 100 }), others, 0), 1);
});
