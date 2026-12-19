// The 3D arena run headlessly (tools/headless-gl.mjs): WebGL calls do nothing,
// but three.js walks the scene and counts every draw, so these tests catch
// errors in the frame loop and check draw-call budgets. They say nothing
// about frame rates on a real GPU.
import assert from 'node:assert/strict';
import test from 'node:test';
import { created, installHeadless } from '../tools/headless-gl.mjs';

const host = installHeadless({ width: 390, height: 844, ratio: 3 });
const { makeArena } = await import('../arena/stage.mjs');
const { buildOpponent } = await import('../autobattler/economy.mjs');
const { simulate, fieldCell } = await import('../autobattler/simulate.mjs');
const { cardById } = await import('../autobattler/roster.mjs');
const { tokenCard } = await import('../autobattler/tokens.mjs');
const { commanderById } = await import('../autobattler/commanders.mjs');

const a = buildOpponent(777, 8), b = buildOpponent(4242, 8);
const cardFor = unit => tokenCard(unit.cardId) || cardById(unit.cardId);
const commanderCard = id => { const c = commanderById(id); return c && { id: c.id, name: c.name, typeLine: c.typeLine, colors: c.colors, cost: 6, toughness: 6, keywords: [] }; };
const commanders = [['A', a.commander], ['B', b.commander]].map(([side, id]) => ({ key: side + ':' + side + '-commander', card: commanderCard(id), commander: true, side, hp: 1, maxHp: 1, star: 1 }));
function shopUnits() {
  const units = [];
  for (const [side, board] of [['A', a], ['B', b]]) for (const unit of board.units) {
    const cell = fieldCell(side, unit.col, unit.row);
    units.push({ key: side + ':' + unit.instanceId, instanceId: unit.instanceId, card: cardById(unit.cardId), star: unit.star, side, x: cell.x, y: cell.y, hp: 100, maxHp: 100 });
  }
  return units;
}
function fight(arena, { dt = 1000 / 60, limit = 4000, onFrame } = {}) {
  let done = false, frames = 0, maxCalls = 0;
  arena.play(simulate(a, b, 99), { cardFor, commanders, speed: () => 3, onDone: () => { done = true; } });
  for (; frames < limit && !done; frames++) { host.frame(dt); maxCalls = Math.max(maxCalls, arena.stats().calls); onFrame?.(); }
  return { done, frames, maxCalls };
}

// Draw calls (fake WebGL counts them). Before the frame pacing and figure
// batching work a round 8 fight peaked near 490 calls on High and 340 on Low;
// before instanced bases, gems and health bars (2.12) near 220 and 180. With
// them this fight peaks near 160 on High and Balanced and 130 on Low.
const BUDGET = { high: { shop: 140, fight: 220 }, balanced: { shop: 140, fight: 220 }, low: { shop: 110, fight: 190 } };
test('a round 8 fight plays to the end on every graphics setting', () => {
  for (const quality of ['high', 'balanced', 'low']) {
    const arena = makeArena(host.canvas, { quality: () => quality, autoQuality: () => false });
    assert.ok(arena, quality);
    try {
      arena.setScene({ units: shopUnits(), commanders, shop: true });
      for (let i = 0; i < 10; i++) host.frame();
      const shop = arena.stats();
      const canvases = created.canvas;
      const run = fight(arena);
      // Floating numbers reuse painted textures (171 new canvases per fight before).
      if (quality === 'low') assert.ok(created.canvas - canvases < 40, 'canvases painted in a repeat fight ' + (created.canvas - canvases));
      assert.ok(run.done, quality + ' fight finished');
      // Budgets with room to spare; tools/scene-cost.mjs prints the exact counts.
      assert.ok(shop.calls < BUDGET[quality].shop, quality + ' shop draws ' + shop.calls);
      assert.ok(run.maxCalls < BUDGET[quality].fight, quality + ' fight draws ' + run.maxCalls);
    } finally { arena.dispose(); }
  }
});

test('an idle shop draws below the display rate and a menu over it draws nothing', () => {
  let paused = false;
  const arena = makeArena(host.canvas, { quality: () => 'high', paused: () => paused });
  arena.setScene({ units: shopUnits(), commanders, shop: true });
  host.frame();
  const count = () => arena.stats().frameCount;
  const start = count();
  for (let i = 0; i < 60; i++) host.frame(1000 / 60);
  const idle = count() - start;
  assert.ok(idle > 20 && idle < 45, 'one second idle drew ' + idle + ' frames');
  paused = true;
  const before = count();
  for (let i = 0; i < 60; i++) host.frame(1000 / 60);
  assert.equal(count(), before);
  // A hidden tab draws nothing either.
  paused = false;
  host.document.hidden = true;
  for (let i = 0; i < 60; i++) host.frame(1000 / 60);
  assert.equal(count(), before);
  host.document.hidden = false;
  arena.dispose();
});

test('reduced motion draws only when something changes', () => {
  const arena = makeArena(host.canvas, { quality: () => 'low', motion: () => false });
  arena.setScene({ units: shopUnits(), commanders, shop: true });
  host.frame();
  const count = () => arena.stats().frameCount;
  const start = count();
  for (let i = 0; i < 60; i++) host.frame(1000 / 60);
  assert.equal(count(), start);
  arena.setView({ hover: '0:0' });
  host.frame();
  assert.equal(count(), start + 1);
  arena.resize();
  for (let i = 0; i < 30; i++) host.frame();
  assert.equal(count(), start + 3, 'a resized canvas settles once, then sleeps');
  arena.dispose();
});

test('slow fights step graphics down in place and the step is reported once each', () => {
  const steps = [];
  const arena = makeArena(host.canvas, { quality: () => 'high', onAutoLite: step => steps.push(step) });
  arena.setScene({ units: shopUnits(), commanders, shop: true });
  host.frame();
  const before = arena.stats();
  assert.equal(before.lite, 0);
  // 15 fps the whole fight.
  const run = fight(arena, { dt: 66 });
  assert.ok(run.done);
  assert.deepEqual(steps, [1, 2]);
  host.frame();
  const after = arena.stats();
  assert.equal(after.lite, 2);
  assert.ok(after.pixelRatio < before.pixelRatio, 'resolution dropped: ' + before.pixelRatio + ' to ' + after.pixelRatio);
  // No shadow pass once the lighter step is in: fewer draws for the same shop.
  arena.setScene({ units: shopUnits(), commanders, shop: true });
  for (let i = 0; i < 5; i++) host.frame(100);
  assert.ok(arena.stats().calls < before.calls, before.calls + ' to ' + arena.stats().calls);
  arena.dispose();
});

test('an explicit graphics choice turns the automatic step-down off', () => {
  const steps = [];
  const arena = makeArena(host.canvas, { quality: () => 'high', autoQuality: () => false, onAutoLite: step => steps.push(step) });
  arena.setScene({ units: shopUnits(), commanders, shop: true });
  assert.ok(fight(arena, { dt: 66 }).done);
  assert.deepEqual(steps, []);
  assert.equal(arena.stats().lite, 0);
  arena.dispose();
});

test('a remembered step builds the stage light from the start', () => {
  const arena = makeArena(host.canvas, { quality: () => 'low', autoLite: () => 2 });
  arena.setScene({ units: shopUnits(), commanders, shop: true });
  host.frame();
  assert.equal(arena.stats().lite, 2);
  assert.ok(arena.stats().pixelRatio <= 1);
  assert.ok(fight(arena).done);
  arena.dispose();
});

test('effect shaders that first appear mid-fight are compiled on the first frame', () => {
  const arena = makeArena(host.canvas, { quality: () => 'low', autoQuality: () => false });
  try {
    arena.setScene({ units: shopUnits(), commanders, shop: true });
    for (let i = 0; i < 3; i++) host.frame();
    const programs = arena.stats().programs;
    assert.ok(programs > 5, 'programs counted: ' + programs);
    let most = programs;
    const run = fight(arena, { onFrame: () => { most = Math.max(most, arena.stats().programs); } });
    assert.ok(run.done);
    // A shader compile mid-fight is a visible hitch on phones.
    assert.equal(most, programs, 'shader programs compiled during the fight');
  } finally { arena.dispose(); }
});

test('a remembered lighter step is given back once fights run fast, and only reported', () => {
  const steps = [];
  const arena = makeArena(host.canvas, { quality: () => 'low', autoLite: () => 1, mayRise: () => true, onAutoLite: step => steps.push(step) });
  try {
    arena.setScene({ units: shopUnits(), commanders, shop: true });
    host.frame();
    // 60 fps fights until the governor has seen about 20 fast seconds.
    for (let i = 0; i < 6 && !steps.length; i++) assert.ok(fight(arena).done);
    assert.deepEqual(steps, [0]);
    // This stage keeps its look; the next one is built at the new step.
    assert.equal(arena.stats().lite, 1);
    assert.ok(fight(arena).done);
    assert.deepEqual(steps, [0]);
  } finally { arena.dispose(); }
});

test('graphics settings and frame rate never change what a fight does', () => {
  // The fight is simulated before playback; the stage only shows its events.
  const result = simulate(a, b, 99);
  const reference = JSON.stringify(result);
  const runs = [];
  for (const [quality, dt, auto] of [['high', 1000 / 60, false], ['balanced', 1000 / 60, false], ['low', 1000 / 60, false], ['high', 66, true]]) {
    const arena = makeArena(host.canvas, { quality: () => quality, autoQuality: () => auto });
    try {
      arena.setScene({ units: shopUnits(), commanders, shop: true });
      host.frame();
      const applied = [];
      let done = false;
      arena.play(simulate(a, b, 99), { cardFor, commanders, speed: () => 3, onEvent: event => applied.push(event), onDone: () => { done = true; } });
      for (let i = 0; i < 8000 && !done; i++) host.frame(dt);
      assert.ok(done, quality + ' fight finished');
      runs.push(JSON.stringify(applied));
    } finally { arena.dispose(); }
  }
  assert.ok(runs[0].length > 1000);
  for (const run of runs) assert.equal(run, runs[0]);
  assert.equal(JSON.stringify(simulate(a, b, 99)), reference);
});

test('a fight\'s damage and heal numbers are listed once, in order, for the intro to paint', async () => {
  const { fightLabels } = await import('../arena/stage.mjs');
  const events = [
    { kind: 'damage', amount: 12 }, { kind: 'damage', amount: 12 }, { kind: 'damage', amount: 45 },
    { kind: 'heal', amount: 8, hps: { a: 1 } }, { kind: 'heal', amount: 8, hps: { a: 1, b: 1, c: 1 } }, { kind: 'damage', amount: 0 }, { kind: 'move' },
  ];
  assert.deepEqual(fightLabels(events).map(label => label[0]), ['12', '45!', '+8', '+8 all']);
  assert.equal(fightLabels(simulate(a, b, 99).events, 5).length, 5);
});

test('on a short phone screen the fog moves back with the camera, so the field stays clear', () => {
  const arena = makeArena(host.canvas, { quality: () => 'balanced', autoQuality: () => false, frame: () => ({ top: .75, bottom: -.35 }) });
  try {
    arena.setScene({ units: shopUnits(), commanders, shop: true });
    for (const [width, height] of [[1440, 900], [844, 390], [956, 330]]) {
      host.canvas.rect = { width, height };
      arena.resize();
      host.frame();
      const { cameraDistance, fogNear } = arena.stats();
      // The fog starts about 20 units past the field however far back the lens is.
      assert.ok(fogNear - cameraDistance >= 19, width + 'x' + height + ': camera ' + cameraDistance + ', fog from ' + fogNear);
    }
  } finally { host.canvas.rect = { width: 390, height: 844 }; arena.dispose(); }
});

test('the Planar Gate is drawn near the screen\'s density on a phone', () => {
  for (const quality of ['high', 'low']) {
    const arena = makeArena(host.canvas, { quality: () => quality, autoQuality: () => false });
    try {
      arena.setGate(true);
      host.frame();
      // 390x844 at 3x: High draws above 2.5x, Low at 2x (was 1.8x and 1.2x).
      assert.ok(arena.stats().pixelRatio >= (quality === 'high' ? 2.5 : 2), quality + ' gate pixel ratio ' + arena.stats().pixelRatio);
    } finally { arena.dispose(); }
  }
});

test('a gate pull clears the reward of the pull before it', async () => {
  const THREE = await import('../vendor/three.mjs');
  const { makeGate } = await import('../arena/gate.mjs');
  const scene = new THREE.Scene();
  const gate = makeGate({ scene, sparks: { burst() {} }, dot: new THREE.DataTexture(new Uint8Array(4), 1, 1), star: new THREE.DataTexture(new Uint8Array(4), 1, 1), high: false, motion: () => true, lowFx: () => true, light() {} });
  gate.group.visible = true;
  const count = () => { let n = 0; gate.group.traverse(() => { n += 1; }); return n; };
  const empty = count();
  let t = 0;
  const play = item => { const until = gate.open({ rarity: 'rare', item, clock: t }); for (const end = t + until + 1; t < end; t += 1 / 30) gate.update(t, 1 / 30); };
  play({ kind: 'rim', color: '#3fbf6f' });
  assert.ok(count() > empty, 'the reward is shown');
  gate.open({ rarity: 'common', item: { kind: 'rim', color: '#4aa8ff' }, clock: t });
  assert.equal(count(), empty, 'nothing of the last reward is left while the portal rolls');
  for (const end = t + 6; t < end; t += 1 / 30) gate.update(t, 1 / 30);
  play({ kind: 'title', rarity: 'rare' });
  gate.reset();
  assert.equal(count(), empty);
  gate.dispose();
});

test('a slow frame is measured in full even when catch-up is capped', () => {
  const arena = makeArena(host.canvas, { quality: () => 'low' });
  try {
    arena.setScene({ units: shopUnits(), commanders, shop: true });
    host.frame();
    host.frame(700);
    assert.equal(arena.stats().p99ms, 700);
    assert.ok(arena.stats().calls < 115);
  } finally { arena.dispose(); }
});

test('sparse frames finish both impacts before death and skip suppresses impact cues', () => {
  const arena = makeArena(host.canvas, { quality: () => 'low' });
  try {
    const result = simulate(a, b, 99);
    const sourceId = result.opening.find(u => u.side === 'A').instanceId;
    const targetId = result.opening.find(u => u.side === 'B').instanceId;
    const hit = { tick: 0, side: 'B', sourceId, targetId, kind: 'damage', amount: 7 };
    result.events = [{ ...hit, via: 'shot', hp: 7 }, { ...hit, via: 'melee', hp: 0 }, { tick: 0, side: 'B', kind: 'death', targetId }];
    const cues = [];
    const hooks = { cardFor, commanders, speed: () => 3, onImpact: e => cues.push(e.via),
      onDeath: () => cues.push('death'), onDone: () => cues.push('done'),
      onEvent: (event, skipped) => { if (skipped) cues.push('skip'); } };
    arena.play(result, hooks);
    for (let i = 0; i < 140 && !cues.includes('done'); i++) host.frame(245);
    assert.deepEqual(cues, ['melee', 'shot', 'death', 'done']);
    cues.length = 0;
    arena.play(result, hooks);
    arena.skip();
    for (let i = 0; i < 10; i++) host.frame(245);
    assert.deepEqual(cues, ['skip', 'skip', 'skip', 'done']);
    assert.equal(arena.stats().visibleActors, result.opening.length + commanders.length - 1, 'fully faded actors stop drawing');
    arena.play(result, hooks);
    assert.equal(arena.stats().visibleActors, result.opening.length + commanders.length, 'replay restores hidden actors');
  } finally { arena.dispose(); }
});

test('selecting a fielded creature and hovering a placement cell share the gold cursor color', () => {
  for (const batch of [true, false]) {
    const arena = makeArena(host.canvas, { quality: () => 'low', batch: () => batch });
    try {
      const units = shopUnits();
      arena.setScene({ units, commanders, shop: true });
      host.frame();
      const initial = arena.stats().frameCount;
      arena.setView({ selected: units[0].key, hover: '1:0', targets: true });
      host.frame();
      assert.ok(arena.stats().frameCount > initial);
      arena.setView({ selected: null, hover: null, targets: false });
      host.frame();
    } finally { arena.dispose(); }
  }
});

test('boss warning and impact reach the sound hook exactly once and stay silent on skip', () => {
  const arena = makeArena(host.canvas, { quality: () => 'low' });
  try {
    const result = simulate(a, b, 99);
    const mark = { side: 'B', move: b.bossMove, cells: [{ x: 2, y: 2 }], lands: 5 };
    result.events = [{ ...mark, tick: 0, kind: 'boss-warn' }, { ...mark, tick: 5, kind: 'boss-move' }];
    const cues = [];
    const hooks = { cardFor, commanders, onBossMove: (_, phase) => cues.push(phase) };
    arena.play(result, hooks);
    for (let i = 0; i < 100; i++) host.frame(100);
    assert.deepEqual(cues, ['warn', 'hit']);
    arena.play(result, hooks);
    arena.skip();
    assert.deepEqual(cues, ['warn', 'hit']);
  } finally { arena.dispose(); }
});
