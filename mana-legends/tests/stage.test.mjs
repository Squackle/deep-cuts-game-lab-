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
// batching work a round 8 fight peaked near 490 calls on High and 340 on Low.
const BUDGET = { high: { shop: 200, fight: 330 }, low: { shop: 150, fight: 280 } };
test('a round 8 fight plays to the end on both graphics settings', () => {
  for (const quality of ['high', 'low']) {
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
  const count = () => Number(host.canvas.dataset.frames) || 0;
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
  const count = () => Number(host.canvas.dataset.frames) || 0;
  const start = count();
  for (let i = 0; i < 60; i++) host.frame(1000 / 60);
  assert.equal(count(), start);
  arena.setView({ hover: '0:0' });
  host.frame();
  assert.equal(count(), start + 1);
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
