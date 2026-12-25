// A play area a player drew on the US map (menu.mjs Draw, built by area.py).
// boot.mjs (and area-worker.mjs in a worker) puts the area's area.json on
// globalThis.__rowArea before the game's modules load; with none, every module
// keeps the Austin and San Antonio map exactly as it was.
//
// Modules that hold Austin's own places (airports.mjs, stations.mjs, map.mjs,
// places.mjs, growth.mjs, fares.mjs, aims.mjs, engine.mjs) import `area` from
// here and use its lists instead. region.mjs and rates.mjs are generated data,
// so they are filled in place here, before anything reads them.
import { region } from "./region.mjs";
import { rates } from "./rates.mjs";

export const area = globalThis.__rowArea || null;

// The area id in the address: ?area=<id> (6 to 32 letters and digits).
export const areaIdOf = (search) => {
  const id = new URLSearchParams(search).get("area");
  return id && /^[a-z0-9]{6,32}$/.test(id) ? id : null;
};
// Where an area's files are served (functions/api/right-of-way/area-file.js).
export const areaBase = (id) => "/api/right-of-way/area-file/" + id + "/";
// A map file's address: the area's copy, or the one beside the game.
// A map cut from a rail region (cut.mjs) keeps its files in memory instead.
// ?v= is the build's stamp, so a rebuilt map's files never mix with old copies.
export const dataUrl = (name) => (area ? area.urls?.[name] || areaBase(area.id) + name + "?v=" + encodeURIComponent(area.stamp || area.built || "") : name);
// Where the game's own centre is: the biggest town. area.py puts it at 0, 0; a cut
// keeps its rail region's origin, so its biggest town sits elsewhere.
export const homePoint = () => area?.home || [0, 0];

if (area) {
  for (const k of Object.keys(region)) delete region[k];
  Object.assign(region, area.region);
  for (const k of Object.keys(rates)) delete rates[k];
  Object.assign(rates, area.rates);
}

// Save keys: a drawn area keeps its own city, sandbox and watch saves.
export const areaKey = (key) => (area ? key + ".area." + area.id : key);
export const areaMode = (mode) => (area ? mode + ":" + area.id : mode);
// The biggest town, which area.py puts at 0, 0 as downtown Austin is.
export const mainTown = () => (area ? area.region.towns[0]?.[0] || area.name : "Austin");
