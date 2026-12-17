// 2.13: combo engines and the trigger queue (combos.mjs, simulate.mjs).
import assert from 'node:assert/strict';
import test from 'node:test';
import { ARCHETYPES, COMBOS, TRIGGERS, activeCombo, archetypesOf, boardArchetypes, comboLine, comboPartners } from '../autobattler/combos.mjs';
import { describeCard } from '../autobattler/cardtext.mjs';
import { buildOpponent } from '../autobattler/economy.mjs';
import { comboReport, fightInsights } from '../autobattler/insights.mjs';
import { UNITS, cardById } from '../autobattler/roster.mjs';
import { CHAIN_DEPTH, FIGHT_TRIGGERS, simulate } from '../autobattler/simulate.mjs';
import { SPAWN_TOKENS } from '../autobattler/tokens.mjs';

let serial = 0;
function board(units, extra = {}) {
  return {
    round: 4, level: 7,
    units: units.map(([cardId, col, row, star = 1, gear]) => ({ instanceId: 'u' + serial++, cardId, star, col, row, ...(gear ? { gear } : {}) })),
    ...extra,
  };
}
const combosOf = (result, cardId) => result.events.filter(event => event.combo === cardId);

test('every combo names real cards, triggers, effects and archetypes, with text and finite limits', () => {
  const effects = new Set(['ping', 'drain_weakest', 'grow', 'grow_source', 'shield_source', 'heal_weakest', 'token', 'haste_team', 'haste_self', 'stun_killer', 'crit', 'gear_boost', 'none']);
  for (const [id, combo] of Object.entries(COMBOS)) {
    const card = cardById(id);
    assert.ok(TRIGGERS[combo.on], id + ' trigger');
    assert.ok(effects.has(combo.do), id + ' effect');
    assert.ok(combo.archetypes.length && combo.archetypes.every(name => ARCHETYPES[name]), id + ' archetypes');
    assert.ok(comboLine(card, 2) && !comboLine(card, 2).includes('{'), id + ' text');
    if (activeCombo(card)) assert.ok(combo.limit.every(limit => Number.isInteger(limit) && limit > 0 && limit <= 8), id + ' limits');
    if (combo.do === 'token') assert.ok(SPAWN_TOKENS[combo.token], id + ' token');
  }
  // Every archetype has at least three creatures, so each is a real path.
  for (const name of Object.keys(ARCHETYPES)) assert.ok(UNITS.filter(card => archetypesOf(card).includes(name)).length >= 3, name);
});

test('card text shows the combo and the connections with what you hold', () => {
  const devil = describeCard(cardById('mayhem-devil'), 1, [cardById('sakura-tribe-elder'), cardById('goblin-guide')]);
  assert.match(devil.lines.find(line => line.name === 'Combo').text, /^Sacrifice · Treasure\. Whenever you make a Treasure/);
  assert.match(devil.lines.find(line => line.name === 'Connects').text, /Sakura-Tribe Elder/);
  assert.doesNotMatch(devil.lines.find(line => line.name === 'Connects').text, /Goblin Guide/);
  assert.deepEqual(comboPartners(cardById('runeclaw-bear'), [cardById('stoneforge-mystic')]).map(card => card.id), ['stoneforge-mystic']);
  assert.deepEqual(boardArchetypes(['mayhem-devil', 'solemn-simulacrum', 'goblin-guide'].map(cardById)).map(entry => entry.id), ['sacrifice', 'treasure']);
});

test('Treasure combos fire for every Treasure, even past the mana cap', () => {
  const result = simulate(
    board([['mayhem-devil', 2, 2, 2], ['solemn-simulacrum', 0, 0], ['solemn-simulacrum', 1, 0], ['sakura-tribe-elder', 3, 0], ['llanowar-elves', 4, 2]]),
    board([['craterhoof-behemoth', 2, 0, 2], ['thragtusk', 3, 0, 2], ['wurmcoil-engine', 1, 0, 2]]),
    7,
  );
  assert.ok(result.treasure.A <= 4);
  const devil = combosOf(result, 'mayhem-devil');
  assert.ok(devil.length >= 3, 'Mayhem Devil answers each Treasure');
  assert.ok(devil.length <= 5, 'within its 2-star limit');
  assert.ok(result.combos.A.some(row => row.cardId === 'mayhem-devil' && row.damage > 0));
});

test('lifegain, shield, death and token combos fire through the queue', () => {
  const life = simulate(
    board([['healers-hawk', 2, 1], ['child-of-night', 2, 0], ['sheoldred-the-apocalypse', 3, 0], ['soul-warden', 1, 1]]),
    board([['rumbling-baloth', 2, 0], ['centaur-courser', 3, 0]]),
    3,
  );
  assert.ok(combosOf(life, 'healers-hawk').length > 0);
  assert.ok(combosOf(life, 'sheoldred-the-apocalypse').length > 0);
  // A combo never answers its own effect: Child of Night's drain does not loop on itself.
  assert.ok(combosOf(life, 'child-of-night').length <= 3);

  const shields = simulate(
    board([['siren-stormtamer', 1, 1], ['serra-angel', 2, 0], ['ornithopter', 3, 1], ['baneslayer-angel', 3, 0]]),
    board([['hellrider', 2, 0, 2], ['goblin-guide', 3, 0, 2], ['bloodbraid-elf', 1, 0, 2]]),
    4,
  );
  assert.ok(combosOf(shields, 'siren-stormtamer').some(event => event.kind === 'shield'));
  assert.ok(combosOf(shields, 'serra-angel').length > 0);

  const tusk = simulate(board([['thragtusk', 2, 0], ['craterhoof-behemoth', 3, 0]]), board([['baneslayer-angel', 2, 0, 3], ['serra-angel', 3, 0, 3]]), 5);
  const beast = tusk.events.find(event => event.kind === 'spawn' && event.unit.cardId === 'beast-token');
  assert.ok(beast, 'Thragtusk leaves a Beast');
  // The Craterhoof (if still standing) pumps the new token.
  const hoof = combosOf(tusk, 'craterhoof-behemoth');
  if (hoof.length) assert.equal(hoof[0].allyId, beast.targetId);
});

test('critical hits double damage for the assassins, and equipment champions get more from gear', () => {
  const guide = simulate(board([['goblin-guide', 2, 0]]), board([['rumbling-baloth', 2, 0]]), 2);
  const hits = guide.events.filter(event => event.kind === 'damage' && event.side === 'B');
  assert.ok(guide.events.some(event => event.crit), 'first attack is critical');
  assert.equal(hits[0].amount, hits[1].amount * 2);
  const phantom = simulate(board([['phantom-warrior', 2, 0]]), board([['rumbling-baloth', 2, 0], ['llanowar-elves', 2, 2]]), 2);
  const crits = phantom.events.filter(event => event.crit);
  assert.ok(crits.length > 0 && crits.every(event => /Llanowar/.test(event.text)), 'crits land on the back row only');
  const bear = simulate(board([['runeclaw-bear', 2, 0, 1, 'bonesplitter']]), board([['rumbling-baloth', 2, 0]]), 2);
  const plain = simulate(board([['goblin-guide', 2, 0, 1, 'bonesplitter']]), board([['rumbling-baloth', 2, 0]]), 2);
  const gain = (result, id) => result.opening.find(unit => unit.cardId === id).atk;
  const without = simulate(board([['runeclaw-bear', 2, 0]]), board([['rumbling-baloth', 2, 0]]), 2);
  assert.equal(gain(bear, 'runeclaw-bear') - gain(without, 'runeclaw-bear'), 21);
  assert.ok(gain(plain, 'goblin-guide') > 0);
});

test('Eternal Witness returns two creatures at 3 stars, one below', () => {
  const returns = star => simulate(
    board([['eternal-witness', 2, 2, star], ['goblin-guide', 1, 0], ['typhoid-rats', 2, 0], ['llanowar-elves', 3, 0]]),
    board([['baneslayer-angel', 2, 0, 3], ['craterhoof-behemoth', 3, 0, 3]]),
    6,
  ).events.filter(event => event.kind === 'spawn' && /returns/.test(event.text)).length;
  assert.ok(returns(1) <= 1);
  assert.equal(returns(3), 2);
});

test('the trigger queue is deterministic, bounded, and reported after the fight', () => {
  const engines = ['mayhem-devil', 'bloodghast', 'guttersnipe', 'young-pyromancer', 'soul-warden', 'sheoldred-the-apocalypse', 'healers-hawk', 'child-of-night', 'craterhoof-behemoth'];
  const a = board(engines.map((id, index) => [id, index % 6, Math.floor(index / 6), 3]), { commander: 'niv-mizzet', level: 9 });
  const b = board(['kalitas-traitor-of-ghet', 'wurmcoil-engine', 'thragtusk', 'solemn-simulacrum', 'sakura-tribe-elder', 'murderous-redcap', 'restoration-angel', 'siren-stormtamer', 'serra-angel']
    .map((id, index) => [id, index % 6, Math.floor(index / 6), 3]), { commander: 'korvold', level: 9 });
  const one = simulate(a, b, 99);
  const two = simulate(a, b, 99);
  assert.deepEqual(one.events, two.events, 'same seed, same events');
  const triggers = one.combos.A.concat(one.combos.B).reduce((sum, row) => sum + row.fires, 0);
  assert.ok(triggers > 10, 'a combo-heavy mirror fires plenty');
  assert.ok(triggers < FIGHT_TRIGGERS);
  assert.ok(CHAIN_DEPTH >= 8);
  assert.ok(Number.isInteger(one.loops));
  const report = comboReport(one, 'A');
  assert.ok(report.length && report.every(row => /fired \d+ time/.test(row.text)));
  assert.ok(fightInsights(one, 'A').lines.some(line => /combos fired/.test(line.text)) || fightInsights(one, 'B').lines.some(line => /combos fired/.test(line.text)));
});

test('AI boards with combos replay identically and stay within the trigger budget', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const a = buildOpponent(seed, 7);
    const b = buildOpponent(seed + 500, 7);
    const one = simulate(a, b, seed * 13);
    assert.deepEqual(simulate(a, b, seed * 13).events, one.events);
    assert.equal(one.loops, 0, 'ordinary boards never hit the loop guard');
  }
});
