import { FLOORS, FOOTPRINTS, LOT, MAP, PARCELS, distance } from './districts.mjs';
import { floorsOf } from './units.mjs';

// The city around your towers: land that gets dearer, markets that rise and
// fall, rival developers, and the Capitol view corridor's height cap.
export const RIVAL_EVERY = 4;
export const MAX_RIVALS = 8;
export const CORRIDOR_FLOORS = 8;
const CYCLE = 96;
const PHASE = [0, 32, 64];

const near = (a, b) => distance(LOT[a], LOT[b]) <= 2;

// Congress Avenue south of the Capitol keeps the view open: towers on its blocks stop at 8 floors.
export function inViewCorridor(id) {
  const lot = LOT[id];
  return Boolean(lot && Math.abs(lot.x + .5 - MAP.corridor.x) <= 1 && lot.y >= MAP.corridor.from);
}

export function existingOf(state, id) {
  return state.rivals?.[id] ?? LOT[id]?.existing ?? null;
}

export function rivalsNear(state, id) {
  return Object.keys(state.rivals ?? {}).filter(other => other !== id && near(other, id)).length;
}

// Each lot's demand column after rival towers nearby take their share.
export function demandAt(state, id, column) {
  return LOT[id].demand[column] * (1 - Math.min(.12, .04 * rivalsNear(state, id)));
}

// Austin rents have grown about 2.5% a year over the long run, while a fixed-rate loan stays put.
export const RENT_GROWTH = .025;
export const rentTrend = state => (1 + RENT_GROWTH) ** (Math.max(0, (state.month ?? 1) - 1) / 12);

// Rent for each kind of floor moves on an 8-year cycle, out of step with the others, around a slow rise.
export function market(state, floor) {
  const column = FLOORS[floor]?.demand;
  if (column === null || column === undefined) return 1;
  return (1 + .12 * Math.sin(2 * Math.PI * (state.month + PHASE[column]) / CYCLE)) * rentTrend(state);
}

export function marketTrend(state, column) {
  return Math.cos(2 * Math.PI * (state.month + PHASE[column]) / CYCLE) >= 0 ? 1 : -1;
}

// A 10-year interest cycle adds or takes away up to 0.2% a month.
export function rateCycle(state) {
  return .002 * Math.sin(2 * Math.PI * state.month / 120);
}

// Lot costs in the map are relative; this brings them to downtown Austin land prices per
// floor of tower a block can hold. Towers here top out at 24 floors, about half Austin's
// tallest, so a block costs about half what it would sell for: $3M to $14M.
export const LAND_SCALE = 30;

export function landPrice(state, id) {
  const lot = LOT[id];
  const towers = Object.entries(state.holdings).filter(([other, property]) => property.footprint && other !== id && near(other, id)).length;
  const stations = Object.entries(state.stations).some(([other, station]) => station.lines?.length && near(other, id));
  const lift = 1 + .12 * Math.min(4, towers) + .08 * rivalsNear(state, id) + (stations ? .3 : 0) + Math.min(.3, .004 * state.month);
  return Math.round(lot.cost * LAND_SCALE * lift * (state.rivals?.[id] ? 1.5 : 1) / 50) * 50;
}

export function heightLimit(state, id) {
  const property = state.holdings[id];
  // Austin's downtown density bonus: floors' worth of affordable homes, or a fee per extra floor.
  const bonus = Math.min(3, Math.floor(floorsOf(property, item => item.type === 'affordable') + 1e-6)) + (property.bonus ?? 0);
  const limit = FOOTPRINTS[property.footprint].floors + bonus;
  return inViewCorridor(id) ? Math.min(CORRIDOR_FLOORS, limit) : limit;
}

// Every few months a rival developer takes the most valuable free lot near your towers.
export function rivalMonth(state, news) {
  state.rivals ??= {};
  const mode = state.mode ?? {};
  if (mode.rivals === 'off') return;
  const every = mode.rivalEvery ?? (mode.rivals === 'many' ? 2 : RIVAL_EVERY);
  const most = mode.maxRivals ?? (mode.rivals === 'many' ? 14 : MAX_RIVALS);
  if (state.month % every || Object.values(state.rivals).filter(item => !item.sold).length >= most) return;
  const mine = Object.keys(state.holdings).filter(id => state.holdings[id].footprint);
  if (!mine.length) return;
  // Rivals build on empty land or replace low-rise blocks, as Austin's developers do.
  const free = PARCELS.filter(lot => !state.holdings[lot.id] && (!lot.existing || lot.existing.floors <= 4) && !state.rivals[lot.id] &&
    !inViewCorridor(lot.id) && mine.some(id => distance(lot, LOT[id]) <= 3));
  if (!free.length) return;
  const pick = free.reduce((best, lot) => landPrice(state, lot.id) > landPrice(state, best.id) ? lot : best);
  const height = 22 + ((state.month * 7 + pick.x * 3 + pick.y) % 24);
  state.rivals[pick.id] = { kind: (pick.x + pick.y) % 4, height, occupants: Math.round(height * 2.4), removal: 90 + height * 3, rival: true };
  news.push({ text: `A rival developer took ${pick.name}`, warn: true, id: pick.id });
}
