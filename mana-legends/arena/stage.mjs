// The 3D arena for Mana Legends 2.0: one 4 by 8 field, both boards, both
// commanders, and fight playback from simulate()'s event log. Rendering only:
// it reads boards and events and never changes a result.
import * as THREE from '../vendor/three.mjs';
import { Kit, prim, blueprintFor, instantiate, disposeRig } from './models3d.mjs';

const {box,cyl,ball,cone,gem,rock,ring} = prim;
const TEAM = { A: new THREE.Color('#8fe0c8'), B: new THREE.Color('#f29a86') };
const GOLD = new THREE.Color('#ffd98a');
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t*t*(3-2*t);
const pulse = (t, a, b) => t <= a || t >= b ? 0 : Math.sin((t - a) / (b - a) * Math.PI);
export const CELL = { x: 1.3, z: 1.12 };
export const TICK_MS = 230;
const SPELL_COLOR = { breath: '#ff8a3a', thirst: '#ff4d6d', proliferate: '#7cf2c8', spark: '#7fd4ff', outburst: '#ff6a2a', courage: '#ffe08a', fling: '#c86a2a' };

// World position of a field cell. Field row 0 (your back row) is nearest the camera.
export function cellToWorld(x, y) {
  return { x: (x - 1.5) * CELL.x, z: (3.5 - y) * CELL.z };
}

// ----- tiny particle system (additive points) -----
class Particles {
  constructor(scene, max = 420) {
    this.max = max; this.items = [];
    this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max*3); this.col = new Float32Array(max*3);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const dot = document.createElement('canvas');
    dot.width = dot.height = 32;
    const g = dot.getContext('2d'), grad = g.createRadialGradient(16,16,0,16,16,16);
    grad.addColorStop(0,'rgba(255,255,255,1)'); grad.addColorStop(.4,'rgba(255,255,255,.55)'); grad.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0,0,32,32);
    this.texture = new THREE.CanvasTexture(dot);
    this.points = new THREE.Points(this.geo, new THREE.PointsMaterial({size:.22, map:this.texture, vertexColors:true, transparent:true,
      blending:THREE.AdditiveBlending, depthWrite:false, sizeAttenuation:true}));
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  burst(at, color, count = 16, {speed = 1.6, up = 1, life = .8, spread = 1, gravity = -1.2} = {}) {
    const c = new THREE.Color(color);
    for (let i = 0; i < count && this.items.length < this.max; i++) {
      const a = Math.random()*Math.PI*2, r = Math.random()*spread;
      this.items.push({x:at.x, y:at.y, z:at.z, vx:Math.cos(a)*r*speed, vy:(Math.random()*.8+.4)*up*speed, vz:Math.sin(a)*r*speed,
        life, age:0, c, g:gravity});
    }
  }
  update(dt) {
    let n = 0;
    this.items = this.items.filter(p => (p.age += dt) < p.life);
    for (const p of this.items) {
      p.vy += p.g*dt; p.x += p.vx*dt; p.y += p.vy*dt; p.z += p.vz*dt;
      const fade = 1 - p.age/p.life;
      this.pos[n*3] = p.x; this.pos[n*3+1] = p.y; this.pos[n*3+2] = p.z;
      this.col[n*3] = p.c.r*fade; this.col[n*3+1] = p.c.g*fade; this.col[n*3+2] = p.c.b*fade;
      n++;
    }
    this.geo.setDrawRange(0, n);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
    return n > 0;
  }
  dispose() { this.geo.dispose(); this.points.material.dispose(); this.texture.dispose(); }
}

// Floating damage numbers drawn once to a small canvas texture.
function numberSprite(text, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.font = 'bold 44px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 8; ctx.strokeStyle = '#1b0f12'; ctx.strokeText(text, 64, 34);
  ctx.fillStyle = color; ctx.fillText(text, 64, 34);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({map:texture, transparent:true, depthTest:false}));
  sprite.scale.set(.9,.45,1);
  sprite.renderOrder = 10;
  return sprite;
}

// ----- poses -----
function setRot(bone, x=0, y=0, z=0) { if (bone) bone.rotation.set(x,y,z); }
function pose(rig, a, t, dt) {
  const B = rig.bones, L = rig.look;
  const phase = t*2.1 + a.phase;
  const breath = Math.sin(phase);
  const atk = a.attack, hit = a.hit, cast = a.cast, guard = a.block, rest = a.tapped;
  const walk = a.walking;
  const fly = L.flying ? .3 + Math.sin(t*2.4 + a.phase)*.08 : 0;
  B.body.position.y = (B.body.userData.rest.y) + fly + breath*.012 - rest*.08 + pulse(atk,.2,.6)*.12;
  B.body.rotation.x = rest*.18 - hit*.25 + (L.body === 'beast' || L.body === 'drake' ? pulse(atk,.15,.55)*-.25 : 0);
  B.body.rotation.z = Math.sin(phase*.5)*.015;
  // Strike phase: windup 0-.35, strike .35-.55, recover after.
  const wind = ease(atk/.35)*(atk < .55 ? 1 : 1-ease((atk-.55)/.4));
  const strike = atk < .35 ? 0 : atk < .55 ? ease((atk-.35)/.2) : 1-ease((atk-.55)/.4);
  if (B.torso) {
    B.torso.rotation.x = rest*.35 + (L.hunch||0) + strike*.25 - hit*.2 - (L.body === 'spirit' ? 0 : wind*.12);
    B.torso.rotation.y = wind*.35 - strike*.5;
    B.torso.scale.y = 1 + breath*.015;
  }
  if (B.head) {
    B.head.rotation.x = rest*.4 + Math.sin(phase*.7)*.04 - hit*.3;
    B.head.rotation.y = Math.sin(phase*.31)*.15 * (1-atk);
  }
  const ranged = L.ranged;
  if (B.armR) {
    if (L.body === 'tree' || L.body === 'golem') {
      const slam = -2.6*wind + 1.2*strike*(1-wind);
      setRot(B.armR, slam + breath*.05, 0, -.15);
      setRot(B.armL, slam*.9 + breath*.05 - guard*1.1, 0, .15);
    } else if (L.body === 'spirit') {
      setRot(B.armR, -1.2*Math.max(cast, strike) + breath*.1, 0, -.3);
      setRot(B.armL, -1.2*Math.max(cast, strike) - breath*.1, 0, .3);
    } else {
      const raise = ranged ? -1.5*Math.max(wind,strike,cast) : -2.7*wind + -0.9*strike*(1-wind);
      setRot(B.armR, raise - .1 + breath*.04 + walk*Math.sin(t*10)*.5, 0, -.18 - (ranged?0:wind*.2));
      setRot(B.armL, -1.3*guard - cast*1.4 - (ranged ? Math.max(wind,strike)*.6 : 0) - .1 - breath*.04 - walk*Math.sin(t*10)*.5, 0, .18);
      if (B.foreR) setRot(B.foreR, ranged ? -.3 : -.4*wind - .2, 0, 0);
      if (B.foreL) setRot(B.foreL, -.5*guard - .2, 0, 0);
    }
  }
  const stride = walk*Math.sin(t*10)*.6;
  if (B.legL) { setRot(B.legL, stride - rest*.9, 0, 0); setRot(B.legR, -stride - rest*.2, 0, 0); }
  if (B.legFL) {
    const gait = Math.max(walk, pulse(atk,.05,.6))*Math.sin(t*12)*.6;
    setRot(B.legFL, gait - rest*.6, 0, 0); setRot(B.legBR, gait, 0, 0);
    setRot(B.legFR, -gait - rest*.6, 0, 0); setRot(B.legBL, -gait, 0, 0);
  }
  if (B.wingL) {
    const flap = L.flying ? Math.sin(t*(L.body === 'bird' ? 9 : 5) + a.phase)*.55 : Math.sin(phase)*.08 - .25;
    setRot(B.wingL, 0, .3, -flap - .1); setRot(B.wingR, 0, -.3, flap + .1);
  }
  if (B.tail0) setRot(B.tail0, Math.sin(phase*.8)*.08, Math.sin(t*3 + a.phase)*.35, 0);
  if (B.tail1) setRot(B.tail1, 0, Math.sin(t*3 + a.phase - 1)*.4, 0);
  if (B.neck0) { setRot(B.neck0, -strike*.5 + Math.sin(phase)*.05, Math.sin(phase*.4)*.1, 0); setRot(B.neck1, -strike*.3, 0, 0); }
  if (B.jaw) setRot(B.jaw, Math.max(strike, cast)*.55 + (Math.sin(phase*.4) > .9 ? .2 : 0), 0, 0);
  if(L.body==='spider') for(const side of [-1,1])for(let i=0;i<4;i++){
    const leg=B['spider'+side+'-'+i];
    setRot(leg,0,side*Math.sin(phase+i*.8)*.055,side*stride*Math.sin(i*2.1)*.27);
  }
  if (B.seg0) for (let i = 0; i < 5; i++) {
    setRot(B['seg'+i], Math.sin(t*1.8 + i*.9 + a.phase)*.12 + (i > 2 ? strike*.35 : -wind*.15), 0, Math.sin(t*1.3 + i*.7 + a.phase)*.1);
  }
}

// ----- field scenery -----
function buildField(seed = 1) {
  const kit = new Kit(seed);
  kit.bone('env', null);
  const add = (geo, color, opts) => kit.part('env', geo, color, opts);
  const width = CELL.x * 4, depth = CELL.z * 8;
  // Ground, a raised stone field and a darker rim.
  add(box(width + 9, .3, depth + 8), '#33472c', {p:[0,-.32,0], shade:.35});
  add(box(width + .7, .2, depth + .7), '#5b5246', {p:[0,-.1,0], shade:.25});
  for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
    const w = cellToWorld(x, y);
    const tone = (x + y) % 2 ? '#7d735f' : '#706853';
    add(box(CELL.x - .06, .06, CELL.z - .06), y < 4 ? tone : (x + y) % 2 ? '#786b5c' : '#6b5f51', {p:[w.x, .03, w.z], shade:.3});
  }
  // Glowing seam between the two halves.
  for (let i = 0; i < 9; i++) add(box(.42, .025, .05), '#ffe7a8', {p:[(i - 4) * .58, .07, 0], glow:true});
  // Commander daises behind each board.
  for (const [y, tint] of [[-1.35, '#4f7d74'], [8.35, '#8a4d45']]) {
    const w = cellToWorld(1.5, y);
    add(cyl(1.05, 1.25, .35, 8), '#8b8170', {p:[0, .05, w.z], shade:.25});
    add(cyl(.95, .95, .06, 8), tint, {p:[0, .25, w.z]});
    add(ring(.98, .04, 16), '#ffe1a0', {p:[0, .29, w.z], r:[Math.PI/2, 0, 0], glow:true});
  }
  // Scenery along both long edges: trees, rocks and two watchtowers per side.
  const edge = width / 2 + 1.4;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const z = -depth/2 + .6 + i * (depth / 5.2) + (side > 0 ? .5 : 0);
      const x = side * (edge + (i % 2) * .9);
      if (i % 3 === 1) {
        add(rock(.55 + (i % 2) * .2, 0), '#6b6a64', {p:[x, .2, z], s:[1, .8, 1]});
      } else {
        const s = .8 + ((i * 7) % 5) * .08;
        add(cyl(.12*s, .18*s, 1.1*s, 6), '#5a3d26', {p:[x, .5*s, z]});
        add(cone(.75*s, 1.3*s, 7), '#2f5a2a', {p:[x, 1.4*s, z]});
        add(cone(.55*s, 1*s, 7), '#3d7034', {p:[x, 2*s, z]});
      }
    }
    for (const z of [-depth/2 - .8, depth/2 + .8]) {
      const x = side * (width/2 + .9);
      add(box(.6, 1.9, .6), '#a89f8c', {p:[x, .85, z]});
      add(box(.8, .25, .8), '#8e8574', {p:[x, 1.9, z]});
      add(box(.08, .9, .45), z > 0 ? '#3e8a7a' : '#a8463a', {p:[x - side*.34, 1.2, z]});
    }
  }
  for (let i = 0; i < 14; i++) add(gem(.05, 0), '#d8ff9a', {p:[Math.sin(i * 2.1) * (width/2 + 3), .4 + (i % 3) * .3, Math.cos(i * 1.3) * (depth/2 + 2)], glow:true});
  return kit.blueprint()[0];
}

const labelCache = new Map();
function labelTexture(text, color) {
  const key = text + color;
  if (labelCache.has(key)) return labelCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 40;
  const ctx = canvas.getContext('2d');
  ctx.font = 'bold 30px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 6; ctx.strokeStyle = '#120c08'; ctx.strokeText(text, 64, 22);
  ctx.fillStyle = color; ctx.fillText(text, 64, 22);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  labelCache.set(key, texture);
  return texture;
}

// ----- the arena -----
export function makeArena(canvas, options = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({canvas, alpha:true, antialias:(devicePixelRatio || 1) < 2, powerPreference:'high-performance'});
  } catch {
    return null;
  }
  if (!renderer.getContext()) return null;
  const motion = () => options.motion ? options.motion() : true;
  const high = () => (options.quality?.() || 'high') === 'high';
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = high();
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#1c2a2e', 22, 42);
  const camera = new THREE.PerspectiveCamera(36, 2, .1, 90);
  scene.add(new THREE.HemisphereLight('#fff1d6', '#30402a', 1.3));
  const key = new THREE.DirectionalLight('#fff0cf', 1.9);
  key.position.set(5, 11, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, {left:-8, right:8, top:9, bottom:-9, near:1, far:34});
  key.shadow.bias = -.002;
  scene.add(key);
  const rim = new THREE.DirectionalLight('#9fe6ff', .7);
  rim.position.set(-6, 5, -8);
  scene.add(rim);
  const fieldBlue = buildField(3);
  const groundMat = new THREE.MeshLambertMaterial({vertexColors:true, flatShading:true});
  const ground = new THREE.Mesh(fieldBlue.solid, groundMat);
  ground.receiveShadow = true;
  scene.add(ground);
  const glowMat = new THREE.MeshBasicMaterial({vertexColors:true, transparent:true, opacity:.85});
  const glow = fieldBlue.glow ? new THREE.Mesh(fieldBlue.glow, glowMat) : null;
  if (glow) scene.add(glow);
  const particles = new Particles(scene, 600);
  const ringGeo = new THREE.RingGeometry(.4, .5, 24); ringGeo.rotateX(-Math.PI/2);
  const discGeo = new THREE.CircleGeometry(.48, 20); discGeo.rotateX(-Math.PI/2);
  const tileGeo = new THREE.BoxGeometry(CELL.x - .12, .02, CELL.z - .12);
  const sigilGeo = new THREE.RingGeometry(.7, .9, 6, 1); sigilGeo.rotateX(-Math.PI/2);

  // Your 16 placement tiles, tinted during the shop.
  const tiles = new Map();
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const mat = new THREE.MeshBasicMaterial({color:'#8fe0c8', transparent:true, opacity:0, depthWrite:false});
    const tile = new THREE.Mesh(tileGeo, mat);
    const w = cellToWorld(x, y);
    tile.position.set(w.x, .08, w.z);
    scene.add(tile);
    tiles.set(x + ':' + y, tile);
  }

  const actors = new Map();
  const fading = [], bolts = [], numbers = [], sigils = [], later = [];
  let frame = 0, stopped = false, clock = 0, lastFrame = performance.now();
  let view = { shop: true, selected: null, hover: null, targets: false };
  let fight = null;
  let shake = 0;
  const now = () => clock;

  function barSprite(color, center) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({color, transparent:true, depthTest:false, depthWrite:false}));
    if (center) sprite.center.set(0, .5);
    sprite.renderOrder = 8;
    return sprite;
  }

  function createActor(unit) {
    const rig = instantiate(blueprintFor(unit.card), {shadows: high()});
    const holder = new THREE.Group();
    holder.add(rig.root);
    const commander = !!unit.commander;
    const starScale = [1, 1.14, 1.3][(unit.star || 1) - 1] || 1;
    const scale = (commander ? 1.25 : .82) * Math.min(1.2, rig.look.size) * starScale * (unit.token ? .85 : 1);
    rig.root.scale.setScalar(scale);
    const base = new THREE.Group();
    const disc = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({color:'#05090a', transparent:true, opacity:.4, depthWrite:false}));
    disc.position.y = .1;
    const halo = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({color:TEAM[unit.side], transparent:true, opacity:.8, depthWrite:false}));
    halo.position.y = .11;
    base.add(disc, halo);
    base.scale.setScalar(commander ? 1.6 : .95);
    holder.add(base);
    const bar = new THREE.Group();
    const width = commander ? 0 : .75;
    const bg = barSprite('#1a1214', false); bg.scale.set(width + .06, .13, 1);
    const fill = barSprite(unit.side === 'A' ? '#62d38a' : '#e25a4c', true); fill.scale.set(width, .09, 1);
    const shield = barSprite('#f6f1da', true); shield.position.y = .07; shield.scale.set(0, .045, 1);
    const stars = new THREE.Sprite(new THREE.SpriteMaterial({map:labelTexture('★'.repeat(unit.star || 1), '#ffd98a'), transparent:true, depthTest:false}));
    stars.scale.set(.5, .16, 1); stars.position.y = .17; stars.renderOrder = 9;
    if (!commander) bar.add(bg, fill, shield, stars);
    const height = (rig.look.flying ? 1.65 : 1.25) * scale / .6 * .62 + .35;
    bar.position.y = commander ? 0 : height;
    holder.add(bar);
    const w = cellToWorld(unit.x, unit.y);
    holder.position.set(w.x, commander ? .3 : 0, w.z);
    holder.rotation.y = unit.side === 'A' ? Math.PI : 0;
    scene.add(holder);
    return {
      key: unit.key, side: unit.side, commander, holder, rig, halo, base, bar, fill, shield, width, scale, height,
      hp: unit.hp, maxHp: unit.maxHp || unit.hp || 1, shieldValue: unit.shield || 0,
      x: unit.x, y: unit.y, from: holder.position.clone(), to: holder.position.clone(), moveAt: -9, moveDur: 0,
      attack: 1, attackAt: -9, attackDur: .45, hit: 0, hitAt: -9, cast: 0, castAt: -9, walking: 0, phase: Math.random() * 6,
      yaw: holder.rotation.y, yawTarget: holder.rotation.y, lunge: new THREE.Vector3(), dead: false,
    };
  }

  function disposeActor(actor) {
    scene.remove(actor.holder);
    disposeRig(actor.rig);
    actor.halo.material.dispose();
    actor.base.children[0].material.dispose();
    for (const sprite of actor.bar.children) sprite.material.dispose();
  }

  function head(actor) {
    return actor.holder.position.clone().add(new THREE.Vector3(0, actor.commander ? 1.6 : actor.height * .7, 0));
  }

  function face(actor, point) {
    const dx = point.x - actor.holder.position.x, dz = point.z - actor.holder.position.z;
    if (Math.abs(dx) + Math.abs(dz) > .01) actor.yawTarget = Math.atan2(dx, dz);
  }

  // Bars fill from their left edge in screen space. A sprite's center is in screen space,
  // so it carries the offset; a world-space offset would point into the screen in side view.
  function setBar(sprite, width, part) {
    sprite.scale.x = Math.max(1e-4, width * part);
    sprite.center.x = width / 2 / sprite.scale.x;
  }
  function paintBar(actor) {
    const ratio = Math.max(0, Math.min(1, actor.hp / Math.max(1, actor.maxHp)));
    setBar(actor.fill, actor.width, ratio);
    setBar(actor.shield, actor.width, Math.min(1, actor.shieldValue / Math.max(1, actor.maxHp)));
  }

  // Shop view: place every creature on its cell. Keeps actors that still exist.
  function setScene(next) {
    view = { ...view, ...next };
    if (fight) return;
    const seen = new Set();
    for (const unit of [...(next.units || []), ...(next.commanders || [])]) {
      seen.add(unit.key);
      let actor = actors.get(unit.key);
      if (actor && (actor.cardId !== unit.card.id || actor.star !== unit.star)) { disposeActor(actor); actor = null; }
      if (!actor) {
        actor = createActor(unit);
        actor.cardId = unit.card.id; actor.star = unit.star;
        actors.set(unit.key, actor);
        if (motion() && next.pop) particles.burst(actor.holder.position.clone().setY(.3), actor.rig.look.glow, 16, {up:1.6, life:.7, spread:.5});
      }
      const w = cellToWorld(unit.x, unit.y);
      actor.holder.position.set(w.x, actor.commander ? .3 : 0, w.z);
      actor.from.copy(actor.holder.position); actor.to.copy(actor.holder.position);
      actor.x = unit.x; actor.y = unit.y;
      actor.hp = unit.hp; actor.maxHp = unit.maxHp || unit.hp || 1; actor.shieldValue = unit.shield || 0;
      actor.dead = unit.hp <= 0;
      actor.yawTarget = actor.yaw = unit.side === 'A' ? Math.PI : 0;
      actor.holder.rotation.set(0, actor.yaw, 0);
      actor.rig.root.rotation.set(0, 0, 0); actor.rig.root.position.set(0, 0, 0);
      actor.rig.material.opacity = actor.rig.glowMaterial.opacity = actor.dead ? .35 : 1;
      paintBar(actor);
    }
    for (const [keyName, actor] of actors) if (!seen.has(keyName)) { disposeActor(actor); actors.delete(keyName); }
  }

  function bolt(from, to, color, dur = .3, size = .12) {
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(size, 0), new THREE.MeshBasicMaterial({color}));
    mesh.visible = false;
    scene.add(mesh);
    bolts.push({mesh, from, to, at:now(), dur, color});
  }
  function spawnNumber(at, text, color) {
    const canvasText = document.createElement('canvas');
    canvasText.width = 128; canvasText.height = 64;
    const ctx = canvasText.getContext('2d');
    ctx.font = 'bold 42px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 8; ctx.strokeStyle = '#1b0f12'; ctx.strokeText(text, 64, 34);
    ctx.fillStyle = color; ctx.fillText(text, 64, 34);
    const texture = new THREE.CanvasTexture(canvasText);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({map:texture, transparent:true, depthTest:false}));
    sprite.scale.set(.8, .4, 1);
    sprite.renderOrder = 10;
    sprite.position.copy(at);
    scene.add(sprite);
    numbers.push({sprite, at:now(), y:at.y});
  }
  function sigil(at, color) {
    const mat = new THREE.MeshBasicMaterial({color, transparent:true, opacity:.9, depthWrite:false, blending:THREE.AdditiveBlending});
    const mesh = new THREE.Mesh(sigilGeo, mat);
    mesh.position.set(at.x, .14, at.z);
    scene.add(mesh);
    sigils.push({mesh, at:now()});
  }
  function after(seconds, fn) { later.push({at: now() + seconds, fn}); }

  function actorFor(side, id) { return id ? actors.get(side + ':' + id) : null; }
  const other = side => side === 'A' ? 'B' : 'A';

  // ----- fight playback -----
  function tickSeconds() {
    return TICK_MS / 1000 / Math.max(.25, fight?.speed?.() || 1);
  }

  function hurt(target, event, delay, color) {
    after(delay, () => {
      if (!target) return;
      target.hitAt = now();
      if (Number.isFinite(event.hp)) target.hp = event.hp;
      if (Number.isFinite(event.shield)) target.shieldValue = event.shield;
      paintBar(target);
      const at = head(target);
      spawnNumber(at.clone().add(new THREE.Vector3(0, .25, 0)), String(event.amount), event.amount >= 40 ? '#ffd35c' : '#ffc29d');
      particles.burst(at, color || '#ffb08a', 12, {speed:1.3, life:.55});
      if (event.amount >= 40) shake = Math.max(shake, .14);
    });
  }

  function apply(event) {
    fight.onEvent?.(event);
    const ts = tickSeconds();
    switch (event.kind) {
      case 'move': {
        const actor = actorFor(event.side, event.sourceId);
        if (!actor) break;
        const w = cellToWorld(event.x, event.y);
        actor.from.copy(actor.holder.position);
        actor.to.set(w.x, 0, w.z);
        actor.moveAt = now();
        actor.moveDur = Math.max(.12, (event.beats || 3) * ts * .9);
        actor.x = event.x; actor.y = event.y;
        face(actor, actor.to);
        break;
      }
      case 'damage': {
        const target = actorFor(event.side, event.targetId);
        const source = actorFor(other(event.side), event.sourceId);
        if (event.via === 'melee' && source) {
          if (target) face(source, target.holder.position);
          source.attackAt = now(); source.attackDur = Math.min(.5, Math.max(.25, ts * 2));
          if (target) source.lunge.subVectors(target.holder.position, source.holder.position).setY(0).normalize().multiplyScalar(.35);
          hurt(target, event, source.attackDur * .5, source.rig.look.glow);
        } else if (event.via === 'commander') {
          hurt(target, event, .5, '#ffb35c');
        } else {
          if (source && target) {
            face(source, target.holder.position);
            source.castAt = now();
            bolt(head(source), head(target), source.rig.look.glow, .28);
          }
          hurt(target, event, source ? .28 : .05, source?.rig.look.glow);
        }
        break;
      }
      case 'heal': {
        for (const [id, hp] of Object.entries(event.hps || {})) {
          const ally = actorFor(event.side, id);
          if (!ally) continue;
          after(.2, () => {
            ally.hp = hp; if (hp > ally.maxHp) ally.maxHp = hp; paintBar(ally);
            particles.burst(head(ally), '#9dffb8', 8, {up:1.4, gravity:.2, life:.7, spread:.4});
          });
        }
        if (event.amount && Object.keys(event.hps || {}).length === 1) {
          const ally = actorFor(event.side, Object.keys(event.hps)[0]);
          if (ally) after(.25, () => spawnNumber(head(ally).add(new THREE.Vector3(.25, .4, 0)), '+' + event.amount, '#b8ffb0'));
        }
        break;
      }
      case 'shield':
      case 'ability': {
        const source = actorFor(event.side, event.sourceId);
        if (source) { source.castAt = now(); particles.burst(head(source), source.rig.look.glow, 10, {up:1.2, gravity:.1, life:.6, spread:.4}); }
        if (Number.isFinite(event.shield) && event.targetId) {
          const target = actorFor(event.kind === 'shield' ? event.side : other(event.side), event.targetId);
          if (target) { target.shieldValue = event.shield; paintBar(target); particles.burst(head(target), '#f6f1da', 10, {up:.8, life:.6, spread:.5}); }
        }
        break;
      }
      case 'commander': {
        const caster = actorFor(event.side, event.sourceId);
        const color = SPELL_COLOR[event.spellKind] || '#ffd98a';
        if (caster) { caster.castAt = now(); sigil(caster.holder.position, color); particles.burst(head(caster), color, 30, {up:2, gravity:.2, life:1, spread:.8}); }
        const target = event.targetId ? actorFor(other(event.side), event.targetId) : null;
        if (event.spellKind === 'breath' && caster && target) {
          for (let i = 0; i < 6; i++) after(i * .05, () => bolt(head(caster), head(target), i % 2 ? '#ffd35c' : '#ff6a2a', .42, .16));
          shake = Math.max(shake, .1);
        } else if (event.spellKind === 'thirst' && caster && target) {
          after(.45, () => bolt(head(target), head(caster), '#ff4d6d', .4, .12));
          particles.burst(head(target), '#ff4d6d', 18, {up:1, life:.8, spread:.4});
        } else if ((event.spellKind === 'spark' || event.spellKind === 'outburst') && caster && target) {
          const big = event.spellKind === 'outburst';
          for (let i = 0; i < (big ? 4 : 1); i++) after(i * .06, () => bolt(head(caster), head(target), i % 2 ? '#ff6a2a' : '#7fd4ff', big ? .38 : .26, big ? .14 : .1));
          if (big) shake = Math.max(shake, .08);
        } else if (event.spellKind === 'courage') {
          const ally = event.allyId ? actorFor(event.side, event.allyId) : null;
          if (ally) { sigil(ally.holder.position, color); particles.burst(head(ally), color, 22, {up:1.8, gravity:.1, life:1, spread:.4}); spawnNumber(head(ally).add(new THREE.Vector3(.25, .5, 0)), '+' + event.amount + '⚔', '#ffe08a'); }
        } else if (event.spellKind === 'fling') {
          const ally = event.allyId ? actorFor(event.side, event.allyId) : null;
          if (ally && target) { bolt(head(ally), head(target), '#ff9a5c', .45, .2); shake = Math.max(shake, .1); }
        } else if (event.spellKind === 'proliferate') {
          for (const actor of actors.values()) {
            if (actor.side !== event.side || actor.commander || actor.dead) continue;
            sigil(actor.holder.position, color);
            particles.burst(head(actor), color, 10, {up:1.6, gravity:.1, life:.8, spread:.3});
            if (event.shields?.[actor.key.split(':')[1]] !== undefined) { actor.shieldValue = event.shields[actor.key.split(':')[1]]; paintBar(actor); }
          }
        }
        break;
      }
      case 'death': {
        const actor = actorFor(event.side, event.targetId);
        if (!actor || actor.dead) break;
        after(.35, () => {
          actor.dead = true; actor.hp = 0; paintBar(actor);
          fading.push({actor, at:now()});
          particles.burst(head(actor), '#9a8f86', 18, {speed:1, up:.7, life:.9});
        });
        break;
      }
    }
  }

  function play(result, hooks = {}) {
    finishFight(false);
    // Fresh actors at their opening cells, with full life.
    const units = result.opening.map(unit => ({ ...unit, key: unit.side + ':' + unit.instanceId, card: hooks.cardFor(unit), maxHp: unit.hp }));
    const commanders = (hooks.commanders || []);
    setScene({ units, commanders, shop: false, selected: null, hover: null });
    fight = {
      events: result.events, index: 0, t: -5, end: (result.events.at(-1)?.tick || 0) + 7,
      speed: hooks.speed, onEvent: hooks.onEvent, onDone: hooks.onDone,
    };
    if (!motion()) skip();
  }

  function skip() {
    if (!fight) return;
    const current = fight;
    for (; current.index < current.events.length; current.index++) {
      const event = current.events[current.index];
      current.onEvent?.(event);
      if (event.kind === 'damage' || event.kind === 'death') {
        const target = actorFor(event.side, event.targetId);
        if (target && event.kind === 'damage') { if (Number.isFinite(event.hp)) target.hp = event.hp; if (Number.isFinite(event.shield)) target.shieldValue = event.shield; paintBar(target); }
        if (target && event.kind === 'death') { target.dead = true; target.hp = 0; paintBar(target); }
      } else if (event.kind === 'move') {
        const actor = actorFor(event.side, event.sourceId);
        if (actor) { const w = cellToWorld(event.x, event.y); actor.to.set(w.x, 0, w.z); actor.holder.position.copy(actor.to); actor.moveAt = -9; }
      } else if (event.kind === 'heal') {
        for (const [id, hp] of Object.entries(event.hps || {})) { const ally = actorFor(event.side, id); if (ally) { ally.hp = hp; paintBar(ally); } }
      }
    }
    later.length = 0;
    for (const actor of actors.values()) if (actor.dead) { actor.rig.root.rotation.z = actor.side === 'A' ? 1.3 : -1.3; actor.rig.material.opacity = actor.rig.glowMaterial.opacity = .25; actor.bar.visible = false; }
    finishFight(true);
  }

  function finishFight(notify) {
    if (!fight) return;
    const done = fight.onDone;
    fight = null;
    if (notify) done?.();
  }

  function stepFight(dt) {
    if (!fight) return;
    fight.t += dt / tickSeconds();
    while (fight && fight.index < fight.events.length && fight.events[fight.index].tick <= fight.t) apply(fight.events[fight.index++]);
    if (fight && fight.index >= fight.events.length && fight.t >= fight.end) finishFight(true);
  }

  // ----- camera -----
  // Tall or squarish canvases look down the field from your side. Wide, short canvases
  // (phones on their side, wide windows) look across it instead, your side on the left,
  // so the long field runs along the long edge of the screen.
  const look = new THREE.Vector3(0, .3, .1);
  const base = new THREE.Vector3();
  let sideView = false;
  const corners = (side) => {
    // Seen from the side, the commanders' daises may run a little past the edges.
    const [y0, y1] = side ? [-1.45, 8.45] : [-1.9, 9];
    const out = [];
    for (const [x, y] of [[-.55, y0], [3.55, y0], [-.55, y1], [3.55, y1]]) { const w = cellToWorld(x, y); out.push(new THREE.Vector3(w.x, 0, w.z), new THREE.Vector3(w.x, 1.4, w.z)); }
    return out;
  };
  function placeCamera(dist, elevation) {
    const flat = Math.cos(elevation) * dist;
    base.set(look.x + (sideView ? flat : 0), look.y + Math.sin(elevation) * dist, look.z + (sideView ? 0 : flat));
    camera.position.copy(base);
    camera.lookAt(look);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  function fitCamera(aspect) {
    camera.aspect = aspect;
    sideView = aspect > 1.55;
    look.z = sideView ? 0 : .1;
    const elevation = sideView ? 1.02 : aspect > 1.3 ? .98 : .9;
    const edge = corners(sideView);
    let lo = 4, hi = 60;
    for (let i = 0; i < 24; i++) {
      const dist = (lo + hi) / 2;
      placeCamera(dist, elevation);
      const fits = edge.every(point => { const p = point.clone().project(camera); return Math.abs(p.x) <= .97 && Math.abs(p.y) <= .95; });
      if (fits) hi = dist; else lo = dist;
    }
    placeCamera(hi, elevation);
  }
  let sizeKey = '';
  function resize() {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width)), h = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(high() ? 2 : 1.25, devicePixelRatio || 1);
    const next = w + 'x' + h + 'x' + dpr;
    if (next === sizeKey) return false;
    sizeKey = next;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    fitCamera(w / h);
    options.onLayout?.({ sideView });
    return true;
  }

  // Screen rectangle (CSS pixels, relative to the canvas) of a field cell.
  function cellRect(x, y) {
    const rect = canvas.getBoundingClientRect();
    const w = cellToWorld(x, y);
    const pts = [[-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]].map(([dx, dz]) => new THREE.Vector3(w.x + dx * CELL.x, 0, w.z + dz * CELL.z).project(camera));
    const xs = pts.map(p => (p.x + 1) / 2 * rect.width), ys = pts.map(p => (1 - p.y) / 2 * rect.height);
    const center = new THREE.Vector3(w.x, .5, w.z).project(camera);
    return {
      left: Math.min(...xs), top: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys),
      cx: (center.x + 1) / 2 * rect.width, cy: (1 - center.y) / 2 * rect.height,
    };
  }

  // ----- frame loop -----
  function loop(stamp) {
    frame = requestAnimationFrame(loop);
    if (stopped || document.hidden) { lastFrame = stamp; return; }
    const dt = Math.min(.1, Math.max(0, (stamp - lastFrame) / 1000));
    lastFrame = stamp;
    clock += dt;
    resize();
    stepFight(dt);
    for (let i = later.length - 1; i >= 0; i--) if (later[i].at <= clock) { const job = later[i]; later.splice(i, 1); job.fn(); }
    const t = clock;
    for (const actor of actors.values()) {
      // Walking between cells.
      if (actor.moveAt > 0) {
        const p = (t - actor.moveAt) / actor.moveDur;
        if (p >= 1) { actor.holder.position.copy(actor.to); actor.moveAt = -9; actor.walking = Math.max(0, actor.walking - dt * 5); }
        else { actor.holder.position.lerpVectors(actor.from, actor.to, ease(p)); actor.holder.position.y = Math.abs(Math.sin(p * Math.PI * 2)) * .06; actor.walking = 1; }
      } else actor.walking = Math.max(0, actor.walking - dt * 4);
      // Turn smoothly toward the facing target.
      let diff = actor.yawTarget - actor.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      actor.yaw += diff * Math.min(1, dt * 10);
      actor.holder.rotation.y = actor.yaw;
      actor.bar.rotation.y = -actor.yaw;
      actor.attack = Math.min(1, (t - actor.attackAt) / actor.attackDur);
      const lungeAmount = pulse(actor.attack, .25, .75);
      actor.rig.root.position.x = actor.lunge.x * lungeAmount * Math.cos(actor.yaw) - actor.lunge.z * lungeAmount * Math.sin(actor.yaw);
      actor.rig.root.position.z = actor.lunge.x * lungeAmount * Math.sin(actor.yaw) + actor.lunge.z * lungeAmount * Math.cos(actor.yaw);
      actor.hit = Math.max(0, 1 - (t - actor.hitAt) / .3);
      actor.cast = pulse((t - actor.castAt) / .6, 0, 1);
      if (!actor.dead) pose(actor.rig, { attack: actor.attack, hit: actor.hit, cast: actor.cast, block: 0, tapped: 0, walking: actor.walking, phase: actor.phase }, t, dt);
      const flash = actor.hit > 0 ? 1 + actor.hit * .9 : 1;
      actor.rig.material.color.setRGB(flash, flash * (1 - actor.hit * .3), flash * (1 - actor.hit * .3));
      const isSelected = view.selected === actor.key;
      actor.halo.material.color.copy(isSelected ? GOLD : TEAM[actor.side]);
      actor.halo.material.opacity = actor.dead ? .15 : isSelected ? .7 + Math.sin(t * 6) * .25 : .75;
      actor.base.scale.setScalar((actor.commander ? 1.6 : .95) * (isSelected ? 1.12 + Math.sin(t * 6) * .05 : 1));
    }
    for (let i = fading.length - 1; i >= 0; i--) {
      const {actor, at} = fading[i];
      const age = Math.min(1, (t - at) / .9);
      actor.rig.root.rotation.z = -ease(age * 1.3) * 1.35 * (actor.side === 'A' ? -1 : 1);
      actor.rig.root.position.y = -age * .15;
      actor.rig.material.opacity = actor.rig.glowMaterial.opacity = 1 - age * .75;
      actor.bar.visible = age < .5;
      if (age >= 1) fading.splice(i, 1);
    }
    for (const [cell, tile] of tiles) {
      const hover = view.hover && view.hover === cell;
      tile.material.opacity = !view.shop ? 0 : hover ? .55 : view.targets ? .28 + Math.sin(t * 4) * .06 : .12;
      tile.material.color.set(hover ? '#ffd98a' : '#8fe0c8');
    }
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      const p = (t - b.at) / b.dur;
      if (p >= 1) { particles.burst(b.to, b.color, 10, {speed:1.4, life:.45}); scene.remove(b.mesh); b.mesh.geometry.dispose(); b.mesh.material.dispose(); bolts.splice(i, 1); continue; }
      b.mesh.visible = true;
      b.mesh.position.lerpVectors(b.from, b.to, p);
      b.mesh.position.y += Math.sin(p * Math.PI) * .5;
      b.mesh.rotation.y += dt * 12;
      particles.burst(b.mesh.position, b.color, 1, {speed:.3, life:.3, gravity:0});
    }
    for (let i = numbers.length - 1; i >= 0; i--) {
      const n = numbers[i];
      const age = t - n.at;
      if (age > 1) { scene.remove(n.sprite); n.sprite.material.map.dispose(); n.sprite.material.dispose(); numbers.splice(i, 1); continue; }
      n.sprite.position.y = n.y + age * .8;
      n.sprite.material.opacity = Math.min(1, (1 - age) * 3);
    }
    for (let i = sigils.length - 1; i >= 0; i--) {
      const s = sigils[i];
      const age = t - s.at;
      if (age > 1) { scene.remove(s.mesh); s.mesh.material.dispose(); sigils.splice(i, 1); continue; }
      s.mesh.rotation.y = age * 2;
      s.mesh.scale.setScalar(1 + age * .8);
      s.mesh.material.opacity = .9 * (1 - age);
    }
    particles.update(dt);
    if (glow) glowMat.opacity = .7 + Math.sin(t * 1.5) * .15;
    if (shake > 0 && motion()) {
      shake = Math.max(0, shake - dt);
      camera.position.copy(base);
      camera.position[sideView ? 'z' : 'x'] += (Math.random() - .5) * shake * .6;
    } else if (!camera.position.equals(base)) camera.position.copy(base);
    renderer.render(scene, camera);
    canvas.dataset.frames = String((Number(canvas.dataset.frames) || 0) + 1);
  }
  canvas.addEventListener('webglcontextlost', event => event.preventDefault());
  canvas.dataset.renderer = 'webgl';
  frame = requestAnimationFrame(loop);
  resize();

  return {
    kind: 'webgl',
    setScene,
    setView(next) { view = { ...view, ...next }; },
    get sideView() { return sideView; },
    play,
    skip,
    cellRect,
    resize,
    get playing() { return !!fight; },
    dispose() {
      stopped = true;
      cancelAnimationFrame(frame);
      for (const actor of actors.values()) disposeActor(actor);
      particles.dispose();
      ground.geometry.dispose(); groundMat.dispose(); glow?.geometry.dispose(); glowMat.dispose();
      ringGeo.dispose(); discGeo.dispose(); tileGeo.dispose(); sigilGeo.dispose();
      renderer.dispose();
    },
  };
}
