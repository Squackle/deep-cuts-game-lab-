import test from 'node:test';
import assert from 'node:assert/strict';
import { LAND, STARTERS } from '../src/cards.mjs';
import { createMatch } from '../src/rules.mjs';
import { coachLine, deckProfile, mulliganAdvice } from '../src/coach.mjs';
import { decodeSave, fresh, readSave } from '../src/progression.mjs';

const hand = () => createMatch({decks:[STARTERS[0].cards, STARTERS[1].cards], seed:7}).players[0].hand;

test('mulligan advice counts lands and spells in the opening hand', () => {
  const text = mulliganAdvice(hand(), 0);
  assert.match(text, /^7 cards, \d+ lands? and \d+ spells?\. /);
  const lands = hand().filter(card => card.card.startsWith('land-')).length;
  assert.match(text, new RegExp(lands + ' lands?'));
  assert.match(mulliganAdvice(hand(), 2), /Mulligans so far: 2/);
});

test('turn coach names the next action and stays quiet when hints are off', () => {
  assert.equal(coachLine({hints:false, playableLands:1, priority:0, human:true}), '');
  assert.equal(coachLine({hints:true, finished:true, playableLands:1, priority:0, human:true}), '');
  assert.match(coachLine({hints:true, priority:0, human:true, playableLands:1}), /Play a land first/);
  assert.match(coachLine({hints:true, priority:0, human:true, playableSpells:1, playableName:'Shock'}), /Cast Shock/);
  assert.match(coachLine({hints:true, priority:0, human:true, stack:1, top:'Shock'}), /Shock is on the stack/);
  assert.match(coachLine({hints:true, priority:0, human:true, choice:'attack', picked:0}), /haste/);
  assert.match(coachLine({hints:true, priority:0, human:true, phase:'main1', handLands:2}), /already played/);
  assert.match(coachLine({hints:true, priority:0, human:true, active:1, phase:'upkeep', handLands:2}), /rival's turn/);
  assert.match(coachLine({hints:true, priority:1, human:false}), /rival has priority/i);
  assert.match(coachLine({hints:true, mode:'auto', priority:0, human:false}), /Full auto/);
});

test('deck profile reports the mana curve and the usual land range', () => {
  const starter = deckProfile(STARTERS[0].cards);
  assert.equal(starter.lands, 17);
  assert.equal(starter.spells, 23);
  assert.match(starter.landNote, /16 to 18 lands/);
  assert.equal(starter.costs.reduce((sum, count) => sum + count, 0), 23);
  assert.match(deckProfile(Array(40).fill(LAND.W)).landNote, /More than 18 lands/);
  assert.match(deckProfile([...Array(10).fill(LAND.W), ...Array(30).fill('shock')]).landNote, /Fewer than 16 lands/);
});

test('a corrupt save restores the previous backup and leaves a good save untouched', () => {
  const good = fresh(4);
  good.packs = 6;
  good.shards = 12;
  const raw = JSON.stringify(good);
  const corrupt = raw.slice(0, -4);
  assert.throws(() => decodeSave(corrupt));
  const restored = readSave(corrupt, raw);
  assert.equal(restored.recovered, true);
  assert.equal(restored.save.packs, 6);
  assert.equal(restored.save.shards, 12);
  assert.equal(restored.raw, raw);
  const current = readSave(raw, corrupt);
  assert.equal(current.recovered, false);
  assert.equal(current.save.packs, 6);
  assert.throws(() => readSave(corrupt, corrupt.slice(0, -2)));
  assert.equal(decodeSave(JSON.stringify(good)).settings.hints, true);
});
