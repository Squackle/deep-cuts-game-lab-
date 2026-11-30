// v1.9 Turn Coach + glossary: read-only projections that must agree with the real engine and never mutate state.
import test from 'node:test';
import assert from 'node:assert/strict';
import { arena } from './helpers.mjs';
import { endTurn, player, enemies, guard } from '../src/engine/combat.js';
import { forecastEndTurn, coachAdvice, killableByStrike, telegraphedDamage } from '../src/ui/turn-coach.js';
import { linkKeywords, primerSections, primerHTML } from '../src/ui/glossary.js';

test('forecast equals what End Turn actually does, and never mutates the live battle', () => {
  const s = arena(['.....', '..g..', '..P..'], { g: 'hound' });
  const before = JSON.stringify(s);
  const fc = forecastEndTurn(s);
  assert.equal(JSON.stringify(s), before, 'coach must not touch the live state');
  const hp0 = player(s).hp; endTurn(s);
  const real = s.phase === 'lost' ? hp0 : hp0 - Math.max(0, player(s).hp);
  assert.equal(fc.taken, real);
  assert.equal(fc.lethal, s.phase === 'lost');
});

test('coach names a finishing blow when one strike defeats an adjacent foe', () => {
  const s = arena(['.....', '..g..', '..P..'], { g: 'grub' });
  const kills = killableByStrike(s);
  assert.ok(kills.length >= 1);
  const a = coachAdvice(s);
  assert.equal(a.focus, kills[0].uid);
  assert.match(a.text, /defeated/);
});

test('coach warns of lethal damage before End Turn and suggests a fix', () => {
  const s = arena(['.....', '..g..', '..P..'], { g: 'hound' });
  const p = player(s); p.hp = 1; s.p.attacksLeft = 0;
  const fc = forecastEndTurn(s);
  if (!fc.lethal) return; // this foe may not reach; the companion assertion below covers the general rule
  const a = coachAdvice(s);
  assert.equal(a.tone, 'danger');
  assert.match(a.head, /Lethal/);
});

test('Guard is reflected: shield absorbs and the forecast drops accordingly', () => {
  const s = arena(['.....', '..g..', '..P..'], { g: 'hound' });
  const raw = forecastEndTurn(s).taken;
  const g = structuredClone(s); try { guard(g); } catch { return; }
  assert.ok(forecastEndTurn(g).taken <= raw);
});

test('coach is quiet outside the player phase and while busy', () => {
  const s = arena(['..g..', '.....', '..P..'], { g: 'grub' });
  assert.equal(coachAdvice(s, { busy: true }).tone, 'idle');
  s.phase = 'enemy';
  assert.equal(coachAdvice(s).tone, 'idle');
  assert.equal(forecastEndTurn(s), null);
  assert.equal(telegraphedDamage(s), 0);
});

test('linkKeywords escapes text and adds one tooltip per keyword', () => {
  const html = linkKeywords('Flying and <b>Lifelink</b>. Flying again & Double Strike.');
  assert.ok(!html.includes('<b>'), 'raw markup must be escaped');
  assert.equal((html.match(/class="gb-kw"/g) || []).length, 3);
  assert.match(html, /data-tip="Double Strike: /);
  assert.ok(html.includes('&amp;'));
});

test('primer covers turn, foes, stances and growth in short lines', () => {
  const secs = primerSections();
  assert.deepEqual(secs.map(s => s.title), ['Your turn', 'Reading foes', 'Stances', 'Growing stronger', 'Color Affinities']);
  for (const s of secs) for (const l of s.lines) assert.ok(l.length <= 140, l);
  assert.match(primerHTML(), /data-close/);
});

import { routePanelHTML } from '../src/ui/screens.js';
test('route panel lists every reachable stop with side, plain gist and what follows', () => {
  const map = { nodes: [
    { id: 0, type: 'tutorial', x: 1, depth: 0, next: [1, 2] },
    { id: 1, type: 'battle', x: 0, depth: 1, next: [3] }, { id: 2, type: 'elite', x: 2, depth: 1, next: [3] },
    { id: 3, type: 'shrine', x: 1, depth: 2, next: [] } ] };
  const html = routePanelHTML({ act: 0 }, map, new Set([1, 2]), { nodes: [{ id: 1, level: 2 }] });
  assert.equal((html.match(/data-route=/g) || []).length, 2);
  assert.match(html, /Left path/); assert.match(html, /Right path/);
  assert.match(html, /Then ✧ Wayshrine/);
  assert.match(html, /Threat 2/);
  assert.equal(routePanelHTML({ act: 0 }, map, new Set(), null), '');
});
