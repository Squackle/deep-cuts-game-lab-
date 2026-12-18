import assert from 'node:assert/strict';
import test from 'node:test';
import { BOSS_MOVES, BOSS_TIMING, bossMoveById, bossMoveFor, inZone, pickZone, zoneCells } from '../autobattler/bosses.mjs';
import { BOSS_ROUND, buildOpponent } from '../autobattler/economy.mjs';
import { COMMANDERS } from '../autobattler/commanders.mjs';
import { ECONOMY } from '../autobattler/roster.mjs';
import { FIELD, simulate } from '../autobattler/simulate.mjs';

const HALF = { cols: FIELD.cols, rows: ECONOMY.rows };

// A round 8 boss for each commander, and a round 7 board to face it.
function bossFor(commander, seed = 11) {
  for (let s = seed; s < seed + 400; s++) {
    const board = buildOpponent(s, BOSS_ROUND);
    if (board.commander === commander) return board;
  }
  throw new Error('no boss for ' + commander);
}
function challenger(seed = 5) {
  const board = buildOpponent(seed, 7);
  delete board.boss;
  return board;
}

test('every commander has its own boss move with a known shape', () => {
  assert.equal(BOSS_MOVES.length, COMMANDERS.length);
  for (const commander of COMMANDERS) {
    const move = bossMoveFor(commander.id);
    assert.ok(move, commander.id);
    assert.equal(bossMoveById(move.id), move);
    assert.ok(move.power > 0 && move.power < .6, move.id);
    assert.ok(move.icon && move.name && move.text && /^#[0-9a-f]{6}$/i.test(move.color), move.id);
    assert.ok(zoneCells(move.shape, 1, 1, HALF).length > 0, move.shape);
  }
  assert.ok(BOSS_TIMING.warn < BOSS_TIMING.every, 'a mark lands before the next one');
});

test('zones are clipped to the field and the densest zone is picked', () => {
  assert.equal(zoneCells('columns', 2, 0, HALF).length, 2 * HALF.rows);
  assert.equal(zoneCells('column', 0, 0, HALF).length, HALF.rows);
  assert.equal(zoneCells('row', 0, 1, HALF).length, HALF.cols);
  assert.equal(zoneCells('square', 0, 0, HALF).length, 4);
  assert.equal(zoneCells('square', 2, 1, HALF).length, 9);
  assert.equal(zoneCells('cross', 2, 1, HALF).length, HALF.rows + HALF.cols - 1);
  const crowd = [{ x: 5, y: 0 }, { x: 5, y: 1 }, { x: 5, y: 2 }, { x: 0, y: 1 }];
  assert.deepEqual(pickZone('column', crowd, HALF).x, 5);
  assert.deepEqual(pickZone('columns', crowd, HALF).x, 4);
  const row = pickZone('row', [{ x: 0, y: 2 }, { x: 3, y: 2 }, { x: 1, y: 0 }], HALF);
  assert.equal(row.y, 2);
  // An empty field: ties go to the middle.
  const middle = pickZone('square', [], HALF);
  assert.ok(middle.x === 2 || middle.x === 3);
  assert.equal(middle.y, 1);
  assert.equal(inZone(row.cells, { x: 4, y: 2 }), true);
  assert.equal(inZone(row.cells, { x: 4, y: 1 }), false);
});

test('only the round 8 boss carries a move, its commander\'s own', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const boss = buildOpponent(seed, BOSS_ROUND);
    assert.equal(boss.boss, true);
    assert.equal(boss.bossMove, bossMoveFor(boss.commander).id);
    assert.equal(buildOpponent(seed, BOSS_ROUND - 1).bossMove, undefined);
  }
});

test('the boss marks your half, then strikes whoever stands in the marked cells', () => {
  for (const commander of COMMANDERS) {
    const boss = bossFor(commander.id);
    const result = simulate(challenger(), boss, 99);
    const warns = result.events.filter(event => event.kind === 'boss-warn');
    const blows = result.events.filter(event => event.kind === 'boss-move');
    if (result.ticks >= BOSS_TIMING.first) assert.ok(warns.length >= 1, commander.id + ' marks');
    assert.ok(blows.length <= warns.length);
    for (const warn of warns) {
      assert.equal(warn.side, 'B');
      assert.equal(warn.move, boss.bossMove);
      assert.equal(warn.lands, warn.tick + BOSS_TIMING.warn);
      assert.equal((warn.tick - BOSS_TIMING.first) % BOSS_TIMING.every, 0);
      assert.ok(warn.cells.every(cell => cell.y >= 0 && cell.y < ECONOMY.rows && cell.x >= 0 && cell.x < FIELD.cols), 'your half only');
    }
    for (const blow of blows) {
      const warn = warns.find(entry => entry.lands === blow.tick);
      assert.ok(warn, 'each blow was marked');
      assert.deepEqual(blow.cells, warn.cells);
      const struck = new Set(result.events.filter(event => event.kind === 'damage' && event.tick === blow.tick && event.sourceId === 'B-commander').map(event => event.targetId));
      for (const id of blow.hits) assert.ok(struck.has(id), commander.id + ' damages ' + id);
    }
  }
});

test('boss fights replay the same, and boards without a move fight as before', () => {
  const boss = bossFor('atraxa');
  const first = simulate(challenger(), boss, 7);
  const again = simulate(challenger(), structuredClone(boss), 7);
  assert.deepEqual(again.events, first.events);
  // A boss saved before 2.18 has no move: no marks, no blows.
  const old = { ...boss };
  delete old.bossMove;
  const before = simulate(challenger(), old, 7);
  assert.equal(before.events.some(event => event.kind === 'boss-warn' || event.kind === 'boss-move'), false);
  // A move on a board that isn't the boss does nothing.
  const stray = { ...boss, boss: false };
  assert.equal(simulate(challenger(), stray, 7).events.some(event => event.kind === 'boss-warn'), false);
  // An unknown move id is ignored.
  assert.equal(simulate(challenger(), { ...boss, bossMove: 'nope' }, 7).events.some(event => event.kind === 'boss-warn'), false);
});

test('the boss move also works when the boss is on side A', () => {
  const boss = bossFor('rafiq');
  const result = simulate(boss, challenger(), 3);
  const warn = result.events.find(event => event.kind === 'boss-warn');
  if (!warn) return;
  assert.equal(warn.side, 'A');
  assert.ok(warn.cells.every(cell => cell.y >= FIELD.rows - ECONOMY.rows), 'the other half');
});
