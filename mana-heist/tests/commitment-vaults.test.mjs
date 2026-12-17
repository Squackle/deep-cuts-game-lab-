import assert from 'node:assert/strict';
import {test} from 'node:test';
import {VAULTS, attemptSummary, meetsTarget, vaultActionLabel} from '../src/commitment-vaults.js';
import {exploreVault, graphSignature} from '../src/commitment-vault-graph.js';
import {assertPhysicalLibraryState} from '../src/engine.js';
import {createWorkbench} from '../src/physical-library-workbench.js';

function play(game, level, ...route) {
  for (const pattern of route) {
    const action = game.choices.find(a => Object.entries(pattern).every(([key, value]) => a[key] === value));
    assert.ok(action, JSON.stringify(pattern));
    assert.equal(game.move(action).ok, true);
    assert.equal(assertPhysicalLibraryState(level, game.state), true);
  }
}

test('Quick Turn: the two obvious lines each miss the target that one insight reaches', () => {
  const level = VAULTS[0];
  const fast = createWorkbench(level);
  play(fast, level,
    {type: 'fetch', targetId: 'vents', shock: true}, {type: 'tap', id: 'vents', color: 'R'},
    {type: 'tap', id: 'wastes'}, {type: 'cast', untapId: 'vents'}, {type: 'tap', id: 'vents', color: 'U'}, {type: 'cast'});
  assert.ok(fast.done);
  assert.deepEqual([fast.state.turn, fast.state.life], [1, 1]);
  const economical = createWorkbench(level);
  play(economical, level,
    {type: 'fetch', targetId: 'mountain'}, {type: 'tap', id: 'mountain'},
    {type: 'tap', id: 'wastes'}, {type: 'cast', untapId: 'wastes'},
    {type: 'play', id: 'chamber', returnId: 'wastes'}, {type: 'end'},
    {type: 'tap', id: 'chamber'}, {type: 'cast'});
  assert.ok(economical.done);
  assert.deepEqual([economical.state.turn, economical.state.life], [2, 3]);
  assert.equal(meetsTarget(level, fast.state), false);
  assert.equal(meetsTarget(level, economical.state), false);
  const insight = createWorkbench(level);
  play(insight, level,
    {type: 'fetch', targetId: 'mountain'}, {type: 'tap', id: 'wastes'}, {type: 'play', id: 'chamber', returnId: 'wastes'},
    {type: 'tap', id: 'mountain'}, {type: 'cast', untapId: 'chamber'}, {type: 'tap', id: 'chamber'}, {type: 'cast'});
  assert.ok(insight.done);
  assert.deepEqual([insight.state.turn, insight.state.life], [1, 3]);
  assert.equal(meetsTarget(level, insight.state), true);
  assert.ok(insight.state.hand.includes('wastes'));
});

test('Return Address punishes the wrong land drop and Undo restores the physical state', () => {
  const level = VAULTS[1];
  const game = createWorkbench(level);
  play(game, level, {type: 'fetch', targetId: 'island'}, {type: 'tap', id: 'island'}, {type: 'tap', id: 'reef', color: 'C'}, {type: 'cast'});
  const window = game.state;
  play(game, level, {type: 'play', id: 'wastes'}, {type: 'end'}, {type: 'play', id: 'chamber', returnId: 'island'},
    {type: 'tap', id: 'reef', color: 'R'}, {type: 'tap', id: 'wastes'});
  assert.equal(game.done, false);
  assert.equal(game.choices.some(move => move.type === 'cast' || move.type === 'end'), false);
  for (let i = 0; i < 5; i++) game.undo();
  assert.equal(game.state, window);
  play(game, level, {type: 'play', id: 'chamber', returnId: 'island'}, {type: 'end'}, {type: 'play', id: 'wastes'},
    {type: 'tap', id: 'chamber'}, {type: 'tap', id: 'reef', color: 'R'}, {type: 'tap', id: 'wastes'}, {type: 'cast'});
  assert.ok(game.done);
  assert.equal(game.state.life, 2);
  assert.ok(game.state.graveyard.includes('tarn'));
  assert.ok(game.state.hand.includes('island'));
  assert.ok(!game.state.libraryAvailable.includes('island'));
});

test('visible action labels disclose actual costs and cast targets', () => {
  const level = VAULTS[0];
  const game = createWorkbench(level);
  assert.equal(vaultActionLabel(level, game.state, game.choices.find(a => a.targetId === 'vents' && a.shock)),
    'Fetch Steam Vents · untapped · pay 3 life');
  play(game, level, {type: 'fetch', targetId: 'vents', shock: true}, {type: 'tap', id: 'vents', color: 'R'}, {type: 'tap', id: 'wastes'});
  assert.ok(game.choices.some(a => /Rewind ward.*untap Steam Vents/.test(vaultActionLabel(level, game.state, a))));
});

const outcomes = list => list.map(o => o.turn + ':' + o.life);

test('vault graphs are complete and their measurements ignore action enumeration order', () => {
  for (const level of VAULTS) {
    const forward = exploreVault(level), backward = exploreVault(level, {reverse: true});
    assert.equal(forward.complete, true, level.id);
    assert.deepEqual(graphSignature(backward), graphSignature(forward), level.id);
  }
});

test('each vault target is exactly the best reachable result, so no better line hides behind it', () => {
  for (const level of VAULTS) {
    const report = exploreVault(level);
    assert.deepEqual(outcomes(report.outcomes), [level.target.turn + ':' + level.target.life], level.id);
  }
});

test('Quick Turn: paying 3 life for an untapped Steam Vents commits to missing the target', () => {
  const report = exploreVault(VAULTS[0]);
  const shock = report.firstMoves.find(m => m.action.type === 'fetch' && m.action.shock);
  assert.deepEqual(outcomes(shock.front), ['1:1']);
  const wait = report.firstMoves.find(m => m.action.type === 'end');
  assert.deepEqual(outcomes(wait.front), ['2:3']);
  assert.ok(report.commitmentPoints > 0);
});

test('Return Address: most first moves already lose, including the tempting Wastes land drop', () => {
  const report = exploreVault(VAULTS[1]);
  const live = report.firstMoves.filter(m => m.wins);
  assert.equal(report.firstMoves.length, 11);
  assert.equal(live.length, 3);
  assert.equal(report.firstMoves.find(m => m.action.type === 'play' && m.action.id === 'wastes').wins, false);
  assert.ok(report.losingChoices >= report.firstMoves.length - live.length);
});

test('an exhausted state budget reports no outcome or trap claims', () => {
  const report = exploreVault(VAULTS[1], {maxStates: 50});
  assert.equal(report.complete, false);
  assert.equal('outcomes' in report, false);
  assert.equal('commitmentPoints' in report, false);
});

test('attempt summary is a plain line the player can choose to share', () => {
  const level = VAULTS[0];
  const line = attemptSummary(level, {turn: 1, life: 3}, {restarts: 0, undos: 2, hints: 1, seconds: 95});
  assert.equal(line, 'The Quick Turn · turn 1 · 3 life · target met · first attempt · 2 undos · 1 hint · 1:35');
  assert.match(attemptSummary(level, {turn: 2, life: 3}, {restarts: 1, undos: 1, hints: 0, seconds: 5}),
    /target missed · 1 restart · 1 undo · 0 hints · 0:05$/);
});
