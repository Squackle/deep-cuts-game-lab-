// Living-figurine models for the battlefield (Mana Legends 2.2).
// Every creature is built from smooth rounded parts with painted vertex colors,
// toon shading and an ink outline, posed on bones so it can breathe, walk and
// fight. Each card has its own recipe (arena/recipes.mjs); a model is built once
// per card and star level, cached, and shared by every copy on the field.
import * as THREE from '../vendor/three.mjs';
import { figureRecipe } from './recipes.mjs';

const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler();
const tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color();
const V2 = (x, y) => new THREE.Vector2(x, y);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ----- geometry kit -----
// Parts are collected per bone and merged into one indexed geometry per bone, so a
// figure costs one draw call per moving part (plus its outline and any glow).
export class Kit {
  constructor() { this.bones = new Map(); }
  bone(name, parent, pos = [0, 0, 0], rot = null) {
    this.bones.set(name, { name, parent, pos, rot, solid: [], thin: [], glow: [] });
    return name;
  }
  has(name) { return this.bones.has(name); }
  add(bone, geometry, color, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], glow = false, thin = false, grade = .22 } = {}) {
    const geo = geometry;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    tmpE.set(r[0], r[1], r[2]);
    tmpQ.setFromEuler(tmpE);
    tmpM.compose(tmpP.set(p[0], p[1], p[2]), tmpQ, tmpS.set(...(typeof s === 'number' ? [s, s, s] : s)));
    geo.applyMatrix4(tmpM);
    const pos = geo.attributes.position.array;
    const count = geo.attributes.position.count;
    let low = Infinity, high = -Infinity;
    for (let i = 1; i < pos.length; i += 3) { if (pos[i] < low) low = pos[i]; if (pos[i] > high) high = pos[i]; }
    tmpC.set(color);
    const colors = new Float32Array(count * 3);
    for (let v = 0; v < count; v++) {
      // Painted-miniature look: parts are a touch darker at the bottom.
      const f = glow ? 1 : 1 - grade / 2 + grade * ((pos[v * 3 + 1] - low) / Math.max(1e-4, high - low));
      colors[v * 3] = tmpC.r * f; colors[v * 3 + 1] = tmpC.g * f; colors[v * 3 + 2] = tmpC.b * f;
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const entry = this.bones.get(bone);
    if (!entry) throw new Error('No bone ' + bone);
    entry[glow ? 'glow' : thin ? 'thin' : 'solid'].push(geo);
  }
  blueprint(outline = .016) {
    return [...this.bones.values()].map(bone => {
      // Thin parts share the solid material but get no outline, so the outline is
      // built from the solid parts alone and both are drawn as one mesh.
      const solid = merge(bone.solid), thin = merge(bone.thin);
      const ink = solid && outline ? hull(solid, outline) : null;
      const body = solid && thin ? merge([solid, thin]) : solid || thin;
      return { name: bone.name, parent: bone.parent, pos: bone.pos, rot: bone.rot, solid: body, outline: ink, glow: merge(bone.glow) };
    });
  }
}

export function merge(list) {
  if (!list.length) return null;
  let total = 0, indexCount = 0;
  for (const g of list) { total += g.attributes.position.count; indexCount += g.index ? g.index.count : g.attributes.position.count; }
  const position = new Float32Array(total * 3), normal = new Float32Array(total * 3), color = new Float32Array(total * 3);
  const index = new (total > 65535 ? Uint32Array : Uint16Array)(indexCount);
  let offset = 0, at = 0;
  for (const g of list) {
    position.set(g.attributes.position.array, offset * 3);
    normal.set(g.attributes.normal.array, offset * 3);
    color.set(g.attributes.color.array, offset * 3);
    if (g.index) for (let i = 0; i < g.index.count; i++) index[at++] = g.index.array[i] + offset;
    else for (let i = 0; i < g.attributes.position.count; i++) index[at++] = i + offset;
    offset += g.attributes.position.count;
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeBoundingSphere();
  return geo;
}

// Ink outline: the same surface pushed out along welded normals, drawn back-faces only.
function hull(geo, width) {
  const pos = geo.attributes.position.array, nor = geo.attributes.normal.array;
  const sums = new Map();
  const keyOf = i => Math.round(pos[i] * 2000) + ',' + Math.round(pos[i + 1] * 2000) + ',' + Math.round(pos[i + 2] * 2000);
  for (let i = 0; i < pos.length; i += 3) {
    const key = keyOf(i);
    const sum = sums.get(key) || [0, 0, 0];
    sum[0] += nor[i]; sum[1] += nor[i + 1]; sum[2] += nor[i + 2];
    sums.set(key, sum);
  }
  const out = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) {
    const n = sums.get(keyOf(i));
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    out[i] = pos[i] + n[0] / len * width; out[i + 1] = pos[i + 1] + n[1] / len * width; out[i + 2] = pos[i + 2] + n[2] / len * width;
  }
  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position', new THREE.BufferAttribute(out, 3));
  shell.setIndex(geo.index);
  shell.computeBoundingSphere();
  return shell;
}

// Primitive helpers (smooth, rounded).
const sphere = (r, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h);
const capsule = (r, len, cap = 4, rad = 10) => new THREE.CapsuleGeometry(r, Math.max(.001, len), cap, rad);
const cyl = (rt, rb, h, seg = 12, open = false, start = 0, len = Math.PI * 2) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open, start, len);
const cone = (r, h, seg = 12) => new THREE.ConeGeometry(r, h, seg);
const lathe = (points, seg = 16) => new THREE.LatheGeometry(points.map(([x, y]) => V2(Math.max(0.0001, x), y)), seg);
const torus = (r, t, rs = 8, ts = 20, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, rs, ts, arc);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
// Upper part of a sphere (hair, helmets, pauldrons) and a hood open at the front.
const dome = (r, frac = .5, w = 18, h = 10) => new THREE.SphereGeometry(r, w, h, 0, Math.PI * 2, 0, Math.PI * frac);
const hood = r => new THREE.SphereGeometry(r, 18, 12, Math.PI / 2 + .9, Math.PI * 2 - 1.8, 0, Math.PI * .8);
const gem = r => new THREE.OctahedronGeometry(r, 0);
const rock = (r, d = 0) => new THREE.IcosahedronGeometry(r, d);
const flat = points => {
  const shape = new THREE.Shape(points.map(([x, y]) => V2(x, y)));
  return new THREE.ShapeGeometry(shape, 6);
};
// A tube that tapers from r0 to r1 along a smooth curve (horns, tails, necks, tentacles).
function taper(points, r0, r1, seg = 12, rad = 8) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => V3(...p)));
  const frames = curve.computeFrenetFrames(seg, false);
  const position = [], index = [];
  for (let i = 0; i <= seg; i++) {
    const u = i / seg, c = curve.getPointAt(u), r = r0 + (r1 - r0) * u;
    const n = frames.normals[i], b = frames.binormals[i];
    for (let j = 0; j <= rad; j++) {
      const a = j / rad * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a);
      position.push(c.x + r * (cs * n.x + sn * b.x), c.y + r * (cs * n.y + sn * b.y), c.z + r * (cs * n.z + sn * b.z));
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) {
    const a = i * (rad + 1) + j, b = a + rad + 1;
    index.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const tip = curve.getPointAt(1);
  const tipIndex = position.length / 3;
  position.push(tip.x, tip.y, tip.z);
  for (let j = 0; j < rad; j++) index.push(seg * (rad + 1) + j, tipIndex, seg * (rad + 1) + j + 1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
export const prim = { dome, hood, sphere, capsule, cyl, cone, lathe, torus, box, gem, rock, flat, taper };

function shade(hex, f) {
  tmpC.set(hex);
  return '#' + tmpC.setRGB(Math.min(1, tmpC.r * f), Math.min(1, tmpC.g * f), Math.min(1, tmpC.b * f)).getHexString();
}
const GOLD = '#f0c95a', INK = '#1a1420', WHITE = '#fbf7ee', BOOT = '#4a3424';

// ----- faces -----
function eyes(k, bone, R, c, { y = 0, z, spread = .36, size = 1, style = 'kind', color = c.eye || '#1d1a22' } = {}) {
  const front = z ?? R * .96 * Math.sqrt(Math.max(.05, 1 - spread * spread - (y / R) ** 2)) - R * .03;
  for (const side of [-1, 1]) {
    const x = side * R * spread;
    if (style === 'glow') {
      k.add(bone, sphere(R * .13 * size, 10, 8), c.glow, { p: [x, y + R * .04, front + R * .04], s: [1.2, .8, .5], glow: true });
      k.add(bone, box(R * .32 * size, R * .05, R * .05), INK, { p: [x, y + R * .2, front + R * .02], r: [0, 0, side * .35] });
      continue;
    }
    k.add(bone, sphere(R * .17 * size, 12, 10), WHITE, { p: [x, y, front], s: [1, 1.15, .55] });
    k.add(bone, sphere(R * .1 * size, 10, 8), color, { p: [x + side * -R * .02, y - R * .01, front + R * .07], s: [1, 1.15, .5] });
    k.add(bone, sphere(R * .035 * size, 6, 5), '#ffffff', { p: [x - R * .03, y + R * .05, front + R * .12], glow: true });
    if (style === 'fierce') k.add(bone, box(R * .34 * size, R * .07, R * .06), INK, { p: [x, y + R * .22, front + R * .02], r: [0, 0, side * .45] });
    else if (style === 'sly') k.add(bone, dome(R * .18 * size, .45, 12, 6), shade(c.skin, .9), { p: [x, y + R * .02, front + R * .01], s: [1.05, 1, .6] });
    else if (style === 'calm') k.add(bone, box(R * .3 * size, R * .05, R * .05), shade(c.hair || INK, .8), { p: [x, y + R * .24, front], r: [0, 0, side * -.12] });
  }
}

function mouth(k, bone, R, c, { y = -R * .38, grin = false, fangs = false } = {}) {
  if (grin) {
    k.add(bone, torus(R * .26, R * .045, 6, 14, Math.PI), '#3a1418', { p: [0, y + R * .1, R * .88], r: [0, 0, Math.PI] });
    for (const x of [-.14, -.05, .05, .14]) k.add(bone, cone(R * .035, R * .08, 4), WHITE, { p: [x * R * 1.6, y + R * .02, R * .9], r: [Math.PI, 0, 0] });
  } else {
    k.add(bone, sphere(R * .07, 8, 6), '#6a2a2a', { p: [0, y, R * .88], s: [1.6, .55, .5] });
  }
  if (fangs) for (const side of [-1, 1]) k.add(bone, cone(R * .03, R * .1, 5), WHITE, { p: [side * R * .08, y - R * .06, R * .9], r: [Math.PI, 0, 0] });
}

// ----- weapons and held items (blade along +z when the arm hangs) -----
function held(k, bone, kind, c, at, side = 1) {
  const [hx, hy, hz] = at;
  const steel = '#dfe4e8', grip = '#4a3020';
  const metal = c.trim;
  switch (kind) {
    case 'sword': case 'sabre': case 'rapier': {
      const len = kind === 'rapier' ? .7 : .6, w = kind === 'rapier' ? .035 : .085;
      k.add(bone, capsule(.03, .09, 2, 6), grip, { p: [hx, hy, hz - .02], r: [Math.PI / 2, 0, 0] });
      k.add(bone, kind === 'rapier' ? torus(.08, .018, 5, 12, Math.PI) : box(.24, .05, .06), metal, { p: [hx, hy, hz + .06], r: kind === 'rapier' ? [0, Math.PI / 2, 0] : [0, 0, 0] });
      k.add(bone, box(w, .03, len), steel, { p: [hx, hy, hz + .08 + len / 2], r: kind === 'sabre' ? [.12, 0, 0] : [0, 0, 0] });
      k.add(bone, box(w * .3, .034, len * .85), shade(steel, .8), { p: [hx, hy, hz + .08 + len * .45] });
      k.add(bone, cone(w * .6, .12, 4), steel, { p: [hx, hy, hz + .08 + len + .055], r: [Math.PI / 2, 0, Math.PI / 4], s: [1, 1, .45] });
      k.add(bone, sphere(.04, 8, 6), metal, { p: [hx, hy, hz - .09] });
      break;
    }
    case 'greatsword':
      k.add(bone, capsule(.032, .16, 2, 6), grip, { p: [hx, hy, hz - .04], r: [Math.PI / 2, 0, 0] });
      k.add(bone, box(.32, .06, .07), metal, { p: [hx, hy, hz + .07] });
      k.add(bone, box(.12, .035, .86), steel, { p: [hx, hy, hz + .52] });
      k.add(bone, box(.04, .04, .76), shade(metal, 1.1), { p: [hx, hy, hz + .5] });
      k.add(bone, cone(.085, .16, 4), steel, { p: [hx, hy, hz + 1.02], r: [Math.PI / 2, 0, Math.PI / 4], s: [1, 1, .4] });
      break;
    case 'spear': case 'lance':
      k.add(bone, cyl(.03, .034, kind === 'lance' ? 1.35 : 1.15, 8), kind === 'lance' ? '#3a2020' : '#7a5232', { p: [hx, hy, hz + .2], r: [Math.PI / 2, 0, 0] });
      k.add(bone, cone(.075, .28, 6), kind === 'lance' ? c.glow : steel, { p: [hx, hy, hz + (kind === 'lance' ? .98 : .88)], r: [Math.PI / 2, 0, 0], glow: kind === 'lance' });
      k.add(bone, torus(.035, .012, 5, 10), metal, { p: [hx, hy, hz + (kind === 'lance' ? .84 : .74)] });
      if (kind === 'lance') k.add(bone, cone(.09, .22, 10), metal, { p: [hx, hy, hz + .1], r: [-Math.PI / 2, 0, 0] });
      break;
    case 'axe':
      k.add(bone, cyl(.03, .034, .6, 8), '#7a5232', { p: [hx, hy, hz + .18], r: [Math.PI / 2, 0, 0] });
      k.add(bone, lathe([[0, -.17], [.13, -.13], [.16, 0], [.13, .13], [0, .17]], 12), steel, { p: [hx, hy + .08, hz + .42], s: [.28, 1, 1] });
      k.add(bone, sphere(.03, 8, 6), metal, { p: [hx, hy, hz + .44] });
      break;
    case 'dagger':
      k.add(bone, capsule(.02, .05, 2, 6), grip, { p: [hx, hy, hz], r: [Math.PI / 2, 0, 0] });
      k.add(bone, box(.12, .035, .04), metal, { p: [hx, hy, hz + .05] });
      k.add(bone, cone(.05, .3, 4), steel, { p: [hx, hy, hz + .21], r: [Math.PI / 2, 0, Math.PI / 4], s: [1, 1, .4] });
      break;
    case 'staff': {
      k.add(bone, cyl(.022, .028, 1.12, 8), '#7a5232', { p: [hx, hy + .2, hz] });
      const top = [hx, hy + .78, hz];
      const style = k.staffTop || 'orb';
      if (style === 'leaf') { for (let i = 0; i < 4; i++) k.add(bone, sphere(.06, 8, 6), '#6aa84a', { p: [top[0] + Math.cos(i * 1.6) * .05, top[1] + .02 + (i % 2) * .04, top[2] + Math.sin(i * 1.6) * .05], s: [.6, 1.3, .5], r: [0, i, .4] }); k.add(bone, sphere(.04, 8, 6), c.glow, { p: top, glow: true }); }
      else if (style === 'sun') { k.add(bone, torus(.08, .014, 6, 16), GOLD, { p: top, r: [0, 0, 0] }); k.add(bone, sphere(.045, 10, 8), c.glow, { p: top, glow: true }); }
      else if (style === 'crystal') { k.add(bone, gem(.07), c.glow, { p: [top[0], top[1] + .04, top[2]], s: [.7, 1.4, .7], glow: true }); k.add(bone, torus(.06, .012, 5, 12), c.trim, { p: top, r: [Math.PI / 2, 0, 0] }); }
      else if (style === 'storm') { k.add(bone, sphere(.07, 12, 10), c.glow, { p: top, glow: true }); k.add(bone, torus(.1, .01, 4, 14), '#e8f6ff', { p: top, r: [1.2, .3, 0], glow: true }); }
      else { k.add(bone, torus(.07, .016, 6, 14), c.trim, { p: top, r: [Math.PI / 2, 0, 0] }); k.add(bone, sphere(.05, 10, 8), c.glow, { p: top, glow: true }); }
      break;
    }
    case 'claws':
      for (const x of [-.035, 0, .035]) k.add(bone, cone(.018, .13, 5), '#efe6d2', { p: [hx + x, hy - .02, hz + .07], r: [Math.PI / 2 + .3, 0, 0] });
      break;
    case 'flame':
      k.add(bone, sphere(.075, 12, 10), c.glow, { p: [hx, hy + .06, hz + .06], glow: true });
      k.add(bone, cone(.06, .16, 8), '#fff2b0', { p: [hx, hy + .16, hz + .06], glow: true });
      break;
    case 'lighthand':
      k.add(bone, torus(.08, .012, 5, 18), c.glow, { p: [hx, hy + .06, hz + .06], r: [0, 0, 0], glow: true });
      k.add(bone, sphere(.04, 10, 8), WHITE, { p: [hx, hy + .06, hz + .06], glow: true });
      break;
    case 'aether':
      k.add(bone, torus(.085, .01, 4, 16), c.glow, { p: [hx, hy + .04, hz + .05], r: [1.2, .4, 0], glow: true });
      k.add(bone, torus(.06, .01, 4, 14), '#e8f6ff', { p: [hx, hy + .04, hz + .05], r: [.3, 1.1, 0], glow: true });
      break;
    case 'chalice':
      k.add(bone, lathe([[0, 0], [.05, 0], [.015, .03], [.015, .08], [.07, .12], [.085, .2], [.07, .2], [0, .14]], 14), GOLD, { p: [hx, hy - .02, hz + .06] });
      k.add(bone, sphere(.06, 10, 6), c.glow, { p: [hx, hy + .17, hz + .06], s: [1, .3, 1], glow: true });
      break;
    case 'shield': {
      const style = k.shieldStyle || 'round';
      const g = style === 'kite' ? lathe([[0, -.26], [.13, -.12], [.17, .08], [.15, .18], [0, .2]], 14) : cyl(.21, .21, .04, 16);
      k.add(bone, g, c.main, { p: [hx + side * .05, hy + .06, hz + .1], r: style === 'kite' ? [0, 0, 0] : [Math.PI / 2, 0, 0], s: style === 'kite' ? [1, 1, .18] : [1, 1, 1] });
      k.add(bone, style === 'kite' ? lathe([[0, -.2], [.09, -.09], [.12, .06], [.1, .14], [0, .15]], 14) : cyl(.15, .15, .045, 16), c.second, { p: [hx + side * .05, hy + .06, hz + .125], r: style === 'kite' ? [0, 0, 0] : [Math.PI / 2, 0, 0], s: style === 'kite' ? [1, 1, .2] : [1, 1, 1] });
      k.add(bone, sphere(.045, 10, 8), k.crest || c.trim, { p: [hx + side * .05, hy + .08, hz + .15] });
      if (style !== 'kite') k.add(bone, torus(.205, .018, 6, 24), c.trim, { p: [hx + side * .05, hy + .06, hz + .1] });
      break;
    }
    case 'mirror':
      k.add(bone, cyl(.13, .13, .025, 18), '#dfe9f2', { p: [hx, hy + .08, hz + .1], r: [Math.PI / 2, 0, 0] });
      k.add(bone, cyl(.1, .1, .028, 18), c.glow, { p: [hx, hy + .08, hz + .105], r: [Math.PI / 2, 0, 0], glow: true });
      k.add(bone, torus(.13, .016, 6, 20), c.trim, { p: [hx, hy + .08, hz + .1] });
      break;
  }
}

// ----- wings -----
// Flapping bone plus a fixed child that lays the wing out flat (birds, dragons).
function wingBone(k, parent, name, pos, rotX) {
  k.bone(name, parent, pos);
  return rotX ? k.bone(name + '_o', name, [0, 0, 0], [rotX, 0, 0]) : name;
}
const FLAT = Math.PI / 2 - .75;
function featherWing(k, bone, side, color, span = 1, tilt = 0) {
  // A rounded arm with layered, overlapping feathers that fan out and down.
  k.add(bone, capsule(.035, .42 * span, 3, 8), color, { p: [side * .2 * span, .06, 0], r: [0, 0, side * (Math.PI / 2 - .5 - tilt)] });
  for (let i = 0; i < 6; i++) {
    const u = i / 5;
    const len = (.34 + .22 * (1 - Math.abs(u - .35))) * span;
    const x = side * (.1 + u * .36) * span, y = .14 - u * .16;
    k.add(bone, sphere(.07, 10, 8), i % 2 ? shade(color, .9) : color, { p: [x + side * .02, y - len * .45, -.01 * i], s: [.55, len / .14, .18], r: [0, 0, side * (.15 + u * .55)] });
  }
}
function batWing(k, bone, side, color, bonesColor, span = 1) {
  const pts = [[0, .04], [.62, .3], [.6, .02], [.48, -.2], [.4, -.08], [.28, -.3], [.18, -.12], [0, -.26]].map(([x, y]) => [side * x * span, y * span]);
  const membrane = flat(side > 0 ? pts : pts.slice().reverse());
  k.add(bone, membrane, color, { thin: true, grade: .1 });
  for (const [x, y] of [[.62, .3], [.48, -.2], [.28, -.3]]) k.add(bone, taper([[0, 0, 0], [side * x * span * .55, y * span * .6 + .06, 0], [side * x * span, y * span, 0]], .028, .008, 8, 6), bonesColor, {});
  k.add(bone, cone(.03, .1, 6), '#efe6d2', { p: [side * .62 * span, .34 * span, 0], r: [0, 0, side * -.6] });
}

// ----- bipeds -----
const BUILDS = {
  normal: { leg: .34, hip: .1, tor: .34, rad: .17, head: .22, arm: .3, limb: .055 },
  slim: { leg: .34, hip: .09, tor: .33, rad: .145, head: .21, arm: .3, limb: .046 },
  tall: { leg: .42, hip: .1, tor: .38, rad: .16, head: .21, arm: .34, limb: .052 },
  fat: { leg: .27, hip: .13, tor: .36, rad: .27, head: .21, arm: .3, limb: .07 },
  goblin: { leg: .24, hip: .08, tor: .25, rad: .14, head: .25, arm: .25, limb: .045 },
  child: { leg: .26, hip: .08, tor: .26, rad: .125, head: .22, arm: .24, limb: .042 },
  imp: { leg: .25, hip: .08, tor: .26, rad: .14, head: .23, arm: .25, limb: .045 },
};

function head(k, bone, spec, R) {
  const c = spec.colors;
  const kind = spec.head || 'human';
  const skin = c.skin;
  if (kind === 'helm') {
    k.add(bone, lathe([[0, -R * .9], [R * .95, -R * .7], [R * 1.02, 0], [R * .95, R * .6], [R * .55, R * .95], [0, R * 1.02]], 18), c.main, { p: [0, 0, 0] });
    k.add(bone, box(R * 1.2, R * .16, R * .2), INK, { p: [0, R * .05, R * .88] });
    k.add(bone, box(R * .9, R * .07, R * .1), c.glow, { p: [0, R * .05, R * .96], glow: true });
    k.add(bone, box(R * .12, R * .9, R * .3), c.trim, { p: [0, R * .6, R * .5], r: [.5, 0, 0] });
    return;
  }
  if (kind === 'praetor') {
    // Smooth, eyeless porcelain head that sweeps up into a crest.
    k.add(bone, sphere(R, 18, 14), skin, { s: [.82, 1.08, .92] });
    k.add(bone, taper([[0, R * .5, -R * .1], [0, R * 1.3, -R * .5], [0, R * 1.9, -R * 1.2]], R * .38, R * .04, 12, 10), skin, {});
    for (const side of [-1, 1]) k.add(bone, taper([[side * R * .5, R * .4, 0], [side * R * 1.1, R * 1.1, -R * .4], [side * R * 1.3, R * 1.7, -R * .9]], R * .14, R * .02, 10, 7), c.second, {});
    k.add(bone, box(R * .9, R * .08, R * .1), c.glow, { p: [0, R * .12, R * .82], glow: true });
    k.add(bone, sphere(R * .5, 12, 8), c.second, { p: [0, -R * .45, R * .35], s: [1, .6, .9] });
    return;
  }
  // Skull shape per head type.
  const shapes = { human: [1, 1.04, .96], elf: [.97, 1.06, .95], goblin: [1.18, .92, 1], vampire: [.95, 1.08, .95], zombie: [1.02, 1.02, .98], lizard: [.9, .9, 1.05], cat: [1.05, .98, 1], devil: [1.02, 1, 1] };
  k.add(bone, sphere(R, 20, 16), skin, { s: shapes[kind] || shapes.human, grade: .14 });
  if (kind === 'lizard') {
    k.add(bone, sphere(R * .6, 14, 10), skin, { p: [0, -R * .25, R * .7], s: [.9, .7, 1.3] });
    k.add(bone, sphere(R * .5, 12, 8), shade(skin, 1.25), { p: [0, -R * .42, R * .78], s: [.8, .4, 1.1] });
    for (let i = 0; i < 4; i++) k.add(bone, cone(R * .1, R * .3, 6), c.trim, { p: [0, R * (.95 - i * .1), -R * (.1 + i * .3)], r: [-.6 - i * .2, 0, 0] });
    eyes(k, bone, R, c, { y: R * .18, spread: .5, z: R * .62, style: spec.eyes, color: '#f0c020' });
    mouth(k, bone, R, c, { y: -R * .46, grin: true });
    return;
  }
  if (kind === 'cat') {
    k.add(bone, sphere(R * .48, 14, 10), '#f6e8c8', { p: [0, -R * .3, R * .72], s: [1.15, .75, .75] });
    k.add(bone, sphere(R * .12, 8, 6), '#7a4436', { p: [0, -R * .16, R * 1.02], s: [1.2, .7, .7] });
    for (const side of [-1, 1]) {
      k.add(bone, cone(R * .3, R * .5, 4), skin, { p: [side * R * .6, R * .85, -R * .05], r: [0, 0, side * -.35], s: [1, 1, .55] });
      k.add(bone, cone(R * .17, R * .3, 4), '#e8b8a0', { p: [side * R * .6, R * .82, R * .06], r: [0, 0, side * -.35], s: [1, 1, .4] });
    }
    eyes(k, bone, R, { ...c, eye: '#3a7a2a' }, { y: R * .12, spread: .34, style: spec.eyes });
    return headHair(k, bone, spec, R);
  }
  // Nose and ears for human-like heads.
  if (kind === 'goblin') {
    k.add(bone, sphere(R * .22, 10, 8), shade(skin, .92), { p: [0, -R * .08, R * .98], s: [1, .85, 1.5] });
  } else if (kind !== 'zombie' && kind !== 'devil') {
    k.add(bone, sphere(R * .1, 8, 6), shade(skin, .94), { p: [0, -R * .12, R * .97] });
  }
  const ears = spec.ears || (kind === 'vampire' || kind === 'devil' ? 'small' : 'none');
  for (const side of [-1, 1]) {
    if (ears === 'goblin') {
      k.add(bone, cone(R * .22, R * 1.05, 8), skin, { p: [side * R * 1.15, R * .12, -R * .05], r: [0, 0, side * -1.32], s: [1, 1, .45] });
      k.add(bone, cone(R * .12, R * .7, 8), '#c87a6a', { p: [side * R * 1.15, R * .12, R * .02], r: [0, 0, side * -1.32], s: [1, 1, .3] });
    } else if (ears === 'elf') {
      k.add(bone, cone(R * .12, R * .6, 8), skin, { p: [side * R * .98, R * .25, -R * .1], r: [-.3, 0, side * -1.0], s: [1, 1, .5] });
    } else if (ears === 'small') {
      k.add(bone, cone(R * .1, R * .32, 6), skin, { p: [side * R * .95, R * .12, -R * .05], r: [0, 0, side * -1.1], s: [1, 1, .5] });
    } else if (kind !== 'zombie') {
      k.add(bone, sphere(R * .14, 8, 6), skin, { p: [side * R * .98, R * .02, 0], s: [.5, 1, .8] });
    }
  }
  if (kind === 'zombie') {
    k.add(bone, sphere(R * .55, 12, 8), shade(skin, .85), { p: [0, -R * .55, R * .25], s: [1.1, .55, 1] });
    k.add(bone, box(R * .5, R * .04, R * .04), '#3a2a30', { p: [-R * .25, R * .55, R * .75], r: [0, -.4, .4] });
  }
  if (kind === 'devil') {
    for (const side of [-1, 1]) k.add(bone, taper([[side * R * .45, R * .7, 0], [side * R * .9, R * 1.2, -R * .1], [side * R * .8, R * 1.65, -R * .35]], R * .17, R * .02, 10, 8), '#e8d8b8', {});
  }
  if (spec.horns === 'nubs') for (const side of [-1, 1]) k.add(bone, cone(R * .12, R * .35, 8), c.trim, { p: [side * R * .45, R * .85, -R * .2], r: [-.5, 0, side * -.3] });
  if (spec.warpaint) for (const side of [-1, 1]) k.add(bone, box(R * .35, R * .07, R * .05), '#b8321e', { p: [side * R * .4, -R * .12, R * .84], r: [0, side * .4, side * .2] });
  eyes(k, bone, R, c, { y: R * .08, spread: kind === 'goblin' ? .4 : .35, size: kind === 'goblin' ? 1.1 : 1, style: spec.eyes });
  mouth(k, bone, R, c, { grin: spec.grin, fangs: spec.fangs });
  if (spec.beard === 'goatee') k.add(bone, cone(R * .16, R * .35, 8), spec.hairColor || INK, { p: [0, -R * .78, R * .7], r: [Math.PI + .3, 0, 0] });
  if (spec.beard === 'full') k.add(bone, sphere(R * .62, 14, 10), spec.hairColor || INK, { p: [0, -R * .55, R * .48], s: [1.05, .9, .6] });
  return headHair(k, bone, spec, R);
}

function headHair(k, bone, spec, R) {
  const c = spec.colors, hc = spec.hairColor || '#3b2a1e';
  const cap = () => { k.add(bone, dome(R * 1.07, .4), hc, { p: [0, R * .02, -R * .02], r: [-.25, 0, 0] }); k.add(bone, sphere(R * 1.0, 16, 12), hc, { p: [0, -R * .02, -R * .2] }); };
  switch (spec.hair) {
    case 'short': cap(); break;
    case 'slick': cap(); k.add(bone, cone(R * .2, R * .4, 6), hc, { p: [0, R * .78, R * .62], r: [Math.PI - .5, 0, 0] }); break;
    case 'long': cap(); k.add(bone, capsule(R * .7, R * 1.0, 4, 14), hc, { p: [0, -R * .5, -R * .55], s: [1.2, 1, .55] }); break;
    case 'braid': cap(); for (let i = 0; i < 6; i++) k.add(bone, sphere(R * (.24 - i * .02), 10, 8), i % 2 ? shade(hc, .85) : hc, { p: [0, -R * (.2 + i * .32), -R * (.9 + i * .05)] }); break;
    case 'bun': cap(); k.add(bone, sphere(R * .38, 12, 10), hc, { p: [0, R * .75, -R * .7] }); break;
    case 'messy': cap(); for (let i = 0; i < 6; i++) k.add(bone, cone(R * .16, R * .45, 6), hc, { p: [Math.sin(i * 2.4) * R * .6, R * .8 + (i % 2) * R * .1, Math.cos(i * 2.4) * R * .5 - R * .2], r: [-.6 + Math.cos(i * 2.4) * .5, 0, Math.sin(i * 2.4) * .6] }); break;
    case 'spiky': for (let i = 0; i < 7; i++) k.add(bone, cone(R * .17, R * .6, 6), hc, { p: [Math.sin(i * .9 - 2.7) * R * .7, R * .85, -R * .15 - Math.abs(Math.sin(i)) * R * .2], r: [-.4, 0, Math.sin(i * .9 - 2.7) * -.9] }); break;
    case 'mane':
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; k.add(bone, sphere(R * .34, 10, 8), i % 2 ? shade(hc, .85) : hc, { p: [Math.cos(a) * R * 1.0, Math.sin(a) * R * .95 + R * .05, -R * .35] }); }
      k.add(bone, sphere(R * .9, 14, 10), hc, { p: [0, R * .25, -R * .5] });
      break;
    case 'flame': for (let i = 0; i < 5; i++) k.add(bone, cone(R * .2, R * .7, 7), i % 2 ? c.glow : '#ff7a2a', { p: [(i - 2) * R * .28, R * .95, -R * .2], r: [-.3, 0, (i - 2) * -.25], glow: true }); break;
  }
  switch (spec.helm) {
    case 'morion':
      k.add(bone, dome(R * 1.1, .5), c.trim, { p: [0, R * .2, 0], s: [1, .85, 1.05] });
      k.add(bone, torus(R * 1.1, R * .1, 6, 22), c.trim, { p: [0, R * .35, 0], r: [Math.PI / 2, 0, 0], s: [1, 1.25, 1] });
      k.add(bone, box(R * .14, R * .4, R * 1.6), shade(c.trim, 1.1), { p: [0, R * 1.05, 0] });
      break;
    case 'greathelm':
      k.add(bone, cyl(R * 1.08, R * 1.1, R * 1.7, 16), c.main, { p: [0, R * .15, 0] });
      k.add(bone, box(R * 1.3, R * .14, R * .2), INK, { p: [0, R * .12, R * 1.0] });
      break;
    case 'leafhood':
      k.add(bone, hood(R * 1.16), c.main, { p: [0, R * .08, -R * .04] });
      for (let i = 0; i < 5; i++) k.add(bone, sphere(R * .22, 8, 6), i % 2 ? '#8ac05a' : '#5a9a3a', { p: [(i - 2) * R * .38, R * 1.12 - Math.abs(i - 2) * R * .14, -R * .1], s: [.6, 1.3, .4], r: [0, 0, (i - 2) * .5] });
      k.add(bone, cone(R * .5, R * .8, 10), c.main, { p: [0, R * .2, -R * 1.1], r: [-1.9, 0, 0] });
      break;
    case 'mitre':
      k.add(bone, lathe([[R * .8, 0], [R * .85, R * .5], [R * .5, R * 1.3], [0, R * 1.6]], 14), c.main, { p: [0, R * .55, -R * .05], s: [1, 1, .7] });
      k.add(bone, box(R * .12, R * 1.2, R * .1), GOLD, { p: [0, R * 1.1, R * .5] });
      break;
    case 'circlet':
      k.add(bone, torus(R * 1.0, R * .06, 6, 22), c.trim, { p: [0, R * .45, 0], r: [Math.PI / 2 - .15, 0, 0] });
      k.add(bone, gem(R * .14), c.glow, { p: [0, R * .5, R * .98], glow: true });
      break;
    case 'wingedhelm':
      k.add(bone, dome(R * 1.1, .5), c.trim, { p: [0, R * .15, 0], s: [1, .9, 1.05] });
      for (const side of [-1, 1]) for (let i = 0; i < 3; i++) k.add(bone, sphere(R * .2, 8, 6), WHITE, { p: [side * R * (1.0 + i * .12), R * (.6 + i * .18), -R * (.1 + i * .12)], s: [.4, 1.4, .3], r: [0, 0, side * -.7] });
      break;
    case 'plumed':
      k.add(bone, dome(R * 1.12, .52), c.main, { p: [0, R * .12, 0], s: [1, .95, 1.05] });
      for (const side of [-1, 1]) k.add(bone, sphere(R * .35, 10, 8), c.main, { p: [side * R * .92, -R * .2, -R * .05], s: [.4, 1, .9] });
      k.add(bone, box(R * .12, R * .5, R * .12), c.trim, { p: [0, R * .25, R * 1.02] });
      for (let i = 0; i < 5; i++) k.add(bone, sphere(R * .24, 8, 6), i % 2 ? shade(c.second, 1.2) : c.second, { p: [0, R * (1.2 - i * .05), -R * (.2 + i * .3)], s: [.5, 1, 1.3] });
      break;
    case 'hood':
      k.add(bone, hood(R * 1.16), c.main, { p: [0, R * .08, -R * .04] });
      break;
  }
  if (spec.halo) k.add(bone, torus(R * .7, R * .07, 6, 24), '#ffe7a0', { p: [0, R * 1.5, -R * .2], r: [Math.PI / 2 - .2, 0, 0], glow: true });
}

function biped(k, spec) {
  const c = spec.colors, B = BUILDS[spec.build] || BUILDS.normal;
  const plate = spec.outfit === 'plate', robe = spec.outfit === 'robe', porcelain = spec.outfit === 'porcelain';
  const lower = spec.lower || (robe ? 'robe' : 'legs');
  const armor = plate ? c.main : porcelain ? c.main : null;
  const pants = plate ? shade(c.main, .85) : porcelain ? c.second : c.second;
  const torsoColor = spec.outfit === 'none' ? c.skin : spec.outfit === 'rags' ? c.main : c.main;
  k.bone('root', null);
  const hipY = lower === 'wisp' ? B.leg + .12 : B.leg;
  k.bone('body', 'root', [0, hipY, 0]);
  k.add('body', sphere(B.rad * .95, 16, 10), lower === 'robe' ? c.main : pants, { s: [1.05, .6, .9] });
  if (lower === 'legs') {
    for (const side of [-1, 1]) {
      const leg = k.bone(side < 0 ? 'legL' : 'legR', 'body', [side * B.hip, -.02, 0]);
      k.add(leg, capsule(B.limb * 1.15, B.leg * .62, 4, 10), pants, { p: [0, -B.leg * .45, 0] });
      k.add(leg, sphere(B.limb * 1.55, 12, 8), plate ? shade(c.trim, .9) : BOOT, { p: [0, -B.leg + .045, .04], s: [1, .7, 1.45] });
      if (plate) k.add(leg, sphere(B.limb * 1.3, 10, 8), c.trim, { p: [0, -B.leg * .5, .03], s: [1, .8, .8] });
    }
  } else if (lower === 'robe') {
    k.add('body', lathe([[B.rad * .9, .05], [B.rad * 1.05, -B.leg * .4], [B.rad * 1.4, -B.leg * .85], [B.rad * 1.5, -B.leg + .02], [0, -B.leg + .02]], 18), c.main, {});
    k.add('body', torus(B.rad * 1.48, .02, 5, 24), c.trim, { p: [0, -B.leg + .05, 0], r: [Math.PI / 2, 0, 0] });
    k.add('body', lathe([[B.rad * .5, 0], [B.rad * .62, -B.leg * .8], [0, -B.leg * .85]], 12), c.second, { p: [0, -.02, B.rad * .7], s: [.5, 1, .3] });
  } else if (lower === 'wisp') {
    k.add('body', taper([[0, 0, 0], [0, -B.leg * .5, -.06], [.06, -B.leg * .95, -.16]], B.rad * .9, .02, 12, 12), c.main, {});
  }
  // Torso.
  k.bone('torso', 'body', [0, .02, 0]);
  const T = B.tor, rad = B.rad;
  k.add('torso', lathe([[rad * .85, 0], [rad * .95, T * .25], [rad * 1.05, T * .7], [rad * .85, T * .95], [rad * .35, T * 1.05]], 18), torsoColor, { s: [1, 1, .82] });
  if (spec.build === 'fat') k.add('torso', sphere(rad * 1.05, 16, 12), torsoColor, { p: [0, T * .38, rad * .15], s: [1, .9, 1] });
  if (armor) {
    k.add('torso', lathe([[rad * .9, T * .35], [rad * 1.08, T * .7], [rad * .9, T * .97], [rad * .4, T * 1.05]], 18), armor, { s: [1, 1, .86] });
    if (!porcelain) k.add('torso', torus(rad * .55, .016, 5, 16, Math.PI), c.trim, { p: [0, T * .78, rad * .62], r: [0, 0, Math.PI] });
  }
  if (porcelain) for (let i = 0; i < 3; i++) k.add('torso', torus(rad * .9, .012, 5, 20, Math.PI), c.second, { p: [0, T * (.25 + i * .14), 0], r: [Math.PI / 2, 0, Math.PI], s: [1, .82, 1] });
  if (spec.outfit === 'leather') for (const side of [-1, 1]) k.add('torso', box(.035, T * 1.1, .02), '#3a2618', { p: [side * rad * .3, T * .5, rad * .78], r: [0, 0, side * .55] });
  if (spec.outfit === 'rags') for (let i = 0; i < 6; i++) k.add('torso', cone(rad * .25, .14, 5), shade(c.main, .85), { p: [Math.cos(i * 1.05) * rad * .85, -.02, Math.sin(i * 1.05) * rad * .7], r: [Math.PI, 0, 0] });
  if (spec.outfit !== 'none' && !porcelain) k.add('torso', torus(rad * .92, .025, 6, 20), shade(c.second, .7), { p: [0, T * .05, 0], r: [Math.PI / 2, 0, 0], s: [1, .84, 1] });
  if (spec.jewelry) { k.add('torso', torus(rad * .7, .025, 6, 18, Math.PI), GOLD, { p: [0, T * .7, rad * .55], r: [.25, 0, Math.PI] }); k.add('torso', gem(.05), c.glow, { p: [0, T * .45, rad * .95], glow: true }); }
  if (spec.collar) k.add('torso', lathe([[rad * .6, 0], [rad * 1.1, .1], [rad * 1.4, .28]], 16), spec.cape || c.second, { p: [0, T * .88, -.03], s: [1, 1, .7], thin: true });
  if (spec.scarf) k.add('torso', torus(rad * .55, .04, 6, 16), spec.scarf, { p: [0, T * .95, 0], r: [Math.PI / 2, 0, 0] });
  if (spec.backpack) {
    k.add('torso', capsule(rad * .7, rad * .6, 4, 10), '#8a5a34', { p: [0, T * .55, -rad * 1.05], s: [1, 1, .65] });
    k.add('torso', cyl(.05, .05, rad * 1.8, 10), '#c84a2a', { p: [0, T * 1.05, -rad * 1.0], r: [0, 0, Math.PI / 2] });
    k.add('torso', cyl(.014, .014, .5, 6), '#7a5232', { p: [rad * .4, T * 1.1, -rad * 1.05], r: [.2, 0, -.3] });
  }
  if (spec.cape) {
    k.bone('cape', 'torso', [0, T * .95, -rad * .55]);
    k.add('cape', cyl(rad * .9, rad * 1.45, T + B.leg * .75, 14, true, Math.PI * .55, Math.PI * .9), spec.cape, { p: [0, -(T + B.leg * .75) / 2, -rad * .1], thin: true, grade: .3 });
  }
  // Head.
  const R = B.head;
  k.bone('head', 'torso', [0, T + R * .72, .01]);
  k.add('head', cyl(R * .3, R * .36, R * .5, 10), spec.head === 'helm' ? c.second : c.skin, { p: [0, -R * .78, 0] });
  head(k, 'head', spec, R);
  // Arms.
  const sx = rad * 1.05;
  for (const side of [-1, 1]) {
    const arm = k.bone(side < 0 ? 'armL' : 'armR', 'torso', [side * sx, T * .86, 0]);
    const sleeve = robe ? c.main : spec.outfit === 'none' ? c.skin : armor ? shade(armor, .95) : c.main;
    k.add(arm, sphere(B.limb * 1.45, 12, 10), armor ? (plate ? c.main : armor) : sleeve, {});
    if (plate) k.add(arm, dome(B.limb * 2.1, .5, 14, 8), c.main, { p: [side * .015, -.01, 0], s: [1.05, .8, 1.05] });
    k.add(arm, capsule(B.limb * (robe ? 1.25 : 1), B.arm * .7, 4, 10), sleeve, { p: [0, -B.arm * .48, 0] });
    if (robe) k.add(arm, cyl(B.limb * 1.5, B.limb * 2.1, .08, 12), c.trim, { p: [0, -B.arm * .82, 0] });
    k.add(arm, sphere(B.limb * 1.1, 10, 8), spec.weapon === 'claws' || spec.outfit === 'none' ? c.skin : plate ? c.trim : c.skin, { p: [0, -B.arm, .015] });
    const kind = side > 0 ? spec.weapon : spec.offhand;
    if (kind && kind !== 'none') { k.staffTop = spec.staffTop; k.shieldStyle = spec.shield; k.crest = spec.crest; held(k, arm, kind, c, [0, -B.arm, .03], side); }
  }
  // Wings, tails and horns.
  if (spec.wings) wingsOn(k, 'torso', spec, [0, T * .78, -rad * .7], spec.wings === 'four' ? 1.2 : 1);
  if (spec.tail) tailOn(k, 'body', spec, [0, -.02, -rad * .7]);
  upgrades(k, spec, { headBone: 'head', R, torso: 'torso', T, rad });
  return { height: hipY + T + R * 2.2, headY: hipY + T + R * .9 };
}

function wingsOn(k, parent, spec, at, span = 1) {
  const color = spec.wingColor || spec.colors.main;
  const pairs = spec.wings === 'four' ? [[0, 1.05, 0], [-.18, .78, .35]] : [[0, 1, 0]];
  pairs.forEach(([dy, scale, tilt], i) => {
    for (const side of [-1, 1]) {
      const name = k.bone('wing' + (side < 0 ? 'L' : 'R') + (i ? '2' : ''), parent, [at[0] + side * .06, at[1] + dy, at[2]]);
      if (spec.wings === 'bat') batWing(k, name, side, color, shade(color, .7), span * scale);
      else featherWing(k, name, side, i && spec.wings === 'four' ? shade(spec.colors.trim, 1.3) : color, span * scale * .95, tilt);
    }
  });
}

function tailOn(k, parent, spec, at) {
  const c = spec.colors;
  k.bone('tail0', parent, at);
  if (spec.tail === 'lizard') k.add('tail0', taper([[0, 0, 0], [0, -.12, -.2], [.05, -.25, -.42]], .07, .01, 10, 8), c.skin, {});
  else if (spec.tail === 'devil') {
    k.add('tail0', taper([[0, 0, 0], [0, -.05, -.25], [.08, .08, -.42]], .022, .012, 10, 6), c.skin, {});
    k.add('tail0', cone(.05, .1, 4), c.skin, { p: [.09, .12, -.44], r: [.6, 0, -.4], s: [1, 1, .4] });
  } else if (spec.tail === 'cat') k.add('tail0', taper([[0, 0, 0], [0, -.15, -.18], [.05, .05, -.36]], .035, .02, 10, 6), spec.hairColor || c.skin, {});
}

// Visible upgrades: two stars add gold trim and a badge, three stars a crown and a glow.
function upgrades(k, spec, { headBone, R, torso, T, rad }) {
  if (spec.star >= 2 && torso) {
    for (const side of [-1, 1]) k.add(torso, dome(rad * .4, .5, 12, 6), GOLD, { p: [side * rad * 1.05, T * .92, 0], s: [1.2, .8, 1.2] });
    k.add(torso, gem(rad * .22), spec.colors.glow, { p: [0, T * .62, rad * .92], glow: true });
  }
  if (spec.star >= 3 && headBone) {
    const crownY = spec.plan === 'biped' ? R * 1.05 : R * .9;
    k.add(headBone, cyl(R * .62, R * .55, R * .28, 12, true), GOLD, { p: [0, crownY, -R * .05] });
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.add(headBone, cone(R * .1, R * .28, 5), GOLD, { p: [Math.cos(a) * R * .6, crownY + R * .24, Math.sin(a) * R * .6 - R * .05] }); }
    k.add(headBone, gem(R * .12), spec.colors.glow, { p: [0, crownY + R * .05, R * .58], glow: true });
  }
}

// ----- quadrupeds -----
function quad(k, spec) {
  const c = spec.colors, sp = spec.species || 'bear';
  const P = {
    rat: { bl: .38, br: .18, leg: .13, lr: .045, head: .16, snout: .6, h: .24 },
    bear: { bl: .42, br: .26, leg: .22, lr: .08, head: .2, snout: .35, h: .36 },
    baloth: { bl: .55, br: .34, leg: .26, lr: .11, head: .2, snout: .3, h: .42 },
    thragtusk: { bl: .58, br: .34, leg: .3, lr: .12, head: .22, snout: .35, h: .46 },
    cat: { bl: .44, br: .2, leg: .26, lr: .06, head: .17, snout: .3, h: .38 },
  }[sp] || { bl: .42, br: .26, leg: .22, lr: .08, head: .2, snout: .35, h: .36 };
  k.bone('root', null);
  k.bone('body', 'root', [0, P.leg + P.br * .7, 0]);
  k.add('body', capsule(P.br, P.bl, 6, 14), c.main, { r: [Math.PI / 2, 0, 0], s: [1.05, .95, 1] });
  k.add('body', sphere(P.br * .85, 14, 10), c.second, { p: [0, -P.br * .35, .05], s: [1, .6, 1.5] });
  if (sp === 'baloth' || sp === 'thragtusk') k.add('body', sphere(P.br * 1.1, 16, 12), c.main, { p: [0, P.br * .35, P.bl * .2], s: [1, .9, 1] });
  if (spec.moss) for (let i = 0; i < 9; i++) k.add('body', sphere(P.br * .32, 8, 6), i % 2 ? '#6aa04a' : '#4f8a3a', { p: [Math.sin(i * 2.1) * P.br * .5, P.br * (.95 + (i % 3) * .1), (i / 8 - .5) * P.bl * 1.2] });
  if (spec.plates) for (let i = 0; i < 6; i++) k.add('body', rock(P.br * .3), c.second, { p: [(i % 2 ? 1 : -1) * P.br * .3, P.br * 1.05, (i / 5 - .5) * P.bl], s: [1, .6, 1.2] });
  if (spec.runes) for (const side of [-1, 1]) { k.add('body', torus(P.br * .3, .012, 4, 14), c.glow, { p: [side * P.br * .98, P.br * .2, P.bl * .3], r: [0, Math.PI / 2, 0], glow: true }); k.add('body', gem(.04), c.glow, { p: [side * P.br * 1.0, P.br * .2, P.bl * .3], glow: true }); }
  if (spec.fumes) for (let i = 0; i < 3; i++) k.add('body', sphere(.04 + i * .01, 8, 6), c.glow, { p: [(i - 1) * .06, P.br + .05 + i * .05, -P.bl * .1], glow: true });
  for (const [name, x, z] of [['legFL', -1, 1], ['legFR', 1, 1], ['legBL', -1, -1], ['legBR', 1, -1]]) {
    k.bone(name, 'body', [x * P.br * .62, -P.br * .35, z * P.bl * .42]);
    k.add(name, capsule(P.lr, P.leg * .7, 4, 8), c.main, { p: [0, -P.leg * .45, 0] });
    k.add(name, sphere(P.lr * 1.3, 10, 6), sp === 'rat' ? '#e8a0a0' : shade(c.main, .7), { p: [0, -P.leg - P.br * .35 + P.lr * .8, .02], s: [1, .6, 1.3] });
    if (sp === 'bear' || spec.runes) for (const cx of [-.4, 0, .4]) k.add(name, cone(P.lr * .3, P.lr * 1.2, 5), '#efe6d2', { p: [cx * P.lr, -P.leg - P.br * .35 + P.lr * .7, P.lr * 1.3], r: [Math.PI / 2 + .3, 0, 0] });
  }
  const H = P.head;
  k.bone('head', 'body', [0, P.br * .45, P.bl * .5 + P.br * .9]);
  k.add('head', sphere(H, 16, 12), c.main, { s: [1.05, 1, 1.05] });
  k.add('head', sphere(H * .6, 12, 10), c.second, { p: [0, -H * .3, H * (.55 + P.snout)], s: [.95, .75, 1.3] });
  k.add('head', sphere(H * .16, 8, 6), sp === 'rat' ? '#e88a9a' : INK, { p: [0, -H * .12, H * (1.25 + P.snout * .9)] });
  k.bone('jaw', 'head', [0, -H * .45, H * .3]);
  k.add('jaw', sphere(H * .5, 10, 8), shade(c.second, .9), { p: [0, -H * .05, H * (.35 + P.snout * .5)], s: [.9, .45, 1.2] });
  eyes(k, 'head', H, c, { y: H * .25, spread: .45, z: H * .82, style: sp === 'rat' ? 'glow' : 'kind', color: c.eye });
  for (const side of [-1, 1]) {
    if (sp === 'rat') { k.add('head', sphere(H * .42, 10, 8), c.main, { p: [side * H * .7, H * .75, -H * .1], s: [1, 1, .35] }); k.add('head', sphere(H * .28, 10, 8), '#e8a0a8', { p: [side * H * .7, H * .75, -H * .04], s: [1, 1, .3] }); }
    else if (sp === 'cat') k.add('head', cone(H * .3, H * .5, 4), c.main, { p: [side * H * .6, H * .85, 0], s: [1, 1, .5] });
    else k.add('head', sphere(H * .3, 10, 8), c.main, { p: [side * H * .75, H * .75, -H * .1], s: [1, 1, .6] });
    if (sp === 'baloth') k.add('head', taper([[side * H * .5, H * .5, H * .2], [side * H * 1.3, H * .9, H * .6], [side * H * 1.2, H * 1.4, H * 1.2]], H * .22, H * .03, 10, 8), c.trim, {});
    if (spec.tusks) k.add('head', taper([[side * H * .45, -H * .35, H * .7], [side * H * .9, -H * .6, H * 1.3], [side * H * .8, H * .1, H * 1.9]], H * .2, H * .03, 12, 8), c.trim, {});
  }
  k.bone('tail0', 'body', [0, P.br * .2, -P.bl * .55 - P.br * .6]);
  if (sp === 'rat') k.add('tail0', taper([[0, 0, 0], [0, -.05, -.18], [.06, .02, -.36]], .025, .006, 12, 6), '#d89a9a', {});
  else if (sp === 'cat') k.add('tail0', taper([[0, 0, 0], [0, .1, -.2], [0, .3, -.3]], .04, .025, 10, 6), c.main, {});
  else k.add('tail0', sphere(P.br * .28, 10, 8), c.main, {});
  upgradesBeast(k, spec, 'head', H, 'body', P.br);
  return { height: P.leg + P.br * 1.9, headY: P.leg + P.br * 1.2 };
}

function upgradesBeast(k, spec, headBone, H, bodyBone, br) {
  if (spec.star >= 2) {
    k.add(bodyBone, torus(br * .62, .022, 6, 18), GOLD, { p: [0, br * .45, br * .55], r: [.4, 0, 0] });
    k.add(bodyBone, gem(br * .12), spec.colors.glow, { p: [0, br * .2, br * .95], glow: true });
  }
  if (spec.star >= 3) upgrades(k, { ...spec, plan: 'quad' }, { headBone, R: H, torso: null });
}

// ----- dragons -----
function drake(k, spec) {
  const c = spec.colors, fat = spec.fat, slender = spec.slender;
  const br = fat ? .36 : slender ? .24 : .3, bl = slender ? .55 : .5;
  const belly = c.belly || c.second;
  k.bone('root', null);
  k.bone('body', 'root', [0, .52, 0]);
  k.add('body', capsule(br, bl, 6, 14), c.main, { r: [Math.PI / 2 - .25, 0, 0] });
  k.add('body', sphere(br * .9, 14, 10), belly, { p: [0, -br * .3, br * .2], s: [.9, .7, 1.4] });
  if (fat) k.add('body', sphere(br * 1.05, 16, 12), belly, { p: [0, -br * .35, br * .05], s: [1, .85, 1.1] });
  const bands = spec.prism ? ['#f6f0dc', '#3f86c8', '#4a3a5a', '#c8322a', '#4f9a3a'] : null;
  if (spec.spikes || bands) for (let i = 0; i < 5; i++) k.add('body', cone(.06, .18, 6), bands ? bands[i] : c.trim, { p: [0, br * .95 - i * .02, bl * .35 - i * bl * .22], r: [-.3, 0, 0] });
  if (spec.frill) for (let i = 0; i < 4; i++) k.add('body', sphere(.08, 8, 6), c.second, { p: [0, br * .9, bl * .3 - i * .14], s: [.2, 1.2, .8] });
  for (const [name, x, z] of [['legFL', -1, 1], ['legFR', 1, 1], ['legBL', -1, -1], ['legBR', 1, -1]]) {
    k.bone(name, 'body', [x * br * .7, -br * .4, z * bl * .4]);
    k.add(name, capsule(.07, .22, 4, 8), c.main, { p: [0, -.17, 0] });
    for (const cx of [-.03, 0, .03]) k.add(name, cone(.02, .08, 5), '#efe6d2', { p: [cx, -.32, .07], r: [Math.PI / 2, 0, 0] });
  }
  // Neck and head.
  k.bone('neck0', 'body', [0, br * .5, bl * .55]);
  k.add('neck0', taper([[0, 0, 0], [0, .16, .08], [0, .3, .1]], br * .55, br * .42, 8, 10), c.main, {});
  k.bone('neck1', 'neck0', [0, .3, .1]);
  k.add('neck1', taper([[0, 0, 0], [0, .14, .06], [0, .22, .14]], br * .42, br * .36, 8, 10), c.main, {});
  if (spec.frill) for (let i = 0; i < 3; i++) k.add('neck1', sphere(.06, 8, 6), c.second, { p: [0, .05 + i * .07, -.06], s: [.2, 1, 1] });
  const H = slender ? .14 : .17;
  k.bone('head', 'neck1', [0, .22, .14]);
  k.add('head', sphere(H, 16, 12), c.main, { s: [1, .85, 1.2] });
  k.add('head', sphere(H * .7, 12, 10), c.main, { p: [0, -H * .25, H * 1.0], s: [.85, .6, 1.3] });
  k.add('head', sphere(H * .12, 8, 6), INK, { p: [-H * .25, -H * .12, H * 1.85] });
  k.add('head', sphere(H * .12, 8, 6), INK, { p: [H * .25, -H * .12, H * 1.85] });
  k.bone('jaw', 'head', [0, -H * .45, H * .3]);
  k.add('jaw', sphere(H * .6, 12, 8), belly, { p: [0, -.01, H * .9], s: [.8, .35, 1.4] });
  for (const x of [-.4, 0, .4]) k.add('jaw', cone(H * .06, H * .18, 4), WHITE, { p: [x * H * .5, H * .1, H * 1.3] });
  eyes(k, 'head', H, c, { y: H * .25, spread: .55, z: H * .72, style: 'glow' });
  for (const side of [-1, 1]) {
    if (spec.horns === 'crown') for (let i = 0; i < 3; i++) k.add('head', taper([[side * H * (.3 + i * .25), H * .5, -H * .1 * i], [side * H * (.6 + i * .3), H * 1.0, -H * (.4 + i * .2)], [side * H * (.7 + i * .3), H * 1.4, -H * (.9 + i * .2)]], H * .14, H * .02, 10, 8), '#efe0c0', {});
    else if (spec.horns === 'long') k.add('head', taper([[side * H * .4, H * .5, -H * .2], [side * H * .7, H * .8, -H * .9], [side * H * .6, H * 1.1, -H * 1.9]], H * .14, H * .015, 12, 8), '#e8d8b0', {});
    else if (spec.horns === 'antler') {
      k.add('head', taper([[side * H * .4, H * .5, -H * .1], [side * H * 1.0, H * 1.1, -H * .3], [side * H * 1.3, H * 1.8, -H * .2]], H * .12, H * .03, 10, 7), '#c8b080', {});
      k.add('head', taper([[side * H * .9, H * 1.0, -H * .3], [side * H * 1.5, H * 1.2, -H * .6], [side * H * 1.9, H * 1.5, -H * .5]], H * .08, H * .02, 8, 6), '#c8b080', {});
    } else k.add('head', taper([[side * H * .4, H * .5, -H * .3], [side * H * .6, H * .7, -H * .8], [side * H * .5, H * .7, -H * 1.3]], H * .12, H * .02, 10, 7), '#e8d8b0', {});
    if (spec.frill) k.add('head', sphere(H * .45, 10, 8), c.second, { p: [side * H * .8, H * .1, -H * .4], s: [.15, 1, 1.2], r: [0, side * .5, 0] });
  }
  if (spec.crown) {
    k.add('head', cyl(H * .62, H * .55, H * .35, 12, true), GOLD, { p: [0, H * .85, -H * .1] });
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; k.add('head', cone(H * .11, H * .35, 5), GOLD, { p: [Math.cos(a) * H * .6, H * 1.15, Math.sin(a) * H * .6 - H * .1] }); }
    for (let i = 0; i < 3; i++) k.add('head', gem(H * .12), ['#ff4a4a', '#4ad0ff', '#7aff6a'][i], { p: [(i - 1) * H * .4, H * .85, H * .45], glow: true });
  }
  // Wings.
  const wing = spec.wingColor || c.second;
  for (const side of [-1, 1]) {
    const name = wingBone(k, 'body', side < 0 ? 'wingL' : 'wingR', [side * br * .5, br * .75, bl * .15], FLAT);
    batWing(k, name, side, wing, c.main, spec.big ? 1.5 : 1.3);
    if (bands) k.add(name, flat([[0, 0], [side * .4, .15], [side * .3, -.05]].map(([x, y]) => [x * 1.4, y * 1.4])), bands[(side + 1) % 5], { thin: true, p: [0, 0, .005] });
  }
  // Tail.
  k.bone('tail0', 'body', [0, 0, -bl * .6]);
  k.add('tail0', taper([[0, 0, 0], [0, -.06, -.2], [0, -.12, -.38]], br * .6, br * .35, 8, 10), c.main, {});
  k.bone('tail1', 'tail0', [0, -.12, -.38]);
  k.add('tail1', taper([[0, 0, 0], [0, -.04, -.2], [.04, -.02, -.38]], br * .35, .02, 8, 8), c.main, {});
  k.add('tail1', cone(.08, .16, 4), bands ? bands[3] : c.trim, { p: [.04, -.02, -.42], r: [-Math.PI / 2, 0, 0], s: [1, 1, .35] });
  if (bands) for (let i = 0; i < 5; i++) k.add('body', torus(br * (.95 - Math.abs(i - 2) * .05), .025, 5, 18), bands[i], { p: [0, .02, bl * .45 - i * bl * .22], r: [-.25, 0, 0] });
  upgradesBeast(k, spec, 'head', H, 'body', br);
  return { height: 1.3, headY: 1.15 };
}

// ----- serpents (the coatl) -----
function serpent(k, spec) {
  const c = spec.colors, n = spec.segments || 5;
  k.bone('root', null);
  k.bone('body', 'root', [0, .1, 0]);
  k.add('body', torus(.2, .09, 8, 18), c.main, { p: [0, .02, -.05], r: [Math.PI / 2, 0, 0] });
  let parent = 'body';
  for (let i = 0; i < n; i++) {
    const name = k.bone('seg' + i, parent, i ? [0, .15, .02] : [0, .08, .1]);
    const r = .1 - i * .008;
    k.add(name, sphere(r, 12, 10), i % 2 ? c.main : shade(c.main, 1.08), { p: [0, .07, 0], s: [1, 1.3, 1] });
    k.add(name, sphere(r * .8, 10, 8), c.second, { p: [0, .07, r * .35], s: [.9, 1.2, .7] });
    parent = name;
  }
  const H = .13;
  k.bone('head', parent, [0, .17, .04]);
  k.add('head', sphere(H, 14, 12), c.main, { s: [1, .85, 1.3] });
  k.add('head', sphere(H * .6, 10, 8), c.main, { p: [0, -H * .2, H * .95], s: [.8, .6, 1.2] });
  k.bone('jaw', 'head', [0, -H * .4, H * .3]);
  k.add('jaw', sphere(H * .55, 10, 8), c.second, { p: [0, 0, H * .7], s: [.8, .3, 1.3] });
  for (const side of [-1, 1]) k.add('jaw', cone(H * .07, H * .25, 5), WHITE, { p: [side * H * .3, H * .15, H * 1.25] });
  eyes(k, 'head', H, c, { y: H * .2, spread: .55, z: H * .7, style: 'kind' });
  if (spec.frill) for (let i = 0; i < 7; i++) { const a = -1.2 + i * .4; k.add('head', sphere(H * .4, 8, 6), i % 2 ? spec.wingColor : c.trim, { p: [Math.sin(a) * H * 1.1, Math.cos(a) * H * 1.0, -H * .5], s: [.3, 1.6, .4], r: [0, 0, -a] }); }
  if (spec.wings) {
    for (const side of [-1, 1]) {
      const name = wingBone(k, 'seg' + Math.min(2, n - 1), side < 0 ? 'wingL' : 'wingR', [side * .07, .08, -.02], FLAT);
      featherWing(k, name, side, spec.wingColor || c.second, .75);
    }
  }
  upgradesBeast(k, spec, 'head', H, 'seg0', .1);
  return { height: .2 + n * .15 + .3, headY: .2 + n * .15 + .15 };
}

// ----- birds -----
function bird(k, spec) {
  const c = spec.colors;
  k.bone('root', null);
  k.bone('body', 'root', [0, .5, 0]);
  k.add('body', sphere(.2, 16, 12), c.main, { s: [1, .95, 1.3] });
  k.add('body', sphere(.16, 14, 10), shade(c.main, 1.06), { p: [0, -.04, .1], s: [.95, .9, 1.1] });
  const H = .14;
  k.bone('head', 'body', [0, .2, .17]);
  k.add('head', sphere(H, 16, 12), c.main);
  k.add('head', cone(H * .35, H * .9, 8), c.trim, { p: [0, -H * .05, H * 1.2], r: [Math.PI / 2 + .25, 0, 0] });
  k.add('head', sphere(H * .2, 8, 6), c.trim, { p: [0, -H * .32, H * 1.42] });
  eyes(k, 'head', H, c, { y: H * .2, spread: .55, z: H * .7, style: 'fierce' });
  if (spec.crest) for (let i = 0; i < 3; i++) k.add('head', sphere(H * .3, 8, 6), c.second, { p: [0, H * (.95 - i * .1), -H * (.3 + i * .35)], s: [.3, 1.4, .6], r: [-.7 - i * .2, 0, 0] });
  if (spec.aura) k.add('body', torus(.26, .012, 4, 24), c.glow, { p: [0, -.25, 0], r: [Math.PI / 2, 0, 0], glow: true });
  for (const side of [-1, 1]) {
    const leg = k.bone(side < 0 ? 'legL' : 'legR', 'body', [side * .07, -.16, .03]);
    k.add(leg, cyl(.018, .015, .2, 6), c.trim, { p: [0, -.1, 0] });
    for (const a of [-.4, 0, .4]) k.add(leg, cone(.012, .07, 4), '#3a2a1e', { p: [Math.sin(a) * .03, -.2, .03], r: [Math.PI / 2, a, 0] });
    const wing = wingBone(k, 'body', side < 0 ? 'wingL' : 'wingR', [side * .14, .08, 0], FLAT);
    featherWing(k, wing, side, c.main, .85);
    k.add(wing, sphere(.06, 8, 6), c.second, { p: [side * .5, -.2, 0], s: [.5, 1.6, .2], r: [0, 0, side * .9] });
  }
  k.bone('tail0', 'body', [0, -.04, -.24]);
  for (let i = -2; i <= 2; i++) k.add('tail0', sphere(.06, 8, 6), i % 2 ? c.second : c.main, { p: [i * .04, 0, -.12], s: [.5, .2, 2.0], r: [0, i * .25, 0] });
  upgradesBeast(k, spec, 'head', H, 'body', .2);
  return { height: .85, headY: .78 };
}

// ----- fish (Mulldrifter) -----
function fish(k, spec) {
  const c = spec.colors;
  k.bone('root', null);
  k.bone('body', 'root', [0, .55, 0]);
  k.add('body', sphere(.22, 18, 14), c.main, { s: [.85, .95, 1.6] });
  k.add('body', sphere(.18, 14, 10), c.second, { p: [0, -.08, .05], s: [.8, .7, 1.5] });
  for (let i = 0; i < 4; i++) k.add('body', torus(.17 - i * .015, .01, 4, 18), shade(c.main, .8), { p: [0, .01, .05 - i * .1], s: [.85, .95, 1] });
  k.bone('head', 'body', [0, .02, .3]);
  k.add('head', sphere(.16, 14, 12), c.main, { s: [.9, .95, 1] });
  eyes(k, 'head', .16, c, { y: .03, spread: .62, z: .1, size: 1.6, style: 'kind' });
  k.bone('jaw', 'head', [0, -.06, .1]);
  k.add('jaw', sphere(.06, 10, 8), shade(c.main, .7), { p: [0, 0, .06], s: [1.2, .5, 1] });
  for (const side of [-1, 1]) {
    const wing = wingBone(k, 'body', side < 0 ? 'wingL' : 'wingR', [side * .14, .06, .05], FLAT);
    k.add(wing, flat([[0, 0], [side * .6, .25], [side * .7, .05], [side * .5, -.12], [side * .15, -.1]].map(p => p)), c.glow, { thin: true });
    for (const [x, y] of [[.6, .25], [.7, .05], [.5, -.12]]) k.add(wing, taper([[0, 0, 0], [side * x, y, 0]], .015, .006, 4, 5), c.trim, {});
  }
  k.bone('tail0', 'body', [0, 0, -.33]);
  k.add('tail0', flat([[0, 0], [-.12, .22], [0, .12], [.12, .22]]), c.glow, { thin: true, r: [0, Math.PI / 2, 0], p: [0, -.08, -.08] });
  k.add('tail0', flat([[0, 0], [-.12, -.22], [0, -.1], [.12, -.22]]), c.glow, { thin: true, r: [0, Math.PI / 2, 0], p: [0, .08, -.08] });
  k.add('tail0', cone(.08, .2, 10), c.main, { p: [0, 0, -.06], r: [-Math.PI / 2, 0, 0] });
  upgradesBeast(k, spec, 'head', .16, 'body', .2);
  return { height: .85, headY: .6 };
}

// ----- centaurs and riders -----
function horseBody(k, spec, coat, mane, flame) {
  k.bone('root', null);
  k.bone('body', 'root', [0, .5, 0]);
  k.add('body', capsule(.18, .42, 6, 14), coat, { r: [Math.PI / 2, 0, 0] });
  for (const [name, x, z] of [['legFL', -1, 1], ['legFR', 1, 1], ['legBL', -1, -1], ['legBR', 1, -1]]) {
    k.bone(name, 'body', [x * .11, -.1, z * .24]);
    k.add(name, capsule(.045, .3, 4, 8), coat, { p: [0, -.2, 0] });
    k.add(name, cyl(.05, .055, .06, 10), flame ? spec.colors.glow : '#2a1e16', { p: [0, -.4, 0], glow: !!flame });
  }
  k.bone('tail0', 'body', [0, .05, -.38]);
  k.add('tail0', taper([[0, 0, 0], [0, -.15, -.12], [0, -.35, -.1]], .06, .02, 8, 8), mane, { glow: !!flame });
}

function centaur(k, spec, rider = false) {
  const c = spec.colors;
  horseBody(k, spec, c.coat || c.second, rider ? (c.mane || c.glow) : (spec.hairColor || '#3a2618'), rider);
  if (rider) {
    // The flaming horse's head and neck.
    k.bone('neck0', 'body', [0, .12, .3]);
    k.add('neck0', taper([[0, 0, 0], [0, .16, .1], [0, .26, .16]], .1, .08, 8, 10), c.coat || c.second, {});
    for (let i = 0; i < 4; i++) k.add('neck0', cone(.05, .16, 6), c.mane || c.glow, { p: [0, .05 + i * .06, -.03 + i * .04], r: [-.5, 0, 0], glow: true });
    k.bone('head', 'neck0', [0, .27, .18]);
    k.add('head', capsule(.07, .14, 4, 10), c.coat || c.second, { r: [Math.PI / 2 - .4, 0, 0] });
    eyes(k, 'head', .08, c, { y: .03, spread: .7, z: .02, style: 'glow' });
  }
  // The humanoid upper body.
  const at = rider ? [0, .2, -.02] : [0, .15, .26];
  k.bone('torso', 'body', at);
  const rad = .15, T = .32;
  k.add('torso', lathe([[rad * .85, 0], [rad * .95, T * .3], [rad * 1.05, T * .7], [rad * .85, T * .95], [rad * .35, T * 1.05]], 16), rider ? c.main : c.skin, { s: [1, 1, .82] });
  if (!rider) {
    k.add('torso', torus(rad * .9, .03, 6, 18), c.trim, { p: [0, .02, 0], r: [Math.PI / 2, 0, 0], s: [1, .84, 1] });
    k.add('torso', box(.04, T * 1.1, .02), '#3a2618', { p: [0, T * .55, rad * .8], r: [0, 0, .6] });
  } else {
    for (const side of [-1, 1]) k.add('torso', capsule(.05, .14, 4, 8), c.main, { p: [side * .13, -.08, .06], r: [1.3, 0, side * .3] });
  }
  const R = .2;
  k.bone('head2', 'torso', [0, T + R * .7, 0]);
  k.add('head2', cyl(R * .3, R * .36, R * .5, 10), c.skin, { p: [0, -R * .78, 0] });
  head(k, 'head2', spec, R);
  for (const side of [-1, 1]) {
    const arm = k.bone(side < 0 ? 'armL' : 'armR', 'torso', [side * rad * 1.05, T * .86, 0]);
    k.add(arm, sphere(.07, 10, 8), rider ? c.main : c.skin, {});
    k.add(arm, capsule(.048, .2, 4, 8), rider ? c.main : c.skin, { p: [0, -.14, 0] });
    k.add(arm, sphere(.052, 10, 8), c.skin, { p: [0, -.29, .015] });
    const kind = side > 0 ? spec.weapon : spec.offhand;
    if (kind && kind !== 'none') held(k, arm, kind, c, [0, -.29, .03], side);
  }
  upgrades(k, spec, { headBone: 'head2', R, torso: 'torso', T, rad });
  return { height: rider ? 1.35 : 1.3, headY: rider ? 1.15 : 1.1 };
}

// ----- the sphinx -----
function sphinx(k, spec) {
  const c = spec.colors;
  k.bone('root', null);
  k.bone('body', 'root', [0, .42, 0]);
  k.add('body', capsule(.24, .45, 6, 14), c.main, { r: [Math.PI / 2, 0, 0] });
  k.add('body', sphere(.2, 12, 10), shade(c.main, 1.12), { p: [0, -.08, .18], s: [1, .7, 1.4] });
  for (const [name, x, z] of [['legFL', -1, 1], ['legFR', 1, 1], ['legBL', -1, -1], ['legBR', 1, -1]]) {
    k.bone(name, 'body', [x * .16, -.12, z * .26]);
    k.add(name, capsule(.07, .2, 4, 8), c.main, { p: [0, -.14, 0] });
    k.add(name, sphere(.085, 10, 8), c.main, { p: [0, -.3, .04], s: [1, .6, 1.3] });
  }
  const R = .2;
  k.bone('head', 'body', [0, .3, .4]);
  k.add('head', sphere(R, 18, 14), c.skin, { s: [1, 1.05, .95] });
  // Striped headdress.
  k.add('head', hood(R * 1.15), c.second, { p: [0, R * .1, -R * .05] });
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) k.add('head', capsule(R * .2, R * .5, 3, 8), i % 2 ? c.trim : c.second, { p: [side * R * (.95 + i * .02), -R * (.3 + i * .25), -R * .1], s: [1, 1, .45] });
  k.add('head', cyl(R * .5, R * .5, R * .08, 12), c.trim, { p: [0, R * .55, R * .3], r: [.4, 0, 0] });
  eyes(k, 'head', R, c, { y: R * .05, style: spec.eyes || 'calm' });
  mouth(k, 'head', R, c, {});
  k.add('head', sphere(R * .1, 8, 6), shade(c.skin, .94), { p: [0, -R * .12, R * .97] });
  for (const side of [-1, 1]) {
    const name = wingBone(k, 'body', side < 0 ? 'wingL' : 'wingR', [side * .12, .2, .05], .8);
    featherWing(k, name, side, spec.wingColor || c.second, 1.15);
  }
  k.bone('tail0', 'body', [0, .05, -.42]);
  k.add('tail0', taper([[0, 0, 0], [0, -.1, -.15], [0, .05, -.35]], .035, .02, 10, 6), c.main, {});
  k.add('tail0', sphere(.05, 8, 6), c.second, { p: [0, .06, -.37] });
  upgradesBeast(k, spec, 'head', R, 'body', .24);
  return { height: 1.1, headY: .9 };
}

// ----- Phyrexian praetor (Sheoldred) -----
function praetor(k, spec) {
  const c = spec.colors;
  k.bone('root', null);
  k.bone('body', 'root', [0, .36, 0]);
  k.add('body', sphere(.24, 16, 12), c.main, { p: [0, .05, -.15], s: [1, .75, 1.3] });
  for (let i = 0; i < 4; i++) k.add('body', torus(.2 - i * .02, .018, 5, 18), c.trim, { p: [0, .08, -.05 - i * .1], s: [1, .75, 1] });
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const name = k.bone('spider' + side + '-' + i, 'body', [side * .15, 0, .12 - i * .14]);
    k.add(name, taper([[0, 0, 0], [side * .22, .2, .05], [side * .38, -.33, .08]], .035, .012, 10, 6), i % 2 ? c.second : c.main, {});
    k.add(name, cone(.02, .08, 5), c.trim, { p: [side * .38, -.36, .08], r: [Math.PI, 0, 0] });
  }
  // The stinger tail curls up over the back.
  k.bone('tail0', 'body', [0, .12, -.4]);
  k.add('tail0', taper([[0, 0, 0], [0, .25, -.2], [0, .55, -.1], [0, .7, .12]], .07, .025, 14, 8), c.main, {});
  k.add('tail0', cone(.05, .2, 8), c.glow, { p: [0, .72, .22], r: [Math.PI / 2 + .6, 0, 0], glow: true });
  // Regal upper body.
  k.bone('torso', 'body', [0, .12, .14]);
  const rad = .14, T = .36;
  k.add('torso', lathe([[rad * .6, 0], [rad * .9, T * .4], [rad * 1.1, T * .8], [rad * .8, T * 1.0], [rad * .3, T * 1.06]], 16), c.skin, { s: [1, 1, .8] });
  for (let i = 0; i < 3; i++) k.add('torso', torus(rad * .8, .012, 5, 18, Math.PI), c.main, { p: [0, T * (.2 + i * .18), 0], r: [Math.PI / 2, 0, Math.PI], s: [1, .8, 1] });
  k.add('torso', lathe([[rad * .5, 0], [rad * 1.5, .14], [rad * 1.9, .34]], 16), c.main, { p: [0, T * .85, -.02], s: [1, 1, .6], thin: true });
  const R = .17;
  k.bone('head', 'torso', [0, T + R * .8, 0]);
  head(k, 'head', { ...spec, head: 'praetor' }, R);
  for (const side of [-1, 1]) {
    const arm = k.bone(side < 0 ? 'armL' : 'armR', 'torso', [side * rad * 1.15, T * .86, 0]);
    k.add(arm, sphere(.06, 10, 8), c.main, {});
    k.add(arm, capsule(.035, .26, 4, 8), c.skin, { p: [0, -.17, 0] });
    for (const x of [-.02, .02]) k.add(arm, cone(.015, .14, 5), c.main, { p: [x, -.36, .03], r: [Math.PI / 2 + .4, 0, 0] });
  }
  upgrades(k, spec, { headBone: 'head', R, torso: 'torso', T, rad });
  return { height: 1.15, headY: .95 };
}

const BUILDERS = { biped, quad, drake, serpent, bird, fish, centaur, rider: (k, s) => centaur(k, s, true), sphinx, praetor };

// ----- blueprint cache -----
const cache = new Map();
export function blueprintFor(card, star = 1) {
  const key = card.id + ':' + star;
  if (cache.has(key)) return cache.get(key);
  const spec = figureRecipe(card, star);
  const kit = new Kit();
  const dims = (BUILDERS[spec.plan] || biped)(kit, spec);
  const blueprint = { spec, dims, bones: kit.blueprint(spec.plan === 'drake' ? .012 : .016) };
  cache.set(key, blueprint);
  return blueprint;
}

// Toon ramp: three painted tones plus a highlight.
let ramp = null;
export function toonRamp() {
  if (ramp) return ramp;
  const data = new Uint8Array([96, 96, 96, 255, 168, 168, 168, 255, 226, 226, 226, 255, 255, 255, 255, 255]);
  ramp = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.generateMipmaps = false;
  ramp.needsUpdate = true;
  return ramp;
}

// A live rig: a tree of groups whose meshes share the cached geometry.
export function instantiate(blueprint, { shadows = true, outline = true } = {}) {
  const ghost = !!blueprint.spec.ghost;
  const material = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp(), transparent: true, opacity: ghost ? .72 : 1, side: THREE.DoubleSide });
  const glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true });
  const inkMaterial = new THREE.MeshBasicMaterial({ color: ghost ? '#2a3a7a' : INK, side: THREE.BackSide, transparent: true, opacity: ghost ? .5 : 1 });
  const bones = {};
  for (const bone of blueprint.bones) {
    const group = new THREE.Group();
    group.position.set(...bone.pos);
    if (bone.rot) group.rotation.set(...bone.rot);
    group.userData.rest = group.position.clone();
    bones[bone.name] = group;
    if (bone.solid) { const mesh = new THREE.Mesh(bone.solid, material); mesh.castShadow = shadows; group.add(mesh); }
    if (bone.outline && outline) group.add(new THREE.Mesh(bone.outline, inkMaterial));
    if (bone.glow) group.add(new THREE.Mesh(bone.glow, glowMaterial));
    if (bone.parent) bones[bone.parent].add(group);
  }
  return { root: bones.root, bones, material, glowMaterial, inkMaterial, spec: blueprint.spec, dims: blueprint.dims, ghost };
}

export function setRigOpacity(rig, value) {
  const base = rig.ghost ? .72 : 1;
  rig.material.opacity = base * value;
  rig.glowMaterial.opacity = value;
  rig.inkMaterial.opacity = (rig.ghost ? .5 : 1) * value;
  rig.inkMaterial.visible = value > .5;
}

export function disposeRig(rig) {
  rig.material.dispose();
  rig.glowMaterial.dispose();
  rig.inkMaterial.dispose();
}

// ----- animation -----
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const outBack = t => { const s = 1.7; t -= 1; return t * t * ((s + 1) * t + s) + 1; };
function set(bone, x = 0, y = 0, z = 0) { if (bone) bone.rotation.set(x, y, z); }
// Attack phases: anticipation, a fast strike, then recovery.
export function attackCurve(p) {
  if (p >= 1 || p < 0) return { wind: 0, strike: 0, impact: 0 };
  const wind = p < .42 ? ease(p / .42) : p < .55 ? 1 - ease((p - .42) / .13) : 0;
  const strike = p < .42 ? 0 : p < .55 ? outBack(Math.min(1, (p - .42) / .13)) : 1 - ease((p - .55) / .45);
  const impact = p > .5 && p < .7 ? 1 - Math.abs(p - .6) / .1 : 0;
  return { wind, strike, impact };
}

const GAITS = {
  quick: { f: 15, amp: .75, bounce: .06 }, march: { f: 10, amp: .55, bounce: .035 }, stomp: { f: 7, amp: .45, bounce: .03 },
  shamble: { f: 6, amp: .5, bounce: .03 }, prowl: { f: 11, amp: .6, bounce: .03 }, glide: { f: 8, amp: .3, bounce: 0 },
  scurry: { f: 20, amp: .6, bounce: .04 }, gallop: { f: 12, amp: .7, bounce: .06 }, skitter: { f: 16, amp: .4, bounce: .02 },
  slither: { f: 8, amp: .4, bounce: 0 },
};

// Pose a rig for one frame. a = { attack (0..1, 1 = idle), hit, cast, walking, phase, cheer, look }.
export function pose(rig, a, t) {
  const B = rig.bones, S = rig.spec;
  const gait = GAITS[S.gait] || GAITS.march;
  const phase = t * 2 + a.phase;
  const breath = Math.sin(phase);
  const { wind, strike, impact } = attackCurve(a.attack);
  const walk = a.walking, cast = a.cast, hit = a.hit, cheer = a.cheer || 0;
  const step = Math.sin(t * gait.f + a.phase);
  const flying = S.flying;
  const hover = flying ? .28 + Math.sin(t * 2.2 + a.phase) * .06 : 0;
  const bodyRest = B.body.userData.rest;
  // Root: squash on hit and impact, hop when cheering.
  const squash = hit * .1 + impact * .04;
  rig.root.scale.set(1 + squash * .6, 1 - squash, 1 + squash * .6);
  B.body.position.y = bodyRest.y + hover + breath * .01 + Math.abs(step) * gait.bounce * walk + Math.abs(Math.sin(t * 9)) * .12 * cheer;
  B.body.position.z = bodyRest.z;
  let lean = -hit * .3 + strike * .18 - wind * .08;
  if (S.gait === 'shamble') lean += .12 + Math.sin(t * 3 + a.phase) * .04;
  if (S.gait === 'prowl' || S.gait === 'scurry') lean += .1;
  B.body.rotation.set(lean, 0, (S.gait === 'stomp' || S.gait === 'shamble' ? Math.sin(t * gait.f * .5 + a.phase) * .06 * walk : 0) + Math.sin(phase * .5) * .012);
  const kind = S.attack;
  if (B.torso) {
    let twist = 0, bend = 0;
    if (kind === 'swing' || kind === 'chop' || kind === 'slam') { twist = wind * .45 - strike * .4; bend = strike * .25 - wind * .1; }
    else if (kind === 'thrust' || kind === 'stab') { twist = wind * .3 - strike * .2; bend = strike * .15; }
    else if (kind === 'cast') { bend = -cast * .12 - wind * .1 + strike * .1; }
    else if (kind === 'claw') { bend = strike * .3 - wind * .15; }
    B.torso.rotation.set(bend + (S.build === 'fat' ? .05 : 0), twist + Math.sin(phase * .4) * .04, 0);
    B.torso.scale.y = 1 + breath * .018;
  }
  const headBone = B.head2 || B.head;
  if (headBone && !B.neck0) headBone.rotation.set(-hit * .25 + Math.sin(phase * .7) * .04 - cheer * .3, Math.sin(phase * .27) * .22 * (1 - wind) + (a.look || 0), Math.sin(phase * .19) * .05);
  // Arms.
  if (B.armR) {
    const swingArm = { swing: [-.3, -2.7, .35], chop: [-.3, -2.7, .45], slam: [-.3, -2.9, .5], thrust: [-1.25, -.9, -1.55], stab: [-.6, -.3, -1.4], claw: [-.4, -2.2, .2], cast: [-.35, -1.0, -1.5], sting: [-.3, -1.2, -.6] }[kind] || [-.3, -1.6, .2];
    const [rest, up, down] = swingArm;
    let r = rest + (up - rest) * wind + (down - rest) * strike * (1 - wind);
    let l = -.25;
    if (kind === 'cast') { r = rest - cast * 1.1 + (up - rest) * wind + (down - rest) * strike; l = -.3 - cast * 1.2 - wind * .8 - strike * .9; }
    if (kind === 'claw' || kind === 'slam') l = r;
    if (kind === 'chop' && S.offhand === 'axe') l = rest + (up - rest) * strike + (down - rest) * wind;
    const sway = walk * step * gait.amp * .7;
    r += sway + breath * .03; l -= sway - breath * .03;
    if (S.gait === 'shamble') { r = Math.min(r, -1.2); l = Math.min(l, -1.1); }
    if (cheer) { r = -2.8 + Math.sin(t * 9) * .2; l = -2.8 - Math.sin(t * 9) * .2; }
    set(B.armR, r, 0, -.12 - (kind === 'thrust' ? strike * .1 : 0));
    set(B.armL, l - (S.offhand === 'shield' ? hit * .9 : 0), 0, .12);
    if (kind === 'thrust' || kind === 'stab') B.armR.position.z = B.armR.userData.rest.z + strike * .14 - wind * .08;
  }
  // Legs.
  if (B.legL) { set(B.legL, step * gait.amp * walk + (S.gait === 'shamble' ? Math.max(0, step) * .3 * walk : 0), 0, 0); set(B.legR, -step * gait.amp * walk, 0, 0); }
  if (B.legFL) {
    const g = Math.max(walk, kind === 'gore' || kind === 'bite' || kind === 'claw' ? strike * .6 : 0) * gait.amp;
    const s2 = S.gait === 'gallop' ? Math.sin(t * gait.f + a.phase + 1) : -step;
    set(B.legFL, step * g - strike * (kind === 'claw' ? .9 : 0), 0, 0); set(B.legBR, step * g, 0, 0);
    set(B.legFR, s2 * g - strike * (kind === 'claw' ? .7 : 0), 0, 0); set(B.legBL, s2 * g, 0, 0);
  }
  // Heads on necks and beasts: bite, gore, breath.
  if (B.neck0) {
    const rear = kind === 'breath' ? wind * .6 + cast * .3 : wind * .35;
    const lunge = strike * (kind === 'breath' ? .55 : .7);
    set(B.neck0, -rear + lunge * .6 + Math.sin(phase) * .04, Math.sin(phase * .4) * .12, 0);
    set(B.neck1, -rear * .5 + lunge * .4, 0, 0);
    if (B.head && B.neck1) set(B.head, rear * .3 - lunge * .2 + Math.sin(phase * .7) * .05, Math.sin(phase * .3) * .1, 0);
  } else if (B.head && !B.armR && !B.seg0) {
    const pull = kind === 'gore' ? wind * .45 : -wind * .3;
    set(B.head, pull - strike * (kind === 'gore' ? .6 : -.25) - hit * .2 + Math.sin(phase * .7) * .04, Math.sin(phase * .3) * .18 * (1 - wind), 0);
  }
  if (B.jaw) set(B.jaw, Math.max(strike, kind === 'breath' ? Math.max(cast, strike) : 0) * .6 + (Math.sin(phase * .5) > .95 ? .15 : 0), 0, 0);
  // Wings.
  const flapRate = S.plan === 'bird' || S.plan === 'fish' ? 9 : 4.5;
  const flap = flying ? Math.sin(t * flapRate + a.phase) * .55 + wind * .3 : Math.sin(phase) * .06 - .3;
  for (const [name, side, scale] of [['wingL', -1, 1], ['wingR', 1, 1], ['wingL2', -1, .7], ['wingR2', 1, .7]]) {
    if (B[name]) set(B[name], 0, side * (S.plan === 'biped' ? .85 : .45) * (flying ? 1 : 1.4), side * (flap * scale + .1));
  }
  if (B.cape) set(B.cape, .12 + walk * .25 + Math.sin(phase * 1.3) * .04 + hit * .2, 0, 0);
  if (B.tail0) set(B.tail0, Math.sin(phase * .8) * .08 + (kind === 'sting' ? -wind * .7 + strike * .9 : 0), Math.sin(t * 2.6 + a.phase) * .3, 0);
  if (B.tail1) set(B.tail1, 0, Math.sin(t * 2.6 + a.phase - 1) * .35, 0);
  if (B.seg0) for (let i = 0; B['seg' + i]; i++) {
    set(B['seg' + i], Math.sin(t * 2 + i * .9 + a.phase) * .1 + (i > 2 ? strike * .3 - wind * .2 : 0), 0, Math.sin(t * 1.5 + i * .7 + a.phase) * .14);
  }
  if (B['spider1-0']) for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const leg = B['spider' + side + '-' + i];
    if (leg) set(leg, Math.sin(t * gait.f + i * 2.1 + (side > 0 ? 1 : 0)) * .25 * walk, side * Math.sin(phase + i) * .05, 0);
  }
}

// The point a projectile or effect comes from, in the rig's root space.
export function muzzle(rig) {
  const S = rig.spec, d = rig.dims;
  if (S.plan === 'drake' || S.plan === 'serpent' || S.plan === 'bird' || S.plan === 'fish') return V3(0, d.headY, .45);
  if (S.weapon === 'staff') return V3(.25, d.headY + .15, .1);
  return V3(.2, d.headY * .75, .25);
}
