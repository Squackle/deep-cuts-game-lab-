import assert from 'node:assert/strict';
import test from 'node:test';
import game from '../autobattler/game-data.mjs';
import { BALANCE, COLORS, ECONOMY, TRAIT_TABLE, UNITS, baseStats, capFor, levelRow, shopOdds } from '../autobattler/roster.mjs';
import { cardSentence } from '../autobattler/cardtext.mjs';
import { simulate } from '../autobattler/simulate.mjs';
import { readFileSync } from 'node:fs';

const KEYWORDS = new Set(['flying', 'unblockable', 'lifelink', 'deathtouch', 'protection', 'vigilance', 'haste', 'first_strike']);
// Every ability kind simulate.mjs and the intent table understand.
const ABILITIES = new Set(['none', 'enter_ping', 'enter_stun', 'enter_shield', 'enter_heal', 'enter_drain', 'enter_buff', 'enter_haste', 'enter_slay', 'exalted', 'stun_fliers', 'attack_ping', 'on_death_ping', 'draw_attack', 'survive_once',
  // 2.7
  'grow', 'spawn_on_cast', 'tax', 'artifact_buff', 'gear_shield', 'counter', 'treasure_death', 'regrowth', 'foe_death_token', 'death_split']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

test('every creature in the roster is complete and well formed', () => {
  assert.match(game.rulesVersion, /^mana-legends-\d+\.\d+\.\d+/);
  assert.equal(UNITS.length, 51, 'roster size matches the 2.8 release and verify-roster.mjs');
  const ids = new Set();
  const names = new Set();
  const scry = new Set();
  for (const card of UNITS) {
    const where = card.id;
    assert.match(card.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, where);
    assert.ok(!ids.has(card.id) && !names.has(card.name) && !scry.has(card.scryfallId), 'duplicate ' + where);
    ids.add(card.id); names.add(card.name); scry.add(card.scryfallId);
    assert.match(card.scryfallId, UUID, where);
    assert.ok(Number.isInteger(card.cost) && card.cost >= 1 && card.cost <= 5, where + ' cost');
    assert.equal(card.cost, Math.min(5, Math.max(1, Math.round(card.manaValue))), where + ' cost follows mana value');
    assert.ok(Number.isInteger(card.power) && card.power >= 0 && Number.isInteger(card.toughness) && card.toughness >= 0 && card.toughness + (card.counters || 0) >= 1, where + ' stats');
    assert.ok((card.colors.length >= 1 || /^Artifact Creature/.test(card.typeLine)) && card.colors.every(color => COLORS.includes(color)) && new Set(card.colors).size === card.colors.length, where + ' colors');
    assert.ok(card.keywords.every(word => KEYWORDS.has(word)) && new Set(card.keywords).size === card.keywords.length, where + ' keywords');
    assert.ok(card.ability && ABILITIES.has(card.ability.kind), where + ' ability');
    // The card's text is written from its data, so a creature with no keywords and no ability still reads as something.
    assert.ok(String(cardSentence(card, 1)).trim().length > 0 && String(cardSentence(card, 3)).trim().length > 0, where + ' text');
    assert.ok(/\bCreature\b/.test(card.typeLine), where + ' type');
    assert.ok(card.art.startsWith('https://cards.scryfall.io/art_crop/') && card.art.includes(card.scryfallId), where + ' art url matches id');
    const stats = baseStats(card, 1);
    for (const star of [1, 2, 3]) {
      const s = baseStats(card, star);
      assert.ok(s.hp >= 1 && (card.id === 'ornithopter' ? s.atk === 0 : s.atk >= 1) && s.interval >= BALANCE.minInterval && s.interval <= BALANCE.maxInterval, where + ' star ' + star);
      assert.ok(s.hp >= stats.hp && s.atk >= stats.atk, where + ' stars never weaken a creature');
    }
    for (const key of ['amount', 'ticks', 'cooldown', 'onLeave']) {
      if (key in card.ability) assert.ok(Number.isFinite(card.ability[key]) && card.ability[key] >= 0, where + ' ability ' + key);
    }
  }
});

test('the economy tables are consistent', () => {
  assert.equal(BALANCE.starScale.length, 3);
  assert.ok(BALANCE.starScale.every((v, i, all) => v > 0 && (i === 0 || v > all[i - 1])));
  assert.ok(BALANCE.minInterval <= BALANCE.maxInterval && BALANCE.maxTicks > 0);
  for (const key of ['startBonus', 'incomeBase', 'incomePerRound', 'winBonus', 'startHealth', 'rerollCost', 'shopSize', 'benchSize', 'cols', 'rows']) assert.ok(Number.isInteger(ECONOMY[key]) && ECONOMY[key] >= 0, key);
  assert.ok(ECONOMY.rerollCost > 0 && ECONOMY.shopSize > 0 && ECONOMY.startHealth > 0);
  const levels = ECONOMY.levelUps;
  assert.equal(levels[0].xp, 0);
  assert.equal(levels[0].level, ECONOMY.startLevel);
  levels.forEach((row, i) => {
    if (i) { assert.ok(row.xp > levels[i - 1].xp && row.level === levels[i - 1].level + 1 && row.cap >= levels[i - 1].cap); }
    assert.ok(row.cap >= 1 && row.cap <= ECONOMY.cols * ECONOMY.rows);
    assert.equal(capFor(row.level), row.cap);
    assert.equal(levelRow(row.xp).level, row.level);
    const odds = shopOdds(row.level);
    assert.equal(odds.length, 5);
    assert.equal(odds.reduce((a, b) => a + b, 0), 100, 'shop odds for level ' + row.level + ' sum to 100');
    odds.forEach((chance, tier) => { if (chance > 0) assert.ok(UNITS.some(card => card.cost === tier + 1), 'tier ' + (tier + 1) + ' has creatures'); });
  });
  for (let cost = 1; cost <= 5; cost += 1) {
    const cards = UNITS.filter(card => card.cost === cost).length;
    assert.ok(cards >= 1, 'cost ' + cost + ' has creatures');
    assert.ok(ECONOMY.poolSize[String(cost)] >= 9 || cost >= 4, 'pool for cost ' + cost + ' can make a 3-star');
  }
  assert.ok(ECONOMY.roundsToWin >= 1);
});

test('trait thresholds are ascending and every color has a table', () => {
  for (const color of COLORS) {
    const table = TRAIT_TABLE[color];
    assert.ok(table && table.name && table.thresholds.length >= 1, color);
    table.thresholds.forEach((row, i) => {
      assert.ok(Number.isInteger(row.count) && row.count >= 2 && (!i || row.count > table.thresholds[i - 1].count), color + ' ' + i);
      assert.ok(typeof row.label === 'string' && row.label.length > 0);
    });
  }
});

test('every creature at every star level can fight without errors', () => {
  const foe = { round: 1, level: 7, units: [{ instanceId: 'foe', cardId: 'runeclaw-bear', star: 3, col: 0, row: 0 }] };
  for (const card of UNITS) {
    for (const star of [1, 2, 3]) {
      const result = simulate({ round: 1, level: 7, units: [{ instanceId: 'hero', cardId: card.id, star, col: 1, row: 0 }] }, foe, 12345);
      assert.ok(['A', 'B', 'draw'].includes(result.winner), card.id);
      assert.ok(result.events.every(event => !('amount' in event) || Number.isFinite(event.amount)), card.id + ' amounts are finite');
      assert.ok(result.ticks <= BALANCE.maxTicks + 1, card.id + ' ends');
    }
  }
});

test('every ability a creature uses is handled by the fight code', () => {
  // A creature whose ability kind simulate.mjs never reads would show text and do nothing.
  const source = readFileSync(new URL('../autobattler/simulate.mjs', import.meta.url), 'utf8');
  for (const kind of new Set(UNITS.map(card => card.ability.kind))) {
    if (kind !== 'none') assert.ok(source.includes("'" + kind + "'") || source.includes('.' + kind), kind + ' is read by simulate.mjs');
  }
});
