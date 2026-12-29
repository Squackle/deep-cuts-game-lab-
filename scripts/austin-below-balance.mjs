// Plays a long Austin Below sandbox with a plain scripted strategy (buy a block, build, let a
// manager lease, take a construction or bank loan when short, refinance finished towers, repay
// when flush, join towers with the metro, keep building) and reports the milestones it reaches.
// Run: node scripts/austin-below-balance.mjs [years] [--log]
// tests/austin-below-balance.test.mjs uses playSandbox to prove a long game runs and grows.
import { pathToFileURL } from 'node:url';
import { LOT, PARCELS, coord, distance, liftFloors } from '../austin-below/districts.mjs';
import { landPrice, removalCost } from '../austin-below/city.mjs';
import { interestRate, loansOf, repay } from '../austin-below/finance.mjs';
import { MEASURES } from '../austin-below/measures.mjs';
import { checkMilestones } from '../austin-below/milestones.mjs';
import { borrowLoan, buildOnLot, connectTrack, ledger, newSandbox, platformFor, platformKey, quoteBuild, railPath, siteNeedsClearing, tickSandbox } from '../austin-below/sandbox.mjs';
import { AUTO } from '../austin-below/tenants.mjs';
import { MANAGER, operateTower, servicedFloors } from '../austin-below/tower-ops.mjs';
import { eachUnit } from '../austin-below/units.mjs';

const rent = state => ledger(state).rent;
// A few months of losses kept in hand.
const reserve = state => Math.max(30000, -ledger(state).net * 6);
// One construction loan for each tower going up, and a bank loan or two to bridge a short month;
// otherwise the plan waits for rent to catch up.
const rising = state => Object.values(state.holdings).filter(property => property.footprint && (property.built ?? 0) < property.floors.length).length;
const count = (state, kind) => loansOf(state).filter(loan => loan.kind === kind).length;
const borrow = state => (count(state, 'build') < rising(state) && borrowLoan(state, 'build').ok) ||
  (count(state, 'small') < 2 && borrowLoan(state, 'small').ok);
// Finished, leased towers move onto long loans, which pay off the construction money.
const refinance = state => ['bond', 'tower', 'mortgage'].forEach(kind => borrowLoan(state, kind));
function fund(state, price) {
  while (state.cash < price + reserve(state)) if (!borrow(state)) break;
  return state.cash >= price + reserve(state);
}

function act(state, id, what, option) {
  const quote = quoteBuild(state, id, what, option);
  if (quote.reason && quote.reason !== 'Insufficient cash') return false;
  if (!fund(state, quote.price)) return false;
  return buildOnLot(state, id, what, option).ok;
}

const owned = (state, id) => Boolean(state.holdings[id]);
function site(state, id) {
  if (!owned(state, id) && !act(state, id, 'parcel')) return false;
  if (siteNeedsClearing(state, id) && !act(state, id, 'demolish')) return false;
  return true;
}

// Buy (if needed), raise and fill a tower; true once every floor is built and serviced.
function tower(state, id, footprint, floors) {
  if (!site(state, id)) return false;
  const property = state.holdings[id];
  if (!property.footprint && !act(state, id, 'tower', footprint)) return false;
  const fill = () => {
    // Sign the best-paying tenant in every open unit.
    const served = servicedFloors(property);
    for (const { floor, unit, item } of eachUnit(property)) {
      if (floor >= served || item.tenant || AUTO[item.type]) continue;
      operateTower(state, id, 'lease', { floor, unit });
    }
    if (property.floors.length >= 2 && !property.operations.manager) {
      fund(state, MANAGER.hire);
      if (!operateTower(state, id, 'hire').ok) return false;
      operateTower(state, id, 'policy', MANAGER.budgets.at(-1));
    }
    return true;
  };
  const raise = () => {
    for (let i = property.floors.length; i < floors.length; i++) {
      if (property.floors.length >= property.power && !act(state, id, 'power')) return false;
      if (property.floors.length >= property.water && !act(state, id, 'water')) return false;
      if (property.floors.length >= liftFloors(property) && !act(state, id, 'lift')) return false;
      if (!act(state, id, 'floor', floors[i])) return false;
    }
    return true;
  };
  const raised = raise();
  return fill() && raised;
}

function station(state, id, depth, axis) {
  if (!site(state, id)) return false;
  if (!state.stations[id] && !act(state, id, 'entrance')) return false;
  for (let d = 1; d <= depth; d++) if (!state.stations[id].levels[d] && !act(state, id, 'concourse', { depth: d })) return false;
  const level = state.stations[id].levels[depth];
  if (!level.platform && !act(state, id, 'platform', { depth, axis })) return false;
  return true;
}

// Stations along a list of blocks on one depth, joined into one line.
function line(state, stops, depth) {
  for (const [id, axis] of stops) if (!station(state, id, depth, axis)) return false;
  for (let i = 1; i < stops.length; i++) {
    const a = platformKey(stops[i - 1][0], depth);
    const b = platformKey(stops[i][0], depth);
    if (platformFor(state, a).line !== null && platformFor(state, a).line === platformFor(state, b).line) continue;
    const points = railPath([coord(LOT[stops[i - 1][0]])], coord(LOT[stops[i][0]]), platformFor(state, a).axis, platformFor(state, b).axis);
    const quote = connectTrackQuote(state, a, b, points);
    if (!quote) return false;
  }
  return true;
}
function connectTrackQuote(state, a, b, points) {
  for (let tries = 0; tries < 40; tries++) {
    const result = connectTrack(state, a, b, points);
    if (result.ok) return true;
    if (result.reason !== 'Insufficient cash' || !fund(state, result.price)) return false;
  }
  return false;
}

// Dearest loans first, while the cash would still cover the cushion.
function repaySpare(state, keep) {
  const loans = [...loansOf(state)].sort((a, b) => interestRate(state, b) - interestRate(state, a));
  for (const loan of loans) if (state.cash - loan.balance > keep) repay(state, loan.id);
}

// Cheapest blocks by today's asking price that pass a test.
function cheapest(state, test, count = 1) {
  return PARCELS.filter(lot => !state.holdings[lot.id] && !state.rivals?.[lot.id] && test(lot))
    .map(lot => ({ id: lot.id, price: landPrice(state, lot.id) + (siteNeedsClearing(state, lot.id) ? removalCost(state, lot.id) : 0) }))
    .sort((a, b) => a.price - b.price).slice(0, count).map(item => item.id);
}

const near = (id, ids, blocks) => ids.some(other => distance(LOT[id], LOT[other]) <= blocks);

// A cheap block on the same street as id, 2 to 4 blocks along, for a straight tunnel.
const along = (state, id, taken = []) => cheapest(state, lot => lot.id !== id && !taken.includes(lot.id) &&
  ((lot.y === LOT[id].y && Math.abs(lot.x - LOT[id].x) >= 2 && Math.abs(lot.x - LOT[id].x) <= 4) ||
   (lot.x === LOT[id].x && Math.abs(lot.y - LOT[id].y) >= 2 && Math.abs(lot.y - LOT[id].y) <= 4)))[0];
// A block picked for the plan, picked again if a rival takes it first.
const pick = (state, key, find) => {
  const id = state.plan[key];
  if (!id || (state.rivals?.[id] && !state.holdings[id] && !state.stations[id])) state.plan[key] = find();
  return state.plan[key];
};
// A plan's floors, top to bottom of the old 8-floor scale, stretched to real storeys: each use
// keeps its share of the tower.
const stretch = (list, count) => Array.from({ length: count }, (_, j) => list[Math.floor(j * list.length / count)]);
const axisTo = (a, b) => Math.abs(LOT[a].x - LOT[b].x) >= Math.abs(LOT[a].y - LOT[b].y) ? 'x' : 'y';
const settle = keep => s => { repaySpare(s, Math.max(keep, -ledger(s).net * 6)); return true; };

// A long sandbox: a first tower with condos to presell, a small one beside it, then more towers
// around them as money allows, and a metro line once two big towers stand a few blocks apart.
// Each step runs at the start of every month, in order, stopping at the first one not done.
const FIRST = stretch(['retail', 'apartments', 'offices', 'condos', 'condos', 'condos', 'apartments', 'offices'], 25);
const SECOND = stretch(['apartments', 'offices', 'condos', 'condos', 'apartments'], 12);
const nearby = (s, blocks) => lot => near(lot.id, [s.plan.a], blocks);
const PLAN = [
  s => tower(s, pick(s, 'a', () => cheapest(s, lot => along(s, lot.id) !== undefined)[0]), 'standard', FIRST),
  settle(10000),
  s => tower(s, pick(s, 'b', () => cheapest(s, nearby(s, 3))[0]), 'compact', SECOND),
  s => tower(s, pick(s, 'c', () => cheapest(s, lot => lot.id !== s.plan.b && distance(LOT[lot.id], LOT[s.plan.a]) >= 2 && nearby(s, 4)(lot))[0]), 'standard', FIRST),
  s => !s.progress.metro || line(s, [[s.plan.a, axisTo(s.plan.a, s.plan.c)], [s.plan.c, axisTo(s.plan.a, s.plan.c)]], 1),
  ...[0, 1, 2, 3, 4, 5].map(n => s => tower(s, pick(s, `t${n}`, () => cheapest(s, nearby(s, 4))[0]), n % 2 ? 'standard' : 'compact', n % 2 ? FIRST : SECOND)),
  settle(10000),
];

export function playSandbox({ years = 15, settings = {}, log = false, keep = false } = {}) {
  const state = newSandbox(settings);
  state.plan = {};
  const reached = [];
  let month = 0;
  while (!state.over && state.month <= years * 12) {
    if (state.month !== month) {
      month = state.month;
      state.plan.step = PLAN.findIndex(step => !step(state));
      // Keep a cushion: borrow before cash runs out, and refinance what is finished.
      refinance(state);
      while (state.cash < reserve(state) && borrow(state));
      reached.push(...checkMilestones(state).map(({ track, target }) => ({ id: track.id, target, month: state.month })));
      if (log) console.log(state.month, Math.round(state.cash), Math.round(state.debt), 'gain', MEASURES.gain(state), 'rent', rent(state), 'ledger', ledger(state).net, 'step', state.plan.step, JSON.stringify(state.plan));
    }
    tickSandbox(state, 1);
  }
  if (keep) return state;
  return { months: state.month - 1, over: state.over, gain: MEASURES.gain(state), net: MEASURES.net(state), towers: MEASURES.towers(state), stars: MEASURES.stars(state),
    lines: MEASURES.lines(state), trips: state.trips, debt: Math.round(state.debt), milestones: state.milestones, reached };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const years = Number(process.argv.slice(2).find(arg => !arg.startsWith('-'))) || 15;
  console.log(JSON.stringify(playSandbox({ years, log: process.argv.includes('--log') })));
}
