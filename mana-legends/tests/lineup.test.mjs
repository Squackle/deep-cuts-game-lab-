import assert from 'node:assert/strict';
import test from 'node:test';
import { buildOpponent, buy, dailyRun, freshRun, nextRound, reroll, restart } from '../autobattler/economy.mjs';
import { LINEUP_RULES, drawLineup, lineupCards, lineupShortfall, lineupTotal, validLineup } from '../autobattler/lineup.mjs';
import { COMMANDERS, commanderFit } from '../autobattler/commanders.mjs';
import { COLORS, ECONOMY, RULES_VERSION, UNITS, cardById } from '../autobattler/roster.mjs';
import { SAVE_KEY, openSave, validSave } from '../autobattler/save.mjs';

function memory(entries = {}) {
  const map = new Map(Object.entries(entries));
  return { getItem: key => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), map };
}

test('each run draws a lineup of 24 creatures, by cost, from its seed', () => {
  assert.equal(lineupTotal(), 24);
  assert.ok(lineupTotal() < UNITS.length / 2 + 1, 'about half the roster per run');
  for (const seed of [1, 2, 77, 4096, 123456]) {
    const run = freshRun(seed);
    assert.equal(run.lineup.length, 24);
    for (const [cost, count] of Object.entries(ECONOMY.lineup)) {
      assert.equal(run.lineup.filter(id => cardById(id).cost === Number(cost)).length, count, 'cost ' + cost);
    }
    assert.deepEqual(freshRun(seed).lineup, run.lineup, 'same seed, same lineup');
    assert.deepEqual(drawLineup(seed), run.lineup);
    assert.ok(validLineup(run.lineup));
  }
  assert.notDeepEqual(freshRun(3).lineup, freshRun(4).lineup, 'runs vary');
});

test('every creature turns up across runs, and every lineup keeps the rules', () => {
  const seen = new Map();
  for (let seed = 1; seed <= 1500; seed++) {
    const lineup = drawLineup(seed);
    const cards = lineup.map(cardById);
    assert.equal(lineupShortfall(cards), 0, 'seed ' + seed);
    for (const color of COLORS) {
      assert.ok(cards.filter(card => card.colors.includes(color)).length >= LINEUP_RULES.perColor, color + ' in seed ' + seed);
      assert.ok(cards.some(card => card.cost <= 2 && card.colors.includes(color)), 'early ' + color + ' in seed ' + seed);
    }
    for (const commander of COMMANDERS) {
      const onPlan = cards.filter(card => commanderFit(commander.id, card, { owned: [], colors: new Set() })).length;
      assert.ok(onPlan >= LINEUP_RULES.perCommander, commander.id + ' has its plan in seed ' + seed);
    }
    for (const id of lineup) seen.set(id, (seen.get(id) || 0) + 1);
  }
  assert.equal(seen.size, UNITS.length, 'no creature is left out of every run');
  for (const [id, count] of seen) assert.ok(count > 1500 * .25, id + ' turns up in at least a quarter of runs');
});

test('shops offer only the run\'s lineup, through rerolls and rounds', () => {
  for (const seed of [5, 9, 31]) {
    let run = freshRun(seed);
    const allowed = new Set(run.lineup);
    run.mana = 999;
    for (let round = 0; round < 6; round++) {
      for (let roll = 0; roll < 8; roll++) {
        for (const offer of run.shop) if (offer.cardId) assert.ok(allowed.has(offer.cardId), offer.cardId + ' is in the lineup');
        run = reroll(run).state;
      }
      const bought = buy(run, run.shop.findIndex(offer => offer.cardId && !offer.sold));
      if (bought.ok) run = bought.state;
      run = { ...run, phase: 'resolve', lastResult: { winner: 'A', healthLoss: { A: 0, B: 0 }, events: [], treasure: { A: 0, B: 0 } }, record: { wins: 1, losses: 0, path: 'W' } };
      run = nextRound(run).state;
      run.mana = 999;
    }
  }
});

test('the rival recruits from the same lineup', () => {
  for (const seed of [4, 8, 15, 16]) {
    const run = freshRun(seed);
    const allowed = new Set(run.lineup);
    for (let round = 1; round <= 8; round++) {
      for (const mode of ['expedition', 'practice']) {
        const rival = buildOpponent(run.seed, round, mode, run.plane, run.lineup);
        for (const unit of rival.units) assert.ok(allowed.has(unit.cardId), unit.cardId + ' in round ' + round);
      }
    }
    for (const unit of run.opponent.units) assert.ok(allowed.has(unit.cardId));
  }
});

test('a lineup carries through a restart and is the same for everyone on a daily', () => {
  assert.deepEqual(restart(freshRun(3), 44).lineup, drawLineup(44));
  const one = dailyRun(freshRun(1), '2026-12-18');
  const two = dailyRun(freshRun(999), '2026-12-18');
  assert.deepEqual(one.lineup, two.lineup);
});

test('saves keep the lineup, refuse a broken one, and older runs keep every creature', () => {
  const run = freshRun(12);
  assert.ok(validSave(run));
  assert.ok(!validSave({ ...run, lineup: ['not-a-card'] }));
  assert.ok(!validSave({ ...run, lineup: [run.lineup[0], run.lineup[0]] }));
  assert.ok(!validSave({ ...run, lineup: [] }));
  const loaded = openSave(memory({ [SAVE_KEY]: JSON.stringify(run) }));
  assert.deepEqual(loaded.lineup, run.lineup);

  // A 2.9.4 run in progress had no lineup: it carries on with the whole roster.
  const old = freshRun(12);
  delete old.lineup;
  old.version = 'mana-legends-2.9.4-planes';
  old.commander = 'atraxa';
  const upgraded = openSave(memory({ [SAVE_KEY]: JSON.stringify(old) }), () => 3);
  assert.equal(upgraded.version, RULES_VERSION);
  assert.equal(upgraded.seed, old.seed, 'the run carries on');
  assert.equal(upgraded.lineup, undefined);
  assert.equal(lineupCards(upgraded.lineup).length, UNITS.length);

  // A 2.10.0 run keeps its lineup, team and seed under the new rules.
  const lined = freshRun(14);
  lined.version = 'mana-legends-2.10.0-lineups';
  lined.commander = 'edgar-markov';
  const kept = openSave(memory({ [SAVE_KEY]: JSON.stringify(lined) }), () => 3);
  assert.equal(kept.version, RULES_VERSION);
  assert.equal(kept.seed, lined.seed);
  assert.deepEqual(kept.lineup, lined.lineup);
});
