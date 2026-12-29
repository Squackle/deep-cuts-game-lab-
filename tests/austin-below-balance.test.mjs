import assert from 'node:assert/strict';
import test from 'node:test';
import { SCENARIOS } from '../austin-below/scenarios.mjs';
import { playScenario } from '../scripts/austin-below-balance.mjs';

// At today's prices every scenario can still be won, all three stars, by a plain plan: buy a
// block, build, let a manager lease, borrow when short and repay when flush (scripts/austin-below-balance.mjs).
for (const scenario of SCENARIOS) {
  test(`${scenario.name}: a simple strategy wins all three stars`, () => {
    const result = playScenario(scenario.id);
    assert.equal(result.stars, 3, JSON.stringify(result));
    assert.ok(result.months <= scenario.months, `${scenario.id} won in month ${result.months}`);
  });
}
