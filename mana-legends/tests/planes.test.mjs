import assert from 'node:assert/strict';
import test from 'node:test';
import { buildOpponent, buy, buyXp, chooseCommander, fight, freshRun, incomePreview, levelCost, nextRound, reroll, rerollCost, restart, runBoard, toBoard } from '../autobattler/economy.mjs';
import { PLANES, isPlane, minLevelCost, minRerollCost, planeById, planeFor, planeLabel, planeRivalStars, planeStats } from '../autobattler/planes.mjs';
import { validateBoard, verifyFight } from '../autobattler/online.mjs';
import { ECONOMY, cardById, incomeFor } from '../autobattler/roster.mjs';
import { SAVE_KEY, openSave, validSave, writeSave } from '../autobattler/save.mjs';
import { simulate } from '../autobattler/simulate.mjs';

function memory(entries = {}) {
  const map = new Map(Object.entries(entries));
  return { getItem: key => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), map };
}
const unit = (i, cardId, star = 1, extra = {}) => ({ instanceId: 'u' + i, cardId, star, col: i % 6, row: Math.floor(i / 6), ...extra });
const board = (cards, commander, extra = {}) => ({ round: 3, level: 4, units: cards.map((id, i) => unit(i, id)), traits: [], commander, ...extra });
// A run on a chosen plane, with its round 1 rival rebuilt for that plane.
function runOn(plane, seed = 7) {
  const run = freshRun(seed);
  run.plane = plane;
  run.opponent = buildOpponent(run.seed, run.round, run.mode, plane, run.lineup);
  return run;
}

test('six planes, each with a name, a title, a one-line rule and one twist', () => {
  assert.equal(PLANES.length, 6);
  const twists = ['reroll', 'levelCost', 'income', 'revive', 'devotion', 'bossLife'];
  for (const plane of PLANES) {
    assert.ok(plane.name && plane.title && plane.icon, plane.id);
    assert.ok(plane.rule.length > 10 && plane.rule.length < 110 && !plane.rule.includes('\n'), plane.id + ' rule is one line');
    assert.equal(twists.filter(key => plane[key] !== undefined).length, 1, plane.id + ' bends one rule');
    assert.equal(planeById(plane.id), plane);
    assert.equal(planeLabel(plane.id), plane.name + ' · ' + plane.title);
  }
  assert.equal(new Set(PLANES.map(plane => plane.id)).size, 6);
  assert.equal(isPlane('phyrexia'), false);
  assert.equal(planeById(undefined), null);
  assert.equal(planeLabel(null), '');
});

test('the plane comes from the seed: same seed, same plane, and every plane turns up', () => {
  const seen = new Map();
  for (let seed = 1; seed <= 600; seed += 1) {
    const id = planeFor(seed);
    assert.equal(planeFor(seed), id);
    assert.ok(isPlane(id));
    seen.set(id, (seen.get(id) || 0) + 1);
  }
  assert.equal(seen.size, PLANES.length);
  for (const count of seen.values()) assert.ok(count > 60, 'each plane is common');
  assert.equal(freshRun(42).plane, planeFor(42));
  // Rolling the plane draws from its own stream: shops and rivals are what they were before planes.
  const run = freshRun(42);
  const plain = runOn(null, 42);
  assert.deepEqual(run.shop, plain.shop);
  assert.deepEqual(run.opponent.units, plain.opponent.units);
});

test('a new run, a restart and the rival all carry the plane; the boards do too', () => {
  const run = chooseCommander(freshRun(19), 'atraxa').state;
  assert.equal(run.opponent.plane, run.plane);
  const next = restart(run, 9);
  assert.equal(next.plane, planeFor(9));
  run.board = [{ instanceId: 'u1', cardId: 'goblin-guide', star: 1, col: 2, row: 0 }];
  assert.equal(runBoard(run).plane, run.plane);
  assert.equal(toBoard(run.board, 1, 2, 'atraxa', [], 'nowhere').plane, undefined, 'an unknown plane is dropped');
  assert.equal(toBoard(run.board, 1, 2, 'atraxa').plane, undefined);
  assert.equal(buildOpponent(19, 3).plane, undefined, 'a rival without a plane has none');
});

test('Ravnica rerolls for 1 and Kamigawa levels up for 3; other planes keep the prices', () => {
  const ravnica = runOn('ravnica');
  ravnica.mana = 5;
  assert.equal(rerollCost(ravnica), 1);
  assert.equal(reroll(ravnica).state.mana, 4);
  const kamigawa = runOn('kamigawa');
  kamigawa.mana = 5;
  assert.equal(levelCost(kamigawa), 3);
  const leveled = buyXp(kamigawa);
  assert.equal(leveled.state.mana, 2);
  assert.equal(leveled.state.xp, ECONOMY.xpBuyAmount);
  assert.equal(buyXp({ ...kamigawa, mana: 2 }).error, 'Leveling up costs 3 mana.');
  for (const plain of [runOn(null), runOn('theros')]) {
    assert.equal(rerollCost(plain), ECONOMY.rerollCost);
    assert.equal(levelCost(plain), ECONOMY.xpBuyCost);
  }
  assert.equal(minRerollCost(ECONOMY.rerollCost), 1);
  assert.equal(minLevelCost(ECONOMY.xpBuyCost), 3);
});

test('Zendikar pays +1 mana a round, names it, and gives its rivals a bigger budget', () => {
  const run = runOn('zendikar');
  run.board = [{ instanceId: 'u1', cardId: 'baneslayer-angel', star: 3, col: 2, row: 0 }];
  run.mana = 0;
  const won = fight(run).state;
  assert.equal(won.lastResult.winner, 'A');
  const pay = incomePreview(won, true);
  assert.equal(pay.plane, 1);
  const next = nextRound(won);
  assert.equal(next.state.mana, incomeFor(2) + ECONOMY.winBonus + 1);
  assert.match(next.notice, /1 from Zendikar/);
  assert.equal(next.state.opponent.plane, 'zendikar');
  // The rival's board is capped by level, so Zendikar upgrades one more of its creatures from round 7.
  assert.equal(planeRivalStars('zendikar', 6), 0);
  assert.equal(planeRivalStars('zendikar', 7), 1);
  assert.equal(planeRivalStars('ravnica', 7), 0);
  const twoStars = b => b.units.filter(entry => entry.star === 2).length;
  for (let seed = 1; seed <= 20; seed += 1) {
    assert.deepEqual(buildOpponent(seed, 6, 'expedition', 'zendikar').units, buildOpponent(seed, 6).units, 'early rivals are unchanged');
    const base = buildOpponent(seed, 7);
    const zen = buildOpponent(seed, 7, 'expedition', 'zendikar');
    assert.equal(twoStars(zen), Math.min(zen.units.length, twoStars(base) + 1), 'seed ' + seed);
  }
});

test('a board without a plane, or with an economy plane, fights exactly as before', () => {
  const a = board(['goblin-guide', 'typhoid-rats', 'baneslayer-angel'], 'edgar-markov');
  const b = board(['runeclaw-bear', 'runeclaw-bear', 'goblin-guide'], 'korvold');
  const plain = simulate(a, b, 99);
  for (const plane of [null, 'ravnica', 'zendikar', 'kamigawa', 'nowhere']) {
    assert.deepEqual(simulate({ ...a, plane }, { ...b, plane }, 99), plain, String(plane));
  }
  // Dominaria only matters against the boss.
  assert.deepEqual(simulate({ ...a, plane: 'dominaria' }, b, 99), plain);
});

test('Theros adds 10% attack to creatures sharing a color with their commander, on each side', () => {
  const a = board(['goblin-guide', 'runeclaw-bear'], 'edgar-markov');
  const b = board(['goblin-guide', 'runeclaw-bear'], 'korvold');
  const plain = simulate(a, b, 5).opening;
  const devout = simulate({ ...a, plane: 'theros' }, { ...b, plane: 'theros' }, 5);
  const atk = (opening, side, id) => opening.find(entry => entry.side === side && entry.cardId === id).atk;
  // Edgar is red, white and black: the red Goblin Guide gains, the green bear does not.
  assert.equal(atk(devout.opening, 'A', 'goblin-guide'), Math.round(atk(plain, 'A', 'goblin-guide') * 1.1));
  assert.equal(atk(devout.opening, 'A', 'runeclaw-bear'), atk(plain, 'A', 'runeclaw-bear'));
  // Korvold is black, red and green: both gain.
  assert.equal(atk(devout.opening, 'B', 'runeclaw-bear'), Math.round(atk(plain, 'B', 'runeclaw-bear') * 1.1));
  assert.ok(devout.events.some(event => event.kind === 'plane' && event.side === 'A' && /Theros/.test(event.text)));
  // Only the side whose board carries the plane.
  const one = simulate({ ...a, plane: 'theros' }, b, 5).opening;
  assert.equal(atk(one, 'B', 'runeclaw-bear'), atk(plain, 'B', 'runeclaw-bear'));
  assert.deepEqual(planeStats('theros', { colors: [] }, ['W']), { atk: 1, hp: 1 }, 'colorless creatures share no color');
});

test('Dominaria gives your creatures +15% life against the boss only', () => {
  const a = { ...board(['goblin-guide', 'baneslayer-angel'], 'atraxa'), plane: 'dominaria', round: 8 };
  const boss = { ...board(['runeclaw-bear', 'runeclaw-bear'], 'korvold'), round: 8, boss: true };
  const hp = (opening, id) => opening.find(entry => entry.side === 'A' && entry.cardId === id).hp;
  const plain = simulate({ ...a, plane: null }, boss, 3).opening;
  const helped = simulate(a, boss, 3);
  assert.equal(hp(helped.opening, 'baneslayer-angel'), Math.round(hp(plain, 'baneslayer-angel') * 1.15));
  assert.ok(helped.events.some(event => event.kind === 'plane' && /Dominaria/.test(event.text)));
  // The boss itself gets nothing from it.
  const bossHp = opening => opening.filter(entry => entry.side === 'B').map(entry => entry.hp);
  assert.deepEqual(bossHp(helped.opening), bossHp(plain));
});

test('Innistrad returns the first creature to die on each side once, at half life', () => {
  const a = board(['typhoid-rats', 'goblin-guide', 'runeclaw-bear'], 'edgar-markov', { plane: 'innistrad' });
  const b = board(['baneslayer-angel', 'goblin-guide'], 'atraxa', { plane: 'innistrad' });
  const result = simulate(a, b, 11);
  assert.deepEqual(simulate(a, b, 11), result, 'deterministic');
  const risen = result.events.filter(event => event.kind === 'spawn' && /rises again on Innistrad/.test(event.text));
  // The rule's words for the creature it brings back.
  assert.ok(risen.length >= 1 && risen.length <= 2);
  assert.ok(new Set(risen.map(event => event.side)).size === risen.length, 'once per side');
  for (const event of risen) {
    // Tokens (Edgar's Vampires) do not count: the first creature from the board does.
    const tokens = new Set(result.opening.filter(entry => entry.token).map(entry => entry.side + entry.instanceId));
    const first = result.events.find(entry => entry.kind === 'death' && entry.side === event.side && !tokens.has(entry.side + entry.targetId));
    assert.equal(event.targetId, first.targetId + '-p', 'the first to fall is the one that returns');
    const full = simulate({ ...a, plane: null }, { ...b, plane: null }, 11).opening.find(entry => entry.instanceId === first.targetId && entry.side === event.side);
    assert.ok(event.unit.hp <= Math.ceil(full.hp / 2) + 1, 'half its life');
  }
  // A creature that rose and falls again stays down.
  const risenIds = new Set(risen.map(event => event.targetId));
  assert.equal(result.events.filter(event => event.kind === 'spawn' && risenIds.has(event.targetId)).length, risen.length);
});

test('a recorded board keeps its plane through the server check, and the replay matches', () => {
  const mine = { ...board(['typhoid-rats', 'goblin-guide', 'runeclaw-bear'], 'edgar-markov'), plane: 'innistrad', rulesVersion: undefined };
  const theirs = { ...board(['baneslayer-angel', 'goblin-guide'], 'atraxa'), plane: 'theros' };
  delete mine.rulesVersion;
  const checkedMine = validateBoard(JSON.parse(JSON.stringify(mine)));
  const checkedTheirs = validateBoard(JSON.parse(JSON.stringify(theirs)));
  assert.equal(checkedMine.ok, true, checkedMine.error);
  assert.equal(checkedMine.board.plane, 'innistrad');
  assert.equal(checkedTheirs.board.plane, 'theros');
  const client = simulate(mine, theirs, 77);
  const server = verifyFight(checkedMine.board, checkedTheirs.board, 77);
  assert.equal(server.winner, client.winner);
  assert.deepEqual(server.healthLoss, client.healthLoss);
  assert.equal(server.ticks, client.ticks);
  const unknown = validateBoard({ ...mine, plane: 'phyrexia' });
  assert.equal(unknown.ok, true);
  assert.equal(unknown.board.plane, undefined, 'an unknown plane is dropped, as a cosmetic would be');
});

test('a run saved before planes loads, plays on and never gains a plane', () => {
  const old = chooseCommander(freshRun(31), 'rafiq').state;
  delete old.plane;
  old.opponent = buildOpponent(old.seed, old.round, old.mode);
  const bought = buy(old, old.shop.findIndex(offer => cardById(offer.cardId).cost <= old.mana));
  const state = bought.state;
  state.board = state.bench.splice(0, 1).map(entry => ({ ...entry, col: 2, row: 0 }));
  assert.equal(validSave(state), true);
  const storage = memory({ [SAVE_KEY]: JSON.stringify(state) });
  const loaded = openSave(storage);
  assert.equal(loaded.plane, undefined);
  assert.equal(rerollCost(loaded), ECONOMY.rerollCost);
  const fought = fight(loaded).state;
  assert.equal(runBoard(fought).plane, undefined);
  assert.equal(fought.opponent.plane, undefined);
  if (fought.phase === 'resolve') {
    const next = nextRound(fought).state;
    assert.equal(next.plane, undefined);
    assert.equal(next.opponent.plane, undefined);
    assert.doesNotMatch(nextRound(fought).notice, /from (Ravnica|Zendikar)/);
  }
  // A plane that the game does not know is refused, as any corrupt field is.
  assert.equal(validSave({ ...state, plane: 'phyrexia' }), false);
  assert.equal(validSave({ ...state, plane: null }), true);
  // A run with a plane round-trips through storage with it.
  const planed = { ...state, plane: 'innistrad' };
  writeSave(storage, planed);
  assert.equal(openSave(storage).plane, 'innistrad');
});

test('a fight saved on a combat plane rebuilds identically from the stored seed', () => {
  // The same path openSave takes for a long result: board, opponent and seed.
  const run = runOn('innistrad', 23);
  run.commander = 'edgar-markov';
  run.board = [{ instanceId: 'u1', cardId: 'typhoid-rats', star: 2, col: 2, row: 0 }, { instanceId: 'u2', cardId: 'goblin-guide', star: 1, col: 3, row: 0 }];
  const fought = fight(run).state;
  const again = simulate(runBoard(fought), fought.opponent, fought.lastResult.seed);
  assert.deepEqual(again, fought.lastResult);
});
