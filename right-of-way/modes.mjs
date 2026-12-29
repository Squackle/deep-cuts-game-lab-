// Two ways to play a city on one simulation. The mode only switches features
// on or off; riders, fares, costs and growth are the same maths in both, and
// the Settings (cost, prices, cash, riders, grants, build time) work in both.
//
// simple: build anywhere at once, short construction, finished work opens on
//         its own. For playing casually and watching the network run.
// real:   the full game: districts to unlock, real construction times, and
//         every engineering and planning tool. The advocacy tool.
//
// No imports, so the engine, works.mjs, the menu and a future port (the Unity
// rewrite) can all read it. A city keeps its mode in its save (s.mode); saves
// from before modes are "real", the game they were played as.
export const modeKey = "right-of-way.mode";
export const modes = ["simple", "real"];

// What each mode turns on.
export const features = Object.freeze({
  simple: Object.freeze({
    // Every district is open from the start: nothing to unlock in Expand.
    districts: false,
    // Construction takes a short moment instead of months or years.
    quick: true,
    // Finished work opens as a line (or joins its line) by itself.
    autoOpen: true,
    // Engineering detail: stretch methods, per-km rows, station design.
    detail: false,
    // Timetables: the player sets how often each line runs.
    timetables: false,
    // City reactions: neighbours of new above-ground track push back.
    reactions: false,
    // Ridership view: riders on each stretch of every line, on the map.
    ridership: false,
    // Land pays for transit: what development earns against lines' losses.
    funding: false,
  }),
  real: Object.freeze({
    districts: true,
    quick: false,
    autoOpen: false,
    detail: true,
    timetables: true,
    reactions: true,
    ridership: true,
    funding: true,
  }),
});

// Real months of work that pass in one game month in Simple: a two-year tram
// line builds in a month (5 seconds at normal speed), a decade of high speed
// rail in about five. Build time in Settings still scales it.
export const quickRate = 24;

export const clean = (m) => (m === "simple" ? "simple" : "real");

// The mode the engine reads right now. The game sets it once, from the save.
export const play = { mode: "real" };
export function setMode(m) {
  play.mode = clean(m);
  return play.mode;
}
export const has = (feature, mode = play.mode) => !!features[clean(mode)][feature];

// Months to build in the current mode, from the real months (already scaled by
// Settings). Never under one month, so the work is seen being built.
export const months = (real, mode = play.mode) =>
  has("quick", mode) ? Math.max(1, Math.round(real / quickRate)) : real;

// The mode picked last in the menu, or null if never picked.
export function readMode(storage = globalThis.localStorage) {
  try {
    const m = storage?.getItem(modeKey);
    return modes.includes(m) ? m : null;
  } catch {
    return null;
  }
}
export function writeMode(m, storage = globalThis.localStorage) {
  try {
    storage?.setItem(modeKey, clean(m));
  } catch {}
  return clean(m);
}

// The mode a save plays in. A new city takes the menu's pick; a city opened
// straight from a link with no pick, and every save from before modes, plays
// as it always did (real).
export function modeFor(s, { fresh = false, pick = null } = {}) {
  if (modes.includes(s?.mode)) return s.mode;
  return fresh && pick ? clean(pick) : "real";
}
