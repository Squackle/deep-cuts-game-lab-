import { payloadFromRun, runHasProgress } from './balance.mjs';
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
  image.addEventListener('error', () => image.remove());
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
  const button = el('button', {
    type: 'button',
    class: 'cell filled c-' + card.colors.join('') + (pressed ? ' selected' : '') + (hp <= 0 ? ' down' : ''),
    'aria-label': label,
    'aria-pressed': pressed ? 'true' : 'false',
    'data-unit': unit.instanceId,
    onClick,
  }, portrait(card, extra.lazy), el('span', { class: 'intent-icon', 'aria-hidden': 'true', title: plan.label }, plan.icon),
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
  return el('section', { class: 'board-wrap' }, el('h2', {}, title), el('div', { class: 'board', role: 'list', 'aria-label': title }, ...cells));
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
      disabled: state.mana < card.cost,
      onClick: () => act(() => buy(state, index)),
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
  return el('div', { class: 'bench', 'aria-label': 'Bench' }, ...slots, slots.length ? null : el('p', { class: 'empty-note' }, 'The bench is empty.'));
}

function selectedCard() {
  const unit = selected && findUnit(selected);
  if (!unit || state.phase !== 'shop') return null;
  const card = cardById(unit.cardId);
  const onBoard = state.board.some(entry => entry.instanceId === unit.instanceId);
  return el('div', { class: 'selected-actions' },
    el('p', {}, card.name + ' · ' + card.ability.text),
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
        state.phase === 'shop' ? el('button', { type: 'button', onClick: () => act(() => reroll(state)) }, 'Reroll shop for 2 mana') : null,
        next, again)),
    el('div', { class: 'boards' },
      el('div', {}, boardGrid(state.opponentLabel || 'AI board', state.opponent.units, 'B'), traitList(state.opponent.units, 'Enemy traits')),
      el('div', {}, boardGrid('Your board', state.board, 'A'), traitList(state.board, 'Your traits'))),
    el('div', { class: 'dock' },
      state.phase === 'shop' ? el('section', {}, el('h2', {}, 'Bench'), benchRow(), selectedCard()) : null,
      state.phase === 'shop' ? el('section', {}, el('h2', {}, 'Shop'), shopRow()) : null,
      logList())));
  if (!playing) floatsFor(result);
  if (!state.coachSeen && !coach.open) coach.showModal();
  seekOpponent();
}

function act(change) {
  clearTimeout(timer);
  playing = false;
  const result = change();
  if (!result.ok) { say(result.error); return; }
  const id = selected && (result.state.board.some(unit => unit.instanceId === selected) || result.state.bench.some(unit => unit.instanceId === selected));
  if (!id) selected = null;
  persist(result.state);
  say(result.notice || '');
  render();
}

function onFight() {
  const result = fight(state);
  if (!result.ok) { say(result.error); return; }
  selected = null;
  persist(result.state);
  playing = motionOn();
  render();
  void reportFight(result.state);
  if (playing) playback(result.state.lastResult);
  else if (result.state.phase === 'victory') sound.play('victory');
  else if (result.state.phase === 'defeat') sound.play('defeat');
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
    if (!offer?.opponent || state.phase !== 'shop' || state.round !== round || state.runId !== runId) return;
    const next = applyOpponent(state, offer);
    if (next === state) return;
    persist(next);
    render();
  }).catch(() => {});
}

async function reportFight(saved) {
  const board = toBoard(saved.board, saved.round, saved.level);
  await postSnapshot(board, saved.runId);
  if (saved.match?.source === 'player' && saved.match.id) await submitResult(saved.match.id);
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
    timer = setTimeout(step, 48);
  };
  step();
}

function showEvent(event) {
  if (event.kind === 'damage' || event.kind === 'heal') {
    const host = main.querySelector('[data-unit="' + (event.targetId || event.sourceId) + '"]');
    if (host) {
      const node = el('span', { class: 'float ' + (event.kind === 'heal' ? 'heal' : 'hit') }, event.kind === 'heal' ? '+' + event.amount : String(event.amount));
      host.append(node);
      setTimeout(() => node.remove(), 900);
    }
    if (event.kind === 'damage') sound.play('steel');
    else sound.play('heal');
  }
  const meter = event.targetId && main.querySelector('[data-unit="' + event.targetId + '"] .hp');
  if (event.kind === 'death' && meter) {
    meter.setAttribute('aria-valuenow', '0');
    meter.firstChild.style.width = '0%';
    meter.closest('.cell')?.classList.add('down');
  }
}

document.querySelector('#open-leaderboard').addEventListener('click', () => { void showLeaderboard(); });
ladder.querySelector('#close-leaderboard').addEventListener('click', () => ladder.close());
document.querySelector('#open-settings').addEventListener('click', () => {
  settings.querySelector('[name=sound]').checked = state.settings.sound;
  settings.querySelector('[name=motion]').checked = state.settings.motion;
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
window.addEventListener('pagehide', () => reportBalance(state));
render();
