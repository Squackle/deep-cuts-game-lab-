import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createEngine, DIFFICULTY, MAPS} from '../engine.mjs';
import {MISSIONS} from '../missions.mjs';
import {difficultyImpact, missionIntel} from '../mission-briefing.mjs';

test('Cinder Skies briefing uses the actual vent cadence and first relevant waves', () => {
 const battle = createEngine(1, 'campaign', 'caldera', 'cinder-skies');
 assert.deepEqual(missionIntel(MISSIONS['cinder-skies'], MAPS.caldera, battle.types), [
  ['Lava vents', 'Every 15s'], ['Flying enemies', 'From wave 5'], ['Armored enemies', 'From wave 1']
 ]);
});

test('briefing difficulty matches mission enemy health and survives a saved run', () => {
 assert.match(difficultyImpact('easy'), /23% less enemy health/);
 assert.match(difficultyImpact('hard'), /32% more enemy health/);
 assert.equal(difficultyImpact('normal'), 'Standard enemy health.');
 for (const [level, multiplier] of Object.entries(DIFFICULTY)) {
  const battle = createEngine(1, 'campaign', 'caldera', 'cinder-skies');
  assert(battle.command({type:'difficulty', level}));
  assert(battle.command({type:'wave'}));
  const enemy = battle.state.enemies[0] ?? (battle.step(), battle.state.enemies[0]);
  assert.equal(enemy.maxHp, Math.ceil(battle.types[enemy.kind].hp * multiplier));
  const resumed = createEngine(1, 'campaign', 'caldera', 'cinder-skies');
  assert(resumed.restore(battle.snapshot()));
  assert.equal(resumed.state.difficulty, level);
 }
});
