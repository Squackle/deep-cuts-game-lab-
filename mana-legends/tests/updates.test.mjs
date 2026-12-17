import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { makeUpdateWatcher } from '../autobattler/updates.mjs';
import { GAME_ROOT, computeStamp, servedFiles, stampText } from '../tools/build-stamp.mjs';

function server(stamps) {
  const seen = [];
  const fetcher = async (url, options) => {
    seen.push({ url, options });
    const next = stamps.length > 1 ? stamps.shift() : stamps[0];
    if (next instanceof Error) throw next;
    if (next === 503) return { ok: false, json: async () => ({}) };
    return { ok: true, json: async () => next };
  };
  return { fetcher, seen };
}

test('build.json matches the files the game serves (run tools/build-stamp.mjs after a change)', () => {
  const current = readFileSync(join(GAME_ROOT, 'build.json'), 'utf8');
  assert.equal(current, stampText(computeStamp()), 'mana-legends/build.json is stale. Run: node mana-legends/tools/build-stamp.mjs');
  const files = servedFiles();
  for (const path of ['index.html', 'autobattler/app.mjs', 'arena/stage.mjs', 'observatory.css', 'vendor/three.mjs']) assert.ok(files.includes(path), path);
  assert.ok(!files.some(path => /^(docs|tests|tools)\//.test(path) || path === 'build.json' || path.endsWith('.md')));
  assert.match(JSON.parse(current).version, /^\d+\.\d+\.\d+$/);
});

test('the first stamp is the baseline and a different build is announced once', async () => {
  let clock = 0;
  const updates = [];
  const { fetcher, seen } = server([{ version: '2.5.0', build: 'aaa' }, { version: '2.5.0', build: 'aaa' }, { version: '2.6.0', build: 'bbb' }, { version: '2.6.0', build: 'bbb' }]);
  const watcher = makeUpdateWatcher({ url: '/mana-legends/build.json', fetcher, now: () => clock, onUpdate: stamp => updates.push(stamp) });
  assert.equal(await watcher.check({ force: true }), null);
  assert.equal(watcher.base.build, 'aaa');
  clock += 120000;
  assert.equal(await watcher.check(), null);
  clock += 120000;
  assert.deepEqual(await watcher.check(), { version: '2.6.0', build: 'bbb' });
  clock += 120000;
  assert.equal(await watcher.check(), null);
  assert.deepEqual(updates, [{ version: '2.6.0', build: 'bbb' }]);
  // Never served from the HTTP cache.
  assert.ok(seen.every(({ url, options }) => options.cache === 'no-store' && /\?t=\d+$/.test(url)));
});

test('checks are throttled unless forced, and failures are silent', async () => {
  let clock = 0;
  const updates = [];
  const { fetcher, seen } = server([new Error('offline'), 503, { nope: true }, { build: 'base' }, { build: 'next' }]);
  const watcher = makeUpdateWatcher({ fetcher, now: () => clock, onUpdate: stamp => updates.push(stamp) });
  assert.equal(await watcher.check({ force: true }), null);
  assert.equal(await watcher.check(), null, 'throttled');
  assert.equal(seen.length, 1);
  for (let i = 0; i < 3; i++) { clock += 61000; await watcher.check(); }
  assert.equal(watcher.base.build, 'base');
  assert.deepEqual(updates, []);
  clock += 61000;
  assert.deepEqual(await watcher.check(), { build: 'next', version: '' });
});
