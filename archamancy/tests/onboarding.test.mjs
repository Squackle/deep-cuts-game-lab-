import test from 'node:test';
import assert from 'node:assert/strict';
import {TITLE_REVEAL, titleRevealState, applyTitleReveal, revealedAt, TRIAL_TIPS_LEVEL} from '../onboarding.mjs';
import {createEngine} from '../engine.mjs';
import {firstFlyerWarning} from '../wave-guidance.mjs';

test('new players see only the Campaign, a quick battle and Proving Grounds; everything is back by level 3', () => {
 const one = titleRevealState(1);
 assert.equal(one.playGauntlet, true);
 assert.equal(one.playSandbox, true, 'the shared Lab smoke test enters through Proving Grounds');
 for (const id of ['playDaily', 'openCodex', 'openPerks', 'openTrials', 'playEndless']) assert.equal(one[id], false, id);
 assert.ok(Object.values(titleRevealState(3)).every(Boolean));
 assert.ok(Math.max(...Object.values(TITLE_REVEAL)) <= 3);
});

test('applying the reveal sets hidden on existing buttons and ignores missing ones', () => {
 const els = {playDaily: {hidden: false}, playEndless: {hidden: false}};
 assert.equal(applyTitleReveal(2, id => els[id]), 1);
 assert.equal(els.playDaily.hidden, false);
 assert.equal(els.playEndless.hidden, true);
});

test('the level-up banner names modes that appear at that level', () => {
 assert.deepEqual(revealedAt(2).sort(), ['Achievements', 'Codex', 'Daily Challenge', 'Star Upgrades']);
 assert.ok(revealedAt(2).includes('Achievements'));
 assert.deepEqual(revealedAt(1), []);
});

test('players who have not met Trials yet get plain flyer advice, not trial rules', () => {
 const g = createEngine(1, 'campaign', 'hollow');
 g.state.mana = 9999;
 assert.ok(g.command({type: 'build', pad: 4, kind: 'legion'}));
 assert.match(firstFlyerWarning(g, g.state, 4, {trials: true}), /trial/);
 assert.doesNotMatch(firstFlyerWarning(g, g.state, 4, {trials: false}), /trial/);
 assert.equal(TRIAL_TIPS_LEVEL, 3);
});
