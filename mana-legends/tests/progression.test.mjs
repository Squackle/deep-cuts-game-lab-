import assert from 'node:assert/strict';
import test from 'node:test';
import { COMMANDERS } from '../autobattler/commanders.mjs';
import { BOSS_ROUND, buildOpponent, chooseCommander, fight, freshRun, nextRound, opponentPlan, restart } from '../autobattler/economy.mjs';
import { COMMANDER_GUIDE } from '../autobattler/guide.mjs';
import { fightInsights, fightStats, mvpOf } from '../autobattler/insights.mjs';
import {
  ACHIEVEMENTS, COMMANDER_UNLOCKS, COSMETICS, GATE, PROFILE_BACKUP_KEY, PROFILE_KEY, RARITIES, STARTERS, arenaOpen, commanderOwned, equip, freshProfile,
  gateRarity, grantUnlocks, markRevealed, masteryLevel, migrateProfile, noteFight, noteRun, openProfile, pullGate, settleRun, unlockProgress, validProfile, writeProfile,
} from '../autobattler/profile.mjs';
import { ECONOMY, UNITS, cardById } from '../autobattler/roster.mjs';
import { ROLE_IDS, roleOf, shopHints } from '../autobattler/roles.mjs';
import { SAVE_KEY, openSave, validSave } from '../autobattler/save.mjs';
import { reachOf, simulate } from '../autobattler/simulate.mjs';

function memory(entries = {}) {
  const map = new Map(Object.entries(entries));
  return { getItem: key => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: key => map.delete(key), map };
}

// A run with a commander and a board, ready to fight.
function readyRun(seed = 7, commander = 'edgar-markov') {
  let run = chooseCommander(freshRun(seed), commander).state;
  run.board = [
    { instanceId: 'u1', cardId: 'adanto-vanguard', star: 2, col: 1, row: 0 },
    { instanceId: 'u2', cardId: 'vampire-nighthawk', star: 2, col: 2, row: 0 },
  ];
  return run;
}

// ----- the expedition: exactly eight fights, round 8 is the boss -----
test('round 8 is the boss round and builds a stronger, starred board', () => {
  assert.equal(BOSS_ROUND, ECONOMY.roundsToWin);
  assert.equal(BOSS_ROUND, 8);
  // Board strength: mana spent, with a 2-star counted as three copies.
  const power = board => board.units.reduce((sum, unit) => sum + cardById(unit.cardId).cost * (unit.star === 2 ? 3 : 1), 0);
  let bossPower = 0, beforePower = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const boss = buildOpponent(seed, BOSS_ROUND);
    const before = buildOpponent(seed, BOSS_ROUND - 1);
    assert.equal(boss.boss, true);
    assert.ok(!before.boss);
    assert.ok(boss.units.filter(unit => unit.star >= 2).length >= Math.min(3, boss.units.length));
    bossPower += power(boss);
    beforePower += power(before);
  }
  assert.ok(bossPower > beforePower * 1.15, bossPower + ' vs ' + beforePower);
});

test('the AI opponent is deterministic for a seed and round', () => {
  assert.deepEqual(buildOpponent(99, 4), buildOpponent(99, 4));
  assert.deepEqual(opponentPlan(99, 4).commander, opponentPlan(99, 4).commander);
});

test('the AI builds coherent boards: melee in front, ranged behind, legal cells', () => {
  for (let round = 1; round <= BOSS_ROUND; round++) {
    for (const seed of [1, 2, 3, 40, 555]) {
      const board = buildOpponent(seed, round);
      const cells = new Set();
      for (const unit of board.units) {
        const key = unit.col + ':' + unit.row;
        assert.ok(!cells.has(key), 'one creature per cell');
        cells.add(key);
        assert.ok(unit.col >= 0 && unit.col < 6 && unit.row >= 0 && unit.row < 3);
      }
      const ranged = board.units.filter(unit => reachOf(cardById(unit.cardId)) > 1);
      const melee = board.units.filter(unit => reachOf(cardById(unit.cardId)) <= 1);
      if (ranged.length && melee.length) {
        const front = Math.min(...melee.map(unit => unit.row));
        assert.ok(ranged.every(unit => unit.row >= front), 'ranged creatures do not stand ahead of the front line');
      }
    }
  }
});

test('winning the round 8 fight is a victory; losing it ends the run', () => {
  let found = { victory: false, defeat: false };
  for (let seed = 1; seed < 60 && !(found.victory && found.defeat); seed++) {
    const run = readyRun(seed);
    run.round = BOSS_ROUND;
    run.opponent = buildOpponent(run.seed, BOSS_ROUND);
    const result = fight(run);
    assert.ok(result.ok);
    const next = result.state;
    assert.ok(next.phase === 'victory' || next.phase === 'defeat', 'round 8 always ends the expedition');
    assert.equal(next.endReason, next.phase === 'defeat' && next.health <= 0 ? 'life' : 'boss');
    found[next.phase] = true;
    assert.equal(next.record.path.length, 1);
  }
  assert.ok(found.defeat, 'some seeds lose the boss');
});

test('an early loss that leaves life moves on to the next round', () => {
  const run = readyRun(3);
  run.board = [{ instanceId: 'u1', cardId: 'llanowar-elves', star: 1, col: 1, row: 0 }];
  run.round = 3;
  run.opponent = buildOpponent(run.seed, 3);
  const after = fight(run).state;
  if (after.lastResult.winner !== 'A') {
    assert.equal(after.phase, 'resolve');
    assert.equal(after.record.losses, 1);
    assert.equal(after.record.path, 'L');
    const next = nextRound(after).state;
    assert.equal(next.round, 4);
    assert.equal(next.phase, 'shop');
  }
});

test('a practice restart stays practice and keeps preferences', () => {
  const old = freshRun(5);
  old.mode = 'practice';
  old.settings = { sound: true, motion: true, volume: 20, speed: 3, music: 10, effects: 'low', quality: 'low' };
  const next = restart(old, 6);
  assert.equal(next.mode, 'practice');
  assert.deepEqual(next.settings, { sound: true, motion: true, volume: 20, speed: 3, quality: 'low', music: 10, effects: 'low' });
  assert.equal(restart(old, 6, 'expedition').mode, 'expedition');
  assert.ok(validSave(next));
});

test('a 2.1 save past round 8 is carried forward as a finished run', () => {
  const run = readyRun(11);
  const old = { ...run, version: 'mana-legends-2.1.0-commanders', round: 9, phase: 'shop' };
  delete old.record; delete old.endReason; delete old.mode;
  const storage = memory({ [SAVE_KEY]: JSON.stringify(old) });
  const opened = openSave(storage, () => 1);
  assert.equal(opened.phase, 'defeat');
  assert.equal(opened.endReason, 'boss');
  assert.deepEqual(opened.record, { wins: 0, losses: 0, path: '' });
  assert.equal(opened.mode, 'expedition');
});

test('a save with a malformed fight path is rejected', () => {
  const run = freshRun(4);
  assert.ok(validSave(run));
  assert.ok(!validSave({ ...run, record: { wins: 0, losses: 0, path: 'WXL' } }));
});

// ----- roles and shop hints -----
test('every creature has a known role', () => {
  for (const card of UNITS) assert.ok(ROLE_IDS.includes(roleOf(card).id), card.id);
  assert.equal(roleOf(cardById('adanto-vanguard')).id, 'tank');
  assert.equal(roleOf(cardById('serra-angel')).id, 'flier');
});

test('shop hints call out merges and pairs, never role advice', () => {
  const run = freshRun(2);
  run.bench = [{ instanceId: 'a', cardId: 'goblin-guide', star: 1 }, { instanceId: 'b', cardId: 'goblin-guide', star: 1 }];
  const ids = shopHints(run, cardById('goblin-guide')).map(hint => hint.id);
  assert.equal(ids[0], 'merge');
  run.bench = [{ instanceId: 'a', cardId: 'goblin-guide', star: 1 }];
  assert.equal(shopHints(run, cardById('goblin-guide'))[0].id, 'pair');
  run.bench = [];
  assert.ok(shopHints(run, cardById('adanto-vanguard')).every(hint => !['front', 'ranged', 'swap'].includes(hint.id)));
});

test('commander guides cover all six commanders with real cards', () => {
  assert.equal(COMMANDERS.length, 6);
  for (const commander of COMMANDERS) {
    const guide = COMMANDER_GUIDE[commander.id];
    assert.ok(guide, commander.id);
    assert.ok(guide.difficulty >= 1 && guide.difficulty <= 3);
    for (const id of [...guide.recommended, ...guide.team]) assert.ok(cardById(id));
  }
});

// ----- insights come from real fight events -----
test('fight insights total the damage the events record', () => {
  const run = readyRun(21);
  run.opponent = buildOpponent(run.seed, 2);
  const result = fight(run).state.lastResult;
  const stats = fightStats(result);
  const fromEvents = result.events.filter(event => event.kind === 'damage' && event.side === 'B' && event.via !== 'commander')
    .reduce((sum, event) => sum + (event.amount || 0), 0);
  const fromStats = Object.values(stats.units).filter(unit => unit.side === 'A').reduce((sum, unit) => sum + unit.damage, 0);
  assert.equal(fromStats, fromEvents);
  const insights = fightInsights(result, 'A');
  assert.ok(insights.lines.length <= 4);
  const mvp = mvpOf(stats, 'A');
  if (mvp) assert.equal(insights.mvp.instanceId, mvp.instanceId);
});

test('fight lines state what happened and never tell the player what to do', () => {
  for (const seed of [3, 21, 44, 71, 90]) {
    for (const round of [1, 4, 9]) {
      const run = readyRun(seed);
      run.opponent = buildOpponent(run.seed, round);
      const { lines } = fightInsights(fight(run).state.lastResult, 'A');
      for (const line of lines) {
        const text = typeof line === 'string' ? line : line.text;
        assert.doesNotMatch(text, /can stop|Merging|should|\btry\b|Swap|Add a|Consider/i, text);
      }
    }
  }
});

// ----- the profile -----
test('a corrupt profile falls back to its backup and keeps the damaged copy', () => {
  const storage = memory();
  const first = openProfile(storage, 3);
  const second = writeProfile(storage, { ...first, shards: 50 });
  writeProfile(storage, { ...second, shards: 70 });
  assert.equal(JSON.parse(storage.getItem(PROFILE_BACKUP_KEY)).shards, 50);
  storage.setItem(PROFILE_KEY, '{"version":2,"xp":"lots"');
  const opened = openProfile(storage, 3);
  assert.equal(opened.shards, 50);
  assert.equal(storage.getItem(PROFILE_KEY + '-damaged'), '{"version":2,"xp":"lots"');
});

test('a profile with missing fields is filled in, a wrong version starts fresh', () => {
  const partial = freshProfile(9);
  delete partial.stats.bestRecord;
  delete partial.gate;
  const storage = memory({ [PROFILE_KEY]: JSON.stringify(partial) });
  const opened = openProfile(storage, 9);
  assert.ok(validProfile(opened));
  assert.equal(opened.stats.bestRecord, 0);
  const future = memory({ [PROFILE_KEY]: JSON.stringify({ ...freshProfile(9), version: 99, shards: 500 }) });
  assert.equal(openProfile(future, 9).shards, 0);
});

test('fight and run rewards are paid once, even after a reload', () => {
  const run = readyRun(31);
  run.opponent = buildOpponent(run.seed, 1);
  const after = fight(run).state;
  const once = noteFight(freshProfile(1), after, 1);
  const twice = noteFight(once.profile, after, 2);
  assert.equal(twice.profile, once.profile);
  assert.equal(once.profile.stats.fights, 1);
  const ended = { ...after, phase: 'victory', record: { wins: 8, losses: 0, path: 'WWWWWWWW' }, health: 40 };
  const settled = settleRun(once.profile, ended, 3);
  assert.equal(settled.shards, 10 + 8 * 8 + 40);
  assert.ok(settled.gained.some(entry => entry.id === 'flawless'));
  assert.ok(Number.isFinite(settled.profile.mastery[ended.commander]));
  const again = settleRun(settled.profile, ended, 4);
  assert.equal(again.shards, 0);
  assert.equal(again.profile.shards, settled.profile.shards);
});

test('board achievements unlock once with their shards', () => {
  const run = freshRun(1);
  run.bench = [{ instanceId: 'a', cardId: 'goblin-guide', star: 2 }];
  const first = noteRun(freshProfile(1), run, 5);
  assert.deepEqual(first.gained.map(entry => entry.id), ['two-star']);
  assert.equal(first.profile.shards, ACHIEVEMENTS.find(entry => entry.id === 'two-star').shards);
  assert.equal(noteRun(first.profile, run, 6).gained.length, 0);
});

// ----- the Planar Gate: earned shards only, published odds, no rerolls -----
test('gate odds add up to 100 and every rarity has items', () => {
  assert.equal(Object.values(GATE.odds).reduce((sum, value) => sum + value, 0), 100);
  assert.deepEqual(Object.keys(GATE.odds).sort(), [...RARITIES].sort());
  for (const rarity of ['common', 'rare', 'mythic']) assert.ok(COSMETICS.some(item => item.rarity === rarity));
});

test('gate rarity follows the published table, and pity only upgrades a common', () => {
  assert.equal(gateRarity(0, 0), 'legendary');
  assert.equal(gateRarity(2.99, 0), 'legendary');
  assert.equal(gateRarity(3, 0), 'mythic');
  assert.equal(gateRarity(9.99, 0), 'mythic');
  assert.equal(gateRarity(10, 0), 'rare');
  assert.equal(gateRarity(35.99, 0), 'rare');
  assert.equal(gateRarity(36, 0), 'common');
  assert.equal(gateRarity(99.9, GATE.pity - 1), 'rare');
  assert.equal(gateRarity(1, GATE.pity - 1), 'legendary');
  assert.equal(gateRarity(5, GATE.pity - 1), 'mythic');
});

test('pulling needs earned shards, is deterministic, and never goes ten commons in a row', () => {
  assert.equal(pullGate(freshProfile(1)).ok, false);
  let profile = { ...freshProfile(77), shards: GATE.cost * 60 };
  const replay = pullGate(profile);
  assert.deepEqual(pullGate(profile).item, replay.item, 'the same profile state gives the same pull');
  let commons = 0;
  let longest = 0;
  for (let i = 0; i < 60; i++) {
    const pulled = pullGate(profile);
    assert.ok(pulled.ok);
    profile = pulled.profile;
    commons = pulled.item.rarity === 'common' ? commons + 1 : 0;
    longest = Math.max(longest, commons);
    if (pulled.duplicate) assert.equal(pulled.refund, GATE.refund[pulled.item.rarity]);
  }
  assert.ok(longest < GATE.pity);
  assert.ok(validProfile(profile));
  assert.equal(profile.gate.pulls, 60);
});

test('rarity frequencies over many profiles stay close to the table', () => {
  const counts = { common: 0, rare: 0, mythic: 0, legendary: 0 };
  for (let seed = 1; seed <= 4000; seed++) {
    const pulled = pullGate({ ...freshProfile(seed), shards: GATE.cost });
    counts[pulled.rolled] += 1;
    assert.equal(pulled.item.rarity, pulled.rolled);
  }
  for (const rarity of RARITIES) assert.ok(Math.abs(counts[rarity] / 4000 - GATE.odds[rarity] / 100) < .03, JSON.stringify(counts));
});

test('a legendary pull unlocks a commander you lack, or becomes a mythic once all are open', () => {
  let found = null;
  for (let seed = 1; seed < 3000 && !found; seed++) {
    const profile = { ...freshProfile(seed), shards: GATE.cost };
    const pulled = pullGate(profile);
    if (pulled.rolled === 'legendary') found = { profile, pulled };
  }
  assert.ok(found, 'some seed rolls a legendary');
  const { profile, pulled } = found;
  assert.equal(pulled.item.kind, 'commander');
  assert.ok(!STARTERS.includes(pulled.item.commander));
  assert.ok(commanderOwned(pulled.profile, pulled.item.commander));
  assert.ok(!pulled.profile.heroes.fresh.includes(pulled.item.commander), 'the gate reveals it itself');
  assert.ok(validProfile(pulled.profile));
  const everyone = { ...profile, heroes: { owned: Object.keys(COMMANDER_UNLOCKS), fresh: [] } };
  const again = pullGate(everyone);
  assert.equal(again.rolled, 'mythic');
  assert.equal(again.item.rarity, 'mythic');
});

// ----- commanders to unlock -----
test('three starters are open; the rest unlock by level, quest and boss', () => {
  const fresh = freshProfile(4);
  assert.deepEqual(fresh.heroes.owned, STARTERS);
  for (const id of Object.keys(COMMANDER_UNLOCKS)) assert.equal(commanderOwned(fresh, id), STARTERS.includes(id), id);
  assert.equal(new Set(Object.values(COMMANDER_UNLOCKS).map(rule => rule.method)).size, 4, 'starter, level, quest and boss');
  // Legend road: player level 4 opens Niv-Mizzet.
  assert.deepEqual(unlockProgress(fresh, 'niv-mizzet'), { have: 1, need: 4, text: 'Reach player level 4' });
  const levelled = grantUnlocks({ ...fresh, xp: 600 });
  assert.deepEqual(levelled.opened, ['niv-mizzet']);
  assert.deepEqual(levelled.profile.heroes.fresh, ['niv-mizzet']);
  assert.deepEqual(markRevealed(levelled.profile, 'niv-mizzet').heroes.fresh, []);
  assert.equal(grantUnlocks(levelled.profile).opened.length, 0, 'only once');
  // Quest: ten fights won.
  assert.equal(unlockProgress({ ...fresh, stats: { ...fresh.stats, wins: 7 } }, 'rafiq').have, 7);
  assert.deepEqual(grantUnlocks({ ...fresh, stats: { ...fresh.stats, wins: 10 } }).opened, ['rafiq']);
  // Boss bounty: winning round 8 opens Korvold, through the fight reward itself.
  const won = { ...readyRun(31), round: BOSS_ROUND, lastResult: { winner: 'A', events: [] } };
  const noted = noteFight(fresh, won, 1);
  assert.ok(noted.opened.includes('korvold'));
  assert.ok(commanderOwned(noted.profile, 'korvold'));
});

test('a version 1 profile keeps the commanders it played and opens earned ones', () => {
  const base = freshProfile(6);
  const v1 = { ...base, version: 1, xp: 0, mastery: { ...base.mastery, rafiq: 24 }, wonWith: ['korvold'] };
  delete v1.heroes;
  const storage = memory({ [PROFILE_KEY]: JSON.stringify(v1) });
  const opened = openProfile(storage, 6);
  assert.equal(opened.version, 2);
  assert.ok(validProfile(opened));
  assert.ok(commanderOwned(opened, 'rafiq') && commanderOwned(opened, 'korvold'));
  assert.ok(!commanderOwned(opened, 'niv-mizzet'));
  assert.deepEqual(opened.heroes.fresh, [], 'played commanders need no reveal');
  const earned = migrateProfile({ ...v1, xp: 900 }, 6);
  assert.deepEqual(earned.heroes.fresh, ['niv-mizzet']);
  assert.equal(migrateProfile({ ...v1, version: 0 }, 6), null);
});

test('cosmetics cannot be equipped before they are owned or unlocked', () => {
  const profile = freshProfile(1);
  assert.equal(equip(profile, { rim: 'rim-jade' }).cosmetics.rim, null);
  assert.equal(equip(profile, { arena: 'zendikar' }).cosmetics.arena, 'dominaria');
  assert.ok(!arenaOpen(profile, 'innistrad'));
  const owned = { ...profile, cosmetics: { ...profile.cosmetics, owned: ['rim-jade', 'arena-zendikar'] } };
  assert.equal(equip(owned, { rim: 'rim-jade' }).cosmetics.rim, 'rim-jade');
  assert.equal(equip(owned, { arena: 'zendikar' }).cosmetics.arena, 'zendikar');
});

test('cosmetics never reach the fight simulation', () => {
  const run = readyRun(41);
  run.opponent = buildOpponent(run.seed, 2);
  const plain = fight(structuredClone(run)).state.lastResult;
  const dressed = structuredClone(run);
  dressed.board = dressed.board.map(unit => ({ ...unit, rim: '#ff7ae0' }));
  assert.deepEqual(fight(dressed).state.lastResult.events, plain.events);
  assert.equal(typeof simulate, 'function');
});

test('mastery levels rise with fights', () => {
  assert.equal(masteryLevel(0).level, 1);
  assert.ok(masteryLevel(5000).level >= 5);
});

test('board colors come from the gate, equip only when owned, and survive a reload', () => {
  const boards = COSMETICS.filter(item => item.kind === 'board');
  assert.ok(boards.length >= 5);
  for (const rarity of ['common', 'rare', 'mythic']) assert.ok(boards.some(item => item.rarity === rarity), rarity + ' board');
  for (const item of boards) assert.ok(item.colors.length === 2 && /^#[0-9a-f]{6}$/i.test(item.accent));
  const fresh = freshProfile(4);
  assert.equal(fresh.cosmetics.board, null);
  assert.equal(equip(fresh, { board: 'board-ember' }).cosmetics.board, null, 'not owned yet');
  const owned = { ...fresh, cosmetics: { ...fresh.cosmetics, owned: ['board-ember'] } };
  const worn = equip(owned, { board: 'board-ember' });
  assert.equal(worn.cosmetics.board, 'board-ember');
  assert.equal(validProfile(worn), true);
  assert.equal(equip(worn, { board: null }).cosmetics.board, null);
  assert.equal(validProfile({ ...worn, cosmetics: { ...worn.cosmetics, owned: [] } }), false, 'wearing a board you do not own');
  assert.equal(validProfile({ ...worn, cosmetics: { ...worn.cosmetics, board: 'board-nope' } }), false);
  // A 2.8 profile saved before board colors existed is still valid.
  const older = structuredClone(fresh);
  delete older.cosmetics.board;
  assert.equal(validProfile(older), true);
});
