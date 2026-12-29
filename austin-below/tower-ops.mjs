import { FLOORS, FOOTPRINTS, MONTH_SECONDS, floorPrice } from './districts.mjs';
import { demandAt, market } from './city.mjs';
import { builtFloors } from './construction.mjs';
import { AUTO, TENANTS, TERM, bestOffer, liftDelay, moodFor, needScores, newTenant, offers, rentFor, starsFor, towerFacts, transitScore } from './tenants.mjs';

export const MANAGER = { hire: 250, wage: 25, budgets: [0, 80, 160], leaseDelay: 8 };
export const REPAIR = 40;
// Floors of each kind a downtown tower signs in a month at full demand. Apartments lease up
// about a floor a month; offices take years to fill; condos sell over months; affordable homes
// have waitlists.
export const LEASE_UP = { apartments: 1, offices: .4, retail: .35, hotel: .6, condos: .5, affordable: 2 };
export const DAY = MONTH_SECONDS / 2;

export function newOperations(leases = []) {
  return { leases, manager: null, condition: 100, queue: 0, wait: 0, visitors: 0, elevator: 0, clock: 0, stars: 0, fails: 0 };
}

export function newProgress() {
  return { lead: null, portfolio: false, metro: false };
}

// Hour of the day, 0 to 24. A game month holds two days; play starts at 6:00.
export function hourOf(state) {
  return ((state.age / DAY) * 24 + 6) % 24;
}

export function rushOf(hour) {
  if ((hour >= 7 && hour < 9.5) || (hour >= 16.5 && hour < 19)) return 1.6;
  if (hour >= 11.5 && hour < 13.5) return 1.1;
  if (hour >= 22 || hour < 6) return .15;
  return .6;
}

export function servicedFloors(property) {
  return Math.min(builtFloors(property), property.power, property.water, property.lift * 3);
}

export function leaseCount(property) {
  return (property.operations?.leases ?? []).slice(0, servicedFloors(property)).filter(Boolean).length;
}

// Monthly running costs: Travis County property tax (about 1.2% of what the floor cost, a year) and upkeep on
// every finished floor, leased or not, plus the lobby, security and any manager.
export function towerCosts(property) {
  if (!property.footprint) return 2 + (property.reno ? property.reno.floors * RENO.upkeep : 0);
  const scale = FOOTPRINTS[property.footprint].scale;
  const built = property.floors.slice(0, builtFloors(property));
  return Math.round(12 * scale + towerTax(property) + built.length * 4 * scale) + (property.operations?.manager ? MANAGER.wage : 0);
}

export function towerTax(property) {
  if (!property.footprint) return 0;
  return property.floors.slice(0, builtFloors(property)).reduce((sum, type) => sum + floorPrice(property.footprint, type) * .001, 0);
}

// Floors of a kind that are open, empty and waiting for a tenant or buyer. Condos still being
// built count too: buyers sign presale contracts off the plans.
function vacancies(property, kind) {
  const served = servicedFloors(property);
  const built = builtFloors(property);
  const presold = property.operations.presales ?? {};
  return property.floors.filter((floor, i) => floor === kind && (i < served ? !property.operations.leases[i] :
    kind === 'condos' && i >= built && !presold[i])).length;
}

// A buyer puts down 20% when signing off the plans and pays the rest when the floor opens.
export const PRESALE_DEPOSIT = .2;
// Renovating an old low-rise: cost and upkeep per floor ($k), months of work, and rent per floor at full demand.
export const RENO = { price: 1500, months: 2, rent: 26, upkeep: 7 };

function condoPrice(state, scale, mood) {
  return Math.round(FLOORS.condos.sale * scale * market(state, 'condos') * (.85 + .3 * mood) / 5) * 5;
}

export const leadsFor = (property, kind) => property.operations?.leads?.[kind] ?? 0;

export function progressStatus(state, operatingRent) {
  const property = state.holdings[state.progress.lead];
  if (!property?.footprint) return { stars: 0, target: 2, leased: 0, manager: false, margin: 0, checks: permitChecks(0, false, 0) };
  const margin = operatingRent - towerCosts(property);
  const stars = property.operations.stars ?? 0;
  const manager = Boolean(property.operations.manager);
  return { stars, target: 2, leased: leaseCount(property), manager, margin, checks: permitChecks(stars, manager, margin) };
}

export function permitChecks(stars, manager, margin) {
  return [
    { id: 'stars', icon: 'star', ok: stars >= 2, value: `${stars}/2★`, name: 'First tower rated 2 stars' },
    { id: 'manager', icon: 'manager', ok: manager, value: manager ? '1' : '0', name: 'Manager hired' },
    { id: 'margin', icon: 'cash', ok: margin > 0, value: margin > 0 ? '+' : '−', name: 'Tower earns more than it costs' },
  ];
}

// The metro permit is granted at a month's settlement, so the rating has to hold.
export function refreshProgress(state, operatingRent, settling = false) {
  const status = progressStatus(state, operatingRent);
  const professional = status.manager && status.margin > 0;
  if (professional && status.leased >= 3) state.progress.portfolio = true;
  if (settling && status.checks.every(check => check.ok)) state.progress.metro = true;
  return status;
}

export function quoteOperation(state, id, what, floor) {
  const property = state.holdings[id];
  if (!property?.footprint) return { reason: 'Build the tower foundation first', price: 0 };
  const ops = property.operations;
  let reason = '';
  let price = 0;
  if (what === 'lease') {
    const index = floor?.floor ?? floor;
    if (!Number.isInteger(index) || !property.floors[index]) reason = 'Select a completed floor first';
    else if (ops.leases[index]) reason = 'This floor is already leased';
    else if (property.floors[index] === 'parking') reason = 'Parking floors hold cars, not tenants';
    else if (index >= builtFloors(property)) reason = 'Still under construction';
    else if (index >= servicedFloors(property)) reason = 'Add power, water, and elevator coverage first';
    else if (leadsFor(property, property.floors[index]) < 1) reason = 'No one is looking yet';
    else if (floor?.type && !offers(state, id, index).some(offer => offer.type === floor.type)) reason = 'That tenant is no longer looking';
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
    price = Math.round((REPAIR + 12 * builtFloors(property)) * FOOTPRINTS[property.footprint].scale);
    if (ops.condition >= 98) reason = 'The building is already in good condition';
  } else reason = 'Choose a tower action';
  return { reason: reason || (price > 0 && state.cash < price ? 'Insufficient cash' : ''), price };
}

// A lease takes a floor index, or { floor, type } to sign one of the offered tenants.
export function operateTower(state, id, what, floor) {
  const quote = quoteOperation(state, id, what, floor);
  if (quote.reason) return { ok: false, ...quote };
  const ops = state.holdings[id].operations;
  state.cash -= quote.price;
  switch (what) {
    case 'lease': {
      const index = floor?.floor ?? floor;
      const offer = floor?.type ? offers(state, id, index).find(item => item.type === floor.type) : bestOffer(state, id, index);
      ops.leases[index] = newTenant(offer.type, offer.mood);
      ops.leads[state.holdings[id].floors[index]] -= 1;
      return { ok: true, price: 0, tenant: offer.type };
    }
    case 'hire':
      ops.manager = { budget: 80, spent: 0, leaseClock: 0 };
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

export function floorRent(state, id, i) {
  const tenant = state.holdings[id].operations.leases[i];
  return tenant ? rentFor(state, id, i, tenant) : 0;
}

export function tickTowerOperations(state, id, seconds, occupants) {
  const property = state.holdings[id];
  if (!property.footprint) return;
  const ops = property.operations;
  const served = servicedFloors(property);
  const leases = leaseCount(property);
  ops.clock += seconds;
  const delay = liftDelay(property);
  if (ops.clock >= delay) {
    const passengers = Math.min(Math.floor(ops.queue), 8 * property.lift);
    ops.visitors += passengers;
    ops.queue -= passengers;
    ops.elevator = served ? (Math.round(ops.visitors + state.age) % served) + 1 : 0;
    ops.clock -= delay;
  }
  const rush = rushOf(hourOf(state));
  const volume = occupants.homes + occupants.jobs + occupants.shops;
  ops.queue = Math.min(84, ops.queue + volume * .025 * (leases > 0 ? rush : 0) * seconds);
  ops.wait = (ops.wait ?? 0) + (ops.queue - (ops.wait ?? 0)) * Math.min(1, seconds * .1);
  ops.condition = Math.max(18, ops.condition - (volume * .0019 + leases * .022) * seconds);

  const transit = transitScore(state, id);
  // Drivers need street space or parking; the metro takes the rest. Big towers without it feel cut off.
  const parking = property.floors.filter((floor, i) => floor === 'parking' && i < served).length;
  const scale = FOOTPRINTS[property.footprint].scale;
  ops.cars = Math.round((30 + parking * FLOORS.parking.spaces) * scale);
  ops.drivers = Math.round((occupants.homes + occupants.jobs) * (1 - .7 * transit));
  const fit = ops.drivers ? Math.min(1, ops.cars / ops.drivers) : 1;
  ops.access = transit + (1 - transit) * .6 * fit;
  // Prospects arrive with demand and the market, only while there's an empty floor to show them.
  ops.leads ??= {};
  for (const [kind, pace] of Object.entries(LEASE_UP)) {
    const open = vacancies(property, kind);
    if (!open) {
      ops.leads[kind] = Math.min(ops.leads[kind] ?? 0, 0);
      continue;
    }
    const demand = demandAt(state, id, FLOORS[kind].demand) * market(state, kind) * (.7 + .3 * transit);
    ops.leads[kind] = Math.min(open, (ops.leads[kind] ?? 0) + pace * demand * seconds / MONTH_SECONDS);
  }
  ops.presales ??= {};
  const built = builtFloors(property);
  for (const [i, floor] of property.floors.entries()) {
    if (floor === 'condos' && i >= built && !ops.presales[i] && ops.leads.condos >= 1) {
      // Presale: a contract and deposit now, at today's price.
      const price = condoPrice(state, scale, .7);
      ops.presales[i] = price;
      ops.leads.condos -= 1;
      const deposit = Math.round(price * PRESALE_DEPOSIT);
      state.cash += deposit;
      state.news?.push({ text: `Condos on floor ${i + 1} presold · +$${(deposit / 1000).toFixed(2)}M`, id, sale: deposit });
      continue;
    }
    if (i >= served || ops.leases[i] || !AUTO[floor]) continue;
    const presold = floor === 'condos' ? ops.presales[i] : 0;
    if (!presold && ops.leads[floor] < 1) continue;
    const mood = moodFor(AUTO[floor], needScores(state, id, i, transit), ops.condition);
    ops.leases[i] = newTenant(AUTO[floor], mood);
    if (!presold) ops.leads[floor] -= 1;
    if (floor === 'condos') {
      const sale = presold ? presold - Math.round(presold * PRESALE_DEPOSIT) : condoPrice(state, scale, mood);
      delete ops.presales[i];
      state.cash += sale;
      state.news?.push({ text: `Condos on floor ${i + 1} sold · +$${(sale / 1000).toFixed(2)}M`, id, sale });
    }
  }
  const ease = Math.min(1, seconds * .08);
  for (const [i, tenant] of ops.leases.entries()) {
    if (!tenant || !TENANTS[tenant.type]) continue;
    const target = i < served ? moodFor(tenant.type, needScores(state, id, i, transit), ops.condition) : .05;
    tenant.mood += (target - tenant.mood) * ease;
  }
  ops.stars = starsFor(towerFacts(state, id, transit), property.footprint);

  if (!ops.manager) return;
  ops.manager.leaseClock += seconds;
  if (ops.manager.leaseClock >= MANAGER.leaseDelay) {
    const vacancy = property.floors.findIndex((floor, i) => i < served && !ops.leases[i] && floor !== 'parking' && !AUTO[floor] && ops.leads[floor] >= 1);
    if (vacancy >= 0) operateTower(state, id, 'lease', vacancy);
    ops.manager.leaseClock %= MANAGER.leaseDelay;
  }
  const threshold = ops.manager.budget >= MANAGER.budgets.at(-1) ? 86 : 65;
  const repair = quoteOperation(state, id, 'repair');
  if (ops.condition < threshold && !repair.reason && ops.manager.spent + repair.price <= ops.manager.budget) {
    operateTower(state, id, 'repair');
    ops.manager.spent += repair.price;
  }
}

// Month end: leases age, unhappy tenants leave, and every sixth month brings an inspection.
export function settleTowerMonth(state, id, month, news) {
  const property = state.holdings[id];
  if (!property.footprint) return;
  const ops = property.operations;
  for (const [i, tenant] of ops.leases.entries()) {
    if (!tenant) continue;
    tenant.months++;
    if (TENANTS[tenant.type].stays) continue;
    tenant.low = tenant.mood < .25 ? tenant.low + 1 : 0;
    const name = TENANTS[tenant.type].name;
    if (tenant.low >= 2) {
      ops.leases[i] = null;
      news.push({ text: `${name} broke their lease on floor ${i + 1}`, warn: true, id });
    } else if (tenant.months >= TERM) {
      if (tenant.mood >= .5) tenant.months = 0;
      else {
        ops.leases[i] = null;
        news.push({ text: `${name} moved out of floor ${i + 1}`, warn: true, id });
      }
    }
  }
  if (ops.manager) ops.manager.spent = 0;
  if (month % 6 === 0) {
    if (ops.condition < 50) {
      const fine = Math.round(60 * FOOTPRINTS[property.footprint].scale);
      state.cash -= fine;
      ops.fails = (ops.fails ?? 0) + 1;
      news.push({ text: `Inspection failed · ${ops.fails}/3 · fined`, warn: true, id, fine });
    } else ops.fails = 0;
  }
}
