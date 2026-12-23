// Player settings from the main menu: tune the game up or down. The default
// ("Real") is the game as it always played, so nothing changes until a player
// moves a setting. No imports, so the engine, the worker and the menu can all
// read it.
//
// cost:   multiplies what track, stations, portals and the fleet cost to build.
// prices: "eu" builds at high-wage Europe prices (Nordic countries and
//         Switzerland, the game's default); "us" at today's US prices.
// cash:   $M in the treasury of a new city.
// riders: multiplies weekday riders on every line.
// grants: multiplies the ride grant and the share of build cost repaid.
// time:   multiplies construction months.
export const KEY = "right-of-way.settings.1";

export const steps = {
  cost: [0.5, 0.75, 1, 1.5, 2],
  prices: ["eu", "us"],
  cash: [400, 600, 850, 1200, 2000],
  riders: [0.6, 0.8, 1, 1.25, 1.5],
  grants: [0, 0.5, 1, 1.5, 2],
  time: [0.25, 0.5, 1, 1.5, 2],
};

export const defaults = Object.freeze({
  cost: 1,
  prices: "eu",
  cash: 850,
  riders: 1,
  grants: 1,
  time: 1,
});

export const presets = {
  easy: { cost: 0.75, prices: "eu", cash: 1200, riders: 1.25, grants: 1.5, time: 0.5 },
  real: { ...defaults },
  hard: { cost: 1, prices: "us", cash: 600, riders: 0.8, grants: 0.5, time: 1.5 },
};

// Only listed values pass; anything else falls back to the default.
export function clean(t = {}) {
  const out = {};
  for (const k of Object.keys(defaults))
    out[k] = steps[k].includes(t?.[k]) ? t[k] : defaults[k];
  return out;
}

// "easy", "real", "hard", or "" for a mix of your own.
export function presetOf(t) {
  const c = clean(t);
  for (const [name, p] of Object.entries(presets))
    if (Object.keys(defaults).every((k) => p[k] === c[k])) return name;
  return "";
}

export const isDefault = (t) => presetOf(t) === "real";

// The settings the engine reads right now. The game sets them once at start
// (defaults in the daily map, the computer's own city and shared links) and
// sends them to its workers.
export const tune = { ...defaults };
export function setTune(t) {
  Object.assign(tune, clean(t));
  return tune;
}

export function readSettings(storage = globalThis.localStorage) {
  try {
    return clean(JSON.parse(storage?.getItem(KEY) || "{}"));
  } catch {
    return clean();
  }
}
export function writeSettings(t, storage = globalThis.localStorage) {
  const c = clean(t);
  try {
    if (isDefault(c)) storage?.removeItem(KEY);
    else storage?.setItem(KEY, JSON.stringify(c));
  } catch {}
  return c;
}
