// Plays each Austin Below scenario with a plain scripted strategy (buy a block, build, let a
// manager lease, borrow when short, repay when flush) and reports the stars it earns.
// Run: node scripts/austin-below-balance.mjs [scenario ...] [--log]
// tests/austin-below-balance.test.mjs uses playScenario to prove every scenario can be won.
import { pathToFileURL } from 'node:url';
import { LOT, PARCELS, coord, distance, liftFloors } from '../austin-below/districts.mjs';
import { inViewCorridor, landPrice, removalCost } from '../austin-below/city.mjs';
import { STEP, borrow, repay } from '../austin-below/finance.mjs';
import { MEASURES, scenarioById } from '../austin-below/scenarios.mjs';
import { buildOnLot, connectTrack, ledger, newScenario, platformFor, platformKey, quoteBuild, railPath, siteNeedsClearing, tickSandbox } from '../austin-below/sandbox.mjs';
import { offers } from '../austin-below/tenants.mjs';
import { MANAGER, operateTower } from '../austin-below/tower-ops.mjs';

const rent = state => ledger(state).rent;
// Borrow in steps until the price is covered with a few months of losses still in hand.
const reserve = state => Math.max(3000, -ledger(state).net * 6);
function fund(state, price) {
  while (state.cash < price + reserve(state)) if (!borrow(state, rent(state)).ok) break;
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
function tower(state, id, footprint, floors, { students = false } = {}) {
  if (!site(state, id)) return false;
  const property = state.holdings[id];
  if (!property.footprint && !act(state, id, 'tower', footprint)) return false;
  const fill = () => {
    // Sign the best-paying tenant on every open floor (or students, where the goal wants them).
    property.floors.forEach((floor, i) => {
      if (students && floor === 'apartments') return;
      if (!property.operations.leases[i] && floor !== 'parking' && !['condos', 'hotel', 'affordable'].includes(floor)) operateTower(state, id, 'lease', i);
    });
    if (students) {
      property.floors.forEach((floor, i) => {
        if (floor === 'apartments' && !property.operations.leases[i] && offers(state, id, i).some(offer => offer.type === 'students')) {
          operateTower(state, id, 'lease', { floor: i, type: 'students' });
        }
      });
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

function repaySpare(state, keep) {
  while (state.debt > 0 && state.cash - STEP > keep && repay(state).ok);
}

// Cheapest blocks by today's asking price that pass a test.
function cheapest(state, test, count = 1) {
  return PARCELS.filter(lot => !state.holdings[lot.id] && !state.rivals?.[lot.id] && test(lot))
    .map(lot => ({ id: lot.id, price: landPrice(state, lot.id) + (siteNeedsClearing(state, lot.id) ? removalCost(state, lot.id) : 0) }))
    .sort((a, b) => a.price - b.price).slice(0, count).map(item => item.id);
}

const at = (x, y) => PARCELS.find(lot => lot.x === x && lot.y === y)?.id;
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
const OFFICE_TOWER = stretch(['retail', 'offices', 'apartments', 'offices', 'apartments', 'offices', 'apartments', 'offices', 'apartments', 'offices', 'offices'], 30);
const SMALL = stretch(['retail', 'apartments', 'offices', 'apartments', 'offices'], 12);
const settle = keep => s => { repaySpare(s, Math.max(keep, -ledger(s).net * 6)); return true; };
const buyout = s => {
  const rival = Object.keys(s.rivals).sort((a, b) => landPrice(s, a) - landPrice(s, b))[0];
  if (rival && (s.boughtOut ?? 0) < 2) { site(s, rival); return false; }
  return (s.boughtOut ?? 0) >= 2;
};

// Each plan runs at the start of every month: steps in order, stopping at the first one not done.
const PLANS = {
  congress: () => [
    s => tower(s, 'congress', 'standard', stretch(['retail', 'offices', 'apartments', 'condos', 'condos', 'condos', 'condos', 'condos'], 25)),
    settle(2000),
  ],
  seaholm: () => [
    s => tower(s, 'seaholm', 'wide', stretch(['retail', 'offices', 'apartments', 'hotel', 'offices', 'apartments', 'affordable', 'offices', 'apartments', 'offices', 'apartments', 'offices'], 33)),
    settle(5000),
  ],
  rainey: () => [
    s => tower(s, 'rainey', 'standard', stretch(['retail', 'hotel', 'retail', 'hotel', 'hotel', 'condos', 'condos', 'condos'], 25)),
    settle(5000),
  ],
  corridor: () => [
    s => tower(s, 'congress', 'standard', stretch(['retail', 'offices', 'offices', 'apartments', 'offices', 'apartments', 'offices', 'offices'], 25)),
    s => tower(s, 'plaza', 'standard', stretch(['retail', 'offices', 'offices', 'apartments', 'offices', 'apartments', 'offices', 'offices'], 25)),
    s => tower(s, pick(s, 'third', () => cheapest(s, lot => inViewCorridor(lot.id))[0]), 'compact', SMALL),
    settle(5000),
  ],
  housing: () => [
    s => tower(s, pick(s, 'home', () => cheapest(s, () => true)[0]), 'standard',
      stretch(['retail', 'apartments', 'apartments', 'affordable', 'apartments', 'affordable', 'apartments', 'affordable', 'apartments', 'apartments', 'apartments'], 33)),
    settle(5000),
  ],
  rates: () => [
    s => tower(s, pick(s, 'first', () => cheapest(s, () => true)[0]), 'standard', stretch(['retail', 'apartments', 'offices', 'condos', 'condos', 'condos', 'apartments', 'offices'], 25)),
    s => tower(s, pick(s, 'second', () => cheapest(s, lot => near(lot.id, [s.plan.first], 3))[0]), 'compact', stretch(['apartments', 'offices', 'condos', 'condos', 'apartments'], 12)),
    settle(10000),
  ],
  rivals: () => [
    s => tower(s, pick(s, 'a', () => at(4, 14)), 'wide', OFFICE_TOWER),
    buyout,
    s => s.progress.metro,
    s => line(s, [[s.plan.a, 'y'], [pick(s, 'b', () => at(4, 8)), 'y']], 1),
    s => tower(s, pick(s, 'c', () => cheapest(s, lot => near(lot.id, [s.plan.a], 3))[0]), 'compact', SMALL),
    s => tower(s, pick(s, 'd', () => cheapest(s, lot => near(lot.id, [s.plan.a], 4))[0]), 'compact', SMALL),
    s => tower(s, pick(s, 'e', () => cheapest(s, lot => near(lot.id, [s.plan.a], 4))[0]), 'compact', SMALL),
    settle(10000),
  ],
  campus: () => [
    s => tower(s, 'drag', 'standard', stretch(['retail', 'apartments', 'apartments', 'apartments', 'offices', 'apartments', 'apartments', 'apartments'], 25), { students: true }),
    s => tower(s, pick(s, 'b', () => cheapest(s, lot => lot.zone === 'ut' && near(lot.id, ['drag'], 4))[0]), 'compact', SMALL),
    s => s.progress.metro,
    s => line(s, [['drag', 'y'], [at(6, 8), 'y']], 1),
    settle(5000),
  ],
  station: () => [
    s => tower(s, 'republic', 'compact', SMALL),
    s => line(s, [['republic', 'y'], [at(4, 14), 'y'], [at(4, 8), 'y']], 1),
    settle(5000),
  ],
  network: () => [
    s => tower(s, pick(s, 'a', () => cheapest(s, lot => along(s, lot.id) !== undefined)[0]), 'wide', OFFICE_TOWER),
    s => tower(s, pick(s, 'b', () => along(s, s.plan.a)), 'wide', OFFICE_TOWER),
    s => s.progress.metro,
    s => line(s, [[s.plan.a, axisTo(s.plan.a, s.plan.b)], [s.plan.b, axisTo(s.plan.a, s.plan.b)]], 1),
    s => tower(s, pick(s, 'c', () => along(s, s.plan.b, [s.plan.a])), 'wide', OFFICE_TOWER),
    s => line(s, [[s.plan.b, axisTo(s.plan.b, s.plan.c)], [s.plan.c, axisTo(s.plan.b, s.plan.c)]], 2),
    ...[0, 1, 2, 3, 4].map(n => s => tower(s, pick(s, `t${n}`, () => cheapest(s, lot => near(lot.id, [s.plan.a, s.plan.b, s.plan.c], 3))[0]), 'compact', SMALL)),
    s => line(s, [[s.plan.c, axisTo(s.plan.c, pick(s, 'd', () => along(s, s.plan.c, [s.plan.a, s.plan.b])))], [s.plan.d, axisTo(s.plan.c, s.plan.d)]], 3),
    settle(10000),
  ],
};

export function playScenario(id, { log = false, until = 0, keep = false } = {}) {
  const state = newScenario(id);
  state.plan = {};
  const plan = PLANS[id]?.() ?? [];
  const scenario = scenarioById(id);
  let month = 0;
  while (!state.result && !(until && state.month >= until)) {
    if (state.month !== month) {
      month = state.month;
      state.plan.step = plan.findIndex(step => !step(state));
      // Keep a cushion: borrow before cash runs out.
      while (state.cash < reserve(state) && borrow(state, rent(state)).ok);
      if (log) console.log(id, state.month, Math.round(state.cash), Math.round(state.debt), 'net', MEASURES.net(state), 'rent', rent(state), 'ledger', ledger(state).net, state.mode.met.join(''), 'step', state.plan.step, JSON.stringify(state.plan));
    }
    tickSandbox(state, 1);
  }
  if (keep) return state;
  return { id, stars: state.result.stars, months: state.result.month, met: state.mode.met, net: MEASURES.net(state), debt: state.debt,
    goals: scenario.goals.map(goal => MEASURES[goal.measure](state)) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const ids = process.argv.slice(2).filter(arg => !arg.startsWith('-'));
  const log = process.argv.includes('--log');
  for (const id of ids.length ? ids : Object.keys(PLANS)) console.log(JSON.stringify(playScenario(id, { log })));
}
