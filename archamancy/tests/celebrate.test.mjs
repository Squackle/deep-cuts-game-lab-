import test from 'node:test';
import assert from 'node:assert/strict';
import {sparkPlan, starBurst, confetti} from '../celebrate.mjs';

test('spark plans are deterministic, bounded and use the mana colours', () => {
 const a = sparkPlan(14, 2), b = sparkPlan(14, 2);
 assert.deepEqual(a, b);
 assert.equal(a.length, 14);
 for (const p of a) {
  assert.ok(p.dist >= 38 && p.dist <= 84);
  assert.ok(p.size >= 4 && p.size <= 9);
  assert.match(p.color, /^#[0-9a-f]{6}$/);
 }
});

test('celebrations are safe no-ops without a target', () => {
 assert.equal(starBurst(null), 0);
 assert.equal(confetti(null), 0);
});
