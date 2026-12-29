import assert from 'node:assert/strict';
import test from 'node:test';
import { EQUITY } from '../austin-below/finance.mjs';
import { careful, run, spam } from '../scripts/austin-below-economy-sim.mjs';

// The whole economy, played headless: borrowing everything and building as fast as cash allows
// goes broke, while one well-run project at a time refinances and grows slowly.
test('spamming loans and floors gets foreclosed within two years', () => {
  const { over } = run(spam, 24);
  assert.equal(over?.reason, 'foreclosure');
});

test('a careful company survives ten years, refinances, and ends worth more than it started', () => {
  const { state, rows, over } = run(careful, 120);
  assert.equal(over, null);
  assert.ok(state.refinanced >= 1, 'the first tower moved onto a mortgage');
  assert.ok(rows.at(-1).worth > EQUITY * 1.5, `worth ${rows.at(-1).worth}`);
  assert.ok(rows.find(row => row.month === 24).towers <= 3, 'growth is earned: no more than three towers in two years');
  assert.ok(rows.at(-1).towers >= 3, 'a renovation, presales, a partner and refinancing fund a third tower within ten years');
  assert.ok(Object.values(state.holdings).some(property => property.reno), 'it started small with a renovation');
});
