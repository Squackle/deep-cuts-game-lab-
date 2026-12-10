import { ARTISTS } from './artists.mjs';
import { payloadFromRun, runHasProgress } from './balance.mjs';
import { installDrag } from './drag.mjs';
import { applyOpponent, buy, fight, nextRound, place, recall, reroll, restart, sell, toBoard } from './economy.mjs';
import { baseStats, cardById, intent, rowName, sellValue } from './roster.mjs';
import { dismissCoach, openSave, updateSettings, writeSave } from './save.mjs';
import { fetchLeaderboard, fetchOpponent, postSnapshot, saveDisplayName, sendBalance, submitResult } from './remote.mjs';
import { makeSound } from './sound.mjs';
import { activeTraits, applyBonus, bonusFrom } from './traits.mjs';

const sound = makeSound();
const main = document.querySelector('#main');
const toast = document.querySelector('#toast');
const coach = document.querySelector('#coach');
const settings = document.querySelector('#settings');
let state = openSave(localStorage);
let selected = null;
let playing = false;
let timer = 0;
let sought = '';
let seekTries = 0;
let seekTimer = 0;
let bannerTimer = 0;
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

function say(message) {
  toast.textContent = message || '';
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
  const hp = extra.side ? finalHp(extra.side, unit.instanceId, stats.hp) : stats.hp;
  const pressed = selected === unit.instanceId;
  const draggable = !extra.side && state.phase === 'shop';
  const button = el('button', {
    type: 'button',
    class: 'cell filled c-' + card.colors.join('') + (pressed ? ' selected' : '') + (hp <= 0 ? ' down' : ''),
    'aria-label': label,
    'aria-pressed': pressed ? 'true' : 'false',
    'data-unit': unit.instanceId,
    'data-card': card.id,
    'data-color': card.colors[0] || 'C',
    'data-drag': draggable ? 'unit:' + unit.instanceId : null,
    onClick,
  }, portrait(card, extra.lazy), el('span', { class: 'cost-pip', 'aria-hidden': 'true' }, String(card.cost)),
    el('span', { class: 'intent-icon', 'aria-hidden': 'true', title: plan.label }, plan.icon),
    el('span', { class: 'unit-name' }, card.name),
    el('span', { class: 'unit-star', 'aria-hidden': 'true' }, stars(unit.star)),
    el('span', { class: 'hp', role: 'meter', 'aria-hidden': 'true', 'aria-valuemin': '0', 'aria-valuemax': String(stats.hp), 'aria-valuenow': String(hp) },
      el('span', { style: 'width:' + Math.max(0, Math.round(hp / stats.hp * 100)) + '%' })));
  return button;
}

function emptyCell(row, col) {
  const name = rowName(row);
  const label = selected ? 'Place on ' + name + ', column ' + (col + 1) : 'Empty ' + name + ', column ' + (col + 1);
  return el('button', {
    type: 'button', class: 'cell empty', 'aria-label': label,
    onClick: () => { if (selected) act(() => place(state, selected, col, row)); },
  }, el('span', { class: 'empty-mark', 'aria-hidden': 'true' }, selected ? '+' : ''));
}

function boardGrid(title, units, side) {
  const rows = side === 'B' ? [3, 2, 1, 0] : [0, 1, 2, 3];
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
        cells.push(unitButton(unit, label, () => { selected = selected === unit.instanceId ? null : unit.instanceId; render(); }, { boardUnits: state.board }));
      } else cells.push(unitButton(unit, label, () => {}, { side, boardUnits: side === 'B' ? state.opponent.units : state.board }));
    }
  }
  return el('section', { class: 'board-wrap' }, el('h2', {}, title), el('div', { class: 'board', role: 'list', 'aria-label': title, 'data-side': side }, ...cells));
}

function traitList(units, label) {
  return el('ul', { class: 'traits', 'aria-label': label }, ...activeTraits(units).map(trait => el('li', { class: trait.tier ? 'on t-' + trait.tier : 'off' },
    el('b', {}, trait.color), ' ', trait.name, ' ', String(trait.count), trait.tier ? ' · ' + trait.label : '')));
}

function shopRow() {
  return el('div', { class: 'shop', 'aria-label': 'Shop' }, ...state.shop.map((offer, index) => {
    if (!offer.cardId || offer.sold) return el('button', { type: 'button', class: 'offer sold', disabled: true }, 'Sold');
    const card = cardById(offer.cardId);
    const plan = intent(card);
    return el('button', {
      type: 'button', class: 'offer c-' + card.colors.join(''),
      'aria-label': 'Buy ' + card.name + ' for ' + card.cost + ' mana, shop ' + (index + 1),
      'data-drag': 'shop:' + index,
      'data-card': card.id,
      'data-color': card.colors[0] || 'C',
      disabled: state.mana < card.cost,
      onClick: () => { if (act(() => buy(state, index))) sound.play('buy'); },
    }, portrait(card, true), el('span', { class: 'unit-name' }, card.name), el('span', { class: 'cost' }, card.cost + ' mana'), el('span', { class: 'intent-icon', 'aria-hidden': 'true' }, plan.icon));
  }));
}

function benchRow() {
  const slots = state.bench.map((unit, index) => {
    const card = cardById(unit.cardId);
    const plan = intent(card);
    return unitButton(unit, 'Bench ' + (index + 1) + ': ' + card.name + ', ' + unit.star + (unit.star > 1 ? ' stars' : ' star') + '. ' + plan.label, () => {
      selected = selected === unit.instanceId ? null : unit.instanceId;
      render();
    }, { lazy: true });
  });
  return el('div', { class: 'bench', 'aria-label': 'Bench', 'data-drop': 'bench' }, ...slots, slots.length ? null : el('p', { class: 'empty-note' }, 'The bench is empty.'));
}

function selectedCard() {
  const unit = selected && findUnit(selected);
  if (!unit || state.phase !== 'shop') return null;
  const card = cardById(unit.cardId);
  const onBoard = state.board.some(entry => entry.instanceId === unit.instanceId);
  return el('div', { class: 'selected-actions' },
    el('p', {}, card.name + ' · ' + card.ability.text),
    el('p', { class: 'credit' }, 'Art: ' + (ARTISTS[card.id] || 'Scryfall') + ' via Scryfall'),
    el('button', { type: 'button', onClick: () => act(() => sell(state, unit.instanceId)) }, 'Sell ' + card.name + ' for ' + sellValue(card, unit.star) + ' mana'),
    onBoard ? el('button', { type: 'button', onClick: () => act(() => recall(state, unit.instanceId)) }, 'Move to bench') : null);
}

function logList() {
  const lines = state.lastResult?.log || state.lastLog || ['Buy creatures, place them, and merge three copies. Then the boards fight.'];
  return el('section', { class: 'combat-log-wrap' }, el('h2', {}, 'Combat log'), el('ol', { class: 'combat-log', 'aria-label': 'Combat log' }, ...lines.map(line => el('li', {}, line))));
}

function floatsFor(result) {
  if (!result) return;
  const recent = result.events.filter(event => event.kind === 'damage' || event.kind === 'heal').slice(-8);
  for (const event of recent) {
    const host = main.querySelector('[data-unit="' + (event.targetId || event.sourceId) + '"]');
    if (!host) continue;
    host.append(el('span', { class: 'float ' + (event.kind === 'heal' ? 'heal' : 'hit') }, event.kind === 'heal' ? '+' + event.amount : String(event.amount)));
  }
}

function render() {
  clearTimeout(timer);
  document.body.classList.toggle('no-motion', !motionOn());
  document.querySelector('#hud-mana').textContent = state.mana + ' mana';
  document.querySelector('#hud-life').textContent = state.health + ' life';
  document.querySelector('#hud-round').textContent = 'Round ' + state.round;
  document.querySelector('#hud-level').textContent = 'Level ' + state.level;
  const result = state.lastResult;
  const banner = result && !playing ? el('p', { class: 'banner', role: 'status' }, result.winner === 'A' ? 'You win this fight.' : 'You lose ' + result.healthLoss.A + ' life.') : null;
  const next = !playing && state.phase === 'resolve' ? el('button', { type: 'button', class: 'primary', onClick: () => act(() => nextRound(state)) }, 'Next round') : null;
  const again = !playing && (state.phase === 'defeat' || state.phase === 'victory')
    ? el('button', { type: 'button', class: 'primary', onClick: () => { persist(restart(state, crypto.getRandomValues(new Uint32Array(1))[0] || 1)); selected = null; render(); say(state.phase === 'victory' ? 'A new run begins.' : 'A new run begins.'); } }, 'New run')
    : null;
  const outcome = state.phase === 'victory' ? 'You cleared eight opposing boards.' : state.phase === 'defeat' ? 'Your life total is 0.' : '';
  main.replaceChildren(el('div', { class: 'play' },
    el('div', { class: 'top-meta' },
      el('p', { class: 'career' }, 'Best round ' + state.career.bestRound + ' · Wins ' + state.career.wins),
      banner,
      outcome ? el('p', { class: 'banner' }, outcome) : null,
      el('div', { class: 'actions' },
        state.phase === 'shop' ? el('button', { type: 'button', class: 'primary', disabled: state.board.length === 0, onClick: onFight }, 'Fight') : null,
        state.phase === 'shop' ? el('button', { type: 'button', onClick: () => { if (act(() => reroll(state))) sound.play('reroll'); } }, 'Reroll shop for 2 mana') : null,
        el('button', { type: 'button', onClick: toggleSpeed }, state.settings.speed === 2 ? 'Speed 2×' : 'Speed 1×'),
        next, again)),
    el('div', { class: 'boards' },
      el('div', {}, boardGrid(state.opponentLabel || 'AI board', state.opponent.units, 'B'), traitList(state.opponent.units, 'Enemy traits')),
      el('div', {}, boardGrid('Your board', state.board, 'A'), traitList(state.board, 'Your traits'))),
    el('div', { class: 'dock' },
      state.phase === 'shop' ? el('section', { 'data-drop': 'bench' }, el('h2', {}, 'Bench'), benchRow(), selectedCard()) : null,
      state.phase === 'shop' ? el('section', { 'data-drop': 'shop' }, el('h2', {}, 'Shop'), el('p', { class: 'sell-hint' }, 'Drag a creature here to sell'), shopRow()) : null,
      logList())));
  if (!playing) floatsFor(result);
  if (!state.coachSeen && !coach.open) coach.showModal();
  seekOpponent();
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
  if (!result?.ok) { say(result?.error || ''); return false; }
  const id = selected && (result.state.board.some(unit => unit.instanceId === selected) || result.state.bench.some(unit => unit.instanceId === selected));
  if (!id) selected = null;
  persist(result.state);
  say(result.notice || '');
  render();
  flyMerges(before);
  return true;
}

function act(change) {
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
  if (!result.ok) { say(result.error); return; }
  selected = null;
  persist(result.state);
  playing = motionOn();
  const outcome = result.state;
  requestAnimationFrame(() => {
    flashRound();
    render();
    void reportFight(outcome);
    if (playing) playback(outcome.lastResult);
    else if (outcome.phase === 'victory') sound.play('victory');
    else if (outcome.phase === 'defeat') sound.play('defeat');
  });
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
  const size = Math.max(1, Math.ceil(ticks.length / 36));
  for (let i = 0; i < ticks.length; i += size) groups.push(new Set(ticks.slice(i, i + size)));
  let index = 0;
  const step = () => {
    const group = groups[index++];
    if (!group) { playing = false; render(); return; }
    for (const event of result.events) if (group.has(event.tick)) showEvent(event);
    timer = setTimeout(step, state.settings.speed === 2 ? 22 : 46);
  };
  step();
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
  const host = main.querySelector('[data-unit="' + (event.targetId || event.sourceId) + '"]');
  const color = host?.dataset.color || 'C';
  if (event.kind === 'damage' || event.kind === 'heal') {
    if (host) {
      host.classList.add(event.kind === 'heal' ? 'glow' : 'flash');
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
  const meter = event.targetId && main.querySelector('[data-unit="' + event.targetId + '"] .hp');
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
window.addEventListener('pointerdown', () => sound.unlock(), { once: true });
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
      if (!result.ok) { say(result.error); return; }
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
