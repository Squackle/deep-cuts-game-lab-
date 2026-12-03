// v1.14 Keepsakes: one starting perk per normal adventure, unlocked by achievements.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { KEEPSAKES, keepsakeUnlocked, inkwellSpell, DAILY_GIFTS } from '../src/engine/mods.js';
import { newRun, runStats, graftCapacity, recoveryOf, RECOVERY } from '../src/engine/run.js';
import { ACHIEVEMENTS, newMeta } from '../src/engine/progression.js';
import { resolveCard } from '../src/cards/catalog.js';
import { GAME } from '../src/config.js';

test('every keepsake is unlocked by a real achievement', () => {
  const ids = new Set(ACHIEVEMENTS.map(a => a.id));
  for (const [id, k] of Object.entries(KEEPSAKES)) assert.ok(ids.has(k.unlock), id);
  const meta = newMeta();
  assert.equal(keepsakeUnlocked(meta, 'sparePage'), false);
  meta.achievements.first_blood = 1;
  assert.equal(keepsakeUnlocked(meta, 'sparePage'), true);
  assert.equal(keepsakeUnlocked(meta, 'nope'), false);
});

test('keepsakes change the real starting numbers', () => {
  const base = newRun({ seed: 9 });
  assert.equal(runStats(newRun({ seed: 9, keepsake: 'sparePage' })).maxHealth, runStats(base).maxHealth + 1);
  assert.equal(runStats(newRun({ seed: 9, keepsake: 'deepInk' })).power, runStats(base).power + 1);
  assert.equal(graftCapacity(newRun({ seed: 9, keepsake: 'extraSeam' })), graftCapacity(base) + 1);
  assert.equal(recoveryOf(newRun({ seed: 9, keepsake: 'mossBed' })), RECOVERY + 0.15);
  assert.equal(recoveryOf(newRun({ seed: 9, keepsake: 'mossBed', depth: 10 })), 0.25 + 0.15);
  const w = newRun({ seed: 9, keepsake: 'whetstone' });
  assert.ok(w.equipmentInventory.includes('mtg:bonesplitter')); assert.equal(w.keepsakeCard, 'mtg:bonesplitter'); assert.equal(w.gift, undefined);
  const ink = newRun({ seed: 9, keepsake: 'inkwell' });
  assert.equal(resolveCard(ink.keepsakeCard).kind, 'spell'); assert.ok(ink.spellbook.some(e => e.id === ink.keepsakeCard));
  assert.ok(DAILY_GIFTS.includes(inkwellSpell(12345)));
});

test('dailies never take a keepsake; unknown keepsakes are rejected', () => {
  assert.equal(newRun({ seed: 4, keepsake: 'deepInk', daily: { date: '2026-12-03', twist: 'feral' } }).keepsake, undefined);
  assert.throws(() => newRun({ seed: 4, keepsake: 'bogus' }));
});

test('version is current', () => { assert.match(GAME.version, /^1\.1[4-9]\./); });
