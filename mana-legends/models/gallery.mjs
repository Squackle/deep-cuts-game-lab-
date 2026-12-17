// REMOVE BEFORE PUBLIC LAUNCH: dev-only model gallery.
// Shows every creature's 3D figure, built with the game's own figure code,
// beside the card art the game shows, with notes on how well they match.
// Nothing in the game imports this file; delete the models/ folder and the
// "Model gallery" button in ../index.html to remove it.
import * as THREE from '../vendor/three.mjs';
import { blueprintFor, disposeRig, instantiate, pose, setFigureBatching } from '../arena/figures.mjs';
import { UNITS } from '../autobattler/roster.mjs';
import { NOTES } from './notes.mjs';

// Plain meshes are easier to frame than the game's batched skins, and this
// page never runs a fight, so batching buys nothing here.
setFigureBatching(false);

const COLOR_NAMES = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' };
const RANK = { big: 0, medium: 1, small: 2 };
const LABEL = { big: 'Big mismatch', medium: 'Medium', small: 'Small' };
const THUMB = 320;
const $ = selector => document.querySelector(selector);
const colorsOf = card => card.colors.length ? card.colors.map(c => COLOR_NAMES[c] || c).join(' and ') : 'Colorless';
const noteOf = card => NOTES[card.id] || ['small', 'No note yet.', ''];

// ----- shared scene setup, lit like the game's figure portraits -----
function makeStage(canvas) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch {
    return null;
  }
  if (!renderer.getContext()) return null;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#fff', '#556', 1.5));
  const sun = new THREE.DirectionalLight('#fff', 2.2);
  sun.position.set(2, 4, 5);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(26, 1, .05, 60);
  return { renderer, scene, camera };
}

const idle = (extra = {}) => ({ attack: 1, hit: 0, cast: 0, walking: 0, phase: 0, cheer: 0, look: 0, ...extra });

function buildRig(card) {
  const rig = instantiate(blueprintFor(card, 1), { shadows: false });
  pose(rig, idle(), .5);
  return rig;
}

// Point the camera so the whole figure fills the frame, whatever its shape.
function frame(camera, rig, yaw) {
  rig.root.rotation.y = yaw;
  rig.root.updateMatrixWorld(true);
  // The game's three.js subset has no Box3, so measure the vertices directly.
  const min = new THREE.Vector3(Infinity, Infinity, Infinity), max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  const point = new THREE.Vector3();
  rig.root.traverse(node => {
    const positions = node.isMesh && node.geometry?.attributes?.position;
    if (!positions) return;
    for (let i = 0; i < positions.count; i++) {
      point.set(positions.getX(i), positions.getY(i), positions.getZ(i)).applyMatrix4(node.matrixWorld);
      min.min(point);
      max.max(point);
    }
  });
  if (!Number.isFinite(min.x)) { min.set(-.5, 0, -.5); max.set(.5, 1.2, .5); }
  const center = min.clone().add(max).multiplyScalar(.5);
  const size = max.clone().sub(min);
  const radius = Math.max(size.x, size.y, size.z) * .62 + .05;
  const dist = radius / Math.sin(THREE.MathUtils.degToRad(13));
  const dir = new THREE.Vector3(0, .14, 1).normalize();
  camera.position.copy(center).addScaledVector(dir, dist);
  camera.near = dist / 20;
  camera.far = dist * 4;
  camera.updateProjectionMatrix();
  camera.lookAt(center);
}

// ----- thumbnails: one hidden WebGL canvas, copied into a 2D canvas per tile -----
const thumbCanvas = document.createElement('canvas');
thumbCanvas.width = thumbCanvas.height = THUMB;
const thumbStage = makeStage(thumbCanvas);
const thumbQueue = [];
let thumbBusy = false;

function queueThumb(card, target) {
  thumbQueue.push({ card, target });
  if (!thumbBusy) pumpThumbs();
}

function pumpThumbs() {
  const job = thumbQueue.shift();
  if (!job) { thumbBusy = false; return; }
  thumbBusy = true;
  requestAnimationFrame(() => {
    const ctx = job.target.getContext('2d');
    if (!thumbStage) {
      ctx.fillStyle = '#9aa';
      ctx.font = '16px system-ui';
      ctx.fillText('WebGL unavailable', 16, 32);
    } else {
      let rig = null;
      try {
        rig = buildRig(job.card);
        thumbStage.scene.add(rig.root);
        frame(thumbStage.camera, rig, .45);
        thumbStage.renderer.setSize(THUMB, THUMB, false);
        thumbStage.renderer.render(thumbStage.scene, thumbStage.camera);
        ctx.clearRect(0, 0, THUMB, THUMB);
        ctx.drawImage(thumbCanvas, 0, 0);
      } catch (error) {
        console.error('Model gallery: could not draw ' + job.card.id, error);
        ctx.fillStyle = '#f88';
        ctx.font = '16px system-ui';
        ctx.fillText('Model failed to build', 16, 32);
      } finally {
        if (rig) { thumbStage.scene.remove(rig.root); disposeRig(rig); }
      }
    }
    pumpThumbs();
  });
}

// ----- the grid -----
let filter = 'all';
let worstFirst = false;
const order = UNITS.map((card, index) => ({ card, index }));

function visibleCards() {
  const list = order.filter(({ card }) => filter === 'all' || noteOf(card)[0] === filter);
  if (worstFirst) list.sort((a, b) => RANK[noteOf(a.card)[0]] - RANK[noteOf(b.card)[0]] || a.index - b.index);
  return list.map(entry => entry.card);
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'text') node.textContent = value;
    else node.setAttribute(key, value);
  }
  for (const child of children) if (child) node.append(child);
  return node;
}

const thumbs = new Map();
function thumbFor(card) {
  if (!thumbs.has(card.id)) {
    const canvas = el('canvas', { width: THUMB, height: THUMB, 'aria-label': '3D model of ' + card.name, role: 'img' });
    thumbs.set(card.id, canvas);
    queueThumb(card, canvas);
  }
  return thumbs.get(card.id);
}

function renderGrid() {
  const grid = $('#grid');
  grid.replaceChildren();
  for (const card of visibleCards()) {
    const [level, note, fix] = noteOf(card);
    const tile = el('button', { type: 'button', class: 'tile', 'data-id': card.id },
      el('img', { class: 'art', src: card.art, alt: 'Card art for ' + card.name, loading: 'lazy', referrerpolicy: 'no-referrer' }),
      thumbFor(card),
      el('div', { class: 'info' },
        el('b', { text: (UNITS.indexOf(card) + 1) + '. ' + card.name }),
        el('span', { class: 'badge ' + level, text: LABEL[level] }),
        el('div', { class: 'meta', text: 'Cost ' + card.cost + ' · ' + colorsOf(card) + ' · ' + card.typeLine }),
        el('p', { class: 'note', text: note }),
        el('p', { class: 'fix', text: fix ? 'Fix: ' + fix : '' })));
    tile.addEventListener('click', () => openDetail(card));
    grid.append(tile);
  }
}

for (const button of document.querySelectorAll('[data-filter]')) {
  button.addEventListener('click', () => {
    filter = button.dataset.filter;
    for (const other of document.querySelectorAll('[data-filter]')) other.setAttribute('aria-pressed', String(other === button));
    renderGrid();
  });
}
$('[data-sort]').addEventListener('click', event => {
  worstFirst = !worstFirst;
  event.currentTarget.setAttribute('aria-pressed', String(worstFirst));
  renderGrid();
});

// ----- the detail view: a live, rotatable model -----
const dialog = $('#detail');
const viewerCanvas = $('#viewer');
let viewer = null;
let current = null;
let rig = null;
let yaw = .45;
let spin = true;
let attackStart = -1;
let dragging = null;
let raf = 0;

function ensureViewer() {
  if (!viewer) viewer = makeStage(viewerCanvas);
  return viewer;
}

function resizeViewer() {
  const rect = viewerCanvas.getBoundingClientRect();
  const size = Math.max(64, Math.round(rect.width));
  viewer.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  viewer.renderer.setSize(size, size, false);
}

function openDetail(card) {
  current = card;
  const [level, note, fix] = noteOf(card);
  $('#detail-name').textContent = (UNITS.indexOf(card) + 1) + '. ' + card.name;
  $('#detail-art').src = card.art;
  $('#detail-art').alt = 'Card art for ' + card.name;
  $('#detail-meta').textContent = LABEL[level] + ' · Cost ' + card.cost + ' · ' + colorsOf(card) + ' · ' + card.typeLine;
  $('#detail-note').textContent = note;
  $('#detail-fix').textContent = fix ? 'Fix: ' + fix : '';
  if (!dialog.open) dialog.showModal();
  if (!ensureViewer()) return;
  if (rig) { viewer.scene.remove(rig.root); disposeRig(rig); rig = null; }
  try {
    rig = buildRig(card);
    viewer.scene.add(rig.root);
    frame(viewer.camera, rig, 0);
  } catch (error) {
    console.error('Model gallery: could not build ' + card.id, error);
  }
  yaw = .45;
  attackStart = -1;
  resizeViewer();
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(tick);
}

function tick(now) {
  if (!dialog.open || !viewer) return;
  const t = now / 1000;
  if (rig) {
    if (spin && !dragging) yaw += .008;
    let attack = 1;
    if (attackStart >= 0) {
      attack = (t - attackStart) / .9;
      if (attack >= 1) { attack = 1; attackStart = -1; }
    }
    pose(rig, idle({ attack }), t);
    rig.root.rotation.y = yaw;
  }
  viewer.renderer.render(viewer.scene, viewer.camera);
  raf = requestAnimationFrame(tick);
}

viewerCanvas.addEventListener('pointerdown', event => {
  dragging = { x: event.clientX, yaw };
  viewerCanvas.setPointerCapture(event.pointerId);
});
viewerCanvas.addEventListener('pointermove', event => {
  if (dragging) yaw = dragging.yaw + (event.clientX - dragging.x) * .012;
});
for (const type of ['pointerup', 'pointercancel']) viewerCanvas.addEventListener(type, () => { dragging = null; });

function step(delta) {
  const list = visibleCards();
  const at = list.indexOf(current);
  if (!list.length) return;
  openDetail(list[(at + delta + list.length) % list.length]);
}

$('#detail-close').addEventListener('click', () => dialog.close());
$('#detail-prev').addEventListener('click', () => step(-1));
$('#detail-next').addEventListener('click', () => step(1));
$('#detail-attack').addEventListener('click', () => { attackStart = performance.now() / 1000; });
$('#detail-spin').addEventListener('click', event => {
  spin = !spin;
  event.currentTarget.setAttribute('aria-pressed', String(spin));
});
dialog.addEventListener('keydown', event => {
  if (event.key === 'ArrowRight') step(1);
  if (event.key === 'ArrowLeft') step(-1);
});
dialog.addEventListener('close', () => cancelAnimationFrame(raf));
addEventListener('resize', () => { if (dialog.open && viewer) resizeViewer(); });

renderGrid();
