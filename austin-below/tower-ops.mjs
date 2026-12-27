import { FLOORS, FOOTPRINTS } from './districts.mjs';

export const MANAGER = { hire: 125, wage: 38, budgets: [0, 60, 120], leaseDelay: 4 };
export const REPAIR = 28;

export function newOperations(leases = []) {
  return { leases, manager: null, condition: 100, queue: 0, visitors: 0, elevator: 0, clock: 0 };
}

export function newProgress() {
  return { lead: null, portfolio: false, metro: false };
}

export function servicedFloors(property) {
  return Math.min(property.floors.length, property.power, property.water, property.lift * 3);
}

export function leaseCount(property) {
  return (property.operations?.leases ?? []).slice(0, servicedFloors(property)).filter(Boolean).length;
}

export function towerCosts(property) {
  return (property.footprint ? 8 + property.floors.length * 4 : 2) + (property.operations?.manager ? MANAGER.wage : 0);
}

export function progressStatus(state, operatingRent) {
  const property = state.holdings[state.progress.lead];
  if (!property?.footprint) return { floors: 0, target: 6, leased: 0, requiredLeases: 5, manager: false, margin: 0 };
  const target = Math.min(6, FOOTPRINTS[property.footprint].floors);
  return {
    floors: property.floors.length, target, leased: leaseCount(property),
    requiredLeases: Math.ceil(target * .75), manager: Boolean(property.operations?.manager),
    margin: operatingRent - towerCosts(property),
  };
}

export function refreshProgress(state, operatingRent) {
  const status = progressStatus(state, operatingRent);
  const professional = status.manager && status.margin > 0;
  if (professional && status.leased >= 3) state.progress.portfolio = true;
  if (professional && status.floors >= status.target && status.leased >= status.requiredLeases) state.progress.metro = true;
  return status;
}

export function quoteOperation(state, id, what, floor) {
  const property = state.holdings[id];
  if (!property?.footprint) return { reason: 'Build the tower foundation first', price: 0 };
  const ops = property.operations;
  let reason = '';
  let price = 0;
  if (what === 'lease') {
    if (!Number.isInteger(floor) || !Object.hasOwn(FLOORS, property.floors[floor])) reason = 'Select a completed floor first';
    else if (ops.leases[floor]) reason = 'This floor is already leased';
    else if (floor >= servicedFloors(property)) reason = 'Add power, water, and elevator coverage first';
  } else if (what === 'hire') {
    price = MANAGER.hire;
    if (ops.manager) reason = 'This tower has a manager';
    else if (property.floors.length < 2) reason = 'Build two floors before hiring a manager';
  } else if (what === 'fire') {
    if (!ops.manager) reason = 'This tower has no manager';
  } else if (what === 'policy') {
    if (!ops.manager) reason = 'Hire a manager first';
    else if (!MANAGER.budgets.includes(floor)) reason = 'Choose a maintenance budget';
  } else if (what === 'repair') {
    price = REPAIR;
    if (ops.condition >= 98) reason = 'The building is already in good condition';
  } else reason = 'Choose a tower action';
  return { reason: reason || (price > 0 && state.cash < price ? 'Insufficient cash' : ''), price };
}

export function operateTower(state, id, what, floor) {
  const quote = quoteOperation(state, id, what, floor);
  if (quote.reason) return { ok: false, ...quote };
  const ops = state.holdings[id].operations;
  state.cash -= quote.price;
  switch (what) {
    case 'lease':
      ops.leases[floor] = true;
      break;
    case 'hire':
      ops.manager = { budget: 60, spent: 0, leaseClock: 0 };
      break;
    case 'fire':
      ops.manager = null;
      break;
    case 'policy':
      ops.manager.budget = floor;
      break;
    case 'repair':
      ops.condition = Math.min(100, ops.condition + 38);
      break;
  }
  return { ok: true, price: quote.price };
}

export function tickTowerOperations(state, id, seconds, occupants) {
  const property = state.holdings[id];
  if (!property.footprint) return;
  const ops = property.operations;
  const served = servicedFloors(property);
  const leases = leaseCount(property);
  ops.clock += seconds;
  const liftDelay = Math.max(1.4, 2.6 + served * .14 - (property.lift - 1) * .27);
  if (ops.clock >= liftDelay) {
    const passengers = Math.min(Math.floor(ops.queue), 8 * property.lift);
    ops.visitors += passengers;
    ops.queue -= passengers;
    ops.elevator = served ? (Math.round(ops.visitors + state.age) % served) + 1 : 0;
    ops.clock -= liftDelay;
  }
  const rush = Math.sin(state.age * .15 - .4) > .35 ? 1.45 : .72;
  const volume = occupants.homes + occupants.jobs + occupants.shops;
  ops.queue = Math.min(84, ops.queue + volume * .05 * (leases > 0 ? rush : 0) * seconds);
  ops.condition = Math.max(18, ops.condition - (volume * .0019 + leases * .022) * seconds);
  if (!ops.manager) return;
  ops.manager.leaseClock += seconds;
  if (ops.manager.leaseClock >= MANAGER.leaseDelay) {
    const vacancy = property.floors.findIndex((_, i) => i < served && !ops.leases[i]);
    if (vacancy >= 0) ops.leases[vacancy] = true;
    ops.manager.leaseClock %= MANAGER.leaseDelay;
  }
  const threshold = ops.manager.budget >= 120 ? 86 : 65;
  if (ops.condition < threshold && ops.manager.spent + REPAIR <= ops.manager.budget && state.cash >= REPAIR) {
    operateTower(state, id, 'repair');
    ops.manager.spent += REPAIR;
  }
}
