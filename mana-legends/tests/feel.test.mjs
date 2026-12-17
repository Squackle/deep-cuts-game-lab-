import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  FEEL, SHARD_COLOR, deathSquash, flashOn, hitStopFor, introSteps, numberBoost, numberPop, particles, resultStep, shakeAmount, shardColors, streakOf,
} from '../autobattler/feel.mjs';

const full = { motion: true, effects: 'full', quality: 'high' };
const lowFx = { motion: true, effects: 'low', quality: 'high' };
const battery = { motion: true, effects: 'full', quality: 'low' };
const still = { motion: false, effects: 'full', quality: 'high' };

test('reduced motion turns off shake, hit-stop, pop, squash, particles and flashes', () => {
  for (const kind of Object.keys(FEEL.shake)) assert.equal(shakeAmount(kind, still), 0, kind);
  for (const kind of Object.keys(FEEL.hitStop)) assert.equal(hitStopFor(kind, still), null, kind);
  assert.equal(particles(20, still), 0);
  assert.equal(flashOn(still), false);
  for (const p of [0, .05, .12, .3, .9]) assert.equal(numberPop(p, still), 1);
  for (const age of [0, .05, .16, .2]) assert.equal(deathSquash(age, still), 0);
});

test('Low effects halves shake, thins particles and drops flashes', () => {
  assert.equal(shakeAmount('big', lowFx), FEEL.shake.big * FEEL.lowShake);
  assert.ok(shakeAmount('big', lowFx) < shakeAmount('big', full));
  assert.ok(particles(20, lowFx) < particles(20, full));
  assert.equal(particles(20, full), 20);
  assert.equal(flashOn(lowFx), false);
  assert.equal(flashOn(full), true);
});

test('Battery saver thins the extra particles but keeps shake', () => {
  assert.ok(particles(20, battery) < 20 && particles(20, battery) > particles(20, lowFx));
  assert.equal(shakeAmount('kill', battery), shakeAmount('kill', full));
});

test('unknown kinds and missing settings are safe', () => {
  assert.equal(shakeAmount('nope', full), 0);
  assert.equal(hitStopFor('nope', full), null);
  assert.equal(shakeAmount('big', undefined), 0);
  assert.equal(particles(10, null), 0);
});

test('hit-stop is short, nearly frozen, and shorter at higher fight speeds', () => {
  for (const kind of Object.keys(FEEL.hitStop)) {
    const stop = hitStopFor(kind, full);
    assert.ok(stop.seconds > 0 && stop.seconds <= .12, kind);
    assert.ok(stop.scale > 0 && stop.scale < .2, kind);
    assert.ok(hitStopFor(kind, full, 3).seconds < stop.seconds, kind);
  }
  assert.ok(hitStopFor('kill', full).seconds >= hitStopFor('big', full).seconds);
});

test('damage numbers grow with the hit and pop in, then settle at 1', () => {
  assert.equal(numberBoost(0), 1);
  assert.equal(numberBoost(FEEL.number.from), 1);
  assert.ok(numberBoost(60) > 1 && numberBoost(60) < numberBoost(120));
  assert.equal(numberBoost(5000), FEEL.number.maxBoost);
  assert.equal(numberBoost('x'), 1);
  assert.equal(numberPop(0, full), FEEL.number.popStart);
  assert.ok(Math.abs(numberPop(FEEL.number.popIn, full) - FEEL.number.popPeak) < 1e-9);
  assert.equal(numberPop(1, full), 1);
});

test('the death squash rises and releases within its window', () => {
  const { time, squash } = FEEL.death;
  assert.equal(deathSquash(0, full), 0);
  assert.ok(Math.abs(deathSquash(time, full) - squash) < 1e-9);
  assert.equal(deathSquash(time * 2, full), 0);
  assert.equal(deathSquash(5, full), 0);
  assert.equal(deathSquash(-1, full), 0);
  assert.equal(deathSquash(NaN, full), 0);
});

test('shards take the creature colors, steel when colorless', () => {
  assert.deepEqual(shardColors(['R', 'G']), [SHARD_COLOR.R, SHARD_COLOR.G]);
  assert.deepEqual(shardColors([]), [SHARD_COLOR.C]);
  assert.deepEqual(shardColors(undefined), [SHARD_COLOR.C]);
  for (const color of Object.values(SHARD_COLOR)) assert.match(color, /^#[0-9a-f]{6}$/);
});

test('streaks read the end of the record path', () => {
  assert.deepEqual(streakOf(''), { won: false, count: 0 });
  assert.deepEqual(streakOf('LWWW'), { won: true, count: 3 });
  assert.deepEqual(streakOf('WWLL'), { won: false, count: 2 });
  assert.deepEqual(streakOf(null), { won: false, count: 0 });
});

test('fight banners name the round, the fight and the result', () => {
  const intro = introSteps(3, false);
  assert.equal(intro[0].text, 'Round 3');
  assert.equal(intro.at(-1).text, 'Fight!');
  assert.match(introSteps(8, true)[0].tone, /boss/);
  assert.ok(introSteps(3, false, 3)[0].ms < intro[0].ms);
  assert.equal(resultStep({ winner: 'A', path: 'WWW' }).sub, '3 wins in a row');
  assert.equal(resultStep({ winner: 'A', path: 'LW' }).sub, '');
  assert.equal(resultStep({ winner: 'B', path: 'WL' }).text, 'Round lost');
  assert.equal(resultStep({ phase: 'victory' }).tone, 'victory');
  assert.equal(resultStep({ phase: 'defeat' }).tone, 'loss');
  for (const step of [...intro, resultStep({ winner: 'A' }), resultStep({ phase: 'victory' })]) assert.ok(step.ms > 0 && step.ms <= 3000);
});

test('feel helpers never import the rules', () => {
  const source = readFileSync(fileURLToPath(new URL('../autobattler/feel.mjs', import.meta.url)), 'utf8');
  assert.doesNotMatch(source, /from '\.\/(simulate|economy|game-data|commanders|roster)\.mjs'/);
  assert.doesNotMatch(source, /^import /m);
});

test('every sound the game plays exists, and every cue stays short', async () => {
  const { SOUND_CUES } = await import('../autobattler/sound.mjs');
  const app = readFileSync(fileURLToPath(new URL('../autobattler/app.mjs', import.meta.url)), 'utf8');
  const played = new Set([...app.matchAll(/sound\.play\('([\w-]+)'/g)].map(m => m[1]));
  for (const m of app.matchAll(/sound\.play\(([^)]*\?[^)]*)\)/g)) for (const k of m[1].matchAll(/[?:]\s*'([\w-]+)'/g)) played.add(k[1]);
  for (const key of played) assert.ok(SOUND_CUES[key], 'cue ' + key);
  for (const [key, cue] of Object.entries(SOUND_CUES)) {
    const span = (cue.notes.length - 1) * (cue.gap ?? .05) + cue.len + (cue.shimmer ? cue.shimmer.length * .045 + .18 : 0);
    assert.ok(span <= 1.4, key + ' lasts ' + span.toFixed(2) + 's');
    assert.ok(cue.level <= .07 && (cue.noiseLevel ?? .05) <= .1 && (cue.thump?.level ?? 0) <= .12, key + ' is not too loud');
  }
});
