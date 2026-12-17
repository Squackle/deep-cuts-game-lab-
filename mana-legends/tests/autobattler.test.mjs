import assert from 'node:assert/strict';
import test from 'node:test';
import { buildOpponent, buy, fight, freshRun, mergeAll, nextRound, place, reroll, restart, sell, toBoard } from '../autobattler/economy.mjs';
import { BALANCE, ECONOMY, RULES_VERSION, TRAIT_TABLE, UNITS, baseStats, cardById, incomeFor } from '../autobattler/roster.mjs';
import { BACKUP_KEY, LEGACY_KEY, SAVE_KEY, openSave, validSave, writeSave } from '../autobattler/save.mjs';
import { lossAmount, simulate } from '../autobattler/simulate.mjs';
import { activeTraits, applyBonus, bonusFrom } from '../autobattler/traits.mjs';

const unit = (cardId, star, col, row, instanceId = cardId + col + row) => ({ instanceId, cardId, star, col, row });

function memory(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: key => map.has(key) ? map.get(key) : null,
    setItem: (key, value) => map.set(key, String(value)),
  };
}

test('roster is a swappable file of real creature cards', () => {
  assert.equal(RULES_VERSION, 'mana-legends-2.10.0-lineups');
  assert.ok(UNITS.length >= 45 && UNITS.length <= 55);
  const names = new Set();
  const colors = new Set();
  let multicolor = 0;
  for (const card of UNITS) {
    assert.equal(names.has(card.name), false, card.name);
    names.add(card.name);
    assert.match(card.typeLine, /Creature/);
    assert.match(card.scryfallId, /^[0-9a-f-]{36}$/);
    // Colorless artifact creatures have no colors; every other card has one or more.
    assert.ok(card.colors.every(color => 'WUBRG'.includes(color)));
    assert.equal(card.colors.length === 0, /Artifact/.test(card.typeLine), card.name);
    assert.equal(card.cost, Math.min(5, Math.max(1, Math.round(card.manaValue))));
    assert.ok(card.power >= 0 && card.toughness + (card.counters || 0) >= 1);
    card.colors.forEach(color => colors.add(color));
    if (card.colors.length > 1) multicolor += 1;
  }
  assert.deepEqual([...colors].sort(), ['B', 'G', 'R', 'U', 'W']);
  assert.ok(multicolor >= 4);
  for (const color of ['W', 'U', 'B', 'R', 'G']) assert.deepEqual(TRAIT_TABLE[color].thresholds.map(row => row.count), [2, 4, 6]);
});

test('shop income, reroll, sell, and level follow the mana economy', () => {
  assert.ok(incomeFor(1) < incomeFor(2) && incomeFor(2) < incomeFor(3));
  const opened = freshRun(9);
  assert.equal(opened.mana, incomeFor(1) + ECONOMY.startBonus);
  assert.equal(opened.settings.sound, false);
  assert.equal(opened.level, 2);
  const first = reroll(opened);
  const second = reroll(freshRun(9));
  assert.equal(first.ok, true);
  assert.equal(first.state.mana, opened.mana - ECONOMY.rerollCost);
  assert.deepEqual(first.state.shop, second.state.shop);
  const broke = freshRun(4);
  broke.mana = 1;
  const denied = reroll(broke);
  assert.equal(denied.ok, false);
  assert.equal(denied.state.mana, 1);
  const bought = buy(opened, 0);
  assert.equal(bought.ok, true);
  const card = cardById(bought.state.bench[0].cardId);
  const sold = sell(bought.state, bought.state.bench[0].instanceId);
  assert.equal(sold.state.mana, bought.state.mana + card.cost);
  const scripted = freshRun(1);
  scripted.mana = 3;
  scripted.board = [{ instanceId: 'p', cardId: 'baneslayer-angel', star: 3, col: 0, row: 0 }];
  scripted.opponent = { round: 1, level: 2, units: [{ instanceId: 'e', cardId: 'typhoid-rats', star: 1, col: 0, row: 0 }], traits: [] };
  const beat = fight(scripted);
  assert.equal(beat.state.lastResult.winner, 'A');
  const advanced = nextRound(beat.state);
  assert.equal(advanced.ok, true, advanced.error);
  assert.equal(advanced.state.round, 2);
  assert.equal(advanced.state.level, 3);
  assert.equal(advanced.state.phase, 'shop');
  assert.equal(advanced.state.mana, beat.state.mana + incomeFor(2) + ECONOMY.winBonus);
});

test('three copies merge into the next star and nine become one 3-star', () => {
  let state = freshRun(2);
  state.mana = 40;
  state.shop[0] = { cardId: 'llanowar-elves', sold: false };
  for (let i = 0; i < 3; i++) {
    const bought = buy(state, 0);
    assert.equal(bought.ok, true, bought.error);
    state = bought.state;
    state.shop[0] = { cardId: 'llanowar-elves', sold: false };
  }
  assert.equal(state.bench.length, 1);
  assert.equal(state.bench[0].star, 2);
  assert.match(state.bench[0].cardId, /llanowar-elves/);
  const card = cardById('llanowar-elves');
  const one = baseStats(card, 1);
  const two = baseStats(card, 2);
  assert.equal(two.hp, Math.round(card.toughness * BALANCE.hpPerToughness * BALANCE.starScale[1] * (card.tune?.hp ?? 1)));
  assert.ok(two.hp > one.hp && two.atk > one.atk);
  const pile = freshRun(1);
  pile.nextId = 20;
  for (let i = 0; i < 9; i++) pile.bench.push({ instanceId: 'e' + i, cardId: 'llanowar-elves', star: 1 });
  mergeAll(pile);
  assert.deepEqual(pile.bench.map(entry => entry.star), [3]);
  const capped = freshRun(1);
  capped.nextId = 40;
  for (let i = 0; i < 3; i++) capped.bench.push({ instanceId: 't' + i, cardId: 'llanowar-elves', star: 3 });
  assert.deepEqual(mergeAll(capped), []);
  assert.equal(capped.bench.length, 3);
});

test('color traits hit 2, 4, and 6, and multicolor units count twice', () => {
  const hawks = count => Array.from({ length: count }, (_, index) => unit('healers-hawk', 1, index % 4, Math.floor(index / 4), 'h' + index));
  const shields = count => bonusFrom(activeTraits(hawks(count))).shield;
  assert.equal(shields(1), 0);
  assert.equal(shields(2), TRAIT_TABLE.W.thresholds[0].shield);
  assert.equal(shields(4), TRAIT_TABLE.W.thresholds[1].shield);
  assert.equal(shields(6), TRAIT_TABLE.W.thresholds[2].shield);
  assert.ok(shields(6) > shields(4) && shields(4) > shields(2));
  const blue = count => bonusFrom(activeTraits(Array.from({ length: count }, (_, index) => unit('siren-stormtamer', 1, index % 4, Math.floor(index / 4), 's' + index)))).abilityHaste;
  assert.equal(blue(1), 0);
  assert.equal(blue(2), TRAIT_TABLE.U.thresholds[0].abilityHaste);
  assert.equal(blue(6), TRAIT_TABLE.U.thresholds[2].abilityHaste);
  const green = count => bonusFrom(activeTraits(Array.from({ length: count }, (_, index) => unit('llanowar-elves', 1, index % 4, Math.floor(index / 4), 'g' + index)))).health;
  assert.equal(green(2), TRAIT_TABLE.G.thresholds[0].health);
  assert.equal(green(6), TRAIT_TABLE.G.thresholds[2].health);
  const red = bonusFrom(activeTraits(Array.from({ length: 4 }, (_, index) => unit('goblin-guide', 1, index, 0, 'r' + index))));
  assert.equal(red.attackSpeed, TRAIT_TABLE.R.thresholds[1].attackSpeed);
  const black = bonusFrom(activeTraits(Array.from({ length: 6 }, (_, index) => unit('typhoid-rats', 1, index % 4, Math.floor(index / 4), 'b' + index))));
  assert.equal(black.lifesteal, TRAIT_TABLE.B.thresholds[2].lifesteal);
  assert.equal(black.execute, TRAIT_TABLE.B.thresholds[2].execute);
  const mixed = Object.fromEntries(activeTraits([
    unit('qasali-pridemage', 1, 0, 0, 'q'),
    unit('ice-fang-coatl', 1, 1, 0, 'i'),
  ]).map(trait => [trait.color, trait.count]));
  assert.equal(mixed.W, 1);
  assert.equal(mixed.U, 1);
  assert.equal(mixed.G, 2);
  assert.equal(mixed.B, 0);
  assert.equal(mixed.R, 0);
  const run = freshRun(1);
  run.bench = [unit('healers-hawk', 1, 0, 0, 'bench')];
  run.board = [unit('healers-hawk', 1, 0, 0, 'board')];
  assert.equal(toBoard(run.board, run.round, run.level).traits.find(trait => trait.color === 'W').count, 1);
  const boosted = applyBonus(baseStats(cardById('llanowar-elves'), 1), { health: green(2), shield: 0, abilityHaste: 0, lifesteal: 0, execute: 0, attackSpeed: 0, damage: 0 }, cardById('llanowar-elves'));
  assert.equal(boosted.hp, Math.round(baseStats(cardById('llanowar-elves'), 1).hp * (1 + green(2))));
});

test('combat is a pure function of the two boards and the seed', () => {
  const left = { round: 4, level: 5, units: [unit('baneslayer-angel', 1, 1, 2, 'angel')], traits: [{ color: 'W', shield: 999 }] };
  const right = { round: 4, level: 3, units: [unit('typhoid-rats', 1, 0, 0, 'rats'), unit('runeclaw-bear', 1, 1, 2, 'bear')] };
  const frozenLeft = JSON.stringify(left);
  const frozenRight = JSON.stringify(right);
  const first = simulate(left, right, 11);
  const second = simulate(JSON.parse(frozenLeft), JSON.parse(frozenRight), 11);
  assert.equal(JSON.stringify(left), frozenLeft);
  assert.equal(JSON.stringify(right), frozenRight);
  assert.deepEqual(first, second);
  assert.equal(first.round, 4);
  assert.deepEqual(first.level, { A: 5, B: 3 });
  assert.equal(first.winner, 'A');
  assert.equal(first.healthLoss.A, 0);
  assert.equal(first.healthLoss.B, lossAmount(first.survivors.A, 4));
  assert.equal(first.opening.find(entry => entry.instanceId === 'angel').shield, cardById('baneslayer-angel').ability.amount + BALANCE.vigilanceShield);
  // The flying angel goes for the back line: its first hit lands on the bear.
  const firstHit = first.events.find(event => event.kind === 'damage' && event.sourceName === 'Baneslayer Angel');
  assert.equal(firstHit.targetName, 'Runeclaw Bear');
  assert.match(first.log.join('\n'), /deals \d+ damage/);
  const guide = { round: 1, level: 2, units: [unit('goblin-guide', 1, 0, 0, 'guide')] };
  const melee = simulate(guide, right, 3);
  assert.equal(melee.events.find(event => event.kind === 'damage').targetName, 'Typhoid Rats');
  const devil = { round: 2, level: 2, units: [unit('mayhem-devil', 1, 0, 0, 'devil'), unit('runeclaw-bear', 1, 1, 0, 'bear')] };
  const foes = { round: 2, level: 2, units: [unit('typhoid-rats', 1, 0, 0, 'r1'), unit('child-of-night', 1, 1, 0, 'r2')] };
  assert.deepEqual(simulate(devil, foes, 99), simulate(devil, foes, 99));
  assert.deepEqual(buildOpponent(8, 3), buildOpponent(8, 3));
  assert.ok(buildOpponent(8, 8).units.length >= buildOpponent(8, 1).units.length);
});

test('the loser loses life from surviving enemies and the round', () => {
  let state = freshRun(6);
  state.board = [unit('typhoid-rats', 1, 0, 0, 'p')];
  state.opponent = { round: 1, level: 2, units: [unit('baneslayer-angel', 3, 0, 0, 'e')], traits: [] };
  state.health = 40;
  const lost = fight(state);
  assert.equal(lost.ok, true);
  assert.equal(lost.state.lastResult.winner, 'B');
  assert.equal(lost.state.health, 40 - lost.state.lastResult.healthLoss.A);
  assert.equal(lost.state.lastResult.healthLoss.A, lossAmount(lost.state.lastResult.survivors.B, 1));
  assert.equal(lost.state.phase, 'resolve');
  assert.equal(validSave(lost.state), true);
  state.health = lost.state.lastResult.healthLoss.A;
  const dead = fight(state);
  assert.equal(dead.state.health, 0);
  assert.equal(dead.state.phase, 'defeat');
  let winner = freshRun(6);
  winner.board = [unit('baneslayer-angel', 3, 0, 0, 'p')];
  winner.opponent = { round: ECONOMY.roundsToWin, level: 2, units: [unit('typhoid-rats', 1, 0, 0, 'e')], traits: [] };
  winner.round = ECONOMY.roundsToWin;
  const cleared = fight(winner);
  assert.equal(cleared.state.phase, 'victory');
  assert.equal(cleared.state.health, 40);
  assert.equal(cleared.state.career.wins, 1);
  assert.equal(cleared.state.career.bestRound, ECONOMY.roundsToWin);
});

test('an old save is archived once and a new run starts', () => {
  const old = JSON.stringify({ version: 4, seals: 3, party: ['gate'] });
  const storage = memory({ [SAVE_KEY]: old });
  const save = openSave(storage, () => 5);
  assert.equal(save.version, RULES_VERSION);
  assert.equal(save.seed, 5);
  assert.equal(save.settings.sound, false);
  assert.equal(storage.getItem(BACKUP_KEY), old);
  const archived = storage.getItem(BACKUP_KEY);
  const again = openSave(storage, () => 9);
  assert.equal(again.seed, 5);
  assert.equal(storage.getItem(BACKUP_KEY), archived);
  writeSave(storage, { ...again, coachSeen: true });
  assert.equal(storage.getItem(BACKUP_KEY), archived);
  const occupied = memory({ [SAVE_KEY]: old, [BACKUP_KEY]: 'keep-me' });
  const fresh = openSave(occupied, () => 12);
  assert.equal(fresh.seed, 12);
  assert.equal(occupied.getItem(BACKUP_KEY), 'keep-me');
  assert.equal(occupied.getItem(LEGACY_KEY), old);
  const broken = memory({ [SAVE_KEY]: '{' });
  const recovered = openSave(broken, () => 8);
  assert.equal(recovered.version, RULES_VERSION);
  assert.equal(recovered.seed, 8);
  assert.equal(broken.getItem(BACKUP_KEY), '{');
  const current = memory();
  const first = openSave(current, () => 4);
  writeSave(current, { ...first, coachSeen: true });
  const rolled = JSON.parse(current.getItem(BACKUP_KEY));
  assert.equal(rolled.coachSeen, false);
  assert.equal(JSON.parse(current.getItem(SAVE_KEY)).coachSeen, true);
  const kept = restart(first, 15);
  assert.equal(kept.career.wins, first.career.wins);
  assert.equal(kept.settings.sound, false);
});

test('Walking Ballista alongside Ornithopter: a colorless shooter that deals damage', async () => {
  const { reachOf, simulate } = await import('../autobattler/simulate.mjs');
  const { baseStats } = await import('../autobattler/roster.mjs');
  const { describeCard } = await import('../autobattler/cardtext.mjs');
  const { roleOf } = await import('../autobattler/roles.mjs');
  assert.equal(UNITS.some(card => card.id === 'ornithopter'), true);
  const ballista = UNITS.find(card => card.id === 'walking-ballista');
  assert.equal(ballista.power, 0, 'printed 0/0 like the card');
  assert.equal(reachOf(ballista), 3);
  assert.equal(roleOf(ballista).id, 'shooter');
  const stats = baseStats(ballista, 1);
  assert.ok(stats.atk > 0 && stats.hp > 0);
  assert.match(describeCard(ballista).lines.map(line => line.text).join(' '), /\+1\/\+1 counter/);
  const result = simulate(
    { round: 3, level: 2, units: [{ instanceId: 'b', cardId: 'walking-ballista', star: 1, col: 1, row: 1 }] },
    { round: 3, level: 2, units: [{ instanceId: 'x', cardId: 'runeclaw-bear', star: 1, col: 1, row: 0 }] }, 4);
  const dealt = result.events.filter(event => event.kind === 'damage' && event.sourceName === 'Walking Ballista').reduce((sum, event) => sum + event.amount, 0);
  assert.ok(dealt > 0, 'it shoots for damage');
});

test('2.7.0 saves keep Ornithopter and its equipment after the Escort upgrade', () => {
  const legacy = freshRun(4);
  legacy.version = 'mana-legends-2.7.0-artifacts';
  legacy.commander = 'niv-mizzet';
  legacy.board = [{ cardId: 'ornithopter', star: 1, col: 0, row: 0, instanceId: 'u1', gear: 'bonesplitter' }];
  legacy.nextId = 2;
  legacy.artifacts = ['bonesplitter'];
  const storage = memory({ [SAVE_KEY]: JSON.stringify(legacy) });
  for (const seed of [7, 9]) {
    const loaded = openSave(storage, () => seed);
    assert.equal(loaded.version, RULES_VERSION);
    assert.deepEqual(loaded.board, legacy.board.map(unit => ({ ...unit, col: unit.col + 1 })));
    assert.deepEqual(loaded.artifacts, legacy.artifacts);
    assert.equal(loaded.commander, legacy.commander);
  }
});

test('2.9.1 saves carry forward to the planes rules without moving the team', () => {
  const old = freshRun(4);
  old.version = 'mana-legends-2.9.1-six';
  old.commander = 'edgar-markov';
  old.board = [{ cardId: 'goblin-guide', star: 1, col: 4, row: 2, instanceId: 'u1' }];
  old.nextId = 2;
  const storage = memory({ [SAVE_KEY]: JSON.stringify(old) });
  const loaded = openSave(storage, () => 7);
  assert.equal(loaded.version, RULES_VERSION);
  assert.deepEqual(loaded.board, old.board);
  assert.equal(loaded.lastResult, null);
});

test('a saved rival standing off the field is swapped for the AI board on load', () => {
  const run = freshRun(5);
  run.opponent = { ...run.opponent, units: run.opponent.units.map((unit, i) => i === 0 ? { ...unit, row: ECONOMY.rows } : unit) };
  run.match = { source: 'player', id: 'old-board', seed: 3 };
  const storage = memory({ [SAVE_KEY]: JSON.stringify(run) });
  const loaded = openSave(storage, () => 7);
  assert.ok(loaded.opponent.units.every(unit => unit.row < ECONOMY.rows), 'every rival on the field');
  assert.equal(loaded.match.source, 'ai');
  assert.equal(JSON.parse(storage.getItem(SAVE_KEY)).match.source, 'ai');
});
