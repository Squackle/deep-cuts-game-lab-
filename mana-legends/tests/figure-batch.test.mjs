// Figures draw as one rigid skin (arena/figures.mjs, "one draw per figure").
// No GPU here, so these tests run the skinning shader's math on the CPU: every
// vertex, read through the bone texture the way the shader reads it, must land
// exactly where the old one-mesh-per-bone figure put it, in every pose.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.mjs';
import { UNITS } from '../autobattler/roster.mjs';
import { COMMANDERS, VAMPIRE_TOKEN } from '../autobattler/commanders.mjs';
import { SPAWN_TOKENS } from '../autobattler/tokens.mjs';
import { ARTIFACTS } from '../autobattler/artifacts.mjs';
import { artifactBlueprint } from '../arena/artifact-models.mjs';
import { blueprintFor, instantiate, disposeRig, pose, setFigureBatching } from '../arena/figures.mjs';

const POSES = [
  [{ attack: 1, cast: 0, walking: 0, hit: 0, phase: .8, cheer: 0 }, .413],
  [{ attack: .6, cast: .7, walking: 0, hit: 0, phase: .2, cheer: 0 }, 1.7],
  [{ attack: 1, cast: 0, walking: 1, hit: .5, phase: .5, cheer: 0 }, 2.9],
  [{ attack: 1, cast: 0, walking: 0, hit: 0, phase: .1, cheer: 1 }, .05],
];

// A holder like the board's: moved, turned and scaled.
function place(rig) {
  const holder = new THREE.Group();
  holder.position.set(1.3, .2, -.7);
  holder.rotation.y = .6;
  holder.scale.setScalar(1.12);
  holder.add(rig.root);
  rig.root.scale.setScalar(1.06);
  return holder;
}

const meshes = rig => { const out = []; rig.root.traverse(o => { if (o.isMesh) out.push(o); }); return out; };

// World positions of the old per-bone meshes, keyed by bone name and kind.
function partsWorld(rig, blueprint) {
  const out = new Map();
  for (const bone of blueprint.bones) {
    for (const mesh of rig.bones[bone.name].children.filter(o => o.isMesh && !o.isSkinnedMesh)) {
      const kind = mesh.material.isMeshBasicMaterial ? 'glow' : 'solid';
      const pos = mesh.geometry.attributes.position, v = new THREE.Vector3(), list = [];
      for (let i = 0; i < pos.count; i++) list.push(v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).clone());
      out.set(bone.name + ':' + kind, list);
    }
  }
  return out;
}

// The shader: modelMatrix * bindMatrixInverse * (sum of weighted bone matrices,
// each fetched as 4 texels of the bone texture) * bindMatrix * position.
function skinWorld(mesh) {
  const skeleton = mesh.skeleton;
  skeleton.update();
  if (!skeleton.boneTexture) skeleton.computeBoneTexture();
  skeleton.update();
  const tex = skeleton.boneTexture.image, size = tex.width;
  const boneMatrix = i => {
    const m = new THREE.Matrix4(), j = i * 4, x = j % size, y = Math.floor(j / size);
    const at = (y * size + x) * 4;
    return m.fromArray(tex.data, at);
  };
  const pos = mesh.geometry.attributes.position, idx = mesh.geometry.attributes.skinIndex, w = mesh.geometry.attributes.skinWeight;
  const out = [], v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    assert.equal(w.getX(i), 1, 'one bone per vertex, at full weight');
    assert.equal(w.getY(i) + w.getZ(i) + w.getW(i), 0);
    const skin = boneMatrix(idx.getX(i));
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix).applyMatrix4(skin).applyMatrix4(mesh.bindMatrixInverse).applyMatrix4(mesh.matrixWorld);
    out.push(v.clone());
  }
  return out;
}

function check(id, blueprint) {
  setFigureBatching(false);
  const plain = instantiate(blueprint, { shadows: true });
  setFigureBatching(true);
  const rig = instantiate(blueprint, { shadows: true });
  const holders = [place(plain), place(rig)];
  const skins = meshes(rig).filter(m => m.isSkinnedMesh);
  const before = meshes(plain).length, after = meshes(rig).length;
  for (const [action, t] of POSES) {
    for (const r of [plain, rig]) {
      if (!blueprint.spec.prop) pose(r, action, t);
      else r.root.rotation.set(t * .3, t, 0);
    }
    for (const h of holders) h.updateMatrixWorld(true);
    const want = partsWorld(plain, blueprint);
    // Meshes the batch left on their bones (faces) must match one to one.
    for (const [key, list] of partsWorld(rig, blueprint)) {
      const ref = want.get(key);
      assert.ok(ref, id + ' ' + key);
      list.forEach((p, i) => assert.ok(p.distanceTo(ref[i]) < 1e-5, id + ' ' + key));
      want.delete(key);
    }
    for (const skin of skins) {
      const kind = skin.material.isMeshBasicMaterial ? 'glow' : 'solid';
      const got = skinWorld(skin);
      const counts = blueprint.bones.map(bone => bone[kind]?.attributes.position.count || 0);
      let at = 0;
      for (const bone of blueprint.batch[kind === 'glow' ? 'glow' : 'body'].bones) {
        const name = blueprint.bones[bone].name, ref = want.get(name + ':' + kind);
        assert.ok(ref, id + ' ' + name + ' was drawn on its own before');
        assert.equal(ref.length, counts[bone]);
        for (let i = 0; i < ref.length; i++) {
          const d = got[at + i].distanceTo(ref[i]);
          assert.ok(d < 1e-4, `${id} ${name} vertex ${i} off by ${d}`);
        }
        at += ref.length;
        want.delete(name + ':' + kind);
      }
      assert.equal(at, got.length);
    }
    assert.equal(want.size, 0, id + ' every part is drawn once: ' + [...want.keys()].join(', '));
  }
  // Shadows: the body casts, the glow does not, as before.
  for (const skin of skins) assert.equal(skin.castShadow, !skin.material.isMeshBasicMaterial);
  disposeRig(plain); disposeRig(rig);
  return { before, after };
}

test('a batched figure poses exactly like the one-mesh-per-bone figure, every card and tier', () => {
  let before = 0, after = 0, figures = 0;
  for (const card of [...UNITS, ...COMMANDERS, ...Object.values(SPAWN_TOKENS), VAMPIRE_TOKEN]) {
    for (const tier of [1, 2, 3]) {
      const n = check(card.id + '@' + tier, blueprintFor(card, tier));
      before += n.before; after += n.after; figures++;
    }
  }
  for (const item of ARTIFACTS) check(item.id, artifactBlueprint(item.id));
  const avgBefore = before / figures, avgAfter = after / figures;
  assert.ok(avgAfter <= 3.2, `meshes per figure: ${avgBefore.toFixed(1)} before, ${avgAfter.toFixed(1)} after`);
  assert.ok(avgAfter < avgBefore / 2.5, `meshes per figure: ${avgBefore.toFixed(1)} before, ${avgAfter.toFixed(1)} after`);
});

test('the bone texture is square, a multiple of four wide and freed with the rig', () => {
  const rig = instantiate(blueprintFor(UNITS[0], 1));
  const [skeleton] = rig.skeletons;
  assert.ok(skeleton, 'batched');
  skeleton.computeBoneTexture();
  const { width, height } = skeleton.boneTexture.image;
  assert.equal(width, height);
  assert.equal(width % 4, 0);
  assert.ok(width * height >= skeleton.bones.length * 4);
  let freed = 0;
  skeleton.boneTexture.addEventListener('dispose', () => freed++);
  disposeRig(rig);
  assert.equal(freed, 1);
  assert.equal(skeleton.boneTexture, null);
});

test('the parts switch turns batching off', () => {
  setFigureBatching(false);
  const rig = instantiate(blueprintFor(UNITS[0], 1));
  assert.ok(!meshes(rig).some(m => m.isSkinnedMesh));
  assert.equal(rig.skeletons.length, 0);
  disposeRig(rig);
  setFigureBatching(true);
});
