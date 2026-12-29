import assert from 'node:assert/strict';
import test from 'node:test';
import { playSandbox } from '../scripts/austin-below-balance.mjs';

// The sandbox never ends on its own. A plain plan (buy a block, build, let a manager lease, borrow
// when short, repay when flush; scripts/austin-below-balance.mjs) plays 15 years without the bank
// foreclosing, and the company grows past the first net-worth milestones.
test('a simple strategy plays a 15-year sandbox and climbs the milestones', () => {
  const result = playSandbox({ years: 15 });
  assert.equal(result.over, null, JSON.stringify(result));
  assert.equal(result.months, 180);
  assert.ok(result.milestones.gain >= 2, `net worth milestones: ${result.milestones.gain}, gain ${result.gain}`);
  assert.ok(result.towers >= 2, `${result.towers} towers`);
  assert.ok(result.reached.some(item => item.id === 'gain' && item.target === 100000));
  // Each rung is reached once, in order.
  const gains = result.reached.filter(item => item.id === 'gain').map(item => item.target);
  assert.deepEqual(gains, [...gains].sort((a, b) => a - b));
  assert.equal(new Set(gains).size, gains.length);
});
