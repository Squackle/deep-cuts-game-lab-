import assert from 'node:assert/strict';
import test from 'node:test';
import { CITIES, saveKey } from '../austin-below/cities.mjs';
import { CITY_KEY, PREFIX, SETTINGS, SETTINGS_KEY, ownKeys, readSettings, resetLocal, savedGame, summarize, writeSettings } from '../austin-below/storage.mjs';

function fakeStorage(entries) {
  const map = new Map(Object.entries(entries));
  return {
    get length() { return map.size; },
    key: i => [...map.keys()][i] ?? null,
    removeItem: key => map.delete(key),
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, String(value)),
    has: key => map.has(key),
  };
}

test('reset removes every Austin Below key and leaves other games alone', () => {
  const storage = fakeStorage({
    [PREFIX + 'sandbox-v4']: '{}', [PREFIX + 'scenario-v1']: '{}', [PREFIX + 'campaign']: '{}',
    [PREFIX + 'awards']: '[]', [PREFIX + 'sound']: 'off', [PREFIX + 'alpha']: '{}',
    'game-lab:right-of-way:saves': '[]', 'game-lab:austin-belowish': 'x', 'deepcuts:stats:v1:arcane-cipher': '{}',
  });
  assert.equal(ownKeys(storage).length, 6);
  assert.equal(resetLocal(storage), 6);
  assert.deepEqual(ownKeys(storage), []);
  for (const key of ['game-lab:right-of-way:saves', 'game-lab:austin-belowish', 'deepcuts:stats:v1:arcane-cipher']) assert.ok(storage.has(key), key);
});

test('every key the game writes uses the shared prefix', async () => {
  const { readFile } = await import('node:fs/promises');
  const files = ['game.mjs', 'main.mjs', 'sounds.mjs', 'menu.mjs', 'boot.mjs', 'storage.mjs', 'cities.mjs'];
  for (const file of files) {
    const source = await readFile(new URL('../austin-below/' + file, import.meta.url), 'utf8');
    for (const [, key] of source.matchAll(/['`](game-lab:[^'`$]+)/g)) assert.ok(key.startsWith(PREFIX), `${file}: ${key}`);
  }
});

test('each city saves under its own key; Austin keeps its old ones, and the menu keys share the prefix', () => {
  assert.equal(saveKey('austin'), PREFIX + 'sandbox-v4');
  assert.equal(new Set(CITIES.map(city => saveKey(city.id))).size, CITIES.length);
  for (const key of [...CITIES.map(city => saveKey(city.id)), SETTINGS_KEY, CITY_KEY]) assert.ok(key.startsWith(PREFIX), key);
  const storage = fakeStorage({ [PREFIX + 'scenario-v1']: '{"month":9}' });
  assert.equal(savedGame(storage, 'austin'), '{"month":9}', 'the last scenario played carries on as Austin\'s sandbox');
  assert.equal(savedGame(storage, 'houston'), null);
  storage.setItem(PREFIX + 'sandbox-v3', '{"month":20}');
  assert.equal(savedGame(storage, 'austin'), '{"month":20}');
  storage.setItem(saveKey('austin'), '{"month":30}');
  assert.equal(savedGame(storage, 'austin'), '{"month":30}');
  storage.setItem(saveKey('houston'), '{"month":4}');
  assert.equal(savedGame(storage, 'houston'), '{"month":4}');
  assert.equal(savedGame(null, 'austin'), null, 'no storage, no save');
});

test('new-game settings fall back to the defaults and keep only known values', () => {
  const storage = fakeStorage({});
  assert.deepEqual(readSettings(storage), SETTINGS);
  writeSettings(storage, { equity: 400000, rivals: 'many', relaxed: true });
  assert.deepEqual(readSettings(storage), { equity: 400000, rivals: 'many', relaxed: true });
  storage.setItem(SETTINGS_KEY, '{"equity":9,"rivals":"lots","relaxed":"yes"}');
  assert.deepEqual(readSettings(storage), SETTINGS);
  storage.setItem(SETTINGS_KEY, 'not json');
  assert.deepEqual(readSettings(storage), SETTINGS);
  assert.deepEqual(readSettings(null), SETTINGS);
});

test('the menu sums up a save without its map: month, towers, net worth at cost', () => {
  const save = {
    month: 27, cash: 40000, debt: 120000, over: null,
    holdings: { a: { footprint: 'standard', basis: 180000 }, b: { footprint: null, basis: 30000 }, c: { footprint: 'compact', basis: 90000 } },
    assembly: { d: { paid: 5000 } },
  };
  assert.deepEqual(summarize(JSON.stringify(save)), { month: 27, towers: 2, worth: 40000 - 120000 + 180000 + 30000 + 90000 + 5000, over: false });
  assert.deepEqual(summarize(JSON.stringify({ month: 1, cash: 250000, holdings: {} })), { month: 1, towers: 0, worth: 250000, over: false });
  assert.equal(summarize(JSON.stringify({ ...save, over: { month: 27, reason: 'foreclosure' } })).over, true);
  for (const bad of [null, '', '{}', 'nope', '[]', '{"month":3,"cash":"x","holdings":{}}', '{"month":3,"cash":1,"holdings":null}']) assert.equal(summarize(bad), null, String(bad));
});
