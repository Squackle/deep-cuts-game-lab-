// v1.15 Starting heroes: real-card kits, unlock rules, per-hero Depth, and fairness for Ranked and the Daily Graft.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { HEROES, HERO_ORDER, heroUnlockProgress, heroUnlocked, DEFAULT_HERO } from '../src/data/heroes.js';
import { newRun, runStats, graftCapacity, recoveryOf, RECOVERY, enterNode } from '../src/engine/run.js';
import { runMods, hasMods } from '../src/engine/mods.js';
import { startRanked } from '../src/engine/ranked.js';
import { availableNodes } from '../src/engine/campaign.js';
import { newMeta, depthBook, recordDepthWin, recordRunEnd, heroRecord, newlyUnlockedHeroes, markHeroesSeen, META_VERSION } from '../src/engine/progression.js';
import { createStore, memoryStorage, META_MIGRATIONS, _internal } from '../src/engine/save.js';
import { resolveCard } from '../src/cards/catalog.js';
import { GAME } from '../src/config.js';

const COLOR_OF = { R: 'ember', W: 'radiant', B: 'umbral', G: 'verdant', U: 'tide' };
const stripTime = r => { const c = structuredClone(r); delete c.startedAt; return c; };

test('six heroes: the Blank plus one per Magic color, each with a real graft and kit from the pool', () => {
  assert.deepEqual(HERO_ORDER, ['blank', 'kindled', 'warden', 'gloam', 'mossborn', 'inkwitch']);
  assert.deepEqual(Object.keys(HEROES).sort(), [...HERO_ORDER].sort());
  assert.deepEqual(HERO_ORDER.filter(id => id !== 'blank').map(id => HEROES[id].mana).sort(), ['B', 'G', 'R', 'U', 'W']);
  for (const id of HERO_ORDER.slice(1)) {
    const h = HEROES[id], g = resolveCard(h.graft);
    assert.ok(g && g.reference && g.kind === 'creature', id + ' graft is a real creature');
    assert.equal(g.color, COLOR_OF[h.mana], id + ' graft matches the hero color');
    for (const k of h.kit) { const c = resolveCard(k); assert.ok(c && c.reference && (c.kind === 'spell' || c.kind === 'equipment'), id + ' kit ' + k); }
    assert.ok(h.line && h.signature?.text && h.weakness?.text && h.unlock?.text, id + ' has readable text');
  }
  assert.equal(HEROES.blank.unlock, null);
});

test('the Blank is exactly the old start; heroes change the real starting numbers', () => {
  assert.deepEqual(stripTime(newRun({ seed: 77, hero: 'blank' })), stripTime(newRun({ seed: 77 })));
  const base = newRun({ seed: 77 }), B = runStats(base), cap = graftCapacity(base);
  const k = newRun({ seed: 77, hero: 'kindled' });
  assert.equal(k.hero, 'kindled'); assert.equal(k.name, 'The Kindled');
  assert.deepEqual(k.evo.absorbed.map(a => a.cardId), ['mtg:raging-goblin']); assert.ok(k.evo.keywords.haste);
  assert.ok(k.spellbook.some(e => e.id === 'mtg:shock')); assert.ok(k.equippedSpellIds.includes('mtg:shock'));
  assert.equal(runStats(k).power, B.power + 2); assert.equal(runStats(k).maxHealth, B.maxHealth + 1 - 3); assert.equal(k.hp, runStats(k).maxHealth);
  const w = newRun({ seed: 77, hero: 'warden' });
  assert.ok(w.equipmentInventory.includes('mtg:accorder-s-shield')); assert.ok(w.evo.keywords.lifelink);
  assert.equal(runStats(w).power, B.power); assert.equal(runMods(w).battleShield, 2);
  const g = newRun({ seed: 77, hero: 'gloam' });
  assert.ok(g.evo.keywords.deathtouch); assert.equal(recoveryOf(g), RECOVERY + 0.2);
  const m = newRun({ seed: 77, hero: 'mossborn' });
  assert.equal(runStats(m).maxMana, B.maxMana - 1); assert.equal(graftCapacity(m) - m.evo.absorbed.length, cap + 1);
  const i = newRun({ seed: 77, hero: 'inkwitch' });
  assert.equal(runStats(i).maxMana, B.maxMana + 1); assert.equal(i.spellbook.length, 2); assert.equal(graftCapacity(i) - i.evo.absorbed.length, cap - 1);
  // Heroes with a starting graft other than the Inkwitch keep the Blank's free slots.
  for (const id of ['kindled', 'warden', 'gloam']) { const r = newRun({ seed: 77, hero: id }); assert.equal(graftCapacity(r) - r.evo.absorbed.length, cap, id); }
  assert.throws(() => newRun({ seed: 1, hero: 'nobody' }));
});

test('every hero starts with a fixed look, and the Blank keeps its seeded one', () => {
  for (const id of HERO_ORDER.slice(1)) assert.deepEqual(newRun({ seed: 1, hero: id }).visual, newRun({ seed: 999, hero: id }).visual, id);
  assert.notDeepEqual(newRun({ seed: 1 }).visual, newRun({ seed: 3 }).visual);
});

test('the Warden starts each battle with 2 Shield', () => {
  const r = newRun({ seed: 5, hero: 'warden' }); enterNode(r, availableNodes(r.map, r.current)[0].id);
  const h = r.battle.units.find(u => u.hero); assert.ok((h.statuses.shield || 0) >= 2);
  const b = newRun({ seed: 5 }); enterNode(b, availableNodes(b.map, b.current)[0].id);
  assert.equal(b.battle.units.find(u => u.hero).statuses.shield || 0, (h.statuses.shield || 0) - 2);
});

test('Ranked and the Daily Graft are always the Blank, so they stay the same for everyone', () => {
  assert.equal(startRanked().hero, undefined);
  const daily = newRun({ seed: 3, hero: 'kindled', daily: { date: '2026-12-03', twist: 'feral' } });
  assert.equal(daily.hero, undefined); assert.equal(daily.evo.absorbed.length, 0);
  const r = newRun({ seed: 3, hero: 'gloam' }); r.ranked = { challengeId: 'x' };
  assert.equal(runMods(r).recoveryBonus, 0); assert.equal(runMods(r).maxHealth, 0); assert.equal(hasMods(r), false);
});

test('unlock rules: a new player has only the Blank; each rule counts real play and shows progress', () => {
  const meta = newMeta();
  assert.deepEqual(HERO_ORDER.filter(id => heroUnlocked(meta, id)), ['blank']);
  assert.deepEqual(heroUnlockProgress(meta, 'warden'), { unlocked: false, have: 0, need: 8, text: HEROES.warden.unlock.text });
  meta.stats.runs = 1; assert.ok(heroUnlocked(meta, 'kindled'));
  meta.stats.battlesWon = 7; assert.equal(heroUnlocked(meta, 'warden'), false); meta.stats.battlesWon = 8; assert.ok(heroUnlocked(meta, 'warden'));
  meta.achievements.alpha_down = 1; assert.ok(heroUnlocked(meta, 'gloam'));
  meta.achievements.thornmother = 1; assert.ok(heroUnlocked(meta, 'mossborn'));
  meta.stats.spellsCast = 45; assert.deepEqual(heroUnlockProgress(meta, 'inkwitch').have, 30); assert.ok(heroUnlocked(meta, 'inkwitch'));
  assert.deepEqual(newlyUnlockedHeroes(meta), ['kindled', 'warden', 'gloam', 'mossborn', 'inkwitch']);
  markHeroesSeen(meta, ['kindled', 'gloam']); assert.deepEqual(newlyUnlockedHeroes(meta), ['warden', 'mossborn', 'inkwitch']);
});

test('each hero climbs its own Depth ladder; runs and wins are counted per hero', () => {
  const meta = newMeta();
  recordDepthWin(meta, { hero: 'kindled', depth: 0 });
  assert.deepEqual(depthBook(meta, 'kindled'), { unlocked: 1, best: 0 });
  assert.deepEqual(depthBook(meta, DEFAULT_HERO), { unlocked: 0, best: 0 });   // a Kindled win does not open the Blank's ladder
  recordDepthWin(meta, { hero: 'kindled', depth: 1 }); assert.deepEqual(depthBook(meta, 'kindled'), { unlocked: 2, best: 1 });
  recordDepthWin(meta, { depth: 0 }); assert.deepEqual(depthBook(meta), { unlocked: 1, best: 0 });
  recordDepthWin(meta, { hero: 'gloam', depth: 0, ranked: { x: 1 } }); assert.equal(depthBook(meta, 'gloam').unlocked, 0);
  const run = newRun({ seed: 4, hero: 'gloam' }); run.startedAt = 1;
  recordRunEnd(meta, run, true); recordRunEnd(meta, run, true);   // the same run never counts twice
  assert.deepEqual(heroRecord(meta, 'gloam'), { runs: 1, wins: 1 }); assert.deepEqual(heroRecord(meta, 'blank'), { runs: 0, wins: 0 });
});

test('old saves: a first victory before heroes keeps the Blank’s Depth 1 and loads with the Blank selected', () => {
  assert.equal(META_VERSION, 7);
  const old = { v: 6, unlocks: { firstVictory: true }, depth: { unlocked: 0, best: 0 }, stats: { runs: 3 } };
  const m = META_MIGRATIONS[6](structuredClone(old));
  assert.equal(m.v, 7); assert.equal(m.depth.unlocked, 1); assert.equal(m.heroes.last, 'blank');
  const kept = META_MIGRATIONS[6]({ v: 6, unlocks: { firstVictory: true }, depth: { unlocked: 4, best: 3 } });
  assert.deepEqual(kept.depth, { unlocked: 4, best: 3 });
  const storage = memoryStorage(); storage.setItem('deepcutsedh.livingcard.meta', _internal.wrap(6, old));
  const loaded = createStore(storage).loadMeta();
  assert.equal(loaded.v, 7); assert.equal(depthBook(loaded).unlocked, 1); assert.equal(loaded.heroes.last, 'blank');
  assert.ok(heroUnlocked(loaded, 'kindled'), 'three finished runs already unlock the Kindled');
});

test('version is current', () => { assert.match(GAME.version, /^1\.(1[5-9]|[2-9]\d)\./); });
