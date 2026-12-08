// WebGL battlefield: lit low-poly arenas, animated creature rigs and spell effects.
// Rendering only reads match state and the event log; it never changes game outcomes.
// Falls back to the Canvas 2D projection in arena.mjs when WebGL is unavailable.
import * as THREE from '../vendor/three.mjs';
import { CARDS, FACTIONS } from './cards.mjs';
import { arenaFormation, makeArena } from './arena.mjs';
import { Kit, prim, blueprintFor, instantiate, disposeRig } from './models3d.mjs';

const {box,cyl,ball,cone,gem,rock,ring} = prim;
const TEAM = [new THREE.Color('#8fd8c4'), new THREE.Color('#f0a48e')];
const GOLD = new THREE.Color('#ffd98a');
const SCALE = .96;
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t*t*(3-2*t);
const pulse = (t, a, b) => t <= a || t >= b ? 0 : Math.sin((t - a) / (b - a) * Math.PI);

// ----- environments -----
export const THEMES = {
  firstlight:{ground:'#4b5d36', path:'#74695a', edge:'#2f3f24', sky:'#ffe6b8', fog:'#2c3a2a', key:'#fff0cf', hemiGround:'#3a4a2a', particles:'#ffe9a8', props:'castle'},
  mirror:{ground:'#2e4048', path:'#5b6d73', edge:'#24404a', sky:'#bfe3ff', fog:'#18303a', key:'#d6ecff', hemiGround:'#1c3440', particles:'#9fe6ff', props:'archive'},
  cinder:{ground:'#342826', path:'#5e4c44', edge:'#2a1f1d', sky:'#ffb47a', fog:'#2a1612', key:'#ffd2a0', hemiGround:'#40201a', particles:'#ffb35c', props:'caldera'},
  grove:{ground:'#45703a', path:'#8a7a5a', edge:'#2d4a26', sky:'#e8ffd0', fog:'#1e3320', key:'#f4ffd8', hemiGround:'#2a4022', particles:'#d8ff9a', props:'forest'},
  fen:{ground:'#3e4636', path:'#6a6a58', edge:'#262c22', sky:'#d8c8ff', fog:'#1c1a24', key:'#e0d4ff', hemiGround:'#24222c', particles:'#c79bff', props:'swamp'},
};
export const themeFor = art => THEMES[art] || THEMES.firstlight;

function buildEnvironment(theme, seed = 1) {
  const kit = new Kit(seed);
  kit.bone('env', null);
  const add = (geo, color, opts) => kit.part('env', geo, color, opts);
  // Dais: two terraced stone platforms (one per side) on a grass/ground field.
  add(cyl(7.2,7.6,.3,24), theme.edge, {p:[0,-.2,0], s:[1.25,1,.78], shade:.25});
  add(cyl(6.6,7,.12,24), theme.ground, {p:[0,-.02,0], s:[1.25,1,.76], shade:.3});
  for (const side of [-1,1]) {
    for (let i = 0; i < 9; i++) {
      add(box(.86,.06,.86), theme.path, {p:[(i-4)*1.08, .04, side*2.35], r:[0,(i*.7)%.2-.1,0], shade:.3});
    }
    for (let i = 0; i < 6; i++) add(box(.8,.05,.74), theme.path, {p:[(i-2.5)*1.1+.5,.03,side*3.5], r:[0,(i*.9)%.2-.1,0], shade:.35});
  }
  // Center runic line separating the sides.
  for (let i = -6; i <= 6; i++) add(box(.36,.02,.06), theme.particles, {p:[i*.62,.04,0], glow:true});
  const ring3 = (x,z) => { add(ring(.5,.04,14), theme.particles, {p:[x,.05,z], r:[Math.PI/2,0,0], glow:true}); };
  ring3(-5.4,0); ring3(5.4,0);
  const props = {
    castle() {
      for (const x of [-6.6,6.6]) for (const z of [-3.6,.2]) {
        add(box(.7,2.6,.7), '#a89f8c', {p:[x,1.2,z]});
        add(box(.9,.3,.9), '#8e8574', {p:[x,2.6,z]});
        for (const dx of [-.3,.3]) add(box(.22,.3,.9), '#a89f8c', {p:[x+dx,2.9,z]});
        add(box(.05,1.2,.6), z < 0 ? '#3e6a8a' : '#b8862e', {p:[x+(x<0?.38:-.38),1.6,z]});
      }
      for (const x of [-4.8,4.8]) {
        add(cyl(.05,.07,1.1,5), '#3a2a1e', {p:[x,.55,1.6]});
        add(box(.24,.28,.24), '#2a2220', {p:[x,1.2,1.6]});
        add(box(.16,.2,.16), '#ffe2a0', {p:[x,1.2,1.6], glow:true});
      }
      for (const [x,z,s] of [[-7.8,-1.6,1.2],[7.9,-1.2,1.1],[-8.2,2.4,.9],[8.4,2.6,1]]) {
        add(cyl(.12,.18,1.4,6), '#5a3d26', {p:[x,.7,z]});
        add(rock(.9*s,0), '#c86a3a', {p:[x,1.9*s,z]});
        add(rock(.6*s,0), '#e0a040', {p:[x+.4,1.5*s,z+.3]});
      }
    },
    archive() {
      for (const [x,z,h] of [[-6.6,-3.4,2.8],[6.5,-3.6,2.2],[-7.2,1.4,1.4],[7.1,1.1,2.6]]) {
        add(cyl(.32,.38,h,8), '#c8cfd2', {p:[x,h/2,z]});
        add(box(.9,.2,.9), '#aeb6ba', {p:[x,h+.1,z]});
        add(box(.9,.2,.9), '#aeb6ba', {p:[x,.1,z]});
      }
      for (const [x,z] of [[-5.2,-4.4],[5.2,-4.4]]) {
        add(box(1.6,2,.4), '#4a3424', {p:[x,1,z]});
        for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++)
          add(box(.22,.42,.3), ['#7a2b2b','#2b4a7a','#2d6a4a','#8a6a2a'][(i+j)%4], {p:[x-.55+j*.27,.45+i*.6,z+.08]});
      }
      for (const [x,z] of [[-7.6,-.6],[7.8,-.3],[-5.8,3.6],[6.1,3.7]]) add(gem(.32,0), '#9fe6ff', {p:[x,1.1,z], glow:true});
      add(cyl(9,9,.02,24), '#2b6c86', {p:[0,-.08,0], s:[1.3,1,.95]});
    },
    caldera() {
      for (const [x,z,s] of [[-6.8,-3,1.3],[6.9,-3.2,1.5],[-7.6,1.4,1],[7.4,1.8,1.1],[-5.6,4,.7],[5.4,4.1,.8]]) {
        add(rock(.9*s,0), '#2e2422', {p:[x,.5*s,z], s:[1,1.4,1]});
        add(cone(.4*s,1.6*s,5), '#3a2c28', {p:[x+.5,.8*s,z-.3]});
      }
      for (let i = 0; i < 7; i++) add(box(1.6,.03,.12), '#ff7a2a', {p:[-5+i*1.7,.03,(i%2?1:-1)*(.9+i%3*.3)], r:[0,i*.8,0], glow:true});
      for (const x of [-4.8,4.8]) {
        add(box(.3,1.2,.3), '#3a2c28', {p:[x,.6,-4.2]});
        add(cone(.25,.5,5), '#ffb35c', {p:[x,1.4,-4.2], glow:true});
      }
    },
    forest() {
      for (const [x,z,s] of [[-6.9,-3.2,1.3],[7,-3,1.4],[-7.8,.9,1.1],[7.9,1.2,1],[-6,3.8,.8],[6.2,3.9,.9]]) {
        add(cyl(.18*s,.28*s,1.8*s,6), '#5a3d26', {p:[x,.9*s,z]});
        add(cone(1.1*s,1.8*s,7), '#2f5a2a', {p:[x,2.2*s,z]});
        add(cone(.85*s,1.4*s,7), '#3d7034', {p:[x,3*s,z]});
      }
      for (let i = 0; i < 10; i++) add(gem(.07,0), '#d8ff9a', {p:[Math.sin(i*2.1)*6.2,.6+(i%3)*.4,Math.cos(i*1.3)*3.6], glow:true});
    },
    swamp() {
      add(cyl(9,9,.02,24), '#2a3a2c', {p:[0,-.08,0], s:[1.3,1,.95]});
      for (const [x,z,s] of [[-6.9,-3,1.3],[7,-3.3,1.4],[-7.6,1.4,1],[7.7,1.1,1.1]]) {
        add(cyl(.1*s,.22*s,2.4*s,5), '#3a3228', {p:[x,1.2*s,z], r:[0,0,.12]});
        add(cyl(.04,.06,1.2*s,4), '#3a3228', {p:[x+.5*s,2*s,z], r:[0,0,-.9]});
      }
      for (let i = 0; i < 8; i++) add(ball(.08,5,4), '#c79bff', {p:[Math.sin(i*2.7)*6.8,.35,Math.cos(i*1.9)*3.8], glow:true});
    },
  };
  props[theme.props]?.();
  const [env] = kit.blueprint();
  return env;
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

// ----- the stage -----
export function makeStage(canvas, options) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({canvas, alpha:true, antialias:(devicePixelRatio||1) < 2, powerPreference:'high-performance'});
  } catch {
    return makeArena(canvas, options);
  }
  const quality = () => options.quality?.() || 'high';
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = quality() === 'high';
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 2, .1, 80);
  const theme = themeFor(options.art);
  scene.fog = new THREE.Fog(theme.fog, 18, 34);
  scene.add(new THREE.HemisphereLight(theme.sky, theme.hemiGround, 1.25));
  const key = new THREE.DirectionalLight(theme.key, 1.9);
  key.position.set(4, 9, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, {left:-9, right:9, top:7, bottom:-7, near:1, far:30});
  key.shadow.bias = -.002;
  scene.add(key);
  const rim = new THREE.DirectionalLight(theme.particles, .9);
  rim.position.set(-5, 4, -7);
  scene.add(rim);
  const envBlue = buildEnvironment(theme);
  const groundMat = new THREE.MeshLambertMaterial({vertexColors:true, flatShading:true});
  const ground = new THREE.Mesh(envBlue.solid, groundMat);
  ground.receiveShadow = true;
  scene.add(ground);
  const envGlowMat = new THREE.MeshBasicMaterial({vertexColors:true, transparent:true, opacity:.85});
  const envGlow = envBlue.glow ? new THREE.Mesh(envBlue.glow, envGlowMat) : null;
  if (envGlow) scene.add(envGlow);
  const particles = new Particles(scene);
  const ringGeo = new THREE.RingGeometry(.42, .52, 24);
  ringGeo.rotateX(-Math.PI/2);
  const discGeo = new THREE.CircleGeometry(.5, 20);
  discGeo.rotateX(-Math.PI/2);
  const sigilGeo = new THREE.RingGeometry(.6, .78, 6, 1);
  sigilGeo.rotateX(-Math.PI/2);

  const actors = new Map(), fading = [], bolts = [], numbers = [], lines = [], sigils = [];
  let state = null, selected = new Set(), pendingBlocks = new Map(), picked = new Set();
  let frame = 0, last = 0, stopped = false, dirty = true, layoutSig = '', xs = 1.25, layout = [];
  let shake = 0, focus = new THREE.Vector3(0, .3, .45), focusTarget = new THREE.Vector3(0, .3, .45), zoom = 0, zoomTarget = 0;
  let lost = false;
  const motion = () => options.motion();
  const now = () => performance.now()/1000;

  function worldPos(f) { return new THREE.Vector3(f.x*xs, 0, f.z*1.85); }
  function createActor(f) {
    const def = CARDS[f.object.card];
    const rig = instantiate(blueprintFor(def), {shadows: quality() === 'high'});
    const holder = new THREE.Group();
    holder.add(rig.root);
    const s = rig.look.size * (f.row ? .72 : 1) * SCALE;
    rig.root.scale.setScalar(s);
    const base = new THREE.Group();
    const disc = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({color:'#05090a', transparent:true, opacity:.45, depthWrite:false}));
    disc.position.y = .1;
    const halo = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({color:TEAM[f.side], transparent:true, opacity:.75, depthWrite:false}));
    halo.position.y = .11;
    base.add(disc, halo);
    base.scale.setScalar(Math.max(.8, s*1.05));
    holder.add(base);
    const pos = worldPos(f);
    holder.position.copy(pos);
    holder.rotation.y = f.side ? .22 : Math.PI - .8;
    scene.add(holder);
    const actor = {id:f.object.id, card:def, side:f.side, holder, rig, halo, base, scale:s,
      target:pos.clone(), attack:1, attackAt:-9, hit:0, hitAt:-9, cast:0, castAt:-9, block:0, tapped:0, walking:0,
      summonAt:-9, phase:Math.random()*6, formation:f, lunge:new THREE.Vector3()};
    return actor;
  }
  function removeActor(actor, kind) {
    actors.delete(actor.id);
    if (!motion()) { disposeActor(actor); return; }
    fading.push({actor, kind, at:now()});
    const at = actor.holder.position.clone().add(new THREE.Vector3(0,.6,0));
    if (kind === 'exile') particles.burst(at, '#ffffff', 28, {up:1.5, gravity:.6, life:1.1, spread:.6});
    else if (kind === 'death') particles.burst(at, '#9a8f86', 20, {speed:1, up:.6, life:.9});
    else particles.burst(at, '#cfe8ff', 14, {up:1.2, gravity:.2});
  }
  function disposeActor(actor) {
    scene.remove(actor.holder);
    disposeRig(actor.rig);
    actor.halo.material.dispose();
    actor.base.children[0].material.dispose();
  }
  function headPoint(actor) {
    return actor.holder.position.clone().add(new THREE.Vector3(0, 1.25*actor.scale + (actor.rig.look.flying ? .45 : 0), 0));
  }
  function bolt(from, to, color, delay = 0) {
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(.12, 0), new THREE.MeshBasicMaterial({color}));
    mesh.visible = false;
    scene.add(mesh);
    bolts.push({mesh, from, to, at:now()+delay, dur:.32, color});
  }
  function spawnNumber(at, amount, heal) {
    const sprite = numberSprite((heal ? '+' : '−') + amount, heal ? '#b8ffb0' : '#ffc29d');
    sprite.position.copy(at);
    scene.add(sprite);
    numbers.push({sprite, at:now(), y:at.y});
  }
  function sigil(side, color) {
    const mat = new THREE.MeshBasicMaterial({color, transparent:true, opacity:.9, depthWrite:false, blending:THREE.AdditiveBlending});
    const mesh = new THREE.Mesh(sigilGeo, mat);
    mesh.position.set(0, .12, side ? -4.1 : 4.1);
    mesh.scale.setScalar(1.6);
    scene.add(mesh);
    sigils.push({mesh, at:now()});
    particles.burst(mesh.position.clone().setY(.3), color, 30, {up:2, gravity:.3, life:1, spread:.9});
  }

  function syncActors() {
    if (!state) return;
    const formation = arenaFormation(state, pendingBlocks, picked);
    layout = formation;
    const seen = new Set();
    for (const f of formation) {
      seen.add(f.object.id);
      let actor = actors.get(f.object.id);
      if (!actor) { actor = createActor(f); actors.set(f.object.id, actor); }
      actor.formation = f;
      actor.side = f.side;
      actor.target.copy(worldPos(f));
      actor.tappedTarget = f.object.tapped ? 1 : 0;
      actor.blockTarget = f.defending ? 1 : 0;
      const back = f.row ? .72 : 1;
      actor.scale = actor.rig.look.size * back * SCALE;
    }
    for (const actor of [...actors.values()]) if (!seen.has(actor.id)) removeActor(actor, actor.leaving || 'leave');
    // Block assignment lines on the ground.
    for (const line of lines.splice(0)) { scene.remove(line); line.geometry.dispose(); line.material.dispose(); }
    const pairs = [];
    for (const [attacker, ids] of Object.entries(state.combat?.blocks || {})) for (const id of ids) pairs.push([id, attacker, false]);
    for (const [blocker, attacker] of pendingBlocks) pairs.push([blocker, attacker, true]);
    for (const [from, to, draft] of pairs) {
      const a = actors.get(from), b = actors.get(to);
      if (!a || !b) continue;
      const pts = [];
      for (let i = 0; i <= 16; i++) {
        const t = i/16;
        const p = a.target.clone().lerp(b.target, t);
        p.y = .14 + Math.sin(t*Math.PI)*.6;
        pts.push(p);
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = draft ? new THREE.LineDashedMaterial({color:'#f0ce91', dashSize:.18, gapSize:.12}) : new THREE.LineBasicMaterial({color:'#b9e1d5'});
      const line = new THREE.Line(geo, mat);
      if (draft) line.computeLineDistances();
      scene.add(line);
      lines.push(line);
    }
  }

  function ingest(match, previous) {
    const t = now();
    const same = previous?.seed === match.seed;
    if (!same) {
      for (const actor of actors.values()) disposeActor(actor);
      actors.clear();
      return;
    }
    if (!motion()) return;
    for (const event of match.log.filter(e => e.seq > previous.eventId)) {
      const actor = event.id && actors.get(event.id);
      switch (event.kind) {
        case 'summon': pendingSummons.add(event.id); break;
        case 'attack': if (actor && t - actor.attackAt > .5) { actor.attackAt = t; } break;
        case 'damage': {
          const target = actor ? headPoint(actor) : new THREE.Vector3(0, 1.2, event.side ? -4.6 : 4.6);
          const source = event.source && actors.get(event.source);
          if (source && source.rig.look.ranged) {
            bolt(headPoint(source), target, source.rig.look.glow);
            if (actor) actor.hitAt = t + .32;
          } else if (!source) {
            bolt(new THREE.Vector3(0, 3.4, event.side ? 3 : -3), target, '#ffb36b');
            if (actor) actor.hitAt = t + .32;
          } else if (actor) actor.hitAt = t + .18;
          setTimeout(() => {
            if (stopped) return;
            spawnNumber(target.clone().add(new THREE.Vector3(0,.2,0)), event.amount);
            particles.burst(target, '#ffb08a', 14, {speed:1.4, life:.6});
          }, (source && !source.rig.look.ranged ? 180 : 320) / Math.max(1, options.speed?.() || 1));
          if (!actor) shake = Math.max(shake, .12);
          break;
        }
        case 'death': { const gone = actors.get(event.id); if (gone) gone.leaving = 'death'; break; }
        case 'leave': { const gone = actors.get(event.id); if (gone) gone.leaving = /exiled/.test(event.message) ? 'exile' : 'leave'; break; }
        case 'casting': {
          const def = CARDS[event.card];
          const color = FACTIONS[def?.color]?.tint || '#ead59f';
          sigil(event.side, color);
          if (def && def.type !== 'Creature' && def.type !== 'Land') {
            focusTarget.set(0, .3, event.side ? -1.2 : 1.2); zoomTarget = .9;
            setTimeout(() => { focusTarget.set(0,.3,.45); zoomTarget = 0; }, 900);
          }
          for (const a of actors.values()) if (a.side === event.side && Math.random() < .5) a.castAt = t;
          break;
        }
        case 'result': zoomTarget = .6; break;
      }
    }
  }
  const pendingSummons = new Set();

  function update(match, {selected:ids = [], blocks = new Map(), attackers = new Set()} = {}) {
    if (match !== state) {
      const previous = state;
      state = match;
      ingest(match, previous);
      // Death/leave flags must be known before removal, so sync after ingest.
    }
    selected = new Set(ids); pendingBlocks = blocks; picked = attackers;
    layoutSig = ''; // The UI rebuilt its nameplates; place them again on the next frame.
    syncActors();
    for (const id of pendingSummons) {
      const a = actors.get(id);
      if (!a) continue;
      a.summonAt = now();
      particles.burst(a.target.clone().setY(.2), a.rig.look.glow, 24, {up:2.4, gravity:.4, life:.9, spread:.5});
    }
    pendingSummons.clear();
    dirty = true;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width)), hgt = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(quality() === 'high' ? 1.75 : 1, devicePixelRatio || 1);
    const size = canvas.width + 'x' + canvas.height;
    if (canvas.width !== Math.round(w*dpr) || canvas.height !== Math.round(hgt*dpr)) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, hgt, false);
    }
    const aspect = w/hgt;
    camera.aspect = aspect;
    const nextXs = aspect >= 2 ? 1.25 : Math.max(.62, .55 + aspect*.34);
    if (Math.abs(nextXs - xs) > .001) { xs = nextXs; syncActors(); for (const a of actors.values()) a.holder.position.copy(a.target); }
    camera.fov = aspect < 1.3 ? 38 : 30;
    camera.updateProjectionMatrix();
    return size !== canvas.width + 'x' + canvas.height;
  }
  function placeCamera() {
    const aspect = camera.aspect;
    const halfW = 3.3*xs + .8;
    const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*aspect;
    const dist = Math.max(11.7, halfW/tanH * 1.09) - zoom*1.05;
    focus.lerp(focusTarget, .06);
    const dir = new THREE.Vector3(.13, .59, 1).normalize();
    camera.position.copy(focus).addScaledVector(dir, dist);
    if (shake > 0) camera.position.add(new THREE.Vector3((Math.random()-.5)*shake, (Math.random()-.5)*shake, 0));
    camera.lookAt(focus.x, focus.y + .2, focus.z - .2);
  }
  function emitLayout(w, h) {
    const out = [];
    const v = new THREE.Vector3();
    for (const f of layout) {
      const actor = actors.get(f.object.id);
      if (!actor) continue;
      v.copy(actor.holder.position).project(camera);
      const x = (v.x*.5+.5)*w, y = (-v.y*.5+.5)*h;
      v.copy(headPoint(actor)).project(camera);
      const top = (-v.y*.5+.5)*h;
      // Keep every control inside the canvas so it never covers the rows above or below.
      const gy = Math.min(h - 6, Math.max(34, y));
      out.push({id:f.object.id, x:Math.round(Math.min(w-20, Math.max(20, x))), y:Math.round(gy),
        height:Math.round(Math.min(gy - 4, Math.max(26, y - top)))});
    }
    const sig = out.map(p => p.id+':'+p.x+','+p.y+','+p.height).join('|');
    if (sig !== layoutSig) { layoutSig = sig; options.onLayout(out); }
  }

  function tick(timestamp) {
    if (stopped) return;
    frame = requestAnimationFrame(tick);
    if (lost || !state) return;
    const t = timestamp/1000;
    const dt = Math.min(.05, last ? t - last : .016);
    const moving = motion();
    if (!moving && !dirty && timestamp - (tick.lastStill||0) < 250) return;
    tick.lastStill = timestamp;
    last = t;
    const speedUp = Math.max(1, options.speed?.() || 1);
    resize();
    const clock = now();
    zoom += (zoomTarget - zoom)*.05;
    shake *= .85; if (shake < .002) shake = 0;
    placeCamera();
    let busy = false;
    for (const a of actors.values()) {
      const f = a.formation;
      // Movement toward formation slot (with lunge during attacks).
      const atk = moving ? Math.min(1, (clock - a.attackAt)*1.5*Math.min(2, speedUp)) : 1;
      a.attack = atk < 1 ? atk : 0;
      const lungeDir = a.side ? 1 : -1;
      const reach = pulse(atk, .15, .75)*(a.rig.look.ranged ? .35 : 1.4);
      const goal = a.target.clone().add(new THREE.Vector3(0, 0, lungeDir*reach));
      const before = a.holder.position.clone();
      a.holder.position.lerp(goal, moving ? Math.min(1, dt*7) : 1);
      const speed = before.distanceTo(a.holder.position)/Math.max(dt, .001);
      a.walking += ((speed > .6 && a.attack === 0 ? 1 : 0) - a.walking)*Math.min(1, dt*8);
      if (speed > .02) busy = true;
      a.hit = moving ? pulse(clock - a.hitAt, 0, .42) : 0;
      a.cast = moving ? pulse(clock - a.castAt, 0, .8) : 0;
      a.tapped += (a.tappedTarget - a.tapped)*Math.min(1, dt*6 + (moving ? 0 : 1));
      a.block += (a.blockTarget - a.block)*Math.min(1, dt*6 + (moving ? 0 : 1));
      if (a.attack || a.hit || a.cast) busy = true;
      // Summon: rise out of a ring of light.
      const sAge = clock - a.summonAt;
      const grow = moving && sAge < .7 ? ease(sAge/.7) : 1;
      a.rig.root.scale.setScalar(a.scale*(.3 + .7*grow));
      a.rig.root.position.y = (1-grow)*-.3;
      // Facing: toward the rival row, turned toward the camera for a three-quarter view.
      const yaw = a.side ? .22 : Math.PI - .8;
      a.holder.rotation.y += (yaw + (a.tapped*.5*(a.side?1:-1)) - a.holder.rotation.y)*Math.min(1, dt*6);
      pose(a.rig, a, moving ? t : 0, dt);
      // Flash and fade.
      const flash = a.hit;
      a.rig.material.emissive.setRGB(flash*.9, flash*.25, flash*.15);
      const tint = 1 - a.tapped*.28;
      a.rig.material.color.setRGB(tint, tint, tint*1.02);
      const isSelected = selected.has(a.id);
      const glowPulse = isSelected ? .6 + Math.sin(t*6)*.4 : 1;
      a.halo.material.color.copy(isSelected ? GOLD : TEAM[a.side]).multiplyScalar(a.tapped > .5 ? .45 : 1);
      a.halo.material.opacity = isSelected ? .55 + .4*glowPulse : .7;
      a.base.scale.setScalar(Math.max(.8, a.scale*1.05)*(isSelected ? 1.08 + .05*Math.sin(t*6) : 1));
    }
    for (let i = fading.length - 1; i >= 0; i--) {
      const {actor, kind, at} = fading[i];
      const age = (clock - at)/.9;
      if (age >= 1) { disposeActor(actor); fading.splice(i, 1); continue; }
      busy = true;
      actor.rig.material.opacity = actor.rig.glowMaterial.opacity = 1 - age;
      actor.halo.material.opacity = .7*(1-age);
      if (kind === 'death') { actor.rig.root.rotation.z = -ease(age*1.4)*1.3*(actor.side ? -1 : 1); actor.rig.root.position.y = -age*.3; }
      else if (kind === 'exile') { actor.rig.root.position.y = age*1.2; actor.rig.material.emissive.setRGB(age, age, age); }
      else { actor.rig.root.scale.setScalar(actor.scale*(1-age)); actor.rig.root.position.y = age*.8; }
    }
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      const p = (clock - b.at)/b.dur;
      if (p < 0) continue;
      busy = true;
      if (p >= 1) {
        particles.burst(b.to, b.color, 18, {speed:1.6, life:.5});
        scene.remove(b.mesh); b.mesh.geometry.dispose(); b.mesh.material.dispose(); bolts.splice(i, 1); continue;
      }
      b.mesh.visible = true;
      b.mesh.position.lerpVectors(b.from, b.to, p);
      b.mesh.position.y += Math.sin(p*Math.PI)*.8;
      b.mesh.rotation.y += dt*12;
      particles.burst(b.mesh.position, b.color, 2, {speed:.3, life:.35, gravity:0});
    }
    for (let i = numbers.length - 1; i >= 0; i--) {
      const n = numbers[i];
      const age = clock - n.at;
      if (age > 1.1) { scene.remove(n.sprite); n.sprite.material.map.dispose(); n.sprite.material.dispose(); numbers.splice(i, 1); continue; }
      busy = true;
      n.sprite.position.y = n.y + age*.7;
      n.sprite.material.opacity = Math.min(1, (1.1-age)*3);
    }
    for (let i = sigils.length - 1; i >= 0; i--) {
      const s = sigils[i];
      const age = clock - s.at;
      if (age > 1) { scene.remove(s.mesh); s.mesh.material.dispose(); sigils.splice(i, 1); continue; }
      busy = true;
      s.mesh.rotation.y = age*2;
      s.mesh.scale.setScalar(1.6 + age*.8);
      s.mesh.material.opacity = .9*(1-age);
    }
    if (moving && Math.random() < .25) {
      particles.burst(new THREE.Vector3((Math.random()-.5)*12, .2, (Math.random()-.5)*7), theme.particles, 1,
        {speed:.25, up:.6, gravity:.05, life:3});
    }
    if (particles.update(dt)) busy = true;
    if (envGlow) envGlowMat.opacity = .7 + Math.sin(t*1.5)*.15*(moving?1:0);
    renderer.render(scene, camera);
    canvas.dataset.frames = String((Number(canvas.dataset.frames) || 0) + 1);
    const rect = canvas.getBoundingClientRect();
    emitLayout(rect.width, rect.height);
    dirty = busy;
  }
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); lost = true; });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; dirty = true; });
  canvas.dataset.renderer = 'webgl';
  frame = requestAnimationFrame(tick);
  return {
    kind:'webgl',
    update,
    close() {
      stopped = true;
      cancelAnimationFrame(frame);
      for (const actor of actors.values()) disposeActor(actor);
      for (const {actor} of fading) disposeActor(actor);
      particles.dispose();
      ground.geometry.dispose(); groundMat.dispose(); envGlow?.geometry.dispose(); envGlowMat.dispose();
      ringGeo.dispose(); discGeo.dispose(); sigilGeo.dispose();
      renderer.dispose();
    },
  };
}
