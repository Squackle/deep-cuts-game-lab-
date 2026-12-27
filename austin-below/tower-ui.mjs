import { FLOORS, FOOTPRINTS, LOT, NEIGHBORHOODS } from './districts.mjs';
import { quoteBuild, towerProgress, towerUse } from './sandbox.mjs';
import { MANAGER, leaseCount, quoteOperation, towerCosts } from './tower-ops.mjs';
import { createTowerScene } from './tower-scene.mjs';
import { icon } from './icons.mjs';

const $ = id => document.getElementById(id);
const TOOLS = ['build', 'services', 'manager', 'metro'];

export function createTowerInterface({ city, getState, build, operate, openStation, money }) {
  const view = $('tower-view');
  const stage = $('tower-targets');
  const scene = createTowerScene($('tower-canvas'));
  const tools = [...view.querySelectorAll('[data-tower-tool]')];
  let lotId = null;
  let panel = null;
  let floor = null;
  let stats = null;
  let actions = [];
  let lastPanel = '';
  let lastReadout = '';
  let lastTargets = '';
  let lastLayout = '';

  function towerAction(name, glyph, type, option, construction = false) {
    const state = getState();
    const quote = construction ? quoteBuild(state, lotId, type, option) : quoteOperation(state, lotId, type, option);
    return { name, glyph, price: quote.price, blocked: quote.reason, fn: () => {
      if (construction) build(lotId, type, option);
      else operate(lotId, type, option);
    } };
  }

  function open(id) {
    const lot = LOT[id];
    lotId = id;
    panel = null;
    floor = null;
    lastPanel = '';
    lastTargets = '';
    lastLayout = '';
    view.hidden = false;
    view.parentElement.dataset.mode = 'tower';
    $('tower-area').textContent = NEIGHBORHOODS.find(zone => zone.id === lot.zone).name;
    $('tower-name').textContent = lot.name.endsWith('Tower') ? lot.name : `${lot.name} Tower`;
    message('Tap the roof to add a floor.');
    update();
    $('return-city').focus({ preventScroll: true });
  }

  function close() {
    lotId = null;
    panel = null;
    floor = null;
    view.hidden = true;
    delete view.parentElement.dataset.mode;
  }

  function message(value, warning = false) {
    $('tower-message').textContent = value;
    $('tower-message').classList.toggle('warn', warning);
  }

  function activate(next, index = null) {
    panel = next === panel && index === floor ? null : next;
    floor = (panel === 'floor') ? index : null;
    update();
  }

  function target(name, label, type, index = null) {
    const button = document.createElement('button');
    button.className = `tower-target ${type}`;
    button.type = 'button';
    button.setAttribute('aria-label', name);
    const caption = document.createElement('span');
    caption.textContent = label;
    caption.setAttribute('aria-hidden', 'true');
    button.append(caption);
    button.addEventListener('click', () => activate(type === 'roof' ? 'build' : type === 'lobby' ? 'manager' : 'floor', index));
    return button;
  }

  function rebuildTargets(property) {
    const signature = `${property.floors.join(',')}:${property.operations.leases.join(',')}:${stats.open}`;
    if (lastTargets === signature) return;
    lastTargets = signature;
    lastLayout = '';
    const floorTargets = property.floors.map((type, i) => {
      const plan = stats.floors[i];
      const status = !plan.ready ? 'needs utilities' : plan.leased ? 'leased' : 'vacant';
      return target(`Floor ${i + 1}, ${FLOORS[type].name}, ${status}`, `${String(i + 1).padStart(2, '0')} ${FLOORS[type].name}`, 'floor', i);
    });
    stage.replaceChildren(target('Roof, add floor', 'New floor', 'roof'), ...floorTargets,
      target('Lobby, building manager', 'Lobby', 'lobby'));
  }

  function updateReadout(property) {
    const operations = property.operations;
    const rented = leaseCount(property);
    const rent = stats.rent - towerCosts(property);
    const metrics = [
      ['key', `${rented}/${property.floors.length}`, 'Leased'],
      ['cash', money(rent), 'Monthly margin'],
      ['lift', Math.floor(operations.queue), 'Lift queue'],
      ['wrench', Math.round(operations.condition) + '%', 'Condition'],
    ];
    const signature = JSON.stringify(metrics);
    if (lastReadout === signature) return;
    lastReadout = signature;
    $('tower-readout').innerHTML = metrics.map(([glyph, value, label]) =>
      `<div title="${label}" aria-label="${label} ${value}">${icon(glyph)}<strong>${value}</strong><small>${label}</small></div>`).join('');
  }

  function content(property) {
    const state = getState();
    const ops = property.operations;
    if (panel === 'build') {
      return ['Add floor', `${property.floors.length} / ${FOOTPRINTS[property.footprint].floors} floors`,
        Object.entries(FLOORS).map(([type, item]) => towerAction(`Add ${item.name.toLowerCase()}`, item.icon, 'floor', type, true))];
    }
    if (panel === 'floor') {
      const type = FLOORS[property.floors[floor]];
      const plan = stats.floors[floor];
      if (!type || !plan) return null;
      const note = !plan.ready ? 'Utilities required' : plan.leased ? `${plan.occupied} occupants · ${money(plan.rent)}/mo` : `Vacant · ${plan.capacity} potential occupants`;
      return [`Floor ${floor + 1} · ${type.name}`, note,
        plan.leased ? [] : [towerAction(`Lease floor ${floor + 1}`, 'key', 'lease', floor)]];
    }
    if (panel === 'services') {
      const coverage = Math.min(property.power, property.water, property.lift * 3);
      return ['Utilities & upkeep', `${coverage} floors served`, [
        towerAction('Add power', 'power', 'power', null, true),
        towerAction('Add water', 'water', 'water', null, true),
        towerAction('Add elevator', 'lift', 'lift', null, true),
        towerAction('Repair building', 'wrench', 'repair'),
      ]];
    }
    if (panel === 'manager') {
      const note = ops.manager ? `Repairs ${money(ops.manager.spent)} / ${money(ops.manager.budget)} this month` :
        'Auto-leasing and scheduled repairs';
      return ['Building manager', note, ops.manager ? [
        ...MANAGER.budgets.map((budget, i) => ({
          ...towerAction(i === 0 ? 'Manual repairs' : `Maintenance budget ${money(budget)}`, 'wrench', 'policy', budget),
          caption: i ? money(budget) : 'Manual', active: ops.manager.budget === budget,
        })),
        towerAction('Dismiss manager', 'close', 'fire'),
      ] : [
        { ...towerAction('Hire building manager', 'manager', 'hire'), caption: `${money(MANAGER.hire)} · ${money(MANAGER.wage)}/mo` },
      ]];
    }
    if (panel === 'metro') {
      const status = towerProgress(state);
      const note = state.progress.metro ? 'Metro permit active' :
        `${status.floors}/${status.target} floors · ${status.leased}/${status.requiredLeases} leases · ${status.manager ? 'Manager hired' : 'Manager required'}`;
      return [state.progress.metro ? 'Metro access' : 'Earn the metro permit', note, state.progress.metro ? [
        { name: 'Open station tools at this tower', glyph: 'station', fn: () => openStation(lotId) },
      ] : []];
    }
    return null;
  }

  function renderPanel(property) {
    const detail = content(property);
    const signature = JSON.stringify(detail);
    actions = detail?.[2] ?? [];
    if (signature === lastPanel) return;
    lastPanel = signature;
    if (!detail) {
      $('tower-panel').replaceChildren();
      return;
    }
    const [heading, note] = detail;
    $('tower-panel').innerHTML = `<header><div><h3>${heading}</h3><p class="panel-note">${note}</p></div><button type="button" class="symbol close" aria-label="Close tower panel">${icon('close')}</button></header>` +
      (actions.length ? `<div class="actions">${actions.map((action, i) =>
        `<button type="button" class="action${action.active ? ' active' : ''}${action.blocked ? ' unavailable' : ''}" data-ops="${i}" aria-label="${action.name}" title="${action.name}${action.blocked ? ' · ' + action.blocked : ''}">${icon(action.glyph)}${action.caption || action.price ? `<span>${action.caption ?? money(action.price)}</span>` : ''}</button>`
      ).join('')}</div>` : '');
  }

  function update() {
    if (!lotId) return;
    const state = getState();
    const property = state.holdings[lotId];
    stats = towerUse(state, lotId);
    rebuildTargets(property);
    updateReadout(property);
    renderPanel(property);
    for (const button of tools) {
      button.setAttribute('aria-pressed', String(panel === button.dataset.towerTool));
      button.classList.toggle('locked', button.dataset.towerTool === 'metro' && !state.progress.metro);
    }
    for (const [i, button] of [...stage.children].entries()) {
      button.setAttribute('aria-pressed', String(i === 0 ? panel === 'build' :
        i === stage.children.length - 1 ? panel === 'manager' : panel === 'floor' && floor === i - 1));
    }
  }

  function draw() {
    if (!lotId) return;
    const layout = scene.draw(getState(), lotId, stats, panel === 'floor' ? floor : panel === 'build' ? 'roof' : null);
    const rectangles = [layout.roof, ...layout.floors, layout.lobby];
    const signature = JSON.stringify(rectangles);
    if (signature === lastLayout) return;
    lastLayout = signature;
    for (const [i, rectangle] of rectangles.entries()) {
      const button = stage.children[i];
      if (button) Object.assign(button.style, { left: `${rectangle.x}px`, top: `${rectangle.y}px`,
        width: `${rectangle.w}px`, height: `${rectangle.h}px` });
    }
  }

  for (const button of tools) button.addEventListener('click', () => activate(button.dataset.towerTool));
  $('return-city').addEventListener('click', city);
  $('tower-panel').addEventListener('click', event => {
    if (event.target.closest('.close')) {
      panel = null;
      floor = null;
      update();
      return;
    }
    const button = event.target.closest('[data-ops]');
    if (button) actions[Number(button.dataset.ops)]?.fn();
  });

  return { open, close, update, draw, message, active: () => Boolean(lotId), openPanel: name => {
    if (TOOLS.includes(name)) activate(name);
  } };
}
