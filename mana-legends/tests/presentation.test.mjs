// 2.15.0 combat presentation: commander entrances and wins, shield wear and
// shattering, creatures that climb back out of the ground, spell telegraphs.
// The arena runs headlessly (tools/headless-gl.mjs), so these check that the
// effects fire and that fights still finish, not how they look on a GPU.
import assert from 'node:assert/strict';
import test from 'node:test';
import { installHeadless } from '../tools/headless-gl.mjs';

const host = installHeadless({ width: 390, height: 844, ratio: 2 });
const { makeArena } = await import('../arena/stage.mjs');
const { COMMANDER_FLOURISH, entranceTimes, flourishFor, lungeOffset, riseOffset, shieldStage } = await import('../arena/flourish.mjs');
const { COMMANDERS, commanderById } = await import('../autobattler/commanders.mjs');
const { buildOpponent } = await import('../autobattler/economy.mjs');
const { simulate } = await import('../autobattler/simulate.mjs');
const { cardById } = await import('../autobattler/roster.mjs');
const { tokenCard } = await import('../autobattler/tokens.mjs');
const { SOUND_CUES } = await import('../autobattler/sound.mjs');

test('every commander has its own entrance style', () => {
  const styles = new Set();
  for (const commander of COMMANDERS) {
    const look = COMMANDER_FLOURISH[commander.id];
    assert.ok(look, commander.id + ' has a flourish');
    assert.ok(look.colors.length >= 3, commander.id + ' colors');
    styles.add(look.style);
  }
  assert.equal(styles.size, COMMANDERS.length, 'no two commanders share a style');
  assert.ok(flourishFor('someone-new').style, 'an unknown commander still gets one');
  const slow = entranceTimes(1), fast = entranceTimes(3);
  assert.ok(slow.A < slow.B && fast.B < slow.B, 'yours enters first, faster speeds enter sooner');
});

test('shields wear in stages and creatures rise out of the ground', () => {
  assert.equal(shieldStage(0, 50), 0);
  assert.equal(shieldStage(50, 50), 1);
  assert.equal(shieldStage(30, 50), 2);
  assert.equal(shieldStage(10, 50), 3);
  assert.equal(shieldStage(80, 50), 1, 'a shield that grew past its peak is whole');
  assert.ok(riseOffset(0) < -.5 && riseOffset(.3) < 0 && riseOffset(.6) === 0);
  assert.equal(riseOffset(0, false), 0, 'reduced motion: no climb');
  assert.ok(lungeOffset(.2) < 0, 'draws back before the lunge');
  assert.ok(lungeOffset(.55) > .3, 'then drives in');
  assert.equal(lungeOffset(0), 0); assert.equal(lungeOffset(1), 0);
});

test('every new cue has a sound', () => {
  for (const key of ['shield-break', 'revive', 'entrance', 'commander-win']) assert.ok(SOUND_CUES[key], key);
});

// Seed 20: shields break eleven times and one creature comes back mid-fight
// (Edgar Markov vs Atraxa). A creature returned during the opening casts is
// already on the board when the fight starts, so it has nothing to climb out of.
const a = buildOpponent(140, 6), b = buildOpponent(261, 6);
const result = simulate(a, b, 20);
const cardFor = unit => tokenCard(unit.cardId) || cardById(unit.cardId);
const commanderCard = id => { const c = commanderById(id); return c && { id: c.id, name: c.name, typeLine: c.typeLine, colors: c.colors, cost: 6, toughness: 6, keywords: [] }; };
const commanders = [['A', a.commander], ['B', b.commander]].map(([side, id]) => ({ key: side + ':' + side + '-commander', card: commanderCard(id), commander: true, side, hp: 1, maxHp: 1, star: 1 }));

function watch(motion, effects = 'full') {
  const arena = makeArena(host.canvas, { quality: () => 'balanced', autoQuality: () => false, motion: () => motion, effects: () => effects });
  for (const key of ['flourishes', 'shieldBreaks', 'revives', 'markers']) delete host.canvas.dataset[key];
  const cues = [];
  let done = false, frames = 0;
  try {
    arena.play(result, { cardFor, commanders, speed: () => 2, onCue: key => cues.push(key), onDone: () => { done = true; } });
    for (; frames < 6000 && !done; frames++) host.frame(1000 / 60);
    const count = key => Number(host.canvas.dataset[key]) || 0;
    return { done, cues, flourishes: count('flourishes'), breaks: count('shieldBreaks'), revives: count('revives'), markers: count('markers') };
  } finally { arena.dispose(); }
}

test('a fight plays entrances, shield breaks, a return and a winning bow', () => {
  assert.ok(result.winner === 'A' || result.winner === 'B');
  for (const [motion, effects] of [[true, 'full'], [true, 'low'], [false, 'full']]) {
    const run = watch(motion, effects);
    const label = motion ? effects : 'reduced motion';
    assert.ok(run.done, label + ': fight finished');
    assert.equal(run.flourishes, 3, label + ': two entrances and one win');
    assert.ok(run.breaks >= 5, label + ': shields shattered ' + run.breaks);
    assert.equal(run.revives, 1, label + ': one creature came back');
    assert.equal(run.cues.filter(key => key === 'entrance').length, 2);
    assert.equal(run.cues.filter(key => key === 'commander-win').length, 1);
    assert.ok(run.cues.includes('shield-break') && run.cues.includes('revive'));
  }
});

test('skipping a fight plays no entrances or bows', () => {
  const arena = makeArena(host.canvas, { quality: () => 'low', autoQuality: () => false });
  delete host.canvas.dataset.flourishes;
  try {
    let done = false;
    arena.play(result, { cardFor, commanders, speed: () => 1, onDone: () => { done = true; } });
    arena.skip();
    for (let i = 0; i < 120; i++) host.frame(1000 / 60);
    assert.ok(done);
    assert.equal(Number(host.canvas.dataset.flourishes) || 0, 0);
  } finally { arena.dispose(); }
});
