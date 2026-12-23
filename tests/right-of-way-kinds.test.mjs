// More building kinds (right-of-way/kinds.mjs): numbers in range, and
// catchment kinds earn less where their kind already serves the people.
import test from "node:test";
import assert from "node:assert/strict";
import { build, draw, first, kinds } from "../right-of-way/kinds.mjs";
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
