import test from 'node:test';
import assert from 'node:assert/strict';
import { COMMANDERS } from '../autobattler/commanders.mjs';
import { UNITS } from '../autobattler/roster.mjs';
import { blueprintFor, instantiate, disposeRig, poseActor } from '../arena/figures.mjs';

function actorFor(card, commander) {
  return {
    cardId: card.id, commander, rig: instantiate(blueprintFor(card), { shadows: false }),
    attack: 1, phase: .7, walking: 0, enterAt: -9, finishAt: -9, castAt: -9,
  };
}

function sample(actor, time, cast = 0, cheer = 0, motion = true) {
  poseActor(actor, time, 0, cast, cheer, motion);
  actor.rig.root.updateMatrixWorld(true);
  const values = Object.values(actor.rig.bones).flatMap(b => b.matrixWorld.elements);
  assert.ok(values.every(Number.isFinite), actor.cardId);
  return values;
}

test('commanders have individual entrance, spell, finisher and victory gestures', () => {
  for (const cue of ['enter', 'spell', 'finish', 'victory']) {
    const gestures = new Set();
    for (const card of COMMANDERS) {
      const actor = actorFor(card, true);
      const time = .32;
      const rest = sample(actor, time);
      if (cue === 'enter') actor.enterAt = 0;
      if (cue === 'finish') actor.finishAt = 0;
      if (cue === 'spell') actor.castAt = 0;
      const cast = cue === 'spell' ? .95 : 0, cheer = cue === 'victory' ? 1 : 0;
      const frame = sample(actor, time, cast, cheer);
      assert.notDeepEqual(frame, rest, card.id + ' ' + cue);
      assert.deepEqual(sample(actor, time, cast, cheer), frame, 'resampling never accumulates motion');
      const body = actor.rig.bones.body;
      gestures.add([body.position.y - body.userData.rest.y, body.rotation.x, body.rotation.y, body.rotation.z].map(n => n.toFixed(4)).join('/'));
      assert.deepEqual(sample(actor, time, cast, cheer, false), sample(actor, 1.8, 0, 0, false), 'reduced motion holds the neutral pose');
      disposeRig(actor.rig);
    }
    assert.equal(gestures.size, COMMANDERS.length, cue);
  }
});

test('a strike recovers cleanly on every creature, including clockwork and flame rigs', () => {
  for (const card of UNITS) {
    const actor = actorFor(card, false);
    const before = sample(actor, .72);
    for (const attack of [.25, .5, .72]) {
      actor.attack = attack;
      assert.notDeepEqual(sample(actor, .72), before, card.id);
    }
    actor.attack = 1;
    assert.deepEqual(sample(actor, .72), before, card.id + ' settles back to rest');
    disposeRig(actor.rig);
  }
});
