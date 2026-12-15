import assert from 'node:assert/strict';
import test from 'node:test';
import { STAR_METAL, abilityCue } from '../arena/cues.mjs';
import { ARENAS } from '../arena/environments.mjs';
import { simulate } from '../autobattler/simulate.mjs';

const unit = (cardId, star, col, row, instanceId) => ({ instanceId, cardId, star, col, row });
const board = (units, commander = null, round = 4) => ({ round, level: 6, units, ...(commander ? { commander } : {}) });

test('star gems use bronze, silver and gold', () => {
  assert.deepEqual(STAR_METAL, { 1: '#c4844a', 2: '#d5dde8', 3: '#f0c95a' });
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
