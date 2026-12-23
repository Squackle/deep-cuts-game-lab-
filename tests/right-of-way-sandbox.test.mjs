// Sandbox mode: its own save slot, every district open, money that never
// runs out, and nothing that would touch the career save.
import test from "node:test";
import assert from "node:assert/strict";
import {
  allDistricts,
  careerKey,
  pin,
  plenty,
  prepare,
  sandboxKey,
  sandboxOn,
  sandboxState,
  switchTo,
} from "../right-of-way/sandbox.mjs";
import { inside } from "../right-of-way/engine.mjs";
import { settle } from "../right-of-way/economy.mjs";

test("the sandbox has its own save slot and address flag", () => {
  assert.notEqual(sandboxKey, careerKey);
  assert.equal(careerKey, "right-of-way.tx.1", "career saves keep loading");
  assert.equal(sandboxOn("?sandbox"), true);
  assert.equal(sandboxOn("?a=1&sandbox="), true);
  assert.equal(sandboxOn(""), false);
  assert.equal(sandboxOn("?sand"), false);
  assert.equal(switchTo("https://lab.dev/right-of-way/", true), "/right-of-way/?sandbox");
  assert.equal(switchTo("https://lab.dev/right-of-way/?sandbox", false), "/right-of-way/?play");
  assert.equal(switchTo("https://lab.dev/right-of-way/?perf=1&sandbox#x", false), "/right-of-way/?perf=1&play#x");
});

test("every district in the study area is open", () => {
  const all = allDistricts();
  assert.ok(all.length > 400, all.length);
  assert.equal(new Set(all).size, all.length);
  for (const k of all) assert.ok(inside(k.split(",").map((v) => v * 4000 + 2000)), k);
  // Nothing inside the study area is missed.
  for (let y = -20; y < 50; y++)
    for (let x = -50; x < 20; x++)
      if (inside([x * 4000 + 2000, y * 4000 + 2000])) assert.ok(all.includes(x + "," + y), x + "," + y);
  const s = sandboxState();
  assert.deepEqual(new Set(s.owned), new Set(all));
  assert.equal(s.sandbox, true);
  assert.equal(s.coached, true);
  assert.equal(s.instant, true);
});

test("money never runs out and goals stay off", () => {
  const s = sandboxState();
  s.cash -= 5e5;
  s.debt = 300;
  s.goal = { n: 1 };
  pin(s);
  assert.equal(s.cash, plenty);
  assert.equal(s.debt, 0);
  // A loss-making month never cuts service.
  for (let m = 0; m < 6; m++) {
    s.cash = -10;
    const notes = settle(s, { net: -50, stats: [] });
    pin(s);
    assert.ok(notes.length <= 1);
    assert.equal(s.cut, false);
    assert.equal(s.cash, plenty);
  }
  prepare(s);
  assert.equal(s.goal, undefined);
  // A sandbox save keeps the player's build-time choice.
  s.instant = false;
  prepare(s);
  assert.equal(s.instant, false);
});

test("pin leaves a career save alone", () => {
  const career = { cash: 12, debt: 100, cut: true, owned: ["0,0"] };
  pin(career);
  assert.deepEqual(career, { cash: 12, debt: 100, cut: true, owned: ["0,0"] });
});
