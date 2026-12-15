// Planar battlefields: three miniature dioramas, each with its own scenery,
// lighting, palette and ambient life. Scenery stays off the 4 by 8 field and low
// in front of it, so it never covers a creature, a tile or a target.
import * as THREE from '../vendor/three.mjs';
import { Kit, prim } from './figures.mjs';

const { dome, sphere, capsule, cyl, cone, lathe, torus, box, gem, rock, taper } = prim;

export const ARENAS = [
  {
    id: 'dominaria', name: 'Dominaria', place: 'Sunlit Ruins',
    blurb: 'Warm stone ruins and old banners on a green hill.',
    sky: ['#1a3f86', '#ff8a48', '#ffd7a6'], fog: '#d8c4b8', fogNear: 24, fogFar: 58,
    hemi: ['#ffe6c8', '#3a4558', 1.05], sun: ['#ffd2a4', 2.35, [-7, 13, 8]], rim: ['#ffb070', .75],
    grass: '#3c7a4a', grass2: '#245438', soil: '#8a5a3c', rockColor: '#7d8ea4',
    tiles: ['#6e82a0', '#627694'], tileEdge: '#3d5270', seam: '#e8c56a', ambient: 'pollen',
    music: 'dominaria',
  },
  {
    id: 'innistrad', name: 'Innistrad', place: 'Moonlit Graveyard',
    blurb: 'Gravestones, a ruined chapel and mist under a cold moon.',
    sky: ['#14182e', '#6a4a78', '#e7b0c4'], fog: '#3a3058', fogNear: 22, fogFar: 52,
    hemi: ['#c0b0e8', '#2a2438', 1.15], sun: ['#e4d4ff', 2.15, [7, 13, -4]], rim: ['#ffb0c8', .85],
    grass: '#3a5244', grass2: '#2c4034', soil: '#4a3a40', rockColor: '#6a6880',
    tiles: ['#3c4060', '#323654'], tileEdge: '#241c36', seam: '#d4c4f4', ambient: 'wisps',
    music: 'innistrad',
  },
  {
    id: 'zendikar', name: 'Zendikar', place: 'Hedron Fields',
    blurb: 'Floating hedrons and wild cliffs in a red-gold dusk.',
    sky: ['#2a5a88', '#ff9a58', '#ffd0a0'], fog: '#f0c4a4', fogNear: 24, fogFar: 58,
    hemi: ['#ffe0c0', '#6a4030', 1.2], sun: ['#ffc898', 2.55, [-10, 11, 5]], rim: ['#ffb070', .85],
    grass: '#6e9a48', grass2: '#4e7a34', soil: '#b86a3c', rockColor: '#a86848',
    tiles: ['#a86840', '#8e5634'], tileEdge: '#6a3c28', seam: '#f0d48a', ambient: 'motes',
    music: 'zendikar',
  },
];

export function arenaById(id) {
  return ARENAS.find(arena => arena.id === id) || ARENAS[0];
}

function seeded(seed) {
  let n = Math.floor(seed * 1e6) + 11;
  return () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
}

// Ring of scenery spots around the field, skipping the field, the daises and
// anything tall in front of the field (nearest the camera).
function spots(rand, count, { minX, maxX, zFar, zNear }) {
  const out = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 40) {
    const x = (rand() * 2 - 1) * maxX;
    const z = zFar - rand() * 6;
    if (Math.abs(x) < minX && z > zFar - 1) continue;
    out.push([x, z]);
  }
  return out;
}

// Builds the static diorama for one arena. Returns the merged scenery blueprint
// plus the animated pieces (banners, hedrons, lanterns) the stage updates.
export function buildArena(def, layout) {
  const rand = seeded(def.id.length * .137 + .21);
  const kit = new Kit();
  kit.bone('env', null);
  const add = (geo, color, opts = {}) => kit.add('env', geo, color, opts);
  const { halfX, halfZ } = layout;
  // Spots the stage keeps clear of scenery ([x, z, radius]): the artifacts' plinths.
  const clear = layout.clear || [];
  const open = (x, z, r = 0) => clear.every(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) > cr + r);
  // The island: a grassy top on a cliff of soil and rock, so the board reads as a tabletop diorama.
  const R = halfX + 3.2;
  add(cyl(R, R * .97, .5, 48), def.grass, { p: [0, -.28, 0], s: [1, 1, .62], grade: .1 });
  add(lathe([[R * .97, 0], [R * .9, -.9], [R * .7, -2.0], [R * .35, -3.2], [0, -3.8]], 40), def.soil, { p: [0, -.5, 0], s: [1, 1, .62], grade: .5 });
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * Math.PI * 2;
    add(rock(.6 + rand() * .7, 1), def.rockColor, { p: [Math.cos(a) * R * .9, -.9 - rand() * 1.2, Math.sin(a) * R * .56], s: [1, .8, 1], r: [rand(), rand(), rand()] });
  }
  // Grass tufts around the field.
  for (let i = 0; i < 110; i++) {
    const x = (rand() * 2 - 1) * (R - .6), z = (rand() * 2 - 1) * (R * .6 - .5);
    if (Math.abs(x) < halfX + .55 && Math.abs(z) < halfZ + .5) continue;
    if ((x / R) ** 2 + (z / (R * .6)) ** 2 > .9 || !open(x, z, .1)) continue;
    add(cone(.07 + rand() * .05, .18 + rand() * .14, 5), rand() > .5 ? def.grass : def.grass2, { p: [x, .08, z], r: [rand() * .3, rand() * 3, rand() * .3] });
  }
  // A narrow contact shadow keeps the platform grounded on low graphics.
  add(box(halfX * 2 + .96, .025, halfZ * 2 + .96), def.grass2, { p: [0, -.031, .046], thin: true });
  // The board: a raised stone platform with a rim, then the 32 tiles.
  add(box(halfX * 2 + .7, .26, halfZ * 2 + .7), def.tileEdge, { p: [0, -.08, 0], grade: .3 });
  add(box(halfX * 2 + .9, .12, halfZ * 2 + .9), def.rockColor, { p: [0, -.2, 0], grade: .3 });
  // Brass inlay and corner studs stay outside the hit regions.
  for (const sign of [-1, 1]) {
    add(box(halfX * 2 + .42, .05, .05), '#f0d48a', { p: [0, .06, sign * (halfZ + .21)] });
    add(box(.05, .05, halfZ * 2 + .42), '#f0d48a', { p: [sign * (halfX + .21), .06, 0] });
    for (const end of [-1, 1]) {
      const x = sign * (halfX + .21), z = end * (halfZ + .21);
      add(cyl(.15, .22, .12, 8), '#ae834b', { p: [x, .09, z] });
      add(gem(.11), sign < 0 ? '#57ebcf' : '#ff816c', { p: [x, .19, z], glow: true });
    }
  }
  const animated = [];
  const far = -halfZ - 1.2;
  const near = halfZ + 1.2;
  if (def.id === 'dominaria') dominaria(add, rand, { halfX, halfZ, far, near, R, open }, animated);
  else if (def.id === 'innistrad') innistrad(add, rand, { halfX, halfZ, far, near, R, open }, animated);
  else zendikar(add, rand, { halfX, halfZ, far, near, R, open }, animated);
  return { scenery: kit.blueprint(.009)[0], animated };
}

function tree(add, x, z, s, leaf, leaf2, trunk = '#6a4a2e') {
  add(cyl(.12 * s, .2 * s, 1.2 * s, 10), trunk, { p: [x, .5 * s, z] });
  for (const [dx, dy, dz, r] of [[0, 1.5, 0, .72], [-.45, 1.25, .1, .5], [.45, 1.3, -.1, .52], [.1, 1.95, -.1, .5]]) add(sphere(r * s, 14, 10), dy > 1.4 ? leaf : leaf2, { p: [x + dx * s, dy * s, z + dz * s], grade: .35 });
}

function dominaria(add, rand, L, animated) {
  const { halfX, far, near } = L;
  // A crumbling watchtower behind each army and broken columns along the back.
  for (const side of [-1, 1]) {
    const x = side * (halfX - 1.2), z = far - 1.6;
    add(cyl(.95, 1.1, 3.2, 16), '#b7c4d0', { p: [x, 1.5, z], grade: .4 });
    add(cyl(1.15, 1.15, .3, 16), '#8e9aab', { p: [x, 3.15, z] });
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; if (i % 3 === 2) continue; add(box(.42, .5, .3), '#b7c4d0', { p: [x + Math.cos(a) * .95, 3.5, z + Math.sin(a) * .95], r: [0, -a, 0] }); }
    for (const y of [1.2, 2.2]) add(box(.22, .42, .1), '#3a3040', { p: [x, y, z + 1.0] });
    add(cyl(.04, .04, 2.0, 6), '#6a4a2e', { p: [x + side * .9, 4.0, z + .3] });
    animated.push({ kind: 'banner', at: [x + side * .9, 4.6, z + .3], color: side < 0 ? '#3fb8a8' : '#d8503f', trim: '#f0c95a', size: [1.0, .7] });
  }
  for (let i = 0; i < 5; i++) {
    const x = -halfX + 1.8 + i * (halfX * 2 - 3.6) / 4, z = far - .6 - (i % 2) * .7;
    if (i === 2) {
      // A half-fallen arch in the middle.
      add(box(.5, 2.4, .5), '#c5d0da', { p: [x - 1.0, 1.2, z - 1.4] });
      add(box(.5, 1.6, .5), '#c5d0da', { p: [x + 1.0, .8, z - 1.4] });
      add(torus(1.0, .25, 8, 18, Math.PI * .65), '#b7c4d0', { p: [x, 2.4, z - 1.4], r: [0, 0, .2] });
      continue;
    }
    const h = .7 + rand() * 1.6;
    add(cyl(.26, .3, h, 12), '#d2dae2', { p: [x, h / 2, z] });
    add(box(.7, .18, .7), '#aeb8c4', { p: [x, .09, z] });
    if (h > 1.4) add(box(.62, .16, .62), '#aeb8c4', { p: [x, h + .08, z] });
    else add(rock(.3, 0), '#d2dae2', { p: [x + .5, .15, z + .3] });
  }
  for (const [x, z, s] of [[-L.R + 2, far - 1.4, 1.1], [L.R - 2.2, far - 1.2, 1.2], [-L.R + 1.0, far - .2, .9], [L.R - 1.0, far - .4, 1.0], [-3.2, far - 3, 1.25], [3.4, far - 3.2, 1.15]]) tree(add, x, z, s, '#4e8a46', '#356838');
  // Low flowering bushes frame the stone. Keep the footprints on the
  // elliptical island so no flowers hang in midair over the cliff.
  const leaf = ['#1d584b', '#237361', '#318058', '#447d43'];
  const bloom = ['#ffe279', '#ffafa4', '#ffecca', '#b39aef'];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 18; i++) {
      const x = (rand() * 2 - 1) * (halfX + .3);
      const z = side * (near - .26 + rand() * .65);
      const size = .16 + rand() * .28;
      if (Math.hypot(x / (L.R - size), z / (L.R * .61 - size)) > 1) continue;
      const h = size * (side < 0 ? 1.5 : .75);
      for (let j = 0; j < 3; j++) {
        const dx = (j - 1) * size * .8;
        add(rock(size, 0), leaf[(i + j) % 4], { p: [x + dx, 0, z + rand() * .2], s: [1, h / size, 1], grade: .5 });
        add(sphere(.053, 5, 4), bloom[i % 4], { p: [x + dx, h * .87, z + .06], thin: true });
      }
    }
    for (const end of [-1, 1]) {
      for (let j = 0; j < 11; j++) {
        const x = side * (halfX + .85 + rand() * .92);
        const z = end * (1.7 + rand() * .9);
        const scale = .15 + rand() * .28;
        if (!L.open(x, z, scale)) continue;
        add(rock(scale, 0), leaf[j % 4], { p: [x, .08, z], grade: .5 });
        add(sphere(.057, 6, 4), bloom[j % 4], { p: [x, scale, z], thin: true });
      }
    }
  }
}

function innistrad(add, rand, L, animated) {
  const { halfX, far, near } = L;
  // A ruined chapel with a pointed window and a broken spire.
  const cx = 0, cz = far - 2.6;
  add(box(4.4, 2.6, .6), '#5a5a66', { p: [cx, 1.3, cz], grade: .45 });
  add(box(.9, 1.6, .2), '#1a1626', { p: [cx, 1.4, cz + .32] });
  add(cone(.46, .7, 4), '#1a1626', { p: [cx, 2.48, cz + .32], r: [0, Math.PI / 4, 0], s: [1, 1, .3] });
  add(box(.9, .06, .1), '#c8b8ff', { p: [cx, 1.9, cz + .38], glow: true });
  add(cyl(.7, .8, 1.6, 4), '#5a5a66', { p: [cx + 1.8, 3.4, cz], r: [0, Math.PI / 4, 0] });
  add(cone(.75, 1.6, 4), '#3a3a48', { p: [cx + 1.8, 4.9, cz], r: [.2, Math.PI / 4, .15] });
  for (const side of [-1, 1]) add(box(.5, 1.2 + rand(), .7), '#5a5a66', { p: [cx + side * 2.6, .7, cz + .2] });
  // Gravestones in uneven rows.
  for (let i = 0; i < 16; i++) {
    const x = (rand() * 2 - 1) * (halfX + 2.2), z = far - .4 - rand() * 2.2;
    if (Math.abs(x - cx) < 2.6 && z < cz + 1) continue;
    const h = .45 + rand() * .35;
    if (i % 4 === 0) { add(box(.12, h + .3, .1), '#7a7a88', { p: [x, (h + .3) / 2, z], r: [0, 0, (rand() - .5) * .3] }); add(box(.45, .1, .1), '#7a7a88', { p: [x, h, z] }); }
    else { add(capsule(.22, h, 4, 8), '#7a7a88', { p: [x, h / 2, z], s: [1, 1, .35], r: [0, rand() * .3, (rand() - .5) * .25] }); }
  }
  // Dead trees with reaching branches.
  for (const [x, z, s] of [[-halfX - 1.4, far - 1.2, 1.2], [halfX + 1.2, far - 1.6, 1.1], [-L.R + 1.2, far + .3, .9], [L.R - 1.3, far - .2, 1.0]]) {
    add(taper([[x, 0, z], [x + .1 * s, 1.2 * s, z], [x - .2 * s, 2.4 * s, z - .1]], .18 * s, .05 * s, 10, 8), '#3a2e2a', {});
    for (let b = 0; b < 4; b++) { const a = b * 1.7 + .4, y = (1.2 + b * .3) * s; add(taper([[x, y, z], [x + Math.cos(a) * .6 * s, y + .4 * s, z + Math.sin(a) * .3 * s], [x + Math.cos(a) * 1.0 * s, y + .9 * s, z + Math.sin(a) * .4 * s]], .06 * s, .01, 8, 6), '#3a2e2a', {}); }
  }
  // Iron fence posts and lanterns.
  for (let i = 0; i < 18; i++) { const x = -halfX - 1.5 + i * (halfX * 2 + 3) / 17; add(cyl(.03, .03, .9, 6), '#2a2a32', { p: [x, .45, far + .1] }); add(cone(.05, .14, 6), '#2a2a32', { p: [x, .95, far + .1] }); }
  add(box(halfX * 2 + 3, .05, .05), '#2a2a32', { p: [0, .75, far + .1] });
  // Lanterns at the ends of the fence (the artifacts' plinths stand in front of the daises).
  for (const side of [-1, 1]) {
    const x = side * (halfX + 1.75), z = far + .25;
    add(cyl(.05, .06, 1.5, 8), '#2a2a32', { p: [x, .75, z] });
    animated.push({ kind: 'lantern', at: [x, 1.6, z], color: '#ffd27a' });
  }
  for (let i = 0; i < 24; i++) add(sphere(.07, 8, 6), i % 3 ? '#c8b898' : '#e8e0c8', { p: [(rand() * 2 - 1) * (L.R - 1.2), .08, near + rand() * 1.2], s: [1, .7, 1] });
}

function zendikar(add, rand, L, animated) {
  const { halfX, far, near } = L;
  // Tall red-rock spires, roots and ferns at the back.
  for (const [x, z, h] of [[-halfX - .4, far - 2.2, 4.2], [halfX + .8, far - 2.6, 5.0], [-1.6, far - 3.4, 3.4], [2.6, far - 1.6, 2.4]]) {
    add(lathe([[1.0, 0], [.9, h * .4], [.6, h * .8], [.2, h], [0, h + .1]], 9), '#b8744a', { p: [x, 0, z], grade: .5 });
    add(dome(.9, .5, 12, 6), '#6e9a44', { p: [x, h * .82, z], s: [.8, .4, .8] });
  }
  for (let i = 0; i < 6; i++) { const x = -halfX - 1 + i * (halfX * 2 + 2) / 5; add(taper([[x, 0, far], [x + .5, .5, far - .5], [x + .2, 1.2, far - 1.2]], .14, .03, 10, 7), '#7a5a3a', {}); }
  for (let i = 0; i < 18; i++) { const x = (rand() * 2 - 1) * (L.R - 1.2), z = far - rand() * 2; add(cone(.25, .6, 5), i % 2 ? '#6e9a44' : '#8ab85a', { p: [x, .3, z], r: [.3, rand() * 3, 0] }); }
  for (const [x, z, s] of [[-L.R + 1.4, far, 1.0], [L.R - 1.3, far - .3, .9]]) tree(add, x, z, s, '#8ab85a', '#6e9a44', '#7a5a3a');
  // Floating hedrons with glowing runes drift over the field's back edge.
  const hedrons = [[-halfX - .6, 2.8, far - .8, 1.1], [-2.4, 3.8, far - 1.8, .8], [1.2, 3.2, far - 1.0, 1.25], [halfX + .4, 4.4, far - 2.4, .9], [halfX + 2.2, 2.2, 0, .7], [-halfX - 2.4, 2.6, .6, .75]];
  for (const [x, y, z, s] of hedrons) animated.push({ kind: 'hedron', at: [x, y, z], size: s, color: '#c8a87a', glow: '#9ff0ff' });
  for (let i = 0; i < 20; i++) add(rock(.1 + rand() * .12, 0), '#c88a5a', { p: [(rand() * 2 - 1) * (L.R - 1.2), .06, near + rand() * 1.2], s: [1, .6, 1] });
}

// Live pieces: waving banners, glowing lanterns and bobbing hedrons.
export function makeAnimated(scene, items, toon, shadows) {
  const live = [];
  for (const item of items) {
    if (item.kind === 'banner') {
      const [w, h] = item.size;
      const geo = new THREE.PlaneGeometry(w, h, 10, 4);
      geo.translate(w / 2, -h / 2, 0);
      const mat = new THREE.MeshToonMaterial({ color: item.color, gradientMap: toon, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...item.at);
      mesh.castShadow = shadows;
      scene.add(mesh);
      const base = geo.attributes.position.array.slice();
      live.push({ mesh, update(t) {
        const pos = geo.attributes.position.array;
        for (let i = 0; i < pos.length; i += 3) pos[i + 2] = base[i + 2] + Math.sin(t * 3 + base[i] * 4) * .12 * (base[i] / w);
        geo.attributes.position.needsUpdate = true;
        geo.computeVertexNormals();
      }, dispose() { geo.dispose(); mat.dispose(); } });
    } else if (item.kind === 'hedron') {
      const geo = new THREE.OctahedronGeometry(.55, 0);
      geo.scale(.7, 1.8, .7);
      const mat = new THREE.MeshToonMaterial({ color: item.color, gradientMap: toon });
      const mesh = new THREE.Mesh(geo, mat);
      const ringGeo = new THREE.TorusGeometry(.42, .03, 4, 4);
      ringGeo.rotateX(Math.PI / 2);
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: item.glow }));
      mesh.add(ring);
      mesh.scale.setScalar(item.size);
      mesh.position.set(...item.at);
      mesh.castShadow = shadows;
      scene.add(mesh);
      const phase = item.at[0];
      live.push({ mesh, update(t) {
        mesh.position.y = item.at[1] + Math.sin(t * .7 + phase) * .25;
        mesh.rotation.y = t * .25 + phase;
        ring.material.color.set(item.glow).multiplyScalar(.75 + Math.sin(t * 2 + phase) * .25);
      }, dispose() { geo.dispose(); mat.dispose(); ringGeo.dispose(); ring.material.dispose(); } });
    } else if (item.kind === 'lantern') {
      const geo = new THREE.SphereGeometry(.16, 12, 10);
      const mat = new THREE.MeshBasicMaterial({ color: item.color, transparent: true });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...item.at);
      scene.add(mesh);
      const cage = new THREE.Mesh(new THREE.ConeGeometry(.2, .18, 4), new THREE.MeshBasicMaterial({ color: '#1a1a22' }));
      cage.position.set(item.at[0], item.at[1] + .2, item.at[2]);
      scene.add(cage);
      const phase = item.at[0];
      live.push({ mesh, update(t) { mat.opacity = .8 + Math.sin(t * 6 + phase) * .1 + Math.sin(t * 13 + phase) * .06; },
        dispose() { scene.remove(cage); geo.dispose(); mat.dispose(); cage.geometry.dispose(); cage.material.dispose(); } });
    }
  }
  return live;
}
