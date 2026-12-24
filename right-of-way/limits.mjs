// How big a drawn play area may be, in one place: the Draw screen (draw.mjs), the
// Lab's build queue (functions/api/right-of-way/areas.mjs) and the builder
// (area.py reads the numbers out of this file) all use these.
export const MAX_KM2 = 150000;
export const MIN_KM2 = 40;
// People too: past about 21M living in its towns a map slows phones down.
// Town populations (us-places.json) stand in for that in the browser:
// San Francisco–LA is 19M (8.2M commuters, smooth), the Northeast 24M (17.9M, slow).
export const MAX_PEOPLE = 21_000_000;
// The builder counts commuters instead and stops at 9.5M.
export const MAX_COMMUTERS = 9_500_000;
