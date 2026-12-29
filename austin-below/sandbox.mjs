import { COLORS, FLOORS, FOOTPRINTS, HEIGHT, LINE_NAMES, LOT, MONTH_SECONDS, PARCELS, POINTS, WIDTH, coord, distance } from './districts.mjs';
import { CORRIDOR_FLOORS, demandAt, existingOf, heightLimit, inViewCorridor, landPrice, market, rivalMonth } from './city.mjs';
import { EQUITY, appraise, building, loanPayment, loansOf, migrateLoans, newFinance, partnerShare, payLoans, quotePartner, refiSize,
  settleFinance, stabilized, takeLoan, takePartner, totalDebt } from './finance.mjs';
import { builtFloors, permitMonths, tickConstruction } from './construction.mjs';
import { checkScenario, scenarioById } from './scenarios.mjs';
import { TENANTS, bestStars, newTenant, tenantsFor, transitScore } from './tenants.mjs';
import { walkPath } from './streets.mjs';
import { HOMES, UNITS, fillPlan, fitAt, floorCost, newFloor, placeUnit, share, shellPrice, unitAt, unitPrice } from './units.mjs';
export { shellPrice, unitPrice };
import { MAX_GARAGE, RENO, unitRent, newOperations, newProgress, progressStatus, refreshProgress, servicedFloors, settleTowerMonth, tickTowerOperations, towerCosts, towerTax } from './tower-ops.mjs';

export const SAVE_VERSION = 8;
export const SANDBOX = { equity: EQUITY, rivals: 'normal', relaxed: false };
// Tower systems scale with the floor plate; metro pieces are the game's own small-scale costs.
export const COST = { power: 900, water: 750, lift: 1200, entrance: 145, concourse: 130, platform: 225, parking: 145, bridge: 165, canopy: 95, elevator: 190, escalator: 105, extension: 165 };
const SPEED = 2.3;
const DWELL = 1.6;
const WEIGHT = 3;

export function siteNeedsClearing(state, id) {
  return Boolean(existingOf(state, id) && !state.holdings[id]?.cleared);
}

export function newSandbox(settings = {}) {
  const mode = { kind: 'sandbox', ...SANDBOX, ...settings, startMonth: 1 };
  return {
    version: SAVE_VERSION, cash: mode.equity ?? EQUITY, debt: 0, loans: [], month: 1, age: 0, holdings: {}, progress: newProgress(), mode, boughtOut: 0, result: null,
    stations: {}, lines: [], bridges: [], people: [], serial: 0, spawnClock: 0,
    trips: 0, transfers: 0, bridgeTrips: 0, sales: 0, receipt: null,
    finance: newFinance(), news: [], over: null, rivals: {},
  };
}

export function loadSandbox(raw) {
  try {
    const state = JSON.parse(raw);
    if (![2, 3, 4, 5, 6, 7, SAVE_VERSION].includes(state?.version) || !Number.isFinite(state.cash) ||
        !state.holdings || !state.stations || !Array.isArray(state.lines) ||
        !Array.isArray(state.bridges) || !Array.isArray(state.people)) return newSandbox();
    if (state.version === 2) {
      state.version = 3;
      const towers = Object.entries(state.holdings).filter(([, property]) => property.footprint);
      state.progress = {
        lead: towers[0]?.[0] ?? null, portfolio: towers.length > 1,
        metro: Object.keys(state.stations).length > 0 || state.lines.length > 0,
      };
      for (const [, property] of towers) {
        property.operations = { ...newOperations(), leases: property.floors.map(() => true) };
      }
    }
    const oldMap = state.version < 7;
    const oldFloors = state.version < 8;
    if (state.version === 3) migrateTenants(state);
    state.rivals ??= {};
    state.mode ??= { kind: 'sandbox', ...SANDBOX, startMonth: 1 };
    state.boughtOut ??= 0;
    state.result ??= null;
    if (oldMap) migrateMap(state);
    if (oldFloors) migrateUnits(state);
    migrateLoans(state);
    for (const [id, property] of Object.entries(state.holdings)) {
      // Saves from before construction took time: what was there is finished, and its cost is its basis.
      if (property.footprint) property.built ??= property.floors.length;
      property.basis ??= estimateBasis(state, id);
      delete property.hearing;
    }
    state.version = SAVE_VERSION;
    return state;
  } catch {
    // Invalid local data can be replaced by a fresh sandbox.
  }
  return newSandbox();
}

function estimateBasis(state, id) {
  const property = state.holdings[id];
  if (!LOT[id]) return 0;
  const tower = property.footprint ? FOOTPRINTS[property.footprint].price + garageCost(property) +
    property.floors.reduce((sum, floor) => sum + floorCost(property.footprint, floor), 0) : 0;
  return LOT[id].cost + tower;
}

// Alpha 0.3 leases were plain flags. Each becomes a starter tenant for its floor.
function migrateTenants(state) {
  state.finance = newFinance();
  state.news = [];
  state.over = null;
  for (const property of Object.values(state.holdings)) {
    if (!property.footprint) continue;
    const ops = property.operations;
    Object.assign(ops, { wait: ops.queue ?? 0, stars: 0, fails: 0 }, ops);
    ops.leases = property.floors.map((floor, i) => ops.leases[i] && floor !== 'parking' ? newTenant(tenantsFor(floor, 1)[0], .6) : null);
  }
}

// Before 1.1 each floor had one use. Each floor becomes a row of units of that use, and each unit
// keeps the floor's tenant. Parking floors become garage levels under the lobby.
export function migrateUnits(state) {
  for (const property of Object.values(state.holdings)) {
    const floors = property.floors ?? [];
    const leases = property.operations?.leases ?? [];
    property.floors = [];
    property.garage = 0;
    if (property.operations) delete property.operations.leases;
    for (const [i, type] of floors.entries()) {
      if (typeof type !== 'string') {
        if (type?.units) property.floors.push(type);
        continue;
      }
      if (type === 'parking' && property.garage < MAX_GARAGE) {
        property.garage++;
        continue;
      }
      property.floors.push(newFloor());
      if (!UNITS[type]) continue;
      const at = property.floors.length - 1;
      const tenant = leases[i];
      const min = TENANTS[tenant?.type]?.min ?? 0;
      // A tenant who needs a wide unit gets units that wide; the rest get the usual mix.
      const main = UNITS[type].sizes[Math.floor((UNITS[type].sizes.length - 1) / 2)];
      const prefer = min > main ? UNITS[type].sizes.find(size => size >= min) : null;
      for (const plan of fillPlan(property, at, type, prefer)) {
        const ref = placeUnit(property, at, plan.type, plan.w, plan.at);
        if (!tenant || !TENANTS[tenant.type]) continue;
        const fits = (TENANTS[tenant.type].min ?? 0) <= plan.w;
        unitAt(property, ref).tenant = { ...tenant, type: fits ? tenant.type : tenantsFor(type, 1, plan.w)[0] };
      }
    }
  }
}

// Saves before version 7 were made on the old made-up map. The named lots keep their names on the
// real map; every other lot moves to the real block in the same part of town (a straight fit through
// the named lots' old and new places), and metro tunnels are re-dug between the moved stations.
const OLD_PLACES = {
  'ut-west': [5, 3], 'ut-east': [13, 3], drag: [7, 5], 'capitol-west': [8, 8], 'capitol-east': [15, 8],
  medical: [17, 5], 'west-sixth': [3, 11], seaholm: [4, 16], library: [6, 16], warehouse: [8, 14],
  republic: [8, 11], plaza: [12, 12], congress: [12, 16], trinity: [15, 13], rainey: [17, 17],
};

function oldMapFit() {
  const pairs = Object.entries(OLD_PLACES).filter(([id]) => LOT[id]).map(([id, [x, y]]) => [[x + .5, y + .5], coord(LOT[id])]);
  const solve = pick => {
    const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    const v = [0, 0, 0];
    for (const [[x, y], to] of pairs) {
      const f = [x, y, 1];
      for (let a = 0; a < 3; a++) {
        v[a] += f[a] * to[pick];
        for (let b = 0; b < 3; b++) m[a][b] += f[a] * f[b];
      }
    }
    for (let i = 0; i < 3; i++) {
      for (let r = 0; r < 3; r++) {
        if (r === i) continue;
        const k = m[r][i] / m[i][i];
        for (let c = 0; c < 3; c++) m[r][c] -= k * m[i][c];
        v[r] -= k * v[i];
      }
    }
    return v.map((value, i) => value / m[i][i]);
  };
  const [ax, ay] = [solve('x'), solve('y')];
  return (x, y) => ({ x: ax[0] * x + ax[1] * y + ax[2], y: ay[0] * x + ay[1] * y + ay[2] });
}

export function migrateMap(state) {
  const fit = oldMapFit();
  const moved = new Map();
  const taken = new Set([...Object.keys(state.holdings), ...Object.keys(state.stations), ...Object.keys(state.rivals ?? {})]
    .filter(id => LOT[id] && !id.startsWith('lot-')));
  const place = id => {
    if (!id.startsWith('lot-')) return LOT[id] ? id : null;
    if (moved.has(id)) return moved.get(id);
    const [, x, y] = id.split('-').map(Number);
    const at = fit(x + .5, y + .5);
    const lot = PARCELS.filter(item => !taken.has(item.id))
      .reduce((best, item) => Math.hypot(item.x + .5 - at.x, item.y + .5 - at.y) < Math.hypot(best.x + .5 - at.x, best.y + .5 - at.y) ? item : best);
    taken.add(lot.id);
    moved.set(id, lot.id);
    return lot.id;
  };
  const rekey = (object, keep = () => true) => Object.fromEntries(Object.entries(object ?? {})
    .map(([id, value]) => [place(id), value]).filter(([id, value]) => id && keep(id, value)));
  state.holdings = rekey(state.holdings);
  // A tower or bought lot keeps its cleared ground on its new block.
  for (const [id, property] of Object.entries(state.holdings)) if (LOT[id].existing) property.cleared = true;
  state.stations = rekey(state.stations);
  state.rivals = rekey(state.rivals, id => !state.holdings[id]);
  if (state.progress?.lead) state.progress.lead = place(state.progress.lead);
  const stop = key => {
    const { id, depth } = parsePlatform(key);
    return platformKey(place(id), depth);
  };
  for (const line of state.lines) {
    line.stops = line.stops.map(stop);
    const axisOf = key => platformFor(state, key)?.axis ?? 'x';
    line.segments = line.stops.slice(1).map((key, i) => {
      const from = line.stops[i];
      const a = coord(LOT[parsePlatform(from).id]);
      const b = coord(LOT[parsePlatform(key).id]);
      return railPath([a], b, axisOf(from), axisOf(key));
    });
    line.length = line.segments.reduce((sum, segment) => sum + legLength(segment), 0);
    Object.assign(line, { stop: 0, next: null, direction: 1, time: 0 });
  }
  state.bridges = state.bridges.filter(bridge => {
    bridge.from = place(bridge.from);
    bridge.to = place(bridge.to);
    const a = LOT[bridge.from];
    const b = LOT[bridge.to];
    const ok = a && b && distance(a, b) <= 3 && (a.x === b.x || a.y === b.y);
    if (!ok) state.cash += COST.bridge;
    return ok;
  });
  state.people = [];
  state.news = [];
}

// A campaign scenario starts from a fresh company with its own lots, month and pressures.
export function newScenario(id) {
  const scenario = scenarioById(id);
  const start = scenario.start;
  const state = newSandbox();
  state.month = start.month ?? 1;
  state.age = (state.month - 1) * MONTH_SECONDS;
  if (start.cash) state.cash = start.cash;
  for (const lot of start.own ?? []) {
    state.holdings[lot] = { footprint: null, floors: [], garage: 0, power: 3, water: 3, lift: 1, cleared: true };
  }
  if (start.portfolio) state.progress.portfolio = true;
  if (start.metro) state.progress.metro = true;
  state.mode = { kind: 'scenario', id, startMonth: state.month, met: [false, false, false], relaxed: false, startWorth: state.cash,
    rateBump: start.rateBump ?? 0, bumpFrom: start.bumpFrom ?? 0, rivalEvery: start.rivalEvery ?? null, maxRivals: start.maxRivals ?? null };
  return state;
}

export function platformKey(id, depth) { return `${id}:${depth}`; }
export function parsePlatform(key) {
  const [id, depth] = key.split(':');
  return { id, depth: Number(depth) };
}
export function platformFor(state, key) {
  const { id, depth } = parsePlatform(key);
  return state.stations[id]?.levels[depth]?.platform;
}

export function towerUse(state, id) {
  const property = state.holdings[id];
  const result = { homes: 0, jobs: 0, shops: 0, retail: 0, open: 0, rent: 0, floors: [] };
  if (property?.reno?.open) result.rent = renoRent(state, id);
  if (!property?.footprint) return result;
  const base = FOOTPRINTS[property.footprint];
  const service = servicedFloors(property);
  const station = state.stations[id];
  const access = station?.lines.length ? .15 : 0;
  const bridge = state.bridges.some(item => item.from === id || item.to === id) ? .06 : 0;
  const condition = property.operations.condition;
  const reliability = condition < 35 ? .60 : condition < 55 ? .83 : 1;
  const built = builtFloors(property);
  for (const [i, shell] of property.floors.entries()) {
    const ready = i < service && i < built;
    const floor = { ready, built: i < built, leased: false, occupied: 0, rent: 0, units: [] };
    for (const [u, item] of shell.units.entries()) {
      const column = FLOORS[item.type].demand;
      const demand = Math.min(1, demandAt(state, id, column) + access + bridge);
      const leased = Boolean(item.tenant);
      const capacity = Math.round(base.capacity * demand * share(property, item));
      const occupied = ready && leased ? Math.round(capacity * reliability) : 0;
      const rent = ready ? unitRent(state, id, { floor: i, unit: u }) : 0;
      floor.units.push({ leased, occupied, capacity, rent });
      floor.leased ||= leased;
      floor.occupied += occupied;
      floor.rent += rent;
      if (HOMES.includes(item.type)) result.homes += occupied;
      if (item.type === 'offices') result.jobs += occupied;
      if (item.type === 'hotel') result.shops += occupied;
      if (item.type === 'retail' && occupied) {
        result.shops += occupied;
        result.retail++;
      }
    }
    result.floors.push(floor);
    if (ready) result.open++;
    result.rent += floor.rent;
  }
  return result;
}

export function towerProgress(state) {
  return progressStatus(state, towerUse(state, state.progress.lead).rent);
}

export function updateProgress(state, settling = false) {
  return refreshProgress(state, towerUse(state, state.progress.lead).rent, settling);
}

// A renovated low-rise rents its floors as small offices and flats.
export function renoRent(state, id) {
  const reno = state.holdings[id]?.reno;
  if (!reno?.open) return 0;
  const demand = (demandAt(state, id, 0) + demandAt(state, id, 1)) / 2;
  return Math.round(reno.floors * RENO.rent * (.7 + .4 * demand) * market(state, 'apartments'));
}

// Towers within two blocks of a running station keep half their property tax: the tax increment the
// station creates is captured to repay it, the way Austin's transit districts work.
export function valueCapture(state) {
  return Math.round(Object.entries(state.holdings).reduce((sum, [id, property]) =>
    sum + (property.footprint && transitScore(state, id) >= .75 ? towerTax(property) * .5 : 0), 0));
}

// A project partners can put money into: a tower going up or with room for more floors.
export const projectOpen = state => Object.entries(state.holdings).some(([id, property]) =>
  property.footprint && building(property, state.month, heightLimit(state, id)));
export const quotePartnerDeal = state => quotePartner(state, projectOpen(state));
export const partnerDeal = state => takePartner(state, projectOpen(state));

// What the company owns at book or appraised value, and the net rent it earns.
export function portfolio(state) {
  let value = 0;
  let noi = 0;
  for (const id of Object.keys(state.holdings)) {
    const item = appraise(state, id, towerUse(state, id), towerCosts(state.holdings[id]));
    value += item.value;
    noi += item.noi;
  }
  const lines = state.lines.reduce((total, line) => total + 40 + Math.ceil(line.length * 3), 0);
  return { value, noi: noi - lines };
}

export const worth = state => Math.round(state.cash + portfolio(state).value - state.debt);

export function borrowLoan(state, kind) {
  return takeLoan(state, kind, portfolio(state));
}

export function ledger(state) {
  const rent = Object.keys(state.holdings).reduce((total, id) => total + towerUse(state, id).rent, 0);
  const operating = state.lines.reduce((total, line) => total + 40 + Math.ceil(line.length * 3), 0);
  const stations = Object.values(state.stations).reduce((total, station) => total + 8 + Object.values(station.levels).filter(level => level.platform).length * 8, 0);
  const upkeep = Object.values(state.holdings).reduce((total, property) => total + towerCosts(property), 0);
  const capture = valueCapture(state);
  const { principal, interest } = loanPayment(state);
  const costs = operating + stations + upkeep;
  // Partners take their share of net rent, and nothing in a month without any.
  const partners = Math.round(partnerShare(state) * Math.max(0, rent - costs + capture));
  return { rent, operating: costs, capture, partners, principal, interest, net: rent - costs + capture - partners - principal - interest };
}

// Selling to an investor: a leased building at its appraised value, an unfinished one at a discount,
// bare land at 95% of the going price. Sale costs take 2%.
export function quoteSell(state, id) {
  const property = state.holdings[id];
  if (!property) return reject('You do not own this lot');
  if (state.stations[id]) return reject('A metro station stands here');
  if (state.over) return reject('The bank has closed your account');
  const book = appraise(state, id, towerUse(state, id), towerCosts(property));
  const earning = stabilized(property) || property.reno?.open;
  const value = property.footprint || property.reno ? (earning ? book.value : book.basis * .8) : landPrice(state, id) * .95;
  return { reason: '', price: Math.round(value * .98 / 50) * 50 };
}

export function sellLot(state, id) {
  const quote = quoteSell(state, id);
  if (quote.reason) return { ok: false, ...quote };
  const property = state.holdings[id];
  state.cash += quote.price;
  delete state.holdings[id];
  state.bridges = state.bridges.filter(bridge => bridge.from !== id && bridge.to !== id);
  if (state.progress.lead === id) state.progress.lead = Object.keys(state.holdings).find(other => state.holdings[other].footprint) ?? null;
  if (property.footprint) {
    // The tower stands on under its new owner.
    const height = Math.max(1, builtFloors(property));
    state.rivals[id] = { kind: 1, height, occupants: Math.round(height * 2.4), removal: 90 + height * 3, rival: true, sold: true };
  }
  // The loan on this tower is repaid, and the rest come down until debt is back within 65% of what's left.
  for (const loan of loansOf(state).filter(item => item.tower === id)) {
    const pay = Math.min(loan.balance, Math.max(0, state.cash));
    loan.balance -= pay;
    state.cash -= pay;
  }
  let excess = totalDebt(state) - .65 * portfolio(state).value;
  for (const loan of [...loansOf(state)].sort((a, b) => (b.fixed ?? 1) - (a.fixed ?? 1))) {
    if (excess <= 0 || state.cash <= 0) break;
    const pay = Math.min(loan.balance, excess, state.cash);
    loan.balance -= pay;
    state.cash -= pay;
    excess -= pay;
  }
  state.loans = loansOf(state).filter(loan => loan.balance > 0);
  state.debt = totalDebt(state);
  state.sold = (state.sold ?? 0) + 1;
  return { ok: true, price: quote.price };
}

// A cash-out refinance on one leased tower, sized on that tower alone.
export function refiQuote(state, id) {
  const property = state.holdings[id];
  if (!property?.footprint && !property?.reno) return { reason: 'Nothing here to refinance', amount: 0 };
  if (!(stabilized(property) || property.reno?.open)) return { reason: 'Needs 85% leased', amount: 0 };
  const tower = appraise(state, id, towerUse(state, id), towerCosts(property));
  return { tower, amount: refiSize(state, tower) };
}

export function refinance(state, id) {
  const { reason, tower, amount } = refiQuote(state, id);
  if (reason) return { ok: false, reason, amount };
  return takeLoan(state, 'refi', portfolio(state), { amount, tower: id, value: tower.value, noi: tower.noi });
}

const reject = (reason, price = 0) => ({ reason, price });
// Real demolition: a few million for a low-rise block, far more for a tower.
export function demolitionPrice(state, id) {
  const existing = existingOf(state, id);
  return existing ? Math.round(existing.removal * (existing.rival ? 20 : 4) / 10) * 10 : 0;
}

// Each garage level goes deeper and costs more to dig.
export const garagePrice = (property, level = property.garage ?? 0) => Math.round(FLOORS.parking.price * FOOTPRINTS[property.footprint].scale * (1 + .25 * level) / 5) * 5;
const garageCost = property => Array.from({ length: property.garage ?? 0 }, (_, level) => garagePrice(property, level)).reduce((a, b) => a + b, 0);
function affordable(state, price) {
  return reject(state.cash < price ? 'Insufficient cash' : '', price);
}

export function quoteBuild(state, id, what, option = null) {
  // Only real lots on the map: an id such as __proto__ must never reach the holdings or stations objects.
  const lot = Object.hasOwn(LOT, id) ? LOT[id] : null;
  if (!lot) return reject('Choose an outlined parcel');
  const property = state.holdings[id];
  const station = state.stations[id];
  if (what === 'parcel') return property ? reject('Parcel already owned') : affordable(state, landPrice(state, id));
  if (state.over) return reject('The bank has closed your account');
  if (!property) return reject('Buy the parcel first');
  if (what === 'demolish') return siteNeedsClearing(state, id) ? affordable(state, demolitionPrice(state, id)) : reject('The site is already clear');
  if (what === 'renovate') {
    const existing = existingOf(state, id);
    if (!siteNeedsClearing(state, id) || !existing) return reject('Nothing standing to renovate');
    if (existing.rival) return reject('Too big to renovate');
    if (property.reno) return reject('Already renovated');
    if ((existing.floors ?? 1) > 6) return reject('Too tall to renovate');
    return affordable(state, RENO.price * Math.max(1, existing.floors ?? 1));
  }
  if (what === 'bonus') {
    if (!property.footprint) return reject('Build a tower foundation first');
    if (inViewCorridor(id)) return reject(`Capitol view corridor · ${CORRIDOR_FLOORS} floors max`);
    if ((property.bonus ?? 0) >= 4) return reject('Density bonus used up');
    return affordable(state, Math.round(250 * FOOTPRINTS[property.footprint].scale / 10) * 10);
  }
  if (siteNeedsClearing(state, id)) return reject('Remove the existing building first');
  if (what === 'tower') {
    if (!Object.hasOwn(FOOTPRINTS, option)) return reject('Choose a tower footprint');
    if (property.footprint) return reject('Tower foundation already built');
    if (state.progress.lead && !state.progress.portfolio) return reject('Lease three units and hire a manager in your first tower');
    const needed = FOOTPRINTS[option].stars;
    if (needed && bestStars(state) < needed) return reject(`Needs a ${needed}★ tower`);
    if (inViewCorridor(id) && FOOTPRINTS[option].floors > CORRIDOR_FLOORS) return reject(`Capitol view corridor · ${CORRIDOR_FLOORS} floors max`);
    return affordable(state, FOOTPRINTS[option].price);
  }
  if (what === 'entrance') {
    if (!state.progress.metro) {
      return reject('Metro permit needs a 2★ first tower with a manager that earns more than it costs');
    }
    // A station built into your own tower is a joint development and costs less.
    return station ? reject('Street entrance already built') : affordable(state, Math.round(COST.entrance * (property.footprint ? .7 : 1)));
  }
  if (what === 'canopy' || what === 'elevator') {
    if (!station) return reject('Build a street entrance first');
    if (station[what]) return reject('Improvement already built');
    return affordable(state, COST[what]);
  }
  if (what === 'escalator' || what === 'extension') {
    const level = station?.levels[option?.depth];
    if (!level) return reject('Build a concourse on this level first');
    if (what === 'extension' && !level.platform) return reject('Build a platform first');
    if (level[what]) return reject('Improvement already built');
    return affordable(state, COST[what]);
  }
  if (what === 'parking') {
    if (!station) return reject('Build a street entrance first');
    return station.parking ? reject('Parking already built') : affordable(state, COST.parking);
  }
  if (what === 'concourse' || what === 'platform') {
    const { depth } = option ?? {};
    const level = station?.levels[depth];
    if (!Number.isInteger(depth) || depth < 1 || depth > 3) return reject('Select B1, B2, or B3');
    if (!station) return reject('Build a street entrance first');
    if (what === 'concourse') {
      if (level) return reject('Concourse already built');
      if (depth > 1 && !station.levels[depth - 1]) return reject(`Build the B${depth - 1} concourse first`);
      return affordable(state, COST.concourse + (depth - 1) * 45);
    }
    if (!level) return reject(`Build the B${depth} concourse first`);
    if (level.platform) return reject('Platform already built on this level');
    if (option.axis !== 'x' && option.axis !== 'y') return reject('Choose a platform direction');
    return affordable(state, COST.platform + (depth - 1) * 55);
  }
  if (!property.footprint) return reject('Build a tower foundation first');
  if (what === 'floor') {
    // An empty floor, or with a kind of unit, a floor filled with that kind.
    if (option !== null && !Object.hasOwn(UNITS, option)) return reject('Choose a kind of unit');
    if (property.floors.length >= heightLimit(state, id)) return reject(inViewCorridor(id) && heightLimit(state, id) === CORRIDOR_FLOORS
      ? `Capitol view corridor · ${CORRIDOR_FLOORS} floors max` : 'This footprint is at its height limit');
    const fill = option ? fillPlan({ footprint: property.footprint, floors: [newFloor()] }, 0, option)
      .reduce((sum, plan) => sum + unitPrice(property.footprint, option, plan.w), 0) : 0;
    return affordable(state, shellPrice(property.footprint) + fill);
  }
  if (what === 'unit' || what === 'fill') {
    const { floor, type, w } = option ?? {};
    if (!property.floors[floor]) return reject('Choose a floor');
    if (!Object.hasOwn(UNITS, type)) return reject('Choose a kind of unit');
    if (what === 'fill') {
      const plan = fillPlan(property, floor, type);
      if (!plan.length) return reject('This floor has no room left');
      return affordable(state, plan.reduce((sum, item) => sum + unitPrice(property.footprint, type, item.w), 0));
    }
    if (!UNITS[type].sizes.includes(w)) return reject('Choose a unit size');
    if (fitAt(property, floor, w) === null) return reject('No room on this floor for a unit that wide');
    return affordable(state, unitPrice(property.footprint, type, w));
  }
  if (what === 'clear') {
    const item = unitAt(property, option);
    if (!item) return reject('Choose a unit');
    if (item.type === 'condos' && item.tenant) return reject('Owners bought this condo');
    return reject('', 0);
  }
  if (what === 'garage') {
    if ((property.garage ?? 0) >= MAX_GARAGE) return reject(`${MAX_GARAGE} garage levels at most`);
    return affordable(state, garagePrice(property));
  }
  if (what === 'power' || what === 'water' || what === 'lift') {
    const capacity = what === 'lift' ? property.lift * 3 : property[what];
    return capacity >= heightLimit(state, id) ? reject('Full tower coverage') :
      affordable(state, Math.round(COST[what] * FOOTPRINTS[property.footprint].scale / 5) * 5);
  }
  return reject('Choose a construction tool');
}

export function buildOnLot(state, id, what, option = null) {
  const quote = quoteBuild(state, id, what, option);
  if (quote.reason) return { ok: false, ...quote };
  state.cash -= quote.price;
  const property = state.holdings[id];
  if (property) property.basis = (property.basis ?? 0) + quote.price;
  switch (what) {
    case 'parcel':
      state.holdings[id] = { footprint: null, floors: [], garage: 0, power: 3, water: 3, lift: 1, basis: quote.price };
      break;
    case 'renovate':
      property.reno = { floors: Math.max(1, existingOf(state, id).floors ?? 1), ready: state.month + RENO.months, open: false };
      break;
    case 'bonus':
      property.bonus = (property.bonus ?? 0) + 1;
      break;
    case 'demolish':
      property.cleared = true;
      delete property.reno;
      if (state.rivals?.[id]) state.boughtOut = (state.boughtOut ?? 0) + 1;
      delete state.rivals?.[id];
      break;
    case 'tower':
      property.footprint = option;
      property.operations = newOperations();
      // Permits, digging and foundation come first; floors queue until then.
      property.ready = state.month + permitMonths(option);
      property.built = 0;
      property.work = 0;
      state.progress.lead ??= id;
      break;
    case 'floor':
      property.floors.push(newFloor());
      if (option) for (const plan of fillPlan(property, property.floors.length - 1, option)) placeUnit(property, property.floors.length - 1, option, plan.w, plan.at);
      break;
    case 'unit':
      return { ok: true, price: quote.price, ref: placeUnit(property, option.floor, option.type, option.w) };
    case 'fill':
      for (const plan of fillPlan(property, option.floor, option.type)) placeUnit(property, option.floor, option.type, plan.w, plan.at);
      break;
    case 'clear':
      property.floors[option.floor].units.splice(option.unit, 1);
      break;
    case 'garage':
      property.garage = (property.garage ?? 0) + 1;
      break;
    case 'entrance':
      state.stations[id] = { levels: {}, parking: false, lines: [] };
      break;
    case 'parking':
    case 'canopy':
    case 'elevator':
      state.stations[id][what] = true;
      break;
    case 'escalator':
    case 'extension':
      state.stations[id].levels[option.depth][what] = true;
      break;
    case 'concourse':
      state.stations[id].levels[option.depth] = { platform: null };
      break;
    case 'platform':
      state.stations[id].levels[option.depth].platform = { axis: option.axis, line: null };
      break;
    case 'lift':
      property.lift++;
      break;
    case 'power':
    case 'water':
      property[what] += 3;
      break;
  }
  return { ok: true, price: quote.price };
}

function bridgeFloor(state, from, to) {
  for (let i = 1; i < Math.min(towerUse(state, from).open, towerUse(state, to).open); i++) {
    const offices = id => state.holdings[id].floors[i].units.some(item => item.type === 'offices');
    if (offices(from) || offices(to)) return i + 1;
  }
  return 0;
}

export function quoteBridge(state, from, to) {
  if (!LOT[from] || !LOT[to] || from === to) return reject('Pick two different towers');
  const a = LOT[from];
  const b = LOT[to];
  if (distance(a, b) > 3 || (a.x !== b.x && a.y !== b.y)) return reject('Use towers facing each other within three blocks');
  if (state.bridges.some(item => [item.from, item.to].includes(from) && [item.from, item.to].includes(to))) return reject('Skybridge already connects these towers');
  const floor = bridgeFloor(state, from, to);
  if (!floor) return reject('Both towers need a serviced upper floor, with offices on at least one side');
  const blocked = PARCELS.some(lot => lot.id !== from && lot.id !== to &&
    distance(a, lot) + distance(lot, b) === distance(a, b) && towerUse(state, lot.id).open >= floor);
  return blocked ? reject('An existing tower blocks the skybridge') : { ...affordable(state, COST.bridge), floor };
}

export function buildBridge(state, from, to) {
  const quote = quoteBridge(state, from, to);
  if (quote.reason) return { ok: false, ...quote };
  state.cash -= quote.price;
  state.bridges.push({ from, to, floor: quote.floor });
  return { ok: true, ...quote };
}

function axis(a, b) { return a.x === b.x ? 'y' : 'x'; }
const samePoint = (a, b) => a.x === b.x && a.y === b.y;

export function orthogonal(points, target, firstAxis = 'x') {
  const last = points.at(-1);
  if (!last || samePoint(last, target)) return [...points];
  if (last.x === target.x || last.y === target.y) return [...points, target];
  const elbow = firstAxis === 'x' ? { x: target.x, y: last.y } : { x: last.x, y: target.y };
  return [...points, elbow, target];
}

function trace(points) {
  const cells = [];
  for (let i = 1; i < points.length; i++) {
    const start = points[i - 1];
    const end = points[i];
    if (start.x !== end.x && start.y !== end.y) return [];
    const count = distance(start, end);
    for (let j = 0; j < count; j++) {
      cells.push({ x: start.x + Math.sign(end.x - start.x) * j, y: start.y + Math.sign(end.y - start.y) * j });
    }
  }
  return [...cells, points.at(-1)];
}

export function railPath(points, target, fromAxis, toAxis) {
  const last = points.at(-1);
  if (!last) return [target];
  const elbowAxis = points.length === 1 ? fromAxis : (toAxis === 'x' ? 'y' : 'x');
  if (last.x === target.x || last.y === target.y || elbowAxis !== toAxis) return orthogonal(points, target, elbowAxis);
  // Parallel platforms need a middle bend so the tunnel approaches both in their platform direction.
  const middle = Math.floor((last[elbowAxis] + target[elbowAxis]) / 2) + .5;
  if (middle === last[elbowAxis] || middle === target[elbowAxis]) return orthogonal(points, target, elbowAxis);
  return [...points, { ...last, [elbowAxis]: middle }, { ...target, [elbowAxis]: middle }, target];
}

export function quoteTrack(state, from, to, points) {
  const a = parsePlatform(from);
  const b = parsePlatform(to);
  const first = platformFor(state, from);
  const last = platformFor(state, to);
  if (!first || !last || a.depth !== b.depth || a.id === b.id) return reject('Choose two platforms on the same depth');
  if (points.length < 2 || !samePoint(points[0], coord(LOT[a.id])) || !samePoint(points.at(-1), coord(LOT[b.id]))) return reject('End the track at the platform');
  if (axis(points[0], points[1]) !== first.axis || axis(points.at(-2), points.at(-1)) !== last.axis) return reject('Approach in the platform direction');
  const tracks = trace(points);
  if (!tracks.length || tracks.some(point => point.x < .5 || point.y < .5 || point.x >= WIDTH || point.y >= HEIGHT ||
      point.x % 1 !== .5 || point.y % 1 !== .5)) return reject('Keep the route aligned to the map grid');
  const cells = new Set(tracks.map(point => `${point.x}:${point.y}`));
  if (cells.size !== tracks.length) return reject('This tunnel doubles back over its own track');
  if (first.line !== null && last.line !== null) return reject('Connect a new platform to a line end');
  const lineId = first.line ?? last.line;
  const line = lineId === null ? null : state.lines[lineId];
  if (!line && state.lines.length >= COLORS.length) return reject('All six metro lines are in use');
  const existing = first.line === null ? to : from;
  if (line && line.stops[0] !== existing && line.stops.at(-1) !== existing) return reject('Extend this line from either terminal');
  const intersectsPlatform = Object.keys(state.stations).some(id => {
    const spot = coord(LOT[id]);
    return id !== a.id && id !== b.id && state.stations[id].levels[a.depth]?.platform && cells.has(`${spot.x}:${spot.y}`);
  });
  if (intersectsPlatform) return reject('An existing platform blocks this tunnel');
  const intersectsTrack = state.lines.some(item => item.depth === a.depth && item.segments.some(segment =>
    trace(segment).some(point => cells.has(`${point.x}:${point.y}`) &&
      !samePoint(point, points[0]) && !samePoint(point, points.at(-1)))));
  if (intersectsTrack) return reject('Another tunnel is in the way. Try a different depth');
  return { ...affordable(state, 65 + (tracks.length - 1) * (30 + a.depth * 6)), length: tracks.length - 1 };
}

export function connectTrack(state, from, to, points) {
  const quote = quoteTrack(state, from, to, points);
  if (quote.reason) return { ok: false, ...quote };
  state.cash -= quote.price;
  const first = platformFor(state, from);
  const last = platformFor(state, to);
  const lineId = first.line ?? last.line ?? state.lines.length;
  let line = state.lines[lineId];
  if (line) {
    let existing = from;
    let addition = to;
    let segment = points;
    if (first.line === null) {
      [existing, addition] = [to, from];
      segment = [...points].reverse();
    }
    if (line.stops[0] === existing) {
      line.stops.unshift(addition);
      line.segments.unshift([...segment].reverse());
      line.stop++;
      if (line.next !== null) line.next++;
    } else {
      line.stops.push(addition);
      line.segments.push(segment);
    }
    line.length += quote.length;
  } else {
    line = { id: lineId, name: LINE_NAMES[lineId], depth: parsePlatform(from).depth, stops: [from, to], segments: [points],
      length: quote.length, stop: 0, next: null, direction: 1, time: 0 };
    state.lines.push(line);
  }
  first.line = lineId;
  last.line = lineId;
  for (const key of [from, to]) {
    const station = state.stations[parsePlatform(key).id];
    if (!station.lines.includes(lineId)) station.lines.push(lineId);
  }
  return { ok: true, price: quote.price, line };
}

function pointAlong(segment, progress) {
  let remaining = segment.reduce((length, point, index) => index ? length + distance(segment[index - 1], point) : length, 0) * progress;
  for (let i = 1; i < segment.length; i++) {
    const a = segment[i - 1];
    const b = segment[i];
    const length = distance(a, b);
    if (remaining <= length) {
      const fraction = remaining / length;
      return { x: a.x + (b.x - a.x) * fraction, y: a.y + (b.y - a.y) * fraction, axis: axis(a, b) };
    }
    remaining -= length;
  }
  const a = segment.at(-2);
  const b = segment.at(-1);
  return { ...b, axis: axis(a, b) };
}

function legLength(segment) {
  return segment.reduce((sum, point, i) => sum + (i ? distance(segment[i - 1], point) : 0), 0);
}

export function trainPose(line) {
  if (line.next === null) {
    const { id } = parsePlatform(line.stops[line.stop]);
    const segment = line.segments[Math.min(line.stop, line.segments.length - 1)];
    const first = line.stop < line.segments.length;
    return { ...coord(LOT[id]), axis: first ? axis(segment[0], segment[1]) : axis(segment.at(-2), segment.at(-1)) };
  }
  const segment = line.segments[Math.min(line.stop, line.next)];
  const progress = Math.min(1, line.time * SPEED / legLength(segment));
  return pointAlong(segment, line.next > line.stop ? progress : 1 - progress);
}

function place(id) {
  if (LOT[id]) return coord(LOT[id]);
  const index = id.indexOf(':');
  if (index !== -1) return coord(LOT[id.slice(0, index)]);
  return POINTS.find(point => point.id === id);
}

function network(state, from, to) {
  const edges = new Map();
  const bridgeEnds = state.bridges.flatMap(bridge => [bridge.from, bridge.to]);
  const hubs = [...new Set([...Object.keys(state.stations), ...bridgeEnds, from, to])];
  const link = (a, b, cost, mode, line = null) => {
    if (!edges.has(a)) edges.set(a, []);
    edges.get(a).push({ to: b, cost, mode, line });
  };
  const pair = (a, b, cost, mode, line) => {
    link(a, b, cost, mode, line);
    link(b, a, cost, mode, line);
  };
  for (let i = 0; i < hubs.length; i++) {
    for (const destination of hubs.slice(i + 1)) {
      pair(hubs[i], destination, distance(place(hubs[i]), place(destination)) * 2.0 + .35, 'walk');
    }
  }
  for (const bridge of state.bridges) pair(bridge.from, bridge.to, distance(LOT[bridge.from], LOT[bridge.to]) * .55 + .35, 'bridge');
  for (const [id, station] of Object.entries(state.stations)) {
    const open = Object.entries(station.levels).filter(([, level]) => level.platform?.line != null);
    const vertical = depth => station.elevator ? .25 : Math.max(.32, depth * .35 - (station.levels[depth]?.escalator ? .24 : 0));
    for (const [depth] of open) pair(id, platformKey(id, depth), (station.canopy ? 1.1 : 1.4) + vertical(Number(depth)), 'stairs');
    for (const [depthA] of open) {
      for (const [depthB, level] of open) {
        if (+depthA < +depthB) {
          const access = station.elevator || level.escalator ? .25 : .5;
          pair(platformKey(id, depthA), platformKey(id, depthB), 1.1 + (+depthB - +depthA) * access, 'transfer');
        }
      }
    }
  }
  for (const line of state.lines) {
    for (let i = 1; i < line.stops.length; i++) pair(line.stops[i - 1], line.stops[i], legLength(line.segments[i - 1]) / SPEED + DWELL + 1.4, 'train', line.id);
  }
  return edges;
}

export function routeBetween(state, from, destination) {
  const edges = network(state, from, destination);
  const distances = new Map([[from, 0]]);
  const previous = new Map();
  const frontier = new Set([from]);
  while (frontier.size) {
    const active = [...frontier].reduce((best, node) => distances.get(node) < distances.get(best) ? node : best);
    if (active === destination) break;
    frontier.delete(active);
    for (const edge of edges.get(active) ?? []) {
      const adjacent = distances.get(active) + edge.cost;
      if (adjacent < (distances.get(edge.to) ?? Infinity)) {
        distances.set(edge.to, adjacent);
        previous.set(edge.to, { ...edge, from: active });
        frontier.add(edge.to);
      }
    }
  }
  const path = [];
  for (let item = destination; previous.has(item);) {
    const edge = previous.get(item);
    path.unshift(edge);
    item = edge.from;
  }
  return path;
}

function dice(serial, salt = 0) {
  const value = Math.sin((serial + 1) * 17.783 + salt * 83.257) * 47211.174;
  return value - Math.floor(value);
}

function weighted(places, key, roll) {
  const total = places.reduce((sum, item) => sum + item[key], 0);
  if (!total) return null;
  let target = roll * total;
  for (const item of places) {
    target -= item[key];
    if (target < 0) return item;
  }
  return places.at(-1);
}

// The real city's own homes, jobs and shops: each standing block draws people by what its
// buildings are, scaled so all of downtown together weighs about as much as a few of your towers.
const USES = {
  home: [1, 0, 0], tower: [.5, .5, 0], office: [0, 1, 0], hotel: [0, .3, .7], shop: [0, .3, .7],
  civic: [0, 1, 0], church: [0, .2, .3], campus: [.4, .6, 0], works: [0, 1, 0], garage: [0, 0, 0], crane: [0, 0, 0],
};
const CITY = (() => {
  const raw = PARCELS.filter(lot => lot.existing).map(lot => {
    const use = USES[lot.existing.kind] ?? USES.tower;
    return { id: lot.id, homes: lot.existing.occupants * use[0], jobs: lot.existing.occupants * use[1], shops: lot.existing.occupants * use[2] };
  });
  const scale = {};
  for (const key of ['homes', 'jobs', 'shops']) {
    const target = POINTS.reduce((sum, point) => sum + point[key], 0) * 3;
    scale[key] = target / Math.max(1, raw.reduce((sum, item) => sum + item[key], 0));
  }
  return raw.map(item => ({ id: item.id, homes: item.homes * scale.homes, jobs: item.jobs * scale.jobs, shops: item.shops * scale.shops }));
})();

function spawn(state) {
  if (state.people.length >= 160) return;
  const id = state.serial++;
  const places = [...POINTS, ...CITY.filter(place => siteNeedsClearing(state, place.id) && !state.rivals?.[place.id]),
    ...Object.keys(state.holdings).map(lot => {
    const stats = towerUse(state, lot);
    return { id: lot, ...stats, homes: stats.homes + (state.stations[lot]?.parking ? 26 : 0) };
  })];
  const shopping = id % 4 === 0;
  const evening = state.age % MONTH_SECONDS > MONTH_SECONDS * .55;
  const ambient = PARCELS[Math.floor(dice(id, 7) * PARCELS.length)];
  const from = id % 7 === 3 && siteNeedsClearing(state, ambient.id) ?
    ambient : weighted(places, evening ? 'jobs' : 'homes', dice(id));
  const to = weighted(places.filter(place => place.id !== from?.id), shopping ? 'shops' : evening ? 'homes' : 'jobs', dice(id, 1));
  if (!from || !to) return;
  const path = routeBetween(state, from.id, to.id);
  if (path.length) state.people.push({ id, path, edge: 0, time: 0, aboard: false, usedTrain: false, shopping });
}

export function personPose(person) {
  const edge = person.path[person.edge];
  if (!edge || person.aboard) return null;
  const from = place(edge.from);
  const to = place(edge.to);
  const depthOf = id => id.includes(':') ? parsePlatform(id).depth : 0;
  const phase = edge.mode === 'train' ? 0 : Math.min(1, person.time / edge.cost);
  const fromDepth = depthOf(edge.from);
  const toDepth = depthOf(edge.to);
  const position = edge.mode === 'walk' ? pointAlong(walkPath(from, to), phase) :
    { x: from.x + (to.x - from.x) * phase, y: from.y + (to.y - from.y) * phase };
  const scatter = edge.mode === 'walk' ? .042 : .16;
  return {
    x: position.x + (dice(person.id, 2) - .5) * scatter,
    y: position.y + (dice(person.id, 3) - .5) * scatter,
    depth: fromDepth + (toDepth - fromDepth) * phase,
    raised: edge.mode === 'bridge',
    id: person.id,
  };
}

function advanceTrain(state, line, seconds) {
  line.time += seconds;
  if (line.next === null) {
    if (line.time < DWELL) return;
    if (line.stop + line.direction < 0 || line.stop + line.direction >= line.stops.length) line.direction *= -1;
    line.next = line.stop + line.direction;
    line.time -= DWELL;
    const current = line.stops[line.stop];
    const next = line.stops[line.next];
    const terminal = parsePlatform(current);
    const capacity = state.stations[terminal.id].levels[terminal.depth].extension ? 24 : 16;
    let onboard = state.people.filter(person => person.aboard && person.path[person.edge]?.line === line.id).length;
    let left = 0;
    for (const person of state.people) {
      const edge = person.path[person.edge];
      if (!person.aboard && edge?.mode === 'train' && edge.line === line.id && edge.from === current && edge.to === next) {
        if (onboard >= capacity) {
          left++;
          continue;
        }
        person.aboard = true;
        person.usedTrain = true;
        onboard++;
      }
    }
    // Crowding: how full trains leave, on average. Riders left behind push it past full.
    line.load = (line.load ?? 0) * .8 + Math.min(1.5, (onboard + left) / capacity) * .2;
    return;
  }
  const runTime = legLength(line.segments[Math.min(line.stop, line.next)]) / SPEED;
  if (line.time < runTime) return;
  line.time -= runTime;
  line.stop = line.next;
  line.next = null;
  const now = line.stops[line.stop];
  for (const person of state.people) {
    const edge = person.path[person.edge];
    if (!person.aboard || edge?.line !== line.id || edge.to !== now) continue;
    person.edge++;
    person.time = 0;
    const onward = person.path[person.edge];
    // Stay aboard when the next stop is on this train's continuing route.
    person.aboard = onward?.mode === 'train' && onward.line === line.id &&
      onward.to === line.stops[line.stop + line.direction];
  }
}

export function tickSandbox(state, seconds) {
  if (state.over || state.result) return;
  state.age += seconds;
  tickConstruction(state, seconds);
  for (const id of Object.keys(state.holdings)) tickTowerOperations(state, id, seconds, towerUse(state, id));
  updateProgress(state);
  state.spawnClock += seconds;
  while (state.spawnClock >= .28) {
    state.spawnClock -= .28;
    spawn(state);
  }
  for (const line of state.lines) advanceTrain(state, line, seconds);
  for (const person of state.people) {
    const edge = person.path[person.edge];
    if (!edge || edge.mode === 'train') continue;
    person.time += seconds;
    if (person.time < edge.cost) continue;
    if (edge.mode === 'transfer') state.transfers += WEIGHT;
    if (edge.mode === 'bridge') state.bridgeTrips += WEIGHT;
    person.edge++;
    person.time = 0;
  }
  state.people = state.people.filter(person => {
    if (person.edge !== person.path.length) return true;
    const destination = person.path.at(-1).to;
    if (person.usedTrain) {
      state.trips += WEIGHT;
      state.cash += WEIGHT;
    }
    if (person.shopping && LOT[destination] && towerUse(state, destination).retail) {
      state.sales += WEIGHT;
      state.cash += WEIGHT * 2;
    }
    return false;
  });
  const month = 1 + Math.floor(state.age / MONTH_SECONDS);
  if (month > state.month) {
    const statement = ledger(state);
    state.cash += statement.net;
    payLoans(state);
    state.receipt = { ...statement, month: state.month };
    updateProgress(state, true);
    for (const id of Object.keys(state.holdings)) settleTowerMonth(state, id, state.month, state.news);
    settleFinance(state, statement, state.news, portfolio(state));
    rivalMonth(state, state.news);
    if (!state.over && !state.mode?.relaxed && Object.values(state.holdings).some(property => (property.operations?.fails ?? 0) >= 3)) {
      state.over = { month: state.month, reason: 'inspections' };
    }
    state.month = month;
  }
  checkScenario(state);
}
