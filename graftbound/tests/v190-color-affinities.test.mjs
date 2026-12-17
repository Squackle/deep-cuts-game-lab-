// v1.9 Color Affinities: 2 / 4 grafts of one color (from the real printed mana cost) grant plain stat bonuses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { evoWith } from './helpers.mjs';
import { costColors, affinityCounts, affinityState, affinityBonus, affinityPreview } from '../src/engine/affinity.js';
import { newRun, runStats, enterNode } from '../src/engine/run.js';
import { availableNodes } from '../src/engine/campaign.js';
import { deriveStats } from '../src/engine/evolution.js';
import { RULES_VERSION, RANKED_CHALLENGES } from '../src/engine/ranked.js';

test('mana cost parsing counts each color once, ignores generic and colorless', () => {
  assert.deepEqual(costColors('{1}{W}{W}'), ['W']);
  assert.deepEqual(costColors('{R}{G}{W}'), ['W', 'R', 'G']);
  assert.deepEqual(costColors('{2}{U/B}'), ['U', 'B']);
  assert.deepEqual(costColors('{6}'), []);
  assert.deepEqual(costColors(undefined), []);
});

test('multicolor grafts count toward every color; colorless counts for none', () => {
  const evo = evoWith('mtg:woolly-thoctar', 'mtg:wurmcoil-engine', 'mtg:grizzly-bears');
  const c = affinityCounts(evo);
  assert.deepEqual(c, { W: 1, U: 0, B: 0, R: 1, G: 2 });
  const g = affinityState(evo).find(a => a.id === 'G');
  assert.equal(g.tier, 1); assert.match(g.active, /\+3 maximum health/);
  assert.equal(g.next.need, 2);
});

test('tiers: Fury +1 at 2, +2 at 4; Growth +5 health and +1 move at 4', () => {
  assert.equal(affinityBonus(evoWith('mtg:raging-goblin')).power, 0);
  assert.equal(affinityBonus(evoWith('mtg:raging-goblin', 'mtg:gray-ogre')).power, 1);
  assert.equal(affinityBonus(evoWith('mtg:raging-goblin', 'mtg:gray-ogre', 'mtg:hill-giant', 'mtg:boros-swiftblade')).power, 2);
  const g4 = affinityBonus(evoWith('mtg:grizzly-bears', 'mtg:runeclaw-bear', 'mtg:elvish-warrior', 'mtg:watchwolf'));
  assert.equal(g4.maxHealth, 5); assert.equal(g4.move, 1);
});

test('runStats applies affinity stats on top of printed grafts', () => {
  const run = newRun({ seed: 7, tutorial: false });
  run.evo = evoWith('mtg:fugitive-wizard', 'mtg:coral-merfolk', 'mtg:grizzly-bears', 'mtg:runeclaw-bear');
  const base = deriveStats(run.evo, { sparkBonus: run.sparkBonus, baseSpark: 6, manaBonus: run.manaBonus || 0, spellCount: run.spellbook.length });
  const st = runStats(run);
  assert.equal(st.maxMana, base.maxMana + 1);
  assert.equal(st.maxHealth, base.maxHealth + 3);
  assert.equal(st.power, base.power);
});

test('Sanctuary shield and Spite spines are on the hero when a battle starts', () => {
  const run = newRun({ seed: 11, tutorial: false });
  run.evo = evoWith('mtg:savannah-lions', 'mtg:elite-vanguard', 'mtg:typhoid-rats', 'mtg:child-of-night');
  run.hp = runStats(run).maxHealth;
  const node = availableNodes(run.map, run.current).find(n => ['battle', 'tutorial', 'elite'].includes(n.type));
  enterNode(run, node.id);
  const hero = run.battle.units.find(u => u.hero);
  assert.ok((hero.statuses.shield || 0) >= 2, 'Sanctuary 2 shield');
  assert.ok((hero.keywords.spines || 0) >= 1, 'Spite spines 1');
});

test('reward preview names the tier that a pick would wake', () => {
  const evo = evoWith('mtg:raging-goblin');
  const pv = affinityPreview(evo, 'mtg:gray-ogre');
  assert.equal(pv.length, 1); assert.equal(pv[0].tierUp, true); assert.equal(pv[0].to, 2); assert.match(pv[0].text, /\+1 power/);
  assert.deepEqual(affinityPreview(evo, 'mtg:ornithopter'), []);
});

test('rules change is versioned so older ranked replays are ineligible', () => {
  assert.equal(RULES_VERSION, 'graftbound-rules-1.15.0-beta');
  assert.equal(RANKED_CHALLENGES['gb-expedition-01'].revision, 38);
});
