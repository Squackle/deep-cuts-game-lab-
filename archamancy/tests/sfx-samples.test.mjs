import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync, statSync} from 'node:fs';
import {SAMPLE_MAP, clipNames, pickVariant, createSampler} from '../sfx-samples.mjs';

const dir = new URL('../assets/sfx/', import.meta.url);

test('every mapped clip ships as a small MP3 and the pack license is credited', () => {
 let total = 0;
 for (const n of clipNames()) {
  const f = new URL(n + '.mp3', dir);
  assert.ok(existsSync(f), n);
  const size = statSync(f).size; total += size;
  assert.ok(size > 500 && size < 40000, n + ' ' + size);
 }
 assert.ok(total < 400000, 'whole sound layer stays under 400 KB, got ' + total);
 const lic = readFileSync(new URL('LICENSE.md', dir), 'utf8');
 assert.match(lic, /Kenney/); assert.match(lic, /CC0/);
});

test('mapped names are real synth sounds so the recording always has a partner', () => {
 const src = readFileSync(new URL('../sfx.mjs', import.meta.url), 'utf8');
 for (const name of Object.keys(SAMPLE_MAP)) assert.ok(src.includes(' ' + name + ':'), name);
 assert.match(src, /sampler\?\.play\(name/);
});

test('variants and pitch wobble stay in range', () => {
 for (const name of Object.keys(SAMPLE_MAP)) for (const r of [0, .5, .9999]) {
  const p = pickVariant(name, () => r);
  assert.ok(SAMPLE_MAP[name].clips.includes(p.clip));
  assert.ok(p.rate >= .94 && p.rate <= 1.06);
  assert.ok(p.vol > 0 && p.vol <= 1);
 }
 assert.equal(pickVariant('nope'), null);
});

test('sampler is silent until a clip decodes, and a failed fetch is harmless', async () => {
 const started = [];
 const node = () => ({connect() {}, gain: {value: 1}, pan: {value: 0}, playbackRate: {value: 1}, start() { started.push(this.buffer); }});
 const ac = {createBufferSource: node, createGain: node, createStereoPanner: node, decodeAudioData: b => Promise.resolve({len: b.byteLength})};
 const fetched = [];
 const fetchImpl = url => { fetched.push(url); return Promise.resolve(url.includes('handleCoins2') ? {ok: false, status: 404} : {ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8))}); };
 const s = createSampler(ac, {}, {base: '/x/', fetchImpl, random: () => 0});
 assert.equal(s.play('build'), false);
 s.load(); s.load();
 assert.equal(fetched.length, clipNames().length, 'each clip fetched once');
 await new Promise(r => setTimeout(r, 10));
 assert.equal(s.loaded(), clipNames().length - 1);
 assert.equal(s.play('build', {pan: .4}), true);
 assert.equal(started.length, 1);
 assert.equal(createSampler(null, {}).play('build'), false);
});
