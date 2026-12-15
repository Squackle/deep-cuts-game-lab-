import { browserStorage } from './storage.mjs';
import { BONDS, formation } from './bonds.mjs';
import { ARTISTS } from './artists.mjs';
import { payloadFromRun, runHasProgress } from './balance.mjs';
import { cardSentence, describeCard } from './cardtext.mjs';
import { COMMANDERS, commanderById, planStatus } from './commanders.mjs';
import { tokenCard } from './tokens.mjs';
import { installDrag } from './drag.mjs';
import { ARTIFACTS, MAX_ARTIFACTS, artifactById, isEquipment, relicIncome } from './artifacts.mjs';
import {
  BOSS_ROUND, applyOpponent, buy, buyXp, chooseCommander, equip as equipGear, fight, fillBoard, incomePreview, nextRound, pickArtifact, place, recall, reroll,
  relicsOf, restart, sell, runBoard, toggleLock, unequip,
} from './economy.mjs';
import { COMMANDER_GUIDE, DIFFICULTY, HOW_TO } from './guide.mjs';
import { fightInsights } from './insights.mjs';
import {
  ACHIEVEMENTS, ARENA_UNLOCKS, COSMETICS, GATE, MASTERY_REWARDS, arenaOpen, cosmeticById, equip, masteryLevel, noteFight, noteRun, openProfile,
  playerLevel, pullGate, setTutorial, settleRun, titleName, titlesFromMastery, writeProfile,
} from './profile.mjs';
import { COLORS, ECONOMY, MAX_LEVEL, TRAIT_TABLE, UNITS, baseStats, capFor, cardById, rowName, sellValue, xpProgress } from './roster.mjs';
import { fieldChanges, roleOf, shopHints } from './roles.mjs';
import { dismissCoach, openSave, randomSeed, updateSettings, writeSave } from './save.mjs';
import { fetchLeaderboard, fetchOpponent, postSnapshot, saveDisplayName, sendBalance, submitResult } from './remote.mjs';
import { fieldCell, previewUnit } from './simulate.mjs';
import { makeFlask } from './flask.mjs';
import { makeUpdateWatcher } from './updates.mjs';
import { makeSound } from './sound.mjs';
import { teamTraits } from './traits.mjs';
import { SHORTCUTS, boardCount, damageReport, needsTurn, shortcutFor, traitGoal } from './view.mjs';
import { arenaById, ARENAS } from '../arena/environments.mjs';
import { icon } from './icons.mjs';

const sound = makeSound();
const $ = selector => document.querySelector(selector);
const main = $('#main');
const toast = $('#toast');
const settings = $('#settings');
const panelDialog = $('#panel-dialog');
const canvas = $('#arena');
const wrap = $('#arena-wrap');
const cellsLayer = $('#cells');
const overlay = $('#overlay');
const benchNode = $('#bench');
const infoNode = $('#info');
const resultsNode = $('#results');
const battleBar = $('#battle-bar');
let state = openSave(browserStorage);
let profile = openProfile(browserStorage, randomSeed());
let selected = null;
let lastPlacement = null;
// An enemy creature, shop offer or commander being looked at. Display only.
let inspected = null;
let playing = false;
let screen = 'game';
let pickMode = 'expedition';
let pickId = 'edgar-markov';
let sought = '';
let seekTries = 0;
let seekTimer = 0;
let liveLog = [];
let lastRewards = null;
let lastInsights = null;
let tutorialAck = new Set();
// Equipment lifted from the rack by a tap: the next creature tapped wears it.
let gearPicked = null;
// The Cache opens by itself once per round that has one.
let cacheSeen = '';
const meters = { A: null, B: null };
applyAudioSettings();

// replaceChildren() turns null into the text "null", so drop empty slots first.
function fill(node, ...kids) { node.replaceChildren(...kids.flat().filter(kid => kid != null && kid !== false)); return node; }

function el(tag, attrs = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === 'disabled' || key === 'checked') node[key] = !!value;
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    node.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return node;
}

// ----- mana flask -----
// The HUD flask fills with your mana. When mana is gained, blue blips fly from
// where it came from (a sold creature, your commander for round income) and
// the flask's count ticks up as each one lands.
const flask = makeFlask($('#mana-flask'), { capacity: ECONOMY.interestStep * ECONOMY.interestMax, step: ECONOMY.interestStep, reducedMotion: () => !motionOn() });
let flaskReady = false, manaShown = null, manaFlight = 0;
const manaBlips = new Set();
function screenPoint(local) {
  const rect = $('#arena').getBoundingClientRect();
  return { x: rect.left + local.x, y: rect.top + local.y };
}
function rectCenter(node) {
  const rect = node?.getBoundingClientRect();
  return rect && rect.width ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null;
}
// Where a mana gain between two states came from, as a screen point.
function manaSource(before, after) {
  const kept = new Set([...after.board, ...after.bench].map(unit => unit.instanceId));
  const sold = [...before.board, ...before.bench].find(unit => !kept.has(unit.instanceId));
  if (sold) {
    const slot = rectCenter(document.querySelector('[data-drag="unit:' + sold.instanceId + '"]'));
    if (slot) return slot;
    const onBoard = before.board.find(unit => unit.instanceId === sold.instanceId);
    if (onBoard && arena) {
      const cell = fieldCell('A', onBoard.col, onBoard.row);
      const rect = arena.cellRect(cell.x, cell.y);
      return screenPoint({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    }
  }
  if (arena && screen === 'game') {
    const point = arena.commanderPoint('A');
    const local = screenPoint({ x: point.x, y: point.y + 60 });
    if (local.x > 0 && local.y > 0 && local.x < innerWidth && local.y < innerHeight) return local;
  }
  return rectCenter($('#shop')) || { x: innerWidth / 2, y: innerHeight * .6 };
}
// A new round's mana from Sol Ring flies out of the ring on its plinth.
function solRingShare(before, after, gained) {
  if (!arena || screen !== 'game' || before.phase !== 'resolve' || after.phase !== 'shop') return null;
  const amount = Math.min(gained, relicIncome(relicsOf(after)));
  const point = amount > 0 ? arena.artifactPoint?.('A', 'sol-ring') : null;
  return point ? { from: screenPoint(point), amount } : null;
}
function settleMana() {
  manaFlight += 1;
  for (const node of manaBlips) node.remove();
  manaBlips.clear();
  if (manaShown !== null) { manaShown = null; $('#hud-mana').textContent = state.mana + ' mana'; flask.set(state.mana); }
}
// sources: [{ from, amount }], or one screen point with `amount`.
function flyMana(sources, amount, start) {
  settleMana();
  const target = rectCenter($('#mana-flask'));
  const list = (Array.isArray(sources) ? sources : [{ from: sources, amount }]).filter(source => source.from && source.amount > 0);
  if (!target || !motionOn() || !list.length) return;
  const flight = manaFlight;
  // Split each source's amount over its blips so their sum is exact.
  const plan = list.flatMap(source => {
    const n = Math.min(source.amount, 10);
    return Array.from({ length: n }, (_, i) => ({ from: source.from, worth: Math.floor(source.amount * (i + 1) / n) - Math.floor(source.amount * i / n) }));
  });
  const count = plan.length;
  manaShown = start;
  $('#hud-mana').textContent = manaShown + ' mana';
  let landed = 0, lastSound = 0;
  for (let i = 0; i < count; i++) {
    const { from, worth } = plan[i];
    const blip = el('i', { class: 'mana-blip', 'aria-hidden': 'true' });
    document.body.append(blip);
    manaBlips.add(blip);
    const jitter = { x: (Math.random() - .5) * 40, y: (Math.random() - .5) * 24 };
    const start0 = { x: from.x + jitter.x, y: from.y + jitter.y };
    // Arc up and over, but keep the whole path on screen: the flask sits
    // in the top bar, so an arc above it would leave the viewport.
    const lift = Math.max(36, Math.min(start0.y, target.y) - 50 - Math.random() * 70);
    const control = { x: start0.x + (target.x - start0.x) * (.2 + Math.random() * .3) + (Math.random() - .5) * 140, y: lift };
    const delay = i * 75, duration = 620 + Math.random() * 180;
    const began = performance.now() + delay;
    blip.style.transform = 'translate(' + start0.x + 'px,' + start0.y + 'px) scale(0)';
    let trailTick = 0;
    const tick = now => {
      if (flight !== manaFlight) return;
      const p = Math.max(0, Math.min(1, (now - began) / duration));
      const e = p < .5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
      const x = (1 - e) ** 2 * start0.x + 2 * (1 - e) * e * control.x + e * e * target.x;
      const y = (1 - e) ** 2 * start0.y + 2 * (1 - e) * e * control.y + e * e * target.y;
      const scale = p <= 0 ? 0 : p < .15 ? p / .15 * 1.25 : 1.25 - p * .45;
      blip.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')';
      if (p > 0 && p < .95 && ++trailTick % 2 === 0) {
        const dot = el('i', { class: 'mana-trail', 'aria-hidden': 'true', style: 'transform:translate(' + x + 'px,' + y + 'px)' });
        document.body.append(dot);
        manaBlips.add(dot);
        dot.animate([{ opacity: .8, transform: dot.style.transform + ' scale(1)' }, { opacity: 0, transform: dot.style.transform + ' scale(.2)' }], { duration: 320, easing: 'ease-out' }).onfinish = () => { dot.remove(); manaBlips.delete(dot); };
      }
      if (p < 1) { requestAnimationFrame(tick); return; }
      blip.remove();
      manaBlips.delete(blip);
      manaShown = (manaShown ?? start) + worth;
      $('#hud-mana').textContent = manaShown + ' mana';
      flask.set(manaShown);
      flask.drop(.3 + Math.random() * .4, 1 + worth * .15);
      const box = $('#mana-box');
      box.classList.remove('gain'); void box.offsetWidth; box.classList.add('gain');
      if (now - lastSound > 60) { sound.play('mana'); lastSound = now; }
      landed += 1;
      if (landed === count) { manaShown = null; $('#hud-mana').textContent = state.mana + ' mana'; flask.set(state.mana); }
    };
    requestAnimationFrame(tick);
  }
}

// The reload banner for a new deploy (wired up near the end of this file).
let updateReady = null, updateDismissed = null;
function renderUpdate() {
  const banner = $('#update-banner');
  const show = !!updateReady && updateDismissed !== updateReady.build && !playing;
  if (show) $('#update-title').textContent = updateReady.version ? 'Mana Legends ' + updateReady.version + ' is ready' : 'A new version of Mana Legends is ready';
  if (banner.hidden === !show) return;
  banner.hidden = !show;
  if (show) sound.play('ability');
}

function motionOn() {
  return state.settings.motion && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
function applyAudioSettings() {
  sound.setVolume((state.settings.volume ?? 70) / 100);
  sound.setMusicVolume((state.settings.music ?? 45) / 100);
  sound.setEnabled(state.settings.sound);
}

let toastTimer = 0;
function say(message, tone = 'info') {
  clearTimeout(toastTimer);
  toast.textContent = message || '';
  toast.dataset.tone = tone;
  toast.classList.toggle('show', !!message);
  if (message) toastTimer = setTimeout(() => toast.classList.remove('show'), tone === 'error' ? 3200 : 2600);
}

function persist(next) {
  state = next;
  writeSave(browserStorage, state);
}
function saveProfile(next) {
  profile = next;
  writeProfile(browserStorage, profile);
}
const practice = () => state.mode === 'practice';

// ----- the 3D arena -----
let arena = null;
function currentArena() {
  const id = profile.cosmetics.arena;
  return arenaOpen(profile, id) ? id : 'dominaria';
}
// The screen band the field is framed in: below the HUD, above the tray.
function frameBand() {
  const height = innerHeight || 1;
  const hud = $('.hud').getBoundingClientRect();
  const tray = $('#tray');
  let bottomPx = height;
  // Leave the front row accessible even on short phones.
  if (screen === 'game' && !playing && state.phase === 'shop' && !tray.hidden) bottomPx = tray.getBoundingClientRect().top + (height < 520 ? -1 : 4);
  else if (screen === 'game' && playing) bottomPx = battleBar.getBoundingClientRect().top || height - 60;
  const topPx = screen === 'game' ? hud.bottom + (height < 520 ? 5 : 2) : 8;
  return { top: Math.min(.95, 1 - 2 * topPx / height), bottom: Math.max(-.97, 1 - 2 * bottomPx / height) };
}
// Where a menu wants its posing commander: the [data-showcase] box of the
// screen on show, in the canvas's normalized device coordinates.
function showcaseBox() {
  const box = document.querySelector('.screen:not([hidden]) [data-showcase]');
  const canvasRect = $('#arena').getBoundingClientRect();
  if (!box || canvasRect.width < 1 || canvasRect.height < 1) return null;
  const r = box.getBoundingClientRect();
  if (r.width < 40 || r.height < 60) return null;
  const x = v => (v - canvasRect.left) / canvasRect.width * 2 - 1, y = v => 1 - (v - canvasRect.top) / canvasRect.height * 2;
  return { top: y(r.top), bottom: y(r.bottom), left: x(r.left), right: x(r.right) };
}
// Default modest devices to the lighter meshes. An explicit choice wins.
function graphics() {
  return state.settings.quality || (navigator.hardwareConcurrency <= 4 ? 'low' : 'high');
}
async function createArena() {
  try {
    const { makeArena } = await import('../arena/stage.mjs');
    arena = makeArena(canvas, {
      motion: motionOn,
      paused: () => panelDialog.open || settings.open,
      quality: graphics,
      effects: () => state.settings.effects || 'full',
      arena: currentArena,
      frame: frameBand,
      showcase: showcaseBox,
      onLayout: placeCells,
      onLost: () => {
        // The GPU dropped the page's WebGL context: fall back to the flat board.
        const was = playing;
        arena?.dispose();
        arena = null;
        canvas.dataset.renderer = 'flat';
        sceneKey = '';
        wrap.classList.add('flat');
        say('3D view lost. Showing the flat board.', 'error');
        if (was) { playing = false; sceneKey = ''; render(); }
        else render();
      },
    });
  } catch (error) {
    console.warn('Mana Legends: 3D arena unavailable', error);
    arena = null;
  }
  wrap.classList.toggle('flat', !arena);
  canvas.dataset.renderer = arena ? 'webgl' : 'flat';
}
await createArena();

function portrait(card, lazy) {
  return withFigureFallback(el('img', { alt: '', src: card.art, decoding: 'async', loading: lazy ? 'lazy' : 'eager', draggable: 'false' }), card);
}
// If the card art can't load (blocked or slow network), show the creature's own
// battlefield figure instead of a broken image.
function withFigureFallback(image, card) {
  image.addEventListener('error', () => {
    const holder = image.parentElement;
    if (!holder?.isConnected) return;
    holder.classList.add('no-art');
    holder.dataset.monogram = card.name.split(/[ ,’-]+/u).slice(0, 2).map(part => part[0]).join('').toUpperCase();
    if (image.classList.contains('figure-art')) { image.remove(); return; }
    image.style.visibility = 'hidden';
    // A hidden screen can be left for the next render.
    if (holder.closest('[hidden]')) { image.remove(); return; }
    const pending = arena?.figurePortrait?.(card);
    if (!pending) { image.remove(); return; }
    pending.then(url => {
      if (!url) { image.remove(); return; }
      if (!holder.isConnected) return;
      holder.removeAttribute('data-monogram');
      image.classList.add('figure-art');
      image.src = url;
      image.style.visibility = '';
    }, () => image.remove());
  });
  return image;
}
const stars = star => '★'.repeat(star);
const plural = star => star + (star > 1 ? ' stars' : ' star');
const pct = (value, max) => Math.max(0, Math.min(100, Math.round(value / Math.max(1, max) * 100)));
const shortName = name => name.split(',')[0];
function pips(colors) { return colors.map(color => el('i', { class: 'pip pip-' + color, 'aria-hidden': 'true' }, color)); }
function roleIcon(card) { const role = roleOf(card); return el('span', { class: 'role-icon', title: role.name, 'aria-hidden': 'true' }, role.icon); }

function findUnit(id) {
  return state.board.find(unit => unit.instanceId === id) || state.bench.find(unit => unit.instanceId === id);
}
function shownStats(unit, units) {
  const foe = units === state.opponent?.units;
  return previewUnit(unit, units, foe ? state.opponent.commander : state.commander, foe ? state.opponent.level : state.level);
}
function pairHint(unit) {
  if (unit.star >= 3) return null;
  const same = [...state.bench, ...state.board].filter(entry => entry.cardId === unit.cardId && entry.star === unit.star).length;
  return same === 2 ? { kind: 'pair', text: '2/3' } : null;
}

// ----- the arena scene -----
function commanderCard(id) {
  const commander = commanderById(id);
  if (!commander) return null;
  return {
    id: commander.id, name: commander.name, typeLine: commander.typeLine, colors: commander.colors, cost: 6, toughness: 6, art: commander.art,
    keywords: commander.id === 'atraxa' ? ['flying', 'vigilance', 'deathtouch', 'lifelink'] : /Dragon/.test(commander.typeLine) ? ['flying'] : [],
    legendary: true,
  };
}
function commanderScene() {
  const list = [];
  for (const [side, id] of [['A', state.commander], ['B', state.opponent?.commander]]) {
    const card = commanderCard(id);
    if (card) list.push({ key: side + ':' + side + '-commander', card, commander: true, side, hp: 1, maxHp: 1, star: 1 });
  }
  return list;
}
function cardFor(unit) {
  return tokenCard(unit.cardId) || cardById(unit.cardId);
}
// Your figures' base rim: an equipped cosmetic, or pearl at mastery 5.
function rimColor() {
  const rim = cosmeticById(profile.cosmetics.rim);
  if (rim?.color) return rim.color;
  if (state.commander && masteryLevel(profile.mastery[state.commander] || 0).level >= 5) return '#eef3ff';
  return null;
}
function shopScene() {
  const units = [];
  const rim = rimColor();
  for (const [side, list] of [['A', state.board], ['B', state.opponent?.units || []]]) {
    for (const unit of list) {
      const card = cardById(unit.cardId);
      const stats = shownStats(unit, list);
      const cell = fieldCell(side, unit.col, unit.row);
      units.push({ key: side + ':' + unit.instanceId, instanceId: unit.instanceId, card, star: unit.star, side, x: cell.x, y: cell.y, hp: stats.hp, maxHp: stats.hp, shield: stats.shield, rim: side === 'A' ? rim : null,
        gearIcon: artifactById(unit.gear)?.icon || null });
    }
  }
  return units;
}
// After a fight (or a reload during one) the field shows who is left standing.
function resultScene(result) {
  const units = [];
  const rim = rimColor();
  for (const side of ['A', 'B']) {
    for (const unit of result.survivorUnits?.[side] || []) {
      const opening = result.opening?.find(entry => entry.side === side && entry.instanceId === unit.instanceId);
      units.push({ key: side + ':' + unit.instanceId, instanceId: unit.instanceId, card: cardFor(unit), star: unit.star || 1, side,
        x: unit.x ?? opening?.x ?? 0, y: unit.y ?? opening?.y ?? 0, hp: unit.hp, maxHp: unit.maxHp || opening?.hp || unit.hp, token: opening?.token, rim: side === 'A' ? rim : null });
    }
  }
  return units;
}

let sceneKey = '';
let celebrateKey = null;
// The artifacts on display beside each dais: yours, and the enemy's relics and worn equipment.
function artifactScene() {
  const opponent = state.opponent;
  const foe = opponent ? [...(opponent.relics || []), ...(opponent.units || []).map(unit => unit.gear)] : [];
  return { A: (state.artifacts || []).filter(id => artifactById(id)), B: [...new Set(foe.filter(id => artifactById(id)))] };
}
let shownArtifacts = { arena: null, key: '' };
function syncArena() {
  if (!arena || playing) return;
  arena.setArena(currentArena());
  // Menus show one commander posing on a dais: the featured one on the home
  // screen, the highlighted one on commander select.
  if (screen === 'pick' || screen === 'home') {
    arena.setShowcase(commanderCard(pickId));
    return;
  }
  arena.setShowcase(null);
  const relicScene = artifactScene(), relicKey = JSON.stringify(relicScene);
  if (shownArtifacts.arena !== arena || shownArtifacts.key !== relicKey) { shownArtifacts = { arena, key: relicKey }; arena.setArtifacts?.(relicScene); placeCells(); }
  const shop = state.phase === 'shop';
  const units = shop ? shopScene() : state.lastResult ? resultScene(state.lastResult) : shopScene();
  const enemyCells = shop ? (state.opponent?.units || []).map(unit => { const cell = fieldCell('B', unit.col, unit.row); return cell.x + ':' + cell.y; }) : [];
  const selectedKey = selected && state.board.some(unit => unit.instanceId === selected) ? 'A:' + selected : inspected?.startsWith('B:') ? inspected : null;
  arena.setView({ shop: shop && screen === 'game', selected: selectedKey, targets: shop && !!selected, hover: null, enemyCells });
  const key = JSON.stringify([shop, units.map(unit => [unit.key, unit.card.id, unit.star, unit.x, unit.y, unit.hp, unit.maxHp, unit.shield, unit.rim, unit.gearIcon]), state.commander, state.opponent?.commander]);
  if (key === sceneKey) return;
  sceneKey = key;
  arena.setScene({ units, commanders: commanderScene(), shop, pop: true, celebrate: celebrateKey });
  celebrateKey = null;
}
let bandKey = '';
function refreshBand() {
  if (!arena) return;
  const band = frameBand();
  const key = band.top.toFixed(3) + ':' + band.bottom.toFixed(3) + ':' + screen;
  if (key === bandKey) return;
  bandKey = key;
  arena.resize();
}

// ----- cells over the field (tap targets, drop targets and screen reader buttons) -----
function unitLabel(unit, side) {
  const card = cardById(unit.cardId);
  return (side === 'B' ? 'Enemy ' : '') + card.name + ', ' + plural(unit.star) + ', ' + rowName(unit.row) + ' column ' + (unit.col + 1) + '. ' + roleOf(card).name + '.';
}

function renderCells() {
  const nodes = [];
  const shop = state.phase === 'shop' && !playing && screen === 'game';
  if (shop) {
    for (let row = 3; row >= 0; row--) {
      for (let col = 0; col < 4; col++) {
        const unit = state.board.find(entry => entry.col === col && entry.row === row);
        const cell = fieldCell('A', col, row);
        const where = rowName(row) + ', column ' + (col + 1);
        if (unit) {
          const card = cardById(unit.cardId);
          const hint = pairHint(unit);
          nodes.push(el('button', {
            type: 'button', class: 'cell filled' + (selected === unit.instanceId ? ' selected' : '') + (gearPicked ? ' gear-target' : ''), 'data-cell': col + ':' + row,
            'data-field': cell.x + ':' + cell.y, 'data-drag': 'unit:' + unit.instanceId, 'data-unit': unit.instanceId, 'data-color': card.colors[0] || 'C',
            'aria-label': gearPicked ? 'Equip ' + artifactById(gearPicked).name + ' to ' + unitLabel(unit, 'A') : unitLabel(unit, 'A') + gearText(unit),
            'aria-pressed': selected === unit.instanceId ? 'true' : 'false',
            onClick: () => tapBoardUnit(unit, col, row),
          }, arena ? null : portrait(card, true), el('span', { class: 'cell-name' }, card.name), el('span', { class: 'cell-star', 'aria-hidden': 'true' }, stars(unit.star)),
          hint ? el('span', { class: 'merge-badge pair', 'aria-hidden': 'true' }, hint.text) : null));
        } else {
          nodes.push(el('button', {
            type: 'button', class: 'cell empty' + (selected ? ' target' : ''), 'data-cell': col + ':' + row, 'data-field': cell.x + ':' + cell.y,
            'aria-label': selected ? 'Place on ' + where : 'Empty ' + where,
            onClick: () => { if (gearPicked) { gearPicked = null; inspected = null; render(); } else if (selected) placeSelected(col, row); },
          }));
        }
      }
    }
    for (const unit of state.opponent?.units || []) {
      const card = cardById(unit.cardId);
      const cell = fieldCell('B', unit.col, unit.row);
      const key = 'B:' + unit.instanceId;
      nodes.push(el('button', {
        type: 'button', class: 'cell enemy' + (inspected === key ? ' selected' : ''), 'data-field': cell.x + ':' + cell.y, 'data-color': card.colors[0] || 'C',
        'aria-label': unitLabel(unit, 'B'), 'aria-pressed': inspected === key ? 'true' : 'false',
        onClick: () => { inspected = inspected === key ? null : key; selected = null; render(); },
      }, arena ? null : portrait(card, true), el('span', { class: 'cell-name' }, card.name), el('span', { class: 'cell-star', 'aria-hidden': 'true' }, stars(unit.star))));
    }
  }
  // The artifacts on their plinths: a tap shows one's card, like its rack chip
  // (the rack chips are the keyboard and screen reader route, so these stay out of it).
  if (shop && arena) {
    const shown = artifactScene();
    for (const side of ['A', 'B']) for (const id of shown[side].slice(0, MAX_ARTIFACTS)) {
      const key = side === 'A' ? 'artifact:' + id : 'foe-artifact:' + id;
      nodes.push(el('i', { class: 'relic-spot' + (inspected === key ? ' selected' : ''), 'data-relic': side + ':' + id, 'aria-hidden': 'true', title: artifactById(id).name,
        onClick: () => {
          if (side === 'A' && isEquipment(id)) gearPicked = gearPicked === id ? null : id;
          else gearPicked = null;
          selected = null;
          inspected = inspected === key && !gearPicked ? null : key;
          render();
        } }));
    }
  }
  fill(cellsLayer, ...nodes);
  cellsLayer.hidden = !shop;
  placeCells();
}

function placeCells() {
  if (!arena) {
    for (const node of cellsLayer.children) {
      const [x, y] = node.dataset.field.split(':').map(Number);
      // The flat board lies sideways like the 3D one: your side on the left.
      // Empty enemy cells still reserve their column. Only occupied ones
      // have buttons, so CSS order alone would collapse the opposing half.
      node.style.gridColumn = String(y + 1);
      node.style.gridRow = String(4 - x);
    }
    cellsLayer.style.gridTemplateColumns = 'repeat(8, 1fr)';
    cellsLayer.style.gridTemplateRows = 'repeat(4, 1fr)';
    return;
  }
  const cell = arena.cellRect(0, 0);
  for (const node of cellsLayer.children) {
    if (node.dataset.relic) {
      // Sized to a plinth and the artifact floating over it.
      const [side, id] = node.dataset.relic.split(':');
      const point = arena.artifactPoint?.(side, id);
      const size = Math.max(40, Math.min(72, cell.width * .5));
      node.hidden = !point;
      if (point) Object.assign(node.style, { left: point.x - size / 2 + 'px', top: point.y - size * .55 + 'px', width: size + 'px', height: size * 1.25 + 'px' });
      continue;
    }
    const [x, y] = node.dataset.field.split(':').map(Number);
    const rect = arena.cellRect(x, y);
    Object.assign(node.style, { left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px' });
  }
}

// Tap-to-place: once the creature lands, drop the selection so the field is clear.
function placeSelected(col, row) {
  inspected = null;
  if (commit(place(state, selected, col, row))) { selected = null; render(); }
}

function tapBoardUnit(unit, col, row) {
  if (gearPicked) { equipTo(unit.instanceId); return; }
  if (selected && selected !== unit.instanceId) {
    placeSelected(col, row);
    return;
  }
  selected = selected === unit.instanceId ? null : unit.instanceId;
  inspected = null;
  render();
}

// ----- HUD and corners -----
function renderHud() {
  $('#hud-round').textContent = state.round >= BOSS_ROUND ? 'Boss · Round ' + state.round : 'Round ' + state.round;
  const pipsNode = $('#round-pips');
  const results = roundHistory();
  fill(pipsNode, ...Array.from({ length: ECONOMY.roundsToWin }, (_, index) => {
    const round = index + 1;
    const tone = results[index] || (round === state.round && state.phase === 'shop' ? 'now' : '');
    return el('i', { class: tone + (round === BOSS_ROUND ? ' boss' : '') });
  }));
  $('#hud-life').textContent = (lifeShown ?? state.health) + ' life';
  $('#hud-mana').textContent = (manaShown ?? state.mana) + ' mana';
  if (manaShown === null) flask.set(state.mana, { quiet: !flaskReady });
  flaskReady = true;
  const progress = xpProgress(state.xp);
  $('#hud-level').textContent = 'Level ' + state.level + (progress ? ' · ' + progress.have + '/' + progress.need + ' XP' : state.level >= MAX_LEVEL ? ' · max' : '');
  const mode = $('#hud-mode');
  mode.hidden = !practice();
  mode.textContent = practice() ? 'Practice' : '';
}
// Wins and losses per round, from this run's record and the current result.
function roundHistory() {
  return [...(state.record?.path || '')].slice(0, ECONOMY.roundsToWin).map(entry => (entry === 'W' ? 'win' : 'loss'));
}

function colorNames(key) {
  return [...key].map(color => TRAIT_TABLE[color].name).join(' · ');
}
function bondGuide(units = state.board, commander = state.commander, enemy = false) {
  const group = formation(units);
  const traits = teamTraits(units, commander);
  const selectedColors = new Set(group.key);
  const preview = el('div', { class: 'bond-preview', 'aria-live': 'polite' });
  const buttons = COLORS.map(color => el('button', { type: 'button', 'data-color': color,
    'aria-label': TRAIT_TABLE[color].name, onClick: () => {
      if (selectedColors.has(color)) selectedColors.delete(color);
      else selectedColors.add(color);
      update();
    } }, ...pips([color]), el('span', {}, TRAIT_TABLE[color].name)));
  function update() {
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(selectedColors.has(COLORS[i]))));
    const key = COLORS.filter(color => selectedColors.has(color)).join('');
    const bond = BONDS.find(entry => entry.key === key);
    const live = group.active && key === group.key;
    fill(preview, el('small', {}, live ? (enemy ? 'Enemy bond' : 'Active bond') : 'Try a combination'),
      el('h3', {}, bond?.name || 'Pick one or more colors'),
      el('p', {}, bond?.text || 'Tap the colors above to explore all 31 combinations.'),
      bond ? el('p', { class: 'note' }, colorNames(key)) : null);
  }
  update();
  openPanel('Color guide',
    el('p', {}, 'Field two stars to activate one bond. Every color on your field shapes it. A 2★ creature can carry a bond alone.'),
    el('div', { class: 'color-picker' }, ...buttons),
    preview,
    el('div', { class: 'guide-tools' },
      el('button', { type: 'button', onClick: () => { selectedColors.clear(); update(); } }, 'Clear'),
      el('button', { type: 'button', onClick: () => { selectedColors.clear(); for (const c of group.key) selectedColors.add(c); update(); } }, 'Reset to field')),
    el('h3', {}, 'Color tiers'),
    el('p', { class: 'note' }, 'Each star adds a pip to each of its creature’s colors. Only the highest tier applies. Bench units, tokens and commanders add no colors.' +
      (commander === 'the-ur-dragon' ? ' Prismatic crown adds one pip per color in play.' : '')),
    el('div', { class: 'tier-table' }, ...traits.map(trait => el('div', { class: 'tier-line' },
      el('b', {}, ...pips([trait.color]), ' ' + trait.name + ' · ' + trait.count),
      ...TRAIT_TABLE[trait.color].thresholds.map((row, i) => el('span', { class: trait.tier === i + 1 ? 'current' : '' }, row.count + ' · ' + row.label))))));
}
$('#pick-guide').addEventListener('click', () => bondGuide([], pickId));
function traitChips(units, label, commander) {
  const group = formation(units);
  const shown = teamTraits(units, commander).filter(trait => trait.count > 0);
  const title = group.active ? group.bond.name : group.stars ? '1 more star' : 'Color guide';
  const text = group.active ? group.bond.text : 'Field two stars to activate a color bond.';
  const canOpen = state.phase === 'shop' && !playing;
  return el(canOpen ? 'button' : 'div', { class: 'bond-open' + (group.active ? ' active' : ''), type: canOpen ? 'button' : null,
    title: text, 'aria-label': label + ' · ' + title + '. ' + text + ' ' + shown.map(t => t.name + ' ' + t.count + ' ' + t.label).join('. '),
    onClick: canOpen ? () => bondGuide(units, commander, label.startsWith('Enemy')) : null },
    el('span', { class: 'bond-title' }, '✦ ', title, canOpen ? ' ›' : ''),
    el('span', { class: 'tier-pips' }, ...shown.map(trait => {
      const goal = traitGoal(trait);
      return el('span', { class: trait.tier ? 'on' : '', title: trait.label + (goal ? ' · ' + goal.count + ' pips for ' + goal.label : '') },
        ...pips([trait.color]), trait.count);
    })));
}

function commanderChip(id, side) {
  const commander = commanderById(id);
  if (!commander) return null;
  const units = side === 'A' ? state.board : state.opponent?.units || [];
  const level = side === 'A' ? state.level : state.opponent?.level;
  const status = planStatus(commander.id, units.map(unit => cardById(unit.cardId)), capFor(level));
  return el('button', {
    type: 'button', class: 'commander-chip side-' + side,
    'aria-label': (side === 'A' ? 'Your commander: ' : 'Enemy commander: ') + commander.name + '. Plan: ' + commander.plan.name + (status ? ', ' + status : '') + '. Spell: ' + commander.spell.name,
    onClick: () => { inspected = 'commander:' + commander.id; selected = null; render(); },
  }, el('span', { class: 'art' }, withFigureFallback(el('img', { src: commander.art, alt: '', loading: 'lazy', draggable: 'false' }), commander)),
  el('span', {}, el('b', {}, shortName(commander.name)), el('small', {}, commander.plan.name + (status ? ' · ' + status : ''))));
}

function renderSides() {
  const { used, cap } = boardCount(state);
  const count = el('span', { class: 'board-count' + (used >= cap ? ' full' : ''), 'aria-label': used + ' of ' + cap + ' creatures fielded' }, used + '/' + cap);
  fill($('#side-a'), el('span', { class: 'board-label' }, 'Your board', count), commanderChip(state.commander, 'A'), artifactRack(), traitChips(state.board, 'Your colors', state.commander));
  const recorded = state.match?.source === 'player' && !state.opponent?.boss;
  const caption = state.opponent?.boss ? 'Boss' : 'Opponent';
  fill($('#side-b'), el('span', {
    class: 'board-label',
    title: recorded ? 'A board another player saved earlier. Not a live match.' : null,
  }, caption, recorded ? el('span', { class: 'sr-only' }, ' Saved board, not a live match.') : null),
    commanderChip(state.opponent?.commander, 'B'), enemyRack(), traitChips(state.opponent?.units || [], 'Enemy colors', state.opponent?.commander));
}

// ----- artifacts -----
function gearText(unit) {
  const gear = artifactById(unit.gear);
  return gear ? ' Equipped: ' + gear.name + '.' : '';
}
function wearerOf(id) {
  return [...state.board, ...state.bench].find(unit => unit.gear === id) || null;
}
// Your rack: every artifact you hold, plus the Cache while it waits for a pick.
// Equipment chips drag onto a creature, or tap one and then a creature.
function artifactRack() {
  const held = state.artifacts || [];
  if (!held.length && !state.cache) return null;
  const shop = state.phase === 'shop' && !playing;
  const chips = held.map(id => {
    const artifact = artifactById(id);
    if (!artifact) return null;
    const equipment = isEquipment(id);
    const wearer = equipment ? wearerOf(id) : null;
    const status = equipment ? (wearer ? 'on ' + shortName(cardById(wearer.cardId).name) : 'not equipped') : 'relic';
    const picked = gearPicked === id;
    return el('button', {
      type: 'button', class: 'rack-chip ' + artifact.type + (equipment && !wearer ? ' loose' : '') + (picked ? ' picked' : ''),
      'data-drag': shop && equipment ? 'gear:' + id : null, 'aria-pressed': equipment ? String(picked) : null,
      'aria-label': artifact.name + ', ' + status + '. ' + artifact.text + (equipment && shop ? ' Tap, then tap a creature to equip it, or drag it onto one.' : ''),
      title: artifact.name + ' · ' + artifact.short,
      onClick: () => {
        if (!shop) return;
        gearPicked = equipment && !picked ? id : null;
        inspected = picked ? null : 'artifact:' + id;
        selected = null;
        render();
      },
    }, el('span', { class: 'rack-icon', 'aria-hidden': 'true' }, artifact.icon),
    el('span', { class: 'rack-text' }, el('b', {}, artifact.name), el('small', {}, status)));
  });
  const cache = state.cache && shop ? el('button', {
    type: 'button', class: 'rack-chip cache', 'aria-label': 'Open the Artifact Cache: pick one artifact for free', onClick: openCache,
  }, el('span', { class: 'rack-icon', 'aria-hidden': 'true' }, '✧'), el('span', { class: 'rack-text' }, el('b', {}, 'Cache'))) : null;
  return el('div', { class: 'rack', role: 'group', 'aria-label': 'Your artifacts, ' + held.length + ' of ' + MAX_ARTIFACTS }, ...chips, cache);
}
// The enemy's relics and the equipment its creatures wear. Look, don't touch.
function enemyRack() {
  const opponent = state.opponent;
  if (!opponent) return null;
  const ids = [...(opponent.relics || []), ...(opponent.units || []).map(unit => unit.gear).filter(Boolean)].filter(id => artifactById(id));
  if (!ids.length) return null;
  const shop = state.phase === 'shop' && !playing;
  return el('div', { class: 'rack enemy', role: 'group', 'aria-label': 'Enemy artifacts' }, ...ids.map(id => {
    const artifact = artifactById(id);
    const wearer = (opponent.units || []).find(unit => unit.gear === id);
    const status = wearer ? 'on ' + shortName(cardById(wearer.cardId).name) : 'relic';
    return el('button', {
      type: 'button', class: 'rack-chip ' + artifact.type, 'aria-label': 'Enemy ' + artifact.name + ', ' + status + '. ' + artifact.text, title: artifact.name + ' · ' + artifact.short,
      onClick: () => { if (!shop) return; gearPicked = null; selected = null; inspected = inspected === 'foe-artifact:' + id ? null : 'foe-artifact:' + id; render(); },
    }, el('span', { class: 'rack-icon', 'aria-hidden': 'true' }, artifact.icon), el('span', { class: 'rack-text' }, el('b', {}, artifact.name), el('small', {}, status)));
  }));
}
function equipTo(instanceId) {
  const id = gearPicked;
  gearPicked = null;
  if (act(() => equipGear(state, id, instanceId))) equipped(id, instanceId);
}
function equipped(id, instanceId) {
  sound.play('upgrade');
  arena?.pulseArtifact?.('A', id, { unit: 'A:' + instanceId });
}
function artifactArt(artifact) {
  const image = el('img', { src: artifact.art, alt: '', decoding: 'async', draggable: 'false' });
  image.addEventListener('error', () => {
    const holder = image.parentElement;
    if (holder) { holder.classList.add('no-art'); holder.dataset.monogram = artifact.icon; }
    image.remove();
  });
  return image;
}
function artifactHead(artifact, sub) {
  return el('div', { class: 'info-head' }, el('span', { class: 'portrait artifact-art' }, artifactArt(artifact)),
    el('div', {}, el('p', { class: 'info-name' }, artifact.icon + ' ' + artifact.name), el('p', { class: 'info-role' }, sub)));
}
function artifactInfo(id, foe) {
  const artifact = artifactById(id);
  if (!artifact) return null;
  const equipment = isEquipment(id);
  const wearer = foe ? (state.opponent?.units || []).find(unit => unit.gear === id) : equipment ? wearerOf(id) : null;
  const kind = equipment ? 'Equipment' : 'Relic';
  const lines = [
    artifactHead(artifact, (foe ? 'Enemy ' : '') + kind + (wearer ? ' · on ' + cardById(wearer.cardId).name : equipment && !foe ? ' · in your rack' : '')),
    el('p', { class: 'artifact-text' }, artifact.text),
    !foe && equipment ? el('p', { class: 'fit-line' }, '✦ ' + (gearPicked === id ? 'Tap one of your creatures to equip it.' : 'Tap it in the rack, then a creature. Or drag it onto one.') + ' A creature wears one piece; merging keeps it.') : null,
    !foe && !equipment ? el('p', { class: 'note' }, 'Relics work for the whole run from the rack.') : null,
    el('p', { class: 'credit' }, 'Art: ' + artifact.artist + ' via Scryfall'),
  ];
  return [...lines, el('div', { class: 'info-actions' },
    !foe && wearer ? el('button', { type: 'button', class: 'tool', onClick: () => { gearPicked = null; act(() => unequip(state, wearer.instanceId)); } }, 'Unequip') : null,
    doneButton())];
}

// The Artifact Cache: a free pick of one from three, after fights 2, 4 and 6.
function openCache() {
  if (!state.cache || state.phase !== 'shop' || playing || screen !== 'game') return;
  cacheSeen = state.runId + ':' + state.cache.round;
  const held = (state.artifacts || []).length;
  openPanel('Artifact Cache',
    el('p', { class: 'cache-lead' }, 'Pick one artifact to keep for the rest of this run. It’s free. You hold ' + held + ' of ' + MAX_ARTIFACTS + '.'),
    el('div', { class: 'cache-offer' }, ...state.cache.offer.map(id => {
      const artifact = artifactById(id);
      const equipment = isEquipment(id);
      return el('button', {
        type: 'button', class: 'cache-card ' + artifact.type, 'aria-label': 'Take ' + artifact.name + '. ' + (equipment ? 'Equipment' : 'Relic') + '. ' + artifact.text,
        onClick: () => takeArtifact(id),
      }, el('span', { class: 'cache-art', 'aria-hidden': 'true' }, artifactArt(artifact)),
      el('span', { class: 'cache-kind', 'aria-hidden': 'true' }, artifact.icon + ' ' + (equipment ? 'Equipment' : 'Relic')),
      el('b', { class: 'cache-name' }, artifact.name),
      el('span', { class: 'cache-short' }, artifact.short),
      el('span', { class: 'cache-text' }, artifact.text),
      el('span', { class: 'credit' }, 'Art: ' + artifact.artist));
    })),
    el('p', { class: 'note' }, 'Equipment goes on one creature: drag it from your rack, or tap it and then a creature. It follows merges and returns to the rack when its creature is sold. Relics just work. The shop never sells artifacts.'));
}
function takeArtifact(id) {
  if (!commit(pickArtifact(state, id))) return;
  panelDialog.close();
  sound.play('reward');
  // Hand new equipment straight to the player: the next creature tapped wears it.
  if (isEquipment(id) && state.board.length + state.bench.length) { gearPicked = id; inspected = 'artifact:' + id; render(); }
}
function maybeOpenCache() {
  if (!state.cache || screen !== 'game' || state.phase !== 'shop' || playing || panelDialog.open || !rotateGate.hidden) return;
  if (cacheSeen === state.runId + ':' + state.cache.round) return;
  openCache();
}

// ----- bench -----
$('#deploy').addEventListener('click', () => {
  selected = null;
  if (act(() => fillBoard(state))) sound.play('click');
});
$('#undo').addEventListener('click', () => {
  if (!lastPlacement || state.phase !== 'shop' || playing) return;
  persist({ ...state, ...lastPlacement });
  lastPlacement = null;
  inspected = selected = null;
  say('Placement undone.');
  render();
});
function renderBench() {
  $('#deploy').disabled = !state.bench.length || state.board.length >= capFor(state.level);
  $('#undo').disabled = !lastPlacement;
  const slots = [];
  for (let index = 0; index < ECONOMY.benchSize; index++) {
    const unit = state.bench[index];
    if (!unit) {
      slots.push(el('div', { class: 'bench-slot empty', 'aria-hidden': 'true' }));
      continue;
    }
    const card = cardById(unit.cardId);
    const hint = pairHint(unit);
    const pressed = selected === unit.instanceId;
    const gear = artifactById(unit.gear);
    slots.push(el('button', {
      type: 'button', class: 'bench-slot unit' + (pressed ? ' selected' : '') + (gearPicked ? ' gear-target' : ''), 'data-drag': state.phase === 'shop' ? 'unit:' + unit.instanceId : null,
      'data-unit': unit.instanceId, 'data-color': card.colors[0] || 'C', 'aria-pressed': pressed ? 'true' : 'false',
      'aria-label': (gearPicked ? 'Equip ' + artifactById(gearPicked).name + ' to bench ' : 'Bench ') + (index + 1) + ': ' + card.name + ', ' + plural(unit.star) + '. ' + roleOf(card).name + '.' + gearText(unit),
      disabled: state.phase !== 'shop' || playing,
      onClick: () => {
        if (gearPicked) { equipTo(unit.instanceId); return; }
        selected = pressed ? null : unit.instanceId; inspected = null; render();
      },
    }, portrait(card, true), roleIcon(card), el('span', { class: 'cell-name' }, card.name), el('span', { class: 'cell-star', 'aria-hidden': 'true' }, stars(unit.star)),
    gear ? el('span', { class: 'gear-badge', 'aria-hidden': 'true', title: gear.name }, gear.icon) : null,
    hint ? el('span', { class: 'merge-badge pair', 'aria-hidden': 'true' }, hint.text) : null));
  }
  fill(benchNode, el('p', { class: 'bench-count', 'aria-label': state.bench.length + ' of ' + ECONOMY.benchSize + ' bench slots used' }, 'Bench ', el('b', {}, state.bench.length + '/' + ECONOMY.benchSize)), ...slots);
}

// ----- shop -----
function levelButton() {
  const progress = xpProgress(state.xp);
  if (!progress) return el('span', { class: 'tool level-max', 'aria-label': 'Top level' }, 'Max level');
  const label = 'Level up for ' + ECONOMY.xpBuyCost + ' mana, ' + progress.have + ' of ' + progress.need + ' XP to level ' + (state.level + 1);
  return el('button', {
    type: 'button', class: 'tool level-up', 'aria-label': label, 'aria-keyshortcuts': 'F', title: 'Buy ' + ECONOMY.xpBuyAmount + ' XP (F). Higher levels field more creatures and find rarer ones.',
    disabled: state.mana < ECONOMY.xpBuyCost, onClick: doLevel,
  }, el('span', {}, 'Level ', el('b', {}, '◆' + ECONOMY.xpBuyCost)), el('span', { class: 'xp-bar', 'aria-hidden': 'true' }, el('span', { style: 'width:' + pct(progress.have, progress.need) + '%' })));
}
function doReroll() { if (state.phase === 'shop' && !playing && act(() => reroll(state))) sound.play('reroll'); }
function doLevel() {
  if (state.phase !== 'shop' || playing) return;
  const before = state.level;
  if (act(() => buyXp(state)) && state.level > before) sound.play('upgrade');
}
function doLock() { if (state.phase === 'shop' && !playing) act(() => toggleLock(state)); }

// The tag on a shop card; the full reason is in its label and info sheet.
const HINT_LABEL = { front: 'Frontline', ranged: 'Ranged' };
function renderShop() {
  fill($('#shop-tools'),
    levelButton(),
    el('button', {
      type: 'button', class: 'tool reroll', 'aria-label': 'Reroll shop for ' + ECONOMY.rerollCost + ' mana', 'aria-keyshortcuts': 'D', title: 'New offers (D)',
      disabled: state.mana < ECONOMY.rerollCost, onClick: doReroll,
    }, el('span', {}, 'Reroll'), el('b', {}, '◆' + ECONOMY.rerollCost)),
    el('button', {
      type: 'button', class: 'tool lock' + (state.shopLocked ? ' on' : ''), 'aria-pressed': state.shopLocked ? 'true' : 'false',
      'aria-label': 'Lock shop for next round', 'aria-keyshortcuts': 'L', title: 'Keep these offers next round (L)', onClick: doLock,
    }, state.shopLocked ? '🔒 Locked' : '🔓 Lock'));
  fill($('#shop'), ...state.shop.map((offer, index) => {
    if (!offer.cardId || offer.sold) return el('div', { class: 'offer-slot' }, el('div', { class: 'offer sold', 'aria-hidden': 'true' }, 'Sold'));
    const card = cardById(offer.cardId);
    const hints = shopHints(state, card);
    const top = hints.find(hint => hint.id !== 'swap');
    const base = baseStats(card, 1);
    const text = describeCard(card, 1);
    const role = roleOf(card);
    const blocked = state.bench.length >= ECONOMY.benchSize && top?.id !== 'merge';
    const buyButton = el('button', {
      type: 'button', class: 'offer' + (top?.id === 'merge' ? ' hint-merge' : ''),
      'aria-label': 'Buy ' + card.name + ' for ' + card.cost + ' mana, shop ' + (index + 1) + (hints.length ? ', ' + hints.map(hint => hint.text).join(', ') : ''),
      'aria-description': role.name + '. Life ' + base.hp + ', attack ' + base.atk + '. ' + cardSentence(card, 1),
      title: card.name + ' — ' + role.name + '. ' + cardSentence(card, 1),
      'data-drag': 'shop:' + index, 'data-color': card.colors[0] || 'C',
      disabled: state.mana < card.cost || blocked,
      onClick: () => { if (act(() => buy(state, index))) sound.play('buy'); },
    }, portrait(card, true),
    el('span', { class: 'cost-pip', 'aria-hidden': 'true' }, String(card.cost)),
    el('span', { class: 'role-icon', 'aria-hidden': 'true', title: role.name }, role.icon),
    el('span', { class: 'offer-colors', 'aria-hidden': 'true' }, ...pips(card.colors)),
    top ? el('span', { class: 'hint ' + top.id, 'aria-hidden': 'true', title: top.text }, top.label || HINT_LABEL[top.id] || top.text) : null,
    el('span', { class: 'cell-name' }, card.name),
    el('span', { class: 'offer-text', 'aria-hidden': 'true' }, text.short),
    el('span', { class: 'offer-meta', 'aria-hidden': 'true' }, role.name + ' · ♥' + base.hp + ' ⚔' + base.atk));
    const about = el('button', {
      type: 'button', class: 'offer-about', 'aria-label': 'What does ' + card.name + ' do?',
      onClick: () => { inspected = 'shop:' + index; selected = null; render(); },
    }, 'i');
    return el('div', { class: 'offer-slot' }, buyButton, about);
  }));
  const empty = state.board.length === 0;
  const pay = incomePreview(state, false);
  const short = ECONOMY.interestStep - (state.mana % ECONOMY.interestStep);
  fill($('#fight-box'),
    state.cache
      ? el('button', { type: 'button', class: 'primary big cache-ready', 'aria-label': 'Open the Artifact Cache before you fight', onClick: openCache }, 'Cache ✧')
      : el('button', { type: 'button', class: 'primary big', disabled: empty, 'aria-keyshortcuts': 'Space', onClick: onFight }, 'Fight'),
    el('p', { class: 'mana-line' }, pay.interest ? el('span', { class: 'interest on', title: '+1 mana next round for every ' + ECONOMY.interestStep + ' you hold, up to ' + ECONOMY.interestMax }, '+' + pay.interest + ' interest') : el('span', { class: 'interest', title: 'Bank ' + ECONOMY.interestStep + ' mana for +1 next round' }, short + ' to interest')),
    empty ? el('p', { class: 'fight-hint' }, state.bench.length ? 'Place or fill board' : 'Recruit a creature') : null);
}

// ----- info sheet -----
function rulesBlock(card, star) {
  const info = describeCard(card, star);
  return el('div', { class: 'rules' },
    el('p', { class: 'rules-role' }, info.role),
    el('ul', { class: 'rules-lines' }, ...info.lines.map(line => el('li', {},
      line.name === 'Ability' || line.name === 'Vanilla' ? null : el('b', {}, line.name + '. '), line.text))));
}
function statLine(stats) {
  return el('p', { class: 'stat-line' },
    el('span', {}, 'Life ' + stats.hp), el('span', {}, 'Attack ' + stats.atk), el('span', {}, 'Every ' + stats.interval + ' beats'),
    stats.shield ? el('span', {}, 'Shield ' + stats.shield) : null);
}
function commanderInfo(commander) {
  return [
    el('p', { class: 'plan-line' }, commander.plan.text),
    el('div', { class: 'power-line passive' }, el('small', {}, 'Passive'), el('b', {}, commander.passive.name), el('p', {}, commander.passive.text)),
    el('div', { class: 'power-line spell' }, el('small', {}, 'Spell · beat ' + commander.spell.first + ' · then every ' + commander.spell.every), el('b', {}, commander.spell.name), el('p', {}, commander.spell.text)),
  ];
}
function infoHead(card, title, sub) {
  return el('div', { class: 'info-head' }, el('span', { class: 'portrait' }, portrait(card, false)),
    el('div', {}, el('p', { class: 'info-name' }, title), el('p', { class: 'info-role' }, sub)));
}
const doneButton = () => el('button', { type: 'button', class: 'tool', onClick: () => { inspected = null; selected = null; gearPicked = null; render(); } }, 'Done');

function infoCard() {
  if (state.phase !== 'shop' || playing || screen !== 'game') return null;
  if (inspected?.startsWith('commander:')) {
    const commander = commanderById(inspected.split(':')[1]);
    if (!commander) return null;
    return [infoHead(commander, commander.name, 'Commander · ' + commander.plan.name), ...commanderInfo(commander),
      el('p', { class: 'credit' }, 'Art: ' + commander.artist + ' via Scryfall'), el('div', { class: 'info-actions' }, doneButton())];
  }
  if (inspected?.startsWith('artifact:')) return artifactInfo(inspected.slice(9), false);
  if (inspected?.startsWith('foe-artifact:')) return artifactInfo(inspected.slice(13), true);
  if (inspected?.startsWith('shop:')) {
    const index = Number(inspected.split(':')[1]);
    const offer = state.shop[index];
    if (!offer?.cardId || offer.sold) return null;
    const card = cardById(offer.cardId);
    const role = roleOf(card);
    const hints = shopHints(state, card);
    const blocked = state.bench.length >= ECONOMY.benchSize && hints[0]?.id !== 'merge';
    return [infoHead(card, card.name, role.icon + ' ' + role.name + ' · ' + card.cost + ' mana'),
      statLine(baseStats(card, 1)), rulesBlock(card, 1),
      ...hints.map(hint => el('p', { class: 'fit-line' }, '✦ ' + hint.text)),
      blocked ? el('p', {}, 'Bench full. Make room before buying.') : null,
      el('div', { class: 'info-actions' },
        el('button', { type: 'button', class: 'tool', disabled: state.mana < card.cost || blocked, onClick: () => { inspected = null; if (act(() => buy(state, index))) sound.play('buy'); } }, 'Buy for ' + card.cost + ' mana'),
        doneButton())];
  }
  if (inspected?.startsWith('B:')) {
    const unit = state.opponent?.units?.find(entry => 'B:' + entry.instanceId === inspected);
    if (!unit) return null;
    const card = cardById(unit.cardId);
    return [infoHead(card, 'Enemy ' + card.name + ' ' + stars(unit.star), roleOf(card).icon + ' ' + roleOf(card).name),
      statLine(shownStats(unit, state.opponent.units)), gearLine(unit), rulesBlock(card, unit.star), el('div', { class: 'info-actions' }, doneButton())];
  }
  const unit = selected && findUnit(selected);
  if (!unit) return null;
  const card = cardById(unit.cardId);
  const onBoard = state.board.some(entry => entry.instanceId === unit.instanceId);
  return [infoHead(card, card.name + ' ' + stars(unit.star), roleOf(card).icon + ' ' + roleOf(card).name + (onBoard ? ' · on the field' : ' · on the bench')),
    statLine(onBoard ? shownStats(unit, state.board) : baseStats(card, unit.star)), gearLine(unit), rulesBlock(card, unit.star),
    ...(!onBoard && state.board.length < capFor(state.level) ? fieldChanges(state, [...state.board, unit]).map(change => el('p', { class: 'fit-line' }, '✦ ' + change.text)) : []),
    unit.star < 3 ? el('p', { class: 'note' }, (unit.star === 1 ? 'Three copies merge into 2★: +80% life and attack.' : 'Three 2★ copies merge into 3★: the strongest form.')) : null,
    el('p', { class: 'credit' }, 'Art: ' + (ARTISTS[card.id] || 'Scryfall') + ' via Scryfall · 3D figure: original'),
    el('div', { class: 'info-actions' },
      el('button', { type: 'button', class: 'tool', 'aria-keyshortcuts': 'E', onClick: () => { if (act(() => sell(state, unit.instanceId))) sound.play('sell'); } }, 'Sell ' + card.name + ' for ' + sellValue(card, unit.star) + ' mana'),
      onBoard ? el('button', { type: 'button', class: 'tool', onClick: () => act(() => recall(state, unit.instanceId)) }, 'Move to bench') : null,
      unit.gear ? el('button', { type: 'button', class: 'tool', onClick: () => act(() => unequip(state, unit.instanceId)) }, 'Unequip') : null,
      ...(unit.gear ? [] : (state.artifacts || []).filter(id => isEquipment(id) && !wearerOf(id)).map(id => el('button', {
        type: 'button', class: 'tool equip', onClick: () => { gearPicked = id; equipTo(unit.instanceId); },
      }, 'Equip ' + artifactById(id).icon + ' ' + artifactById(id).name))),
      doneButton())];
}
function gearLine(unit) {
  const gear = artifactById(unit.gear);
  return gear ? el('p', { class: 'gear-line' }, el('b', {}, gear.icon + ' ' + gear.name + '. '), gear.text) : null;
}
function renderInfo() {
  const kids = infoCard()?.filter(Boolean);
  infoNode.hidden = !kids;
  document.body.classList.toggle('has-info', !!kids);
  if (kids) {
    // Head, then a scrolling body, then the buttons: a side card on wide
    // screens, a sheet over the shop on short phone screens.
    const actions = kids.at(-1)?.classList?.contains('info-actions') ? kids.pop() : null;
    const head = kids.shift();
    fill(infoNode, head, el('div', { class: 'info-body' }, ...kids), actions);
    const color = inspected?.startsWith('commander:') ? null : (selected && findUnit(selected) ? cardById(findUnit(selected).cardId).colors[0] : null);
    if (color) infoNode.dataset.color = color; else delete infoNode.dataset.color;
  }
}

// ----- after a fight -----
function damageSummary(result) {
  const rows = damageReport(result);
  if (!rows.length) return null;
  const top = Math.max(...rows.map(row => row.damage), 1);
  const column = (side, title) => {
    const mine = rows.filter(row => row.side === side).slice(0, 4);
    return el('div', { class: 'dmg-col' }, el('h3', {}, title),
      mine.length ? el('ol', {}, ...mine.map(row => el('li', { class: 'dmg-row side-' + side },
        el('span', { class: 'dmg-name' }, row.name),
        el('span', { class: 'dmg-bar', 'aria-hidden': 'true' }, el('span', { style: 'width:' + pct(row.damage, top) + '%' })),
        el('span', { class: 'dmg-num' }, String(row.damage)))))
        : el('p', { class: 'note' }, 'No damage dealt.'));
  };
  return el('section', { class: 'damage-summary', 'aria-label': 'Damage dealt' }, el('h2', {}, 'Damage dealt'),
    el('div', { class: 'dmg-cols' }, column('A', 'Yours'), column('B', 'Theirs')));
}
function outcomeOf(result) {
  if (state.phase === 'victory') return { tone: 'win', title: 'Victory!', text: 'You beat the boss and finished the expedition ' + state.record.wins + '–' + state.record.losses + '.' };
  if (state.phase === 'defeat') {
    const text = state.endReason === 'boss' ? 'The boss won. Your expedition ends ' + state.record.wins + '–' + state.record.losses + '.' : 'Your life reached 0. The expedition ends ' + state.record.wins + '–' + state.record.losses + '.';
    return { tone: 'loss', title: 'Expedition over', text };
  }
  if (!result) return null;
  if (result.winner === 'A') return { tone: 'win', title: 'Victory', text: 'You win this fight. ' + (ECONOMY.roundsToWin - state.round) + ' fights to go.' };
  const enemies = result.survivors?.B ?? 0;
  const why = enemies ? ' (' + enemies + (enemies === 1 ? ' enemy' : ' enemies') + ' survived, plus ' + result.round + ' for the round)' : '';
  return { tone: 'loss', title: result.winner === 'draw' ? 'Draw' : 'Defeat', text: 'You lose ' + result.healthLoss.A + ' life' + why + '.' };
}
function logSection(lines) {
  const list = el('ol', { id: 'result-log', class: 'combat-log result-log', 'aria-label': 'Combat log' }, ...lines.map(line => el('li', {}, line)));
  const button = el('button', {
    type: 'button', class: 'log-toggle', 'aria-expanded': 'false', 'aria-controls': 'result-log',
    onClick: () => {
      const open = list.classList.toggle('is-open');
      button.setAttribute('aria-expanded', String(open));
      button.textContent = open ? 'Hide combat log' : 'Combat log';
    },
  }, 'Combat log');
  return { list, button };
}
function renderResults() {
  const show = screen === 'game' && !playing && state.phase !== 'shop';
  resultsNode.hidden = !show;
  document.body.classList.toggle('after', show);
  if (!show) return;
  const result = state.lastResult;
  const outcome = outcomeOf(result);
  const insights = result ? (lastInsights?.result === result ? lastInsights.value : fightInsights(result, 'A')) : null;
  lastInsights = { result, value: insights };
  const mvp = insights?.mvp;
  const mvpCard = mvp ? (tokenCard(mvp.cardId) ? null : cardById(mvp.cardId)) : null;
  const bond = BONDS.find(item => item.key === result?.bonds?.A);
  const ended = state.phase === 'victory' || state.phase === 'defeat';
  const next = state.phase === 'resolve'
    ? el('button', { type: 'button', class: 'primary big', onClick: goNext }, 'Next round')
    : el('button', { type: 'button', class: 'primary big', onClick: () => openPick(state.mode) }, 'New run');
  const rewards = ended && lastRewards ? el('div', { class: 'rewards', 'aria-label': 'Rewards' },
    el('span', {}, '+' + lastRewards.shards + ' shards'), el('span', {}, '+' + lastRewards.xp + ' XP'),
    ...lastRewards.gained.map(entry => el('span', {}, '🏆 ' + entry.name))) : null;
  const log = logSection(result?.log || state.lastLog || []);
  fill(resultsNode, el('div', { class: 'results-card' },
    outcome ? el('div', { class: 'results-hero' },
      el('h2', { class: 'results-title ' + outcome.tone }, outcome.title),
      el('p', { class: 'result results-sub ' + outcome.tone }, outcome.text)) : null,
    el('div', { class: 'results-body' },
      mvp ? el('div', { class: 'mvp' }, mvpCard ? el('span', { class: 'portrait' }, portrait(mvpCard, false)) : null,
        el('div', {}, el('b', {}, 'MVP'), el('strong', {}, mvp.name + ' ' + stars(mvp.star)), el('span', { class: 'note' }, [mvp.damage && mvp.damage + ' damage', mvp.kills && mvp.kills + ' kills', mvp.healing && mvp.healing + ' healing', mvp.shielding && mvp.shielding + ' shields'].filter(Boolean).join(' · ')))) : null,
      insights?.lines.length ? el('ul', { class: 'insights', 'aria-label': 'What happened' }, ...insights.lines.slice(mvp ? 1 : 0).map(line => el('li', { class: line.tone }, line.text))) : null,
      bond ? el('details', { class: 'result-bond' }, el('summary', {}, '✦ ' + bond.name + ' · ' + colorNames(bond.key)), el('p', {}, bond.text)) : null,
      result ? damageSummary(result) : null,
      rewards,
      practice() && ended ? el('p', { class: 'note' }, 'Practice runs earn no rewards.') : null,
      state.match?.source === 'player' ? el('p', { class: 'unranked' }, 'This was a board another player recorded earlier. It is not live play, and nothing here is ranked.') : null),
    log.list,
    el('div', { class: 'results-actions' }, next,
      result && arena ? el('button', { type: 'button', class: 'tool', onClick: replayFight }, 'Watch again') : null,
      ended ? el('button', { type: 'button', class: 'tool', onClick: () => showScreen('home') }, 'Home') : null,
      log.button)));
}

// ----- battle controls and commander meters -----
function renderBattleBar() {
  battleBar.hidden = !playing;
  if (!playing) { overlay.replaceChildren(); return; }
  fill(battleBar,
    el('h2', {}, state.round >= BOSS_ROUND ? 'Boss battle' : 'Battle'),
    el('button', { type: 'button', class: 'tool', onClick: toggleSpeed }, 'Speed ' + (state.settings.speed || 1) + '×'),
    el('button', { type: 'button', class: 'tool', 'aria-pressed': document.body.classList.contains('show-log') ? 'true' : 'false', onClick: () => { document.body.classList.toggle('show-log'); renderBattleBar(); } }, 'Log'),
    el('button', { type: 'button', class: 'tool', 'aria-label': 'Skip to result', 'aria-keyshortcuts': 'Space', onClick: skipFight }, 'Skip'),
    el('section', { class: 'combat-log-wrap battle-log-panel' }, el('h2', {}, 'Combat log'),
      el('ol', { class: 'combat-log', 'aria-label': 'Combat log' }, ...liveLog.map(line => el('li', {}, line)))));
  const list = battleBar.querySelector('.combat-log');
  list.scrollTop = list.scrollHeight;
}
const casts = { A: null, B: null };
function makeMeters() {
  overlay.replaceChildren();
  for (const side of ['A', 'B']) {
    const id = side === 'A' ? state.commander : state.opponent?.commander;
    const commander = commanderById(id);
    meters[side] = null;
    casts[side] = null;
    if (!commander) continue;
    const bar = el('i', { style: 'width:0%' });
    const node = el('div', { class: 'meter side-' + side }, el('b', {}, commander.spell.name), el('span', { class: 'ring' }, bar));
    overlay.append(node);
    meters[side] = { node, bar, commander };
  }
}
function updateMeters(tick) {
  if (!arena) return;
  for (const side of ['A', 'B']) {
    const meter = meters[side];
    if (!meter) continue;
    const spell = meter.commander.spell;
    const charge = casts[side] == null ? tick / spell.first : (tick - casts[side]) / spell.every;
    const value = Math.max(0, Math.min(1, charge));
    meter.bar.style.width = Math.round(value * 100) + '%';
    meter.node.classList.toggle('ready', value >= 1);
    const point = arena.commanderPoint(side);
    // On a tight phone frame a dais can sit half off screen; keep its meter readable.
    const width = canvas.clientWidth || innerWidth;
    meter.node.style.left = Math.max(62, Math.min(width - 62, point.x)) + 'px';
    // ...and below that side's commander panel, which it would otherwise slip under.
    const panel = $(side === 'A' ? '#side-a' : '#side-b')?.getBoundingClientRect();
    const floor = panel && panel.height ? panel.bottom - (overlay.getBoundingClientRect().top || 0) + meter.node.offsetHeight + 4 : 0;
    meter.node.style.top = Math.max(floor, point.y) + 'px';
  }
}
let spellTimer = 0;
function spellBanner(event) {
  const node = $('#spell-banner');
  const commander = commanderById(event.side === 'A' ? state.commander : state.opponent?.commander);
  if (!commander || event.spellKind === 'spark') return;
  casts[event.side] = event.tick;
  const meter = meters[event.side];
  if (meter) { meter.node.classList.remove('cast'); void meter.node.offsetWidth; meter.node.classList.add('cast'); }
  fill(node, el('img', { src: commander.spell.art || commander.art, alt: '' }),
    el('span', {}, el('b', {}, commander.spell.name), el('small', {}, (event.side === 'A' ? 'Your ' : 'Enemy ') + shortName(commander.name) + ' casts')));
  node.className = 'spell-banner side-' + event.side;
  node.hidden = false;
  clearTimeout(spellTimer);
  spellTimer = setTimeout(() => { node.hidden = true; }, 1500);
}

// ----- render -----
function render() {
  renderUpdate();
  document.body.classList.toggle('no-motion', !motionOn());
  document.body.classList.toggle('shop-phase', state.phase === 'shop' && !playing);
  document.body.classList.toggle('battle', playing);
  document.body.className = document.body.className.replace(/\bscreen-\w+/g, '').trim() + ' screen-' + screen;
  $('#home').hidden = screen !== 'home';
  $('#pick').hidden = screen !== 'pick';
  $('#tray').hidden = !(screen === 'game' && state.phase === 'shop' && !playing);
  if (screen === 'home') renderHome();
  if (screen === 'pick') renderPick();
  if (screen === 'game') {
    renderHud();
    renderSides();
    if (state.phase === 'shop') { renderBench(); renderShop(); }
  }
  renderInfo();
  renderResults();
  renderBattleBar();
  renderCells();
  syncArena();
  refreshBand();
  renderTutorial();
  updateMusic();
  seekOpponent();
  maybeOpenCache();
}

function commit(result) {
  if (!result?.ok) { say(result?.error || '', 'error'); return false; }
  if (selected && !result.state.board.some(unit => unit.instanceId === selected) && !result.state.bench.some(unit => unit.instanceId === selected)) selected = null;
  // Only undo movement. Purchases, sales, shop RNG, XP and profile rewards
  // are never rewound, and a recorded opponent arriving late is retained.
  const next = result.state;
  const before = formation(state.board);
  const after = formation(next.board);
  const placement = state.phase === 'shop' && next.phase === 'shop' && state.mana === next.mana &&
    state.nextId === next.nextId && state.shopLocked === next.shopLocked && String(state.artifacts) === String(next.artifacts);
  lastPlacement = placement ? { board: state.board, bench: state.bench } : null;
  const gained = after.active && (!before.active || after.key !== before.key);
  const merged = /merges into/.test(result.notice || '');
  if (merged) {
    const before = new Set([...state.board, ...state.bench].map(unit => unit.instanceId));
    const fresh = result.state.board.find(unit => !before.has(unit.instanceId) && unit.star > 1);
    if (fresh) celebrateKey = 'A:' + fresh.instanceId;
  }
  const manaBefore = state.mana, manaAfter = next.mana;
  const manaFrom = manaAfter > manaBefore ? manaSource(state, next) : null;
  if (manaFrom === null) settleMana();
  const ringShare = manaFrom ? solRingShare(state, next, manaAfter - manaBefore) : null;
  persist(result.state);
  if (manaFrom) flyMana(ringShare ? [{ from: manaFrom, amount: manaAfter - manaBefore - ringShare.amount }, ringShare] : manaFrom, manaAfter - manaBefore, manaBefore);
  noteProfile();
  const message = gained ? '✦ ' + after.bond.name + ' active' : '';
  say([result.notice, message].filter(Boolean).join(' · '), merged || gained ? 'good' : 'info');
  render();
  if (gained && !merged) sound.play('ability');
  if (merged) {
    const slot = state.bench.findIndex(unit => unit.instanceId === 'u' + (state.nextId - 1));
    if (slot >= 0) benchNode.querySelectorAll('.bench-slot')[slot]?.classList.add('just-merged');
  }
  if (merged) sound.play(/3 stars/.test(result.notice) ? 'upgrade' : 'merge');
  return true;
}
function act(change) {
  inspected = null;
  gearPicked = null;
  return commit(change());
}
function noteProfile() {
  if (practice()) return;
  const { profile: next, gained } = noteRun(profile, state, Date.now());
  if (gained.length) { saveProfile(next); celebrate(gained); }
}
function celebrate(gained) {
  for (const entry of gained) setTimeout(() => { say('🏆 ' + entry.name + ' · +' + entry.shards + ' shards', 'good'); sound.play('reward'); }, 300);
}

function toggleSpeed() {
  const speed = (state.settings.speed || 1) >= 3 ? 1 : (state.settings.speed || 1) + 1;
  persist(updateSettings(state, { speed }));
  renderBattleBar();
}
let roundTimer = 0;
function flashRound(text, boss) {
  const node = $('#round-banner');
  node.textContent = text;
  node.className = 'round-banner' + (boss ? ' boss' : '');
  node.hidden = false;
  clearTimeout(roundTimer);
  roundTimer = setTimeout(() => { node.hidden = true; }, 1000);
}

// ----- fights -----
function onFight() {
  if (playing || state.phase !== 'shop' || screen !== 'game') return;
  if (state.cache) { openCache(); return; }
  const result = fight(state);
  if (!result.ok) { say(result.error, 'error'); return; }
  selected = null;
  inspected = null;
  lastPlacement = null;
  lifeBefore = state.health;
  const outcome = result.state;
  persist(outcome);
  afterFightProfile();
  if (!practice()) void reportFight(outcome);
  play(outcome.lastResult, true);
}
// While a fresh fight plays, the HUD keeps the life you had going in; the round's
// loss lands with the enemy commander's strike at the end (see stage commanderStrike).
let lifeShown = null;
// Life going into the fight being played: life can't drop below 0, so the
// loss added back to what is left can overshoot it.
let lifeBefore = null;
function lifeStruck(amount) {
  lifeShown = null;
  const pill = $('#hud-life');
  pill.textContent = state.health + ' life';
  pill.classList.remove('struck');
  void pill.offsetWidth;
  pill.classList.add('struck');
  const rect = pill.getBoundingClientRect();
  const tag = el('span', { class: 'life-drop', 'aria-hidden': 'true', style: 'left:' + Math.round(rect.left + rect.width / 2) + 'px;top:' + Math.round(rect.bottom + 4) + 'px' }, '-' + amount);
  document.body.append(tag);
  setTimeout(() => tag.remove(), 1400);
}
function play(result, fresh) {
  if (!arena || !motionOn()) {
    render();
    if (fresh) fightEndCue(state);
    return;
  }
  playing = true;
  liveLog = [];
  sceneKey = '';
  lifeShown = fresh && result === state.lastResult && result.healthLoss?.A ? (lifeBefore ?? state.health + result.healthLoss.A) : null;
  lifeBefore = null;
  render();
  makeMeters();
  flashRound(state.round >= BOSS_ROUND ? 'BOSS ROUND' : 'ROUND ' + state.round, state.round >= BOSS_ROUND);
  sound.play('round');
  arena.play(result, {
    cardFor,
    rimFor: side => (side === 'A' ? rimColor() : null),
    commanders: commanderScene(),
    speed: () => state.settings.speed || 1,
    onTick: updateMeters,
    onSpell: event => { spellBanner(event); sound.play('spell'); },
    onStrike(strike) {
      if (strike.phase === 'cast') sound.play('spell');
      else { sound.play(strike.to === 'A' ? 'defeat-hit' : 'shot'); if (strike.to === 'A' && lifeShown !== null) lifeStruck(strike.amount); }
    },
    onEvent(event) {
      if (event.text) {
        liveLog.push(event.text);
        const list = battleBar.querySelector('.combat-log');
        if (list) { list.append(el('li', {}, event.text)); list.scrollTop = list.scrollHeight; }
      }
      if (event.kind === 'damage') sound.play(event.via === 'shot' || event.via === 'spell' ? 'shot' : 'attack');
      else if (event.kind === 'death') sound.play('death');
      else if (event.kind === 'heal') sound.play('heal');
      else if (event.kind === 'shield') sound.play('shield');
      else if (event.kind === 'ability') sound.play('ability');
    },
    onDone() {
      playing = false;
      lifeShown = null;
      sceneKey = 'after-fight';
      $('#spell-banner').hidden = true;
      render();
      if (fresh) fightEndCue(state);
    },
  });
}
function replayFight() {
  if (playing || !state.lastResult) return;
  play(state.lastResult, false);
}
function afterFightProfile() {
  if (practice()) { lastRewards = null; return; }
  const fought = noteFight(profile, state, Date.now());
  let next = fought.profile;
  let gained = fought.gained;
  lastRewards = null;
  if (state.phase === 'victory' || state.phase === 'defeat') {
    const settled = settleRun(next, state, Date.now());
    next = settled.profile;
    gained = [...gained, ...settled.gained];
    lastRewards = { shards: settled.shards, xp: settled.xp + fought.xp, gained };
  }
  if (next !== profile) saveProfile(next);
  if (gained.length) celebrate(gained);
}
function skipFight() {
  if (playing) arena?.skip();
}
function fightEndCue(saved) {
  if (saved.phase === 'victory') sound.play('victory');
  else if (saved.phase === 'defeat') sound.play('defeat');
  else sound.play(saved.lastResult?.winner === 'A' ? 'merge' : 'sell');
}
function goNext() {
  if (state.phase !== 'resolve') return;
  sceneKey = '';
  if (!act(() => nextRound(state))) return;
  for (const id of ['sol-ring', 'mind-stone']) if (relicsOf(state).includes(id)) arena?.pulseArtifact?.('A', id);
  if (state.round >= BOSS_ROUND) say('Round 8: the boss. Win this fight to finish the expedition.', 'good');
}

function seekOpponent() {
  // Practice and the boss round always face the AI.
  if (practice() || screen !== 'game' || state.phase !== 'shop' || !state.commander || state.round >= BOSS_ROUND) return;
  const key = state.runId + ':' + state.round + ':' + state.level;
  if (sought === key) return;
  sought = key;
  const { round, level, runId } = state;
  void fetchOpponent(round, level, runId).then(offer => {
    if (state.phase !== 'shop' || state.round !== round || state.level !== level || state.runId !== runId || playing) return;
    if (!offer) {
      if (seekTries < 2) {
        seekTries += 1;
        sought = '';
        clearTimeout(seekTimer);
        seekTimer = setTimeout(seekOpponent, 350 * seekTries);
      }
      return;
    }
    seekTries = 0;
    if (!offer.opponent) return;
    const next = applyOpponent(state, offer);
    if (next === state) return;
    persist(next);
    render();
  }).catch(() => {});
}
async function reportFight(saved) {
  const board = runBoard(saved);
  if (!await postSnapshot(board, saved.runId)) await postSnapshot(board, saved.runId);
  if (saved.match?.source === 'player' && saved.match.id) {
    if (!await submitResult(saved.match.id)) await submitResult(saved.match.id);
  }
  if (saved.phase === 'victory' || saved.phase === 'defeat') reportBalance(saved);
}
function reportBalance(saved) {
  if (saved?.mode === 'practice' || !saved?.ledger || saved.ledger.reported || !runHasProgress(saved)) return;
  saved.ledger.reported = true;
  // A slow response from a completed run must never replace the new run.
  if (state.runId === saved.runId) {
    state.ledger.reported = true;
    persist(state);
  }
  sendBalance(payloadFromRun(saved));
}

// ----- home screen -----
function runInProgress() {
  return !!state.commander && state.phase !== 'victory' && state.phase !== 'defeat';
}
function showScreen(name) {
  screen = name;
  queueMicrotask(applyRotateGate);
  selected = null;
  inspected = null;
  sceneKey = '';
  bandKey = '';
  render();
}
// The home screen: brand, player card and play on the left, the featured
// commander posing live in the middle, and the destinations on the right.
// The arrows choose the commander that Play preselects.
function featureCommander(step) {
  const at = Math.max(0, COMMANDERS.findIndex(commander => commander.id === pickId));
  pickId = COMMANDERS[(at + step + COMMANDERS.length) % COMMANDERS.length].id;
  sound.play('click');
  renderHome();
  syncArena();
}
function nextUnlock(level) {
  const locked = ARENAS.find(def => ARENA_UNLOCKS[def.id] > level && !arenaOpen(profile, def.id));
  return locked ? 'Level ' + ARENA_UNLOCKS[locked.id] + ' unlocks the ' + locked.name + ' arena' : null;
}
function renderHome() {
  const level = playerLevel(profile.xp);
  const done = Object.keys(profile.achievements).length;
  const featured = commanderById(pickId) || COMMANDERS[0];
  const xpPct = level.level >= 50 ? 100 : pct(level.xp - level.prev, level.next - level.prev);
  const title = titleName(profile);
  const gem = (name, tone = '') => el('span', { class: 'gem ' + tone, 'aria-hidden': 'true' }, icon(name));
  // Top bar: the player's level and XP, what they hold, settings.
  fill($('#home-top'),
    el('div', { class: 'player-badge' },
      el('span', { class: 'level-shield', 'aria-hidden': 'true' }, el('b', {}, String(level.level))),
      el('span', { class: 'player-text' },
        el('strong', {}, 'Player level ' + level.level, title ? el('small', {}, ' · ' + title) : null),
        el('span', { class: 'lobby-xp', role: 'img', 'aria-label': level.level >= 50 ? 'Top level' : (level.xp - level.prev) + ' of ' + (level.next - level.prev) + ' XP to the next level' },
          el('i', { style: 'width:' + xpPct + '%' }), el('em', { 'aria-hidden': 'true' }, level.level >= 50 ? 'MAX' : (level.xp - level.prev) + ' / ' + (level.next - level.prev) + ' XP')))),
    el('div', { class: 'wallet' },
      el('span', { class: 'pill shards', title: 'Shards, earned by playing' }, icon('shard'), el('b', {}, String(profile.shards)), el('span', { class: 'sr-only' }, ' shards')),
      el('span', { class: 'pill wins', title: 'Expeditions won' }, icon('trophy'), el('b', {}, String(profile.stats.victories || 0)), el('span', { class: 'sr-only' }, ' expeditions won')),
      el('button', { type: 'button', class: 'round-button', 'aria-label': 'Settings', onClick: openSettings }, icon('gear'))));
  // Left rail: the featured commander's mastery and the road to the next unlock.
  const mastery = masteryLevel(profile.mastery[featured.id] || 0);
  const masteryPct = mastery.next ? pct(mastery.xp - mastery.prev, mastery.next - mastery.prev) : 100;
  const nextReward = Object.entries(MASTERY_REWARDS).find(([at]) => mastery.level < Number(at));
  const road = ARENAS.map(def => ({ def, at: ARENA_UNLOCKS[def.id], open: arenaOpen(profile, def.id) }));
  const ahead = road.find(stop => !stop.open);
  fill($('#home-rail-left'),
    el('div', { class: 'rail-card mastery-card' },
      el('div', { class: 'rail-head' }, gem('flame', 'gold'), el('b', {}, 'Mastery ' + mastery.level), el('small', {}, shortName(featured.name))),
      el('span', { class: 'gauge', 'aria-hidden': 'true' }, el('i', { style: 'width:' + masteryPct + '%' })),
      el('p', {}, nextReward ? 'Lv ' + nextReward[0] + ': ' + nextReward[1] : 'Every mastery reward earned')),
    el('div', { class: 'rail-card road-card' },
      el('div', { class: 'rail-head' }, gem('ladder', 'teal'), el('b', {}, ahead ? 'Next arena' : 'All arenas open'),
        el('small', {}, ahead ? 'Level ' + ahead.at : (profile.stats.bestRecord || 0) + ' best wins')),
      el('ol', { class: 'road', 'aria-label': 'Arena unlocks' }, ...road.map(stop => el('li', { class: stop.open ? 'open' : level.level + 1 >= stop.at ? 'near' : '' },
        el('span', { class: 'stop', 'aria-hidden': 'true' }, stop.open ? icon('check') : el('b', {}, String(stop.at))),
        el('span', {}, stop.def.name, el('span', { class: 'sr-only' }, stop.open ? ', open' : ', unlocks at level ' + stop.at)))))));
  // Centre: the featured commander's nameplate, carousel and the figure itself.
  const at = Math.max(0, COMMANDERS.findIndex(commander => commander.id === featured.id));
  fill($('#home-stage'),
    el('div', { class: 'nameplate' },
      el('span', { class: 'mastery-badge', title: 'Mastery ' + mastery.level, 'aria-hidden': 'true' }, String(mastery.level)),
      el('span', { class: 'nameplate-text' },
        el('strong', {}, shortName(featured.name)),
        el('span', { class: 'commander-meta' }, ...pips(featured.colors), el('span', { class: 'style-name' }, featured.plan.name)))),
    el('div', { class: 'stage-figure', 'data-showcase': '', 'aria-hidden': 'true', onClick: () => { if (arena?.cheerShowcase?.()) sound.play('merge'); } }),
    el('button', { type: 'button', class: 'feature-step prev', 'aria-label': 'Previous commander', onClick: () => featureCommander(-1) }, icon('play')),
    el('button', { type: 'button', class: 'feature-step next', 'aria-label': 'Next commander', onClick: () => featureCommander(1) }, icon('play')),
    el('div', { class: 'carousel-dots', 'aria-hidden': 'true' }, ...COMMANDERS.map((_, i) => el('i', { class: i === at ? 'on' : '' }))));
  // Play: one big button, practice beside it; a run in progress shows its path.
  const actions = [];
  if (runInProgress()) {
    const runner = commanderById(state.commander);
    actions.push(el('ol', { class: 'run-path', 'aria-label': 'Expedition path, round ' + state.round + ' of ' + BOSS_ROUND },
      ...Array.from({ length: BOSS_ROUND }, (_, i) => {
        const round = i + 1, result = roundHistory()[i];
        return el('li', { class: [round < state.round ? 'done' : round === state.round ? 'now' : '', result || '', round === BOSS_ROUND ? 'boss' : ''].join(' ').trim() },
          round === BOSS_ROUND ? icon('skull') : el('b', { 'aria-hidden': 'true' }, String(round)),
          el('span', { class: 'sr-only' }, 'Round ' + round + (result ? ', ' + result : round === state.round ? ', next' : '')));
      })));
    actions.push(el('button', { type: 'button', class: 'play-big', onClick: () => showScreen('game') },
      el('span', { class: 'play-icon', 'aria-hidden': 'true' }, icon('swords')),
      el('span', { class: 'play-text' },
        el('b', {}, 'Continue · Round ' + state.round + (practice() ? ' (practice)' : '')),
        el('small', {}, shortName(runner.name) + ' · ' + state.health + ' life · ' + (state.record?.wins || 0) + '–' + (state.record?.losses || 0)))));
  } else {
    actions.push(el('button', { type: 'button', class: 'play-big', onClick: () => openPick('expedition') },
      el('span', { class: 'play-icon', 'aria-hidden': 'true' }, icon('swords')),
      el('span', { class: 'play-text' }, el('b', {}, 'Play expedition'), el('small', {}, 'as ' + shortName(featured.name) + ' · 8 fights'))));
  }
  actions.push(el('div', { class: 'play-row' },
    el('button', { type: 'button', class: 'play-side practice', onClick: () => openPick('practice') }, gem('leaf'), el('span', {}, el('b', {}, 'Practice'), el('small', {}, 'Easier AI · no rewards'))),
    runInProgress() ? el('button', { type: 'button', class: 'play-side fresh', onClick: () => openPick('expedition') }, gem('play'), el('span', {}, el('b', {}, 'New expedition'), el('small', {}, 'Abandon this run'))) : null));
  fill($('#home-actions'), ...actions);
  // Right rail: the Planar Gate and the next achievement.
  const ready = profile.shards >= GATE.cost;
  const goal = ACHIEVEMENTS.find(entry => !profile.achievements[entry.id]);
  fill($('#home-rail-right'),
    el('button', { type: 'button', class: 'rail-card gate-card' + (ready ? ' ready' : ''), onClick: () => openGate() },
      el('div', { class: 'rail-head' }, gem('gate', 'violet'), el('b', {}, 'Planar Gate'),
        el('span', { class: 'gate-count' }, String(profile.shards), el('small', {}, ' / ' + GATE.cost))),
      el('span', { class: 'gauge violet', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.min(100, pct(profile.shards, GATE.cost)) + '%' })),
      el('p', {}, ready ? 'Ready: open it for a cosmetic' : (GATE.cost - profile.shards) + ' more shards to open')),
    el('button', { type: 'button', class: 'rail-card goal-card', onClick: openAchievements },
      el('div', { class: 'rail-head' }, gem('star', 'gold'), el('b', {}, 'Achievements'), el('span', { class: 'gate-count' }, String(done), el('small', {}, ' / ' + ACHIEVEMENTS.length))),
      el('span', { class: 'gauge gold', 'aria-hidden': 'true' }, el('i', { style: 'width:' + pct(done, ACHIEVEMENTS.length) + '%' })),
      el('p', {}, goal ? el('b', {}, goal.name + ': ') : null, goal ? goal.text + ' +' + goal.shards + ' shards' : 'Every achievement earned')));
  const tab = (name, label, onClick, badge, tone = '') => el('button', { type: 'button', class: 'nav-tab ' + tone, onClick },
    gem(name, tone), el('span', { class: 'tab-label' }, label), badge === undefined ? null : el('span', { class: 'count' }, badge));
  fill($('#home-menu'),
    tab('crown', 'Commanders', () => openPick(null), undefined, 'gold'),
    tab('cards', 'Collection', openCollection, undefined, 'blue'),
    tab('ladder', 'Progression', openProgress, 'Lv ' + level.level, 'teal'),
    tab('wheel', 'Color guide', () => bondGuide(), undefined, 'rose'),
    tab('book', 'How to play', openHowTo, undefined, 'blue'));
}

// ----- commander screen -----
function openPick(mode) {
  pickMode = mode;
  // Continuing to commander select keeps the run's commander highlighted;
  // a new run starts from the commander featured on the home screen.
  if (mode === null && runInProgress()) pickId = state.commander;
  showScreen('pick');
}
function renderPick() {
  $('#pick-mode').textContent = pickMode === 'practice' ? 'Practice' : pickMode === 'expedition' ? 'Expedition · 8 fights' : 'Commanders';
  fill($('#commander-list'), ...COMMANDERS.map(commander => {
    return el('label', { class: 'commander-option' + (pickId === commander.id ? ' picked' : '') },
      el('input', { type: 'radio', name: 'commander', value: commander.id, checked: pickId === commander.id, onChange: () => { pickId = commander.id; sound.play('click'); renderPick(); syncArena();
        $('#commander-list input:checked')?.focus({ preventScroll: true });
        $('#commander-list input:checked')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } }),
      withFigureFallback(el('img', { src: commander.art, alt: '', loading: 'eager', draggable: 'false' }), commander),
      el('span', {},
        el('b', { class: 'commander-name' }, shortName(commander.name)),
        el('span', { class: 'commander-meta' }, ...pips(commander.colors), el('span', { class: 'style-name' }, commander.plan.name))));
  }));
  const chosen = commanderById(pickId);
  const guide = COMMANDER_GUIDE[pickId];
  const mastery = masteryLevel(profile.mastery[pickId] || 0);
  const names = ids => el('div', { class: 'chips' }, ...ids.map(id => el('span', {}, cardById(id).name)));
  fill($('#hero-label'), el('small', {}, chosen.plan.name), el('strong', {}, shortName(chosen.name)));
  $('#commander-detail').scrollTop = 0;
  fill($('#commander-detail'),
    el('h3', {}, chosen.name),
    el('p', { class: 'commander-meta' }, ...pips(chosen.colors), ' ' + guide.style + ' · ' + DIFFICULTY[guide.difficulty]),
    el('div', { class: 'mastery-line' }, 'Mastery ' + mastery.level, el('span', { class: 'bar' }, el('i', { style: 'width:' + (mastery.next ? pct(mastery.xp - mastery.prev, mastery.next - mastery.prev) : 100) + '%' }))),
    ...commanderInfo(chosen),
    el('div', { class: 'quick-guide' },
      el('h4', {}, 'Strengths'), el('p', {}, guide.strengths[0]),
      el('h4', {}, 'Weaknesses'), el('p', {}, guide.weaknesses[0])),
    el('h4', {}, 'Example team'), names(guide.team),
    el('details', { class: 'strategy' }, el('summary', {}, 'Strategy & recommendations'),
      el('p', {}, guide.tip), el('ul', { class: 'pros' }, ...guide.strengths.slice(1).map(text => el('li', {}, text))),
      el('ul', { class: 'cons' }, ...guide.weaknesses.slice(1).map(text => el('li', {}, text))),
      el('h4', {}, 'Recommended creatures'), names(guide.recommended),
      el('p', { class: 'credit' }, 'Art by ' + chosen.artist + ' via Scryfall. Original 3D figure.')));
  fill($('#arena-choice'), ...ARENAS.map(def => {
    const open = arenaOpen(profile, def.id);
    return el('button', {
      type: 'button', class: 'arena-option' + (currentArena() === def.id ? ' picked' : ''), role: 'radio', 'aria-checked': currentArena() === def.id ? 'true' : 'false', disabled: !open,
      title: open ? def.blurb : 'Unlocks at player level ' + ARENA_UNLOCKS[def.id] + ', or from the Planar Gate.',
      onClick: () => { saveProfile(equip(profile, { arena: def.id })); sceneKey = ''; render(); },
    }, def.name + ' ', el('small', {}, open ? def.place : '🔒 Lv ' + ARENA_UNLOCKS[def.id]));
  }));
  const start = $('#start-run');
  if (pickMode === null && runInProgress()) start.textContent = 'Back to the run';
  else fill(start, 'Start the run', el('small', {}, ' as ' + shortName(chosen.name)));
}
function startRun() {
  const mode = pickMode;
  if (mode === null && runInProgress()) { showScreen('game'); return; }
  const fresh = !state.commander && state.round === 1 && state.board.length === 0 && state.bench.length === 0;
  reportBalance(state);
  let next = fresh ? structuredClone(state) : restart(state, randomSeed(), mode || 'expedition');
  next.mode = mode === 'practice' ? 'practice' : 'expedition';
  next = dismissCoach(next);
  const chosen = chooseCommander(next, pickId);
  if (chosen.ok) next = chosen.state;
  persist(next);
  lastRewards = null;
  lastPlacement = null;
  selected = null;
  inspected = null;
  sought = '';
  showScreen('game');
  say(shortName(commanderById(state.commander).name) + (practice() ? ' leads a practice run.' : ' leads. Round 8 is the boss.'), 'good');
}
$('#start-run').addEventListener('click', startRun);
$('#pick-back').addEventListener('click', () => showScreen(runInProgress() ? 'game' : 'home'));

// ----- panels: collection, gate, progression, achievements, how to play -----
function openPanel(title, ...kids) {
  $('#panel-title').textContent = title;
  fill($('#panel-body'), ...kids);
  panelDialog.scrollTop = 0;
  if (!panelDialog.open) panelDialog.showModal();
}
$('#close-panel').addEventListener('click', () => panelDialog.close());
function openCollection() {
  const cards = [...UNITS].sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name));
  openPanel('Collection',
    el('p', { class: 'note' }, 'All ' + cards.length + ' creatures you can recruit. Roles describe how each one fights; the color bonuses and your commander do the rest. Card art via Scryfall; the 3D figures are original procedural models.'),
    el('div', { class: 'grid' }, ...cards.map(card => {
      const role = roleOf(card);
      return el('div', { class: 'tile', 'data-color': card.colors[0] || 'C' },
        el('span', { class: 'portrait' }, portrait(card, true)),
        el('b', {}, card.name), el('span', {}, ...pips(card.colors), ' ' + card.cost + ' mana · ' + role.icon + ' ' + role.name),
        el('span', { class: 'note' }, describeCard(card, 1).short), el('span', { class: 'credit' }, 'Art: ' + (ARTISTS[card.id] || 'see Scryfall')));
    })),
    el('h3', {}, 'Artifacts'),
    el('p', { class: 'note' }, 'Found only in the Artifact Cache after fights 2, 4 and 6, never in the shop. Hold up to ' + MAX_ARTIFACTS + ' per run.'),
    el('div', { class: 'grid' }, ...ARTIFACTS.map(artifact => el('div', { class: 'tile artifact-tile' },
      el('span', { class: 'portrait artifact-art' }, artifactArt(artifact)),
      el('b', {}, artifact.icon + ' ' + artifact.name), el('span', {}, isEquipment(artifact.id) ? 'Equipment' : 'Relic'),
      el('span', { class: 'note' }, artifact.text), el('span', { class: 'credit' }, 'Art: ' + artifact.artist)))));
}
function gateBody(result) {
  const total = Object.values(GATE.odds).reduce((sum, value) => sum + value, 0);
  return [
    el('p', {}, 'Open the gate with shards to find cosmetics: figure rims, titles and battlefields. ', el('b', {}, 'Shards are earned only by playing. There is nothing to buy.'), ' Cosmetics never change a fight.'),
    el('p', {}, el('b', {}, profile.shards + ' shards'), ' · one pull costs ' + GATE.cost + '.'),
    result ? el('div', { class: 'gate-result' }, el('span', { class: 'rarity-' + result.item.rarity }, result.item.rarity.toUpperCase()), el('b', {}, result.item.name),
      result.duplicate ? el('span', { class: 'note' }, 'You already own this: +' + result.refund + ' shards back.') : el('span', { class: 'note' }, 'Added to your collection.')) : null,
    el('div', { class: 'actions' }, el('button', { type: 'button', class: 'primary', disabled: profile.shards < GATE.cost, onClick: doPull }, 'Open the gate (' + GATE.cost + ' shards)')),
    el('h3', {}, 'Odds'),
    el('table', { class: 'odds' }, el('tr', {}, el('th', {}, 'Rarity'), el('th', {}, 'Chance'), el('th', {}, 'Items'), el('th', {}, 'Duplicate refund')),
      ...['common', 'rare', 'mythic'].map(rarity => el('tr', {}, el('td', { class: 'rarity-' + rarity }, rarity), el('td', {}, Math.round(GATE.odds[rarity] / total * 100) + '%'),
        el('td', {}, COSMETICS.filter(item => item.rarity === rarity).length + ' (each equally likely)'), el('td', {}, GATE.refund[rarity] + ' shards')))),
    el('p', { class: 'note' }, 'Every ' + GATE.pity + 'th pull in a row without a rare or better is a guaranteed rare. You are ' + (GATE.pity - profile.gate.sinceRare) + ' pulls from it. Pulls are seeded to your profile, so reloading the page does not change a result.'),
    el('h3', {}, 'Owned'),
    el('div', { class: 'grid' }, ...COSMETICS.map(item => {
      const owned = profile.cosmetics.owned.includes(item.id);
      const on = profile.cosmetics.rim === item.id || profile.cosmetics.title === item.id || (item.arena && profile.cosmetics.arena === item.arena);
      return el('div', { class: 'tile' + (owned ? '' : ' locked') + (on ? ' on' : '') }, el('b', { class: 'rarity-' + item.rarity }, item.name), el('span', { class: 'note' }, item.rarity + (owned ? ' · owned' : '')),
        owned ? el('button', { type: 'button', onClick: () => { saveProfile(equip(profile, item.kind === 'arena' ? { arena: item.arena } : { [item.kind]: on ? null : item.id })); sceneKey = ''; render(); openGate(); } }, on ? 'Unequip' : 'Use') : null);
    })),
  ];
}
function openGate(result) { openPanel('Planar Gate', ...gateBody(result)); }
function doPull() {
  const pulled = pullGate(profile);
  if (!pulled.ok) { say(pulled.error, 'error'); return; }
  saveProfile(pulled.profile);
  sound.play(pulled.item.rarity === 'common' ? 'buy' : 'reward');
  openGate(pulled);
}
function openProgress() {
  const level = playerLevel(profile.xp);
  const leaders = el('ol', { class: 'leader-list' }, el('li', {}, 'Loading…'));
  openPanel('Progression',
    el('div', {}, el('h3', {}, 'Player level ' + level.level), el('div', { class: 'bar-line', 'aria-hidden': 'true' }, el('i', { style: 'width:' + pct(level.xp - level.prev, level.next - level.prev) + '%' })),
      el('p', { class: 'note' }, (level.next - level.xp) + ' XP to level ' + (level.level + 1) + '. Battlefields unlock at levels ' + ARENA_UNLOCKS.innistrad + ' and ' + ARENA_UNLOCKS.zendikar + '.')),
    el('p', {}, profile.stats.runs + ' expeditions · ' + profile.stats.victories + ' victories · ' + profile.stats.wins + '/' + profile.stats.fights + ' fights won · best record ' + profile.stats.bestRecord + ' wins'),
    el('h3', {}, 'Commander mastery'),
    el('p', { class: 'note' }, 'Fights with a commander raise its mastery. ' + Object.entries(MASTERY_REWARDS).map(([at, text]) => 'Level ' + at + ': ' + text.charAt(0).toLowerCase() + text.slice(1) + '.').join(' ')),
    el('div', { class: 'grid' }, ...COMMANDERS.map(commander => {
      const mastery = masteryLevel(profile.mastery[commander.id] || 0);
      return el('div', { class: 'tile' }, el('b', {}, shortName(commander.name)), el('span', {}, 'Mastery ' + mastery.level),
        el('div', { class: 'bar-line' }, el('i', { style: 'width:' + (mastery.next ? pct(mastery.xp - mastery.prev, mastery.next - mastery.prev) : 100) + '%' })),
        el('span', { class: 'note' }, Object.keys(MASTERY_REWARDS).map(at => (mastery.level >= Number(at) ? '✓' : '○') + ' Lv ' + at).join('  ')));
    })),
    el('h3', {}, 'Title'),
    el('div', { class: 'chips' }, ...[null, ...profile.cosmetics.owned.filter(id => cosmeticById(id).kind === 'title'), ...titlesFromMastery(profile).map(entry => entry.id)].map(id => el('button', {
      type: 'button', class: 'tool' + (profile.cosmetics.title === id ? ' on' : ''), 'aria-pressed': profile.cosmetics.title === id ? 'true' : 'false',
      onClick: () => { saveProfile(equip(profile, { title: id })); openProgress(); },
    }, id === null ? 'No title' : id.startsWith('mastery:') ? titlesFromMastery(profile).find(entry => entry.id === id).name.replace('Title: ', '') : cosmeticById(id).name.replace('Title: ', '')))),
    el('h3', {}, 'Lab leaderboard (unranked)'),
    el('p', { class: 'note' }, 'A test board for this Lab only. Results are not verified and are not ranked; it does not connect to the main site.'),
    leaders);
  void fetchLeaderboard().then(data => {
    if (!data) fill(leaders, el('li', { class: 'note' }, 'Leaderboard unavailable. You can still play offline.'));
    else if (!data.rows?.length) fill(leaders, el('li', { class: 'note' }, 'No runs recorded yet.'));
    else fill(leaders, ...data.rows.slice(0, 10).map(row => el('li', {}, row.name + ' · round ' + row.bestRound + ' · ' + row.wins + ' wins')));
  });
}
function openAchievements() {
  openPanel('Achievements',
    el('div', { class: 'grid' }, ...ACHIEVEMENTS.map(entry => {
      const at = profile.achievements[entry.id];
      return el('div', { class: 'tile' + (at ? ' on' : ' locked') }, el('b', {}, (at ? '🏆 ' : '🔒 ') + entry.name), el('span', {}, entry.text), el('span', { class: 'note' }, '+' + entry.shards + ' shards'));
    })));
}
function openHowTo() {
  openPanel('How to play',
    el('ol', {}, ...HOW_TO.map(step => el('li', {}, el('b', {}, step.title + '. '), step.text))),
    el('h3', {}, 'Roles'),
    el('div', { class: 'grid' }, ...['tank', 'fighter', 'assassin', 'flier', 'mage', 'support', 'healer', 'disruptor'].map(id => {
      const card = UNITS.find(unit => roleOf(unit).id === id);
      const role = roleOf(card);
      return el('div', { class: 'tile' }, el('b', {}, role.icon + ' ' + role.name), el('span', {}, role.text));
    })),
    el('h3', {}, 'Color bonuses'),
    el('p', {}, 'Each star adds one pip to each color on its creature. Two stars activate one bond for the exact colors on your field.'),
    el('button', { type: 'button', onClick: () => bondGuide() }, 'Explore color bonds'),
    el('div', { class: 'grid' }, ...Object.entries(TRAIT_TABLE).map(([color, table]) => el('div', { class: 'tile' }, el('b', {}, el('i', { class: 'pip pip-' + color }, color), ' ' + table.name),
      el('span', {}, table.thresholds.map(row => row.count + ': ' + row.label).join(' · '))))),
    el('div', { class: 'actions' }, el('button', { type: 'button', onClick: () => { panelDialog.close(); restartTutorial(); } }, 'Replay the tutorial')));
}

// ----- tutorial -----
const TUTORIAL = [
  { id: 'buy', title: 'Recruit a creature', text: 'Tap a shop card to buy it. Look for a matching pair. Three copies merge automatically.', target: '#shop', done: () => state.bench.length + state.board.length > 0 || state.round > 1 },
  { id: 'place', title: 'Place it on the field', text: 'Tap your recruit, then a tile on the left. Or use Fill board.', target: '.bench-row', done: () => state.board.length > 0 || state.round > 1 },
  { id: 'fight', title: 'Fight!', text: 'Field two stars to unlock a color bond. Press Fight when ready.', target: '#fight-box .primary', done: () => playing || state.phase !== 'shop' || state.round > 1 },
  { id: 'watch', title: 'Your commander casts spells', text: 'Each commander’s meter fills during battle. When it is full, the spell fires.', target: null, done: () => !playing },
  { id: 'results', title: 'Read the result', text: 'The MVP and tips come from this fight. Press Next round to continue.', target: '.results-card', done: () => state.round > 1 && state.phase === 'shop' },
  { id: 'merge', title: 'Merge for power', text: 'Three copies make a 2★. Tap your color bond to explore combinations. Defeat the boss in round 8.', target: null, manual: true, done: () => tutorialAck.has('merge') },
];
let tutorialFocus = null;
function renderTutorial() {
  const node = $('#tutorial');
  if (tutorialFocus) { tutorialFocus.classList.remove('tut-focus'); tutorialFocus = null; }
  const active = profile.tutorial === 'new' && screen === 'game' && !!state.commander;
  const index = active ? TUTORIAL.findIndex(step => !step.done()) : -1;
  document.body.classList.toggle('tutorial-on', index >= 0);
  if (index < 0) {
    node.hidden = true;
    if (active) saveProfile(setTutorial(profile, 'done'));
    return;
  }
  const step = TUTORIAL[index];
  $('#tutorial-step').textContent = 'Tutorial ' + (index + 1) + ' of ' + TUTORIAL.length;
  $('#tutorial-title').textContent = step.title;
  $('#tutorial-text').textContent = step.text;
  $('#tutorial-next').hidden = !step.manual;
  node.hidden = false;
  if (step.target) {
    tutorialFocus = document.querySelector(step.target);
    tutorialFocus?.classList.add('tut-focus');
  }
}
$('#tutorial-next').addEventListener('click', () => { tutorialAck.add('merge'); render(); });
$('#tutorial-skip').addEventListener('click', () => { saveProfile(setTutorial(profile, 'skipped')); render(); });
function restartTutorial() {
  tutorialAck = new Set();
  saveProfile(setTutorial(profile, 'new'));
  render();
}

// ----- music -----
function updateMusic() {
  let track = 'menu';
  if (screen === 'game') track = state.round >= BOSS_ROUND && (playing || state.phase === 'shop') ? 'boss' : arenaById(currentArena()).music;
  sound.music(track);
}

// ----- settings and global controls -----
function openSettings() {
  settings.querySelector('[name=sound]').checked = state.settings.sound;
  settings.querySelector('[name=motion]').checked = state.settings.motion;
  settings.querySelector('[name=volume]').value = String(state.settings.volume ?? 70);
  settings.querySelector('[name=music]').value = String(state.settings.music ?? 45);
  settings.querySelector('[name=quality]').value = graphics();
  settings.querySelector('[name=effects]').value = state.settings.effects || 'full';
  settings.querySelector('[name=speed]').value = String(state.settings.speed || 1);
  settings.showModal();
}
$('#open-settings').replaceChildren(icon('gear'));
$('#open-home').replaceChildren(icon('home'));
$('#open-settings').addEventListener('click', openSettings);
$('#open-home').addEventListener('click', () => { if (playing) arena?.skip(); showScreen('home'); });
settings.querySelector('[name=sound]').addEventListener('change', event => {
  persist(updateSettings(state, { sound: event.target.checked }));
  applyAudioSettings();
  updateMusic();
});
settings.querySelector('[name=motion]').addEventListener('change', event => {
  persist(updateSettings(state, { motion: event.target.checked }));
  render();
});
settings.querySelector('[name=volume]').addEventListener('input', event => {
  persist(updateSettings(state, { volume: Number(event.target.value) }));
  applyAudioSettings();
});
settings.querySelector('[name=music]').addEventListener('input', event => {
  persist(updateSettings(state, { music: Number(event.target.value) }));
  sound.setMusicVolume(state.settings.music / 100);
});
settings.querySelector('[name=effects]').addEventListener('change', event => {
  persist(updateSettings(state, { effects: event.target.value === 'low' ? 'low' : 'full' }));
});
settings.querySelector('[name=speed]').addEventListener('change', event => {
  persist(updateSettings(state, { speed: Math.min(3, Math.max(1, Number(event.target.value) || 1)) }));
});
settings.querySelector('[name=quality]').addEventListener('change', async event => {
  persist(updateSettings(state, { quality: event.target.value === 'low' ? 'low' : 'high' }));
  if (playing) arena?.skip();
  arena?.dispose();
  arena = null;
  sceneKey = '';
  bandKey = '';
  await createArena();
  render();
});
settings.querySelector('#new-run').addEventListener('click', () => { settings.close(); openPick(state.mode || 'expedition'); });
settings.querySelector('#replay-tutorial').addEventListener('click', () => { settings.close(); if (screen !== 'game') showScreen('game'); restartTutorial(); });
settings.querySelector('#save-name').addEventListener('click', async () => {
  const name = settings.querySelector('[name=display-name]').value;
  const saved = await saveDisplayName(name);
  say(saved?.name ? 'Name saved as ' + saved.name + '.' : 'That name was not saved.');
});
settings.querySelector('#close-settings').addEventListener('click', () => settings.close());
settings.querySelector('#shortcut-list')?.replaceChildren(...SHORTCUTS.map(entry => el('li', {}, el('kbd', {}, entry.label), ' ' + entry.text)));

const rotateGate = $('#rotate-gate');
const coarseQuery = window.matchMedia('(pointer: coarse)');
const portraitQuery = window.matchMedia('(orientation: portrait)');
function applyRotateGate() {
  // Menus work held upright; the battlefield needs the phone sideways.
  const upright = screen === 'game' && needsTurn({
    coarse: coarseQuery.matches || navigator.maxTouchPoints > 0 || 'ontouchstart' in window,
    orientationType: window.screen.orientation?.type,
    portraitMedia: portraitQuery.matches,
    shortSide: Math.min(window.screen.width, window.screen.height),
  });
  rotateGate.hidden = !upright;
  document.body.classList.toggle('rotate-needed', upright);
  for (const node of document.querySelectorAll('body > .skip-link, body > main, body > .screen')) node.inert = upright;
}
// A Cache that waited for the phone to turn opens once it has.
function onTurn() { applyRotateGate(); maybeOpenCache(); }
for (const query of [coarseQuery, portraitQuery]) query.addEventListener('change', onTurn);
window.screen.orientation?.addEventListener?.('change', onTurn);
window.addEventListener('resize', () => { onTurn(); bandKey = ''; refreshBand(); if (!arena) placeCells(); });
applyRotateGate();
window.addEventListener('pointerdown', () => sound.unlock(), { once: true });
// A phone that sleeps or switches apps keeps the run: it is saved after every
// action. Music pauses while the page is hidden.
document.addEventListener('visibilitychange', () => { if (document.hidden) sound.music(null); else { updateMusic(); updates.check(); } });

// ----- new deploys -----
// build.json changes with every deploy (tools/build-stamp.mjs). An open page
// checks it every few minutes and when it comes back to the foreground, and
// asks the player to reload once a different build is live. It never
// interrupts a fight: the banner waits until the fight has played out.
const updates = makeUpdateWatcher({ url: new URL('../build.json', import.meta.url).href, onUpdate: stamp => { updateReady = stamp; renderUpdate(); } });
$('#update-reload').addEventListener('click', () => { persist(state); location.reload(); });
$('#update-later').addEventListener('click', () => { updateDismissed = updateReady?.build || null; renderUpdate(); });
updates.check({ force: true });
setInterval(() => updates.check(), 5 * 60 * 1000);
addEventListener('online', () => updates.check());
window.addEventListener('keydown', event => {
  // On the home screen the arrow keys browse the featured commander, unless
  // focus is in a control that uses them.
  if (screen === 'home' && !document.querySelector('dialog[open]') && (event.key === 'ArrowLeft' || event.key === 'ArrowRight') &&
    !event.altKey && !event.ctrlKey && !event.metaKey && !event.target?.closest?.('input, select, textarea')) {
    event.preventDefault();
    featureCommander(event.key === 'ArrowLeft' ? -1 : 1);
    return;
  }
  if (document.querySelector('dialog[open]') || !rotateGate.hidden || screen !== 'game') return;
  const action = shortcutFor(event);
  if (!action) return;
  if (action === 'fight' && event.target?.closest?.('button, a, [role=button]')) return;
  event.preventDefault();
  sound.unlock();
  if (action === 'reroll') doReroll();
  else if (action === 'level') doLevel();
  else if (action === 'lock') doLock();
  else if (action === 'clear') { if (selected || inspected || gearPicked) { selected = null; inspected = null; gearPicked = null; render(); } }
  else if (action === 'sell') {
    if (state.phase === 'shop' && selected && !playing) { if (act(() => sell(state, selected))) sound.play('sell'); }
    else say('Select one of your creatures to sell it.');
  } else if (action === 'fight') {
    if (playing) skipFight();
    else if (state.phase === 'shop') onFight();
    else if (state.phase === 'resolve') goNext();
  }
});
window.addEventListener('pagehide', () => {
  if (state.mode === 'practice' || !state?.ledger || state.ledger.reported || !runHasProgress(state)) return;
  state.ledger.reported = true;
  try { writeSave(browserStorage, state); } catch { /* the page is going away */ }
  sendBalance(payloadFromRun(state), { beacon: true });
});

installDrag(main, {
  state: () => (playing || screen !== 'game' ? { ...state, phase: 'fight' } : state),
  sound(key) { sound.play(key); },
  ghostFor(source) {
    if (source.kind === 'gear') {
      const artifact = artifactById(source.id);
      return el('div', { class: 'ghost-gear' }, el('span', { class: 'rack-icon' }, artifact.icon), el('b', {}, artifact.name));
    }
    const card = cardById(source.cardId);
    const unit = source.kind === 'unit' ? findUnit(source.id) : null;
    return el('div', { class: 'ghost-card', 'data-color': card.colors[0] || 'C' }, portrait(card, false), el('span', { class: 'cell-name' }, card.name),
      el('span', { class: 'cell-star' }, stars(unit?.star || 1)));
  },
  picked(source) {
    if (source.kind === 'gear') { gearPicked = null; document.body.classList.add('equipping'); return; }
    if (source.kind === 'unit') selected = null;
    arena?.setView({ targets: true });
    document.body.classList.add('placing');
  },
  hover(zone) {
    arena?.setView({ hover: zone ? fieldCell('A', zone.col, zone.row).x + ':' + fieldCell('A', zone.col, zone.row).y : null, targets: !!zone || document.body.classList.contains('dragging') });
    if (!zone && !document.body.classList.contains('dragging')) { document.body.classList.remove('placing', 'equipping'); arena?.setView({ targets: !!selected }); }
  },
  nearestCell(x, y) {
    let best = null;
    for (const node of cellsLayer.querySelectorAll('[data-cell]')) {
      const rect = node.getBoundingClientRect();
      const dx = Math.max(rect.left - x, 0, x - rect.right);
      const dy = Math.max(rect.top - y, 0, y - rect.bottom);
      const distance = Math.hypot(dx, dy);
      if (distance < 36 && (!best || distance < best.distance)) {
        const [col, row] = node.dataset.cell.split(':').map(Number);
        best = { col, row, node, distance };
      }
    }
    return best;
  },
  drop({ action, source, zone }) {
    document.body.classList.remove('placing', 'equipping');
    if (action === 'equip') {
      if (commit(equipGear(state, source.id, zone.unitId))) equipped(source.id, zone.unitId);
      return;
    }
    if (action === 'buy' || action === 'buy-place') {
      let result = buy(state, source.index);
      if (!result.ok) { say(result.error, 'error'); return; }
      if (action === 'buy-place') {
        const previousIds = new Set([...state.bench, ...state.board].map(unit => unit.instanceId));
        const created = [...result.state.bench, ...result.state.board].filter(unit => !previousIds.has(unit.instanceId));
        const id = created.at(-1)?.instanceId;
        if (id) {
          const placed = place(result.state, id, zone.col, zone.row);
          if (!placed.ok) { say(placed.error, 'error'); return; }
          result = { ...placed, notice: result.notice };
        }
      }
      if (commit(result)) sound.play('buy');
      return;
    }
    const change = action === 'sell' ? sell(state, source.id) : action === 'recall' ? recall(state, source.id) : place(state, source.id, zone.col, zone.row);
    if (commit(change) && action === 'sell') sound.play('sell');
  },
});

// First load: a run in progress opens straight onto the field; otherwise the home screen.
// A first-time player goes straight to commander select: the quickest way into
// a first fight. A finished run returns to the home screen.
screen = runInProgress() ? 'game' : !state.commander && profile.stats.fights === 0 ? 'pick' : 'home';
if (screen === 'pick') pickMode = 'expedition';
if (!state.commander && profile.tutorial === 'new' && profile.stats.fights === 0) pickId = 'edgar-markov';
else if (commanderById(state.commander)) pickId = state.commander;
applyRotateGate();
render();
// The 3D view frames the field after the first layout settles.
requestAnimationFrame(() => { bandKey = ''; refreshBand(); placeCells(); });
window.__manaLegends = { checkForUpdate: () => updates.check({ force: true }), stats: () => arena?.stats?.() || null, get state() { return state; }, get profile() { return profile; } };
