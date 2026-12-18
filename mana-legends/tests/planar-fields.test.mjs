import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, AMBIENT, ambientAt, arenaForPlane } from '../arena/arena-list.mjs';
import { PLANES } from '../autobattler/planes.mjs';
import { AIR_TRACKS, MUSIC_TRACKS } from '../autobattler/sound.mjs';
import { ARENA_UNLOCKS, COSMETICS } from '../autobattler/profile.mjs';
import { restart } from '../autobattler/save.mjs';

test('every plane has its own battlefield, music and unlock', () => {
  for (const plane of PLANES) {
    const id = arenaForPlane(plane.id);
    assert.equal(id, plane.id, plane.id);
    const arena = ARENAS.find(entry => entry.id === id);
    assert.ok(MUSIC_TRACKS.includes(arena.music), plane.id + ' music');
    assert.ok(Number.isInteger(ARENA_UNLOCKS[id]), plane.id + ' unlock level');
    if (id !== 'dominaria') assert.ok(COSMETICS.some(item => item.kind === 'arena' && item.arena === id), plane.id + ' gate reward');
  }
  assert.equal(arenaForPlane(null), null);
  assert.equal(arenaForPlane('nowhere'), null);
  assert.equal(new Set(ARENAS.map(arena => arena.music)).size, ARENAS.length, 'no two battlefields share a track');
});

test('the new planes carry an air bed under their music', () => {
  for (const id of ['ravnica', 'kamigawa', 'theros']) assert.ok(AIR_TRACKS.includes(id), id);
  assert.ok(!AIR_TRACKS.includes('boss') && !AIR_TRACKS.includes('menu'));
});

test('ambient life stays over the island and lit within 0..1', () => {
  for (const arena of ARENAS) assert.ok(AMBIENT[arena.ambient], arena.id + ' ambient ' + arena.ambient);
  const out = [0, 0, 0, 0];
  for (const kind of Object.keys(AMBIENT)) {
    const seed = { x: 3, y: 1.5, z: -2, p: 2.3 };
    assert.ok(AMBIENT[kind].count <= 60, kind + ' fits the 60-particle pool');
    for (let t = 0; t < 30; t += .37) {
      const [x, y, z, glow] = ambientAt(kind, seed, t, out);
      assert.ok(Math.abs(x - seed.x) < 2.2 && Math.abs(z - seed.z) < 1, kind + ' drifts too far');
      assert.ok(y >= .05 && y < 5.5, kind + ' height ' + y);
      assert.ok(glow >= 0 && glow <= 1, kind + ' glow ' + glow);
    }
    assert.equal(ambientAt(kind, seed, 4, out), out, 'fills the array it is given');
  }
});

test('turning plane battlefields off carries into the next run', () => {
  const off = restart({ settings: { sound: true, motion: true, planeField: false } }, 7);
  assert.equal(off.settings.planeField, false);
  const on = restart({ settings: { sound: true, motion: true } }, 7);
  assert.equal('planeField' in on.settings, false, 'on by default, not stored');
});
