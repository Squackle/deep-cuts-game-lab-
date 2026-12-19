import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { chooseCommander, dailyKey, dailyRun, dailySeed, freshRun, isDailyKey } from '../autobattler/economy.mjs';
import { planeFor } from '../autobattler/planes.mjs';
import { SAVE_KEY, openSave, validSave, writeSave } from '../autobattler/save.mjs';

function memory(entries = {}) {
  const map = new Map(Object.entries(entries));
  return { getItem: key => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), map };
}

test('the daily key is the UTC date, and only real dates count', () => {
  assert.equal(dailyKey(new Date(Date.UTC(2026, 11, 17, 23, 59))), '2026-12-17');
  assert.equal(dailyKey(new Date(Date.UTC(2027, 0, 1, 0, 0))), '2027-01-01');
  for (const key of ['2026-12-17', '2028-02-29']) assert.equal(isDailyKey(key), true, key);
  for (const key of ['2026-02-30', '2027-02-29', '2026-13-01', '26-12-17', '2026-12-17T00', '', null, 20261217]) assert.equal(isDailyKey(key), false, String(key));
  assert.throws(() => dailySeed('yesterday'));
});

test('every player gets the same seed, plane, shop and rival on the same day', () => {
  const key = '2026-12-17';
  assert.equal(dailySeed(key), dailySeed(key));
  assert.ok(Number.isInteger(dailySeed(key)) && dailySeed(key) > 0);
  const one = dailyRun(freshRun(1), key);
  const two = dailyRun(freshRun(999), key);
  assert.equal(one.seed, dailySeed(key));
  assert.equal(one.daily, key);
  assert.equal(one.mode, 'expedition');
  assert.equal(one.plane, planeFor(dailySeed(key)));
  assert.equal(two.plane, one.plane);
  assert.deepEqual(two.shop, one.shop);
  assert.deepEqual(two.opponent, one.opponent);
  assert.notEqual(two.runId, one.runId, 'each attempt is its own run');
  // Different days differ, and a week of days visits more than one plane.
  const seeds = new Set(), planes = new Set();
  for (let day = 1; day <= 14; day += 1) {
    const k = '2026-12-' + String(day).padStart(2, '0');
    seeds.add(dailySeed(k));
    planes.add(planeFor(dailySeed(k)));
  }
  assert.equal(seeds.size, 14);
  assert.ok(planes.size >= 3);
});

test('a daily run saves with its date and a practice restart does not keep it', () => {
  const run = chooseCommander(dailyRun(freshRun(3), '2026-12-17'), 'atraxa').state;
  assert.equal(validSave(run), true);
  const storage = memory();
  writeSave(storage, run);
  assert.equal(openSave(storage).daily, '2026-12-17');
  assert.equal(validSave({ ...run, daily: '2026-02-30' }), false);
  assert.equal(validSave({ ...run, daily: 17 }), false);
  assert.equal(freshRun(5).daily, undefined);
  assert.equal(openSave(memory({ [SAVE_KEY]: JSON.stringify(freshRun(5)) })).daily, undefined);
});

test('the page keeps the daily expedition offline: no recorded rivals, no posts', () => {
  const source = readFileSync(new URL('../autobattler/app.mjs', import.meta.url), 'utf8');
  assert.match(source, /const offline = \(run = state\) => run\?\.mode === 'practice' \|\| !!run\?\.daily;/);
  assert.match(source, /if \(!offline\(saved\)\) void reportFight\(saved\);/);
  assert.match(source, /if \(offline\(\) \|\| screen !== 'game'/, 'seekOpponent');
  assert.match(source, /function reportBalance\(saved\) \{\n {2}if \(offline\(saved\)/);
  assert.match(source, /addEventListener\('pagehide', \(\) => \{\n {2}if \(offline\(state\)/);
});
