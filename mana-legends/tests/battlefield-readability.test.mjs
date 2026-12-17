import assert from 'node:assert/strict';
import test from 'node:test';
import { BOARD_MERGE_BADGE_CSS, pairedUnitIds } from '../arena/board-badge.mjs';
import { STAR_METAL, abilityCue, placeCastLabel, screenBox, screenBoxesOverlap } from '../arena/cues.mjs';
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

test('cast names stay below the HUD and clear of each other and rising numbers', () => {
  // 40 screen pixels per world unit. y grows downward, matching the HUD.
  const project = point => ({ x: 400 + point.x * 40, y: 300 - point.y * 40 });
  const opts = { project, hudBottom: -1000, life: 1, pad: 1 };
  const label = (key, text, x, y) => ({ x, y, z: 0, w: 1.2, h: 0.5, key, text, kind: 'label', rise: 0 });
  const clear = (a, b) => assert.equal(screenBoxesOverlap(screenBox(a, project), screenBox(b, project), 0), false);

  const haste = placeCastLabel([], label('a', 'Haste', 0, 1), 0, opts);
  const stun = placeCastLabel([haste], label('b', 'Stun', 0.3, 1), 0.05, opts);
  assert.ok(haste && stun, 'a crowded name moves instead of being dropped');
  clear(haste, stun);

  const heal = { x: 0, y: 1.15, z: 0, w: 1.32, h: 0.55, rise: 0.55, until: 2, kind: 'number', key: 'n', text: '+6 all' };
  const ward = placeCastLabel([heal], label('c', 'Ward', 0, 1.5), 0.1, opts);
  assert.ok(ward);
  clear(ward, heal);

  const high = placeCastLabel([], label('d', 'Ward', 0, 7), 0.2, { ...opts, hudBottom: 42 });
  assert.ok(high);
  assert.ok(screenBox(high, project).top >= 42, 'back-row name top is ' + screenBox(high, project).top);

  assert.equal(placeCastLabel([haste], label('a', 'Haste', 0, 1), 0.3, opts), null);
  const later = placeCastLabel([haste], label('a', 'Haste', 0, 1), haste.until + 0.01, opts);
  assert.ok(later, 'an expired label frees its spot');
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
