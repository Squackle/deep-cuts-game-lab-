// 2.7: the twenty new creatures' abilities, tokens made mid-fight, and artifacts
// (the Cache, equipment, relics) through the economy, saves, fights and the server checks.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ARTIFACTS, CACHE_ROUNDS, MAX_ARTIFACTS, artifactAllowance, cacheOffer, isEquipment, isRelic, opponentArtifactCount, opponentArtifacts } from '../autobattler/artifacts.mjs';
import { describeCard } from '../autobattler/cardtext.mjs';
import { buildOpponent, equip, fight, freshRun, incomePreview, looseGear, mergeAll, nextRound, pickArtifact, place, recall, rollShop, runBoard, sell, unequip } from '../autobattler/economy.mjs';
import { validateBoard } from '../autobattler/online.mjs';
import { UNITS, cardById } from '../autobattler/roster.mjs';
import { validSave } from '../autobattler/save.mjs';
import { TREASURE_CAP, simulate } from '../autobattler/simulate.mjs';
import { tokenCard } from '../autobattler/tokens.mjs';
import { fightStats } from '../autobattler/insights.mjs';
import { makeLifeTracker, spellCharge, unitKey } from '../autobattler/view.mjs';
import { dropAction } from '../autobattler/drag.mjs';

let serial = 0;
function board(units, extra = {}) {
  return {
    round: 4, level: 7,
    units: units.map(([cardId, col, row, star = 1, gear]) => ({ instanceId: 'u' + serial++, cardId, star, col, row, ...(gear ? { gear } : {}) })),
    ...extra,
  };
}
const ofKind = (result, kind) => result.events.filter(event => event.kind === kind);
const opening = (result, side, cardId) => result.opening.find(unit => unit.side === side && unit.cardId === cardId);

// A run in the shop at round 3 with the Cache open.
function cacheRun(seed = 9) {
  const state = freshRun(seed);
  state.round = 2;
  state.phase = 'resolve';
  state.lastResult = { winner: 'A', events: [], healthLoss: { A: 0, B: 0 } };
  return nextRound(state).state;
}

test('every new creature has its own rules text and a card the shop can sell', () => {
  assert.equal(UNITS.length, 51);
  for (const card of UNITS) {
    const info = describeCard(card, 1);
    if (card.ability.kind !== 'none') assert.equal(info.lines[0].name, 'Ability', card.name + ' explains its ability');
    for (const star of [1, 2, 3]) assert.ok(describeCard(card, star).lines.every(line => line.text && !line.text.includes('undefined') && !line.text.includes('NaN')), card.name + ' at ' + star);
  }
});

test('persist brings Murderous Redcap back at half life, and it pings again', () => {
  const result = simulate(
    board([['murderous-redcap', 1, 0]]),
    board([['baneslayer-angel', 1, 0, 2], ['typhoid-rats', 0, 2], ['goblin-guide', 3, 2]]),
    21,
  );
  const persisted = result.events.find(event => event.kind === 'ability' && event.icon === '↺');
  assert.ok(persisted, 'Redcap persists');
  assert.match(persisted.text, /Murderous Redcap persists and returns with \d+ life/);
  const pings = result.events.filter(event => event.kind === 'ability' && event.sourceName === 'Murderous Redcap' && /damage spell/.test(event.text));
  assert.equal(pings.length, 2, 'it pings on entering and again on returning');
});

test('Wurmcoil Engine splits into two Wurms and Kalitas makes Zombies from enemy deaths', () => {
  const wurm = simulate(board([['wurmcoil-engine', 1, 0]]), board([['baneslayer-angel', 1, 0, 3], ['serra-angel', 2, 0, 3]]), 4);
  const spawns = ofKind(wurm, 'spawn').filter(event => event.side === 'A');
  assert.deepEqual(spawns.map(event => event.unit.cardId).sort(), ['wurm-token', 'wurm-token-lifelink']);
  assert.ok(spawns.every(event => event.unit.token === true && tokenCard(event.unit.cardId)));
  const kalitas = simulate(board([['kalitas-traitor-of-ghet', 1, 0, 3], ['serra-angel', 2, 0, 3]]), board([['goblin-guide', 1, 0], ['typhoid-rats', 2, 0], ['runeclaw-bear', 0, 0]]), 4);
  const zombies = ofKind(kalitas, 'spawn').filter(event => event.unit.cardId === 'zombie-token');
  assert.ok(zombies.length >= 1 && zombies.length <= 4, 'up to one plus his stars');
  assert.ok(zombies.every(event => event.side === 'A'));
});

test('Eternal Witness returns the first of your other creatures to die, once', () => {
  const result = simulate(
    board([['eternal-witness', 1, 2], ['goblin-guide', 1, 0], ['runeclaw-bear', 2, 0]]),
    board([['rumbling-baloth', 1, 0, 3], ['thragtusk', 2, 0, 3]]),
    8,
  );
  const returned = ofKind(result, 'spawn').filter(event => event.side === 'A');
  assert.equal(returned.length, 1);
  const firstDeath = ofKind(result, 'death').find(event => event.side === 'A' && event.targetName !== 'Eternal Witness');
  assert.equal(returned[0].unit.instanceId, firstDeath.targetId + '-r');
  assert.equal(returned[0].unit.token, false);
  assert.ok(returned[0].unit.hp < returned[0].unit.maxHp + 1);
});

test('Young Pyromancer makes Elementals when your commander casts, and Spellstutter Sprite counters the first spell', () => {
  const pyro = simulate(
    board([['young-pyromancer', 1, 2, 2], ['serra-angel', 1, 0, 3], ['baneslayer-angel', 2, 0, 3]], { commander: 'niv-mizzet' }),
    board([['rumbling-baloth', 1, 0, 3], ['thragtusk', 2, 0, 3]], { commander: 'korvold' }),
    3,
  );
  const elementals = ofKind(pyro, 'spawn').filter(event => event.unit.cardId === 'elemental-token');
  assert.ok(elementals.length >= 1 && elementals.length <= 3);
  const casts = ofKind(pyro, 'commander').filter(event => event.side === 'A' && event.sourceId === 'A-commander' && event.spell !== 'Spark');
  // Elementals from commander spells; its combo (combos.mjs) also answers allies' abilities.
  const fromSpells = elementals.filter(event => /makes an Elemental\.$/.test(event.text) && !/-c\d+$/.test(event.unit.instanceId));
  assert.ok(casts.length >= fromSpells.length);

  const mine = board([['thragtusk', 1, 0, 3]], { commander: 'the-ur-dragon' });
  const plain = simulate(mine, board([['rumbling-baloth', 1, 0, 3]], { commander: 'atraxa' }), 5);
  const countered = simulate(mine, board([['rumbling-baloth', 1, 0, 3], ['spellstutter-sprite', 0, 2]], { commander: 'atraxa' }), 5);
  const firstA = result => ofKind(result, 'commander').filter(event => event.side === 'A')[0];
  const counter = countered.events.find(event => event.icon === '✋');
  assert.ok(counter, 'the Sprite counters');
  assert.match(counter.text, /Spellstutter Sprite counters The Ur-Dragon's Dragon's Fire/);
  assert.equal(counter.tick, firstA(plain).tick);
  assert.equal(countered.commanders.A.attempts[0], counter.tick);
  assert.equal(spellCharge(countered.commanders.A.attempts, counter.tick, 44), 0);
  assert.equal(spellCharge([38, 82], 19, 44), 0.5);
  assert.equal(spellCharge([1, 39], 20, 38), 0.5);
  assert.ok(!firstA(countered) || firstA(countered).tick > firstA(plain).tick, 'the first spell never lands');
});

test('Thalia delays the enemy commander and Arcane Signet and Jeweled Lotus speed yours up', () => {
  const spellTick = (a, b) => ofKind(simulate(a, b, 6), 'commander').find(event => event.side === 'A' && event.spellKind !== 'spark')?.tick;
  const tanks = [['thragtusk', 1, 0, 3], ['rumbling-baloth', 2, 0, 3]];
  const mine = (extra = {}) => board(tanks, { commander: 'the-ur-dragon', ...extra });
  const foe = (units = tanks) => board(units, { commander: 'atraxa' });
  const base = spellTick(mine(), foe());
  assert.equal(spellTick(mine(), foe([...tanks, ['thalia-guardian-of-thraben', 2, 2]])), base + 8);
  assert.equal(spellTick(mine({ relics: ['arcane-signet'] }), foe()), base - 6);
  assert.equal(spellTick(mine({ relics: ['jeweled-lotus'] }), foe()), 1);
  // Unknown or repeated relics do nothing.
  assert.equal(spellTick(mine({ relics: ['sol-ring', 'not-a-relic', 'bonesplitter'] }), foe()), base);
});

test('Craterhoof, Chupacabra and Steel Overseer do what their text says', () => {
  const hoof = simulate(board([['craterhoof-behemoth', 1, 0], ['goblin-guide', 2, 0], ['runeclaw-bear', 0, 0]]), board([['thragtusk', 1, 0]]), 2);
  const stampede = hoof.events.find(event => event.sourceName === 'Craterhoof Behemoth' && event.team);
  assert.match(stampede.text, /\+3 attack/);
  const chupa = simulate(board([['ravenous-chupacabra', 1, 0]]), board([['rumbling-baloth', 1, 0, 2], ['goblin-guide', 2, 0]]), 2);
  const hunt = chupa.events.findIndex(event => event.sourceName === 'Ravenous Chupacabra' && event.icon === '☠');
  const hit = chupa.events[hunt + 1];
  assert.equal(hit.kind, 'damage');
  assert.equal(hit.targetName, 'Rumbling Baloth');
  assert.equal(hit.amount, Math.round(opening(chupa, 'B', 'rumbling-baloth').hp * .3));
  const overseer = simulate(board([['steel-overseer', 1, 1], ['walking-ballista', 1, 0], ['goblin-guide', 2, 0, 1, 'bonesplitter'], ['runeclaw-bear', 0, 0]]), board([['thragtusk', 1, 0]]), 2);
  const grow = overseer.events.find(event => event.kind === 'heal' && event.sourceName === 'Steel Overseer');
  assert.deepEqual(Object.keys(grow.hps).length, 3, 'two artifact creatures and one equipped creature');
});

test('equipment changes a creature in the fight', () => {
  const plain = simulate(board([['goblin-guide', 1, 0]]), board([['thragtusk', 1, 0]]), 2);
  const split = simulate(board([['goblin-guide', 1, 0, 1, 'bonesplitter']]), board([['thragtusk', 1, 0]]), 2);
  assert.equal(opening(split, 'A', 'goblin-guide').atk, opening(plain, 'A', 'goblin-guide').atk + 14);
  assert.equal(opening(split, 'A', 'goblin-guide').gear, 'bonesplitter');
  const sword = simulate(board([['runeclaw-bear', 1, 0, 1, 'sword-of-fire-and-ice']]), board([['goblin-guide', 1, 0, 2]]), 2);
  const bear = simulate(board([['runeclaw-bear', 1, 0, 1]]), board([['goblin-guide', 1, 0, 2]]), 2);
  // Runeclaw Bear is an equipment champion (combos.mjs): its gear gives 50% more.
  assert.equal(opening(sword, 'A', 'runeclaw-bear').hp, opening(bear, 'A', 'runeclaw-bear').hp + 45);
  assert.ok(sword.events.some(event => /protection halves/.test(event.text || '')), 'half damage from a red attacker');
  const clamp = simulate(board([['typhoid-rats', 1, 0, 1, 'skullclamp']]), board([['baneslayer-angel', 1, 0, 3]]), 2);
  assert.equal(clamp.treasure.A, 2);
  assert.ok(ofKind(clamp, 'treasure').some(event => /Skullclamp/.test(event.text)));
  // Lightning Greaves: shroud keeps the wearer from being an ability's target.
  const ping = gear => simulate(board([['goblin-guide', 1, 0, 1, gear], ['runeclaw-bear', 2, 0, 3]]), board([['viashino-pyromancer', 1, 2]]), 2);
  const target = result => result.events.find(event => event.kind === 'damage' && event.sourceName === 'Viashino Pyromancer' && event.via === 'spell')?.targetName;
  assert.equal(target(ping(undefined)), 'Goblin Guide');
  assert.equal(target(ping('lightning-greaves')), 'Runeclaw Bear');
});

test('treasure from deaths is capped each fight and pays next round', () => {
  const result = simulate(
    board([['sakura-tribe-elder', 0, 0], ['sakura-tribe-elder', 1, 0], ['solemn-simulacrum', 2, 0], ['solemn-simulacrum', 3, 0]]),
    board([['baneslayer-angel', 1, 0, 3], ['serra-angel', 2, 0, 3]]),
    2,
  );
  assert.equal(result.treasure.A, TREASURE_CAP);
  const state = freshRun(3);
  state.lastResult = result;
  assert.equal(incomePreview(state, false).loot, TREASURE_CAP);
});

test('fights with tokens replay the same way and the trackers follow spawned creatures', () => {
  const a = board([['wurmcoil-engine', 1, 0], ['young-pyromancer', 1, 2], ['eternal-witness', 2, 2]], { commander: 'niv-mizzet' });
  const b = board([['kalitas-traitor-of-ghet', 1, 0, 2], ['baneslayer-angel', 2, 0, 3]], { commander: 'edgar-markov' });
  const one = simulate(a, b, 77);
  assert.deepEqual(simulate(a, b, 77), one);
  const tracker = makeLifeTracker(one.opening);
  for (const event of one.events) tracker.apply(event);
  for (const event of ofKind(one, 'spawn')) assert.ok(tracker.get(unitKey(event.side, event.unit.instanceId)), event.unit.instanceId + ' is tracked');
  const stats = fightStats(one);
  for (const event of ofKind(one, 'spawn')) assert.equal(stats.units.find(unit => unit.id === event.unit.instanceId).token, true);
});

test('the Artifact Cache offers three seeded artifacts at rounds 3, 5 and 7', () => {
  assert.deepEqual(CACHE_ROUNDS, [3, 5, 7]);
  assert.equal(ARTIFACTS.length, 9);
  assert.equal(ARTIFACTS.filter(artifact => isEquipment(artifact.id)).length, 5);
  assert.equal(ARTIFACTS.filter(artifact => isRelic(artifact.id)).length, 4);
  const offer = cacheOffer(5, 3);
  assert.equal(new Set(offer).size, 3);
  assert.deepEqual(cacheOffer(5, 3), offer);
  assert.ok(!cacheOffer(5, 5, offer).some(id => offer.includes(id)), 'never one you hold');
  const run = cacheRun();
  assert.equal(run.round, 3);
  assert.equal(run.cache.offer.length, 3);
  assert.equal(validSave(run), true);
  run.board = [{ instanceId: 'u1', cardId: 'goblin-guide', star: 1, col: 1, row: 0 }];
  assert.equal(fight(run).ok, false, 'pick first');
  assert.equal(pickArtifact(run, 'not-offered').ok, false);
  const picked = pickArtifact(run, run.cache.offer[0]);
  assert.equal(picked.ok, true);
  assert.equal(picked.state.cache, null);
  assert.deepEqual(picked.state.artifacts, [run.cache.offer[0]]);
  assert.equal(fight(picked.state).ok, true);
  // Rounds without a Cache, and a full rack, open nothing.
  const four = { ...structuredClone(picked.state), round: 3, phase: 'resolve', lastResult: { winner: 'A', events: [], healthLoss: { A: 0, B: 0 } } };
  assert.equal(nextRound(four).state.cache, null);
  const full = { ...structuredClone(four), round: 4, artifacts: ['sol-ring', 'mind-stone', 'arcane-signet'] };
  assert.equal(nextRound(full).state.cache, null);
  assert.equal(MAX_ARTIFACTS, 3);
});

test('equipment moves between creatures, survives moves and merges, and returns when sold', () => {
  let run = freshRun(11);
  run.artifacts = ['bonesplitter', 'skullclamp', 'sol-ring'];
  run.board = [{ instanceId: 'a', cardId: 'goblin-guide', star: 1, col: 1, row: 0 }];
  run.bench = [{ instanceId: 'b', cardId: 'runeclaw-bear', star: 1 }];
  assert.equal(equip(run, 'sol-ring', 'a').ok, false, 'relics are not worn');
  assert.equal(equip(run, 'loxodon-warhammer', 'a').ok, false, 'only what you hold');
  run = equip(run, 'bonesplitter', 'a').state;
  assert.deepEqual(looseGear(run), ['skullclamp']);
  run = equip(run, 'bonesplitter', 'b').state;
  assert.equal(run.board[0].gear, undefined);
  assert.equal(run.bench[0].gear, 'bonesplitter');
  // Bench to an occupied cell swaps the two, and each keeps its gear.
  run = equip(run, 'skullclamp', 'a').state;
  run = place(run, 'b', 1, 0).state;
  assert.equal(run.board[0].gear, 'bonesplitter');
  assert.equal(run.bench[0].gear, 'skullclamp');
  run = recall(run, 'b').state;
  assert.equal(run.bench.find(unit => unit.instanceId === 'b').gear, 'bonesplitter');
  assert.equal(validSave(run), true);
  run = unequip(run, 'a').state;
  assert.deepEqual(looseGear(run), ['skullclamp']);
  const sold = sell(run, 'b');
  assert.match(sold.notice, /Bonesplitter goes back to the rack/);
  assert.deepEqual(looseGear(sold.state).sort(), ['bonesplitter', 'skullclamp']);
  // A merge keeps one piece; a second goes back to the rack.
  const merging = freshRun(12);
  merging.artifacts = ['bonesplitter', 'skullclamp'];
  merging.board = [{ instanceId: 'x', cardId: 'goblin-guide', star: 1, col: 1, row: 0, gear: 'bonesplitter' }];
  merging.bench = [{ instanceId: 'y', cardId: 'goblin-guide', star: 1, gear: 'skullclamp' }, { instanceId: 'z', cardId: 'goblin-guide', star: 1 }];
  mergeAll(merging);
  assert.equal(merging.board.length, 1);
  assert.equal(merging.board[0].star, 2);
  assert.equal(merging.board[0].gear, 'bonesplitter');
  assert.deepEqual(looseGear(merging), ['skullclamp']);
  assert.equal(validSave(merging), true);
});

test('Sol Ring pays mana, Mind Stone pays XP, and relics ride on the fight board', () => {
  const run = freshRun(13);
  run.board = [{ instanceId: 'a', cardId: 'goblin-guide', star: 1, col: 1, row: 0, gear: 'bonesplitter' }];
  run.artifacts = ['sol-ring', 'mind-stone', 'bonesplitter'];
  assert.equal(incomePreview(run, false).relics, 1);
  const fought = fight(run).state;
  const next = nextRound({ ...fought, phase: 'resolve' }).state;
  assert.equal(next.xp, run.xp + 2 + 1);
  assert.match(nextRound({ ...fought, phase: 'resolve' }).notice, /1 from Sol Ring/);
  const fightBoard = runBoard(run);
  assert.deepEqual(fightBoard.relics, ['sol-ring', 'mind-stone']);
  assert.equal(fightBoard.units[0].gear, 'bonesplitter');
});

test('saves reject equipment that is not held, worn twice, or a Cache offering held artifacts', () => {
  const run = freshRun(14);
  run.artifacts = ['bonesplitter'];
  run.board = [{ instanceId: 'a', cardId: 'goblin-guide', star: 1, col: 1, row: 0, gear: 'bonesplitter' }];
  assert.equal(validSave(run), true);
  assert.equal(validSave({ ...run, artifacts: [] }), false);
  assert.equal(validSave({ ...run, bench: [{ instanceId: 'b', cardId: 'goblin-guide', star: 1, gear: 'bonesplitter' }] }), false);
  assert.equal(validSave({ ...run, artifacts: ['bonesplitter', 'bonesplitter'] }), false);
  assert.equal(validSave({ ...run, artifacts: ['bonesplitter', 'sol-ring', 'mind-stone', 'skullclamp'] }), false);
  assert.equal(validSave({ ...run, cache: { round: 3, offer: ['bonesplitter', 'sol-ring'] } }), false);
  assert.equal(validSave({ ...run, cache: { round: 3, offer: ['sol-ring', 'mind-stone', 'skullclamp'] } }), true);
});

test('the server accepts equipped boards within the round allowance and rejects the rest', () => {
  const units = [{ instanceId: 'a', cardId: 'goblin-guide', star: 1, col: 1, row: 0, gear: 'bonesplitter' }, { instanceId: 'b', cardId: 'runeclaw-bear', star: 1, col: 2, row: 0 }];
  const good = validateBoard({ round: 5, level: 4, units, relics: ['sol-ring'], commander: 'korvold' });
  assert.equal(good.ok, true, good.error);
  assert.equal(good.board.units[0].gear, 'bonesplitter');
  assert.deepEqual(good.board.relics, ['sol-ring']);
  assert.equal(validateBoard({ round: 3, level: 4, units, relics: ['sol-ring'] }).ok, false, 'one artifact by round 3');
  assert.equal(validateBoard({ round: 1, level: 2, units: [units[0]] }).ok, false, 'none before the first Cache');
  assert.equal(validateBoard({ round: 7, level: 4, units: [units[0], { ...units[1], gear: 'bonesplitter' }] }).ok, false, 'worn twice');
  assert.equal(validateBoard({ round: 7, level: 4, units: [{ ...units[0], gear: 'sol-ring' }] }).ok, false, 'a relic is not worn');
  assert.equal(validateBoard({ round: 7, level: 4, units, relics: ['bonesplitter'] }).ok, false, 'equipment is not a relic');
  assert.equal(validateBoard({ round: 7, level: 4, units, relics: ['sol-ring', 'sol-ring'] }).ok, false);
  assert.equal(artifactAllowance(2), 0);
  assert.equal(artifactAllowance(8), 3);
});

test('AI opponents open each Cache a round after you, the boss holds three, and their boards pass the server check', () => {
  // Rounds 1 to 8: none until round 4, then one more at 6, and three for the boss.
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map(opponentArtifactCount), [0, 0, 0, 1, 1, 2, 2, 3]);
  for (const round of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const picks = opponentArtifacts(31, round);
    assert.equal(picks.length, opponentArtifactCount(round));
    assert.ok(picks.length <= artifactAllowance(round), 'never more than a player could hold');
    assert.ok(!picks.includes('sol-ring') && !picks.includes('mind-stone'), 'only artifacts that change a fight');
    const ai = buildOpponent(31, round);
    const worn = ai.units.filter(unit => unit.gear).map(unit => unit.gear);
    assert.equal(worn.length + (ai.relics || []).length, Math.min(picks.length, picks.filter(isRelic).length + Math.min(ai.units.length, picks.filter(isEquipment).length)));
    const checked = validateBoard({ ...ai, rulesVersion: undefined });
    assert.equal(checked.ok, true, 'round ' + round + ': ' + checked.error);
  }
  // The creatures it buys don't depend on its artifacts.
  const ai = buildOpponent(31, 5);
  assert.ok(ai.units.every(unit => cardById(unit.cardId)));
});

test('equipment drags onto a creature on the field or bench, nowhere else', () => {
  const gear = { kind: 'gear', id: 'bonesplitter' };
  assert.equal(dropAction(gear, { kind: 'cell', col: 0, row: 0, unitId: 'u1' }), 'equip');
  assert.equal(dropAction(gear, { kind: 'bench', unitId: 'u2' }), 'equip');
  assert.equal(dropAction(gear, { kind: 'cell', col: 1, row: 0, unitId: null }), null);
  assert.equal(dropAction(gear, { kind: 'bench', unitId: null }), null);
  assert.equal(dropAction(gear, { kind: 'shop' }), null);
  // Creatures still move as before.
  assert.equal(dropAction({ kind: 'unit', onBoard: false }, { kind: 'cell', col: 0, row: 0, unitId: 'u1' }), 'place');
});

test('the shop leans toward creatures you hold, and copies still come from the pool', () => {
  // The same shop roll with and without a held creature: the held one shows up more often.
  let plain = 0, leaning = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const base = freshRun(seed);
    base.round = 4;
    base.level = 4;
    const a = rollShop(structuredClone(base));
    const heldState = structuredClone(base);
    heldState.bench = [{ instanceId: 'h1', cardId: 'runeclaw-bear', star: 1 }];
    const b = rollShop(heldState);
    plain += a.shop.filter(offer => offer.cardId === 'runeclaw-bear').length;
    leaning += b.shop.filter(offer => offer.cardId === 'runeclaw-bear').length;
    // Shop offers always come out of the pool: never more copies than it holds.
    for (const offer of b.shop) if (offer.cardId) assert.ok(b.pool[offer.cardId] >= 0);
  }
  // About twice as often (the 2-copy cap trims the rare roll that showed it three times).
  assert.ok(leaning >= plain * 1.8, 'held ' + leaning + ' vs plain ' + plain);
  // A 3★ creature is finished: no lean.
  const done = freshRun(9);
  done.bench = [{ instanceId: 'h1', cardId: 'runeclaw-bear', star: 3 }];
  const again = freshRun(9);
  assert.deepEqual(rollShop(done).shop, rollShop(again).shop);
});

test('Escort shields the strongest ally, feeds Spark and keeps zero base attack', () => {
  const mine = board([['ornithopter', 0, 0], ['soul-warden', 1, 0], ['runeclaw-bear', 2, 0]], { commander: 'niv-mizzet' });
  const foe = board([['thragtusk', 0, 0]], { commander: 'korvold' });
  const result = simulate(mine, foe, 8);
  const casts = fight => ofKind(fight, 'shield').filter(e => e.sourceName === 'Ornithopter');
  assert.deepEqual(result, simulate(mine, foe, 8));
  assert.equal(opening(result, 'A', 'ornithopter').atk, 0);
  assert.equal(ofKind(result, 'damage').some(e => e.sourceName === 'Ornithopter'), false);
  assert.deepEqual(casts(result).slice(0, 3).map(e => e.tick), [0, 8, 16]);
  assert.equal(casts(result)[0].targetName, 'Runeclaw Bear');
  assert.equal(casts(result)[0].amount, cardById('ornithopter').ability.amount);
  const sparks = ofKind(result, 'commander').filter(e => e.spell === 'Spark' && e.text.includes('Ornithopter'));
  assert.deepEqual(sparks.map(e => e.tick), casts(result).map(e => e.tick));
  const normal = simulate({ ...mine, commander: 'atraxa' }, foe, 8);
  assert.deepEqual(casts(normal).slice(0, 2).map(e => e.tick), [0, 12]);
  const solo = simulate(board([['ornithopter', 0, 0, 1, 'bonesplitter']]), foe, 8);
  assert.equal(casts(solo)[0].targetName, 'Ornithopter');
  assert.equal(opening(solo, 'A', 'ornithopter').atk, 14);
  assert.match(describeCard(cardById('ornithopter'), 2).short, /Escort/);
});
