import test from 'node:test';
import assert from 'node:assert/strict';
import { FLIGHT, flightPlan } from '../autobattler/tally.mjs';

test('run rewards: XP and shards fly in together and land together', () => {
  for (const [xp, shards] of [[120, 50], [15, 200], [400, 10], [60, 60]]) {
    const plan = flightPlan(xp, shards);
    assert.equal(plan.xp.start, plan.shards.start, 'both flocks leave at once');
    assert.equal(plan.xp.first, plan.shards.first, 'both counts start climbing at once');
    assert.equal(plan.xp.last, plan.shards.last, 'both counts finish at once');
    const lastOrb = step => step.start + (step.count - 1) * step.gap + FLIGHT.duration;
    assert.ok(Math.abs(lastOrb(plan.xp) - lastOrb(plan.shards)) < 1, 'the last orbs land together');
    assert.ok(plan.total > plan.xp.last);
  }
});

test('run rewards: one kind alone still flies, and nothing earned flies nothing', () => {
  const xp = flightPlan(90, 0);
  assert.ok(xp.xp && !xp.shards);
  const shards = flightPlan(0, 40);
  assert.ok(shards.shards && !shards.xp);
  const none = flightPlan(0, 0);
  assert.ok(!none.xp && !none.shards);
});
