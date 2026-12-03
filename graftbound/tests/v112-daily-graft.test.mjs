// v1.12 Daily Graft: a date-seeded daily run with one shared twist and one gifted real card.
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { TWISTS, DAILY_GIFTS, dailySetup, dailyDate, prevDate, runMods } from '../src/engine/mods.js';
import { newRun, runStats, enterNode, graftCapacity, recoveryOf, RECOVERY } from '../src/engine/run.js';
import { availableNodes } from '../src/engine/campaign.js';
import { resolveCard } from '../src/cards/catalog.js';
import { newMeta, recordDaily, liveStreak, evaluateAchievements } from '../src/engine/progression.js';
import { startRanked } from '../src/engine/ranked.js';
import { GAME } from '../src/config.js';

test('the daily is deterministic from the UTC date and changes day to day', () => {
  assert.deepEqual(dailySetup('2026-12-03'), dailySetup('2026-12-03'));
  assert.equal(dailyDate(Date.parse('2026-12-03T23:59:59Z')), '2026-12-03');
  assert.equal(prevDate('2026-12-01'), '2026-11-30');
  const days = Array.from({ length: 14 }, (_, i) => dailySetup(dailyDate(Date.parse('2026-12-01T00:00:00Z') + i * 86400000)));
  for (let i = 1; i < days.length; i++) {
    assert.notEqual(days[i].seed, days[i - 1].seed);
    assert.notEqual(days[i].twist, days[i - 1].twist, 'twist rotates daily');
    assert.notEqual(days[i].gift, days[i - 1].gift, 'gift rotates daily');
  }
  assert.equal(new Set(days.map(d => d.twist)).size, Object.keys(TWISTS).length, 'every twist appears within two weeks');
  assert.throws(() => dailySetup('nope'));
});

test('every daily gift is a real, giftable pool card (spell or gear)', () => {
  for (const id of DAILY_GIFTS) {
    const c = resolveCard(id); assert.ok(c && c.reference, id);
    assert.ok(['spell', 'equipment'].includes(c.kind), id + ' is ' + c?.kind);
  }
});

test('a daily run carries its date, twist and gift; normal and ranked runs carry no modifiers', () => {
  const d = { date: '2026-12-03', seed: 99, twist: 'wideSeams', gift: 'mtg:shock' };
  const run = newRun({ seed: d.seed, daily: d });
  assert.deepEqual(run.daily, { date: '2026-12-03' });
  assert.equal(run.twist, 'wideSeams'); assert.equal(run.gift, 'mtg:shock');
  assert.ok(run.spellbook.some(e => e.id === 'mtg:shock'));
  assert.equal(graftCapacity(run), 5);
  const gear = newRun({ seed: 5, daily: { ...d, gift: 'mtg:bonesplitter', twist: 'mending' } });
  assert.ok(gear.equipmentInventory.includes('mtg:bonesplitter'));
  assert.equal(recoveryOf(gear), 0.75);
  const plain = newRun({ seed: 5 });
  assert.equal(plain.daily, undefined); assert.equal(plain.twist, undefined);
  assert.equal(graftCapacity(plain), 4); assert.equal(recoveryOf(plain), RECOVERY);
  assert.deepEqual(runMods(plain), runMods(startRanked()));
  assert.equal(JSON.stringify(Object.keys(startRanked())).includes('twist'), false);
});

test('twists change the real numbers: glass ink, restless world, thick hides', () => {
  const base = newRun({ seed: 7 });
  const glass = newRun({ seed: 7, daily: { date: '2026-12-03', twist: 'glassInk' } });
  assert.equal(runStats(glass).power, runStats(base).power + 1);
  assert.equal(runStats(glass).maxHealth, runStats(base).maxHealth - 2);
  assert.equal(glass.hp, runStats(glass).maxHealth);
  const restless = newRun({ seed: 7, daily: { date: '2026-12-03', twist: 'restless' } });
  assert.equal(restless.worldThreat.level, base.worldThreat.level + 1);
  const go = run => { enterNode(run, availableNodes(run.map, run.current)[0].id); return run.battle.units.filter(u => u.side === 'enemy'); };
  const a = go(newRun({ seed: 11 })), b = go(newRun({ seed: 11, daily: { date: '2026-12-03', twist: 'thickHide' } }));
  assert.equal(a.length, b.length);
  a.forEach((u, i) => { assert.equal(b[i].maxHp, u.maxHp + 1); assert.equal(b[i].hp, u.hp + 1); assert.equal(b[i].power, u.power); });
});

test('daily book: first finish sets the result and streak; replays only raise the best score', () => {
  const meta = newMeta();
  let r = recordDaily(meta, { date: '2026-12-01', prev: '2026-11-30', won: false, act: 1, score: 400 });
  assert.equal(r.first, true); assert.equal(r.streak, 1);
  r = recordDaily(meta, { date: '2026-12-01', prev: '2026-11-30', won: true, act: 2, score: 900 });
  assert.equal(r.first, false); assert.equal(meta.daily.days['2026-12-01'].won, false); assert.equal(meta.daily.days['2026-12-01'].best, 900);
  r = recordDaily(meta, { date: '2026-12-02', prev: '2026-12-01', won: true, act: 2, score: 1200 });
  assert.equal(r.streak, 2);
  r = recordDaily(meta, { date: '2026-12-03', prev: '2026-12-02', won: false, act: 0, score: 10 });
  assert.equal(r.streak, 3); assert.equal(meta.daily.bestStreak, 3);
  assert.equal(liveStreak(meta, '2026-12-04', '2026-12-03'), 3);
  assert.equal(liveStreak(meta, '2026-12-05', '2026-12-04'), 0, 'a missed day breaks the shown streak');
  r = recordDaily(meta, { date: '2026-12-05', prev: '2026-12-04', won: false, act: 0, score: 10 });
  assert.equal(r.streak, 1);
  const got = evaluateAchievements(newMeta(), { event: 'dailyDone', won: true, streak: 3 }).map(a => a.id);
  assert.deepEqual(got.sort(), ['daily_first', 'daily_streak3', 'daily_win']);
});

test('version is current', () => { assert.match(GAME.version, /^1\.1[2-9]\./); });
