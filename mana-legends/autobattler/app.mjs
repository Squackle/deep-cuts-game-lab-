import { ARTISTS } from './artists.mjs';
import { payloadFromRun, runHasProgress } from './balance.mjs';
import { cardSentence, describeCard } from './cardtext.mjs';
import { COMMANDERS, VAMPIRE_TOKEN, commanderById, commanderFit, planStatus } from './commanders.mjs';
import { installDrag } from './drag.mjs';
import { applyOpponent, buy, buyXp, chooseCommander, fight, incomePreview, nextRound, place, recall, reroll, restart, sell, toBoard, toggleLock } from './economy.mjs';
import { ECONOMY, MAX_LEVEL, baseStats, capFor, cardById, intent, rowName, sellValue, xpProgress } from './roster.mjs';
import { dismissCoach, openSave, updateSettings, writeSave } from './save.mjs';
import { fetchLeaderboard, fetchOpponent, postSnapshot, saveDisplayName, sendBalance, submitResult } from './remote.mjs';
import { fieldCell } from './simulate.mjs';
import { makeSound } from './sound.mjs';
import { activeTraits, applyBonus, bonusFrom } from './traits.mjs';
import { SHORTCUTS, boardCount, damageReport, mergeHint, needsTurn, shortcutFor, traitGoal } from './view.mjs';

const sound = makeSound();
const main = document.querySelector('#main');
const toast = document.querySelector('#toast');
const coach = document.querySelector('#coach');
const settings = document.querySelector('#settings');
const ladder = document.querySelector('#leaderboard');
const canvas = document.querySelector('#arena');
const wrap = document.querySelector('#arena-wrap');
const cellsLayer = document.querySelector('#cells');
const benchNode = document.querySelector('#bench');
const panel = document.querySelector('#panel');
const bannerNode = document.querySelector('#banner');
let state = openSave(localStorage);
let selected = null;
// An enemy creature or a commander being looked at during the shop. Display only.
let inspected = null;
let playing = false;
let sought = '';
let seekTries = 0;
let seekTimer = 0;
let bannerTimer = 0;
let pick = COMMANDERS[0].id;
let liveLog = [];
sound.setVolume((state.settings.volume ?? 70) / 100);
sound.setEnabled(state.settings.sound);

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

function motionOn() {
  return state.settings.motion && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// The 3D arena. If WebGL cannot start, the field is drawn as a flat grid of cards.
let arena = null;
try {
  const { makeArena } = await import('../arena/stage.mjs');
  arena = makeArena(canvas, { motion: motionOn, quality: () => state.settings.quality || 'high', onLayout: placeCells });
} catch (error) {
  console.warn('Mana Legends: 3D arena unavailable', error);
  arena = null;
}
wrap.classList.toggle('flat', !arena);

let toastTimer = 0;
function say(message, tone = 'info') {
  clearTimeout(toastTimer);
  toast.textContent = message || '';
  toast.dataset.tone = tone;
  toast.classList.toggle('show', !!message);
  if (message) toastTimer = setTimeout(() => toast.classList.remove('show'), tone === 'error' ? 3200 : 2400);
}

function persist(next) {
  state = next;
  writeSave(localStorage, state);
}

function shownStats(card, star, units) {
  return applyBonus(baseStats(card, star), bonusFrom(activeTraits(units)), card);
}

function portrait(card, lazy) {
  const image = el('img', { alt: '', src: card.art, decoding: 'async', loading: lazy ? 'lazy' : 'eager', draggable: 'false' });
  image.addEventListener('error', () => {
    image.parentElement?.classList.add('no-art');
    image.remove();
  });
  return image;
}

const stars = star => '★'.repeat(star);
const plural = star => star + (star > 1 ? ' stars' : ' star');
const pct = (value, max) => Math.max(0, Math.min(100, Math.round(value / Math.max(1, max) * 100)));

function findUnit(id) {
  return state.board.find(unit => unit.instanceId === id) || state.bench.find(unit => unit.instanceId === id);
}

// A small "2/3" badge on a creature when one more copy would merge it.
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
    id: commander.id, name: commander.name, typeLine: commander.typeLine, colors: commander.colors, cost: 6, toughness: 6,
    keywords: commander.id === 'atraxa' ? ['flying', 'vigilance', 'deathtouch', 'lifelink'] : /Dragon/.test(commander.typeLine) ? ['flying'] : [],
    legendary: true,
  };
}

function commanderScene() {
  const list = [];
  for (const [side, id] of [['A', state.commander], ['B', state.opponent?.commander]]) {
    const card = commanderCard(id);
    if (card) list.push({ key: side + ':' + side + '-commander', card, commander: true, side, x: 1.5, y: side === 'A' ? -1.35 : 8.35, hp: 1, maxHp: 1, star: 1 });
  }
  return list;
}

function cardFor(unit) {
  return unit.cardId === VAMPIRE_TOKEN.id ? VAMPIRE_TOKEN : cardById(unit.cardId);
}

function shopScene() {
  const units = [];
  for (const [side, list] of [['A', state.board], ['B', state.opponent?.units || []]]) {
    for (const unit of list) {
      const card = cardById(unit.cardId);
      const stats = shownStats(card, unit.star, list);
      const cell = fieldCell(side, unit.col, unit.row);
      units.push({ key: side + ':' + unit.instanceId, instanceId: unit.instanceId, card, star: unit.star, side, x: cell.x, y: cell.y, hp: stats.hp, maxHp: stats.hp, shield: stats.shield });
    }
  }
  return units;
}

// After a fight (or a reload during one) the field shows who is left standing.
function resultScene(result) {
  const units = [];
  for (const side of ['A', 'B']) {
    for (const unit of result.survivorUnits?.[side] || []) {
      const opening = result.opening?.find(entry => entry.side === side && entry.instanceId === unit.instanceId);
      units.push({ key: side + ':' + unit.instanceId, instanceId: unit.instanceId, card: cardFor(unit), star: unit.star || 1, side,
        x: unit.x ?? opening?.x ?? 0, y: unit.y ?? opening?.y ?? 0, hp: unit.hp, maxHp: unit.maxHp || opening?.hp || unit.hp, token: opening?.token });
    }
  }
  return units;
}

let sceneKey = '';
function syncArena() {
  if (!arena || playing) return;
  const shop = state.phase === 'shop';
  const units = shop ? shopScene() : state.lastResult ? resultScene(state.lastResult) : shopScene();
  const key = JSON.stringify([shop, units.map(unit => [unit.key, unit.card.id, unit.star, unit.x, unit.y, unit.hp, unit.maxHp]), state.commander, state.opponent?.commander]);
  const selectedKey = selected && state.board.some(unit => unit.instanceId === selected) ? 'A:' + selected : inspected?.startsWith('B:') ? inspected : null;
  arena.setView({ shop, selected: selectedKey, targets: shop && !!selected, hover: null });
  if (key === sceneKey) return;
  sceneKey = key;
  arena.setScene({ units, commanders: commanderScene(), shop, pop: true });
}

// ----- cells over the field (tap targets, drop targets and screen reader buttons) -----
function unitLabel(unit, side) {
  const card = cardById(unit.cardId);
  return (side === 'B' ? 'Enemy ' : '') + card.name + ', ' + plural(unit.star) + ', ' + rowName(unit.row) + ' column ' + (unit.col + 1) + '. ' + intent(card).label;
}

function renderCells() {
  const nodes = [];
  const shop = state.phase === 'shop' && !playing;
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
            type: 'button', class: 'cell filled' + (selected === unit.instanceId ? ' selected' : ''), 'data-cell': col + ':' + row,
            'data-field': cell.x + ':' + cell.y, 'data-drag': 'unit:' + unit.instanceId, 'data-color': card.colors[0] || 'C',
            'aria-label': unitLabel(unit, 'A'), 'aria-pressed': selected === unit.instanceId ? 'true' : 'false',
            onClick: () => tapBoardUnit(unit, col, row),
          }, arena ? null : portrait(card, true), el('span', { class: 'cell-name' }, card.name), el('span', { class: 'cell-star', 'aria-hidden': 'true' }, stars(unit.star)),
          hint ? el('span', { class: 'merge-badge pair', 'aria-hidden': 'true' }, hint.text) : null));
        } else {
          nodes.push(el('button', {
            type: 'button', class: 'cell empty' + (selected ? ' target' : ''), 'data-cell': col + ':' + row, 'data-field': cell.x + ':' + cell.y,
            'aria-label': selected ? 'Place on ' + where : 'Empty ' + where,
            onClick: () => { if (selected) act(() => place(state, selected, col, row)); },
          }, el('span', { class: 'empty-mark', 'aria-hidden': 'true' }, selected ? '+' : '')));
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
  fill(cellsLayer, ...nodes);
  cellsLayer.hidden = !shop;
  placeCells();
}

function placeCells() {
  if (!arena) {
    for (const node of cellsLayer.children) {
      const [x, y] = node.dataset.field.split(':').map(Number);
      node.style.gridColumn = String(x + 1);
      node.style.gridRow = String(8 - y);
    }
    return;
  }
  document.querySelector('#arena-wrap')?.classList.toggle('side-view', arena.sideView);
  for (const node of cellsLayer.children) {
    const [x, y] = node.dataset.field.split(':').map(Number);
    const rect = arena.cellRect(x, y);
    Object.assign(node.style, { left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px' });
  }
}

function tapBoardUnit(unit, col, row) {
  if (selected && selected !== unit.instanceId) {
    act(() => place(state, selected, col, row));
    return;
  }
  selected = selected === unit.instanceId ? null : unit.instanceId;
  inspected = null;
  render();
}

// ----- bench -----
function renderBench() {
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
    slots.push(el('button', {
      type: 'button', class: 'bench-slot unit c-' + card.colors.join('') + (pressed ? ' selected' : ''), 'data-drag': state.phase === 'shop' ? 'unit:' + unit.instanceId : null,
      'data-color': card.colors[0] || 'C', 'aria-pressed': pressed ? 'true' : 'false',
      'aria-label': 'Bench ' + (index + 1) + ': ' + card.name + ', ' + plural(unit.star) + '. ' + intent(card).label,
      disabled: state.phase !== 'shop' || playing,
      onClick: () => { selected = pressed ? null : unit.instanceId; inspected = null; render(); },
    }, portrait(card, true), el('span', { class: 'cell-name' }, card.name), el('span', { class: 'cell-star', 'aria-hidden': 'true' }, stars(unit.star)),
    hint ? el('span', { class: 'merge-badge pair', 'aria-hidden': 'true' }, hint.text) : null));
  }
  fill(benchNode, el('p', { class: 'bench-count', 'aria-label': state.bench.length + ' of ' + ECONOMY.benchSize + ' bench slots used' }, 'Bench ', el('b', {}, state.bench.length + '/' + ECONOMY.benchSize)), ...slots);
}

// ----- panel: shop, info, fight controls, results -----
function interestNote() {
  const pay = incomePreview(state, false);
  if (!pay.interest) {
    const short = ECONOMY.interestStep - (state.mana % ECONOMY.interestStep);
    return el('span', { class: 'interest', title: 'Bank ' + ECONOMY.interestStep + ' mana for +1 next round' }, short + ' to interest');
  }
  return el('span', { class: 'interest on', title: '+1 mana next round for every ' + ECONOMY.interestStep + ' you hold, up to ' + ECONOMY.interestMax }, '+' + pay.interest + ' interest');
}

function levelButton() {
  const progress = xpProgress(state.xp);
  if (!progress) return el('span', { class: 'level-max' }, 'Top level');
  const label = 'Level up for ' + ECONOMY.xpBuyCost + ' mana, ' + progress.have + ' of ' + progress.need + ' XP to level ' + (state.level + 1);
  return el('button', {
    type: 'button', class: 'tool level-up', 'aria-label': label, 'aria-keyshortcuts': 'F', title: 'Buy ' + ECONOMY.xpBuyAmount + ' XP (F)',
    disabled: state.mana < ECONOMY.xpBuyCost, onClick: doLevel,
  }, el('span', {}, 'Level ', el('b', {}, ECONOMY.xpBuyCost)), el('span', { class: 'xp-bar', 'aria-hidden': 'true' }, el('span', { style: 'width:' + pct(progress.have, progress.need) + '%' })));
}

function doReroll() { if (state.phase === 'shop' && !playing && act(() => reroll(state))) sound.play('reroll'); }
function doLevel() {
  if (state.phase !== 'shop' || playing) return;
  const before = state.level;
  if (act(() => buyXp(state)) && state.level > before) sound.play('merge');
}
function doLock() { if (state.phase === 'shop' && !playing) act(() => toggleLock(state)); }

// What the player owns and fields, for the commander's fit tags.
function fitContext() {
  const owned = [...state.board, ...state.bench].map(unit => unit.cardId);
  const colors = new Set(state.board.flatMap(unit => cardById(unit.cardId).colors));
  return { owned, colors };
}

function shopOffers() {
  const context = fitContext();
  return el('div', { class: 'shop', 'aria-label': 'Shop' }, ...state.shop.map((offer, index) => {
    if (!offer.cardId || offer.sold) return el('div', { class: 'offer-slot' }, el('div', { class: 'offer sold', 'aria-hidden': 'true' }, 'Sold'));
    const card = cardById(offer.cardId);
    const hint = mergeHint(state, card.id);
    const base = baseStats(card, 1);
    const text = describeCard(card, 1);
    const fit = commanderFit(state.commander, card, context);
    const buyButton = el('button', {
      type: 'button', class: 'offer c-' + card.colors.join('') + (hint ? ' hint-' + hint.kind : '') + (fit ? ' fits' : ''),
      'aria-label': 'Buy ' + card.name + ' for ' + card.cost + ' mana, shop ' + (index + 1) + (hint ? ', ' + hint.label : ''),
      'aria-description': 'Life ' + base.hp + ', attack ' + base.atk + '. ' + cardSentence(card, 1) + (fit ? ' Fits your commander: ' + fit + '.' : ''),
      title: card.name + ' — ' + cardSentence(card, 1),
      'data-drag': 'shop:' + index, 'data-color': card.colors[0] || 'C',
      disabled: state.mana < card.cost,
      onClick: () => { if (act(() => buy(state, index))) sound.play('buy'); },
    }, portrait(card, true),
    el('span', { class: 'cost-pip', 'aria-hidden': 'true' }, String(card.cost)),
    hint ? el('span', { class: 'merge-badge ' + hint.kind, 'aria-hidden': 'true' }, hint.text) : null,
    fit ? el('span', { class: 'fit-badge', 'aria-hidden': 'true' }, '✦', el('span', { class: 'fit-word' }, ' ' + fit)) : null,
    el('span', { class: 'offer-text', 'aria-hidden': 'true' }, text.short),
    el('span', { class: 'cell-name' }, card.name),
    el('span', { class: 'offer-stats', 'aria-hidden': 'true' }, '♥' + base.hp + ' ⚔' + base.atk + ' ' + intent(card).icon));
    const about = el('button', {
      type: 'button', class: 'offer-about', 'aria-label': 'What does ' + card.name + ' do?',
      onClick: () => { inspected = 'shop:' + index; selected = null; render(); },
    }, 'i');
    return el('div', { class: 'offer-slot' }, buyButton, about);
  }));
}

// Full rules for a card: role, then each ability and keyword on its own line.
function rulesBlock(card, star) {
  const info = describeCard(card, star);
  return el('div', { class: 'rules' },
    el('p', { class: 'rules-role' }, info.role),
    el('ul', { class: 'rules-lines' }, ...info.lines.map(line => el('li', {},
      line.name === 'Ability' || line.name === 'Vanilla' ? null : el('b', {}, line.name + '. '), line.text))));
}

function commanderInfo(commander) {
  return [
    el('p', { class: 'plan-line' }, el('b', {}, 'Plan: ' + commander.plan.name + '. '), commander.plan.text),
    el('p', {}, el('b', {}, commander.passive.name + '. '), commander.passive.text),
    el('p', {}, el('b', {}, commander.spell.name + '. '), commander.spell.text),
  ];
}

function infoCard() {
  if (state.phase !== 'shop' || playing) return null;
  if (inspected?.startsWith('commander:')) {
    const commander = commanderById(inspected.split(':')[1]);
    if (!commander) return null;
    return el('div', { class: 'info floating' },
      el('p', { class: 'info-name' }, el('b', {}, commander.name)),
      ...commanderInfo(commander),
      el('p', { class: 'credit' }, 'Art: ' + commander.artist + ' via Scryfall'),
      el('button', { type: 'button', class: 'tool', onClick: () => { inspected = null; render(); } }, 'Done'));
  }
  if (inspected?.startsWith('shop:')) {
    const index = Number(inspected.split(':')[1]);
    const offer = state.shop[index];
    if (!offer?.cardId || offer.sold) return null;
    const card = cardById(offer.cardId);
    const stats = shownStats(card, 1, []);
    const fit = commanderFit(state.commander, card, fitContext());
    return el('div', { class: 'info floating' },
      el('p', { class: 'info-name' }, el('b', {}, card.name), ' · ' + card.cost + ' mana'),
      statLine(stats, card),
      rulesBlock(card, 1),
      fit ? el('p', { class: 'fit-line' }, '✦ Fits ' + commanderById(state.commander).name.split(',')[0] + ': ' + fit) : null,
      el('div', { class: 'info-actions' },
        el('button', { type: 'button', class: 'tool primary-ish', disabled: state.mana < card.cost, onClick: () => { inspected = null; if (act(() => buy(state, index))) sound.play('buy'); } }, 'Buy for ' + card.cost + ' mana'),
        el('button', { type: 'button', class: 'tool', onClick: () => { inspected = null; render(); } }, 'Done')));
  }
  if (inspected?.startsWith('B:')) {
    const unit = state.opponent?.units?.find(entry => 'B:' + entry.instanceId === inspected);
    if (!unit) return null;
    const card = cardById(unit.cardId);
    const stats = shownStats(card, unit.star, state.opponent.units);
    return el('div', { class: 'info enemy floating' },
      el('p', { class: 'info-name' }, el('b', {}, 'Enemy ' + card.name + ' ' + stars(unit.star))),
      statLine(stats, card),
      rulesBlock(card, unit.star),
      el('button', { type: 'button', class: 'tool', onClick: () => { inspected = null; render(); } }, 'Done'));
  }
  const unit = selected && findUnit(selected);
  if (!unit) return null;
  const card = cardById(unit.cardId);
  const onBoard = state.board.some(entry => entry.instanceId === unit.instanceId);
  const stats = shownStats(card, unit.star, onBoard ? state.board : []);
  return el('div', { class: 'info' },
    el('p', { class: 'info-name' }, el('b', {}, card.name + ' ' + stars(unit.star))),
    statLine(stats, card),
    rulesBlock(card, unit.star),
    el('p', { class: 'credit' }, 'Art: ' + (ARTISTS[card.id] || 'Scryfall') + ' via Scryfall'),
    el('div', { class: 'info-actions' },
      el('button', { type: 'button', class: 'tool', 'aria-keyshortcuts': 'E', onClick: () => { if (act(() => sell(state, unit.instanceId))) sound.play('sell'); } }, 'Sell ' + card.name + ' for ' + sellValue(card, unit.star) + ' mana'),
      onBoard ? el('button', { type: 'button', class: 'tool', onClick: () => act(() => recall(state, unit.instanceId)) }, 'Move to bench') : null));
}

function statLine(stats) {
  return el('p', { class: 'stat-line' },
    el('span', {}, 'Life ' + stats.hp), el('span', {}, 'Attack ' + stats.atk), el('span', {}, 'Attacks every ' + stats.interval + ' beats'),
    stats.shield ? el('span', {}, 'Shield ' + stats.shield) : null);
}

function traitChips(units, label) {
  const shown = activeTraits(units).filter(trait => trait.count > 0);
  return el('ul', { class: 'traits', 'aria-label': label }, ...shown.map(trait => {
    const goal = traitGoal(trait);
    const progress = goal ? trait.count + '/' + goal.count : String(trait.count);
    return el('li', { class: (trait.tier ? 'on' : 'off') + ' tc-' + trait.color, title: goal ? 'Next at ' + goal.count + ': ' + goal.label : 'Top tier' },
      el('b', {}, trait.color), ' ' + progress + (trait.tier ? ' · ' + trait.label : ''));
  }));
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
  }, el('img', { src: commander.art, alt: '', loading: 'lazy', draggable: 'false' }),
  el('span', {}, el('b', {}, commander.name.split(',')[0]), el('small', {}, commander.plan.name + (status ? ' · ' + status : ''))));
}

function renderArenaChrome() {
  const enemyLabel = el('span', { class: 'board-label' }, state.opponentLabel || 'AI board');
  fill(document.querySelector('#arena-top'), enemyLabel, commanderChip(state.opponent?.commander, 'B'), traitChips(state.opponent?.units || [], 'Enemy traits'));
  const { used, cap } = boardCount(state);
  const count = el('span', { class: 'board-count' + (used >= cap ? ' full' : ''), 'aria-label': used + ' of ' + cap + ' creatures fielded' }, used + '/' + cap);
  fill(document.querySelector('#arena-bottom'), el('span', { class: 'board-label' }, 'Your board ', count), commanderChip(state.commander, 'A'), traitChips(state.board, 'Your traits'));
}

function damageSummary(result) {
  if (!result || playing) return null;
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
        : el('p', { class: 'empty-note' }, 'No damage dealt.'));
  };
  return el('section', { class: 'damage-summary', 'aria-label': 'Damage dealt' }, el('h2', {}, 'Damage dealt'),
    el('div', { class: 'dmg-cols' }, column('A', 'Yours'), column('B', 'Theirs')));
}

function logList() {
  const lines = playing ? liveLog : state.lastResult?.log || state.lastLog || ['Buy creatures, place them, and merge three copies. Then watch the boards fight.'];
  const list = el('ol', { class: 'combat-log', 'aria-label': 'Combat log' }, ...lines.map(line => el('li', {}, line)));
  return el('section', { class: 'combat-log-wrap' }, el('h2', {}, 'Combat log'), list);
}

function resultText(result) {
  if (state.phase === 'victory') return { tone: 'win', text: 'Victory! You cleared all eight boards.' };
  if (state.phase === 'defeat') return { tone: 'loss', text: 'Defeat. Your life total is 0.' };
  if (!result) return null;
  if (result.winner === 'A') return { tone: 'win', text: 'You win this fight.' };
  const enemies = result.survivors?.B ?? 0;
  const why = enemies ? ' ' + enemies + (enemies === 1 ? ' enemy' : ' enemies') + ' survived, plus ' + result.round + ' for the round.' : '';
  return { tone: 'loss', text: (result.winner === 'draw' ? 'A draw. ' : '') + 'You lose ' + result.healthLoss.A + ' life.' + why };
}

function renderPanel() {
  const speed = el('button', { type: 'button', class: 'tool', onClick: toggleSpeed }, 'Speed ' + (state.settings.speed || 1) + '×');
  if (playing) {
    fill(panel, el('div', { class: 'battle-bar' },
      el('h2', {}, 'Battle'), speed,
      el('button', { type: 'button', class: 'tool', 'aria-label': 'Skip to result', 'aria-keyshortcuts': 'Space', onClick: skipFight }, 'Skip')),
    logList());
    return;
  }
  if (state.phase !== 'shop') {
    const outcome = resultText(state.lastResult);
    const next = state.phase === 'resolve'
      ? el('button', { type: 'button', class: 'primary big', onClick: goNext }, 'Next round')
      : el('button', { type: 'button', class: 'primary big', onClick: newRun }, 'New run');
    fill(panel, 
      outcome ? el('p', { class: 'result ' + outcome.tone }, outcome.text) : null,
      el('div', { class: 'battle-bar' }, next, speed),
      damageSummary(state.lastResult), logList());
    return;
  }
  const empty = state.board.length === 0;
  fill(panel, 
    el('section', { class: 'shop-tray', 'data-drop': 'shop' },
      el('div', { class: 'tray-head' },
        el('h2', {}, 'Shop'),
        el('span', { class: 'tray-mana' }, el('b', {}, state.mana), ' mana · ', interestNote()),
        el('p', { class: 'sell-hint' }, 'Drop here to sell')),
      el('div', { class: 'tray-tools' },
        levelButton(),
        el('button', {
          type: 'button', class: 'tool lock' + (state.shopLocked ? ' on' : ''), 'aria-pressed': state.shopLocked ? 'true' : 'false',
          'aria-label': 'Lock shop for next round', 'aria-keyshortcuts': 'L', title: 'Keep these offers next round (L)', onClick: doLock,
        }, state.shopLocked ? 'Locked' : 'Lock'),
        el('button', {
          type: 'button', class: 'tool reroll', 'aria-label': 'Reroll shop for ' + ECONOMY.rerollCost + ' mana', 'aria-keyshortcuts': 'D', title: 'Reroll (D)',
          disabled: state.mana < ECONOMY.rerollCost, onClick: doReroll,
        }, el('span', {}, 'Reroll ', el('b', {}, ECONOMY.rerollCost)))),
      shopOffers()),
    infoCard(),
    el('div', { class: 'fight-bar' },
      el('button', { type: 'button', class: 'primary big', disabled: empty, 'aria-keyshortcuts': 'Space', onClick: onFight }, 'Fight'),
      speed),
    empty ? el('p', { class: 'fight-hint' }, 'Drag a creature from the bench onto a glowing tile.') : null);
}

function render() {
  const memo = document.activeElement && main.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') || document.activeElement.textContent : null;
  document.body.classList.toggle('no-motion', !motionOn());
  document.body.classList.toggle('shop-phase', state.phase === 'shop' && !playing);
  document.body.classList.toggle('battle', playing);
  document.querySelector('#hud-mana').textContent = state.mana + ' mana';
  document.querySelector('#hud-life').textContent = state.health + ' life';
  document.querySelector('#hud-round').textContent = 'Round ' + state.round;
  const progress = xpProgress(state.xp);
  document.querySelector('#hud-level').textContent = 'Level ' + state.level + (progress ? ' · ' + progress.have + '/' + progress.need + ' XP' : state.level >= MAX_LEVEL ? ' · max' : '');
  const outcome = !playing && state.phase !== 'shop' ? resultText(state.lastResult) : null;
  bannerNode.hidden = !outcome;
  bannerNode.textContent = outcome?.text || '';
  bannerNode.className = 'banner ' + (outcome?.tone || '');
  renderArenaChrome();
  renderBench();
  renderPanel();
  renderCells();
  syncArena();
  if (memo != null && !main.contains(document.activeElement)) {
    const match = [...main.querySelectorAll('button:not([disabled])')].find(node => (node.getAttribute('aria-label') || node.textContent) === memo);
    (match || main).focus({ preventScroll: true });
  }
  openCoachIfNeeded();
  seekOpponent();
}

function commit(result) {
  if (!result?.ok) { say(result?.error || '', 'error'); return false; }
  if (selected && !result.state.board.some(unit => unit.instanceId === selected) && !result.state.bench.some(unit => unit.instanceId === selected)) selected = null;
  const merged = /merges into/.test(result.notice || '');
  persist(result.state);
  say(result.notice || '', merged ? 'good' : 'info');
  render();
  if (merged) sound.play('merge');
  return true;
}

function act(change) {
  inspected = null;
  return commit(change());
}

function toggleSpeed() {
  const speed = (state.settings.speed || 1) >= 3 ? 1 : (state.settings.speed || 1) + 1;
  persist(updateSettings(state, { speed }));
  for (const node of panel.querySelectorAll('button')) if (node.textContent.startsWith('Speed')) node.textContent = 'Speed ' + speed + '×';
}

function flashRound(text) {
  const node = document.querySelector('#round-banner');
  node.textContent = text;
  node.hidden = false;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { node.hidden = true; }, 900);
}

// ----- fights -----
function onFight() {
  if (playing || state.phase !== 'shop') return;
  const result = fight(state);
  if (!result.ok) { say(result.error, 'error'); return; }
  selected = null;
  inspected = null;
  persist(result.state);
  const outcome = result.state;
  void reportFight(outcome);
  if (!arena || !motionOn()) {
    render();
    fightEndCue(outcome);
    return;
  }
  playing = true;
  liveLog = [];
  sceneKey = '';
  render();
  flashRound('ROUND ' + outcome.round);
  sound.play('reroll');
  arena.play(outcome.lastResult, {
    cardFor,
    commanders: commanderScene(),
    speed: () => state.settings.speed || 1,
    onEvent(event) {
      if (event.text) {
        liveLog.push(event.text);
        const list = panel.querySelector('.combat-log');
        if (list) { list.append(el('li', {}, event.text)); list.scrollTop = list.scrollHeight; }
      }
      if (event.kind === 'damage') sound.play('attack');
      else if (event.kind === 'death') sound.play('death');
      else if (event.kind === 'commander') sound.play('ability');
      else if (event.kind === 'heal') sound.play('heal');
    },
    onDone() {
      playing = false;
      sceneKey = 'after-fight';
      render();
      fightEndCue(state);
    },
  });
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
  act(() => nextRound(state));
}

function newRun() {
  reportBalance(state);
  if (playing) arena?.skip();
  playing = false;
  persist(restart(state, crypto.getRandomValues(new Uint32Array(1))[0] || 1));
  selected = null;
  inspected = null;
  sceneKey = '';
  render();
  say('A new run begins.');
}

function seekOpponent() {
  if (state.phase !== 'shop' || !state.commander) return;
  const key = state.runId + ':' + state.round + ':' + state.level;
  if (sought === key) return;
  sought = key;
  const { round, level, runId } = state;
  void fetchOpponent(round, level, runId).then(offer => {
    if (state.phase !== 'shop' || state.round !== round || state.runId !== runId || playing) return;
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
  const board = toBoard(saved.board, saved.round, saved.level, saved.commander);
  if (!await postSnapshot(board, saved.runId)) await postSnapshot(board, saved.runId);
  if (saved.match?.source === 'player' && saved.match.id) {
    if (!await submitResult(saved.match.id)) await submitResult(saved.match.id);
  }
  if (saved.phase === 'victory' || saved.phase === 'defeat') reportBalance(saved);
}

function reportBalance(saved) {
  if (!saved?.ledger || saved.ledger.reported || !runHasProgress(saved)) return;
  saved.ledger.reported = true;
  persist(saved);
  sendBalance(payloadFromRun(saved));
}

async function showLeaderboard() {
  const list = ladder.querySelector('#leader-list');
  fill(list, el('li', {}, 'Loading verified runs…'));
  ladder.showModal();
  const data = await fetchLeaderboard();
  if (!data) {
    fill(list, el('li', { class: 'empty-note' }, 'Leaderboard unavailable. You can still play offline.'));
    return;
  }
  if (!data.rows?.length) {
    fill(list, el('li', { class: 'empty-note' }, 'No verified runs yet.'));
    return;
  }
  fill(list, ...data.rows.map((row, index) => el('li', {}, (index + 1) + '. ' + row.name + ' · round ' + row.bestRound + ' · ' + row.wins + ' wins')));
}

// ----- commander choice (the start-of-run dialog) -----
function renderCommanderList() {
  const list = coach.querySelector('#commander-list');
  fill(list, ...COMMANDERS.map(commander => el('label', { class: 'commander-option' + (pick === commander.id ? ' picked' : '') },
    el('input', { type: 'radio', name: 'commander', value: commander.id, checked: pick === commander.id, onChange: () => { pick = commander.id; renderCommanderList(); } }),
    el('img', { src: commander.art, alt: '', loading: 'eager', draggable: 'false' }),
    el('span', { class: 'commander-text' },
      el('b', { class: 'commander-name' }, commander.name),
      el('span', { class: 'commander-colors', 'aria-label': 'Colors ' + commander.colors.join(' ') }, ...commander.colors.map(color => el('i', { class: 'pip pip-' + color }, color))),
      el('span', { class: 'commander-plan' }, el('em', {}, commander.plan.name + '. '), el('span', { class: 'plan-text' }, commander.plan.text))))));
  const chosen = commanderById(pick);
  fill(coach.querySelector('#commander-detail'), el('h3', {}, chosen.name), ...commanderInfo(chosen));
}

function openCoachIfNeeded() {
  if (state.commander || coach.open || state.phase !== 'shop') return;
  // On a short phone screen the steps start folded so the three commanders fit.
  coach.querySelector('#coach-how').open = !state.coachSeen && innerHeight > 520;
  renderCommanderList();
  coach.showModal();
}

coach.querySelector('#start-run').addEventListener('click', () => {
  let next = dismissCoach(state);
  const chosen = chooseCommander(next, pick);
  if (chosen.ok) next = chosen.state;
  persist(next);
  coach.close();
  sceneKey = '';
  render();
  const commander = commanderById(state.commander);
  if (commander) say(commander.name + ' leads your board.', 'good');
});
coach.addEventListener('cancel', event => { if (!state.commander) event.preventDefault(); });

// ----- settings and global controls -----
document.querySelector('#open-leaderboard').addEventListener('click', () => { void showLeaderboard(); });
ladder.querySelector('#close-leaderboard').addEventListener('click', () => ladder.close());
document.querySelector('#open-settings').addEventListener('click', () => {
  settings.querySelector('[name=sound]').checked = state.settings.sound;
  settings.querySelector('[name=motion]').checked = state.settings.motion;
  settings.querySelector('[name=volume]').value = String(state.settings.volume ?? 70);
  settings.querySelector('[name=quality]').value = state.settings.quality || 'high';
  settings.showModal();
});
settings.querySelector('[name=sound]').addEventListener('change', event => {
  persist(updateSettings(state, { sound: event.target.checked }));
  sound.setEnabled(state.settings.sound);
});
settings.querySelector('[name=motion]').addEventListener('change', event => {
  persist(updateSettings(state, { motion: event.target.checked }));
  render();
});
settings.querySelector('[name=volume]').addEventListener('input', event => {
  persist(updateSettings(state, { volume: Number(event.target.value) }));
  sound.setVolume(state.settings.volume / 100);
});
settings.querySelector('[name=quality]').addEventListener('change', event => {
  persist(updateSettings(state, { quality: event.target.value === 'low' ? 'low' : 'high' }));
  say('Graphics change on the next page load.');
});
settings.querySelector('#new-run').addEventListener('click', () => { settings.close(); newRun(); });
settings.querySelector('#save-name').addEventListener('click', async () => {
  const name = settings.querySelector('[name=display-name]').value;
  const saved = await saveDisplayName(name);
  say(saved?.name ? 'Name saved as ' + saved.name + '.' : 'That name was not saved.');
});
settings.querySelector('#close-settings').addEventListener('click', () => settings.close());
settings.querySelector('#shortcut-list')?.replaceChildren(...SHORTCUTS.map(entry => el('li', {}, el('kbd', {}, entry.label), ' ' + entry.text)));

const rotateGate = document.querySelector('#rotate-gate');
const coarseQuery = window.matchMedia('(pointer: coarse)');
const portraitQuery = window.matchMedia('(orientation: portrait)');
function applyRotateGate() {
  const upright = needsTurn({
    coarse: coarseQuery.matches || navigator.maxTouchPoints > 0 || 'ontouchstart' in window,
    orientationType: screen.orientation?.type,
    portraitMedia: portraitQuery.matches,
    shortSide: Math.min(screen.width, screen.height),
  });
  rotateGate.hidden = !upright;
  document.body.classList.toggle('rotate-needed', upright);
  for (const node of document.querySelectorAll('body > .skip-link, body > header, body > main')) node.inert = upright;
}
for (const query of [coarseQuery, portraitQuery]) query.addEventListener('change', applyRotateGate);
screen.orientation?.addEventListener?.('change', applyRotateGate);
window.addEventListener('resize', () => { applyRotateGate(); if (!arena) placeCells(); });
applyRotateGate();
window.addEventListener('pointerdown', () => sound.unlock(), { once: true });
window.addEventListener('keydown', event => {
  if (document.querySelector('dialog[open]') || !rotateGate.hidden) return;
  const action = shortcutFor(event);
  if (!action) return;
  if (action === 'fight' && event.target?.closest?.('button, a, [role=button]')) return;
  event.preventDefault();
  sound.unlock();
  if (action === 'reroll') doReroll();
  else if (action === 'level') doLevel();
  else if (action === 'lock') doLock();
  else if (action === 'clear') { if (selected || inspected) { selected = null; inspected = null; render(); } }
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
  if (!state?.ledger || state.ledger.reported || !runHasProgress(state)) return;
  state.ledger.reported = true;
  try { writeSave(localStorage, state); } catch { /* the page is going away */ }
  sendBalance(payloadFromRun(state), { beacon: true });
});

installDrag(main, {
  state: () => (playing ? { ...state, phase: 'fight' } : state),
  sound(key) { sound.play(key); },
  ghostFor(source) {
    const card = cardById(source.cardId);
    const unit = source.kind === 'unit' ? findUnit(source.id) : null;
    return el('div', { class: 'ghost-card c-' + card.colors.join('') }, portrait(card, false), el('span', { class: 'cell-name' }, card.name),
      el('span', { class: 'cell-star' }, stars(unit?.star || 1)));
  },
  picked(source) {
    if (source.kind === 'unit') selected = null;
    arena?.setView({ targets: true });
    document.body.classList.add('placing');
  },
  hover(zone) {
    arena?.setView({ hover: zone ? fieldCell('A', zone.col, zone.row).x + ':' + fieldCell('A', zone.col, zone.row).y : null, targets: !!zone || document.body.classList.contains('dragging') });
    if (!zone && !document.body.classList.contains('dragging')) { document.body.classList.remove('placing'); arena?.setView({ targets: !!selected }); }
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
    document.body.classList.remove('placing');
    if (action === 'buy' || action === 'buy-place') {
      let result = buy(state, source.index);
      if (!result.ok) { say(result.error, 'error'); return; }
      if (action === 'buy-place') {
        const previousIds = new Set([...state.bench, ...state.board].map(unit => unit.instanceId));
        const created = [...result.state.bench, ...result.state.board].filter(unit => !previousIds.has(unit.instanceId));
        const id = created.at(-1)?.instanceId;
        if (id && result.state.bench.some(unit => unit.instanceId === id)) {
          const placed = place(result.state, id, zone.col, zone.row);
          if (placed.ok) result = placed;
        }
      }
      if (commit(result)) sound.play('buy');
      return;
    }
    const change = action === 'sell' ? sell(state, source.id) : action === 'recall' ? recall(state, source.id) : place(state, source.id, zone.col, zone.row);
    if (commit(change) && action === 'sell') sound.play('sell');
  },
});
render();
