import test from 'node:test';
import assert from 'node:assert/strict';
import { UNITS, cardById } from '../autobattler/roster.mjs';
import { COMMANDERS, VAMPIRE_TOKEN } from '../autobattler/commanders.mjs';
import { SPAWN_TOKENS } from '../autobattler/tokens.mjs';
import { ARTIFACTS } from '../autobattler/artifacts.mjs';
import { artifactBlueprint } from '../arena/artifact-models.mjs';
import { blueprintFor, instantiate, disposeRig, muzzle, pose, triangleCount } from '../arena/figures.mjs';

const rest = { attack: 1, cast: 0, walking: 0, hit: 0, phase: .8, cheer: 0 };
const strike = { ...rest, attack: .6, cast: .7 };

function checkMesh(id, blueprint) {
  for (const bone of blueprint.bones) {
    for (const mesh of [bone.solid, bone.glow]) {
      if (!mesh) continue;
      const { position, normal, color } = mesh.attributes;
      for (const attr of [position, normal, color]) {
        assert.equal(attr.count, position.count, id);
        assert.ok(attr.array.every(Number.isFinite), id + ' ' + bone.name);
      }
      assert.ok(mesh.index.array.every(i => i < position.count), id + ' valid triangle indices');
    }
  }
}

test('all miniatures, including the summon tokens, have valid geometry and finite animation transforms', () => {
  for (const card of [...UNITS, ...COMMANDERS, ...Object.values(SPAWN_TOKENS), VAMPIRE_TOKEN]) {
    for (const tier of [1, 2, 3]) {
      const bp = blueprintFor(card, tier);
      checkMesh(card.id, bp);
      const rig = instantiate(bp, { shadows: false });
      for (const action of [rest, strike, { ...rest, walking: 1 }, { ...rest, hit: 1 }, { ...rest, cheer: 1 }]) {
        pose(rig, action, .413);
        rig.root.updateMatrixWorld(true);
        rig.root.traverse(part => assert.ok(part.matrixWorld.elements.every(Number.isFinite), card.id));
      }
      disposeRig(rig);
    }
  }
  for (const item of ARTIFACTS) checkMesh(item.id, artifactBlueprint(item.id));
});

test('the existing Young Pyromancer recruit casts from its moving palm and shares no pose state', () => {
  const card = cardById('young-pyromancer');
  assert.equal(UNITS.filter(entry => entry.id === card.id).length, 1);
  const token = SPAWN_TOKENS[card.ability.token];
  assert.equal(token.id, 'elemental-token');
  assert.ok(blueprintFor(token).bones.some(b => b.name === 'sparkL' && b.glow));
  const bp = blueprintFor(card);
  const rig = instantiate(bp), other = instantiate(bp);
  assert.equal(rig.bones.ember.parent, rig.bones.armL);
  assert.equal(rig.bones.ponytail.parent, rig.bones.head);
  assert.ok(triangleCount(blueprintFor(card, 3)) > triangleCount(bp));
  pose(rig, rest, 0);
  pose(other, rest, 0);
  const from = muzzle(rig);
  assert.ok(from.x < 0 && from.z > .1);
  rig.root.position.set(3, 0, 6);
  rig.root.rotation.y = 1.4;
  assert.ok(muzzle(rig).distanceTo(from) < 1e-6, 'emission stays relative to the actor');
  pose(rig, strike, .5);
  assert.ok(muzzle(rig).distanceTo(from) > .04);
  assert.ok(muzzle(other).distanceTo(from) < 1e-6);
  disposeRig(rig);
  disposeRig(other);
});

test('Thopters use the mechanical flight rig at every tier and leave the hawk unchanged', () => {
  const hawk = blueprintFor(cardById('healers-hawk'));
  assert.equal(hawk.spec.plan, 'bird');
  assert.ok(hawk.decals.some(d => d.kind === 'eyes'));
  // Check the named recipe and type-line fallback independently. An explicit
  // Thopter token must also work in rosters without an Ornithopter shop slot.
  const cards = [...UNITS.filter(c => c.id === 'ornithopter'), {
    id: 'test-thopter', typeLine: 'Token Artifact Creature — Thopter', keywords: ['flying'],
  }];
  for (const card of cards) {
    for (const star of [1, 2, 3]) {
      const bp = blueprintFor(card, star);
      assert.equal(bp.spec.plan, 'thopter');
      assert.ok(bp.spec.flying);
      assert.notEqual(bp.spec.attack, 'peck');
      assert.deepEqual(bp.decals, []);
      const rig = instantiate(bp);
      const { drive, sailL, sailR, vaneL, vaneR, head, legL, legR } = rig.bones;
      assert.ok(!head && !legL && !legR);
      pose(rig, rest, 0);
      const start = [drive, sailL, vaneL].map(part => part.rotation.z);
      pose(rig, rest, .17);
      for (const [i, part] of [drive, sailL, vaneL].entries()) assert.notEqual(part.rotation.z, start[i]);
      assert.equal(sailL.rotation.z, -sailR.rotation.z);
      assert.equal(vaneL.rotation.z, -vaneR.rotation.z);
      assert.notEqual(sailL.rotation.z, vaneL.rotation.z);
      disposeRig(rig);
    }
  }
});
