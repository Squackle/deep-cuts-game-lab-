// v1.13 Depth: a 10-level opt-in ladder after the first win. Rules stack; ranked and daily runs never get Depth.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { DEPTHS, MAX_DEPTH, clampDepth, runMods } from '../src/engine/mods.js';
import { newRun, runStats, enterNode, graftCapacity, recoveryOf } from '../src/engine/run.js';
import { availableNodes } from '../src/engine/campaign.js';
import { newMeta, depthBook, recordDepthWin, evaluateAchievements } from '../src/engine/progression.js';
import { GAME } from '../src/config.js';

test('ten depths, each with a name and a plain rule', () => {
  assert.equal(MAX_DEPTH, 10);
  for (const d of DEPTHS) { assert.ok(d.name && d.text && Object.keys(d.mods).length); }
  assert.equal(clampDepth(99), 10); assert.equal(clampDepth(-3), 0); assert.equal(clampDepth('4'), 4);
});

test('depth rules stack and change the real numbers', () => {
  const base = newRun({ seed: 21 });
  const d10 = newRun({ seed: 21, depth: 10 });
  assert.equal(d10.depth, 10);
  const m = runMods(d10);
  assert.equal(m.enemyHp, 2); assert.equal(m.enemyPower, 1); assert.equal(m.elitePower, 1); assert.equal(m.bossHp, 4);
  assert.equal(recoveryOf(d10), 0.25); assert.equal(recoveryOf(newRun({ seed: 1, depth: 2 })), 0.35);
  assert.equal(graftCapacity(d10), graftCapacity(base) - 1);
  assert.equal(runStats(d10).maxHealth, runStats(base).maxHealth - 1);
  assert.equal(d10.worldThreat.level, base.worldThreat.level + 1);
  const foes = run => { enterNode(run, availableNodes(run.map, run.current)[0].id); return run.battle.units.filter(u => u.side === 'enemy'); };
  const a = foes(newRun({ seed: 33 })), b = foes(newRun({ seed: 33, depth: 1 }));
  a.forEach((u, i) => assert.equal(b[i].maxHp, u.maxHp + 1));
});

test('daily runs and plain runs never carry depth', () => {
  assert.equal(newRun({ seed: 3 }).depth, undefined);
  assert.equal(newRun({ seed: 3, depth: 4, daily: { date: '2026-12-03', twist: 'feral' } }).depth, undefined);
});

test('ladder: first win opens Depth 1, winning at N opens N+1, dailies never count', () => {
  const meta = newMeta();
  assert.equal(depthBook(meta).unlocked, 0);
  meta.unlocks.firstVictory = true;
  // v1.15: a first victory opens Depth 1 for the hero who won it (recorded below); legacy saves keep theirs.
  const legacy = newMeta(); delete legacy.heroes; legacy.unlocks.firstVictory = true;
  assert.equal(depthBook(legacy).unlocked, 1);
  recordDepthWin(meta, { depth: 0 }); assert.equal(depthBook(meta).unlocked, 1);
  recordDepthWin(meta, { depth: 1 }); assert.deepEqual(depthBook(meta), { unlocked: 2, best: 1 });
  recordDepthWin(meta, { depth: 0 }); assert.deepEqual(depthBook(meta), { unlocked: 2, best: 1 });
  recordDepthWin(meta, { depth: 2, daily: { date: 'x' } }); assert.equal(depthBook(meta).unlocked, 2);
  recordDepthWin(meta, { depth: 10 }); assert.deepEqual(depthBook(meta), { unlocked: 10, best: 10 });
  const ids = evaluateAchievements(newMeta(), { event: 'runWon', run: { depth: 5, challenges: [] } }).map(a => a.id);
  assert.ok(ids.includes('depth_1') && ids.includes('depth_5') && !ids.includes('depth_10'));
});

test('version is current', () => { assert.match(GAME.version, /^1\.1[3-9]\./); });
