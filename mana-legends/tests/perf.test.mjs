import assert from 'node:assert/strict';
import test from 'node:test';
import { AUTO_QUALITY_KEY, LITE_STEPS, MAX_LITE, autoQuality, clampedCores, frameAction, idleInterval, makeFrameGovernor, makeLru, makeSampleRing, mayRise, readAutoLite, readAutoState, shadowDue, writeAutoLite } from '../arena/perf.mjs';

const feed = (governor, ms, seconds) => {
  const changes = [];
  for (let t = 0; t < seconds * 1000; t += ms) { const step = governor.sample(ms); if (step !== null) changes.push(step); }
  return changes;
};

test('a smooth or 30 fps capped fight never lowers quality', () => {
  const governor = makeFrameGovernor();
  assert.deepEqual(feed(governor, 16.7, 20), []);
  assert.deepEqual(feed(governor, 33.4, 20), [], 'iOS Low Power Mode caps at 30 fps; that alone is not lag');
  assert.equal(governor.step, 0);
});

test('frames that stay slow for a few seconds step quality down, one step at a time', () => {
  const governor = makeFrameGovernor();
  // The first second of a fight is warm-up and never counts.
  assert.deepEqual(feed(governor, 60, 1), []);
  // About three seconds of 16 fps is enough.
  assert.deepEqual(feed(governor, 60, 3.1), [1]);
  // The window restarts after a step: the next step needs its own slow stretch.
  assert.deepEqual(feed(governor, 60, 2), []);
  assert.deepEqual(feed(governor, 60, 2), [2]);
  assert.deepEqual(feed(governor, 90, 20), [], 'no step past the last');
  assert.equal(governor.step, MAX_LITE);
});

test('stalls and single hitches are ignored', () => {
  const governor = makeFrameGovernor();
  for (let i = 0; i < 40; i++) { governor.sample(16.7); governor.sample(900); }
  // A hitch every half second among smooth frames keeps the median smooth.
  for (let i = 0; i < 600; i++) assert.equal(governor.sample(i % 30 ? 16.7 : 120), null);
  assert.equal(governor.step, 0);
  // reset() starts a new warm-up (a new fight).
  governor.reset();
  assert.deepEqual(feed(governor, 60, .9), []);
});

test('a remembered step starts the governor there', () => {
  assert.equal(makeFrameGovernor({ step: 1 }).step, 1);
  assert.equal(makeFrameGovernor({ step: 9 }).step, MAX_LITE);
});

test('idle frames are paced below the display rate and lite steps idle slower', () => {
  assert.ok(idleInterval({ high: true }) > 1000 / 60);
  assert.ok(idleInterval({ high: false }) > idleInterval({ high: true }));
  for (let step = 1; step <= MAX_LITE; step++) assert.ok(idleInterval({ high: true, lite: step }) >= idleInterval({ high: false }));
  assert.equal(LITE_STEPS[0], null);
  assert.ok(LITE_STEPS.slice(1).every(step => step.shadows === false && step.outlines === false));
});

test('the frame loop renders on demand', () => {
  // Hidden tabs, a lost context and open menus draw nothing.
  assert.equal(frameAction({ hidden: true, busy: true }), 'sleep');
  assert.equal(frameAction({ stopped: true, dirty: true }), 'sleep');
  assert.equal(frameAction({ paused: true, dirty: true }), 'sleep');
  assert.equal(frameAction({ busy: true, sinceLast: 0 }), 'render');
  assert.equal(frameAction({ dirty: true, sinceLast: 0 }), 'render');
  // Reduced motion with nothing changed: no frame at all.
  assert.equal(frameAction({ motion: false, sinceLast: 5000 }), 'sleep');
  // Idle with motion: a frame only once the idle interval has passed.
  assert.equal(frameAction({ sinceLast: 10 }), 'wait');
  assert.equal(frameAction({ sinceLast: idleInterval({ high: true }) }), 'render');
  assert.equal(frameAction({ sinceLast: idleInterval({ high: true }), lite: 2 }), 'wait');
});

test('the shadow map refreshes every frame when busy and every other frame when idle', () => {
  assert.equal(shadowDue(3, { busy: true }), true);
  assert.equal(shadowDue(3, { dirty: true }), true);
  assert.deepEqual([0, 1, 2, 3].map(frame => shadowDue(frame)), [true, false, true, false]);
});

test('the text texture cache keeps the most recent entries and evicts the rest', () => {
  const evicted = [];
  const lru = makeLru(3, (value, key) => evicted.push(key));
  for (const key of ['a', 'b', 'c']) lru.set(key, key.toUpperCase());
  assert.equal(lru.get('a'), 'A');
  lru.set('d', 'D');
  assert.deepEqual(evicted, ['b']);
  assert.equal(lru.get('b'), undefined);
  assert.equal(lru.size, 3);
  lru.clear();
  assert.deepEqual(evicted.sort(), ['a', 'b', 'c', 'd']);
  assert.equal(lru.size, 0);
});

test('the automatic graphics step is remembered apart from the run save', () => {
  const store = new Map();
  const storage = { getItem: key => store.has(key) ? store.get(key) : null, setItem: (key, value) => store.set(key, String(value)), removeItem: key => store.delete(key) };
  assert.equal(readAutoLite(storage), 0);
  assert.ok(writeAutoLite(storage, 2));
  assert.equal(readAutoLite(storage), 2);
  assert.ok(AUTO_QUALITY_KEY.startsWith('mana-legends'));
  writeAutoLite(storage, 0);
  assert.equal(store.has(AUTO_QUALITY_KEY), false);
  store.set(AUTO_QUALITY_KEY, '{bad json');
  assert.equal(readAutoLite(storage), 0);
  store.set(AUTO_QUALITY_KEY, JSON.stringify({ lite: 7 }));
  assert.equal(readAutoLite(storage), 0);
  // Blocked storage never throws.
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
  assert.equal(readAutoLite(blocked), 0);
  assert.equal(writeAutoLite(blocked, 1), false);
  assert.equal(readAutoLite(null), 0);
});

// Startup: the menus must not pull in three.js, and index.html preloads every
// module the arena needs beyond what app.mjs already imports.
test('the app starts without three.js and preloads the arena modules', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const root = path.resolve(import.meta.dirname, '..');
  const graph = entry => {
    const seen = new Set();
    (function walk(file) {
      if (seen.has(file)) return;
      seen.add(file);
      const src = fs.readFileSync(file, 'utf8');
      for (const m of src.matchAll(/^\s*import\s+(?:[^'"]*?from\s+)?['"]([^'"]+)['"]/gm)) walk(path.resolve(path.dirname(file), m[1]));
    })(path.join(root, entry));
    return [...seen].map(file => path.relative(root, file).split(path.sep).join('/'));
  };
  const app = graph('autobattler/app.mjs');
  assert.ok(!app.includes('vendor/three.mjs'), 'three.js is not in the startup graph');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const preloaded = [...html.matchAll(/<link rel="modulepreload" href="\.\/([^"]+)">/g)].map(m => m[1]).sort();
  const needed = graph('arena/stage.mjs').filter(file => !app.includes(file)).sort();
  assert.deepEqual(preloaded, needed);
});

test('the mana flask reads its size once per animation, not every frame', async () => {
  const { makeFlask } = await import('../autobattler/flask.mjs');
  const ctx = new Proxy({}, { get: (t, k) => k in t ? t[k] : () => ({ addColorStop() {} }), set: (t, k, v) => { t[k] = v; return true; } });
  let reads = 0;
  const canvas = { width: 0, height: 0, getContext: () => ctx, getBoundingClientRect: () => { reads++; return { width: 30, height: 36 }; } };
  const queue = [];
  const saved = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = fn => { queue.push(fn); return queue.length; };
  try {
    const flask = makeFlask(canvas, { capacity: 20, step: 10 });
    flask.set(7);
    let frames = 0, time = 0;
    while (queue.length && frames < 2000) { frames++; queue.shift()(time += 16); }
    assert.ok(frames > 20, 'the slosh animates ' + frames + ' frames');
    assert.ok(reads <= 2, 'layout reads ' + reads + ' over ' + frames + ' frames');
    assert.equal(flask.level, 7);
  } finally { globalThis.requestAnimationFrame = saved; }
});

test('a remembered step is given back only after a long run of fast fight frames', () => {
  const governor = makeFrameGovernor({ step: 1, canRise: true });
  let next = null, frames = 0;
  // 60 fps: about 20 seconds of fight time before the step comes back.
  for (; frames < 3000 && next === null; frames++) next = governor.sample(1000 / 60);
  assert.equal(next, 0);
  assert.ok(frames > 60 * 19 && frames < 60 * 23, 'rose after ' + frames + ' frames');
  assert.equal(governor.rose, true);
  // It rises once and then stops judging, even if frames turn slow.
  for (let i = 0; i < 600; i++) assert.equal(governor.sample(80), null);
});

test('middling frames neither drop nor give back a step', () => {
  const governor = makeFrameGovernor({ step: 1, canRise: true });
  // 33 ms (30 fps) sits between the fast and slow thresholds.
  for (let i = 0; i < 4000; i++) assert.equal(governor.sample(33), null);
  assert.equal(governor.step, 1);
});

test('a governor that stepped down never rises in the same session', () => {
  const governor = makeFrameGovernor({ step: 1, canRise: true });
  let next = null;
  for (let i = 0; i < 600 && next === null; i++) next = governor.sample(70);
  assert.equal(next, 2);
  for (let i = 0; i < 4000; i++) assert.equal(governor.sample(10), null);
  assert.equal(governor.step, 2);
  // Without canRise nothing is ever given back.
  const plain = makeFrameGovernor({ step: 1 });
  for (let i = 0; i < 4000; i++) assert.equal(plain.sample(10), null);
});

test('a device gives a step back at most once', () => {
  const store = new Map();
  const storage = { getItem: key => store.has(key) ? store.get(key) : null, setItem: (key, value) => store.set(key, String(value)), removeItem: key => store.delete(key) };
  writeAutoLite(storage, 1, { drops: 1 });
  assert.deepEqual(readAutoState(storage), { lite: 1, drops: 1 });
  assert.equal(mayRise(storage), true);
  // Given back: the step is gone but the drop is remembered.
  writeAutoLite(storage, 0, { drops: 1 });
  assert.deepEqual(readAutoState(storage), { lite: 0, drops: 1 });
  assert.equal(mayRise(storage), false);
  // Slow again: a second drop keeps the lighter step for good.
  writeAutoLite(storage, 1, { drops: 2 });
  assert.equal(mayRise(storage), false);
  // Picking Graphics in Settings forgets it all.
  writeAutoLite(storage, 0);
  assert.equal(store.has(AUTO_QUALITY_KEY), false);
});

test('Auto picks a graphics level from the device', () => {
  assert.equal(autoQuality({ cores: 8, memory: 8 }), 'high');
  assert.equal(autoQuality({ cores: 8 }), 'high');
  assert.equal(autoQuality({ cores: 8, memory: 4 }), 'balanced');
  assert.equal(autoQuality({ cores: 4, memory: 8 }), 'low');
  assert.equal(autoQuality({ cores: 12, lite: 1 }), 'low');
  // Browsers that hide the core count are not treated as slow.
  assert.equal(autoQuality({ cores: 0 }), 'high');
  // iPhone and iPad report a capped core count, so it says nothing about speed.
  assert.equal(autoQuality({ cores: 4, clamped: true }), 'balanced');
  assert.equal(autoQuality({ cores: 2, clamped: true, lite: 1 }), 'low');
});

test('iPhone and iPad are known to hide their core count', () => {
  assert.equal(clampedCores({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' }), true);
  assert.equal(clampedCores({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 }), true);
  assert.equal(clampedCores({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 0 }), false);
  assert.equal(clampedCores({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)', maxTouchPoints: 5 }), false);
});

test('the sample ring reports percentiles of its latest samples', () => {
  const ring = makeSampleRing(10);
  assert.deepEqual(ring.percentiles([.5]), [0]);
  for (let i = 1; i <= 25; i++) ring.push(i);
  assert.equal(ring.count, 10);
  assert.equal(ring.last, 25);
  const [p50, p99] = ring.percentiles([.5, .99]);
  assert.ok(p50 >= 20 && p50 <= 21, 'p50 ' + p50);
  assert.equal(p99, 25);
  assert.equal(ring.mean(), 20.5);
  ring.clear();
  assert.equal(ring.count, 0);
});

test('the developer overlay prints every counter the arena reports', async () => {
  const { formatStats } = await import('../arena/perf-overlay.mjs');
  const text = formatStats({ calls: 120, triangles: 81234, geometries: 60, programs: 22, textures: 40, fps: 59, p50ms: 16.7, p95ms: 18.2, p99ms: 25.1,
    simulationMs: 2.91, updateMs: .21, renderMs: 1.1, updateP95: .3, renderP95: 1.6, actors: 12, particles: 140, effects: 9, floaters: 4, objects: 88, fighting: true, quality: 'balanced', lite: 1, pixelRatio: 1.5 },
  { heap: 20 * 1048576, longTasks: 2, worstTask: 73 });
  for (const part of ['simulate 2.91 ms', 'FPS 59', 'p50 16.7', 'p95 18.2', 'p99 25.1', 'draws 120', 'triangles 81.2k', 'particles 140', 'objects 88', 'graphics balanced (auto step 1)', 'JS heap 20.0 MB', 'long tasks 2 (worst 73 ms)'])
    assert.ok(text.includes(part), part + ' in\n' + text);
  assert.match(formatStats(null), /flat board/);
});
