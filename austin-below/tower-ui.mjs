import { FLOORS, FOOTPRINTS, LOT, NEIGHBORHOODS, floorPrice, liftFloors } from './districts.mjs';
import { heightLimit } from './city.mjs';
import { quoteBuild, towerProgress, towerUse } from './sandbox.mjs';
import { NEEDS, TENANTS, TERM, maxStars, needScores, offers, starChecks, towerFacts } from './tenants.mjs';
import { MANAGER, hourOf, leaseCount, quoteOperation, towerCosts } from './tower-ops.mjs';
import { createTowerScene } from './tower-scene.mjs';
import { icon } from './icons.mjs';

const $ = id => document.getElementById(id);
const TOOLS = ['build', 'services', 'manager', 'metro', 'stars'];
const pct = value => `${Math.round(value * 100)}%`;
const checkList = checks => `<ul class="checks">${checks.map(check =>
  `<li class="${check.ok ? 'ok' : ''}" title="${check.name}" aria-label="${check.name} ${check.value}${check.ok ? ', done' : ''}">${icon(check.icon)}<span>${check.value}</span>${icon(check.ok ? 'check' : 'close')}</li>`).join('')}</ul>`;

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
  let area = '';
  // A tall tower scrolls (stage is the scroll box); it opens at the street.
  let toStreet = true;
  let contentHeight = 0;
  // Floors added per tap: real towers go up by the dozen, so the roof builds 1, 5 or 10 at once.
  const BATCHES = [1, 5, 10];
  let batch = 1;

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
    toStreet = true;
    view.hidden = false;
    view.parentElement.dataset.mode = 'tower';
    area = NEIGHBORHOODS.find(zone => zone.id === lot.zone).name;
    $('tower-area').textContent = area;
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
    const moods = property.operations.leases.map(tenant => tenant ? (tenant.mood < .45 ? 'low' : 'ok') : '');
    const signature = `${property.floors.join(',')}:${moods.join(',')}:${stats.open}`;
    if (lastTargets === signature) return;
    lastTargets = signature;
    lastLayout = '';
    const floorTargets = property.floors.map((type, i) => {
      const plan = stats.floors[i];
      const tenant = property.operations.leases[i];
      const status = !plan.ready ? 'needs utilities' : tenant ? (moods[i] === 'low' ? 'unhappy' : 'leased') : 'vacant';
      const button = target(`Floor ${i + 1}, ${FLOORS[type].name}, ${status}`,
        `${String(i + 1).padStart(2, '0')} ${tenant ? TENANTS[tenant.type].name : FLOORS[type].name}`, 'floor', i);
      if (moods[i] === 'low') button.insertAdjacentHTML('beforeend', `<i class="mood-flag">${icon('frown')}</i>`);
      return button;
    });
    stage.replaceChildren(target('Roof, add floor', 'New floor', 'roof'), ...floorTargets,
      target('Lobby, building manager', 'Lobby', 'lobby'));
  }

  function updateReadout(property) {
    const operations = property.operations;
    const rented = leaseCount(property);
    const rent = stats.rent - towerCosts(property);
    const facts = towerFacts(getState(), lotId);
    const metrics = [
      ['star', `${operations.stars}★`, 'Rating'],
      ['key', `${rented}/${property.floors.length}`, 'Leased'],
      ['cash', money(rent), 'Monthly margin'],
      ['smile', rented ? pct(facts.mood) : '–', 'Happiness'],
      ['lift', Math.floor(operations.queue), 'Elevator queue'],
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
      const room = Math.max(1, Math.min(batch, heightLimit(state, lotId) - property.floors.length));
      return ['Add floor', `${property.floors.length} / ${heightLimit(state, lotId)} floors`, [
        { name: `Floors per tap: ${batch}`, glyph: 'cutaway', caption: `×${batch}`, active: batch > 1, fn: () => {
          batch = BATCHES[(BATCHES.indexOf(batch) + 1) % BATCHES.length];
          update();
        } },
        ...Object.keys(FLOORS).map(type => {
          const action = towerAction(`Add ${room > 1 ? `${room} floors of ` : ''}${FLOORS[type].name.toLowerCase()}`, FLOORS[type].icon, 'floor', type, true);
          const price = floorPrice(property.footprint, type) * room;
          return { ...action, price, fn: () => {
            for (let i = 0; i < room; i++) {
              const before = getState().holdings[lotId].floors.length;
              build(lotId, 'floor', type);
              if (getState().holdings[lotId].floors.length === before) break;
            }
          } };
        })]];
    }
    if (panel === 'floor') {
      const type = FLOORS[property.floors[floor]];
      const plan = stats.floors[floor];
      if (!type || !plan) return null;
      const tenant = property.operations.leases[floor];
      if (!plan.ready) return [`Floor ${floor + 1} · ${type.name}`, 'Add power, water or an elevator to open it', []];
      if (property.floors[floor] === 'parking') return [`Floor ${floor + 1} · Parking`, `${Math.round(FLOORS.parking.spaces * FOOTPRINTS[property.footprint].scale)} spaces · tower ${property.operations.drivers ?? 0} drivers / ${property.operations.cars ?? 0} spaces`, []];
      if (tenant) {
        const scores = needScores(state, lotId, floor);
        const needs = `<ul class="checks needs">${NEEDS.map((need, n) => TENANTS[tenant.type].needs[n] ?
          `<li class="${scores[n] >= .6 ? 'ok' : scores[n] < .35 ? 'bad' : ''}" title="${need.name}" aria-label="${need.name} ${pct(scores[n])}">${icon(need.icon)}<span>${pct(scores[n])}</span></li>` : '').join('')}</ul>`;
        return [`${TENANTS[tenant.type].name} · floor ${floor + 1}`,
          `${pct(tenant.mood)} happy · ${money(plan.rent)}/mo · lease ${tenant.months}/${TERM} mo`, [], needs];
      }
      return [`Floor ${floor + 1} · ${type.name}`, 'Pick a tenant · rent · happiness', offers(state, lotId, floor).map(offer => ({
        ...towerAction(`Lease to ${TENANTS[offer.type].name}, ${money(offer.rent)} a month, ${pct(offer.mood)} happy`, TENANTS[offer.type].icon, 'lease', { floor, type: offer.type }),
        caption: `${money(offer.rent)} · ${pct(offer.mood)}`,
      }))];
    }
    if (panel === 'stars') {
      const stars = property.operations.stars;
      const top = maxStars(property.footprint);
      const facts = towerFacts(state, lotId);
      if (stars >= top) return [`${stars}★ · top rating`, stars < 5 ? 'Build a taller footprint for more stars' : 'The best address in Austin', [], checkList(starChecks(facts, stars))];
      return [`${stars}★ → ${stars + 1}★`, `Rent ×${(.9 + .05 * (stars + 1)).toFixed(2)} at ${stars + 1}★`, [], checkList(starChecks(facts, stars + 1))];
    }
    if (panel === 'services') {
      const coverage = Math.min(property.power, property.water, liftFloors(property));
      const fails = property.operations.fails ?? 0;
      const ops = property.operations;
      return ['Utilities & upkeep', `${coverage} floors served · ${Math.round(ops.condition)}% condition · cars ${ops.drivers ?? 0}/${ops.cars ?? 0}${fails ? ` · ${fails}/3 failed inspections` : ''}`, [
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
      return [state.progress.metro ? 'Metro access' : 'Metro permit', state.progress.metro ? 'Permit active' : 'Granted at month end', state.progress.metro ? [
        { name: 'Open station tools at this tower', glyph: 'station', fn: () => openStation(lotId) },
      ] : [], state.progress.metro ? '' : checkList(status.checks)];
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
    const [heading, note, , extra = ''] = detail;
    $('tower-panel').innerHTML = `<header><div><h3>${heading}</h3><p class="panel-note">${note}</p></div><button type="button" class="symbol close" aria-label="Close tower panel">${icon('close')}</button></header>` +
      (actions.length ? `<div class="actions">${actions.map((action, i) =>
        `<button type="button" class="action${action.active ? ' active' : ''}${action.blocked ? ' unavailable' : ''}" data-ops="${i}" aria-label="${action.name}" title="${action.name}${action.blocked ? ' · ' + action.blocked : ''}">${icon(action.glyph)}${action.caption || action.price ? `<span>${action.caption ?? money(action.price)}</span>` : ''}</button>`
      ).join('')}</div>` : '') + extra;
  }

  function update() {
    if (!lotId) return;
    const state = getState();
    const property = state.holdings[lotId];
    stats = towerUse(state, lotId);
    const hour = hourOf(state);
    const clock = `${area} · ${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor(hour % 1 * 4) * 15).padStart(2, '0')}`;
    if ($('tower-area').textContent !== clock) $('tower-area').textContent = clock;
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
    const layout = scene.draw(getState(), lotId, stats, panel === 'floor' ? floor : panel === 'build' ? 'roof' : null,
      toStreet ? null : stage.scrollTop);
    if (layout.content !== contentHeight) {
      contentHeight = layout.content;
      stage.style.setProperty('--content-h', `${contentHeight}px`);
    }
    if (toStreet) {
      stage.scrollTop = layout.extra;
      toStreet = false;
    }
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
