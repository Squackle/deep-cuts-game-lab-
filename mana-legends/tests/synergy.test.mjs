import assert from 'node:assert/strict';
import test from 'node:test';
import { describeCard, synergyText } from '../autobattler/cardtext.mjs';
import { COMMANDERS, commanderFit, synergiesOf } from '../autobattler/commanders.mjs';
import { buy, chooseCommander, freshRun } from '../autobattler/economy.mjs';
import { LINEUP_RULES, drawLineup, leansToward, lineupShortfall } from '../autobattler/lineup.mjs';
import { ROLES, roleOf } from '../autobattler/roles.mjs';
import { UNITS, cardById } from '../autobattler/roster.mjs';

test('every creature has a job of its own and a synergy line', () => {
  for (const card of UNITS) {
    assert.ok(ROLES[roleOf(card).id], card.id + ' has a role');
    const line = describeCard(card, 1).lines.find(entry => entry.name === 'Synergy');
    assert.ok(line, card.id + ' lists its synergy');
    assert.equal(line.text, synergyText(card));
    assert.ok(synergiesOf(card).length || card.colors.length, card.id + ' feeds a commander or a color');
  }
});

test('a synergy is only listed where the commander really boosts the creature', () => {
  for (const card of UNITS) {
    for (const row of synergiesOf(card)) {
      assert.ok(commanderFit(row.commander, card, { owned: [], colors: new Set() }), card.id + ' fits ' + row.commander);
    }
  }
  // Ornithopter has no attack, so Atraxa's +attack is no synergy; her spell growing its shield is.
  const atraxa = synergiesOf(cardById('ornithopter')).find(row => row.commander === 'atraxa');
  assert.match(atraxa.text, /shields/);
  // A lifelink creature that isn't a Vampire gets nothing from Edgar.
  assert.ok(!synergiesOf(cardById('healers-hawk')).some(row => row.commander === 'edgar-markov'));
  assert.ok(synergiesOf(cardById('bloodghast')).some(row => row.commander === 'edgar-markov'));
  assert.ok(synergiesOf(cardById('phantom-warrior')).some(row => row.commander === 'rafiq'));
  assert.ok(synergiesOf(cardById('eternal-witness')).some(row => row.commander === 'korvold'));
});

test('with a commander chosen, the lineup leans toward its plan and keeps every rule', () => {
  const seeds = Array.from({ length: 300 }, (_, i) => i + 1);
  for (const commander of COMMANDERS) {
    const pool = UNITS.filter(card => leansToward(commander.id, card)).length;
    const floor = Math.min(LINEUP_RULES.leanFloor, pool - 1);
    let plain = 0, leaned = 0;
    for (const seed of seeds) {
      const a = drawLineup(seed).map(cardById);
      const b = drawLineup(seed, commander.id);
      assert.deepEqual(drawLineup(seed, commander.id), b, 'same seed and commander, same lineup');
      const cards = b.map(cardById);
      assert.equal(lineupShortfall(cards), 0, commander.id + ' seed ' + seed);
      const count = cards.filter(card => leansToward(commander.id, card)).length;
      assert.ok(count >= floor, commander.id + ' has ' + floor + ' plan creatures in seed ' + seed);
      plain += a.filter(card => leansToward(commander.id, card)).length;
      leaned += count;
    }
    if (pool > 2) assert.ok(leaned > plain, commander.id + ' leans toward its plan');
  }
});

test('picking a commander on a new run redraws its lineup, shop and rival', () => {
  for (const seed of [3, 17, 2048]) {
    const run = chooseCommander(freshRun(seed), 'edgar-markov').state;
    assert.deepEqual(run.lineup, drawLineup(seed, 'edgar-markov'));
    const allowed = new Set(run.lineup);
    for (const offer of run.shop) if (offer.cardId) assert.ok(allowed.has(offer.cardId), offer.cardId + ' is in the leaned lineup');
    for (const unit of run.opponent.units) assert.ok(allowed.has(unit.cardId));
    const again = chooseCommander(freshRun(seed), 'edgar-markov').state;
    assert.deepEqual([again.lineup, again.shop, again.opponent], [run.lineup, run.shop, run.opponent], 'deterministic');
  }
  // A run that already recruited keeps the lineup it has.
  let run = freshRun(9);
  run = buy(run, 0).state;
  const kept = chooseCommander(run, 'korvold').state;
  assert.deepEqual(kept.lineup, run.lineup);
  assert.deepEqual(kept.shop, run.shop);
});
