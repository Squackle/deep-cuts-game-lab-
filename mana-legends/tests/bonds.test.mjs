import test from 'node:test';
import assert from 'node:assert/strict';
import { BONDS, formation } from '../autobattler/bonds.mjs';
import { COMMANDERS, spellPower } from '../autobattler/commanders.mjs';
import { buildOpponent, buy, fillBoard, freshRun, nextRound, place, sell, toBoard } from '../autobattler/economy.mjs';
import { validateBoard, verifyFight } from '../autobattler/online.mjs';
import { COLORS, RULES_VERSION, UNITS, baseStats, cardById, poolMax } from '../autobattler/roster.mjs';
import { shopHints } from '../autobattler/roles.mjs';
import { openSave, SAVE_KEY, writeSave } from '../autobattler/save.mjs';
import { previewUnit, simulate } from '../autobattler/simulate.mjs';
import { resilientStorage } from '../autobattler/storage.mjs';
import { teamTraits } from '../autobattler/traits.mjs';

const mono = { W: 'healers-hawk', U: 'siren-stormtamer', B: 'child-of-night', R: 'goblin-guide', G: 'runeclaw-bear' };
const units = (cards, star = 1) => cards.map((cardId, i) => ({ cardId, star, instanceId: 'u' + (i + 1), col: i % 4, row: Math.floor(i / 4) }));
const board = (cards, commander = null, star = 1) => toBoard(units(cards, star), 4, 7, commander);
const vault = () => {
  const data = new Map();
  return { getItem: key => data.get(key) || null, setItem: (key, value) => data.set(key, value) };
};

test('all 31 palettes are reachable, order-independent, unique, and replay on the server', () => {
  assert.equal(BONDS.length, 31);
  for (const prop of ['key', 'name', 'text']) assert.equal(new Set(BONDS.map(b => b[prop])).size, 31);
  const foe = board(['thragtusk', 'rumbling-baloth', 'runeclaw-bear'], 'rafiq');
  for (let mask = 1; mask < 32; mask++) {
    const colors = COLORS.filter((_, i) => mask & (1 << i));
    const team = board(colors.map(color => mono[color]), 'the-ur-dragon', colors.length === 1 ? 2 : 1);
    const group = formation([...team.units].reverse());
    assert.equal(group.active, true);
    assert.equal(group.bond.key, colors.join(''));
    const result = simulate({ ...team, bonds: { A: 'incorrect' }, traits: [] }, foe, mask);
    assert.equal(result.bonds.A, group.key);
    assert.ok(result.log.some(line => line.includes(group.bond.text)));
    assert.deepEqual(simulate(team, foe, mask), result);
    const verified = verifyFight(validateBoard(team).board, validateBoard(foe).board, mask);
    assert.equal(verified.winner, result.winner);
    assert.equal(verified.ticks, result.ticks);
    assert.deepEqual(verified.healthLoss, result.healthLoss);
  }
});

test('each star counts for each color, while tokens and virtual pips cannot activate a bond', () => {
  const one = board(['ice-fang-coatl'], 'the-ur-dragon');
  assert.equal(formation(one.units).active, false);
  assert.deepEqual(one.traits.map(t => t.count), [0, 2, 0, 0, 2]);
  const two = units(['ice-fang-coatl'], 2);
  assert.equal(formation(two).bond.key, 'UG');
  assert.equal(formation(two).active, true);
  assert.deepEqual(teamTraits(two).map(t => t.count), [0, 2, 0, 0, 2]);
  const solo = board(['adanto-vanguard'], 'edgar-markov');
  const result = simulate(solo, one, 5);
  assert.equal(result.opening.filter(unit => unit.token).length, 2);
  assert.deepEqual(result.bonds, { A: null, B: null });
  assert.equal(validateBoard({ ...one, rulesVersion: 'stale' }).ok, false);
});

test('pre-cast inspection includes commander, star, front row, bond and tier bonuses', () => {
  const team = board(['adanto-vanguard', 'goblin-guide'], 'edgar-markov', 2);
  const foe = board(['runeclaw-bear']);
  const battle = simulate(team, foe, 99);
  const vanguard = previewUnit(team.units[0], team.units, team.commander, team.level);
  assert.equal(vanguard.shield, 36 + 16);
  for (const stat of ['hp', 'atk', 'interval', 'shield']) assert.equal(vanguard[stat], battle.opening[0][stat]);
  assert.equal(previewUnit({ ...team.units[0], row: 1 }, team.units, team.commander, team.level).shield, 36);
  assert.equal(previewUnit(units([mono.W], 2)[0], units([mono.W], 2), null, 2).shield, 60);
  const green = units([mono.G], 2);
  assert.equal(previewUnit(green[0], green, null, 2).hp, Math.round(Math.round(baseStats(cardById(mono.G), 2).hp * 1.12) * 1.18));
});

test('casting, control, first strikes and death bonds resolve through the combat log', () => {
  const foe = board(['rumbling-baloth', 'rumbling-baloth'], null, 2);
  const blue = simulate(board([mono.U, mono.U]), foe, 5);
  assert.ok(blue.events.some(event => event.ticks === 10 && event.tick === 0));
  const spell = simulate(board([mono.U, 'viashino-pyromancer'], null, 2), foe, 5);
  assert.equal(spell.log.filter(line => line.includes('Izzet echoes')).length, 3);
  const charge = simulate(board([mono.R, mono.R]), foe, 5);
  const hits = charge.events.filter(event => event.kind === 'damage' && event.side === 'B' && event.sourceId === 'u1');
  // Goblin Guide's first attack is critical (combos.mjs), so the charge bonus doubles with it.
  assert.equal(hits[0].amount, (hits[1].amount + 12) * 2);
  const redBlack = simulate(board([mono.B, mono.R]), foe, 5);
  assert.ok(redBlack.log.some(line => line.includes('Rakdos grants')));
});

test('six distinct passives and signatures have different tactical outcomes', () => {
  for (const part of ['passive', 'spell']) for (const field of ['kind', 'name', 'text']) {
    assert.equal(new Set(COMMANDERS.map(c => c[part][field])).size, 6);
  }
  const mine = ['rumbling-baloth', 'thragtusk', 'child-of-night', 'siren-stormtamer'];
  const foe = board(['rumbling-baloth', 'thragtusk', 'rumbling-baloth', 'rumbling-baloth'], null, 2);
  for (const c of COMMANDERS) {
    const result = simulate(board(mine, c.id, 2), foe, 2);
    const signature = result.events.find(e => e.spellKind === c.spell.kind);
    assert.ok(signature, c.id);
    const first = result.events.filter(e => e.tick === c.spell.first);
    switch (c.spell.kind) {
      case 'breath': assert.ok(first.filter(e => e.via === 'commander').length > 1); break;
      case 'thirst': {
        const drain = simulate(board(['bloodghast', 'runeclaw-bear'], c.id), board(['llanowar-elves', 'thragtusk']), 2);
        assert.ok(drain.log.some(line => line.includes('Blood court grants Vampires')));
        break;
      }
      case 'proliferate': assert.ok(Object.values(signature.shields).some(value => value > 0)); break;
      case 'outburst': assert.equal(signature.amount, Math.round(spellPower(c, 4) * 1.36)); break;
      case 'courage': assert.ok(result.log.some(line => line.includes('strikes twice'))); break;
      case 'fling':
        assert.ok(first.some(e => e.kind === 'death' && e.targetId === signature.allyId && e.side === 'A'));
        assert.ok(first.some(e => e.ticks === 3 && e.targetId === signature.targetId));
        break;
      default: assert.fail('Missing commander ' + c.id);
    }
  }
});

test('matching player instance IDs act independently and a wall of fliers can fight', () => {
  const team = board([mono.G]);
  const mirrored = simulate(team, team, 3);
  const hits = mirrored.events.filter(e => e.kind === 'damage');
  assert.equal(hits[0].tick, hits[1].tick);
  assert.notEqual(hits[0].side, hits[1].side);
  const flock = board(Array(8).fill('serra-angel'), null, 2);
  const result = simulate(flock, flock, 12);
  assert.ok(result.events.some(e => e.kind === 'damage' && e.tick < 10));
});

test('a kept opening pair gets a third offer, with no extra pool copies or preview mutations', () => {
  for (let seed = 1; seed <= 120; seed++) {
    let run = freshRun(seed);
    const id = run.shop.find((offer, i) => run.shop.some((other, j) => other.cardId === offer.cardId && j !== i))?.cardId;
    assert.ok(id);
    for (let i = 0; i < 2; i++) run = buy(run, run.shop.findIndex(o => !o.sold && o.cardId === id)).state;
    run = fillBoard(run).state;
    run = nextRound({ ...run, phase: 'resolve', lastResult: { winner: 'A' } }).state;
    assert.ok(run.shop.some(o => o.cardId === id));
    for (const card of UNITS) {
      const held = [...run.shop, ...run.board].filter(o => o.cardId === card.id).length;
      assert.equal(run.pool[card.id] + held, poolMax(card));
    }
    const copy = structuredClone(run);
    const hints = shopHints(run, cardById(id));
    assert.equal(hints[0].id, 'merge');
    assert.deepEqual(run, copy);
  }
});

test('fill board keeps existing pieces, prefers stars, and puts a caster behind melee', () => {
  const run = freshRun(66);
  run.board = units([mono.B]);
  run.bench = units([mono.W, 'aether-adept', mono.G]).map((u, i) => ({ ...u, instanceId: 'extra' + i, star: i ? 2 : 1 }));
  const next = fillBoard(run).state;
  assert.deepEqual(next.board[0], run.board[0]);
  assert.equal(next.board.length, 3);
  assert.equal(next.bench[0].cardId, mono.W);
  assert.equal(next.board.find(u => u.cardId === 'aether-adept').row, 2);
  assert.equal(next.board.find(u => u.cardId === mono.G).row, 0);
  assert.equal(fillBoard(next).ok, false);
  assert.equal(buildOpponent(5, 8, 'practice').boss, true);
  assert.ok(buildOpponent(5, 8, 'practice').level < buildOpponent(5, 8).level);
});

test('migrating a settled fight pays once and never repeats the loss', () => {
  const storage = vault();
  const old = { ...freshRun(9), commander: 'korvold', phase: 'resolve', version: 'mana-legends-2.2.0-diorama',
    health: 35, lastResult: { winner: 'B', events: [{ kind: 'death', side: 'A' }] } };
  storage.setItem(SAVE_KEY, JSON.stringify(old));
  const after = openSave(storage);
  assert.equal(after.version, RULES_VERSION);
  assert.equal(after.health, 35);
  assert.equal(after.round, 2);
  assert.equal(after.mana, old.mana + 5);
  assert.deepEqual(openSave(storage), after);
});

test('a large replay round-trips deterministically even when persistent storage is blocked', () => {
  const store = vault();
  let warnings = 0;
  const memory = resilientStorage(() => { throw new Error('storage denied'); }, () => warnings++);
  const team = board(Array(5).fill('baneslayer-angel'), 'atraxa', 3);
  const result = simulate(team, team, 1);
  assert.ok(JSON.stringify(result).length > 200000);
  const run = { ...freshRun(123), board: team.units, level: 7, round: 4, commander: team.commander,
    phase: 'resolve', opponent: team, nextId: 9, lastResult: result };
  for (const storage of [store, memory]) {
    writeSave(storage, run);
    assert.ok(storage.getItem(SAVE_KEY).length < 200000);
    assert.deepEqual(openSave(storage).lastResult, result);
  }
  assert.equal(warnings, 1);
});

test('a full mono-color field offers a specific swap and previews both bonds', () => {
  const run = freshRun(66);
  run.board = units([mono.R, 'young-pyromancer', 'viashino-pyromancer']);
  run.nextId = 4;
  const swap = shopHints(run, cardById(mono.U)).find(h => h.id === 'swap');
  assert.match(swap.text, /Swap out Goblin Guide.*Mono-Red → Izzet/);
  assert.equal(formation(run.board).key, 'R');
});

test('the six commanders have distinct spell and passive mechanics', () => {
  for (const key of ['spell', 'passive']) {
    assert.equal(new Set(COMMANDERS.map(c => c[key].kind)).size, COMMANDERS.length);
  }
});

test('round four can complete an unmerged pair without changing a locked shop', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const run = freshRun(seed);
    run.round = 3;
    run.phase = 'resolve';
    run.lastResult = { winner: 'A' };
    run.board = units([mono.G, mono.G]);
    run.pool[mono.G] -= 2;
    const locked = nextRound({ ...run, shopLocked: true }).state;
    assert.deepEqual(locked.shop, run.shop);
    const next = nextRound(run).state;
    assert.ok(next.shop.some(offer => offer.cardId === mono.G));
    for (const card of UNITS) {
      const copies = [...next.board, ...next.shop].filter(o => o.cardId === card.id).length;
      assert.equal(copies + next.pool[card.id], poolMax(card));
    }
  }
});

test('players and AI cap at five recruits and old packed benches keep their units', () => {
  for (let seed = 1; seed <= 40; seed++) for (let round = 1; round <= 8; round++) {
    assert.ok(buildOpponent(seed, round).units.length <= 5);
  }
  const old = freshRun(7);
  old.version = 'mana-legends-2.9.0-mastery';
  old.level = 7;
  old.round = 8;
  old.xp = 30;
  old.commander = 'atraxa';
  old.nextId = 17;
  old.board = units(UNITS.slice(0, 8).map(c => c.id));
  old.bench = UNITS.slice(8, 16).map((card, i) => ({ instanceId: 'u' + (9 + i), star: 1, cardId: card.id }));
  old.artifacts = ['bonesplitter'];
  old.board[7].gear = 'bonesplitter';
  const storage = vault();
  storage.setItem(SAVE_KEY, JSON.stringify(old));
  const after = openSave(storage);
  assert.equal(after.board.length, 5);
  assert.equal(after.bench.length, 5);
  assert.equal(after.board[0].gear, 'bonesplitter');
  assert.deepEqual(new Set([...after.bench, ...after.board, ...after.waiting].map(x => x.instanceId)), new Set([...old.bench, ...old.board].map(x => x.instanceId)));
  assert.deepEqual(openSave(storage), after);
  const freed = sell(after, after.bench[0].instanceId).state;
  assert.equal(freed.bench.length, 5);
  assert.equal(freed.bench.at(-1).instanceId, after.waiting[0].instanceId);
  assert.equal(freed.waiting.length, 5);
  assert.equal(place(after, after.bench[0].instanceId, 5, 2).ok, false);
  const four = { ...after, board: after.board.slice(0, 4) };
  const corner = place(four, four.bench[0].instanceId, 5, 2);
  assert.equal(corner.ok, true);
  assert.equal(corner.state.board.length, 5);
  const oversized = toBoard(old.board.slice(0, 8), 8, 7, old.commander);
  assert.equal(validateBoard(oversized).ok, false);
});
