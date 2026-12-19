import test from 'node:test';
import assert from 'node:assert/strict';
import { BOSS_ROUND, buildOpponent, chooseCommander, freshRun } from '../autobattler/economy.mjs';
import { COMMANDERS, commanderById } from '../autobattler/commanders.mjs';
import { cardById } from '../autobattler/roster.mjs';
import { ROUND_TITLES, bossPreview } from '../autobattler/encounters.mjs';

function onPlane(seed, extra = {}) {
  const run = chooseCommander(freshRun(seed), 'edgar-markov').state;
  const state = { ...run, round: 5, ...extra };
  state.opponent = buildOpponent(state.seed, state.round, state.mode, state.plane, state.lineup);
  return state;
}

test('the roadmap forecasts the real boss and lineup from round one in both difficulties', () => {
  assert.equal(ROUND_TITLES.length, BOSS_ROUND);
  const commanders = new Set();
  for (const mode of ['practice', 'expedition']) for (let seed = 1; seed <= 40; seed++) {
    const state = onPlane(seed, { round: 1, mode });
    const preview = bossPreview(state);
    const boss = buildOpponent(seed, BOSS_ROUND, mode, state.plane, state.lineup);
    assert.equal(preview.commander, boss.commander);
    assert.equal(preview.move.id, boss.bossMove);
    assert.equal(preview.name, commanderById(boss.commander).name);
    assert.equal(preview.lineup, boss.units.map(u => cardById(u.cardId).name + ' ' + u.star + '★').join(' · '));
    assert.equal(preview.threat.includes('Jeweled Lotus'), !!boss.relics?.includes('jeweled-lotus'));
    assert.ok(preview.counter.length > 12);
    assert.deepEqual(bossPreview({ ...state, round: BOSS_ROUND }), preview);
    commanders.add(preview.commander);
  }
  assert.equal(commanders.size, COMMANDERS.length);
});

test('scouting reflects upgraded targeting rather than advising spacing against a global hit', () => {
  const expected = new Map([['ur-storm', /burns every/], ['rafiq-flurry', /critical/], ['niv-overload', /nearby/], ['edgar-feast', /two weakest/] ]);
  for (let seed = 1; seed < 300 && expected.size; seed++) {
    const preview = bossPreview(onPlane(seed));
    for (const option of preview.evolutions) {
      if (!expected.has(option.id)) continue;
      assert.match(preview.threat, expected.get(option.id));
      expected.delete(option.id);
    }
  }
  assert.equal(expected.size, 0);
});
