// r34 expansion batch 2 (#204): 49 more real cards bring GRAFTBOUND to exactly 200 playable reward cards.
import test from 'node:test'; import assert from 'node:assert/strict';
import './helpers.mjs';
import { REAL_CREATURES, REAL_SPELLS } from '../src/cards/real-pool.js';
import { ATTACHMENT_FACTS } from '../src/cards/attachments.js';
import { buildReferenceSet } from '../src/cards/reference-set.js';
import { resolveCard } from '../src/cards/catalog.js';
import { SPELL_ADAPTATIONS } from '../src/cards/compatibility.js';
import { SPELL_VFX, VFX } from '../src/rendering/vfx.js';
import { CAST_PROFILE } from '../src/rendering/casting.js';
import { isBossCard } from '../src/data/legendary.js';

const CREATURES=['Segovian Angel','Shrike Force','Battlefield Raptor','Aerial Responder','Seraph of Dawn','Sunblade Angel','Brightblade Stoat','Zephyr Sprite','Goliath Sphinx','Vampire of the Dire Moon','Gurmag Swiftwing','Midnight Assassin','Raging Redcap','Hulking Bugbear','Ankle Biter','Elfhame Wurm','Swiftblade Vindicator','Adult Gold Dragon','Two-Headed Cerberus','Kraul Stinger','Mantis Rider','Lightning Stormkin','Needlethorn Drake','Tidehollow Strix','Moldering Karok','Breakneck Berserker','Duskdale Wurm','Tajuru Pathwarden'];
const SPELLS=['Searing Spear','Volcanic Hammer','Incinerate',"Hero's Downfall",'Eviscerate','Terminate','Dreadbore','Putrefy','Mortify','Brute Force','Inspiration','Counsel of the Soratami','Reviving Dose','Last Gasp','Stoke the Flames',"Chandra's Outrage"];
const GEAR=['Bonesplitter','Vulshok Morningstar','Loxodon Warhammer','Holy Strength','Unholy Strength'];
const id=n=>'mtg:'+n.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');

test('exactly 200 playable cards: 28 creatures, 16 spells and 5 attachments added, none rejected, no duplicates',()=>{
  assert.equal(CREATURES.length+SPELLS.length+GEAR.length,49);
  const ref=buildReferenceSet();assert.equal(ref.rejected.length,0);assert.equal(ref.cards.length,200);
  assert.equal(new Set(ref.cards.map(c=>c.name)).size,200);
  for(const n of CREATURES)assert.ok(REAL_CREATURES.some(c=>c.name===n),n);
  for(const n of SPELLS)assert.ok(REAL_SPELLS.some(c=>c.name===n),n);
  for(const n of GEAR)assert.ok(ATTACHMENT_FACTS.some(c=>c.name===n),n);
});
test('new creatures are printed keyword-only cards whose every keyword is already modeled',()=>{
  for(const n of CREATURES){const c=resolveCard(id(n));assert.ok(c&&c.kind==='creature',n);assert.ok(!c.trait,n);assert.ok(!isBossCard({name:n}),n);
    const e=REAL_CREATURES.find(x=>x.name===n);assert.equal(Object.keys(c.keywords).length,e.keywords.length,n);}
  const d=resolveCard(id('Shrike Force'));assert.deepEqual(Object.keys(d.keywords).sort(),['doubleStrike','flying','vigilance']);
  assert.equal(resolveCard(id('Goliath Sphinx')).power,8);
});
test('each new spell has a disclosed adaptation, a unique cue, and a cast profile',()=>{
  for(const n of SPELLS){const a=SPELL_ADAPTATIONS[n];assert.ok(a&&/Adapted/.test(a.note),n);
    const c=resolveCard(id(n));assert.ok(c&&c.kind==='spell'&&c.vfx===a.vfx,n);assert.equal(SPELL_VFX[n],a.vfx,n);
    assert.equal(typeof VFX[a.vfx],'function',n);assert.ok(CAST_PROFILE[a.vfx],n);}
  for(const n of ['Searing Spear','Terminate',"Chandra's Outrage",'Last Gasp','Brute Force'])assert.equal(resolveCard(id(n)).target,'creature',n);
});
test('new gear keeps printed numbers',()=>{
  const g=Object.fromEntries(ATTACHMENT_FACTS.map(a=>[a.name,a]));
  assert.deepEqual(g['Bonesplitter'].pt,[2,0]);assert.deepEqual(g['Vulshok Morningstar'].pt,[2,2]);
  assert.deepEqual(g['Loxodon Warhammer'].pt,[3,0]);assert.deepEqual(g['Loxodon Warhammer'].keywords,['trample','lifelink']);
  assert.deepEqual(g['Holy Strength'].pt,[1,2]);assert.deepEqual(g['Unholy Strength'].pt,[2,1]);
  for(const n of GEAR)assert.ok(resolveCard(id(n)),n);
});
