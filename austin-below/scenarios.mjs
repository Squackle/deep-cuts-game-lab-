import { LOT, NEIGHBORHOODS } from './districts.mjs';
import { bookValue, inViewCorridor } from './city.mjs';
import { TENANTS } from './tenants.mjs';

// Measures the campaign's goals read. Each takes the game state and returns a number.
const towers = state => Object.entries(state.holdings).filter(([, property]) => property.footprint);
const floorsOf = kind => state => towers(state).reduce((sum, [, property]) => sum + property.floors.filter(floor => floor === kind).length, 0);
const tenantsOf = type => state => towers(state).reduce((sum, [, property]) =>
  sum + property.operations.leases.filter(tenant => tenant?.type === type).length, 0);
const starTowers = (stars, where = () => true) => state => towers(state).filter(([id, property]) => where(id) && property.operations.stars >= stars).length;

export const MEASURES = {
  towers: state => towers(state).length,
  stars: state => towers(state).reduce((best, [, property]) => Math.max(best, property.operations.stars), 0),
  // Equity gained: cash less the loan, plus land and towers at what they cost, less what you started with
  // (a lot a scenario hands you counts nothing).
  net: state => Math.round(state.cash - state.debt + bookValue(state) - (state.mode?.equity ?? 0)),
  debt: state => state.debt,
  trips: state => state.trips,
  lines: state => state.lines.length,
  longestLine: state => state.lines.reduce((best, line) => Math.max(best, line.stops.length), 0),
  leased: state => towers(state).reduce((sum, [, property]) => sum + property.operations.leases.filter(Boolean).length, 0),
  residents: state => towers(state).reduce((sum, [, property]) => sum + property.operations.leases.filter(tenant =>
    tenant && ['apartments', 'condos', 'affordable'].includes(TENANTS[tenant.type]?.kind)).length, 0),
  kinds: state => towers(state).reduce((best, [, property]) => Math.max(best, new Set(property.floors).size), 0),
  hotel: floorsOf('hotel'),
  retail: floorsOf('retail'),
  affordable: floorsOf('affordable'),
  students: tenantsOf('students'),
  boughtOut: state => state.boughtOut ?? 0,
  months: state => state.over ? 0 : state.month - (state.mode?.startMonth ?? 1),
  stationTowers: state => towers(state).filter(([id]) => state.stations[id]).length,
  corridorTowers: state => towers(state).filter(([id]) => inViewCorridor(id)).length,
  corridorStars3: starTowers(3, inViewCorridor),
  campusTowers: state => towers(state).filter(([id]) => LOT[id].zone === 'ut').length,
  stars3: starTowers(3),
  stars4: starTowers(4),
};

const goal = (measure, target, icon, name, below = false) => ({ measure, target, icon, name, below });

// Each scenario: what you start with (start.loan: the opening loan, in $k; start.cash: cash in hand,
// the loan plus any partners' equity or city grant), how long you have, and three goals, one star
// each. Money goals count equity gained: cash less the loan plus what your land and towers cost.
export const SCENARIOS = [
  { id: 'congress', name: 'First tower on Congress', icon: 'tower', months: 60, start: { own: ['congress'], loan: 150000 },
    goals: [goal('stars', 2, 'star', '2★ tower'), goal('net', 50000, 'cash', '$50M ahead'), goal('debt', 0, 'debt', 'Loan paid off', true)] },
  { id: 'seaholm', name: 'Seaholm mixed use', icon: 'condo', months: 48, start: { own: ['seaholm'], loan: 150000 },
    goals: [goal('kinds', 4, 'cutaway', '4 kinds of floor in one tower'), goal('stars', 3, 'star', '3★ tower'), goal('leased', 30, 'key', '30 floors filled')] },
  { id: 'rainey', name: 'Rainey Street nights', icon: 'bed', months: 48, start: { own: ['rainey'], loan: 150000 },
    goals: [goal('hotel', 8, 'bed', '8 hotel floors'), goal('retail', 2, 'shop', '2 shop floors'), goal('net', 80000, 'cash', '$80M ahead')] },
  { id: 'corridor', name: 'Capitol view corridor', icon: 'view', months: 60, start: { own: ['congress', 'plaza'], portfolio: true, loan: 100000 },
    goals: [goal('corridorTowers', 3, 'view', '3 towers on Congress'), goal('corridorStars3', 2, 'star', '2 of them at 3★'), goal('leased', 50, 'key', '50 floors filled')] },
  { id: 'housing', name: 'Housing crunch', icon: 'home', months: 48, start: { month: 24, loan: 225000 },
    goals: [goal('residents', 25, 'home', '25 floors of homes'), goal('affordable', 8, 'affordable', '8 affordable floors'), goal('stars', 3, 'star', '3★ tower')] },
  { id: 'rates', name: 'Rate shock', icon: 'trend', months: 48, start: { rateBump: .003, bumpFrom: 12, loan: 250000 },
    goals: [goal('months', 47, 'calendar', 'Stay open 4 years'), goal('towers', 2, 'tower', '2 towers'), goal('net', 30000, 'cash', '$30M ahead')] },
  { id: 'rivals', name: 'Rival developers', icon: 'demolish', months: 72, start: { rivalEvery: 2, maxRivals: 14, loan: 300000, cash: 800000 },
    goals: [goal('towers', 4, 'tower', '4 towers'), goal('boughtOut', 2, 'demolish', 'Buy out 2 rivals'), goal('stars', 4, 'star', '4★ tower')] },
  { id: 'campus', name: 'Campus edge', icon: 'students', months: 60, start: { own: ['drag'], loan: 250000, cash: 550000 },
    goals: [goal('students', 15, 'students', '15 student floors'), goal('campusTowers', 2, 'tower', '2 towers by campus'), goal('trips', 300, 'people', '300 metro trips')] },
  { id: 'station', name: 'Station deal', icon: 'station', months: 48, start: { own: ['republic'], metro: true, loan: 250000, cash: 550000 },
    goals: [goal('stationTowers', 1, 'station', 'Station inside a tower'), goal('longestLine', 3, 'rail', 'A line with 3 stops'), goal('trips', 500, 'people', '500 metro trips')] },
  { id: 'network', name: 'Downtown network', icon: 'rail', months: 120, start: { loan: 500000, cash: 1300000 },
    goals: [goal('towers', 8, 'tower', '8 towers'), goal('lines', 3, 'rail', '3 metro lines'), goal('stars4', 3, 'star', '3 towers at 4★')] },
];

export const scenarioById = id => SCENARIOS.find(item => item.id === id);

export function zoneName(id) {
  return NEIGHBORHOODS.find(zone => zone.id === LOT[id]?.zone)?.name ?? '';
}

export function goalMet(state, item) {
  const value = MEASURES[item.measure](state);
  // A goal to stay under a number counts once you have a tower, not by paying back an unspent loan.
  return item.below ? value <= item.target && MEASURES.towers(state) > 0 : value >= item.target;
}

// Goals stay met once reached. The run ends when all three are met or time runs out.
export function checkScenario(state) {
  const mode = state.mode;
  if (mode?.kind !== 'scenario' || state.result) return;
  const scenario = scenarioById(mode.id);
  mode.met ??= [false, false, false];
  if (!state.over) scenario.goals.forEach((item, i) => { if (!mode.met[i] && goalMet(state, item)) mode.met[i] = true; });
  const stars = mode.met.filter(Boolean).length;
  const late = state.month >= mode.startMonth + scenario.months;
  if (state.over || stars === 3 || late) state.result = { stars: state.over ? 0 : stars, month: state.month - mode.startMonth, id: scenario.id };
}
