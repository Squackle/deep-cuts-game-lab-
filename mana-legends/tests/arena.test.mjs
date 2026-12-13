import assert from 'node:assert/strict';
import test from 'node:test';
import { COMMANDERS, commanderById, spellPower } from '../autobattler/commanders.mjs';
import { chooseCommander, freshRun } from '../autobattler/economy.mjs';
import { validateBoard, verifyFight } from '../autobattler/online.mjs';
import { BALANCE, cardById } from '../autobattler/roster.mjs';
import { fieldCell, reachOf, simulate, stepTicks } from '../autobattler/simulate.mjs';

const unit = (cardId, star, col, row, instanceId = cardId + col + row) => ({ instanceId, cardId, star, col, row });
const board = (units, commander, round = 1) => ({ round, level: 4, units, ...(commander ? { commander } : {}) });

// Replays move events to track where every creature stands.
function positions(result) {
  const at = new Map(result.opening.map(entry => [entry.key ?? entry.instanceId ?? entry.id, { x: entry.x, y: entry.y }]));
  return { at, moves: result.events.filter(event => event.kind === 'move') };
}

test('board cells map onto one shared 4 by 8 field', () => {
  assert.deepEqual(fieldCell('A', 0, 0), { x: 0, y: 3 });
  assert.deepEqual(fieldCell('A', 3, 3), { x: 3, y: 0 });
  assert.deepEqual(fieldCell('B', 0, 0), { x: 0, y: 4 });
  assert.deepEqual(fieldCell('B', 2, 3), { x: 2, y: 7 });
  assert.equal(reachOf(cardById('llanowar-elves')), 3);
  assert.equal(reachOf(cardById('thundermaw-hellkite')), 2);
  assert.equal(reachOf(cardById('runeclaw-bear')), 1);
  assert.equal(stepTicks(cardById('runeclaw-bear')), BALANCE.walkStep);
  assert.equal(stepTicks(cardById('goblin-guide')), BALANCE.hasteStep);
  assert.equal(stepTicks(cardById('serra-angel')), BALANCE.flyStep);
});

test('melee creatures walk one cell at a time before they fight', () => {
  const result = simulate(board([unit('runeclaw-bear', 1, 1, 2, 'a1')]), board([unit('runeclaw-bear', 1, 1, 2, 'b1')]), 7);
  const moves = result.events.filter(event => event.kind === 'move');
  assert.ok(moves.length >= 2, 'expected the bears to close the gap');
  const last = new Map([['a1', fieldCell('A', 1, 2)], ['b1', fieldCell('B', 1, 2)]]);
  const lastTick = new Map();
  for (const move of moves) {
    const from = last.get(move.sourceId);
    assert.equal(Math.max(Math.abs(from.x - move.x), Math.abs(from.y - move.y)), 1, 'one cell per step');
    if (lastTick.has(move.sourceId)) assert.ok(move.tick - lastTick.get(move.sourceId) >= BALANCE.walkStep);
    last.set(move.sourceId, { x: move.x, y: move.y });
    lastTick.set(move.sourceId, move.tick);
  }
  const firstHit = result.events.find(event => event.kind === 'damage');
  assert.ok(firstHit.tick > moves[0].tick, 'nobody hits before walking into reach');
  assert.equal(firstHit.via, 'melee');
  const a = last.get('a1'), b = last.get('b1');
  assert.ok(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 1, 'melee hits come from an adjacent cell');
  assert.ok(positions(result).moves.length === moves.length);
});

test('casters shoot from range without walking', () => {
  // Llanowar Elves (a Druid) on the front row is three cells from a bear on the enemy back row.
  const result = simulate(board([unit('llanowar-elves', 1, 0, 0, 'elf')]), board([unit('runeclaw-bear', 1, 0, 2, 'bear')]), 3);
  const shot = result.events.find(event => event.kind === 'damage' && event.sourceId === 'elf');
  assert.ok(shot);
  assert.equal(shot.via, 'shot');
  assert.ok(!result.events.some(event => event.kind === 'move' && event.sourceId === 'elf' && event.tick < shot.tick));
});

test('commanders cast their spell on schedule, scaled by round', () => {
  for (const commander of COMMANDERS) {
    const round = 3;
    const mine = board([unit('thragtusk', 1, 1, 1, 'a1'), unit('rumbling-baloth', 1, 2, 1, 'a2')], commander.id, round);
    const theirs = board([unit('thragtusk', 1, 1, 1, 'b1'), unit('rumbling-baloth', 1, 2, 1, 'b2')], null, round);
    const result = simulate(mine, theirs, 11);
    const casts = result.events.filter(event => event.kind === 'commander');
    assert.ok(casts.length >= 1, commander.name + ' never cast');
    assert.equal(casts[0].tick, commander.spell.first);
    assert.equal(casts[0].side, 'A');
    assert.equal(casts[0].spell, commander.spell.name);
    assert.equal(casts[0].amount, spellPower(commander, round));
    if (casts[1]) assert.equal(casts[1].tick - casts[0].tick, commander.spell.every);
    assert.equal(result.commanders.A.id, commander.id);
    assert.equal(result.commanders.B ?? null, null);
  }
});

test('Edgar Markov opens with a lifelink Vampire token', () => {
  const result = simulate(board([unit('runeclaw-bear', 1, 0, 0, 'a1')], 'edgar-markov'), board([unit('runeclaw-bear', 1, 0, 0, 'b1')]), 2);
  const token = result.opening.find(entry => entry.token);
  assert.ok(token, 'no token in the opening');
  assert.equal(token.side, 'A');
  assert.ok(result.events.some(event => event.kind === 'heal' && event.sourceId === token.instanceId), 'the token has lifelink');
  const plain = simulate(board([unit('runeclaw-bear', 1, 0, 0, 'a1')]), board([unit('runeclaw-bear', 1, 0, 0, 'b1')]), 2);
  assert.equal(plain.opening.some(entry => entry.token), false);
});

test('fights with commanders replay exactly and last long enough to watch', () => {
  const mine = board([unit('serra-angel', 1, 0, 1), unit('goblin-guide', 2, 1, 0), unit('llanowar-elves', 1, 2, 2)], 'the-ur-dragon', 4);
  const theirs = board([unit('thragtusk', 1, 1, 0), unit('vampire-nighthawk', 1, 2, 1), unit('reflector-mage', 1, 3, 3)], 'atraxa', 4);
  const one = simulate(mine, theirs, 99);
  assert.deepEqual(simulate(mine, theirs, 99), one);
  assert.deepEqual(verifyFight(mine, theirs, 99), { winner: one.winner, healthLoss: one.healthLoss, survivors: one.survivors, round: one.round, ticks: one.ticks });
  assert.ok(one.ticks >= 30, 'fight over in ' + one.ticks + ' ticks');
  assert.ok(one.ticks <= BALANCE.maxTicks);
});

test('the server accepts a known commander and refuses an unknown one', () => {
  const units = [unit('runeclaw-bear', 1, 0, 0, 'u1')];
  const ok = validateBoard({ round: 1, level: 2, units, commander: 'atraxa' });
  assert.equal(ok.ok, true);
  assert.equal(ok.board.commander, 'atraxa');
  assert.equal(validateBoard({ round: 1, level: 2, units }).ok, true);
  assert.equal(validateBoard({ round: 1, level: 2, units, commander: 'not-a-commander' }).ok, false);
});

test('a run picks its commander once', () => {
  const run = freshRun(5);
  assert.equal(run.commander, null);
  const picked = chooseCommander(run, 'edgar-markov');
  assert.equal(picked.ok, true);
  assert.equal(picked.state.commander, 'edgar-markov');
  assert.equal(chooseCommander(picked.state, 'atraxa').ok, false);
  assert.equal(chooseCommander(run, 'nobody').ok, false);
  assert.ok(commanderById('the-ur-dragon'));
});
