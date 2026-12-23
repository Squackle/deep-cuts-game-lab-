// Developments and roads (lot.mjs onRoads): a lot can't cover a main road,
// becomes a highway cap over a highway, and closes a local street it covers.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { onRoads, square } from "../right-of-way/lot.mjs";

const load = (n) => JSON.parse(readFileSync(new URL("../right-of-way/" + n, import.meta.url)));
const data = { ...load("base.json"), ...load("road.json") };

test("a small lot inside a block touches no road", () => {
  const r = onRoads(square([-4043, 4259], null, 50).map(([x, y]) => [x + 3000, y - 3000]), {});
  assert.deepEqual(r, { main: false, cap: 0, closed: 0 });
});

test("a big downtown lot would close local streets", () => {
  const r = onRoads(square([150, -700], null, 200), data);
  assert.ok(r.closed > 1000, "street land: " + r.closed);
  assert.equal(r.cap, 0);
});

test("a lot over a highway is a cap, frontage roads included", () => {
  const r = onRoads(square([-3714, 4328], null, 80), data);
  assert.equal(r.main, false);
  assert.ok(r.cap > 3000 && r.cap <= 6400, "deck " + r.cap);
});

test("the game charges for caps and closures and keeps main roads open", () => {
  const game = readFileSync(new URL("../right-of-way/game.mjs", import.meta.url), "utf8");
  assert.match(game, /Main roads stay open/);
  assert.match(game, /capRate = 0\.0038/);
  assert.match(game, /clear: v\.clear \+ w\.cost/);
});
