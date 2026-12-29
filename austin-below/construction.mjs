import { FOOTPRINTS, MONTH_SECONDS } from './districts.mjs';

// Towers go up the way Austin's do: months of permits, digging and foundation, then about two
// floors a month (structure, skin and fit-out together: a 25-storey tower tops out and opens in
// about a year, a 72-storey one in three). Floors open only once they're built.
export const FLOOR_MONTHS = .5;

export function builtFloors(property) {
  if (!property?.footprint) return 0;
  return Math.min(property.floors.length, property.built ?? property.floors.length);
}

export function rising(property) {
  return builtFloors(property) < (property?.floors?.length ?? 0);
}

export const permitMonths = footprint => FOOTPRINTS[footprint]?.months ?? 0;

// Month the next floor tops out, or null when nothing is queued.
export function nextFloorMonth(state, property) {
  if (!rising(property)) return null;
  const start = Math.max(state.month, property.ready ?? 0);
  const left = Math.max(0, FLOOR_MONTHS * MONTH_SECONDS - (property.work ?? 0));
  return start + Math.ceil(left / MONTH_SECONDS);
}

export function tickConstruction(state, seconds) {
  for (const property of Object.values(state.holdings)) {
    if (!property.footprint) continue;
    property.built ??= property.floors.length;
    if (!rising(property) || state.month < (property.ready ?? 0)) {
      property.work = 0;
      continue;
    }
    property.work = (property.work ?? 0) + seconds;
    while (rising(property) && property.work >= FLOOR_MONTHS * MONTH_SECONDS) {
      property.work -= FLOOR_MONTHS * MONTH_SECONDS;
      property.built++;
    }
    if (!rising(property)) property.work = 0;
  }
}

// Month a queued floor opens, counting the floors below it.
export function floorOpens(state, property, index) {
  const next = nextFloorMonth(state, property);
  if (next === null || index < builtFloors(property)) return null;
  return Math.ceil(next + (index - builtFloors(property)) * FLOOR_MONTHS - 1e-9);
}
