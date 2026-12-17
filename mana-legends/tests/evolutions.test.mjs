// 2.13: commander evolutions after fights 3 and 6, and the switched-off spell timing prototype.
import assert from 'node:assert/strict';
import test from 'node:test';
import { COMMANDERS } from '../autobattler/commanders.mjs';
import { buildOpponent, chooseCommander, fight, fillBoard, buy, freshRun, nextRound, pickArtifact, pickEvolution, runBoard, toBoard } from '../autobattler/economy.mjs';
import { EVOLUTIONS, EVOLUTION_ROUNDS, evolutionById, evolutionOffer, evolutionsAllowed, rivalEvolutions, validEvolutions } from '../autobattler/evolutions.mjs';
import { evolutionReport } from '../autobattler/insights.mjs';
import { validateBoard } from '../autobattler/online.mjs';
import { RULES_VERSION } from '../autobattler/roster.mjs';
import { openSave } from '../autobattler/save.mjs';
import { simulate } from '../autobattler/simulate.mjs';
import { SPELL_TIMING_LIVE } from '../autobattler/timing.mjs';

let serial = 0;
function board(units, extra = {}) {
  return {
    round: 7, level: 7,
    units: units.map(([cardId, col, row, star = 2, gear]) => ({ instanceId: 'u' + serial++, cardId, star, col, row, ...(gear ? { gear } : {}) })),
    ...extra,
  };
}
const FOES = [['baneslayer-angel', 2, 0], ['craterhoof-behemoth', 3, 0], ['serra-angel', 1, 0], ['thragtusk', 4, 0], ['kitchen-finks', 2, 1], ['llanowar-elves', 3, 2]];
const foe = (extra = {}) => board(FOES, { commander: 'atraxa', ...extra });
const tagged = (result, id) => result.events.filter(event => event.evolution === id);

test('every commander has two distinct choices at each of two tiers, each with an effect and text', () => {
  assert.deepEqual(EVOLUTION_ROUNDS, [3, 6]);
  const kinds = new Set();
  for (const commander of COMMANDERS) {
    const tiers = EVOLUTIONS[commander.id];
    assert.equal(tiers.length, 2, commander.id);
    for (const options of tiers) {
      assert.equal(options.length, 2);
      assert.notEqual(options[0].effect.kind, options[1].effect.kind);
      for (const option of options) {
        assert.ok(option.name && option.text && option.icon, option.id);
        assert.ok(!/%\s*(more|stronger) (attack|life)$/i.test(option.text), 'not a bare stat bump: ' + option.id);
        kinds.add(option.effect.kind);
      }
    }
  }
  assert.equal(kinds.size, 24, 'every evolution does something of its own');
});

test('a board carries only the evolutions its round and commander allow', () => {
  assert.equal(evolutionsAllowed(3), 0);
  assert.equal(evolutionsAllowed(4), 1);
  assert.equal(evolutionsAllowed(7), 2);
  assert.deepEqual(validEvolutions('the-ur-dragon', ['ur-brood', 'ur-storm'], 7), ['ur-brood', 'ur-storm']);
  assert.deepEqual(validEvolutions('the-ur-dragon', ['ur-brood', 'ur-storm'], 5), ['ur-brood']);
  assert.deepEqual(validEvolutions('the-ur-dragon', ['ur-storm'], 7), [], 'tier order');
  assert.deepEqual(validEvolutions('korvold', ['ur-brood'], 7), [], 'another commander’s');
  const units = [{ instanceId: 'u1', cardId: 'goblin-guide', star: 1, col: 2, row: 0 }];
  assert.deepEqual(toBoard(units, 7, 4, 'korvold', [], null, ['korvold-hoard', 'korvold-gorge']).evolutions, ['korvold-hoard', 'korvold-gorge']);
  assert.equal(toBoard(units, 3, 4, 'korvold', [], null, ['korvold-hoard']).evolutions, undefined);
  const ok = validateBoard({ round: 4, level: 4, units, commander: 'korvold', evolutions: ['korvold-altar'] });
  assert.ok(ok.ok);
  assert.deepEqual(ok.board.evolutions, ['korvold-altar']);
  assert.equal(validateBoard({ round: 3, level: 4, units, commander: 'korvold', evolutions: ['korvold-altar'] }).ok, false);
  assert.equal(validateBoard({ round: 7, level: 4, units, commander: 'korvold', evolutions: 'korvold-altar' }).ok, false);
});

test('a run is offered its evolution as rounds 4 and 7 start, and cannot fight until it picks', () => {
  let state = chooseCommander(freshRun(77), 'rafiq').state;
  const offers = [];
  for (let guard = 0; guard < 60 && state.phase !== 'victory' && state.phase !== 'defeat'; guard++) {
    if (state.phase === 'resolve') { state = nextRound(state).state; continue; }
    if (state.cache) { state = pickArtifact(state, state.cache.offer[0]).state; continue; }
    if (state.evolution) {
      offers.push([state.round, state.evolution.tier]);
      assert.equal(fight(state).ok, false, 'the fight waits for the pick');
      assert.equal(pickEvolution(state, 'korvold-altar').ok, false);
      state = pickEvolution(state, state.evolution.offer[1]).state;
      continue;
    }
    for (let index = 0; index < 5; index++) { const bought = buy(state, index); if (bought.ok) state = bought.state; }
    state = fillBoard(state).state;
    state = fight(state).state;
  }
  const reached = offers.filter(([round]) => round <= state.round);
  assert.deepEqual(reached, [[4, 1], [7, 2]].filter(([round]) => round <= state.round));
  if (state.round >= 7) assert.deepEqual(state.evolutions, ['rafiq-armory', 'rafiq-undying']);
});

test('AI rivals evolve on the same schedule, and the pick is stable per seed', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const early = buildOpponent(seed, 3);
    const middle = buildOpponent(seed, 5);
    const late = buildOpponent(seed, 8);
    assert.equal(early.evolutions, undefined);
    assert.equal(middle.evolutions.length, 1);
    assert.equal(late.evolutions.length, 2);
    assert.deepEqual(validEvolutions(late.commander, late.evolutions, 8), late.evolutions);
    assert.deepEqual(rivalEvolutions(seed, 8, late.commander), late.evolutions);
  }
});

test('each evolution changes its commander’s fights and replays the same', () => {
  const allies = {
    'the-ur-dragon': [['goblin-guide', 2, 0], ['llanowar-elves', 3, 0], ['serra-angel', 1, 0], ['vampire-nighthawk', 4, 0], ['phantom-warrior', 2, 1, 2, 'bonesplitter']],
    'edgar-markov': [['bloodghast', 2, 0], ['vampire-nighthawk', 3, 0], ['child-of-night', 1, 0], ['kalitas-traitor-of-ghet', 4, 0], ['healers-hawk', 2, 1]],
    atraxa: [['serra-angel', 2, 0], ['baneslayer-angel', 3, 0], ['vampire-nighthawk', 1, 0], ['siren-stormtamer', 4, 1], ['ornithopter', 2, 1]],
    'niv-mizzet': [['young-pyromancer', 2, 1], ['guttersnipe', 3, 1], ['walking-ballista', 1, 1], ['goblin-guide', 2, 0], ['phantom-warrior', 3, 0]],
    rafiq: [['runeclaw-bear', 2, 0, 3, 'bonesplitter'], ['centaur-courser', 3, 0, 2, 'sword-of-fire-and-ice']],
    korvold: [['sakura-tribe-elder', 2, 0], ['mayhem-devil', 3, 1], ['solemn-simulacrum', 1, 0], ['thragtusk', 4, 0], ['bloodghast', 3, 0], ['goblin-guide', 2, 1]],
  };
  for (const [commander, tiers] of Object.entries(EVOLUTIONS)) {
    for (const [first, second] of [[tiers[0][0], tiers[1][0]], [tiers[0][1], tiers[1][1]]]) {
      const mine = board(allies[commander], { commander, evolutions: [first.id, second.id] });
      const plain = board(allies[commander], { commander });
      const seed = 4242;
      const rival = foe();
      const evolved = simulate(mine, rival, seed);
      assert.deepEqual(simulate(mine, rival, seed).events, evolved.events, first.id + ' replays');
      assert.deepEqual(evolved.evolutions.A, [first.id, second.id]);
      assert.notDeepEqual(simulate(plain, rival, seed).events, evolved.events, first.id + '/' + second.id + ' changes the fight');
      assert.ok(evolutionReport(evolved, 'A').every(row => row.text.startsWith(row.icon)));
    }
  }
});

test('evolution effects fire as written', () => {
  const ur = board([['goblin-guide', 2, 0], ['thragtusk', 3, 0], ['baneslayer-angel', 1, 0], ['vampire-nighthawk', 4, 0], ['kitchen-finks', 2, 1]], { commander: 'the-ur-dragon', evolutions: ['ur-brood', 'ur-storm'] });
  const brood = simulate(ur, foe(), 9);
  const whelps = brood.opening.filter(unit => unit.cardId === 'dragon-token' && unit.side === 'A');
  assert.equal(whelps.length, 1, 'four colors: one whelp');
  assert.equal(whelps[0].star, 2, 'two-star from round 6');
  assert.ok(tagged(brood, 'ur-storm').length > 0);

  const scales = simulate({ ...ur, evolutions: ['ur-rising', 'ur-scales'] }, foe(), 9);
  assert.ok(scales.opening.filter(unit => unit.side === 'A').every(unit => unit.shield >= 4 * 4 * 7));
  const fires = scales.events.filter(event => event.side === 'A' && event.spell === "Dragon's Fire").map(event => event.amount);
  const plainFire = simulate({ ...ur, evolutions: [] }, foe(), 9).events.find(event => event.side === 'A' && event.spell === "Dragon's Fire");
  assert.ok(fires.length && plainFire && fires[0] > plainFire.amount, 'Rising Fire burns hotter');
  if (fires.length >= 2) assert.ok(fires[1] > fires[0], 'and grows');

  const vamps = board([['bloodghast', 2, 0, 1], ['vampire-nighthawk', 3, 0, 1], ['child-of-night', 1, 0, 1]], { commander: 'edgar-markov', evolutions: ['edgar-bloodline', 'edgar-court'] });
  const blood = simulate(vamps, foe(), 5);
  const risen = blood.events.filter(event => event.kind === 'spawn' && /Bloodline/.test(event.text));
  assert.ok(risen.length > 0 && risen.length <= 2);
  const tokens = blood.opening.filter(unit => unit.cardId === 'vampire-token' && unit.side === 'A');
  const plainTokens = simulate({ ...vamps, evolutions: ['edgar-bloodline'] }, foe(), 5).opening.filter(unit => unit.cardId === 'vampire-token' && unit.side === 'A');
  assert.ok(tokens[0].atk > plainTokens[0].atk, 'Eternal Court grows the tokens');

  const rafiq = board([['runeclaw-bear', 2, 0, 3, 'bonesplitter']], { commander: 'rafiq', evolutions: ['rafiq-armory', 'rafiq-undying'] });
  const undying = simulate(rafiq, foe(), 3);
  assert.equal(undying.events.filter(event => event.evolution === 'rafiq-undying').length, 1, 'survives once');
  const armed = undying.opening.find(unit => unit.side === 'A').atk;
  const bare = simulate({ ...rafiq, evolutions: [] }, foe(), 3).opening.find(unit => unit.side === 'A').atk;
  assert.ok(armed > bare);

  const korvold = board([['sakura-tribe-elder', 2, 0], ['mayhem-devil', 3, 1], ['solemn-simulacrum', 1, 0], ['thragtusk', 4, 0], ['goblin-guide', 2, 1], ['wurmcoil-engine', 3, 0]], { commander: 'korvold', evolutions: ['korvold-altar', 'korvold-gorge'] });
  const altar = simulate(korvold, board(FOES, { commander: 'atraxa' }), 8);
  const sacrificed = tagged(altar, 'korvold-altar');
  assert.ok(sacrificed.length >= 1 && sacrificed.length <= 3);
});

test('a 2.11 save carries over and is offered the evolution it has passed', () => {
  const run = chooseCommander(freshRun(31), 'niv-mizzet').state;
  const old = { ...run, version: 'mana-legends-2.11.0-roles', round: 5, level: 4, xp: 10, evolutions: undefined, evolution: undefined };
  delete old.evolutions;
  delete old.evolution;
  const store = new Map([['mana-legends-save', JSON.stringify(old)]]);
  const storage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) };
  const save = openSave(storage);
  assert.equal(save.version, RULES_VERSION);
  assert.equal(save.runId, run.runId, 'the same run');
  assert.deepEqual(save.evolutions, []);
  assert.deepEqual(save.evolution, { tier: 1, offer: evolutionOffer('niv-mizzet', 1) });
  assert.deepEqual(runBoard(save).evolutions, undefined);
});

test('spell timing is a switched-off prototype: boards ignore it unless asked', () => {
  assert.equal(SPELL_TIMING_LIVE, false);
  const mine = board(FOES, { commander: 'korvold' });
  const castsAt = result => result.commanders.A.attempts;
  const rival = foe();
  const auto = simulate(mine, rival, 12);
  assert.deepEqual(castsAt(simulate({ ...mine, timing: 'early' }, rival, 12)), castsAt(auto), 'ignored while off');
  const early = simulate({ ...mine, timing: 'early' }, rival, 12, { spellTiming: true });
  const late = simulate({ ...mine, timing: 'late' }, rival, 12, { spellTiming: true });
  assert.ok(castsAt(early)[0] < castsAt(auto)[0]);
  assert.ok(castsAt(late)[0] > castsAt(auto)[0]);
  assert.deepEqual(simulate({ ...mine, timing: 'late' }, rival, 12, { spellTiming: true }).events, late.events, 'deterministic');
  assert.equal(validateBoard({ round: 4, level: 4, units: [{ instanceId: 'u1', cardId: 'goblin-guide', star: 1, col: 2, row: 0 }], commander: 'korvold', timing: 'late' }).board.timing, undefined, 'online boards drop it');
  assert.ok(evolutionById('korvold-altar'));
});
