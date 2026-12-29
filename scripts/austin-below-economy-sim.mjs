// Plays Austin Below's economy headless with two strategies and prints how each company does.
//   node scripts/austin-below-economy-sim.mjs [months]
// spam: borrow everything the bank allows, build the biggest towers and floors cash can buy, lease anything.
// careful: one project at a time, keep a cash cushion, refinance finished towers into a mortgage.
import { FOOTPRINTS, SERVICE_FLOORS, floorPrice, liftFloors } from '../austin-below/districts.mjs';
import { landPrice } from '../austin-below/city.mjs';
import { LOANS, repay as repayLoan } from '../austin-below/finance.mjs';
import { offers } from '../austin-below/tenants.mjs';
import { operateTower, servicedFloors } from '../austin-below/tower-ops.mjs';
import { eachUnit, floorsOf } from '../austin-below/units.mjs';
import * as sandbox from '../austin-below/sandbox.mjs';

const { buildOnLot, ledger, newSandbox, quoteBuild, tickSandbox } = sandbox;
const LOTS = ['rainey', 'seaholm', 'warehouse', 'republic', 'library', 'west-sixth', 'trinity', 'drag', 'ut-east', 'medical'];
const FOOTPRINT_ORDER = ['supertall', 'tall', 'wide', 'standard', 'compact'];
const worthOf = state => sandbox.worth ? sandbox.worth(state) : Math.round(state.cash - state.debt);

function tryBuild(state, id, what, option) {
  return buildOnLot(state, id, what, option).ok;
}

function borrowAll(state) {
  if (sandbox.borrowLoan) {
    let took = true;
    while (took) {
      took = false;
      for (const kind of Object.keys(LOANS)) if (sandbox.borrowLoan(state, kind).ok) took = true;
    }
  }
}

function leaseAll(state, id) {
  const property = state.holdings[id];
  for (const { floor, unit, item } of eachUnit(property)) {
    if (floor >= servicedFloors(property) || item.tenant) continue;
    const best = offers(state, id, { floor, unit }).reduce((a, b) => (!a || b.rent > a.rent ? b : a), null);
    if (best) operateTower(state, id, 'lease', { floor, unit, type: best.type });
  }
}

function systems(state, id) {
  const property = state.holdings[id];
  for (const what of ['power', 'water', 'lift']) {
    const capacity = what === 'lift' ? liftFloors(property) : property[what];
    if (capacity < property.floors.length) tryBuild(state, id, what);
  }
}

function startTower(state, id, order) {
  if (!state.holdings[id] && !tryBuild(state, id, 'parcel')) return false;
  if (sandbox.siteNeedsClearing(state, id) && !tryBuild(state, id, 'demolish')) return false;
  if (state.holdings[id].footprint) return true;
  return order.some(footprint => tryBuild(state, id, 'tower', footprint));
}

const towersOf = state => Object.keys(state.holdings).filter(id => state.holdings[id].footprint);

export function spam(state) {
  borrowAll(state);
  for (const id of LOTS) {
    if (!state.holdings[id]?.footprint && !startTower(state, id, FOOTPRINT_ORDER)) continue;
    borrowAll(state);
    let n = state.holdings[id].floors.length;
    while (tryBuild(state, id, 'floor', n++ % 2 ? 'offices' : 'apartments')) borrowAll(state);
    systems(state, id);
    if (!state.holdings[id].operations.manager) operateTower(state, id, 'hire');
    leaseAll(state, id);
  }
}

// Months of costs and interest the careful company keeps in the bank.
const CUSHION = 6;
function cushion(state) {
  const forecast = ledger(state);
  const upcoming = Object.values(state.holdings).filter(p => p.footprint).length * 60;
  return CUSHION * (forecast.operating + forecast.interest + forecast.principal + upcoming) + 12 * forecast.interest;
}

export function careful(state) {
  const towers = towersOf(state);
  for (const id of towers) {
    if (!state.holdings[id].operations.manager && state.holdings[id].floors.length >= 2) operateTower(state, id, 'hire');
    if (state.holdings[id].operations.condition < 60) operateTower(state, id, 'repair');
    leaseAll(state, id);
  }
  const project = towers.find(id => state.holdings[id].floors.length < FOOTPRINTS[state.holdings[id].footprint].floors);
  // Refinance any finished, leased tower; construction money only while a project is going up.
  if (sandbox.borrowLoan) {
    for (const kind of ['bond', 'tower', 'mortgage']) sandbox.borrowLoan(state, kind);
  }
  // Pay off construction money once a mortgage has come in.
  for (const loan of [...(state.loans ?? [])]) {
    if (loan.kind === 'build' && state.cash - loan.balance >= cushion(state)) repayLoan(state, loan.id);
  }
  if (project) {
    const property = state.holdings[project];
    const price = floorPrice(property.footprint, 'apartments');
    const owesBuild = (state.loans ?? []).some(loan => loan.kind === 'build');
    if (state.cash - price < cushion(state) && sandbox.borrowLoan && !owesBuild) sandbox.borrowLoan(state, 'build');
    // Systems before floors, and only floors the systems can serve.
    for (const what of ['power', 'water', 'lift']) {
      const capacity = what === 'lift' ? liftFloors(property) : property[what];
      const cost = quoteBuild(state, project, what).price;
      if (capacity <= property.floors.length && state.cash - cost >= cushion(state)) tryBuild(state, project, what);
    }
    const served = Math.min(property.power, property.water, liftFloors(property));
    while (property.floors.length < served && state.cash - price >= cushion(state) && tryBuild(state, project, 'floor', 'apartments'));
    return;
  }
  // Next tower once every tower is full and there's money for a foundation and a cushion.
  if (towers.some(id => floorsOf(state.holdings[id], item => item.tenant) < state.holdings[id].floors.length * .85)) return;
  const next = LOTS.find(id => !state.holdings[id]?.footprint && !state.rivals?.[id]);
  if (!next) return;
  // Only start a tower the company can finish: cash over the cushion plus one construction loan.
  const owesBuild = (state.loans ?? []).some(loan => loan.kind === 'build');
  const budget = state.cash - cushion(state) + (owesBuild ? 0 : LOANS.build.amount);
  const land = landPrice(state, next) + (sandbox.siteNeedsClearing(state, next) ? quoteBuild(state, next, 'demolish').price || 0 : 0);
  const fullCost = footprint => land + FOOTPRINTS[footprint].price + FOOTPRINTS[footprint].floors * floorPrice(footprint, 'apartments') +
    Math.ceil(FOOTPRINTS[footprint].floors / SERVICE_FLOORS) * 3 * sandbox.servicePrice(footprint, 'power');
  const footprint = ['wide', 'standard', 'compact'].find(item => fullCost(item) <= budget);
  if (footprint) startTower(state, next, [footprint]);
}

export function run(strategy, months = 120, { every = 2 } = {}) {
  const state = newSandbox({ rivals: 'off' });
  state.holdings = {};
  const rows = [];
  let clock = 0;
  const step = .25;
  while (state.month <= months && !state.over) {
    if ((clock += step) >= every) {
      clock = 0;
      strategy(state);
    }
    const month = state.month;
    tickSandbox(state, step);
    if (state.month !== month) rows.push({ month, cash: Math.round(state.cash), debt: Math.round(state.debt), worth: worthOf(state),
      towers: towersOf(state).length, floors: towersOf(state).reduce((s, id) => s + state.holdings[id].floors.length, 0), credit: state.finance.credit });
  }
  return { state, rows, over: state.over };
}

const money = value => `${value < 0 ? '-' : ''}$${(Math.abs(value) / 1000).toFixed(1)}M`;
if (import.meta.url === `file://${process.argv[1]}`) {
  const months = Number(process.argv[2] ?? 120);
  for (const [name, strategy] of [['spam', spam], ['careful', careful]]) {
    const { rows, over } = run(strategy, months);
    console.log(`\n${name}${over ? ` · ${over.reason} in month ${over.month}` : ''}`);
    for (const row of rows.filter(r => r.month % 12 === 0 || r.month <= 3 || r === rows.at(-1))) {
      console.log(`  m${String(row.month).padStart(3)}  cash ${money(row.cash).padStart(9)}  loans ${money(row.debt).padStart(9)}  worth ${money(row.worth).padStart(9)}  towers ${row.towers}  floors ${row.floors}  credit ${row.credit}`);
    }
  }
}
