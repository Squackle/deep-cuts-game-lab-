// Original low-poly creature models for the 3D battlefield.
// Every model is built from a small kit of faceted primitives with painted vertex
// colors, merged per bone so a creature costs roughly a dozen draw calls. The
// blueprint for each card is cached and shared by every copy and token.
import * as THREE from '../vendor/three.mjs';
import { creatureLook } from './bestiary.mjs';

const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler();
const tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color();

function seeded(seed) {
  let n = Math.floor(seed * 1e6) + 7;
  return () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
}

// Collects primitive parts per bone, then merges them into one geometry per bone
// (plus a separate unlit "glow" geometry for eyes, runes, orbs and halos).
export class Kit {
  constructor(seed = .5) { this.bones = new Map(); this.rand = seeded(seed); }
  bone(name, parent, pos = [0,0,0]) {
    this.bones.set(name, {name, parent, pos, solid:[], glow:[]});
    return name;
  }
  part(bone, geometry, color, {p=[0,0,0], r=[0,0,0], s=[1,1,1], glow=false, shade=.13} = {}) {
    const geo = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    geometry.dispose();
    tmpE.set(r[0], r[1], r[2]);
    tmpQ.setFromEuler(tmpE);
    tmpM.compose(tmpP.set(...p), tmpQ, tmpS.set(...(typeof s === 'number' ? [s,s,s] : s)));
    geo.applyMatrix4(tmpM);
    const count = geo.attributes.position.count;
    const colors = new Float32Array(count * 3);
    tmpC.set(color);
    const pos = geo.attributes.position.array;
    let low = Infinity, high = -Infinity;
    for (let i = 1; i < pos.length; i += 3) { low = Math.min(low, pos[i]); high = Math.max(high, pos[i]); }
    for (let tri = 0; tri < count; tri += 3) {
      // Painted look: each facet gets a slight hue/value variation and parts darken toward their base.
      const jitter = 1 - shade/2 + this.rand() * shade;
      for (let v = tri; v < Math.min(count, tri + 3); v++) {
        const y = pos[v*3+1];
        const grade = glow ? 1 : .82 + .22 * ((y - low) / Math.max(.0001, high - low));
        colors[v*3] = tmpC.r * jitter * grade;
        colors[v*3+1] = tmpC.g * jitter * grade;
        colors[v*3+2] = tmpC.b * jitter * grade * (glow ? 1 : .98);
      }
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    for (const key of Object.keys(geo.attributes)) if (!['position','color'].includes(key)) geo.deleteAttribute(key);
    this.bones.get(bone)[glow ? 'glow' : 'solid'].push(geo);
  }
  blueprint() {
    const out = [];
    for (const bone of this.bones.values()) {
      out.push({name:bone.name, parent:bone.parent, pos:bone.pos,
        solid:merge(bone.solid), glow:merge(bone.glow)});
    }
    return out;
  }
}
export function merge(list) {
  if (!list.length) return null;
  const total = list.reduce((n, g) => n + g.attributes.position.count, 0);
  const position = new Float32Array(total * 3), color = new Float32Array(total * 3);
  let offset = 0;
  for (const g of list) {
    position.set(g.attributes.position.array, offset * 3);
    color.set(g.attributes.color.array, offset * 3);
    offset += g.attributes.position.count;
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// Primitive helpers (all low segment counts for the faceted retro look).
const box = (w,h,d) => new THREE.BoxGeometry(w,h,d);
const cyl = (top,bottom,h,seg=6) => new THREE.CylinderGeometry(top,bottom,h,seg);
const ball = (r,w=8,hgt=6) => new THREE.SphereGeometry(r,w,hgt);
const cone = (r,h,seg=6) => new THREE.ConeGeometry(r,h,seg);
const gem = (r,detail=0) => new THREE.OctahedronGeometry(r,detail);
const rock = (r,detail=0) => new THREE.IcosahedronGeometry(r,detail);
const ring = (r,tube,seg=12) => new THREE.TorusGeometry(r,tube,4,seg);
export const prim = {box,cyl,ball,cone,gem,rock,ring};

function shadeHex(hex, f) {
  tmpC.set(hex);
  tmpC.r = Math.min(1, tmpC.r*f); tmpC.g = Math.min(1, tmpC.g*f); tmpC.b = Math.min(1, tmpC.b*f);
  return '#' + tmpC.getHexString();
}

// ----- shared gear -----
function weapon(k, bone, kind, L) {
  const [, , metal, glowC] = L.palette;
  const steel = '#d8dde0', wood = '#7a5232', grip = '#3b2a20';
  switch (kind) {
    case 'sword':
      k.part(bone, box(.05,.13,.05), grip, {p:[0,-.02,0]});
      k.part(bone, box(.2,.04,.06), metal, {p:[0,.06,0]});
      k.part(bone, box(.06,.52,.02), steel, {p:[0,.34,0]});
      k.part(bone, cone(.035,.1,4), steel, {p:[0,.65,0]});
      break;
    case 'spear':
      k.part(bone, cyl(.022,.022,1.1,5), wood, {p:[0,.2,0]});
      k.part(bone, cone(.05,.22,4), steel, {p:[0,.86,0]});
      k.part(bone, box(.1,.03,.03), metal, {p:[0,.74,0]});
      break;
    case 'axe':
      k.part(bone, cyl(.025,.025,.7,5), wood, {p:[0,.16,0]});
      k.part(bone, box(.04,.22,.2), steel, {p:[0,.42,.1], r:[0,0,0]});
      k.part(bone, box(.03,.28,.05), steel, {p:[0,.42,.2]});
      break;
    case 'mace':
      k.part(bone, cyl(.025,.025,.5,5), wood, {p:[0,.12,0]});
      k.part(bone, gem(.09,0), metal, {p:[0,.42,0]});
      break;
    case 'dagger':
      k.part(bone, box(.04,.08,.04), grip, {p:[0,0,0]});
      k.part(bone, box(.04,.24,.015), steel, {p:[0,.17,0]});
      break;
    case 'staff':
      k.part(bone, cyl(.022,.03,1.15,5), wood, {p:[0,.25,0]});
      k.part(bone, ring(.07,.018,8), metal, {p:[0,.86,0]});
      k.part(bone, gem(.065,0), glowC, {p:[0,.86,0], glow:true});
      break;
    case 'bow':
      k.part(bone, ring(.34,.022,10), wood, {p:[0,.05,-.04], r:[0,Math.PI/2,0], s:[1,1,.35]});
      k.part(bone, box(.006,.66,.006), '#efe6d0', {p:[0,.05,-.16]});
      break;
    case 'claws':
      for (const x of [-.04,0,.04]) k.part(bone, cone(.018,.12,4), '#e9e2cf', {p:[x,-.08,.04], r:[Math.PI,0,0]});
      break;
  }
}
function offhand(k, bone, kind, L) {
  const [cloth, , metal, glowC] = L.palette;
  if (kind === 'shield') {
    k.part(bone, cyl(.24,.24,.05,7), metal, {p:[0,0,.06], r:[Math.PI/2,0,0]});
    k.part(bone, cyl(.18,.18,.055,7), cloth, {p:[0,0,.065], r:[Math.PI/2,0,0]});
    k.part(bone, gem(.05,0), metal, {p:[0,0,.1]});
  } else if (kind === 'orb') {
    k.part(bone, gem(.08,1), glowC, {p:[0,.08,.08], glow:true});
  } else if (kind === 'dagger') weapon(k, bone, 'dagger', L);
}
function wings(k, bone, style, L, span = 1) {
  const [cloth, second, metal] = L.palette;
  for (const side of [-1,1]) {
    const name = k.bone('wing' + (side < 0 ? 'L' : 'R'), bone, [side*.1, .3*span, -.12]);
    if (style === 'feather') {
      // Layered feather panels: tapered triangles that read as a folded wing from any angle.
      const feather = L.race === 'angel' ? '#fbf6ea' : shadeHex(cloth, 1.15);
      k.part(name, cyl(.03,.045,.5*span,4), feather, {p:[side*.24*span,.12,0], r:[0,0,side*(Math.PI/2-.45)]});
      for (let i = 0; i < 3; i++) {
        const shape = new THREE.BufferGeometry();
        const tipX = side*(.72 - i*.16)*span, tipY = .36 - i*.2, rootY = .1 - i*.06;
        shape.setAttribute('position', new THREE.Float32BufferAttribute([
          0,rootY,-.01*i, tipX,tipY,-.03, side*(.3-i*.05)*span,rootY-.42+i*.08,-.02,
          0,rootY,-.01*i, side*(.3-i*.05)*span,rootY-.42+i*.08,-.02, tipX,tipY,-.03], 3));
        k.part(name, shape, i === 1 ? shadeHex(feather,.86) : feather, {shade:.18});
      }
    } else if (style === 'insect') {
      k.part(name, cyl(.22*span,.22*span,.01,7), L.palette[3], {p:[side*.22*span,.12,0], r:[0,0,Math.PI/2 + side*.4], s:[1,1,.5], glow:true});
      k.part(name, cyl(.15*span,.15*span,.01,7), L.palette[3], {p:[side*.16*span,-.1,0], r:[0,0,Math.PI/2 - side*.2], s:[1,1,.45], glow:true});
    } else {
      // Bat / dragon wing: a spar arm with a membrane fan.
      k.part(name, cyl(.025,.035,.7*span,4), metal, {p:[side*.33*span,.14,0], r:[0,0,side*(Math.PI/2 - .35)]});
      for (let i = 0; i < 3; i++) {
        const shape = new THREE.BufferGeometry();
        const tipX = side*(.62 - i*.08)*span, tipY = .3 - i*.22;
        shape.setAttribute('position', new THREE.Float32BufferAttribute([
          0,0,0, tipX,tipY,-.02, side*(.5-i*.05)*span,(tipY-.3)*1.1,-.04,
          0,0,0, side*(.5-i*.05)*span,(tipY-.3)*1.1,-.04, tipX,tipY,-.02], 3));
        k.part(name, shape, i % 2 ? second : shadeHex(second, 1.25), {shade:.2});
      }
    }
  }
}

// ----- body plans -----
function humanoid(k, L) {
  const [cloth, second, metal, glowC] = L.palette;
  const skin = L.skin, demon = L.body === 'demon';
  const big = demon ? 1.18 : 1;
  k.bone('root', null);
  k.bone('body', 'root', [0,0,0]);
  k.bone('hips', 'body', [0,.62*big,0]);
  k.part('hips', box(.36*big,.16,.22), second, {p:[0,0,0]});
  for (const side of [-1,1]) {
    const leg = k.bone(side < 0 ? 'legL' : 'legR', 'hips', [side*.11*big,-.04,0]);
    if (L.fins && !L.robe) {
      k.part(leg, cyl(.075,.06,.42,6), skin, {p:[0,-.24,0]});
      k.part(leg, cone(.1,.16,4), L.palette[3], {p:[0,-.5,.04], r:[Math.PI,0,0], s:[1,1,.5]});
    } else {
      k.part(leg, cyl(.085*big,.07*big,.42,6), L.robe ? second : shadeHex(second,.8), {p:[0,-.22,0]});
      k.part(leg, box(.13*big,.12,.22), '#3b2a20', {p:[0,-.5,.04]});
    }
  }
  k.bone('torso', 'hips', [0,.06,0]);
  k.part('torso', cyl(.2*big,.15*big,.42,7), cloth, {p:[0,.22,0], s:[1,1,.78]});
  k.part('torso', box(.3*big,.05,.2), '#4a3424', {p:[0,.02,0]});
  if (L.weapon === 'sword' && L.offhand === 'shield' || L.helm === 'helm') {
    k.part('torso', cyl(.205*big,.17*big,.26,7), metal, {p:[0,.3,.01], s:[1,1,.8]});
  }
  if (L.robe) k.part('torso', cyl(.16,.3*big,.56,8), cloth, {p:[0,-.26,0], s:[1,1,.85]});
  if (L.collar) k.part('torso', cone(.3,.3,6), second, {p:[0,.48,-.06], r:[Math.PI,0,0], s:[1,1,.5]});
  if (!demon && L.race !== 'goblin') k.part('torso', box(.38*big,.55,.03), second, {p:[0,.08,-.14], r:[.12,0,0]});
  // Arms with forearm bones so weapons can swing.
  for (const side of [-1,1]) {
    const arm = k.bone(side < 0 ? 'armL' : 'armR', 'torso', [side*.23*big,.4,0]);
    k.part(arm, ball(.085*big,6,4), L.helm === 'helm' || L.offhand === 'shield' ? metal : cloth, {p:[0,0,0], s:[1.2,1,1.1]});
    k.part(arm, cyl(.06*big,.055*big,.24,5), cloth, {p:[0,-.13,0]});
    const fore = k.bone(side < 0 ? 'foreL' : 'foreR', arm, [0,-.25,0]);
    k.part(fore, cyl(.055*big,.05*big,.2,5), demon ? skin : shadeHex(cloth,.85), {p:[0,-.1,0]});
    k.part(fore, ball(.055*big,6,4), skin, {p:[0,-.22,0]});
    const hand = k.bone(side < 0 ? 'handL' : 'handR', fore, [0,-.23,.02]);
    if (side > 0) { weapon(k, hand, demon ? 'claws' : L.weapon, L); }
    else if (L.offhand) offhand(k, hand, L.offhand, L);
    else if (demon || L.weapon === 'claws') weapon(k, hand, 'claws', L);
  }
  // Oversized JRPG head.
  const headR = (L.race === 'goblin' ? .23 : .2) * (demon ? 1.05 : 1);
  k.bone('head', 'torso', [0,.47,0]);
  k.part('head', ball(headR,8,6), skin, {p:[0,headR*.9,0], s:[1,1.02,.95]});
  for (const side of [-1,1]) {
    k.part('head', box(.045,.06,.02), '#1d1a22', {p:[side*.075,headR*.95,headR*.88]});
    k.part('head', box(.018,.022,.01), '#ffffff', {p:[side*.07,headR*.99,headR*.9], glow:true});
    if (L.ears === 'pointed') k.part('head', cone(.05,L.race === 'goblin' ? .3 : .2,4), skin,
      {p:[side*headR*1.05,headR,0], r:[0,0,side*-1.25]});
    if (L.fins) k.part('head', cone(.06,.2,4), glowC, {p:[side*headR,headR*1.1,-.02], r:[0,0,side*-1.0], s:[1,1,.3]});
  }
  if(L.variant==='cat'){
    k.part('head',ball(.10,7,4),'#f4e2ba',{p:[0,.125,.183],s:[1.22,.6,.54]});
    k.part('head',gem(.033), '#684336',{p:[0,.147,.239],s:[1.14,.5,.5]});
  }
  if (L.race === 'zombie') k.part('head', box(.14,.04,.02), '#3a2620', {p:[0,headR*.55,headR*.9]});
  if (demon || L.race === 'vampire') for (const side of [-1,1]) k.part('head', cone(.012,.05,3), '#fff', {p:[side*.03,headR*.5,headR*.9], r:[Math.PI,0,0]});
  // Hair (most humanoids) and headgear.
  const hairColor = ['#3b2a1e','#c9a25a','#6b3b22','#2a2a33','#d9d2c4'][Math.floor(L.seed*5)];
  if (!['helm','hood','hat'].includes(L.helm) && !demon && L.race !== 'zombie' && L.race !== 'merfolk') {
    k.part('head', ball(headR*1.05,8,4), hairColor, {p:[0,headR*1.12,-.03], s:[1,.75,1]});
    if (L.race === 'elf' || L.race === 'faerie' || L.seed > .6) k.part('head', box(headR*1.6,headR*.9,.06), hairColor, {p:[0,headR*.7,-headR*.8]});
  }
  switch (L.helm) {
    case 'helm':
      k.part('head', cyl(headR*1.12,headR*1.15,headR*1.2,8), metal, {p:[0,headR*1.2,0]});
      k.part('head', box(headR*1.6,.035,.03), '#1d1a22', {p:[0,headR*1.05,headR*1.08]});
      k.part('head', box(.04,headR*.9,headR*1.6), cloth, {p:[0,headR*2,-.02]});
      break;
    case 'cap':
      k.part('head', cyl(headR*1.05,headR*1.12,headR*.6,8), metal, {p:[0,headR*1.55,0]});
      k.part('head', cyl(headR*1.35,headR*1.35,.03,8), metal, {p:[0,headR*1.3,0]});
      break;
    case 'hood':
      k.part('head', ball(headR*1.22,8,5), cloth, {p:[0,headR*1.05,-.03], s:[1,1.05,1.05]});
      k.part('head', cone(headR*.7,headR*.9,5), cloth, {p:[0,headR*.95,-headR*1.05], r:[-1.9,0,0]});
      k.part('head', ball(headR*.98,8,5), '#1e1820', {p:[0,headR*.92,.05], s:[.92,.95,.8]});
      k.part('head', box(.04,.03,.02), glowC, {p:[-.06,headR*.95,headR*.85], glow:true});
      k.part('head', box(.04,.03,.02), glowC, {p:[.06,headR*.95,headR*.85], glow:true});
      break;
    case 'hat':
      k.part('head', cyl(headR*1.9,headR*1.9,.03,10), second, {p:[0,headR*1.55,0]});
      k.part('head', cone(headR*1.05,headR*1.9,7), second, {p:[0,headR*2.45,-.04], r:[-.22,0,.1]});
      k.part('head', ring(headR*1.02,.02,8), metal, {p:[0,headR*1.62,0], r:[Math.PI/2,0,0]});
      break;
    case 'horns':
      for (const side of [-1,1]) k.part('head', cone(.04,.22,5), '#e7dcc2', {p:[side*headR*.85,headR*1.55,0], r:[0,0,side*-.7]});
      break;
    case 'antlers':
      for (const side of [-1,1]) {
        k.part('head', cyl(.015,.025,.3,4), '#c9b48a', {p:[side*headR*.7,headR*1.85,0], r:[0,0,side*-.5]});
        k.part('head', cyl(.012,.02,.16,4), '#c9b48a', {p:[side*headR*1.05,headR*2.1,0], r:[0,0,side*.4]});
        k.part('head', cone(.06,.12,4), '#8bc06a', {p:[side*headR*.5,headR*1.9,.04], r:[0,0,side*-.4]});
      }
      break;
    case 'halo':
      k.part('head', ring(headR*.9,.025,14), '#ffe39a', {p:[0,headR*2.35,0], r:[Math.PI/2,0,0], glow:true});
      break;
  }
  if (demon) {
    for (const side of [-1,1]) k.part('head', cone(.07,.42,5), '#e5d7b8', {p:[side*headR*.9,headR*1.7,-.05], r:[-.4,0,side*-.8]});
    k.part('head', box(.05,.03,.02), '#ffcf5a', {p:[-.07,headR*.98,headR*.88], glow:true});
    k.part('head', box(.05,.03,.02), '#ffcf5a', {p:[.07,headR*.98,headR*.88], glow:true});
  }
  if (L.legendary) k.part('head', ring(headR*.75,.03,10), '#ffd76a', {p:[0,headR*2.05,0], r:[Math.PI/2,0,0], glow:true});
  if (L.wings) wings(k, 'torso', L.wings, L, L.race === 'faerie' ? .7 : demon ? 1.4 : 1.1);
  if (L.tail) {
    k.bone('tail0', 'hips', [0,0,-.1]);
    k.part('tail0', cyl(.02,.045,.55,4), skin, {p:[0,-.12,-.22], r:[-1.1,0,0]});
    k.part('tail0', cone(.06,.12,3), skin, {p:[0,-.24,-.48], r:[-2.2,0,0]});
  }
}

function beast(k, L) {
  const [cloth, second, metal] = L.palette;
  const fur = L.race ? L.skin : shadeHex(second, 1.5), belly = shadeHex(cloth, 1.2), bulk = L.bulk || 1;
  k.bone('root', null);
  k.bone('body', 'root', [0,.42*bulk,0]);
  k.part('body', cyl(.22*bulk,.25*bulk,.75*bulk,7), fur, {p:[0,0,0], r:[Math.PI/2,0,0], s:[1,1,.85]});
  k.part('body', box(.3*bulk,.12,.5*bulk), belly, {p:[0,-.15*bulk,0]});
  if (L.horn === 'spines') for (let i = 0; i < 4; i++) k.part('body', cone(.05,.16,4), metal, {p:[0,.22*bulk,.25-i*.17]});
  for (const [name,x,z] of [['legFL',-1,1],['legFR',1,1],['legBL',-1,-1],['legBR',1,-1]]) {
    k.bone(name, 'body', [x*.15*bulk,-.08,z*.25*bulk]);
    k.part(name, cyl(.07*bulk,.055*bulk,.36*bulk,5), fur, {p:[0,-.18*bulk,0]});
    k.part(name, box(.1*bulk,.06,.13*bulk), '#3b2c24', {p:[0,-.36*bulk,.02]});
  }
  k.bone('head', 'body', [0,.16*bulk,.42*bulk]);
  k.part('head', ball(.2*bulk,8,6), fur, {p:[0,.05,0]});
  if(L.variant==='cerberus'){
    k.part('head',ball(.18,7,5),fur,{p:[.225,.12,.015],s:[.84,.86,1]});
    k.part('head',box(.17,.10,.22),belly,{p:[.23,.06,.17]});
    k.part('head',cone(.075,.20,4),fur,{p:[.23,.28,-.02]});
    k.part('head',box(.07,.035,.02),L.palette[3],{p:[.23,.14,.165],glow:true});
  }
  if(L.variant==='pegasus'){
    k.part('body',cyl(.125,.16,.49,6),fur,{p:[0,.28,.32],r:[.42,0,0]});
    k.part('head',box(.115,.29,.16),belly,{p:[0,.17,-.04],r:[.42,0,0]});
  }
  if(L.horn==='rhino') k.part('head',cone(.083,.34,5),'#e8dcca',{p:[0,.14,.30],r:[.67,0,0]});
  if(L.horn==='elephant'){
    k.part('head',cyl(.077,.05,.50,7),fur,{p:[0,-.22,.27],r:[-.32,0,0]});
    for(const side of [-1,1]){
      k.part('head',ball(.21,7,5),fur,{p:[side*.245,.15,.015],s:[.75,1,.34]});
      k.part('head',cone(.037,.28,5),'#eae1ca',{p:[side*.14,-.10,.30],r:[1.14,0,0]});
    }
  }
  if(L.variant==='hoof'){
    k.part('body',rock(.32),cloth,{p:[0,.21,.05],s:[1.16,.81,1.35]});
    for(const side of [-1,1]) k.part('head',cone(.08,.51,5),metal,{p:[side*.17,.37,-.09],r:[-.38,0,side*-.38]});
  }
  k.part('head', cyl(.08*bulk,.12*bulk,(L.snout||.5)*.45*bulk,6), belly, {p:[0,-.02,.16*bulk + (L.snout||.5)*.15*bulk], r:[Math.PI/2,0,0]});
  k.part('head', ball(.04,5,4), '#1b1512', {p:[0,0,.18*bulk + (L.snout||.5)*.33*bulk]});
  for (const side of [-1,1]) {
    k.part('head', box(.05,.05,.02), '#151216', {p:[side*.09*bulk,.1,.15*bulk]});
    k.part('head', box(.018,.02,.01), '#fff', {p:[side*.085*bulk,.115,.16*bulk], glow:true});
    if (L.ears === 'tall') k.part('head', cone(.06*bulk,.18*bulk,4), fur, {p:[side*.11*bulk,.24*bulk,-.02]});
    if (L.ears === 'round') k.part('head', ball(.055*bulk,6,4), fur, {p:[side*.13*bulk,.19*bulk,-.02], s:[1,1,.5]});
    if (L.horn === 'tusk') k.part('head', cone(.025,.16,4), '#f1ead3', {p:[side*.07*bulk,-.06,.3*bulk], r:[-.6,0,0]});
    if (L.horn === 'antler') {
      k.part('head', cyl(.018,.026,.32,4), '#d4c09a', {p:[side*.12*bulk,.3*bulk,-.02], r:[0,0,side*-.5]});
      k.part('head', cyl(.015,.02,.18,4), '#d4c09a', {p:[side*.22*bulk,.42*bulk,.04], r:[.4,0,side*.3]});
    }
    if (L.horn === 'mandible') k.part('head', cone(.025,.18,3), metal, {p:[side*.07,-.05,.28*bulk], r:[1.6,side*.4,0]});
  }
  k.bone('tail0', 'body', [0,.08,-.38*bulk]);
  if (L.tail === 'bushy') k.part('tail0', cone(.11*bulk,.45*bulk,6), fur, {p:[0,.1,-.2*bulk], r:[-2.2,0,0]});
  else if (L.tail === 'long') k.part('tail0', cone(.1*bulk,.7*bulk,5), fur, {p:[0,-.05,-.32*bulk], r:[-1.75,0,0]});
  else if (L.tail === 'thin') k.part('tail0', cyl(.012,.025,.5*bulk,4), fur, {p:[0,.08,-.24*bulk], r:[-2.2,0,0]});
  else k.part('tail0', ball(.06*bulk,5,4), fur, {p:[0,0,-.04]});
  if (L.wings) wings(k, 'body', L.wings, L, .9);
  if (L.legendary) k.part('head', ring(.14,.025,10), '#ffd76a', {p:[0,.42*bulk,0], r:[Math.PI/2,0,0], glow:true});
}

function drake(k, L) {
  const [cloth, second, metal, glowC] = L.palette;
  const scale = cloth, belly = metal;
  k.bone('root', null);
  k.bone('body', 'root', [0,.62,0]);
  k.part('body', cyl(.25,.3,.9,8), scale, {p:[0,0,0], r:[Math.PI/2,0,0], s:[1,1,.9]});
  k.part('body', box(.32,.16,.7), belly, {p:[0,-.18,0]});
  for (let i = 0; i < 4; i++) k.part('body', cone(.06,.18,4), metal, {p:[0,.27,.3-i*.2]});
  for (const [name,x,z] of [['legFL',-1,1],['legFR',1,1],['legBL',-1,-1],['legBR',1,-1]]) {
    k.bone(name, 'body', [x*.2,-.12,z*.3]);
    k.part(name, cyl(.09,.065,.46,5), scale, {p:[0,-.22,0]});
    for (const c of [-.04,0,.04]) k.part(name, cone(.02,.08,3), '#efe6d2', {p:[c,-.46,.09], r:[Math.PI/2,0,0]});
  }
  k.bone('neck0', 'body', [0,.14,.42]);
  k.part('neck0', cyl(.11,.15,.4,6), scale, {p:[0,.16,.05], r:[.55,0,0]});
  k.bone('neck1', 'neck0', [0,.34,.18]);
  k.part('neck1', cyl(.09,.11,.3,6), scale, {p:[0,.12,.04], r:[.35,0,0]});
  k.bone('head', 'neck1', [0,.28,.1]);
  k.part('head', box(.24,.18,.3), scale, {p:[0,0,.06]});
  k.part('head', box(.18,.09,.26), shadeHex(scale,.85), {p:[0,-.06,.26]});
  k.bone('jaw', 'head', [0,-.1,.04]);
  k.part('jaw', box(.16,.05,.3), belly, {p:[0,-.02,.18]});
  for (const side of [-1,1]) {
    k.part('head', box(.06,.035,.02), glowC, {p:[side*.09,.04,.21], glow:true});
    const sweep = L.horns === 'crown' ? .5 : 1.2;
    k.part('head', cone(.045,.32,5), '#e9dfc6', {p:[side*.09,.14,-.1], r:[-sweep,0,side*-.3]});
    if (L.horns === 'crown') k.part('head', cone(.03,.2,4), '#e9dfc6', {p:[side*.15,.08,-.04], r:[-.9,0,side*-.9]});
  }
  wings(k, 'body', 'bat', L, 1.6);
  k.bone('tail0', 'body', [0,.02,-.45]);
  k.part('tail0', cyl(.08,.14,.5,6), scale, {p:[0,0,-.22], r:[-Math.PI/2+.25,0,0]});
  k.bone('tail1', 'tail0', [0,-.06,-.48]);
  k.part('tail1', cyl(.03,.08,.5,5), scale, {p:[0,0,-.22], r:[-Math.PI/2+.15,0,0]});
  k.part('tail1', cone(.08,.16,4), metal, {p:[0,0,-.5], r:[-Math.PI/2,0,0], s:[1,1,.3]});
  if (L.legendary) k.part('head', ring(.16,.025,10), '#ffd76a', {p:[0,.34,0], r:[Math.PI/2,0,0], glow:true});
}

function serpent(k, L) {
  const [cloth, second, metal, glowC] = L.palette;
  k.bone('root', null);
  k.bone('body', 'root', [0,0,0]);
  k.part('body', cyl(.3,.36,.18,8), shadeHex(cloth,.8), {p:[0,.08,-.1]});
  let parent = 'body';
  const segs = 5;
  for (let i = 0; i < segs; i++) {
    const name = k.bone('seg' + i, parent, i ? [0,.22,0] : [0,.14,-.06]);
    const r = .22 - i*.025;
    k.part(name, cyl(r*.92,r,.26,7), i % 2 ? cloth : shadeHex(cloth,1.1), {p:[0,.11,0]});
    k.part(name, box(r*1.1,.2,.05), metal, {p:[0,.11,r*.9]});
    if(L.variant==='coil'){
      k.part(name,ring(r*.95,.029,9),metal,{p:[0,.16,0],r:[Math.PI/2,0,0]});
      k.part(name,gem(.035),glowC,{p:[0,.13,r*1.17],glow:true});
    }
    if (L.fins && i > 1) k.part(name, cone(.07,.2,3), glowC, {p:[0,.12,-r], r:[-.5,0,0], s:[.3,1,1]});
    parent = name;
  }
  k.bone('head', parent, [0,.22,0]);
  k.part('head', ball(.2,8,6), cloth, {p:[0,.06,.08], s:[1,.85,1.3]});
  k.bone('jaw', 'head', [0,-.04,.05]);
  k.part('jaw', box(.22,.05,.3), metal, {p:[0,-.04,.18]});
  for (const side of [-1,1]) {
    k.part('head', box(.05,.04,.03), glowC, {p:[side*.1,.12,.24], glow:true});
    k.part('head', cone(.07,.28,4), second, {p:[side*.15,.12,-.08], r:[-1.2,0,side*-.6], s:[.4,1,1]});
  }
  if (L.wings) wings(k, 'seg2', 'bat', L, 1.1);
  if (L.legendary) k.part('head', ring(.15,.025,10), '#ffd76a', {p:[0,.36,0], r:[Math.PI/2,0,0], glow:true});
}

function bird(k, L) {
  const [cloth, second, metal, glowC] = L.palette;
  k.bone('root', null);
  k.bone('body', 'root', [0,.55,0]);
  k.part('body', ball(.2,8,6), cloth, {p:[0,0,0], s:[1,1,1.35]});
  k.part('body', ball(.15,6,4), shadeHex(cloth,1.25), {p:[0,-.05,.1]});
  k.bone('head', 'body', [0,.18,.18]);
  k.part('head', ball(.14,8,6), cloth, {p:[0,.04,0]});
  if (L.beak) k.part('head', cone(.05,.18,4), '#e2b04a', {p:[0,.02,.18], r:[Math.PI/2,0,0]});
  else k.part('head', box(.05,.04,.04), '#ddd', {p:[0,-.02,.13]});
  for (const side of [-1,1]) {
    k.part('head', box(.04,.04,.02), '#14121a', {p:[side*.07,.07,.11]});
    k.part('head', box(.015,.015,.01), '#fff', {p:[side*.066,.08,.12], glow:true});
    k.bone(side < 0 ? 'legL' : 'legR', 'body', [side*.07,-.16,0]);
    k.part(side < 0 ? 'legL' : 'legR', cyl(.012,.012,.22,4), '#c9963c', {p:[0,-.1,0]});
  }
  k.part('head', cone(.05,.14,4), second, {p:[0,.18,-.04], r:[-.5,0,0]});
  k.bone('tail0', 'body', [0,0,-.25]);
  k.part('tail0', box(.18,.03,.24), second, {p:[0,0,-.1], r:[.3,0,0]});
  wings(k, 'body', L.wings || 'feather', L, .85);
  if(L.wingedRider){
    k.part('body',cyl(.075,.095,.28,7),metal,{p:[0,.27,-.13]});
    k.part('body',box(.19,.07,.15),second,{p:[0,.30,-.14]});
    k.part('body',ball(.087,7,5),metal,{p:[0,.45,-.13]});
    k.part('body',cyl(.014,.017,.75,5),metal,{p:[.12,.28,.19],r:[.97,0,0]});
  }
  if (L.legendary) k.part('head', ring(.1,.02,10), '#ffd76a', {p:[0,.26,0], r:[Math.PI/2,0,0], glow:true});
}

function tree(k, L) {
  const bark = '#6b4b30', leaf = L.palette[0], leaf2 = shadeHex(leaf, 1.25), glowC = L.palette[3];
  k.bone('root', null);
  k.bone('body', 'root', [0,0,0]);
  for (const side of [-1,1]) {
    const leg = k.bone(side < 0 ? 'legL' : 'legR', 'body', [side*.16,.42,0]);
    k.part(leg, cyl(.09,.14,.45,5), bark, {p:[0,-.2,0]});
    k.part(leg, cone(.16,.12,5), bark, {p:[0,-.42,.05], r:[Math.PI,0,0], s:[1,1,1.4]});
  }
  k.bone('torso', 'body', [0,.42,0]);
  k.part('torso', cyl(.24,.3,.9,7), bark, {p:[0,.42,0]});
  for (const side of [-1,1]) k.part('torso', box(.06,.04,.02), glowC, {p:[side*.09,.66,.23], glow:true});
  k.part('torso', box(.16,.03,.02), '#2c1d12', {p:[0,.52,.24]});
  for (const side of [-1,1]) {
    const arm = k.bone(side < 0 ? 'armL' : 'armR', 'torso', [side*.26,.7,0]);
    k.part(arm, cyl(.05,.08,.55,5), bark, {p:[side*.12,-.22,0], r:[0,0,side*.4]});
    k.part(arm, rock(.12,0), leaf2, {p:[side*.24,-.5,0]});
  }
  k.bone('head', 'torso', [0,.9,0]);
  for (const [x,y,z,r] of [[0,.2,0,.42],[-.28,.05,.1,.28],[.3,.08,-.05,.3],[.05,.35,-.15,.3],[0,.05,.25,.24]]) {
    k.part('head', rock(r,0), Math.abs(x) > .1 ? leaf2 : leaf, {p:[x,y,z]});
  }
  for (let i = 0; i < 4; i++) k.part('head', gem(.04,0), glowC, {p:[Math.sin(i*1.7)*.35,.2+Math.cos(i*2.3)*.18,.2], glow:true});
  if (L.legendary) k.part('head', ring(.25,.03,12), '#ffd76a', {p:[0,.68,0], r:[Math.PI/2,0,0], glow:true});
}

function golem(k, L) {
  const stone = L.skin || '#9e9a8c', trim = L.palette[2], glowC = L.palette[3];
  k.bone('root', null);
  k.bone('body', 'root', [0,0,0]);
  k.bone('hips', 'body', [0,.58,0]);
  k.part('hips', box(.4,.18,.26), shadeHex(stone,.85));
  for (const side of [-1,1]) {
    const leg = k.bone(side < 0 ? 'legL' : 'legR', 'hips', [side*.13,-.05,0]);
    k.part(leg, box(.16,.42,.18), stone, {p:[0,-.22,0]});
    k.part(leg, box(.2,.1,.26), shadeHex(stone,.75), {p:[0,-.46,.03]});
  }
  k.bone('torso', 'hips', [0,.08,0]);
  k.part('torso', box(.56,.46,.36), stone, {p:[0,.28,0], r:[0,0,0]});
  k.part('torso', box(.6,.08,.38), trim, {p:[0,.44,0]});
  k.part('torso', gem(.08,0), glowC, {p:[0,.3,.19], glow:true});
  for (const side of [-1,1]) {
    const arm = k.bone(side < 0 ? 'armL' : 'armR', 'torso', [side*.36,.42,0]);
    k.part(arm, box(.2,.2,.2), trim, {p:[0,0,0]});
    k.part(arm, box(.15,.32,.16), stone, {p:[0,-.2,0]});
    const fore = k.bone(side < 0 ? 'foreL' : 'foreR', arm, [0,-.36,0]);
    k.part(fore, box(.2,.3,.2), stone, {p:[0,-.12,0]});
    k.part(fore, box(.24,.12,.22), shadeHex(stone,.7), {p:[0,-.3,0]});
  }
  k.bone('head', 'torso', [0,.52,.02]);
  k.part('head', box(.24,.2,.22), stone, {p:[0,.1,0]});
  k.part('head', box(.18,.04,.02), glowC, {p:[0,.12,.115], glow:true});
  if(L.variant==='wastes')for(const side of [-1,1]){
    k.part('torso',rock(.29),trim,{p:[side*.28,.31,0],s:[.65,.8,1]});
    k.part('torso',cone(.10,.43,5),stone,{p:[side*.32,.59,-.02],r:[-.30,0,side*-.42]});
  }
  if (L.legendary) k.part('head', ring(.13,.025,10), '#ffd76a', {p:[0,.3,0], r:[Math.PI/2,0,0], glow:true});
}

function spirit(k, L) {
  const glowC = L.palette[3], cloth = L.palette[0];
  k.bone('root', null);
  k.bone('body', 'root', [0,.5,0]);
  k.part('body', cone(.24,.9,7), cloth, {p:[0,-.05,0], r:[Math.PI,0,0]});
  k.part('body', cone(.16,.5,6), glowC, {p:[0,-.2,0], r:[Math.PI,0,0], glow:true});
  k.bone('torso', 'body', [0,.35,0]);
  k.part('torso', ball(.2,7,5), cloth, {p:[0,0,0], s:[1.1,1,.8]});
  for (const side of [-1,1]) {
    const arm = k.bone(side < 0 ? 'armL' : 'armR', 'torso', [side*.2,.05,0]);
    k.part(arm, cone(.07,.45,5), cloth, {p:[side*.05,-.2,0], r:[0,0,side*.2]});
    k.part(arm, gem(.05,0), glowC, {p:[side*.1,-.45,0], glow:true});
  }
  k.bone('head', 'torso', [0,.24,0]);
  k.part('head', ball(.17,8,6), cloth, {p:[0,.1,0]});
  k.part('head', ball(.14,8,6), '#151520', {p:[0,.1,.04], s:[.9,.95,.85]});
  for (const side of [-1,1]) k.part('head', box(.05,.06,.02), glowC, {p:[side*.06,.12,.15], glow:true});
  k.part('head', cone(.18,.32,6), cloth, {p:[0,.3,-.06], r:[-.4,0,0]});
  if(L.variant==='djinn')for(const side of [-1,1]){
    k.part('torso',ring(.22,.027,11),L.palette[2],{p:[side*.14,.15,0],r:[1.1,side*.55,0]});
    k.part('body',rock(.26,0),L.palette[1],{p:[side*.28,-.28,-.04],s:[1.04,.53,.8]});
  }
  if(L.variant==='lightning')for(const side of [-1,1])for(let i=0;i<3;i++){
    k.part('torso',cyl(.013,.027,.30,4),glowC,{p:[side*(.24+i*.055),.18-i*.12,.13],r:[0,0,side*(i%2?.8:-.76)],glow:true});
  }
  if (L.wings) wings(k, 'torso', L.wings === 'insect' ? 'insect' : 'feather', L, .8);
  if (L.legendary) k.part('head', ring(.13,.025,10), '#ffd76a', {p:[0,.42,0], r:[Math.PI/2,0,0], glow:true});
}

function spider(k,L){
  const [body,lilac,trim,glow]=L.palette;
  k.bone('root',null);
  k.bone('body','root',[0,.30,0]);
  k.part('body',rock(.37,0),lilac,{p:[0,.06,-.2],s:[.94,.74,1.25]});
  k.bone('head','body',[0,.05,.27]);
  k.part('head',ball(.19,7,5),body,{s:[1.12,.70,.97]});
  for(const side of [-1,1]){
    for(let i=0;i<4;i++){
      const leg=k.bone('spider'+side+'-'+i,'body',[side*.13,.02,.25-i*.15]);
      k.part(leg,cyl(.044,.048,.43,5),body,{p:[side*.19,.12,.10-i*.045],r:[0,side*.14,side*-1.15]});
      k.part(leg,cyl(.026,.041,.48,5),lilac,{p:[side*.45,-.06,.18-i*.09],r:[0,0,side*.50]});
    }
    k.part('head',cone(.052,.17,5),trim,{p:[side*.095,-.062,.194],r:[1.43,side*.40,0]});
    for(let i=0;i<3;i++)k.part('head',gem(.025),glow,{p:[side*(.034+i*.037),.043,.166-i*.005],glow:true});
  }
}
function swordwall(k,L){
  k.bone('root',null);k.bone('body','root',[0,.26,0]);
  const [cloth,,metal,glow]=L.palette;
  for(let i=-2;i<=2;i++){
    const blade=k.bone('sword'+i,'body',[i*.244,Math.abs(i)*.083,0]);
    k.part(blade,box(.15,.64,.045),metal,{p:[0,.26,0]});
    k.part(blade,cone(.078,.16,4),metal,{p:[0,.65,0],r:[0,Math.PI/4,0]});
    k.part(blade,box(.22,.05,.067),cloth,{p:[0,-.04,0]});
    k.part(blade,gem(.045),glow,{p:[0,.15,.042],glow:true});
  }
  k.part('body',box(1.24,.089,.12),cloth,{p:[0,.12,-.08]});
}
function myr(k,L){
  const [, ,metal,glow]=L.palette;
  k.bone('root',null);k.bone('body','root',[0,.41,0]);
  k.part('body',rock(.24),metal,{p:[0,.09,0],s:[1,.68,1.24]});
  k.bone('head','body',[0,.23,.16]);
  k.part('head',rock(.14),'#b7b7af',{s:[1,.74,1.62]});
  k.part('head',cone(.055,.20,4),metal,{p:[0,0,.16],r:[Math.PI/2,0,0]});
  k.part('head',gem(.05),glow,{p:[0,.043,.13],glow:true});
  for(const side of [-1,1]){
    const leg=k.bone(side<0?'legL':'legR','body',[side*.12,0,-.02]);
    k.part(leg,cyl(.038,.033,.33,5),metal,{p:[side*.065,-.12,.04],r:[.3,0,side*.39]});
    k.part(leg,cone(.08,.16,4),'#757569',{p:[side*.10,-.27,.04],s:[.76,1,1]});
  }
}
const BUILDERS = {humanoid,demon:humanoid,beast,drake,serpent,bird,tree,golem,spirit,spider,swordwall,myr};
const cache = new Map();
export function blueprintFor(card) {
  const key = card.id;
  if (cache.has(key)) return cache.get(key);
  const look = creatureLook(card);
  if (look.body === 'demon') { look.skin ||= '#6a2a36'; look.tail ||= 'thin'; }
  const kit = new Kit(look.seed);
  BUILDERS[look.body](kit, look);
  const blueprint = {look, bones:kit.blueprint()};
  cache.set(key, blueprint);
  return blueprint;
}

// Build a live rig: a tree of groups with meshes sharing the cached geometry.
export function instantiate(blueprint, {shadows = true} = {}) {
  const material = new THREE.MeshLambertMaterial({vertexColors:true, flatShading:true, transparent:true});
  const glowMaterial = new THREE.MeshBasicMaterial({vertexColors:true, transparent:true});
  const bones = {};
  for (const bone of blueprint.bones) {
    const group = new THREE.Group();
    group.position.set(...bone.pos);
    group.userData.rest = group.position.clone();
    bones[bone.name] = group;
    if (bone.solid) {
      const mesh = new THREE.Mesh(bone.solid, material);
      mesh.castShadow = shadows;
      group.add(mesh);
    }
    if (bone.glow) group.add(new THREE.Mesh(bone.glow, glowMaterial));
    if (bone.parent) bones[bone.parent].add(group);
  }
  return {root:bones.root, bones, material, glowMaterial, look:blueprint.look};
}
export function disposeRig(rig) {
  rig.material.dispose();
  rig.glowMaterial.dispose();
}
