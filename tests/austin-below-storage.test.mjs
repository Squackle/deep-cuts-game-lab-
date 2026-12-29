import assert from 'node:assert/strict';
import test from 'node:test';
import { PREFIX, ownKeys, resetLocal } from '../austin-below/storage.mjs';

function fakeStorage(entries) {
  const map = new Map(Object.entries(entries));
  return {
    get length() { return map.size; },
    key: i => [...map.keys()][i] ?? null,
    removeItem: key => map.delete(key),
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
  const files = ['game.mjs', 'main.mjs', 'sounds.mjs'];
  for (const file of files) {
    const source = await readFile(new URL('../austin-below/' + file, import.meta.url), 'utf8');
    for (const [, key] of source.matchAll(/'(game-lab:[^']+)'/g)) assert.ok(key.startsWith(PREFIX), `${file}: ${key}`);
  }
});
