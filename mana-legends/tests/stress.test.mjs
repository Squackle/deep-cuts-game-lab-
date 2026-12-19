import test from 'node:test';
import assert from 'node:assert/strict';
import { COMMANDERS } from '../autobattler/commanders.mjs';
import { BALANCE, ECONOMY } from '../autobattler/roster.mjs';
import { simulate, fitsField } from '../autobattler/simulate.mjs';
import { pressure, renderStress, soakRun, stressScenarios } from '../tools/stress.mjs';

test('adversarial boards replay identically after transport, including simultaneous effects', () => {
  const seen = new Set();
  const results = {};
  for (const { name, a, b, seed } of stressScenarios()) {
    assert.ok(fitsField(a) && fitsField(b), name);
    const pair = JSON.stringify([a, b]);
    const result = simulate(a, b, seed);
    assert.equal(JSON.stringify([a, b]), pair, name + ' altered the input');
    assert.deepEqual(result, simulate(...JSON.parse(pair), seed), name);
    assert.ok(result.ticks <= BALANCE.maxTicks);
    assert.equal(result.events.at(-1).kind, 'end');
    assert.ok(result.events.every((e, i, es) => !i || e.tick >= es[i - 1].tick), name);
    for (const e of result.events.filter(e => e.kind === 'commander' && e.spellKind !== 'spark')) {
      seen.add(e.side === 'A' ? a.commander : b.commander);
    }
    results[name] = pressure(result);
  }
  assert.deepEqual(seen, new Set(COMMANDERS.map(c => c.id)));
  assert.ok(results.swarm.spawns >= 24 && results.swarm.peakLive >= 20);
  assert.ok(results.burst.peakDeaths >= 3);
  assert.ok(results.cascade.peakEvents >= 25);
  assert.ok(results.regrowth.revivals >= 4);
  assert.ok(results.barrage.sparks >= 10 && results.barrage.peakEvents >= 40);
});

test('consecutive expeditions survive saves and replay each actual shop team', () => {
  const a = soakRun(0);
  const b = soakRun(1);
  assert.notEqual(a.commander, b.commander);
  assert.equal(a.path.length, a.rounds);
  assert.equal(Math.max(a.rounds, b.rounds), ECONOMY.roundsToWin);
  assert.deepEqual(soakRun(0), a, 'second expedition must not contaminate the first');
});

test('a repeated summon burst reuses geometry and programs and delivers every event', async () => {
  const burst = stressScenarios().find(s => s.name === 'burst');
  const { scenes: [first, second] } = await renderStress('low', 2, [burst]);
  assert.ok(first.peakCalls > 0 && first.peakTriangles > 0);
  assert.equal(first.events, second.events);
  assert.equal(second.geometriesAfterClear, first.geometriesAfterClear);
  assert.equal(second.programsAfterClear, first.programsAfterClear);
});
