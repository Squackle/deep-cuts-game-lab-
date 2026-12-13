import { ARTISTS } from './artists.mjs';
import { payloadFromRun, runHasProgress } from './balance.mjs';
import { installDrag } from './drag.mjs';
import { applyOpponent, buy, buyXp, fight, incomePreview, nextRound, place, recall, reroll, restart, sell, toBoard, toggleLock } from './economy.mjs';
import { ECONOMY, MAX_LEVEL, baseStats, cardById, intent, rowName, sellValue, xpProgress } from './roster.mjs';
import { dismissCoach, openSave, updateSettings, writeSave } from './save.mjs';
import { fetchLeaderboard, fetchOpponent, postSnapshot, saveDisplayName, sendBalance, submitResult } from './remote.mjs';
import { makeSound } from './sound.mjs';
import { activeTraits, applyBonus, bonusFrom } from './traits.mjs';
import { SHORTCUTS, boardCount, damageReport, enemyRows, eventKeys, makeLifeTracker, mergeHint, needsTurn, shortcutFor, traitGoal, unitKey } from './view.mjs';

const sound = makeSound();
const main = document.querySelector('#main');
const toast = document.querySelector('#toast');
const coach = document.querySelector('#coach');
const settings = document.querySelector('#settings');
let state = openSave(localStorage);
let selected = null;
// An enemy creature being looked at during the shop. Display only.
let inspected = null;
// How many combat log lines have played so far, while a fight is on screen.
let revealed = 0;
let playing = false;
let timer = 0;
let sought = '';
let seekTries = 0;
let seekTimer = 0;
let bannerTimer = 0;
// Life and shields during and after the fight on screen. Display only.
let life = null;
sound.setVolume((state.settings.volume ?? 70) / 100);
const ladder = document.querySelector('#leaderboard');
sound.setEnabled(state.settings.sound);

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

let toastTimer = 0;
// Messages float near the bottom of the screen, where the player is looking,
// then fade. Errors stay a little longer.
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
  const image = el('img', { alt: '', src: card.art, decoding: 'async', loading: lazy ? 'lazy' : 'eager' });
  image.addEventListener('error', () => {
    image.remove();
    image.parentElement?.classList.add('no-art');
  });
  return image;
}

function stars(star) {
  return '★'.repeat(star);
}

function findUnit(id) {
  return state.board.find(unit => unit.instanceId === id) || state.bench.find(unit => unit.instanceId === id);
}

function finalHp(side, id, maxHp) {
  if (!state.lastResult || playing) return maxHp;
  const survivor = state.lastResult.survivorUnits[side]?.find(unit => unit.instanceId === id);
  return survivor ? survivor.hp : 0;
}

function unitButton(unit, label, onClick, extra = {}) {
  const card = cardById(unit.cardId);
  const plan = intent(card);
  const stats = shownStats(card, unit.star, extra.boardUnits || state.board);
  const key = unitKey(extra.side || 'A', unit.instanceId);
  const tracked = extra.side && life?.get(key);
  const maxHp = tracked ? tracked.max : stats.hp;
  const hp = tracked ? tracked.hp : extra.side ? finalHp(extra.side, unit.instanceId, stats.hp) : stats.hp;
  const shield = tracked ? tracked.shield : 0;
  const pressed = extra.side ? !!extra.looking : selected === unit.instanceId;
  const draggable = !extra.side && state.phase === 'shop';
  const button = el('button', {
    type: 'button',
    class: 'cell filled c-' + card.colors.join('') + (pressed ? ' selected' : '') + (hp <= 0 ? ' down' : ''),
    'aria-label': label,
    'aria-pressed': pressed ? 'true' : 'false',
    'data-unit': key,
    'data-card': card.id,
    'data-color': card.colors[0] || 'C',
    'data-drag': draggable ? 'unit:' + unit.instanceId : null,
    onClick,
  }, portrait(card, extra.lazy), el('span', { class: 'cost-pip', 'aria-hidden': 'true' }, String(card.cost)),
    el('span', { class: 'intent-icon', 'aria-hidden': 'true', title: plan.label }, plan.icon),
    el('span', { class: 'unit-name' }, card.name),
    el('span', { class: 'unit-star', 'aria-hidden': 'true' }, stars(unit.star)),
    extra.hint ? el('span', { class: 'merge-badge ' + extra.hint.kind, 'aria-hidden': 'true' }, extra.hint.text) : null,
    el('span', { class: 'hp', role: 'meter', 'aria-hidden': 'true', 'aria-valuemin': '0', 'aria-valuemax': String(maxHp), 'aria-valuenow': String(hp) },
      el('span', { class: 'hp-fill', style: 'width:' + pct(hp, maxHp) + '%' }),
      el('span', { class: 'shield-fill', style: 'width:' + pct(shield, maxHp) + '%' })));
  return button;
}

function pct(value, max) {
  return Math.max(0, Math.min(100, Math.round(value / Math.max(1, max) * 100)));
}

function emptyCell(row, col) {
  const name = rowName(row);
  const label = selected ? 'Place on ' + name + ', column ' + (col + 1) : 'Empty ' + name + ', column ' + (col + 1);
  return el('button', {
    type: 'button', class: 'cell empty' + (selected ? ' target' : ''), 'aria-label': label,
    onClick: () => { if (selected) act(() => place(state, selected, col, row)); },
  }, el('span', { class: 'empty-mark', 'aria-hidden': 'true' }, selected ? '+' : ''));
}

function boardGrid(title, units, side) {
  const rows = side === 'B' ? enemyRows(units) : [0, 1, 2, 3];
  const cells = [];
  for (const row of rows) {
    for (let col = 0; col < 4; col++) {
      const unit = units.find(entry => entry.col === col && entry.row === row);
      if (!unit) {
        cells.push(side === 'A' && state.phase === 'shop' ? emptyCell(row, col) : el('div', { class: 'cell empty', 'aria-hidden': 'true' }));
        continue;
      }
      const card = cardById(unit.cardId);
      const plan = intent(card);
      const label = (side === 'B' ? 'Enemy ' : '') + card.name + ', ' + unit.star + (unit.star > 1 ? ' stars' : ' star') + ', ' + rowName(row) + ' column ' + (col + 1) + '. ' + plan.label;
      if (side === 'A' && state.phase === 'shop') {
        cells.push(unitButton(unit, label, () => { selected = selected === unit.instanceId ? null : unit.instanceId; render(); }, { boardUnits: state.board, hint: pairHint(unit) }));
      } else {
        const look = side === 'B' && state.phase === 'shop'
          ? () => { inspected = inspected === unit.instanceId ? null : unit.instanceId; selected = null; render(); }
          : () => {};
        cells.push(unitButton(unit, label, look, { side, boardUnits: side === 'B' ? state.opponent.units : state.board, looking: side === 'B' && inspected === unit.instanceId }));
      }
    }
  }
  let count = null;
  if (side === 'A' && state.phase === 'shop') {
    const { used, cap } = boardCount(state);
    count = el('span', { class: 'board-count' + (used >= cap ? ' full' : ''), 'aria-label': used + ' of ' + cap + ' creatures fielded' }, used + '/' + cap);
  }
  return el('section', { class: 'board-wrap' }, el('h2', {}, title, count ? ' ' : null, count),
    el('div', { class: 'board', role: 'list', 'aria-label': title, 'data-side': side, style: '--rows:' + rows.length }, ...cells));
}

function traitList(units, label) {
  const shown = activeTraits(units).filter(trait => trait.count > 0);
  if (!shown.length) {
    return el('ul', { class: 'traits', 'aria-label': label }, el('li', { class: 'off hint' }, 'Field 2 of a color for a trait'));
  }
  return el('ul', { class: 'traits', 'aria-label': label }, ...shown.map(trait => {
    const goal = traitGoal(trait);
    const progress = goal ? String(trait.count) + '/' + goal.count : String(trait.count);
    return el('li', { class: (trait.tier ? 'on t-' + trait.tier : 'off') + ' tc-' + trait.color, title: goal ? 'Next at ' + goal.count + ': ' + goal.label : 'Top tier' },
      el('b', {}, trait.color), ' ', trait.name, ' ', progress, trait.tier ? ' · ' + trait.label : '');
  }));
}

function shopRow() {
  return el('div', { class: 'shop', 'aria-label': 'Shop' }, ...state.shop.map((offer, index) => {
    if (!offer.cardId || offer.sold) return el('button', { type: 'button', class: 'offer sold', disabled: true }, 'Sold');
    const card = cardById(offer.cardId);
    const plan = intent(card);
    const hint = mergeHint(state, card.id);
    const base = baseStats(card, 1);
    return el('button', {
      type: 'button', class: 'offer c-' + card.colors.join('') + (hint ? ' hint-' + hint.kind : ''),
      'aria-label': 'Buy ' + card.name + ' for ' + card.cost + ' mana, shop ' + (index + 1) + (hint ? ', ' + hint.label : ''),
      'aria-description': 'Life ' + base.hp + ', attack ' + base.atk + '. ' + card.ability.text,
      'data-drag': 'shop:' + index,
      'data-card': card.id,
      'data-color': card.colors[0] || 'C',
      disabled: state.mana < card.cost,
      onClick: () => { if (act(() => buy(state, index))) sound.play('buy'); },
    }, portrait(card, true),
      hint ? el('span', { class: 'merge-badge ' + hint.kind, 'aria-hidden': 'true' }, hint.text) : null,
      el('span', { class: 'unit-name' }, card.name),
      el('span', { class: 'cost' }, card.cost + ' mana', el('span', { class: 'offer-stats', title: 'Life and attack at 1 star' }, ' · ♥' + base.hp + ' ⚔' + base.atk)),
      el('span', { class: 'intent-icon', 'aria-hidden': 'true' }, plan.icon));
  }));
}

function interestNote() {
  const pay = incomePreview(state, false);
  if (!pay.interest) {
    const short = ECONOMY.interestStep - (state.mana % ECONOMY.interestStep);
    return el('span', { class: 'interest', title: 'Bank ' + ECONOMY.interestStep + ' mana for +1 next round' }, ' · ' + short + ' to interest');
  }
  return el('span', { class: 'interest on', title: '+1 mana next round for every ' + ECONOMY.interestStep + ' you hold, up to ' + ECONOMY.interestMax }, ' · +' + pay.interest + ' interest');
}

function levelButton() {
  const progress = xpProgress(state.xp);
  if (!progress) return el('span', { class: 'level-max' }, 'Top level');
  const label = 'Level up for ' + ECONOMY.xpBuyCost + ' mana, ' + progress.have + ' of ' + progress.need + ' XP to level ' + (state.level + 1);
  return el('button', {
    type: 'button', class: 'level-up', 'aria-label': label, 'aria-keyshortcuts': 'F', title: 'Buy ' + ECONOMY.xpBuyAmount + ' XP (F)',
    disabled: state.mana < ECONOMY.xpBuyCost, onClick: doLevel,
  }, 'Level up · ' + ECONOMY.xpBuyCost, el('span', { class: 'xp-bar', 'aria-hidden': 'true' }, el('span', { style: 'width:' + pct(progress.have, progress.need) + '%' })));
}

function doReroll() { if (state.phase === 'shop' && act(() => reroll(state))) sound.play('reroll'); }
function doLevel() {
  if (state.phase !== 'shop') return;
  const before = state.level;
  if (act(() => buyXp(state)) && state.level > before) sound.play('merge');
}
function doLock() { if (state.phase === 'shop') act(() => toggleLock(state)); }

function shopSection() {
  return el('section', { class: 'shop-tray', 'data-drop': 'shop' },
    el('div', { class: 'tray-head' },
      el('h2', {}, 'Shop'),
      el('span', { class: 'tray-mana', 'aria-hidden': 'true' }, state.mana + ' mana', interestNote()),
      levelButton(),
      el('button', {
        type: 'button', class: 'lock' + (state.shopLocked ? ' on' : ''), 'aria-pressed': state.shopLocked ? 'true' : 'false',
        'aria-label': 'Lock shop for next round', 'aria-keyshortcuts': 'L', title: 'Keep these offers next round (L)', onClick: doLock,
      }, state.shopLocked ? 'Locked' : 'Lock'),
      el('button', {
        type: 'button', class: 'reroll', 'aria-label': 'Reroll shop for ' + ECONOMY.rerollCost + ' mana', 'aria-keyshortcuts': 'D', title: 'Reroll (D)',
        disabled: state.mana < ECONOMY.rerollCost, onClick: doReroll,
      }, 'Reroll · ' + ECONOMY.rerollCost)),
    el('p', { class: 'sell-hint' }, 'Drop here to sell'),
    shopRow());
}

function benchRow() {
  const slots = state.bench.map((unit, index) => {
    const card = cardById(unit.cardId);
    const plan = intent(card);
    return unitButton(unit, 'Bench ' + (index + 1) + ': ' + card.name + ', ' + unit.star + (unit.star > 1 ? ' stars' : ' star') + '. ' + plan.label, () => {
      selected = selected === unit.instanceId ? null : unit.instanceId;
      render();
    }, { lazy: true, hint: pairHint(unit) });
  });
  return el('div', { class: 'bench', 'aria-label': 'Bench', 'data-drop': 'bench' }, ...slots, slots.length ? null : el('p', { class: 'empty-note' }, 'Creatures you buy wait here. Drag or tap one, then tap a board cell.'));
}

// A small "2/3" badge on a creature when one more copy would merge it.
function pairHint(unit) {
  if (unit.star >= 3) return null;
  const same = [...state.bench, ...state.board].filter(entry => entry.cardId === unit.cardId && entry.star === unit.star).length;
  return same === 2 ? { kind: 'pair', text: '2/3' } : null;
}

function inspectedCard() {
  const unit = inspected && state.phase === 'shop' && state.opponent?.units?.find(entry => entry.instanceId === inspected);
  if (!unit) return null;
  const card = cardById(unit.cardId);
  const stats = shownStats(card, unit.star, state.opponent.units);
  return el('div', { class: 'selected-actions inspect' },
    el('p', { class: 'selected-name' }, el('b', {}, 'Enemy ' + card.name + ' ' + stars(unit.star)), ' · ' + card.ability.text),
    el('p', { class: 'stat-line' },
      el('span', {}, 'Life ' + stats.hp),
      el('span', {}, 'Attack ' + stats.atk),
      el('span', {}, 'Every ' + stats.interval + ' beats'),
      stats.shield ? el('span', {}, 'Shield ' + stats.shield) : null),
    el('p', { class: 'credit' }, intent(card).label + ' · ' + card.typeLine),
    el('button', { type: 'button', onClick: () => { inspected = null; render(); } }, 'Done'));
}

function selectedCard() {
  const unit = selected && findUnit(selected);
  if (!unit || state.phase !== 'shop') return inspectedCard();
  const card = cardById(unit.cardId);
  const onBoard = state.board.some(entry => entry.instanceId === unit.instanceId);
  const stats = shownStats(card, unit.star, onBoard ? state.board : []);
  return el('div', { class: 'selected-actions' },
    el('p', { class: 'selected-name' }, el('b', {}, card.name + ' ' + stars(unit.star)), ' · ' + card.ability.text),
    el('p', { class: 'stat-line' },
      el('span', {}, 'Life ' + stats.hp),
      el('span', {}, 'Attack ' + stats.atk),
      el('span', {}, 'Every ' + stats.interval + ' beats'),
      stats.shield ? el('span', {}, 'Shield ' + stats.shield) : null),
    el('p', { class: 'credit' }, 'Art: ' + (ARTISTS[card.id] || 'Scryfall') + ' via Scryfall'),
    el('button', { type: 'button', 'aria-keyshortcuts': 'E', onClick: () => act(() => sell(state, unit.instanceId)) }, 'Sell ' + card.name + ' for ' + sellValue(card, unit.star) + ' mana'),
    onBoard ? el('button', { type: 'button', onClick: () => act(() => recall(state, unit.instanceId)) }, 'Move to bench') : null);
}

function logList() {
  let lines = state.lastResult?.log || state.lastLog || ['Buy creatures, place them, and merge three copies. Then the boards fight.'];
  if (playing) lines = lines.slice(0, revealed);
  return el('section', { class: 'combat-log-wrap' }, el('h2', {}, 'Combat log'), el('ol', { class: 'combat-log', 'aria-label': 'Combat log' }, ...lines.map(line => el('li', {}, line))));
}

function appendLog(text) {
  const list = main.querySelector('.combat-log');
  if (!list || !text) return;
  list.append(el('li', {}, text));
  list.scrollTop = list.scrollHeight;
}

// Who did the damage in the fight just played, your side next to theirs.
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

function floatsFor(result) {
  if (!result) return;
  const recent = result.events.filter(event => event.kind === 'damage' || event.kind === 'heal').slice(-8);
  const last = new Map();
  for (const event of recent) {
    const keys = eventKeys(event);
    last.set(keys.target || keys.source, event);
  }
  for (const [id, event] of last) {
    const host = main.querySelector('[data-unit="' + id + '"]');
    if (!host) continue;
    host.append(el('span', { class: 'float ' + (event.kind === 'heal' ? 'heal' : 'hit') }, event.kind === 'heal' ? '+' + event.amount : String(event.amount)));
  }
}

// Rendering replaces the buttons, so focus would drop to the page. Put it back
// on the button with the same name, or on the main area, so keyboard play keeps its place.
function focusMemo() {
  const active = document.activeElement;
  if (!active || !main.contains(active)) return null;
  return active.getAttribute('aria-label') || active.textContent;
}
function restoreFocus(memo) {
  if (memo == null || main.contains(document.activeElement)) return;
  const match = [...main.querySelectorAll('button:not([disabled])')].find(node => (node.getAttribute('aria-label') || node.textContent) === memo);
  (match || main).focus({ preventScroll: true });
}

function render() {
  const memo = focusMemo();
  clearTimeout(timer);
  document.body.classList.toggle('no-motion', !motionOn());
  document.querySelector('#hud-mana').textContent = state.mana + ' mana';
  document.querySelector('#hud-life').textContent = state.health + ' life';
  document.querySelector('#hud-round').textContent = 'Round ' + state.round;
  const progress = xpProgress(state.xp);
  document.querySelector('#hud-level').textContent = 'Level ' + state.level + (progress ? ' · ' + progress.have + '/' + progress.need + ' XP' : state.level >= MAX_LEVEL ? ' · max' : '');
  const result = state.lastResult;
  document.body.classList.toggle('shop-phase', state.phase === 'shop');
  const banner = result && !playing ? resultBanner(result) : null;
  const next = !playing && state.phase === 'resolve' ? el('button', { type: 'button', class: 'primary', onClick: () => { life = null; act(() => nextRound(state)); } }, 'Next round') : null;
  const again = !playing && (state.phase === 'defeat' || state.phase === 'victory')
    ? el('button', { type: 'button', class: 'primary', onClick: () => { life = null; persist(restart(state, crypto.getRandomValues(new Uint32Array(1))[0] || 1)); selected = null; render(); say('A new run begins.'); } }, 'New run')
    : null;
  const skip = playing ? el('button', { type: 'button', onClick: skipFight }, 'Skip to result') : null;
  const outcome = state.phase === 'victory' ? 'You cleared eight opposing boards.' : state.phase === 'defeat' ? 'Your life total is 0.' : '';
  const empty = state.phase === 'shop' && state.board.length === 0;
  main.replaceChildren(el('div', { class: 'play' },
    el('div', { class: 'top-meta' },
      el('p', { class: 'career' }, 'Best round ' + state.career.bestRound + ' · Wins ' + state.career.wins),
      banner,
      outcome ? el('p', { class: 'banner ' + (state.phase === 'victory' ? 'win' : 'loss') }, outcome) : null,
      el('div', { class: 'actions' },
        state.phase === 'shop' ? el('button', { type: 'button', class: 'primary', disabled: empty, 'aria-keyshortcuts': 'Space', onClick: onFight }, 'Fight') : null,
        skip,
        el('button', { type: 'button', onClick: toggleSpeed }, state.settings.speed === 2 ? 'Speed 2×' : 'Speed 1×'),
        next, again),
      empty ? el('p', { class: 'fight-hint' }, 'Place a creature on your board to fight.') : null),
    el('div', { class: 'boards' },
      el('div', {}, boardGrid(state.opponentLabel || 'AI board', state.opponent.units, 'B'), traitList(state.opponent.units, 'Enemy traits')),
      el('div', {}, boardGrid('Your board', state.board, 'A'), traitList(state.board, 'Your traits'))),
    el('div', { class: 'dock' },
      state.phase === 'shop' ? el('section', { 'data-drop': 'bench' }, el('h2', {}, 'Bench ', el('span', { class: 'board-count' }, state.bench.length + '/' + ECONOMY.benchSize)), benchRow(), selectedCard()) : null,
      state.phase === 'shop' ? shopSection() : null,
      damageSummary(result),
      logList())));
  if (!playing) floatsFor(result);
  restoreFocus(memo);
  if (!state.coachSeen && !coach.open) coach.showModal();
  seekOpponent();
}

function resultBanner(result) {
  if (result.winner === 'A') return el('p', { class: 'banner win', role: 'status' }, 'You win this fight.');
  const enemies = result.survivors?.B ?? 0;
  const why = enemies ? ' ' + enemies + (enemies === 1 ? ' enemy' : ' enemies') + ' survived, plus ' + result.round + ' for the round.' : '';
  return el('p', { class: 'banner loss', role: 'status' }, (result.winner === 'draw' ? 'A draw. ' : '') + 'You lose ' + result.healthLoss.A + ' life.' + why);
}

function unitPositions() {
  const map = new Map();
  for (const node of main.querySelectorAll('[data-unit]')) {
    const rect = node.getBoundingClientRect();
    map.set(node.dataset.unit, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, card: node.dataset.card });
  }
  return map;
}

function flyMerges(before) {
  if (!motionOn() || !before) return;
  const after = unitPositions();
  const gone = [...before.entries()].filter(([id]) => !after.has(id));
  for (const [id, spot] of after) {
    if (before.has(id)) continue;
    const incoming = gone.filter(([, old]) => old.card === spot.card);
    if (incoming.length < 2) continue;
    const host = main.querySelector('[data-unit="' + id + '"]');
    if (!host) continue;
    host.classList.add('merge-pop');
    const landed = host.getBoundingClientRect();
    for (const [, old] of incoming) {
      const flyer = el('span', { class: 'flyer', 'aria-hidden': 'true' });
      flyer.style.transform = 'translate3d(' + old.x + 'px,' + old.y + 'px,0)';
      document.body.append(flyer);
      requestAnimationFrame(() => { flyer.style.transform = 'translate3d(' + (landed.left + landed.width / 2) + 'px,' + (landed.top + landed.height / 2) + 'px,0) scale(.4)'; });
      setTimeout(() => flyer.remove(), 420);
    }
    sound.play('merge');
  }
}

function commit(result, before) {
  if (!result?.ok) { say(result?.error || '', 'error'); return false; }
  const id = selected && (result.state.board.some(unit => unit.instanceId === selected) || result.state.bench.some(unit => unit.instanceId === selected));
  if (!id) selected = null;
  persist(result.state);
  say(result.notice || '', /merges into/.test(result.notice || '') ? 'good' : 'info');
  render();
  flyMerges(before);
  return true;
}

function act(change) {
  inspected = null;
  clearTimeout(timer);
  playing = false;
  const before = unitPositions();
  return commit(change(), before);
}

function toggleSpeed() {
  persist(updateSettings(state, { speed: state.settings.speed === 2 ? 1 : 2 }));
  const label = state.settings.speed === 2 ? 'Speed 2×' : 'Speed 1×';
  if (playing) {
    const button = [...main.querySelectorAll('button')].find(node => node.textContent.startsWith('Speed'));
    if (button) button.textContent = label;
    return;
  }
  render();
}

function flashRound() {
  const node = document.querySelector('#round-banner');
  if (!node) return;
  node.textContent = 'ROUND ' + state.round;
  node.hidden = false;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { node.hidden = true; }, 520);
}

function onFight() {
  if (playing) return;
  const result = fight(state);
  if (!result.ok) { say(result.error, 'error'); return; }
  selected = null;
  inspected = null;
  revealed = 0;
  persist(result.state);
  playing = motionOn();
  const outcome = result.state;
  life = makeLifeTracker(outcome.lastResult.opening);
  if (!playing) for (const event of outcome.lastResult.events) life.apply(event);
  requestAnimationFrame(() => {
    flashRound();
    render();
    void reportFight(outcome);
    if (playing) playback(outcome.lastResult);
    else fightEndCue(outcome);
  });
}

function fightEndCue(saved) {
  if (saved.phase === 'victory') sound.play('victory');
  else if (saved.phase === 'defeat') sound.play('defeat');
  else sound.play(saved.lastResult?.winner === 'A' ? 'merge' : 'sell');
}

let pending = [];
function skipFight() {
  if (!playing) return;
  clearTimeout(timer);
  for (const event of pending) life?.apply(event);
  pending = [];
  playing = false;
  render();
  fightEndCue(state);
}

function seekOpponent() {
  if (state.phase !== 'shop') return;
  const key = state.runId + ':' + state.round + ':' + state.level;
  if (sought === key) return;
  sought = key;
  const round = state.round;
  const level = state.level;
  const runId = state.runId;
  void fetchOpponent(round, level, runId).then(offer => {
    if (state.phase !== 'shop' || state.round !== round || state.runId !== runId) return;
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
  const board = toBoard(saved.board, saved.round, saved.level);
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
  list.replaceChildren(el('li', {}, 'Loading verified runs…'));
  ladder.showModal();
  const data = await fetchLeaderboard();
  if (!data) {
    list.replaceChildren(el('li', { class: 'empty-note' }, 'Leaderboard unavailable. You can still play offline.'));
    return;
  }
  if (!data.rows?.length) {
    list.replaceChildren(el('li', { class: 'empty-note' }, 'No verified runs yet.'));
    return;
  }
  list.replaceChildren(...data.rows.map((row, index) => el('li', {}, (index + 1) + '. ' + row.name + ' · round ' + row.bestRound + ' · ' + row.wins + ' wins')));
}

function playback(result) {
  const ticks = [...new Set(result.events.map(event => event.tick))];
  const groups = [];
  const size = Math.max(1, Math.ceil(ticks.length / 40));
  for (let i = 0; i < ticks.length; i += size) groups.push(new Set(ticks.slice(i, i + size)));
  pending = [...result.events];
  revealed = 0;
  let index = 0;
  const step = () => {
    const group = groups[index++];
    if (!group) { playing = false; pending = []; render(); fightEndCue(state); return; }
    const now = pending.filter(event => group.has(event.tick));
    pending = pending.filter(event => !group.has(event.tick));
    for (const event of now) showEvent(event);
    timer = setTimeout(step, state.settings.speed === 2 ? 40 : 85);
  };
  step();
}

// Moves a unit's life and shield bars to what the fight log says now.
function paintLife(id) {
  const entry = life?.get(id);
  const meter = entry && main.querySelector('[data-unit="' + id + '"] .hp');
  if (!meter) return;
  meter.setAttribute('aria-valuenow', String(entry.hp));
  meter.querySelector('.hp-fill').style.width = pct(entry.hp, entry.max) + '%';
  meter.querySelector('.shield-fill').style.width = pct(entry.shield, entry.max) + '%';
}

function pulse(host, name, ms) {
  if (!host) return;
  host.classList.remove(name);
  void host.offsetWidth;
  host.classList.add(name);
  setTimeout(() => host.classList.remove(name), ms);
}

function burst(host, color) {
  if (!motionOn() || !host) return;
  for (let i = 0; i < 5; i++) {
    const bit = el('span', { class: 'bit ink-' + color, 'aria-hidden': 'true' });
    bit.style.setProperty('--dx', (i - 2) * 10 + 'px');
    bit.style.setProperty('--dy', (-8 - i * 4) + 'px');
    host.append(bit);
    setTimeout(() => bit.remove(), 420);
  }
}

function shake() {
  if (!motionOn()) return;
  document.body.classList.add('shake');
  setTimeout(() => document.body.classList.remove('shake'), 180);
}

function showEvent(event) {
  if (event.text) { revealed += 1; appendLog(event.text); }
  for (const id of life?.apply(event) || []) paintLife(id);
  const keys = eventKeys(event);
  const host = keys.target || keys.source ? main.querySelector('[data-unit="' + (keys.target || keys.source) + '"]') : null;
  const color = host?.dataset.color || 'C';
  if (event.kind === 'damage' && motionOn()) {
    const attacker = keys.source && main.querySelector('[data-unit="' + keys.source + '"]');
    if (attacker && attacker !== host) pulse(attacker, 'lunge-' + (event.side === 'A' ? 'B' : 'A'), 200);
  }
  if (event.kind === 'damage' || event.kind === 'heal') {
    if (host) {
      pulse(host, event.kind === 'heal' ? 'glow' : 'flash', 180);
      const node = el('span', { class: 'float ' + (event.kind === 'heal' ? 'heal' : 'hit') }, event.kind === 'heal' ? '+' + event.amount : String(event.amount));
      host.append(node);
      setTimeout(() => node.remove(), 700);
      burst(host, color);
    }
    if (event.kind === 'damage') {
      sound.play('attack');
      if (event.amount >= 16) shake();
    } else sound.play('heal');
  }
  if (event.kind === 'ability') {
    sound.play('ability');
    burst(host, color);
  }
  const meter = keys.target && main.querySelector('[data-unit="' + keys.target + '"] .hp');
  if (event.kind === 'death' && meter) {
    meter.setAttribute('aria-valuenow', '0');
    meter.firstChild.style.width = '0%';
    const cell = meter.closest('.cell');
    cell?.classList.add('down', 'poof');
    burst(cell, cell?.dataset.color || color);
    sound.play('death');
    shake();
  }
}

document.querySelector('#open-leaderboard').addEventListener('click', () => { void showLeaderboard(); });
ladder.querySelector('#close-leaderboard').addEventListener('click', () => ladder.close());
document.querySelector('#open-settings').addEventListener('click', () => {
  settings.querySelector('[name=sound]').checked = state.settings.sound;
  settings.querySelector('[name=motion]').checked = state.settings.motion;
  settings.querySelector('[name=volume]').value = String(state.settings.volume ?? 70);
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
settings.querySelector('#new-run').addEventListener('click', () => {
  reportBalance(state);
  clearTimeout(timer);
  playing = false;
  life = null;
  persist(restart(state, crypto.getRandomValues(new Uint32Array(1))[0] || 1));
  selected = null;
  settings.close();
  render();
  say('A new run begins.');
});
settings.querySelector('#save-name').addEventListener('click', async () => {
  const name = settings.querySelector('[name=display-name]').value;
  const saved = await saveDisplayName(name);
  say(saved?.name ? 'Name saved as ' + saved.name + '.' : 'That name was not saved.');
});
settings.querySelector('#close-settings').addEventListener('click', () => settings.close());
coach.querySelector('#start-run').addEventListener('click', () => {
  persist(dismissCoach(state));
  coach.close();
});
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
  for (const node of document.querySelectorAll('body > .skip-link, body > header, body > main, body > footer')) node.inert = upright;
}
for (const query of [coarseQuery, portraitQuery]) query.addEventListener('change', applyRotateGate);
screen.orientation?.addEventListener?.('change', applyRotateGate);
window.addEventListener('resize', applyRotateGate);
applyRotateGate();
window.addEventListener('pointerdown', () => sound.unlock(), { once: true });
window.addEventListener('keydown', event => {
  if (document.querySelector('dialog[open]') || !rotateGate.hidden) return;
  const action = shortcutFor(event);
  if (!action) return;
  // Space on a focused button already presses that button.
  if (action === 'fight' && event.target?.closest?.('button, a, [role=button]')) return;
  event.preventDefault();
  sound.unlock();
  if (action === 'reroll') doReroll();
  else if (action === 'level') doLevel();
  else if (action === 'lock') doLock();
  else if (action === 'clear') { if (selected || inspected) { selected = null; inspected = null; render(); } }
  else if (action === 'sell') {
    if (state.phase === 'shop' && selected) { if (act(() => sell(state, selected))) sound.play('sell'); }
    else say('Select one of your creatures to sell it.');
  } else if (action === 'fight') {
    if (playing) skipFight();
    else if (state.phase === 'shop') onFight();
    else if (state.phase === 'resolve') { life = null; act(() => nextRound(state)); }
  }
});
settings.querySelector('#shortcut-list')?.replaceChildren(...SHORTCUTS.map(entry => el('li', {}, el('kbd', {}, entry.label), ' ' + entry.text)));
window.addEventListener('pagehide', () => {
  if (!state?.ledger || state.ledger.reported || !runHasProgress(state)) return;
  state.ledger.reported = true;
  try { writeSave(localStorage, state); } catch { /* the page is going away */ }
  sendBalance(payloadFromRun(state), { beacon: true });
});
installDrag(main, {
  state: () => state,
  credit(cardId) {
    const card = cardById(cardId);
    say(card.name + '. Art: ' + (ARTISTS[cardId] || 'Scryfall') + ' via Scryfall.');
  },
  sound(key) { sound.play(key); },
  drop({ action, source, zone }) {
    const before = unitPositions();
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
      if (commit(result, before)) sound.play('buy');
      return;
    }
    const change = action === 'sell' ? sell(state, source.id) : action === 'recall' ? recall(state, source.id) : place(state, source.id, zone.col, zone.row);
    if (commit(change, before) && action === 'sell') sound.play('sell');
  },
});
render();
