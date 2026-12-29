import { LOT, NEIGHBORHOODS } from './districts.mjs';
import { inViewCorridor } from './city.mjs';
import { TENANTS } from './tenants.mjs';
import { worth } from './sandbox.mjs';

// Measures the campaign's goals read. Each takes the game state and returns a number.
const towers = state => Object.entries(state.holdings).filter(([, property]) => property.footprint);
const floorsOf = kind => state => towers(state).reduce((sum, [, property]) => sum + property.floors.filter(floor => floor === kind).length, 0);
const tenantsOf = type => state => towers(state).reduce((sum, [, property]) =>
  sum + property.operations.leases.filter(tenant => tenant?.type === type).length, 0);
const starTowers = (stars, where = () => true) => state => towers(state).filter(([id, property]) => where(id) && property.operations.stars >= stars).length;

export const MEASURES = {
  towers: state => towers(state).length,
  stars: state => towers(state).reduce((best, [, property]) => Math.max(best, property.operations.stars), 0),
  net: state => Math.round(state.cash - state.debt),
  // Net worth gained since the scenario began: cash plus what the towers are worth, less loans.
  gain: state => worth(state) - (state.mode?.startWorth ?? 0),
  refinanced: state => state.refinanced ?? 0,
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

// Each scenario: what you start with, how long you have, and three goals, one star each.
export const SCENARIOS = [
  { id: 'congress', name: 'First tower on Congress', icon: 'tower', months: 60, start: { own: ['congress'] },
    goals: [goal('stars', 2, 'star', '2★ tower'), goal('refinanced', 1, 'debt', 'Refinance with a mortgage'), goal('gain', 5000, 'cash', '$5.00M richer')] },
  { id: 'seaholm', name: 'Seaholm mixed use', icon: 'condo', months: 48, start: { own: ['seaholm'] },
    goals: [goal('kinds', 4, 'cutaway', '4 kinds of floor in one tower'), goal('stars', 3, 'star', '3★ tower'), goal('leased', 10, 'key', '10 floors filled')] },
  { id: 'rainey', name: 'Rainey Street nights', icon: 'bed', months: 48, start: { own: ['rainey'] },
    goals: [goal('hotel', 3, 'bed', '3 hotel floors'), goal('retail', 2, 'shop', '2 shop floors'), goal('gain', 5000, 'cash', '$5.00M richer')] },
  { id: 'corridor', name: 'Capitol view corridor', icon: 'view', months: 60, start: { own: ['congress', 'plaza'], portfolio: true },
    goals: [goal('corridorTowers', 3, 'view', '3 towers on Congress'), goal('corridorStars3', 2, 'star', '2 of them at 3★'), goal('leased', 14, 'key', '14 floors filled')] },
  { id: 'housing', name: 'Housing crunch', icon: 'home', months: 48, start: { month: 24 },
    goals: [goal('residents', 10, 'home', '10 floors of homes'), goal('affordable', 3, 'affordable', '3 affordable floors'), goal('stars', 3, 'star', '3★ tower')] },
  { id: 'rates', name: 'Rate shock', icon: 'trend', months: 48, start: { rateBump: .006, bumpFrom: 12 },
    goals: [goal('months', 47, 'calendar', 'Stay open 4 years'), goal('towers', 2, 'tower', '2 towers'), goal('gain', 1000, 'cash', '$1.00M richer')] },
  { id: 'rivals', name: 'Rival developers', icon: 'demolish', months: 72, start: { rivalEvery: 2, maxRivals: 14 },
    goals: [goal('towers', 3, 'tower', '3 towers'), goal('boughtOut', 2, 'demolish', 'Buy out 2 rivals'), goal('stars', 4, 'star', '4★ tower')] },
  { id: 'campus', name: 'Campus edge', icon: 'students', months: 60, start: { own: ['drag'] },
    goals: [goal('students', 6, 'students', '6 student floors'), goal('campusTowers', 2, 'tower', '2 towers by campus'), goal('trips', 300, 'people', '300 metro trips')] },
  { id: 'station', name: 'Station deal', icon: 'station', months: 48, start: { own: ['republic'], metro: true },
    goals: [goal('stationTowers', 1, 'station', 'Station inside a tower'), goal('longestLine', 3, 'rail', 'A line with 3 stops'), goal('trips', 500, 'people', '500 metro trips')] },
  { id: 'network', name: 'Downtown network', icon: 'rail', months: 120, start: { cash: 60000 },
    goals: [goal('towers', 5, 'tower', '5 towers'), goal('lines', 3, 'rail', '3 metro lines'), goal('stars4', 3, 'star', '3 towers at 4★')] },
];

export const scenarioById = id => SCENARIOS.find(item => item.id === id);

export function zoneName(id) {
  return NEIGHBORHOODS.find(zone => zone.id === LOT[id]?.zone)?.name ?? '';
}

export function goalMet(state, item) {
  const value = MEASURES[item.measure](state);
  return item.below ? value <= item.target : value >= item.target;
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
