import assert from 'node:assert/strict';
import test from 'node:test';
import { BOARD_MERGE_BADGE_CSS, pairedUnitIds } from '../arena/board-badge.mjs';
import { STAR_METAL, abilityCue, placeCastLabel } from '../arena/cues.mjs';
import { ARENAS } from '../arena/environments.mjs';
import { simulate } from '../autobattler/simulate.mjs';

const unit = (cardId, star, col, row, instanceId) => ({ instanceId, cardId, star, col, row });
const board = (units, commander = null, round = 4) => ({ round, level: 6, units, ...(commander ? { commander } : {}) });

test('the 3D board hides its floating merge badge and leaves the bench alone', () => {
  assert.match(BOARD_MERGE_BADGE_CSS, /#arena-wrap:not\(\.flat\) #cells > \.cell \.merge-badge/);
  assert.equal(BOARD_MERGE_BADGE_CSS.includes('.bench'), false);
  assert.equal(BOARD_MERGE_BADGE_CSS.includes('display: none'), false);
  const cell = { dataset: { unit: 'elf' }, closest() { return this; } };
  const root = { querySelectorAll: () => [{ closest: () => cell }] };
  assert.deepEqual(pairedUnitIds(root), ['elf']);
  assert.deepEqual(pairedUnitIds({ querySelectorAll: () => [] }), []);
});

test('star gems use bronze, silver and gold', () => {
  assert.deepEqual(STAR_METAL, { 1: '#e07028', 2: '#6e86a8', 3: '#ffcf3a' });
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const [bronze, silver, gold] = [1, 2, 3].map(star => rgb(STAR_METAL[star]));
  assert.ok(bronze[0] > bronze[2] + 80);
  assert.ok(silver[2] > silver[0] + 20);
  assert.ok(gold[0] > 200 && gold[1] > 160 && gold[2] < 120);
});

test('simultaneous cast names take separate lanes and drop when the field is full', () => {
  const at = (key, text, x) => ({ x, y: 2, z: 0, key, text });
  const first = placeCastLabel([], at('a', 'Stun', 0), 0);
  assert.ok(first);
  assert.equal(first.x, 0);
  assert.equal(first.y, 2);
  const second = placeCastLabel([first], at('b', 'Ward', 0.1), 0.1);
  assert.ok(second);
  assert.notEqual(second.x, first.x);
  assert.ok(Math.hypot(second.x - first.x, second.z - first.z) >= 0.66);
  const third = placeCastLabel([first, second], at('c', 'Haste', 0), 0.2);
  assert.ok(third);
  assert.ok(Math.abs(third.y - first.y) > 0.2 || Math.abs(third.x - first.x) > 0.5);
  const live = [first, second, third];
  let next = live;
  while (next.length < 4) {
    const placed = placeCastLabel(next, at('u' + next.length, 'Heal', 3), 0.3);
    assert.ok(placed, 'a distant label still fits under the cap');
    next = [...next, placed];
  }
  assert.equal(placeCastLabel(next, at('overflow', 'Bolt', 6), 0.4), null);
  assert.equal(placeCastLabel([first], at('a', 'Stun', 0), 0.2), null);
  const later = placeCastLabel([first], at('a', 'Stun', 0), first.until + 0.01);
  assert.ok(later, 'an expired label frees its lane');
});

test('arena tiles follow the painted lobby palette instead of the flat beige grid', () => {
  const dominaria = ARENAS.find(arena => arena.id === 'dominaria');
  assert.notEqual(dominaria.tiles[0].toLowerCase(), '#c7b888');
  assert.equal(dominaria.seam.toLowerCase(), '#e8c56a');
  assert.match(dominaria.tiles[0], /^#[0-9a-f]{6}$/i);
  for (const arena of ARENAS) {
    assert.equal(arena.tiles.length, 2);
    assert.match(arena.seam, /^#[0-9a-f]{6}$/i);
    assert.ok(arena.fogNear >= 18, arena.id + ' keeps the board out of the fog');
  }
});

test('every cast in a sample fight gets a short colored name from the event log', () => {
  const mine = board([
    unit('llanowar-elves', 1, 0, 0, 'e'),
    unit('viashino-pyromancer', 1, 1, 1, 'p'),
    unit('thragtusk', 1, 2, 0, 't'),
    unit('vampire-nighthawk', 1, 3, 0, 'v'),
  ], 'niv-mizzet');
  const theirs = board([
    unit('runeclaw-bear', 1, 0, 0, 'b'),
    unit('serra-angel', 1, 1, 1, 'a'),
    unit('reflector-mage', 1, 2, 2, 'm'),
  ], 'the-ur-dragon');
  const result = simulate(mine, theirs, 11);
  const again = simulate(mine, theirs, 11);
  assert.deepEqual(again, result, 'naming cues must not require a simulate() change');
  const casts = result.events.filter(event => event.kind === 'ability' || event.kind === 'commander' || event.kind === 'shield');
  assert.ok(casts.length >= 4, 'expected several casts, saw ' + casts.length);
  const names = new Set();
  for (const event of casts) {
    const cue = abilityCue(event);
    assert.match(cue.name, /^[A-Za-z]{3,12}$/, (event.text || event.kind) + ' -> ' + cue.name);
    assert.match(cue.color, /^#[0-9a-f]{6}$/i);
    names.add(cue.name);
  }
  assert.ok(names.has('Spell') || names.has('Haste') || names.has('Fire') || names.has('Spark'), [...names].join(','));
});
