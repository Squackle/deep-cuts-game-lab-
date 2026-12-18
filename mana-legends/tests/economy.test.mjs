import assert from 'node:assert/strict';
import test from 'node:test';
import { SHOP_COPY_CAP, buy, buyXp, fight, freshRun, incomePreview, nextRound, rollShop, toggleLock } from '../autobattler/economy.mjs';
import { ECONOMY, MAX_LEVEL, RULES_VERSION, capFor, incomeFor, interestFor, xpProgress } from '../autobattler/roster.mjs';
import { SAVE_KEY, openSave, validSave } from '../autobattler/save.mjs';
import { simulate } from '../autobattler/simulate.mjs';
import { damageReport, shortcutFor } from '../autobattler/view.mjs';

function memory(entries = {}) {
  const map = new Map(Object.entries(entries));
  return { getItem: key => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), map };
}

test('leveling up spends mana for XP and raises the board cap', () => {
  const run = freshRun(9);
  run.mana = 9;
  assert.equal(run.level, 2);
  const once = buyXp(run);
  assert.equal(once.ok, true);
  assert.equal(once.state.mana, 9 - ECONOMY.xpBuyCost);
  assert.equal(once.state.xp, ECONOMY.xpBuyAmount);
  assert.equal(once.state.level, 3);
  assert.equal(capFor(once.state.level), 4);
  assert.match(once.notice, /Level 3/);
  assert.equal(run.mana, 9, 'the old state is untouched');
  const poor = buyXp({ ...once.state, mana: ECONOMY.xpBuyCost - 1 });
  assert.equal(poor.ok, false);
  assert.match(poor.error, /costs/);
  const top = buyXp({ ...run, xp: 999, level: MAX_LEVEL, mana: 50 });
  assert.equal(top.ok, false);
  assert.equal(xpProgress(999), null);
  assert.deepEqual(xpProgress(4), { have: 2, need: 4, level: 3 });
  assert.equal(buyXp({ ...run, phase: 'resolve' }).ok, false);
});

test('interest pays one mana per ten held, up to the cap', () => {
  assert.equal(interestFor(0), 0);
  assert.equal(interestFor(9), 0);
  assert.equal(interestFor(10), 1);
  assert.equal(interestFor(19), 1);
  assert.equal(interestFor(20), ECONOMY.interestMax);
  assert.equal(interestFor(80), ECONOMY.interestMax);
  const run = freshRun(4);
  run.mana = 21;
  run.plane = null;
  assert.deepEqual(incomePreview(run, true), { base: incomeFor(2), win: ECONOMY.winBonus, interest: 2, treasure: 0, loot: 0, relics: 0,
    plane: 0, elite: 0, bargain: 0, bargainName: null, streak: 0, streakKind: null, streakLength: 0, total: incomeFor(2) + ECONOMY.winBonus + 2 });
});

test('the next round adds interest on banked mana and names each part', () => {
  const run = freshRun(12);
  run.mana = 15;
  run.board = [{ instanceId: 'u1', cardId: 'baneslayer-angel', star: 3, col: 0, row: 0 }];
  run.opponent = { round: 1, level: 2, units: [{ instanceId: 'e', cardId: 'typhoid-rats', star: 1, col: 0, row: 0 }], traits: [] };
  const won = fight(run);
  assert.equal(won.state.lastResult.winner, 'A');
  const next = nextRound(won.state);
  assert.equal(next.state.mana, 15 + incomeFor(2) + ECONOMY.winBonus + 1);
  assert.match(next.notice, /1 interest/);
});

test('a locked shop carries into the next round, then unlocks', () => {
  const run = freshRun(33);
  run.board = [{ instanceId: 'u1', cardId: 'baneslayer-angel', star: 3, col: 0, row: 0 }];
  run.opponent = { round: 1, level: 2, units: [{ instanceId: 'e', cardId: 'typhoid-rats', star: 1, col: 0, row: 0 }], traits: [] };
  const locked = toggleLock(run);
  assert.equal(locked.state.shopLocked, true);
  const kept = nextRound(fight(locked.state).state);
  assert.deepEqual(kept.state.shop, run.shop);
  assert.equal(kept.state.shopLocked, false);
  assert.match(kept.notice, /Shop kept/);
  const unlocked = nextRound(fight(run).state);
  assert.notDeepEqual(unlocked.state.shop, run.shop);
  assert.equal(toggleLock(locked.state).state.shopLocked, false);
});

test('a locked shop with every offer bought rolls a fresh one', () => {
  let run = freshRun(34);
  run.mana = 50;
  run.board = [{ instanceId: 'u0', cardId: 'baneslayer-angel', star: 3, col: 0, row: 0 }];
  run.opponent = { round: 1, level: 2, units: [{ instanceId: 'e', cardId: 'typhoid-rats', star: 1, col: 0, row: 0 }], traits: [] };
  for (let i = 0; i < ECONOMY.shopSize; i++) run = buy(run, i).state;
  run = toggleLock(run).state;
  const next = nextRound(fight(run).state).state;
  assert.ok(next.shop.some(offer => !offer.sold));
});

test('a 1.2.0 save upgrades to the economy rules without losing the run', () => {
  const old = freshRun(77);
  old.version = 'mana-legends-1.2.0-balance';
  delete old.shopLocked;
  old.round = 4;
  old.mana = 13;
  const storage = memory({ [SAVE_KEY]: JSON.stringify(old) });
  const loaded = openSave(storage);
  assert.equal(loaded.version, RULES_VERSION);
  assert.equal(loaded.round, 4);
  assert.equal(loaded.mana, 13);
  assert.equal(loaded.shopLocked, false);
  assert.equal(validSave({ ...loaded, shopLocked: 'yes' }), false);
});

test('the damage report credits the attacking side', () => {
  const a = { round: 2, level: 2, units: [{ instanceId: 'x', cardId: 'goblin-guide', star: 1, col: 0, row: 0 }] };
  const b = { round: 2, level: 2, units: [{ instanceId: 'x', cardId: 'runeclaw-bear', star: 1, col: 0, row: 0 }] };
  const result = simulate(a, b, 5);
  const report = damageReport(result);
  assert.ok(report.length >= 1);
  const dealt = side => result.events.filter(event => event.kind === 'damage' && event.side !== side).reduce((sum, event) => sum + event.amount, 0);
  for (const side of ['A', 'B']) {
    assert.equal(report.filter(row => row.side === side).reduce((sum, row) => sum + row.damage, 0), dealt(side));
  }
  assert.ok(report.every((row, i) => i === 0 || report[i - 1].damage >= row.damage));
  assert.deepEqual(damageReport(null), []);
});

test('shortcuts ignore typing and modifier keys', () => {
  assert.equal(shortcutFor({ key: 'd', target: { tagName: 'BUTTON' } }), 'reroll');
  assert.equal(shortcutFor({ key: 'F', target: { tagName: 'MAIN' } }), 'level');
  assert.equal(shortcutFor({ key: ' ', target: {} }), 'fight');
  assert.equal(shortcutFor({ key: 'Escape', target: {} }), 'clear');
  assert.equal(shortcutFor({ key: 'd', target: { tagName: 'INPUT' } }), null);
  assert.equal(shortcutFor({ key: 'd', ctrlKey: true, target: {} }), null);
  assert.equal(shortcutFor({ key: 'q', target: {} }), null);
});

test('a shop roll never shows more than 2 copies of one creature, and stays seeded', () => {
  assert.equal(SHOP_COPY_CAP, 2);
  let pairs = 0;
  for (let seed = 1; seed <= 400; seed++) {
    for (const level of [1, 4, 7]) {
      const run = freshRun(seed * 7919);
      run.level = level;
      run.round = 3;
      // Holding a creature makes it 3x as likely in every slot: the case that used to triple up.
      run.bench = [{ instanceId: 'h1', cardId: run.shop.find(offer => offer.cardId).cardId, star: 1 }];
      for (let roll = 1; roll <= 4; roll++) {
        run.shopRolls = roll;
        const twin = structuredClone(run);
        rollShop(run);
        rollShop(twin);
        assert.deepEqual(run.shop, twin.shop);
        const counts = {};
        for (const offer of run.shop) if (offer.cardId) counts[offer.cardId] = (counts[offer.cardId] || 0) + 1;
        const most = Math.max(...Object.values(counts));
        assert.ok(most <= SHOP_COPY_CAP, 'seed ' + seed + ' shows ' + most + ' copies');
        if (most === 2) pairs += 1;
        for (const [id, count] of Object.entries(run.pool)) assert.ok(count >= 0, id);
      }
    }
  }
  // Pairs still happen, so one roll can still make a 2-star.
  assert.ok(pairs > 400, 'pairs ' + pairs);
});
