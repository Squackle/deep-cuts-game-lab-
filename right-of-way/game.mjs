import { anchorReceipts } from "./observed.mjs";
import { heightAt, putDesign, rangeOf, rampGrades } from "./depth.mjs";
import { alignment as geoAlignment, signed as signedHeight, drawSection, tightest } from "./engineering.mjs";
import { demandPanel } from "./demand-ui.mjs";
import { serviceDesk } from "./service.mjs";
import { propertyDesk } from "./property.mjs";
import { impacts, phaseOf, budgetPanel, shareText, preference, strategies, milestones as chapters, snapshot as recordAtlas, replay as playAtlas, studyColors } from "./region-plan.mjs";
import { advance, lease, income, labels } from "./operations.mjs";
import { movement } from "./movement.mjs";
let sync;
import { streets } from "./streets.mjs";
import { walkGraph } from "./walk.mjs";
import * as lots from "./lot.mjs";
import * as fills from "./fill.mjs";
import * as blocks from "./blocks.mjs";
import { draw as kindPull, first as kindsFirst, kindOf as buildKind, shopDraw, shopping } from "./kinds.mjs";
import {
  area,
  band,
  bounds,
  contains,
  footprints,
  hasRate,
  impact,
  appraise,
  overlaps,
  grounded,
  project,
  uses,
  validSite,
  districtPrice,
  landRate,
  sqft,
  liftLand,
} from "./land.mjs";
import {
  modes,
  service,
  quote,
  census,
  forecast,
  tile,
  distance,
  inside,
  adoption,
} from "./engine.mjs";
import { forecast as forecastPlan, outlook, years } from "./outlook.mjs";
import { createMap, places as mapPlaces } from "./map.mjs";
import { curve } from "./curves.mjs";
import { railGraph, nearest, follow } from "./rails.mjs";
import {
  byId,
  corridorAt,
  corridors,
  freight,
  nearCorridor,
  owns,
  priceOf,
  reuse as corridorReuse,
  setBought,
  setOld,
} from "./corridors.mjs";
import { compare, reach as jobsWithin } from "./reach.mjs";
import { createTiming } from "./timing.mjs";
import { resolveEntrances, terminalStop, roadConflict, TARMAC, aeroways, airports as airportsList, airsideAt, airportGrounds, apronAt, blocked as airBlocked, buildAirside, gatherJobs, runwayAt, setAeroways, why as airWhy } from "./airports.mjs";
import { waterBlock, waterCost, waterWhy } from "./water.mjs";
import { pick, track as trackOf, withBought } from "./ways.mjs";
import { below, kindAt, kindsOf, levels, names, ramps, summary, tidy } from "./depth.mjs";
import {
  checkGoals,
  coach,
  coachStep,
  describe,
  held,
  jobMinutes,
  lateGoals,
  lateOpen,
  milestones,
  nextMilestone,
  progress as goalProgress,
  ramp,
  rampMonths,
  reachFrom,
  short,
  speedBonus,
  where as goalPlace,
} from "./goals.mjs";
import { makeUpdateWatcher } from "./updates.mjs";
import { createSound } from "./sound.mjs";
import { region } from "./region.mjs";
import { area as mapArea, areaKey, areaMode, dataUrl, homePoint } from "./area.mjs";
import {
  addStop,
  editCost,
  insertion,
  migrate,
  nextColor,
  removeStop,
  splitLeg,
  withoutStation,
  drawn,
  joined,
  track,
} from "./lines.mjs";
import {
  borrow,
  credit,
  repay,
  rules,
  saleValue,
  settle,
  uplift,
} from "./economy.mjs";
import {
  condition,
  expired,
  fit,
  pastLife,
  rebuild,
  rebuildCost,
  worthRebuild,
  refitCost,
  rentRoll,
  roomWith,
  shopJobs,
} from "./market.mjs";
import { lineCondition, renew, renewal, renewCost } from "./renewal.mjs";
import { fares, migrateFares, record } from "./finance.mjs";
import { fareOf, kindOf } from "./fares.mjs";
import { dials, valueOf } from "./fareopt.mjs";
import { createMoney } from "./money.mjs";
import { createStations, keyOf, nameAll, placeName } from "./stations.mjs";
import { adjust, choices, every, holdAt, standardFleet, step } from "./fleet.mjs";
import { clockText, day as serviceDay, hourOf, rush as rushHours, update as rushHour } from "./rush.mjs";
import {
  advanceWorks,
  assign,
  buildMonths,
  migrateWorks,
  pace,
  planned,
  progress,
  startWork,
  targets,
  workAt,
  workOn,
} from "./works.mjs";
import { has, modeFor, readMode, setMode } from "./modes.mjs";
import { reaction } from "./reactions.mjs";
import {
  allDistricts,
  careerKey,
  pin as pinCash,
  prepare,
  sandboxKey,
  sandboxOn,
  sandboxState,
  switchTo,
} from "./sandbox.mjs";
import {
  blurb,
  encode,
  fromHash,
  hasLink,
  linkFor,
  pack,
  stats as shareStats,
} from "./share.mjs";
import {
  dailyKey,
  dailyOn,
  dailyState,
  modeUrl,
  settle as cityAddress,
  over,
  readStats,
  today,
  value,
} from "./daily.mjs";
import { createDaily } from "./daily-ui.mjs";
import { kindSymbol, symbolSvg, useSymbol } from "./symbols.mjs";
import { areaScores, campusZones, fitFor, offer, offerPrice, openCampuses, pulls, scale as growthScale, starsFor, starText, yearly } from "./growth.mjs";
import { clip, deliver, still } from "./picture.mjs";
import { createSaves, disk } from "./saves-ui.mjs";
import { backup, download as downloadSave, fit as fitStore, readLive, writeLive } from "./saves.mjs";
import { repairSave } from "./repair.mjs";
import { networkLeg, reroute, shares, sharing, path as trackPath } from "./reroute.mjs";
import { agency as agencyPick, choose, downtown, fundOf, hubs, ideas, loss, people, placer, reserve, shortlist, watchKey, watchMine, watchOn } from "./watch.mjs";
import { relief, setTerrain } from "./terrain.mjs";
let reliefMade = false;
import { aims as goalBars, cities as goalCities, short as unmet } from "./aims.mjs";
import { agencies, keepService, realOn, realState, realUrl } from "./scenario.mjs";
import { readSettings, setTune, tune } from "./settings.mjs";
import { addAims, ensureLog, logDecision, logYear, toCsv, toJson, withNow } from "./report.mjs";
import { settingsDialog } from "./menu.mjs";
const $ = (id) => document.getElementById(id);
// #net=… opens someone's shared network in a copy that is never saved. It
// runs like the sandbox, without reading or writing either save.
const shared = await fromHash(location.hash);
const viewing = !!shared && !shared.error;
// ?sandbox opens the no-budget sandbox, in its own save slot.
const sandbox = sandboxOn(location.search) || viewing;
// ?watch: the computer plays a city of its own, saved apart (watch.mjs).
// ?real=capmetro or ?real=via: start as the real agency today (scenario.mjs).
// A drawn area (?area=, area.mjs) has no real networks or daily map.
const realId = sandbox || mapArea ? null : realOn(location.search),
  real = !!realId,
  agency = real ? agencies[realId] : null;
// Watch in a scenario (a real network start) is always a takeover of it.
const watching = !sandbox && watchOn(location.search) && (!real || watchMine(location.search)),
  // The computer plays your own city (?watch=mine).
  takeover = watching && watchMine(location.search);
// ?daily opens today's shared map, in its own save slot (see daily.mjs).
const dailyMode = !sandbox && !real && !watching && !mapArea && dailyOn(location.search),
  day = dailyMode ? today() : "";
const key = viewing
    ? null
    : areaKey(sandbox
      ? sandboxKey
      : real
        ? agency.key
      : watching
        ? takeover
          ? careerKey
          : watchKey
        : dailyMode
        ? dailyKey
        : careerKey),
  num = (n) => Math.round(n).toLocaleString("en-US");
// The player's settings from the main menu (settings.mjs). The daily map, the
// computer's own city and shared links always play at the defaults.
setTune(dailyMode || viewing || (watching && !takeover) ? {} : readSettings());
// Whole millions drop the ".00" (rewards, milestones).
const cash = (n) => money(n).replace(".00M", "M");
// Build time: months up to two years, then years.
const span = (m) => (m < 24 ? m + " mo" : +(m / 12).toFixed(1) + " yr");
const money = (n) =>
  (n < 0 ? "−" : "") +
  "$" +
  (Math.abs(n) < 1
    ? num(Math.abs(n) * 1000) + "k"
    : Math.abs(n) >= 1000
      ? (Math.abs(n) / 1000).toFixed(2) + "B"
      : Math.abs(n).toFixed(2) + "M");
const row = (a, b) =>
  '<div class="row"><span>' + a + "</span><b>" + b + "</b></div>";
// How full a station area is: a bar and a percent, green to amber to red.
const fillBar = (built, room) => {
  const f = room > 0 ? built / room : 0;
  return (
    '<span class="afill ' +
    (f > 1 ? "over" : f > 0.75 ? "near" : "ok") +
    '" title="' +
    num(built) +
    " / " +
    num(room) +
    ' homes + jobs"><i style="width:' +
    Math.min(100, Math.round(f * 100)) +
    '%"></i></span>' +
    num(f * 100) +
    "%"
  );
};
// The station area nearest a point (as siteMarkets picks), or null.
function areaAt(p) {
  let best = null,
    d = 1500;
  for (const a of now().areas || []) {
    const e = Math.hypot(a.p[0] - p[0], a.p[1] - p[1]);
    if (e < d) (d = e), (best = a);
  }
  return best;
}
const button = (id, label, css = "", disabled = false) =>
  '<button id="' +
  id +
  '" class="' +
  css +
  '" ' +
  (disabled ? "disabled" : "") +
  ">" +
  label +
  "</button>";
const on = (id, f) => ($(id).onclick = f);
const icon = (d) =>
  '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  d +
  '"/></svg>';
// Share (three joined dots).
const shareIcon =
  "M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6M6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6M8.6 13.5l6.8 4M15.4 6.5l-6.8 4";
// Picture (framed hills), for saving the map.
const pictureIcon = "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01";
// Railway track (two rails and ties), for old rail corridors.
const railIcon = "M8 3v18M16 3v18M6 6h12M6 10h12M6 14h12M6 18h12";
const corridorRate = corridorReuse.price;
const esc = (t) =>
  String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// Waste bin, for deleting stations.
const bin = "M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3";
// Two tracks joining (share another line's track).
const merge = "M6 3v4c0 4 6 5 6 9v5M18 3v4c0 4-6 5-6 9";
// Map pin (locate), clock (build time) and crane (construction).
const pin = "M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11zM12 10h.01";
const clock = "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 7v5l3 2";
const crane = "M4 21h8M7 21V4l13 3M7 4l5 3M20 7v4M18 11h4v3h-4zM7 9h5";
// Rider (weekday riders) and coin stack (profit a month).
const rider = "M9 7a3 3 0 1 0 6 0a3 3 0 1 0-6 0M5 21v-1a7 7 0 0 1 14 0v1";
const coins =
  "M4 7c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3M4 7v5c0 1.7 3.6 3 8 3s8-1.3 8-3V7M4 12v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5";
// The month a build finishes, as "Jul 2027".
const readyOn = (m) =>
  new Date(2026, m, 1).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
  });
const sound = createSound();
let message;
function notify(t) {
  clearTimeout(message);
  $("notice").classList.remove("pop");
  $("notice").textContent = t;
  $("notice").hidden = false;
  message = setTimeout(() => ($("notice").hidden = true), 3400);
}
// A new city starts with no land: the first 5 tiles in Expand are free.
const initial = {
  cash: tune.cash,
  owned: [],
  free: 5,
  lines: [],
  sites: [],
  drawings: [],
  month: 0,
  bonus: false,
};
// Slots and automatic backups for the city and the sandbox (saves-ui.mjs).
// After a crash, the backups are offered here, before the save is read.
const saves =
  viewing || dailyMode || watching
    ? null
    : createSaves({
        store: localStorage,
        mode: areaMode(sandbox ? "sandbox" : real ? realId : "city"),
        key,
        notify,
        when: readyOn,
        money: sandbox ? null : cash,
      });
let restored = null;
try {
  restored = await saves?.boot();
} catch {}
let s = sandbox ? sandboxState() : dailyMode ? dailyState(day) : initial,
  fresh = true;
// A real network with no save yet starts from its schedule file.
if (real && !localStorage.getItem(key))
  try {
    const net = await (await fetch("scenarios/" + realId + ".json")).json();
    s = realState(realId, net);
  } catch {
    s = { ...initial, real: realId };
  }
if (viewing) {
  s.lines = shared.lines;
  s.stations = shared.stations;
  s.month = shared.month;
  s.nextLine = shared.nextLine;
} else
  try {
    // A save may be plain, deflated, or in IndexedDB (saves.mjs writeLive).
    const saved = localStorage.getItem(key),
      old = await readLive(localStorage, key);
    // Yesterday's daily save gives way to today's map.
    if (!dailyMode || old?.daily?.day === day) {
      fresh = !saved;
      s = old || s;
    }
  } catch {}
// A save whose overdraft compounded for centuries (Logan, Dec 24 2026:
// −$635,935,323B after 185 years at 18% a year): what it owes becomes a
// $1B loan and its cash starts at zero, so the city can be played again.
if (!Number.isFinite(s.cash) || s.cash < -1e5 || !Number.isFinite(s.debt ?? 0)) {
  s.cash = 0;
  s.debt = Math.min(Number.isFinite(s.debt) ? Math.max(s.debt, 1000) : 1000, 1e5);
  s.red = 0;
  s.cut = false;
}
if (dailyMode) {
  fresh = false;
  // A second run of the day is practice: the first finished one counts.
  try {
    if (!s.daily.done && readStats(localStorage).days[day])
      s.daily.practice = true;
    s.coached ||= !!JSON.parse(localStorage.getItem(careerKey))?.coached;
  } catch {}
}
// The sandbox skips the guide; it has its own paragraph there.
if (sandbox) (prepare(s), (fresh = false));
if (real) (fresh = false), keepService(s);
// Watch needs no guide or tips: nobody is playing.
if (watching) {
  // Your own city keeps your property manager setting for when you're back.
  if (takeover && !s.takeover) s.takeover = { manager: !!s.manager, spent: s.spent || 0, month: s.month };
  (fresh = false), (s.coached = true), (s.manager = true);
} else if (s.takeover) {
  s.manager = s.takeover.manager;
  delete s.takeover;
}
// A visit that ended without leaving the page (the tab crashed or ran out of
// memory) leaves this mark behind. The next visit then sets aside the route
// that was open for editing, which is the likeliest cause, and starts paused.
const bootMark = "right-of-way.boot";
let recovering = false,
  setAside = false;
if (key)
  try {
    recovering = localStorage.getItem(bootMark) === key;
    // Saves from before this mark existed: an open edit of a line is set
    // aside once, since one could crash every visit (Dec 2026).
    if (!localStorage.getItem(bootMark + ".v1") && s.draft?.editing != null)
      recovering = true;
    localStorage.setItem(bootMark + ".v1", "1");
    localStorage.setItem(bootMark, key);
  } catch {}
if (recovering && s.draft?.points?.length) {
  try {
    localStorage.setItem(key + ".setaside", JSON.stringify(s.draft));
  } catch {}
  delete s.draft;
  setAside = true;
}
// A new city started from the menu opens on the town picked there.
const startKey = "right-of-way.start";
if (key === careerKey && !takeover)
  try {
    const start = JSON.parse(localStorage.getItem(startKey) || "null");
    if (fresh && start?.name && Array.isArray(start.p)) s.home = { name: String(start.name), p: start.p.slice(0, 2).map(Number) };
    localStorage.removeItem(startKey);
  } catch {}
// Simple or Realistic (modes.mjs). Your own city keeps the mode it was started
// in; a new one takes the menu's pick. The sandbox, real networks, the daily
// map, the computer's own city and shared links play the full game.
const ownCity = !sandbox && !real && !dailyMode && !viewing && !(watching && !takeover);
if (ownCity) s.mode = modeFor(s, { fresh, pick: readMode() });
setMode(ownCity ? s.mode : "real");
const simple = ownCity && !has("districts");
// Simple: every district is open from the start.
if (simple) {
  const open = new Set(s.owned || []);
  for (const k of allDistricts()) open.add(k);
  s.owned = [...open];
}
// Routes out of step with themselves are mended before anything draws them.
const mended = repairSave(s);
migrate(s);
migrateFares(s);
migrateWorks(s);
s.stations ??= s.lines.flatMap((l) => l.points.map((p) => ({ p })));
const cleared = new Set(s.cleared || []);
let roads, db;
for (const lot of s.sites)
  if (!lot.ring) {
    const [a, b] = lot.p;
    lot.ring = [
      [-45, -45],
      [45, -45],
      [45, 45],
      [-45, 45],
    ].map(([x, y]) => [a + x, b + y]);
    lot.plan = { use: 0, stories: 3, coverage: 55, share: 70 };
    lot.homes = Math.round((lot.residents || 0) / 1.25);
    lot.legacy = true;
  }
// Saves from before buildings aged start their clock today, and so do
// buildings' lives and lines' wear in saves from before those (Dec 2026).
for (const lot of s.sites)
  if (lot.phase === "open") (lot.refit ??= s.month), (lot.built ??= s.month);
if (!sandbox) for (const l of s.lines) l.renewed ??= s.month;
let resetting = false;
// Watch saves at most every 3 seconds: writing the whole city each month
// can take longer than a frame.
let saveLater = 0;
function save() {
  if (resetting || !key) return;
  if (watching) {
    saveLater ||= setTimeout(() => ((saveLater = 0), write()), 3000);
    return;
  }
  write();
}
// Saving never fails (Logan, Dec 24 2026: "You have to be able to save the
// city no matter what"): when localStorage is full, saves.mjs makes room,
// deflates, or moves the game to IndexedDB; with no room anywhere the game
// comes as a file to keep (once per visit, not every month).
let writing = null,
  handed = false;
function write() {
  if (resetting || !key) return;
  const json = JSON.stringify(s);
  try {
    // Old backups make way when storage is full.
    fitStore(localStorage, key, json);
    return;
  } catch {}
  if (writing) return;
  writing = writeLive(localStorage, key, json)
    .then((where) => {
      if (where !== "none" || handed) return;
      handed = true;
      downloadSave(json, "right-of-way-" + (key.replace(/^right-of-way\./, "") || "city") + ".json");
      notify("No room left on this device, so your city was saved as a file. Open it from Saves.");
    })
    .finally(() => (writing = null));
}
const ui = {
  tab: 0,
  // Expand: districts picked for checkout, and the rectangle being dragged.
  picks: new Set(),
  // Expand: old rail corridors picked for checkout, by id.
  lines: new Set(),
  box: null,
  lasso: false,
  draft: {
    points: [],
    legs: [],
    kinds: [],
    via: [],
    mode: 0,
    fare: fares[0],
    method: "cut",
  },
  placing: true,
  erasing: false,
  cursor: null,
  ring: [],
  ringBack: [],
  drawing: false,
  // Develop: a zone split into lots by Fill (fill.mjs), or null.
  fill: null,
  lotText: "",
  lotIssue: "",
  lotHeld: -1,
  lotDoomed: -1,
  lotHandle: matchMedia("(pointer: coarse)").matches ? 10 : 6,
  lotGrab: matchMedia("(pointer: coarse)").matches ? 26 : 14,
  cleared,
  grid: true,
  ink: true,
  // Map layers the player can hide. Drawing only: the simulation runs the same.
  showLines: true,
  showStations: true,
  showVehicles: true,
  showSites: true,
  opacity: 0.3,
  heat: "",
  actual: false,
  rails: localStorage.getItem("right-of-way.rails") === "on",
  marker: -1,
  site: null,
  edits: [],
  // Moving the edited line onto another line's track: null, or { from, lines }
  // once the first of its two stops is tapped ({} before).
  sharing: null,
};
const d = ui.draft;
const moneyTab = createMoney({
  ui,
  s: () => s,
  now: () => now(),
  preview: (...a) => preview(...a),
  spawn: () => spawn(),
  // speed() reads the game speed, speed(n) sets it (0 pauses).
  speed: (n) => (n === undefined ? speed : play(n)),
  refresh: () => refresh(),
  refreshLater: (q) => refreshLater(q),
  panel: () => panel(),
  notify: (t) => notify(t),
  $,
  row,
  money,
  num,
  button,
  on,
  icon,
  lineName: (l) => lineName(l),
  ink: (l) => ink(l),
});
const stationsTab = createStations({
  ui,
  s: () => s,
  now: () => now(),
  data: () => data,
  refreshLater: (q) => refreshLater(q),
  panel: () => panel(),
  focus: (pts) => map.focus(pts),
  $,
  row,
  money,
  num,
  button,
  on,
  icon,
  lineName: (l) => lineName(l),
  ink: (l) => ink(l),
});
let reviewed = "",
  reviewCache = null;
let daily = null;
let resumeSpeed = 1,
  speed = 0,
  results,
  data,
  map,
  collapsed = false,
  shapes = [],
  tabNames = [];
const canvas = $("map");
// The route being drawn is saved with the game, so a reload keeps it.
if (
  Array.isArray(s.draft?.points) &&
  s.draft.points.length &&
  s.draft.legs?.length === s.draft.points.length - 1
) {
  Object.assign(d, s.draft);
  ui.placing = false;
}
if (!Array.isArray(d.via)) d.via = [];
// Each leg of the draft keeps how it is built; older saves built them all one way.
if (!Array.isArray(d.kinds) || d.kinds.length !== d.legs.length)
  d.kinds = d.legs.map((_, i) => d.kinds?.[i] || d.method);
s.draft = d;
async function file(path) {
  // A map cut from a rail region (cut.mjs) made its files in memory; big ones
  // are handed over once, so they can be let go.
  const made = globalThis.__rowFiles;
  if (made?.has(path)) {
    const v = made.get(path);
    if (path !== "rails.json" && path !== "limits.json") made.delete(path);
    return v;
  }
  const res = await fetch(dataUrl(path));
  if (!res.ok) throw Error(path);
  if (!path.endsWith(".bin")) return res.json();
  // Footprints and the .z.bin copies of commutes and streets are gzipped.
  const bytes =
    path.startsWith("buildings") || path.endsWith(".z.bin")
      ? await new Response(
          res.body.pipeThrough(new DecompressionStream("gzip")),
        ).arrayBuffer()
      : await res.arrayBuffer();
  // A pack past 65,535 zones stores commuter pairs as 32-bit numbers (area.json "wide").
  return path.startsWith("commutes") ? (mapArea?.wide ? new Uint32Array(bytes) : new Uint16Array(bytes)) : bytes;
}
async function start() {
  // rails.json also prices track on old rail corridors, so it loads with the
  // rest; the game still starts without it (no corridor discount then).
  // walk.bin marks the streets nobody can walk (walk.mjs); without it riders
  // still walk the streets, freeways included.
  // aeroways.json: airport grounds, buildings and aprons (airports.mjs); the
  // game starts without it, with grounds drawn around the runways.
  // elevation.z.bin: ground heights (terrain.mjs); without it the ground is flat.
  // trips.bin: who rides besides commuters (engine.mjs census()); without it
  // only commuters ride.
  let extras = Promise.all((region.buildings || []).map(file)).catch(() => []);
  let [base, streetMap, zones, od, graph, buildings, rails, noWalk, aero, heights, tripBytes] = await Promise.all(
    [
      "base.json",
      "road.json",
      "zones.json",
      "commutes.z.bin",
      "streets.z.bin",
      "buildings.bin",
      "rails.json",
      "walk.bin",
      "aeroways.json",
      "elevation.z.bin",
      "trips.bin",
    ].map((n) =>
      ["rails.json", "walk.bin", "aeroways.json", "elevation.z.bin", "trips.bin"].includes(n) ? file(n).catch(() => null) : file(n),
    ),
  );
  setAeroways(aero);
  const ground = heights && region.terrain ? new Int16Array(heights) : null;
  setTerrain(ground && region.terrain, ground);
  railData = rails;
  setOld(rails);
  own();
  const others = tripBytes ? new Uint8Array(tripBytes) : null;
  data = census(zones, od, others);
  // The packed links (data.packed) replace the raw pairs, here and in the worker.
  od = null;
  $("source").innerHTML = mapArea
    ? '<a href="https://lehd.ces.census.gov/data/">US Census LODES 8</a> · 2022 JT01 primary jobs. ' +
      num(data.total) +
      " home–work links aggregated to 500 m cells across " +
      esc(mapArea.name) +
      " (" +
      region.counties.length +
      " counties, " +
      esc(mapArea.states.join(", ")) +
      "). Roads, water and city limits from TIGER 2024, buildings from Microsoft footprints, rail and airports from OpenStreetMap, ground from AWS Terrain Tiles. Land prices are estimated from density and ACS home values." +
      (others ? ' Errand trips and households with no car per tract from the <a href="https://www.census.gov/programs-surveys/acs">ACS 2019–2023</a>.' : "")
    : '<a href="https://lehd.ces.census.gov/data/">US Census LODES 8</a> · Texas 2022 JT01 primary jobs. ' +
    num(data.total) +
    " home–work links aggregated to 500 m cells across the Austin and San Antonio metro areas (" +
    region.counties.length +
    " counties)." +
    (others
      ? ' Errand trips and households with no car per tract from the <a href="https://www.census.gov/programs-surveys/acs">ACS 2019–2023</a>; shops, schools and clinics from LODES jobs by sector.'
      : "");
  roads = streets(graph, noWalk ? new Uint8Array(noWalk) : null);
  // Track land near open stations is priced with the station premium. The
  // line being edited doesn't raise the price of its own strip.
  // Read once per 100 m cell and month, so planning many routes stays fast.
  let liftKey = "",
    liftCells = new Map();
  liftLand((p) => {
    const k = s.month + "|" + s.lines.reduce((n, l) => n + l.points.length + (l.opened ?? 0), 0) + "|" + s.lines.length + "|" + (liftSkip?.id ?? "");
    if (k !== liftKey) (liftKey = k), (liftCells = new Map());
    const c = Math.round(p[0] / 100) + "," + Math.round(p[1] / 100);
    let u = liftCells.get(c);
    if (u === undefined)
      liftCells.set(c, (u = uplift(p, liftSkip ? s.lines.filter((l) => l !== liftSkip) : s.lines, s.month)));
    return u;
  });
  // Finish the street index before handing the map to the player.
  roads.snap([0, 0], 1);
  data.walk = walkGraph(graph, noWalk ? new Uint8Array(noWalk) : null);
  // Packed file by file, so the outlines are never all unpacked at once.
  db = ui.db = footprints([buildings, ...(await extras)]);
  extras = null;
  buildings = null;
  for (const site of s.sites)
    if (site.legacy) {
      if (site.phase !== "owned")
        for (const v of impact(site.ring, false, db, cleared).hits)
          cleared.add(v.id);
      delete site.legacy;
    }
  s.cleared = [...cleared];
  mapLayers = { ...base, ...streetMap };
  airfields();
  resolveEntrances(roads);
  gatherJobs(zones, data.home, data.work);
  splitOld();
  map = createMap(canvas, mapLayers, data, s, ui);
  if (watching) ui.spike = spike;

  $("notice").hidden = true;
  sync = movement(map, s, ui);
  try {
    sim = worker();
    sim.onmessage = heard;
    sim.onerror = () => (sim = null);
    // The street file goes to the worker, not a copy: the page has its own
    // street index (streets.mjs keeps no hold on the file).
    sim.postMessage({
      kind: "load",
      tune: { ...tune },
      zones,
      od: data.packed,
      graph,
      restricted: noWalk ? new Uint8Array(noWalk) : null,
      walk: data.walk,
      old: rails?.old || null,
      rails: rails ? { freight: rails.freight, passenger: rails.passenger } : null,
      terrain: ground && region.terrain,
      heights: ground,
      aero,
      airside: aeroways.airside,
      trips: others,
    }, [graph]);
    graph = null;
    loadData = { kind: "load", tune: { ...tune }, zones, od: data.packed, trips: others, walk: data.walk, old: rails?.old || null, terrain: ground && region.terrain, heights: ground, aero, airside: aeroways.airside };
    own();
  } catch {
    sim = null;
  }
  setup();
  // Only new agency starts have an unallocated prior-year fare budget.
  if (s.lines.some(l => l.observed?.annualBoardings))
    anchorReceipts(s.lines, forecast(s, data).stats);
  refresh();
}
// Forecasts in the background worker. Each request has an id, and only the newest
// request may replace results or fill a preview, so slow answers never overwrite
// a newer plan. Anything that needs results before the answer arrives computes
// them on the spot from the same snapshot, so the economics never change.
let sim = null,
  asked = 0,
  pending = null,
  // What a forecast worker loads, for Max profit's extra workers.
  loadData = null;
// A forecast worker. In a drawn area it starts from area-worker.mjs, which
// takes the area first so the engine's places match the page's.
function worker() {
  if (!mapArea) return new Worker(new URL("simulation.mjs", import.meta.url), { type: "module" });
  const w = new Worker(new URL("area-worker.mjs", import.meta.url), { type: "module" });
  w.postMessage({ kind: "area", area: { ...mapArea, airports: airportsList } });
  return w;
}
// One more forecast worker with the data and owned corridors loaded.
function spawn() {
  if (!sim || !loadData) throw new Error("no workers");
  const w = worker();
  w.postMessage(loadData);
  w.postMessage({ kind: "bought", ids: sandbox ? "all" : s.rails || [] });
  return w;
}
const latest = {};
const zoneIndex = new Map();
function ask(message) {
  const id = ++asked;
  sim.postMessage({ ...message, id });
  return id;
}
// Watch mode keeps the five longest pieces of main-thread work, for the
// smoothness check (scripts/right-of-way-watch-browser.mjs).
const spikes = [];
function spike(name, t0) {
  const ms = Math.round(performance.now() - t0);
  if (ms < 30) return;
  spikes.push([name, ms, s.month]);
  spikes.sort((a, b) => b[1] - a[1]);
  spikes.length = Math.min(spikes.length, 5);
}
function heard(e) {
  const t0 = performance.now();
  heardNow(e);
  spike("heard:" + (e.data?.track !== undefined ? "track" : e.data?.aims !== undefined ? "aims" : e.data?.result ? "forecast" : "other"), t0);
}
function heardNow({ data: m }) {
  if (tracking.has(m.id)) {
    const done = tracking.get(m.id);
    tracking.delete(m.id);
    return done(m.track ?? m.aims ?? null);
  }
  if (pending?.id === m.id) {
    const p = pending;
    pending = null;
    applyForecast(m.result, p);
  } else
    for (const [k, v] of Object.entries(latest))
      if (v.id === m.id) {
        delete latest[k];
        v.done(
          "reach" in m
            ? m.reach
            : m.result
              ? v.whole
                ? m.result
                : m.result.stats.at(-1)
              : m.leg,
        );
      }
}
function applyForecast(r, p) {
  const at = (i) =>
    p.sites[typeof i === "number" ? i : p.state.sites.indexOf(i)];
  r.lots = new Map([...r.lots].map(([i, v]) => [at(i), v]));
  results = r;
  finish(p.quiet);
}
function now() {
  if (pending) {
    const p = pending;
    pending = null;
    applyForecast(forecast(p.state, data), p);
  }
  return results;
}
function finish(quiet) {
  s.traffic = results.traffic;
  ui.areas = results.areas || [];
  markStars();
  timing?.update();
  sync(results);
  goals();
  if (quiet) {
    status();
    save();
    return;
  }
  status();
  // Watch keeps the side panel hidden unless the finances are open.
  if (!watching || document.body.classList.contains("ledger")) panel();
  map.render();
  save();
}
// Monthly updates: forecast in the background, then update panels when it lands.
function refreshLater(quiet = false) {
  const state = structuredClone({
    lines: s.lines,
    sites: s.sites,
    owned: s.owned,
    manager: s.manager,
    month: s.month,
    traffic: s.traffic,
    growth: s.growth,
    cash: s.cash,
    debt: s.debt,
    cut: s.cut,
    // A real network's sales tax and the services the game doesn't run: left
    // out here, so once the worker answered, VIA and CapMetro lost their
    // sales tax every month (Logan, Dec 24 2026: VIA at −$38M a month).
    levy: s.levy,
    overhead: s.overhead,
    detail: true,
  });
  pending = { state, sites: [...s.sites], quiet };
  if (!sim) return now();
  pending.id = ask({ state });
  save();
}
// Ridership previews while planning. Only the latest request per slot answers.
// whole: done gets the full result instead of the new line's stats.
// settle: the last line is a plan, forecast at the service it would settle at.
function preview(
  { lines, sites, owned, manager, month, traffic, growth, cash, debt, cut, levy, overhead },
  done,
  whole = false,
  slot = "preview",
  settle = false,
) {
  const state = {
    lines,
    sites,
    owned,
    manager,
    month,
    traffic,
    // Won riders and campuses, as in refreshLater: without them a grown city's
    // plans were compared with a smaller city, and every line lost riders.
    growth,
    cash,
    debt,
    cut,
    levy,
    overhead,
  };
  if (!sim) {
    const r = (settle ? forecastPlan : forecast)(state, data);
    return done(whole ? r : r.stats.at(-1));
  }
  latest[slot] = {
    done,
    whole,
    id: ask({ state: structuredClone(state), settle }),
  };
}
// Travel time from a spot, now and with the line being drawn (reach.mjs).
let timing = null;
function travelTime(message, done) {
  if (!sim)
    return done(
      compare(message.lines, message.plan, data, message.origin, message.opts),
    );
  latest.reach = { done, id: ask({ kind: "reach", ...message }) };
}
// Road routing for a new leg. Returns through done(leg); null when no path.
function route(from, to, owned, done, slot="route") {
  const policy = d.policy || "fastest";
  if (!sim) return done(roads.route(from, to, owned, policy));
  latest[slot] = { done, id: ask({ kind: "route", from, to, owned, policy }) };
}
// Ride counter counts up to the new total and flashes the gain. One text
// update per frame for under a second, so it costs nothing next to the map.
let shown = null,
  ticking = 0;
// Small padlock, for grants held back until fares cover 17% of running costs.
const lock = "M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3";
// Fares as a share of running costs, when the next milestone needs 17%.
function gated(goal, results) {
  if (!goal || !held(goal, results)) return null;
  return results.ops ? results.farebox / results.ops : 0;
}
function tick(rides, goal, gate = null) {
  const of = goal
    ? '<span class="of"> / ' +
      short(goal[0]) +
      (gate != null
        ? '</span><span class="gate">' +
          icon(lock) +
          Math.floor(gate * 100) +
          "/" +
          Math.round(rules.recovery * 100) +
          "%"
        : "") +
      "</span>"
    : "";
  const from = shown ?? rides,
    gain = rides - from;
  shown = rides;
  cancelAnimationFrame(ticking);
  if (!gain || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    $("rides").innerHTML = num(rides) + of;
    return;
  }
  if (gain > 0) {
    const stat = $("rides").parentNode;
    stat.dataset.gain = "+" + num(gain);
    stat.classList.remove("up");
    void stat.offsetWidth;
    stat.classList.add("up");
  }
  const t0 = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - t0) / 700),
      e = 1 - (1 - k) ** 3;
    $("rides").innerHTML = num(from + gain * e) + of;
    if (k < 1) ticking = requestAnimationFrame(step);
  };
  ticking = requestAnimationFrame(step);
}
// How full a line runs through the day: a bar per hour from 5:00, amber
// from 90% full, then the busiest hour, lateness and breakdowns (rush.mjs).
// Freight on a line's own old corridor track: the fee it earns and the hour
// it gives up, with a switch. Shown while the line runs on a corridor you own.
function freightRow(l, t, i) {
  if (!(t.freight || (l.nofreight && t.old >= freight.least && freight.modes.includes(l.mode))))
    return "";
  const last = clockText((serviceDay.start + serviceDay.hours - (t.night || 1)) * 60),
    end = clockText((serviceDay.start + serviceDay.hours) * 60);
  return row(
    '<span title="Freight trains run on your track along the old corridor at night. They pay a fee per km and take the last hour, so riders who travel late drive instead.">' +
      icon(railIcon) +
      " Freight</span>",
    '<span class="freight">' +
      (l.nofreight
        ? "Off · trains till " + end
        : "+" + money(t.freight * freight.fee) + "/mo · last train " + last) +
      button("freight" + i, l.nofreight ? "Allow" : "Stop") +
      "</span>",
  );
}
function rushRows(t) {
  const fill = t.rush || [],
    top = t.top ?? 0,
    at = fill.indexOf(Math.max(...fill));
  const bars = fill
    .map(
      (f, h) =>
        '<i class="' +
        (h >= fill.length - (t.night || 0) ? "night" : f >= 0.9 ? "hot" : rushHours[h] ? "peak" : "") +
        '" style="height:' +
        Math.max(8, Math.min(100, f * 100)) +
        '%"></i>',
    )
    .join("");
  return (
    row(
      icon(clock) + " Rush hour",
      '<span class="rush" title="' +
        (at >= 0 ? "Busiest at " + clockText((serviceDay.start + at) * 60) + ". " : "") +
        'Riders who find it too tight or can\'t board drive instead.">' +
        '<span class="bars">' +
        bars +
        '</span><span class="' +
        (top >= 1 ? "neg" : "") +
        '">' +
        Math.round(top * 100) +
        "%</span></span>",
    ) +
    (t.late >= 0.1
      ? row(
          "Late",
          '<span class="neg" title="Packed vehicles take longer at stops. Trips stay slower next month and need more vehicles.">+' +
            t.late.toFixed(1) +
            " min</span>",
        )
      : "") +
    (t.breakdowns >= 0.05
      ? row(
          "Breakdowns",
          '<span title="Worn vehicles, and vehicles packed past full, break down more. Renewing a line brings it back down.">' +
            (t.breakdowns >= 1
              ? t.breakdowns.toFixed(1) + " a month"
              : "1 every " + Math.round(1 / t.breakdowns) + " months") +
            " · " +
            money(t.repairs) +
            "/mo</span>",
        )
      : "")
  );
}
// Short pop on the element that just paid off.
function pop(el) {
  if (!el) return;
  el.classList.remove("pop");
  void el.offsetWidth;
  el.classList.add("pop");
}
function status() {
  const results = now();
  pinCash(s);
  $("cash").textContent = sandbox ? "∞" : money(s.cash);
  // Watch: what the computer has spent so far, in the treasury's own label.
  if (watching) $("cash").previousElementSibling.textContent = "Treasury · " + money((s.spent || 0) - (s.takeover?.spent || 0)) + " spent";
  $("cash").style.color = s.cash < 0 ? "#ff9678" : "";
  const goal = sandbox ? null : nextMilestone(s),
    gate = gated(goal, results);
  tick(results.rides, goal, gate);
  $("goalbar").style.width =
    (goal ? Math.min(100, (100 * results.rides) / goal[0]) : 100) + "%";
  $("goalbar").classList.toggle("held", gate != null);
  $("rides").parentNode.title = sandbox
    ? "Sandbox · no milestones"
    : goal
    ? (results.rides < goal[0]
        ? num(goal[0] - results.rides) + " more weekday rides for a "
        : "Rides reached for the ") +
      (goal[1] ? cash(goal[1]) + " grant" : "★") +
      (gate != null
        ? " · it also needs fares covering " +
          Math.round(rules.recovery * 100) +
          "% of running costs, now " +
          Math.floor(gate * 100) +
          "% (Money tab)"
        : "")
    : "Every ride milestone reached";
  challenge();
  if (daily) daily.card(s.daily.done?.score ?? standing(results));
  $("net").textContent = (results.net >= 0 ? "+" : "") + money(results.net);
  $("net").style.color = results.net >= 0 ? "#82e2bc" : "#ff9678";
  $("date").textContent = new Date(2026, s.month, 1).toLocaleDateString(
    "en-US",
    { month: "short", year: "numeric" },
  );
}
// Daily map score now: cash − debt + what the property would sell for.
function standing(r) {
  let sites = 0;
  s.sites.forEach((v, i) => {
    sites += saleValue(
      v,
      (site, u) => income(site, u, r.markets?.[i], s.month),
      s.lines,
      s.month,
    );
  });
  return value(s, sites);
}
// Ten years are up: pause, keep the result and show it.
function endDaily() {
  play(0);
  const r = now();
  sound.play("goal");
  daily.finish(standing(r), r).then(save);
  save();
  status();
}
// The daily town fills the view, with room for the panel.
function lookAt() {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  map.focus([s.daily.p]);
  map.zoom(Math.min((w <= 760 ? w * 0.94 : w - 340) / 17000, h / 17000) / 0.52);
}
function refresh() {
  pending = null;
  results = forecast({ ...s, detail: true }, data);
  finish(false);
}
function goals() {
  // The sandbox has no milestones, grants or challenges, and real agencies
  // get no game rewards: their money is their own.
  if (sandbox || real) return;
  // Jobs within reach of a named place, for the jobs goal (only when a goal
  // may use it this month).
  const from = s.lines.length ? reachFrom(s) : null;
  if (from)
    results.jobsReach = {
      ...from,
      jobs: jobsWithin(s.lines, data, from.p, {
        minutes: jobMinutes,
        owned: s.owned,
        sites: [...s.sites, ...openCampuses(s)],
      }).jobs,
    };
  for (const e of checkGoals(s, results)) {
    if (e.type === "milestone" || e.type === "late") {
      notify(
        e.type === "late"
          ? "★ " + e.text
          : "★ " +
              num(e.rides) +
              " weekday rides" +
              (e.reward ? " · grant +" + cash(e.reward) : ""),
      );
      pop($("rides").parentNode);
      pop($("notice"));
      sound.play("goal");
    } else if (e.type === "won") {
      notify(
        "⚑ " +
          e.text +
          " · +" +
          cash(e.reward) +
          (e.bonus ? " ⚡+" + cash(e.bonus) : ""),
      );
      pop($("goal"));
      sound.play("goal");
    }
  }
}
// Challenge chip on the map: flag, task, progress, reward. No deadline: while
// a speed bonus is left the reward shows it, with ⚡, and shrinks monthly.
function challenge() {
  const g = s.goal,
    el = $("goal");
  el.hidden = !g || ui.coach >= 0;
  if (el.hidden) return;
  const fast = speedBonus(g, s.month);
  el.className = g.over || "";
  el.innerHTML =
    "<b>⚑</b><span>" +
    describe(g) +
    "</span>" +
    (g.over === "won"
      ? "<b>✓</b>"
      : g.over
        ? "<em>✗</em>"
        : (goalProgress(s, results, g) &&
            "<em>" + goalProgress(s, results, g) + "</em>") +
          "<b>" +
          (fast ? "⚡" : "") +
          "+" +
          cash(g.reward + fast) +
          "</b>");
  // Place goals: a tap shows the place on the map.
  const spot = goalPlace(g);
  el.style.cursor = spot ? "pointer" : "";
  el.onclick = spot ? () => map.focus([spot]) : null;
  el.title =
    (g.over === "won" ? "Done. " : g.over ? "Missed. " : "") +
    "Challenge: " +
    describe(g) +
    (g.over
      ? ". A new one starts next month."
      : " for " +
        money(g.reward) +
        (fast
          ? ", plus " + money(fast) + " for finishing now. The extra shrinks each month."
          : ". No time limit."));
}
// The Build…Money panel folds into one button at the bottom left (style.css
// animates it). Folded, map taps only look; the button shows the open tab.
function deck() {
  const b = $("deck");
  document.body.classList.toggle("folded", collapsed);
  b.setAttribute("aria-expanded", !collapsed);
  b.title = collapsed ? "Open " + tabNames[ui.tab] : "Hide panel";
  b.setAttribute("aria-label", b.title);
  b.innerHTML = icon(collapsed ? shapes[ui.tab] : "M6 9l6 6 6-6");
  remembered();
}
// A folded panel stays folded next visit, once the first steps are done.
let folded = null;
function remembered() {
  if (folded === collapsed || !s.coached) return;
  folded = collapsed;
  try {
    localStorage.setItem("right-of-way.panel", collapsed ? "folded" : "open");
  } catch {}
}
// First visit: three short steps on the map, highlighting the button to press.
// One-time hints (Logan, Dec 23 2026: "Add one-time hints"): each first-
// steps hint shows only after the player has done nothing for 8 seconds on
// that step, stays until the step is done, and never shows again on this
// device. A player who knows the way never sees one.
const hintKey = "right-of-way.hints",
  hintWait = 8000;
let lastInput = performance.now(),
  hinted = new Set();
try {
  hinted = new Set(JSON.parse(localStorage.getItem(hintKey)) || []);
} catch {}
for (const type of ["pointerdown", "keydown", "wheel"])
  addEventListener(type, () => (lastInput = performance.now()), { capture: true, passive: true });
// Looks every second for a hesitating player, without touching the save.
setInterval(() => {
  if (s.coached || ui.hint != null || performance.now() - lastInput < hintWait) return;
  coachUpdate();
}, 1000);
function coachUpdate() {
  if (!$("coach")) return;
  const i = (ui.coach = coachStep(s, {
    draft: d,
    playing: speed > 0,
  }));
  document
    .querySelectorAll(".glow")
    .forEach((el) => el.classList.remove("glow"));
  // The hint showing stays until its step is done; a new one waits for the
  // player to hesitate, and each shows once ever.
  if (ui.hint !== i) ui.hint = null;
  if (i >= 0 && ui.hint == null && !hinted.has(i) && performance.now() - lastInput >= hintWait) {
    ui.hint = i;
    hinted.add(i);
    try {
      localStorage.setItem(hintKey, JSON.stringify([...hinted]));
    } catch {}
  }
  $("coach").hidden = i < 0 || ui.hint !== i || document.querySelector("dialog").open;
  if (i < 0) {
    challenge();
    return save();
  }
  if (ui.hint !== i) return;
  const step = coach[i];
  $("coachText").textContent =
    typeof step.text === "function" ? step.text(s) : step.text;
  const target = step.target(s);
  if (target === "tab2") {
    // A new city's free tiles are picked in Expand.
    if (ui.tab === 2 && !collapsed) $("buy")?.classList.add("glow");
    else $("tab2").classList.add("glow");
  } else if (target === "use") {
    // Finished work is put on a line from the Lines tab.
    if (ui.tab === 1 && !collapsed) $("use")?.classList.add("glow");
    else $("tab1").classList.add("glow");
  } else if (ui.tab === 0 && !collapsed) {
    const el = $(target);
    if (el && !el.classList.contains("active")) el.classList.add("glow");
  } else if (target !== "sp1") $("tab0").classList.add("glow");
  if (target === "sp1") $("sp1")?.classList.add("glow");
  // Folded, the glow moves to the button that opens the panel.
  if (collapsed && document.querySelector("#tabs .glow")) {
    document
      .querySelectorAll("#tabs .glow")
      .forEach((el) => el.classList.remove("glow"));
    $("deck").classList.add("glow");
  }
}
// A year's row in the run log, then its coverage and goals once the worker
// has measured them (aims.mjs).
function yearLog(r) {
  recordAtlas(s,r);
  const y = logYear(s, r, lineName, modes.map((m) => m[0]));
  if (!sim) return;
  const lines = s.lines.map((l) => ({ mode: l.mode, points: l.points, legs: l.legs, method: l.method, platforms:l.platforms, every: l.every })),
    id = ask({ kind: "aims", lines, owned: [...s.owned] });
  tracking.set(id, (m) => addAims(s, y.m, m, goalBars));
}
function month() {
  s.month++;
  if (watching) unstick();
  // Watch runs fast: a forecast still in the worker isn't forced here on the
  // main thread (that stalled frames); last month's stands in.
  const cut = s.cut,
    booked = watching && pending && results ? results : now();
  // Vehicles follow last month's riders; running costs follow the vehicles.
  const fleet = adjust(s, booked),
    // Lines that only ran their vehicles more often add none: no notice.
    moved = fleet.filter((f) => f.added);
  // Packed lines carry some lateness into next month; quiet ones recover.
  const lateWas = s.lines.map((l) => l.late || 0).join();
  rushHour(s, booked);
  const lateMoved = lateWas !== s.lines.map((l) => l.late || 0).join();
  s.lines.forEach((l, i) => {
    const t = booked.stats[i];
    if (!t) return;
    if (t.top >= 1 && !l.packed) {
      l.packed = true;
      notify(lineName(l) + " is packed at rush hour");
      sound.play("warn");
    } else if (t.top < 0.85 && l.packed) delete l.packed;
  });
  if (moved.length) {
    const sign = (n) => (n > 0 ? "+" : "−") + Math.abs(n),
      up = moved.filter((f) => f.added > 0),
      down = moved.filter((f) => f.added < 0),
      sum = (list) => list.reduce((a, f) => a + f.added, 0);
    notify(
      "Vehicles · " +
        (moved.length <= 2
          ? moved.map((f) => lineName(f.line) + " " + sign(f.added)).join(", ")
          : [
              up.length && sign(sum(up)) + " on " + up.length + " lines",
              down.length && sign(sum(down)) + " on " + down.length + " lines",
            ]
              .filter(Boolean)
              .join(", ")),
    );
  }
  for (const note of settle(s, booked)) if (!sandbox) notify(note);
  pinCash(s);
  record(s, booked);
  // Each new year the region grows and station areas win their share of it
  // (growth.mjs); big employers start or stop looking for a site.
  const newYear = s.month % 12 === 0;
  // The year's snapshot for the data export (report.mjs).
  if (newYear && !viewing) yearLog(booked);
  if (newYear) {
    const looking = s.growth?.search;
    for (const note of yearly(s, booked.areas || [], data)) notify(note);
    // A new employer search: a soft, curious chime.
    if (s.growth?.search && s.growth.search !== looking) sound.play("ask");
    ui.campusAt = -1;
    developBadge();
    // How well the people around support each building, with this year's
    // neighbours: shoppers, catchments and the same use next door.
    for (const v of s.sites)
      if (v.plan && v.plan.use !== 4 && ["building", "open"].includes(v.phase))
        v.draw = kindDraw(v.plan.use, v.p, { ...v, shops: shopJobs(v) }, [], v);
  }
  // Lines still building up riders need a fresh forecast each month.
  let change =
    newYear ||
    fleet.length > 0 ||
    lateMoved ||
    cut !== s.cut ||
    s.lines.some((l) => s.month - l.opened <= rampMonths);
  goals();
  let refits = 0,
    refitSpend = 0,
    rebuilds = 0,
    rebuildSpend = 0;
  s.sites.forEach((lot, i) => {
    if (lot.phase !== "open" || lot.spaces) return;
    const rentBefore = income(lot);
    if (advance(lot, s.manager, booked.markets?.[i]?.cap) || rentBefore !== income(lot))
      change = true;
    if (!s.manager && lot.term === 3)
      notify("Leases due soon · Develop → Portfolio");
    // Wear: managers refit below 80% when cash allows, and rebuild once a
    // building is past its life; otherwise a reminder.
    const c = condition(lot, s.month);
    if (expired(lot, s.month)) {
      if (s.manager) {
        // The manager rebuilds once wear shows and the rebuild pays back;
        // until then it waits, with nothing for the player to do.
        if (c < 0.8 && (watching ? rebuildNow(lot) : worthRebuild(lot, s.month, s.cash, income(lot)))) {
          rebuildSpend += rebuildCost(lot);
          spend(rebuildCost(lot));
          rebuild(lot, s.month);
          rebuilds++;
          change = true;
        }
      } else if (!lot.old) {
        lot.old = true;
        notify("Buildings at the end of their life · rebuild in Develop → Portfolio");
      }
    } else if (c < 0.8 && s.manager && s.cash > refitCost(lot, s.month) * (watching ? 1 : 2)) {
      refitSpend += refitCost(lot, s.month);
      spend(refitCost(lot, s.month));
      lot.refit = s.month;
      refits++;
      change = true;
    } else if (c < 0.8 && !lot.worn) {
      lot.worn = true;
      notify("Buildings wearing out · refit in Develop → Portfolio");
    }
  });
  if (refits)
    notify(
      "Manager refitted " +
        refits +
        (refits > 1 ? " buildings · " : " building · ") +
        money(refitSpend),
    );
  if (rebuilds)
    notify(
      "Manager is rebuilding " +
        rebuilds +
        (rebuilds > 1 ? " buildings · " : " building · ") +
        money(rebuildSpend),
    );
  // Lines wear after their years like new: costs rise and trips slow.
  if (!sandbox)
    for (const l of s.lines) {
      const c = lineCondition(l, s.month);
      if (c < 1 && c > 0.5) change = true;
      if (c < 0.8 && !l.worn) {
        l.worn = true;
        notify(lineName(l) + " is wearing out · renew it in Lines");
        sound.play("warn");
      }
    }
  const finished = advanceWorks(s);
  // Simple: finished work opens as a line, or joins the line it extends.
  if (has("autoOpen"))
    for (const w of finished) {
      const target = targets(s, w)[0],
        l = assign(s, w, target);
      if (!l) continue;
      change = true;
      notify(lineName(l) + (target == null ? " opens · " : " · ") + num(l.points.length) + " stops");
    }
  else
    for (const w of finished)
      notify(
        "Built · " +
          (w.line != null ? "add it to its line" : "put it on a line") +
          " in Lines",
      );
  if (finished.length) {
    sound.play(has("autoOpen") ? "open" : "ready");
    worksBadge();
  }
  for (const lot of s.sites)
    if (lot.phase === "building" && lot.opens <= s.month) {
      lot.phase = "open";
      lot.refit = lot.built = s.month;
      change = true;
      notify(lot.name + " opened");
      sound.play("built");
    }
  if (change) {
    const editing =
      document.activeElement?.tagName === "INPUT" ||
      (ui.site?.phase === "ready" && !ui.portfolio);
    refreshLater(editing);
  } else {
    status();
    save();
    if (
      ui.tab === 4 ||
      ui.tab === 5 ||
      (ui.tab === 3 &&
        (ui.portfolio || ui.site?.phase !== "ready") &&
        document.activeElement?.tagName !== "INPUT") ||
      (ui.tab === 1 &&
        finished.length &&
        document.activeElement?.tagName !== "INPUT")
    )
      panel();
  }
  worksTick();
  drilling();
  if (finished.length) coachUpdate();
  if (daily && over(s) && !s.daily.done) endDaily();
  if (watching) {
    // A planning error must never hold up the months: the computer tries again next month.
    try {
      autoplay();
    } catch (err) {
      bot.busy = false;
      bot.say = "Trying again next month";
      console.error(err);
    }
  }
  // Auto develop (Develop tab): up to its share of cash on the blocks that
  // pay best, the watch computer's way.
  else if (s.auto?.on && s.cash > 0 && !s.cut) develop((s.cash * s.auto.pct) / 100);
}
// Watch (watch.mjs): the computer builds its own network with its own money,
// one line at a time, the best kind it can pay for. It borrows when a project
// returns more a year than the loan costs and the bank allows it, and repays
// once cash is comfortable.
// The latest forecast the worker sent, without forcing a new one on the main
// thread (now() would run a whole forecast here and stall the frame).
const seen = () => results;
const bot = { skip: new Set(), H: null, P: null, D: null, target: null, next: 0, busy: false };
// Districts a line's track crosses that the computer doesn't own yet.
function botTiles(line) {
  const out = new Set();
  for (const leg of line.legs)
    for (let j = 1; j < leg.length; j++) {
      const a = leg[j - 1],
        b = leg[j],
        n = Math.max(1, Math.ceil(distance(a, b) / 250));
      for (let k = 0; k <= n; k++)
        out.add(tile(a.map((v, i) => v + ((b[i] - v) * k) / n)));
    }
  return [...out].filter((k) => !s.owned.includes(k));
}
function botPrice(line) {
  const need = botTiles(line),
    prices = need.map((k) => district(k).cost).sort((a, b) => b - a);
  // The computer's city starts with 5 free tiles too.
  prices.splice(0, s.free || 0);
  return {
    need,
    cost: quote(line, [...s.owned, ...need]).cost + prices.reduce((a, v) => a + v, 0),
  };
}
// A planned line's track comes from ways.mjs, in the worker when there is
// one so the map keeps moving: bus and BRT on real streets, rail stretch by
// stretch the cheapest realistic way. done(track or null).
let botRails = null,
  botOld = null;
const tracking = new Map();
function botTrack(mode, points, done) {
  const owned = [...s.owned],
    mine = s.rails || [];
  if (sim) {
    const id = ask({ kind: "track", mode, points, owned, mine });
    tracking.set(id, done);
    return;
  }
  if (railData) {
    botRails ||= railGraph({ freight: railData.freight, passenger: railData.passenger });
    botOld ||= railData.old ? railGraph({ old: railData.old }) : null;
  }
  done(trackOf({ roads, rails: botRails, old: botOld, owned, mine, place: placer(data) }, mode, points));
}
// What a stretch's own strip costs: the land (free along a public street)
// and every building in the way, bought and knocked down, unless it runs in
// a deep tunnel under them (land.mjs impact, grounded).
const onStreet = (p) => !!roads?.near(p, 10);
// On a real railway's right of way (within 25 m of its track at both ends
// and the middle), or along an old corridor: nothing beside it is knocked down.
function onRailway(a, b) {
  if (!railData) return false;
  const g = railNet || (botRails ||= railGraph({ freight: railData.freight, passenger: railData.passenger })),
    m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
    on = (p) => !!(nearest(g, p, 25) || corridorAt(p[0], p[1]));
  return on(a) && on(b) && on(m);
}
function stripCost(leg, kind, mode) {
  if (kind === "deep" || !db) return 0;
  const path = curve(leg, mode),
    v = impact(path, true, db, cleared, onStreet, onRailway);
  return v.cost + v.clear + (kind === "surface" ? crossings(path, mode) : 0);
}
// Track on the ground crosses every street on its way: light rail at gates
// ($0.6M each), regional and high-speed trains on a bridge ($6M each), as new
// lines for fast trains have no level crossings. A working railway's own
// crossings are there already, except for high speed.
function crossings(path, mode) {
  let n = 0,
    on = true;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1],
      [bx, by] = path[i],
      steps = Math.ceil(distance(path[i - 1], path[i]) / 50);
    if (mode < 4 && onRailway(path[i - 1], path[i])) continue;
    for (let k = 1; k <= steps; k++) {
      const now = onStreet([ax + ((bx - ax) * k) / steps, ay + ((by - ay) * k) / steps]);
      if (now && !on) n++;
      on = now;
    }
  }
  return n * (mode >= 3 ? 6 : 0.6);
}
// Whether a stretch of kind can follow one of prevKind: a change of level
// needs its ramp inside the stretch nearer the street (depth.mjs ramps).
const legKm = (leg) => leg.slice(1).reduce((a, p, i) => a + distance(leg[i], p), 0) / 1000;
function rampOk(prevLeg, prevKind, leg, kind, mode) {
  if (!prevLeg || mode < 2 || prevKind === kind) return true;
  const km = [legKm(prevLeg), legKm(leg)];
  return ramps({ mode, points: [0, 0, 0], kinds: [prevKind, kind] }, (i) => km[i]).every((v) => v.ok);
}
// Work done a slice at a time: 6 ms a frame, 25 ms at hyperspeed, where the
// map redraws a few times a second and the months wait on the planner.
const slab = () => (ui.hyper ? 25 : 6);
// Picks each stretch's way with its strip priced, about 6 ms a frame.
// Open water (water.mjs): track crosses it only on a short bridge or in a
// deep tunnel, and pays for it. The test needs the map's water shapes.
function wetAt(p) {
  try {
    return map.water(p);
  } catch {
    return false;
  }
}
function blocked(legs, mode, method) {
  return airBlocked(legs, mode, method) || waterBlock(legs, mode, method, wetAt);
}
const why = (r, mode) => (r[0] === "water" ? waterWhy(r) : airWhy(r, mode));
// A bus stop spaced along a road can fall on a bridge: it is dropped and the
// two stretches beside it run on as one.
function dryStops(t) {
  if (!t?.legs || t.points.length < 3) return t;
  const points = [t.points[0]],
    legs = [t.legs[0]],
    kinds = [t.kinds?.[0]];
  for (let i = 1; i < t.points.length - 1; i++) {
    if (wetAt(t.points[i])) {
      legs[legs.length - 1] = legs.at(-1).concat(t.legs[i].slice(1));
      continue;
    }
    points.push(t.points[i]);
    legs.push(t.legs[i]);
    kinds.push(t.kinds?.[i]);
  }
  points.push(t.points.at(-1));
  if (points.length === t.points.length) return t;
  return { ...t, points, legs, ...(t.kinds ? { kinds } : {}) };
}
function pickTrack(t, mode, done) {
  if (!t || !t.options) return done(dryStops(t));
  const legs = [],
    kinds = [],
    hits = new Map(),
    buy = new Set();
  let more = 0,
    i = 0,
    work = null;
  // Each way's strip is priced a kilometre or so at a time, so a 100 km
  // stretch (Austin to San Antonio) never holds up a frame.
  const start = () => {
    const ways = t.options[i].filter(
        (w) => rampOk(legs.at(-1), kinds.at(-1), w.leg, w.kind, mode) && !waterBlock([curve(w.leg, mode)], mode, w.kind, wetAt),
      ),
      price = new Map(),
      parts = [];
    for (const w of ways) {
      // A bridge or tunnel where it crosses water.
      const acc = { cost: waterCost([curve(w.leg, mode)], mode, w.kind, wetAt), hits: new Map() };
      price.set(w, acc);
      if (w.kind === "deep" || !db) continue;
      // Straight stretches are cut into points every kilometre first.
      const path = [];
      for (const [j, p] of curve(w.leg, mode).entries()) {
        const q = path.at(-1);
        if (j && q) {
          const n = Math.ceil(distance(q, p) / 1000);
          for (let k = 1; k < n; k++) path.push([q[0] + ((p[0] - q[0]) * k) / n, q[1] + ((p[1] - q[1]) * k) / n]);
        }
        path.push(p);
      }
      let from = 0,
        run = 0;
      for (let j = 1; j < path.length; j++) {
        run += distance(path[j - 1], path[j]);
        if (run < 600 && j < path.length - 1) continue;
        const piece = path.slice(from, j + 1);
        parts.push(() => {
          const v = impact(piece, true, db, cleared, onStreet, onRailway);
          acc.cost += v.cost + v.clear + (w.kind === "surface" ? crossings(piece, mode) : 0);
          for (const h of v.hits) acc.hits.set(h.id, h);
        });
        (from = j), (run = 0);
      }
    }
    work = { ways, price, parts, k: 0 };
  };
  const slice = () => {
    const t0 = performance.now();
    while (performance.now() - t0 < slab()) {
      if (!work) {
        if (i === t.options.length) break;
        start();
        continue;
      }
      if (work.k < work.parts.length) {
        work.parts[work.k++]();
        continue;
      }
      const w = pick(work.ways, (w) => work.price.get(w).cost);
      if (!w) return done(null);
      legs.push(w.leg);
      kinds.push(w.kind);
      more += w.total - w.cost;
      w.buy.forEach((id) => buy.add(id));
      for (const [id, h] of work.price.get(work.ways.find((v) => v.leg === w.leg && v.kind === w.kind)).hits) hits.set(id, h);
      work = null;
      i++;
    }
    spike("pick", t0);
    if (work || i < t.options.length) return setTimeout(slice, 0);
    done({ points: t.points, legs, kinds, buy: [...buy], more, hits: [...hits.values()] });
  };
  slice();
}
// What a track costs to build, with the districts and old corridors it needs.
function botPlan(mode, t) {
  if (!t) return null;
  const count = (k) => t.kinds.filter((v) => v === k).length,
    line = {
      mode,
      points: t.points,
      legs: t.legs,
      kinds: t.kinds,
      method: mode < 2 ? "road" : ["surface", "cut", "deep", "elevated"].reduce((a, k) => (count(k) > count(a) ? k : a)),
      fare: fares[mode],
    },
    mine = s.rails || [],
    buy = t.buy || [];
  const { need, cost } = withBought(mine, buy, () => botPrice(line));
  return {
    line,
    need,
    buy,
    hits: t.hits,
    cost: cost + (t.more || 0) + buy.reduce((a, id) => a + priceOf(byId(id)), 0),
    months: withBought(mine, buy, () => buildMonths(mode, pace(line), quote(line, s.owned).km)),
  };
}
function autoplay() {
  const t0 = performance.now();
  autoplayNow();
  spike("autoplay", t0);
}
function autoplayNow() {
  let changed = false;
  // Below zero, cash costs 18% a year and service is cut after 3 months: a
  // loan at 5% covers it while credit lasts.
  if (s.cash < 0 && room() > 0 && borrowFor(0)) changed = true;
  // Past its credit it doesn't borrow again to pay interest: that moved the
  // compounding into the loan ($26,180B by 2636, Logan, Dec 24 2026). The
  // state takes over what a broke network owes past its credit line
  // (economy.mjs settle).
  // Lines named before routeName() ("Cedar Hills–Cedar Hills"), and lines
  // sharing a name ("Bus Albany local" three times): numbered 2, 3, ….
  const names = new Map();
  for (const l of s.lines) {
    const m = /^(.+)–\1$/.exec(l.route || "");
    if (m) (l.route = m[1] + " local"), (changed = true);
    if (!l.route) continue;
    const base = l.route.replace(/ \d+$/, ""),
      n = (names.get(base) || 0) + 1;
    names.set(base, n);
    const want = n > 1 ? base + " " + n : l.route === base + " 1" ? base : l.route;
    if (n > 1 && l.route !== want) (l.route = want), (changed = true);
  }
  // Finished construction goes straight onto a new line.
  for (const w of (s.works || []).slice())
    if (w.ready && w.line == null) {
      const floor = w.floor,
        route = w.route,
        onto = w.extend != null && targets(s, w).includes(w.extend) ? w.extend : null,
        l = assign(s, w, onto);
      if (l && floor) l.floor = true;
      if (l && (route || onto != null))
        l.route = onto != null ? routeName(l.points[0], l.points.at(-1)) : route;
      if (l) {
        bot.aimsAt = 0;
        notify(lineName(l) + " opens · " + l.points.length + " stops");
        sound.play("open");
        changed = true;
      }
    }
  // Worn lines are renewed once cash covers twice the cost.
  for (const l of s.lines) {
    const cost = renewCost(l, quote(l, s.owned), s.month);
    if (lineCondition(l, s.month) < 0.8 && s.cash > 2 * cost + reserve) {
      spend(cost);
      renew(l, s.month);
      notify(lineName(l) + " renewed · " + money(cost));
      changed = true;
    }
  }
  // Repay a loan step once cash sits well above the reserve.
  if (s.debt > 0 && s.cash > reserve + 3 * rules.loanStep && repay(s)) changed = true;
  if (changed) (save(), refreshLater(), worksBadge());
  measureAims();
  if (bot.busy) return;
  lapse();
  // Stations no line or work stops at any more are cleared once a year.
  if (s.month % 12 === 0) {
    const used = [...s.lines, ...(s.works || [])].flatMap((l) => l.points);
    s.stations = s.stations.filter((st) => used.some((p) => distance(p, st.p) < 1));
  }
  if (s.month >= (bot.reviewAt || 0) && reviewLine()) return;
  if (s.month >= (bot.fareAt ?? 24) && tuneFares()) return;
  const t1 = performance.now(),
    courted = courtEmployer();
  spike("court", t1);
  if (!courted) {
    // Two lines may be built at once, three once the treasury is large.
    const building = (s.works || []).filter((w) => !w.ready).length;
    const t2 = performance.now();
    // Out of cash and credit: say so, not a date it looked at long ago
    // (Logan, Dec 24 2026: "looks again Jan 2069" in 2211).
    if (s.cash + room() <= reserve) {
      bot.say = "Out of cash and credit · paying down " + money(s.debt || 0) + " before new lines";
      bot.land = "";
    }
    // A network that loses money for good builds blocks first: they are what
    // pays for its lines (Logan, Dec 25 2026).
    const losing = lasting(seen()) < 0 && s.month % 3 !== 0,
      // Buildings near the end of their life: it saves to rebuild them
      // before it starts another line.
      aging = rebuildFund() > s.cash - reserve,
      // Worn buildings are refitted before new lines: rent is what pays.
      // Only while cash is short of the refits: a building past its life
      // that doesn't pay to rebuild stays worn for good, and used to stop
      // every new line for centuries (Logan, Dec 29 2026: $7.22B unspent).
      worn = refitDue() > s.cash - reserve;
    // A rich agency runs more projects at once: one more per $1.5B spare,
    // up to six (it sat on $7.22B building one bus at a time).
    const crews = Math.min(6, 2 + Math.floor(Math.max(0, s.cash - reserve) / 1500));
    if (!losing && !worn && !aging && building < crews && s.month >= bot.next && s.cash + room() > reserve) (planLine(), spike("plan", t2));
    else (develop(), spike("develop", t2));
  }
  think();
}
// The thinking panel (watch only, top left): the main goal (jobs in reach in
// 45 minutes) and the bars it must meet, ticked off, then what it is doing
// next and the ideas it last weighed with their profit a month.
const kindWord = { radial: "to downtown", cross: "crosstown", regional: "regional", cover: "coverage", hsr: "intercity" };
// "Light rail to downtown", "Regional rail" (not "Regional regional").
// Both ends in the same place: named by the place and "local", never
// "Cedar Hills–Cedar Hills" (Logan, Dec 24 2026).
const routeName = (a, b) => {
  const x = placeName(a),
    y = placeName(b);
  return x === y ? x + " local" : x + "–" + y;
};
const routeOf = (c) => routeName(c.a, c.b);
const lineWord = (mode, kind) => (kind === "regional" ? modes[mode][0] + " rail" : modes[mode][0] + " " + kindWord[kind]);
const signed = (v) => (v < 0 ? "−" : "+") + money(Math.abs(v || 0));
// Rail plus property, as Hong Kong's MTR does it: a line is judged with the
// blocks its new stations open up, not on fares alone. The spare room in each
// new station area (homes + jobs it would take) times what a typical block
// costs per person, earning what the computer's own buildings earn now above
// the 5% loan rate, counted at half since blocks come over the years.
// Only the blocks it can pay for count (Dec 25 2026: a $1.28B light rail was
// picked on $13M a month of blocks it never had the money to build): what is
// left of its cash after the line.
function devGain(areas, points, before, cost = 0) {
  const q = project(4900, botPlans[5]),
    perPerson = (1.3 * q.cost) / Math.max(1, q.residents + q.jobs),
    margin = portfolioYield() - 12 * rules.loanRate;
  if (margin <= 0) return 0;
  let spare = 0;
  for (const a of areas || []) {
    if (!points.some((p) => distance(p, a.p) < 100)) continue;
    if ((before || []).some((b) => distance(b.p, a.p) < 100)) continue;
    spare += Math.max(0, roomWith(a) - a.built - a.pipeline);
  }
  const purse = Math.max(0, s.cash - reserve - cost);
  return (0.5 * Math.min(spare * perPerson, purse) * margin) / 12;
}
// Watch: a building past its life is rebuilt once it pays back within 20
// years, from cash or on a loan, since its rent is what pays for transit
// (Dec 28 2026: rent halved 50 years in, when the first blocks wore out and
// a rebuild waited for three times its cost in the bank).
function rebuildNow(lot) {
  const cost = rebuildCost(lot),
    c = Math.max(condition(lot, s.month), 0.55);
  if (!(cost > 0) || (Math.max(0, income(lot)) / c) * 12 * 20 < cost) return false;
  return cost <= s.cash - reserve || borrowFor(cost);
}
// What its buildings within five years of the end of their life will cost
// to rebuild: saved up before new lines. Only those that pay to rebuild
// (rebuildNow()), since the others are never rebuilt.
const paysBack = (v) => {
  const cost = rebuildCost(v);
  return cost > 0 && (Math.max(0, income(v)) / Math.max(condition(v, s.month), 0.55)) * 12 * 20 >= cost;
};
const rebuildFund = () =>
  s.sites.reduce((a, v) => a + (v.phase === "open" && !v.spaces && pastLife(v, s.month + 60) >= 0 && paysBack(v) ? rebuildCost(v) : 0), 0);
// What refits of worn buildings still in their life would cost now.
const refitDue = () =>
  s.sites.reduce((a, v) => a + (v.phase === "open" && !v.spaces && !expired(v, s.month) && condition(v, s.month) < 0.8 ? refitCost(v, s.month) : 0), 0);
// What the network earns a month for good: less the build grants, which end.
const lasting = (r) => (r?.net || 0) - (r?.build || 0);
// What the computer's open buildings earn a year on what they cost (rent less
// tax and upkeep), up to 12%; 6% before it has any.
function portfolioYield() {
  const r = seen(),
    open = s.sites.filter((v) => v.phase === "open" && v.spent),
    spent = open.reduce((a, v) => a + v.spent + (v.cost || 0) + (v.clear || 0), 0);
  if (!r || spent < 50) return 0.06;
  return Math.min(0.12, (12 * ((r.rent || 0) - (r.tax || 0) - (r.upkeep || 0))) / spent);
}
// What the computer could borrow now, and whether a project earning profit a
// month on cost beats the loan rate with a margin.
const room = () => (seen() ? credit(s, seen()) : 0);
function borrowFor(cost) {
  const short = Math.ceil((cost + reserve - s.cash) / rules.loanStep) * rules.loanStep;
  if (short <= 0) return true;
  if (short > room()) return false;
  borrow(s, seen(), short);
  return true;
}
// Every line on the map, yours too, is judged in turn (Logan, Dec 23 2026:
// "it needs to close lines or modify them at will"): every 6 months the next
// line at least two years old is forecast as it is, closed, without its first
// or last stop, without stops it detours to, and with its bus legs on the
// shortest streets; the change that adds most to the network's monthly net,
// $30k or more, is made at once, with a notice. Vehicles and frequency are
// set for every line each month already (fleet.mjs). Your city's backup from
// the takeover is the way back.
function reviewLine() {
  bot.reviewAt = s.month + 6;
  const r0 = seen(),
    lineNet = (l) => {
      const v = r0?.stats?.[s.lines.indexOf(l)];
      return v ? (v.revenue || 0) + (v.grant || 0) - (v.expense || 0) : 0;
    };
  // While the network loses money it looks every month (Logan, Dec 24 2026:
  // a real network with 75 routes ran deep into debt while the computer
  // looked at one line every six months).
  if ((r0?.net ?? 0) < 0) bot.reviewAt = s.month + 1;
  // An agency that earns gives a new line ten years to find its riders
  // before judging it (Logan, Dec 29 2026: "it keeps building lines and
  // deleting them"); one losing money looks after five.
  const lean = lasting(r0) < 0,
    life = lean ? 60 : 120;
  const old = s.lines
    .filter(
      // Five years in, its riders and the blocks by its stations have come.
      // A real network's routes (no opening month) are already grown.
      (l) =>
        s.month - (l.opened ?? -life) >= life &&
        s.month - (l.looked ?? -999) >= 24 &&
        !(s.works || []).some((w) => w.line === l.id),
    )
    // The line losing the most first.
    .sort((a, b) => lineNet(a) - lineNet(b));
  if (!old.length) return false;
  const l = old[0];
  l.looked = s.month;
  const i0 = s.lines.indexOf(l),
    i = i0,
    swap = (v) => s.lines.map((o, j) => (j === i ? { ...o, ...v } : o)),
    keep = l.mode >= 2,
    street = (a, b) => roads.route(roads.snap(a, 0), roads.snap(b, 0), l.mode < 3 ? s.owned : null),
    tries = [{ what: "closed", lines: s.lines.filter((o) => o !== l) }],
    legs = l.legs?.length === l.points.length - 1 ? l.legs : l.points.slice(1).map((q, j) => [l.points[j], q]),
    base = { points: l.points, legs, kinds: l.kinds };
  const add = (what, v) => v && typeof v === "object" && v.points.length >= 2 && tries.push({ what, v, lines: swap(v) });
  // While development pays for the network, a line is closed only when it
  // adds nothing: nearly all its stops have another line's stop within a
  // walk. Transit losing money is what the blocks are for. Nor is it
  // shortened then, which takes coverage away too.
  const others = s.lines.filter((o) => o !== l).flatMap((o) => o.points),
    alone = l.points.filter((p) => !others.some((q) => distance(p, q) < 800)).length,
    spare = alone <= Math.max(1, 0.2 * l.points.length);
  if (!lean && !spare) tries.length = 0;
  // A line built for a goal stays open, though it may still change.
  if (l.floor) tries.length = 0;
  // ...and is never shortened: that would undo the coverage it was built for
  // (Dec 24 2026: coverage buses in Portland were cut back three times).
  if (l.points.length >= 3 && !l.floor && (lean || spare)) {
    add("shortened", removeStop(base, 0, street, keep));
    add("shortened", removeStop(base, l.points.length - 1, street, keep));
  }
  // Stops the route bends far out of its way to reach.
  const length = (path) => path.slice(1).reduce((a, p, j) => a + distance(path[j], p), 0);
  const detours = [];
  for (let k = 1; k < l.points.length - 1; k++) {
    const there = length(legs[k - 1]) + length(legs[k]),
      direct = distance(l.points[k - 1], l.points[k + 1]);
    if (direct > 300 && there > 1.8 * direct) detours.push([there / direct, k]);
  }
  detours.sort((a, b) => b[0] - a[0]);
  for (const [, k] of detours.slice(0, 2)) add("straightened", removeStop(base, k, street, keep));
  // Buses on the shortest streets between their stops.
  if (l.mode < 2 && roads) {
    const direct = l.points.slice(1).map((q, j) => street(l.points[j], q));
    if (direct.every((v) => v?.length > 1) && length(joined(direct)) < 0.85 * length(joined(legs)))
      add("straightened", { points: l.points, legs: direct });
  }
  if (!tries.length) return false;
  bot.busy = true;
  bot.busyBy = null;
  // The whole network's money a month, rents by its stations included: a
  // line is judged by what it really earns and what closing it really costs
  // the blocks already built, not by blocks that might come (Logan, Dec 23
  // 2026: a light rail line losing $734k a month was shortened, not closed).
  const net = (r) => r?.net ?? 0;
  let before = null,
    n = 0;
  const next = () => {
    if (n === tries.length) return decide();
    const v = tries[n++];
    preview(
      { ...s, lines: v.lines },
      (r) => {
        v.net = net(r);
        next();
      },
      true,
      "review",
    );
  };
  const decide = () => {
    bot.busy = false;
    let best = null;
    // Closing takes a clear gain and only a line few ride: each closure
    // looked right on its own, but together they emptied VIA (Dec 24 2026).
    const rides = (r0?.stats || []).reduce((a, v) => a + (v.rides || 0), 0),
      mine = r0?.stats?.[i0]?.rides || 0,
      enough = (v) => (v.what === "closed" ? v.net - before >= 0.1 && mine < (lean ? 0.02 : 0.005) * rides : v.net - before >= 0.03);
    for (const v of tries) if (enough(v) && (!best || v.net > best.net)) best = v;
    if (!best || !s.lines.includes(l)) return;
    const name = lineName(l),
      gain = best.net - before;
    if (best.what === "closed") {
      s.lines.splice(s.lines.indexOf(l), 1);
      // Not built again for 20 years (watch.mjs ideas()).
      (s.closed ||= []).push({ a: l.points[0], b: l.points.at(-1), mode: l.mode, month: s.month });
      if (s.closed.length > 200) s.closed.shift();
    }
    else {
      Object.assign(l, best.v);
      if (!best.v.kinds) delete l.kinds;
    }
    logDecision(s, {
      act: { closed: "close", shortened: "shorten", straightened: "straighten" }[best.what] || best.what,
      line: name,
      mode: l.mode,
      gain,
      reason: best.what === "closed" ? "network earns more without it" : "network earns more " + best.what,
    });
    bot.fix = name + " " + best.what + " · +" + money(gain) + "/mo";
    notify(name + " " + best.what + " · network +" + money(gain) + "/mo");
    sound.play("place");
    save();
    refreshLater();
    think();
  };
  preview(s, (r) => ((before = net(r)), next()), true, "review");
  return true;
}
// Fares: one line a year, as an agency reviews them (Logan, Dec 23 2026: every
// line kept the default fare and no off-peak discount). Each value of its fare,
// distance or zone rate and off-peak discount is forecast, and the one change
// that does best is made: most money first, then, at the same money (a grant
// topping fares up to the running costs), the most riders.
function tuneFares() {
  bot.fareAt = s.month + 12;
  // A real network's routes keep their timetable (fleet.mjs), but the
  // computer that took it over sets their fares.
  const own = s.lines.filter((l) => s.month - (l.opened ?? -12) >= 12);
  if (!own.length) return false;
  bot.fared = ((bot.fared ?? -1) + 1) % own.length;
  const l = own[bot.fared],
    i = s.lines.indexOf(l),
    tries = [];
  // One step either way from today's value, so fares move gradually (Logan,
  // Dec 24 2026: BRT cut to $1 and light rail raised to $4 read as random).
  for (const d of dials(l)) {
    const now = valueOf(l, d.key),
      all = [...new Set([...d.trials, now])].sort((a, b) => a - b),
      k = all.indexOf(now);
    for (const v of [all[k - 1], all[k + 1]]) if (v !== undefined) tries.push({ key: d.key, v });
  }
  if (!tries.length) return false;
  bot.busy = true;
  bot.busyBy = null;
  // Riders are worth $1 a month per 10 a weekday: only a tie-break.
  const score = (r) => (r ? r.net - (r.build || 0) + (r.rides || 0) * 1e-7 : -Infinity);
  let before = null,
    n = 0;
  const next = () => {
    if (n === tries.length) return decide();
    const v = tries[n++];
    preview(
      { ...s, lines: s.lines.map((o, j) => (j === i ? { ...o, [v.key]: v.v } : o)) },
      (r) => ((v.score = score(r)), next()),
      true,
      "fare",
    );
  };
  const decide = () => {
    bot.busy = false;
    const best = tries.reduce((a, v) => (v.score > (a?.score ?? -Infinity) ? v : a), null);
    // Only for a clear gain: $20k a month, or 2% of what the line earns.
    const line = seen()?.stats?.[s.lines.indexOf(l)],
      clear = Math.max(0.02, 0.02 * Math.abs((line?.revenue || 0) + (line?.grant || 0) - (line?.expense || 0)));
    if (!best || !s.lines.includes(l) || best.score < before + clear) return;
    const was = valueOf(l, best.key);
    l[best.key] = best.v;
    const show = (k, v) => (k === "offPeak" ? Math.round(v * 100) + "% off-peak" : "$" + v.toFixed(2) + (k === "fare" ? "" : k === "perKm" ? "/km" : "/zone"));
    bot.fix = lineName(l) + " · " + show(best.key, was) + " → " + show(best.key, best.v);
    s.fareChanges = (s.fareChanges || 0) + 1;
    notify(bot.fix);
    save();
    refreshLater();
    think();
  };
  preview(s, (r) => ((before = score(r)), next()), true, "fare");
  return true;
}
// Goals (aims.mjs), measured in the worker every 6 months and when a line opens.
function measureAims() {
  // A reply that never comes doesn't stop it measuring again.
  if (!sim || (bot.measuring && performance.now() - bot.measuring < 20000) || s.month < (bot.aimsAt || 0)) return;
  bot.measuring = performance.now();
  bot.aimsAt = s.month + 6;
  const lines = s.lines.map((l) => ({
    mode: l.mode,
    points: l.points,
    legs: l.legs,
    method: l.method,
    platforms: l.platforms,
    every: l.every,
  }));
  const id = ask({ kind: "aims", lines, owned: [...s.owned] });
  tracking.set(id, (m) => {
    bot.measuring = false;
    if (!m) return;
    bot.aims = m;
    bot.need = unmet(m);
    // Each city's two shares, on the map at its downtown (map.mjs cityMarks).
    ui.cityGoals = m.cities.map((c) => ({
      p: c.p,
      name: c.name,
      near: shareText(c.served),
      fast: shareText(c.downtown ?? 0),
      ok: c.served >= goalBars.served && (c.downtown ?? 0) >= goalBars.downtown,
    }));
    map.render?.();
    think();
  });
}
// Rows for the thinking panel: the main goal as a number, then each bar.
const pct = (v) => Math.round(100 * v) + "%";
function goalRows() {
  const m = bot.aims,
    net = seen()?.net ?? 0,
    rows = [];
  rows.push(["Jobs in 45 min", null, m ? Math.round(m.access / 1000) + "k" : "…"]);
  if (m) {
    const ok = m.cities.filter((c) => c.served >= goalBars.served && (c.downtown ?? 0) >= goalBars.downtown).length;
    rows.push(["Region served", m.map >= goalBars.map, shareText(m.map,goalBars.map) + " / " + pct(goalBars.map)]);
    rows.push([
      "Cities",
      ok === m.cities.length,
      ok + "/" + m.cities.length,
      "A city ticks once " + pct(goalBars.served) + " of its resident workers live within 800 m of a stop and " + pct(goalBars.downtown) + " can reach its downtown in 45 minutes. The map shows each city's two shares.",
    ]);
    for (const h of m.hsr)
      rows.push([
        h.a + "–" + h.b,
        h.ok,
        h.ok ? "HSR" : bot.save ? money(Math.max(0, s.cash - reserve)) + " / " + money(bot.save.cost) : "—",
        bot.save && !h.ok ? "Saving for high-speed rail " + bot.save.name + ", paid for by fares and blocks by its stations." : "",
      ]);
  }
  rows.push(["Net", net >= 0, signed(net) + "/mo"]);
  return rows;
}
function think() {
  const box = $("think");
  if (!watching || !box || !data) return;
  // At hyperspeed the panel redraws a few times a second, not every month,
  // so its buttons stay easy to press.
  if (ui.hyper && performance.now() - (bot.thought || 0) < 400) return;
  bot.thought = performance.now();
  const building = (s.works || []).find((w) => !w.ready);
  // A later fare notice can replace the closure text before the next paint.
  const closed = s.log?.decisions?.findLast(v => v.act === "close" && s.month - v.m <= 12);
  const next = building
    ? "Building " + modes[building.mode][0] + " · ready " + readyOn(building.done)
    : bot.say || "Weighing its first line";
  box.innerHTML =
    '<button id="thinkFold" aria-expanded="' + !bot.fold + '">Thinking</button>' +
    (bot.fold
      ? ""
      : '<ol class="aims">' +
        goalRows()
          .map(([name, ok, v, why]) => '<li class="' + (ok ? "ok" : ok === null ? "main" : "") + '"' + (why ? ' title="' + esc(why) + '"' : "") + "><i>" + (ok ? "✓" : ok === null ? "◷" : "") + "</i>" + (name==="Cities"?'<button id="citiesOpen">Cities ↗</button>':esc(name)) + "<small>" + esc(v) + "</small></li>")
          .join("") +
        "</ol><p>" +
        esc(next) +
        "</p>" +
        (bot.land ? "<p>" + esc(bot.land) + "</p>" : "") +
        (bot.fix ? "<p>" + esc(bot.fix) + "</p>" : "") +
        (closed && !bot.fix?.includes(" closed") ? "<p>Closed " + esc(closed.line) + "</p>" : "") +
        // Timelapse: rides, treasury and jobs in 45 minutes over the years.
        ((s.timeline || []).length > 1
          ? '<div class="lapse">' +
            [
              ["Rides", 1, num(s.timeline.at(-1)[1])],
              ["$", 2, money(s.cash)],
              ["Jobs 45", 3, bot.aims ? Math.round(bot.aims.access / 1000) + "k" : "…"],
            ]
              .map(([n, k, v]) => "<span>" + n + "</span>" + spark(k) + "<b>" + v + "</b>")
              .join("") +
            "</div>"
          : "") +
        '<div class="jump"><button id="jump10">⏩ 10 yr</button><button id="jump50">⏩ 50 yr</button></div>' +
        "<p>" + (s.debt > 0 ? "Debt " + money(s.debt) + " at 5% · repays above " + money(reserve + 3 * rules.loanStep) : "No debt") + " · can borrow " + money(room()) + "</p>" +
        (bot.options?.length
          ? '<ul class="ideas">' +
            bot.options
              .map((o) => '<li class="' + (o.pick ? "pick" : "") + '">' + esc(o.text) + '<b title="The line itself, as its card will show it. Blocks by its stations: ' + (o.blocks < 0 ? "−" : "+") + money(Math.abs(o.blocks || 0)) + '/mo">' + (o.profit < 0 ? "−" : "+") + money(Math.abs(o.profit)) + "/mo</b></li>")
              .join("") +
            "</ul>"
          : ""));
  if($("citiesOpen"))on("citiesOpen",()=>office("Cities"));
  for (const y of [10, 50])
    if ($("jump" + y))
      $("jump" + y).onclick = () => {
        bot.until = s.month + 12 * y;
        play(3);
      };
  $("thinkFold").onclick = () => {
    bot.fold = !bot.fold;
    think();
  };
}
// A lot for the computer: aligned to the nearest street, never over a road,
// with what it costs to buy and clear. null when it can't be had.
// Lots near one station often land on the same block piece: each is priced
// once a month (until something is built).
const botMemo = new Map();
function botLot(c, side) {
  // Inside a city block, lined up with its streets (a whole block only when
  // small); a street-facing square only out in open country (it still may
  // not cover a road).
  const ring = blockLot(c, side, 1.4 * side * side) || lots.square(c, roads?.near(c, 150) || null, side),
    key = ring.flat().join() + "|" + s.month + "|" + s.sites.length;
  if (botMemo.has(key)) return botMemo.get(key);
  if (botMemo.size > 2000) botMemo.clear();
  const out = priceBotLot(ring);
  botMemo.set(key, out);
  return out;
}
function priceBotLot(ring) {
  if (validSite(ring, s, map.water)) return null;
  const w = roadWorks(ring);
  if (w.main || w.cap || w.closed) return null;
  const p = centre(ring),
    v = impact(ring, false, db, cleared),
    land = (v.land * uplift(p, s.lines, s.month) + v.improvements) * 1.1;
  return { ring, p, v, land, total: land + v.clear };
}
// Employer contracts: when an employer is looking, buy and clear a lot of the
// size it wants by the best fitting station and offer it, as a good player
// would: it pays 1.5 times what the land cost.
function courtEmployer() {
  const f = s.growth?.search;
  if (!f || bot.courted === f.from || !f.fits.length || s.month < (bot.courtAt || 0)) return false;
  const side = Math.sqrt(f.acres * 4046.86) * 1.04;
  // The 64 lots around the places it fits are weighed a few at a time, month
  // by month, so the map never waits on the search.
  if (bot.scan?.from !== f.from) {
    const todo = [];
    for (const [x, y] of f.fits.slice(0, 4))
      for (const d of [side * 0.6 + 60, side * 0.6 + 200])
        for (let k = 0; k < 8; k++) todo.push([x + d * Math.cos((k * Math.PI) / 4), y + d * Math.sin((k * Math.PI) / 4)]);
    bot.scan = { from: f.from, todo, best: null };
  }
  const scan = bot.scan,
    t0 = performance.now();
  while (scan.todo.length && performance.now() - t0 < 8) {
    const o = botLot(scan.todo.shift(), side);
    if (o && fitFor(s.growth, { p: o.p }) && (!scan.best || o.total < scan.best.total)) scan.best = o;
  }
  if (scan.todo.length) return false;
  bot.scan = null;
  const best = scan.best;
  // No lot fits: leave this employer. Not enough cash: look again in 6 months.
  if (!best) return ((bot.courted = f.from), false);
  // The employer pays 1.5 times the land, so a loan for it is safe.
  if (best.total > s.cash - reserve && !borrowFor(best.total)) {
    bot.land = "Saving " + money(best.total) + " for land for " + f.kind;
    return ((bot.courtAt = s.month + 6), false);
  }
  bot.courted = f.from;
  const { ring, p, v, land, total } = best;
  spend(total);
  if (v.hits.length) demolish(v.hits, ring);
  const lot = { p, ring, land: v.land, cost: land, clear: v.clear, phase: "ready", occupied: v.hits.length > 0 };
  s.sites.push(lot);
  const kind = f.kind,
    paid = offer(s, lot, area(ring) / 4046.86);
  if (typeof paid === "string") {
    // Not taken after all: the land stays, ready to build on.
    notify("Bought land for " + kind + " · " + money(total));
  } else {
    bot.target = p;
    bot.land = kind + " took its land · +" + money(paid);
    notify(kind + " · took the computer's site · +" + money(paid));
    sound.play("built");
  }
  save();
  refreshLater();
  return true;
}
// Forecast the shortlisted ideas one at a time in the worker, then build the
// one that earns the most (choose() in watch.mjs). Nothing fits: develop land
// and look again a year later.
// The watch computer's stops off the airfield's tarmac, as a player's must
// be: one there moves to its terminal when it has one within 2.5 km, else
// it goes. null when fewer than two stops are left.
function offAirfield(points) {
  const out = [];
  for (const p of points) {
    // No station in open water (water.mjs): the stop is left out.
    if (wetAt(p)) continue;
    const code = airsideAt(p, TARMAC);
    let q = p;
    if (code) {
      const t = airportsList.find((a) => a.code === code)?.terminal;
      if (!t || distance(t, p) > 2500) continue;
      q = t.slice();
    }
    if (!out.some((v) => distance(v, q) < 1)) out.push(q);
  }
  return out.length >= 2 ? out : null;
}
function planLine() {
  if (!seen()) return;
  const t00 = performance.now();
  bot.H ||= hubs(data, 60);
  bot.P ||= people(data);
  bot.D ||= downtown(bot.H);
  // Ideas it couldn't build get another look every 10 years: the network,
  // the land it owns and its money have changed since.
  if (s.month >= (bot.skipAt ?? 120)) (bot.skip.clear(), (bot.skipAt = s.month + 120));
  // What it saved for is now in reach: it is weighed with the rest, not
  // shown as still saving.
  if (bot.save && bot.save.cost <= s.cash - reserve + room()) bot.save = null;
  const budget = s.cash - reserve + room(),
    tries = [],
    // Tracks are searched one idea and service at a time in the worker, so
    // the map keeps moving while the computer thinks.
    all = ideas(s, data, { skip: bot.skip, H: bot.H, P: bot.P, D: bot.D, C: (bot.C ||= goalCities()), need: bot.need || [], closed: s.closed }),
    jobs = shortlist(all).flatMap((c) =>
      c.modes.map((mode) => ({ c, mode })),
    ),
    none = new Map();
  let ms = 0,
    aim = 0;

  bot.busy = true;
  bot.busyBy = null;
  spike("ideas", t00);
  const gather = () => {
    const job = jobs.shift();
    if (!job) return weigh();
    const points = offAirfield(job.c.points(job.mode));
    if (!points) {
      none.set(job.c, (none.get(job.c) ?? job.c.modes.length) - 1);
      if (!none.get(job.c)) bot.skip.add(job.c.id);
      return setTimeout(gather, 0);
    }
    botTrack(job.mode, points, (raw) => pickTrack(raw, job.mode, (t) => {
      const t0 = performance.now(),
        plan = botPlan(job.mode, t);
      ms += performance.now() - t0;
      bot.slow = Math.max(bot.slow || 0, Math.round(performance.now() - t0));
      if (plan && plan.cost <= budget) tries.push({ c: job.c, mode: job.mode, ...plan });
      else if (plan) {
        // The cheapest line it couldn't afford: what blocks help it save for.
        if (!aim || plan.cost < aim) aim = plan.cost;
        // High-speed rail it can't pay for yet becomes what it saves for
        // (Logan, Dec 24 2026: "I want the ai to save up for high speed rail
        // and develop the city to pay for it"): the cheapest phase priced.
        if ((job.c.kind === "hsr" || job.c.hsr) && (!bot.save || plan.cost < bot.save.cost || bot.save.month < s.month - 120))
          bot.save = { cost: plan.cost, name: routeOf(job.c), month: s.month };
      }
      // An idea no service can build at all is dropped for good; one that
      // can be built stays (it used to be dropped once priced, so a long
      // game ran out of ideas and only saved up).
      const left = plan ? Infinity : (none.get(job.c) ?? job.c.modes.length) - 1;
      none.set(job.c, left);
      if (left === 0) bot.skip.add(job.c.id);
      setTimeout(gather, 0);
    }));
  };
  const weigh = () => {
  bot.busy = false;
  bot.aim = aim ? { cost: aim, month: s.month } : null;
  bot.ms = Math.round(ms);
  bot.log = ["no plan within budget", Math.round(budget)];
  if (!tries.length) {
    logDecision(s, { act: "skip", reason: "no line fits its " + money(budget) + " budget" });
    bot.next = s.month + 6;
    bot.say =
      (bot.save
        ? "Saving for high-speed rail " + bot.save.name + " · " + money(Math.max(0, s.cash - reserve)) + " of " + money(bot.save.cost)
        : s.cash - reserve > 2000
          ? "No new line is worth building"
          : "Saving up for its next line") +
      " · looks again " + readyOn(bot.next);
    return develop();
  }
  bot.busy = true;
  bot.busyBy = null;
  const base = seen(),
    net = (t) => (t.revenue || 0) + (t.grant || 0) - (t.expense || 0),
    before = base.stats.reduce((a, t) => a + net(t), 0);
  let i = 0;
  const step = () => {
    if (i === tries.length) return decide();
    const v = tries[i++];
    preview(
      { ...s, lines: [...s.lines, v.line] },
      (r) => {
        if (r?.stats?.length) {
          let others = -before;
          for (const t of r.stats.slice(0, -1)) others += net(t);
          v.o = outlook({
            line: { ...v.line, cost: v.cost, granted: 0 },
            t: r.stats.at(-1),
            spend: v.cost,
            months: v.months,
            others,
          });
          // Rail plus property: what its new stations let the computer build.
          v.fares = v.o.profit;
          v.blocks = devGain(r.areas, v.line.points, base.areas, v.cost);
          v.o = { ...v.o, profit: v.o.profit + v.blocks };
        }
        step();
      },
      true,
      "bot",
      true,
    );
  };
  const decide = () => {
    const t0 = performance.now();
    decideNow();
    spike("decide", t0);
  };
  const decideNow = () => {
    bot.busy = false;
    // Coverage gets its share (30%) of what lines cost while goals are unmet.
    // What the network earns for good: build grants repay part of what new
    // lines cost and end, so lasting losses aren't taken on against them.
    const earn = lasting(base),
      fund = fundOf(s.cash),
      // Goals come first while the network pays its way and has money to
      // spare; a network in the red builds them only in their share.
      cover =
        (bot.need || []).length > 0 &&
        // Development pays for them (Logan, Dec 25 2026), so only while the
        // network earns: lines that lose money no longer come before the
        // blocks that would pay for them.
        earn >= 0 &&
        (fund > 0 || earn > 2 * loss || (s.spentCover || 0) < (1 - goalBars.ridership) * ((s.spentLines || 0) + 1));
    // Saving for high-speed rail: high-speed rail itself once it fits, else
    // only lines that pay their own way, and buses for the goals that cost
    // under 2% of the target, so the savings grow. (Letting goal lines up
    // to 5% through, Dec 29 2026, left a young network losing on buses with
    // nothing left to build blocks with: development has to grow first.)
    const hsrDone = !(bot.need || []).some((g) => g.kind === "hsr");
    if (hsrDone) bot.save = null;
    // Coverage's 30% share of the surplus earned since the last new line (up
    // to 10 years of it): a young network still gets its next goal bus every
    // few years while its blocks grow (Dec 29 2026: 22 years without one).
    const since = Math.min(120, s.month - (s.builtLog?.at(-1)?.month ?? 0)),
      share = (1 - goalBars.ridership) * Math.max(0, earn) * Math.max(12, since);
    const pool = bot.save
      ? tries.filter(
          (v) =>
            v.c.kind === "hsr" ||
            v.c.hsr ||
            (v.o && v.o.profit >= 0) ||
            (v.c.floor &&
              (v.cost <= 0.02 * bot.save.cost ||
                // Coverage keeps its 30% share, losing at most a tenth of
                // what the network earns, while the rest goes into savings.
                (v.cost <= share && v.o && -v.o.profit <= 0.1 * Math.max(0, earn)))),
        )
      : tries;
    // The regional transit agency (Logan, Dec 29 2026): once development
    // earns $5M a month or the treasury has a cushion, the line doing most
    // for riders and coverage per dollar, high-speed rail first (agency() in
    // watch.mjs). Before that, profit first, so the blocks that will pay
    // for transit get built; and always when Strategy says so.
    const ranked = s.strategy && s.strategy !== "balanced",
      grown = earn >= 5 || fund > 0,
      behind = (bot.need || []).length > 0 && (s.spentCover || 0) < (1 - goalBars.ridership) * ((s.spentLines || 0) + 1),
      // A young network takes no goal lines that lose money: each looked
      // affordable on its own, and together they left it broke for decades
      // (Dec 29 2026 test run: out of cash and credit by 2059).
      // What its blocks earn a month: rent less tax and upkeep.
      dev = (base.rent || 0) - (base.tax || 0) - (base.upkeep || 0),
      pick = (!ranked && grown && agencyPick(pool, earn, { fund, cover: behind, dev })) ||
        choose(pool, earn, { cover: cover && (grown || ranked), fund, rank: ranked ? (v) => preference(v, s.strategy) : null });
    // What it weighed, for the browser check.
    bot.log = tries.map((v) => [v.c.kind, v.mode, Math.round(v.cost), v.o ? +v.o.profit.toFixed(2) : null, v.o?.payback ?? null]);
    // The ideas it weighed, best first, for the thinking panel.
    bot.options = tries
      .filter((v) => v.o)
      .sort((a, b) => b.o.profit - a.o.profit)
      .slice(0, 3)
      .map((v) => ({ text: modes[v.mode][0] + " " + routeOf(v.c), profit: v.fares ?? v.o.profit, blocks: v.blocks || 0, pick: v === pick }));
    // Past its own cash it borrows, only when the line with its blocks still
    // earns after 5% a year on the line's cost.
    const fits =
      pick &&
      (pick.cost <= s.cash - reserve ||
        // A goal long unmet is worth a loan while the network as a whole
        // earns; other lines borrow only when they beat the loan rate.
        ((pick.c.floor ? earn > 0 && (grown || ranked) : pick.o.profit - pick.cost * rules.loanRate > 0) && borrowFor(pick.cost)));
    if (!fits) {
      const top = tries.filter((v) => v.o).sort((a, b) => b.o.profit - a.o.profit)[0];
      logDecision(s, {
        act: "skip",
        line: top ? routeOf(top.c) : "",
        mode: top?.mode ?? null,
        cost: top?.cost || 0,
        gain: top?.o?.profit ?? null,
        reason: pick ? "can't afford it or borrow for it" : "no line pays yet",
      });
      bot.next = s.month + 6;
      bot.say =
        (bot.save
          ? "Saving for high-speed rail " + bot.save.name + " · " + money(Math.max(0, s.cash - reserve)) + " of " + money(bot.save.cost)
          : "No line pays yet") +
        " · looks again " +
        readyOn(bot.next);
      think();
      return;
    }
    const { c, mode, line, need, cost, months, buy } = pick;
    spend(cost);
    s.spentLines = (s.spentLines || 0) + cost;
    if (c.floor) s.spentCover = (s.spentCover || 0) + cost;
    // Goals are measured again once it opens.
    bot.aimsAt = 0;
    // Buildings in the way of track that isn't deep are bought and cleared.
    const runs = grounded(line);
    // The buildings each stretch's strip goes through were found while
    // pricing it; only a plan without them is searched again.
    if (pick.hits) {
      if (pick.hits.length) demolish(pick.hits, track(line));
    } else if (runs.length && db) {
      const v = impact(runs.flatMap((r, i) => (i ? [null, ...r] : r)), true, db, cleared, onStreet, onRailway);
      if (v.hits.length) demolish(v.hits, track(line));
    }
    s.owned.push(...need);
    if (buy?.length) (s.rails = [...(s.rails || []), ...buy]), own();
    if (s.free) s.free = Math.max(0, s.free - need.length);
    for (const p of line.points)
      if (!s.stations.some((v) => distance(v.p, p) < 1))
        s.stations.push({ p, plan: true });
    const w = startWork(s, {
      points: line.points,
      legs: line.legs,
      kinds: line.kinds,
      mode,
      method: line.method,
      fare: line.fare,
      cost,
      km: quote(line, s.owned).km,
      slow: pace(line),
    });
    // Lines built for a goal it must meet aren't closed for losing money.
    if (c.floor) w.floor = true;
    // Named by route; an extension goes onto the line it continues.
    w.route = routeOf(c);
    logDecision(s, {
      act: "build",
      line: w.route,
      mode,
      cost,
      gain: pick.o.profit,
      fares: pick.fares,
      blocks: pick.blocks,
      reason: c.floor ? "goal: " + c.kind : c.extend != null ? "extends a line" : "best return: " + c.kind,
    });
    // What it built and when, so a check can tell it never rebuilds a line it closed.
    (s.builtLog ||= []).push({ a: c.a, b: c.b, month: s.month });
    if (s.builtLog.length > 200) s.builtLog.shift();
    if (c.extend != null) w.extend = c.extend;
    bot.target = line.points[Math.floor(line.points.length / 2)];
    bot.say =
"Building " + modes[mode][0] + " " + w.route + " · fares " + signed(pick.fares) + " + blocks " + signed(pick.blocks) + "/mo · ready " + readyOn(w.done);
    // A coverage bus is built in a month: the next goal line can follow.
    bot.next = s.month + (c.kind === "cover" && mode === 0 ? 1 : s.cash - reserve > 1500 ? 1 : 3);
    notify(
      modes[mode][0] +
        " · " +
        w.route +
        " · " +
        money(cost) +
        " · +" +
        money(pick.o.profit) +
        "/mo · ready " +
        readyOn(w.done),
    );
    sound.play("dig");
    drilling();
    save();
    refreshLater();
    worksBadge();
  };
  step();
  };
  gather();
}
// Develop: the block that earns the most by a busy station, like a developer
// would: every kind (homes, offices, shops, mixed) on a few lot sizes, rent
// read against what the area lacks (homes by jobs fill faster), at least 4.5%
// a year on its own cash or 6.5% on borrowed money. Spare cash keeps going
// into blocks: up to three a month once the treasury is large.
const botPlans = fills.plans;
// budget: auto develop's share of cash this month (your own game, Develop
// tab), spent only from cash, never borrowed.
function develop(budget = null) {
  if (!seen() || bot.busy) return;
  const auto = budget != null,
    many = auto ? 3 : s.cash > 2000 ? 3 : s.cash > 600 ? 2 : 1;
  if (!auto && many === 1 && s.month % 2) return;
  // Development is the money engine that pays for transit, which rarely pays
  // for itself (Logan, Dec 25 2026: "use the development to make money to
  // build transit"), as Hong Kong's MTR builds above its stations. A block
  // goes up while it brings the next line closer: one that pays itself back
  // sooner than the treasury could save up for that line. Saving is only
  // faster for a block that would take longer to pay back than the saving
  // has left to go; with no line waiting, every block that pays is built.
  bot.payback = watching && !auto ? paybackLimit() : Infinity;
  // No block pays back in under 100 months (12% a year at best): saving is
  // quicker, so no lot is weighed (it held up fast-forward).
  if (bot.payback < 100) return;
  if (!auto && bot.idle && s.month - bot.idle.month < 6 && s.cash < bot.idle.cash + 50) return;
  bot.left = auto ? Math.min(budget, s.cash) : null;
  // Lots are weighed a few at a time, about 6 ms a frame, so the map keeps
  // moving; the forecast after the new blocks runs once, in the worker.
  bot.busy = true;
  bot.busyBy = "dev";
  const added = new Map();
  let built = 0;
  const end = () => {
    bot.busy = false;
    // Rich enough: link a new block to a neighbour across one street.
    if (built && !auto && s.cash > 1000)
      for (const v of s.sites.slice(-built)) {
        const link = bridgeFrom(v);
        if (link && link.cost < s.cash - reserve) {
          s.cash -= link.cost;
          addBridge(link);
          break;
        }
      }
    if (built) (save(), refreshLater());
    if (!auto) think();
    else if (built) panel();
  };
  const round = () => {
    const c = built < many && lotJobs(added, bot.left);
    if (!c) return end();
    let best = null;
    const slice = () => {
      const t0 = performance.now();
      while (c.jobs.length && performance.now() - t0 < slab()) best = weighLot(c.jobs.pop(), best, added, c.purse);
      if (c.jobs.length) return setTimeout(slice, 0);
      if (best && buildBlock(best, added)) (built++, round());
      else {
        // Nothing worth building: the lots aren't weighed again for six
        // months unless the money has grown (it held up fast-forward).
        if (!built && !auto) bot.idle = { month: s.month, cash: s.cash };
        end();
      }
    };
    slice();
  };
  round();
}
// Months a block may take to pay for itself: the months the treasury still
// needs to save for the line it waits on (the high-speed rail it saves for,
// else the cheapest line it priced and couldn't afford in the last two
// years). A network losing money never saves it, so any block that pays is
// worth more than waiting.
function paybackLimit() {
  const aim = bot.save?.cost ?? (bot.aim && s.month - bot.aim.month <= 24 ? bot.aim.cost : null),
    net = lasting(seen());
  if (aim == null || net <= 0) return Infinity;
  // Already saved: nothing to wait for, so every block that pays is built
  // (a limit of 0 here stopped all building once cash passed the high-speed
  // rail it was saving for, Logan, Dec 29 2026).
  const left = aim - (s.cash - reserve);
  return left <= 0 ? Infinity : left / net;
}
// Lots to weigh around the busiest stations with room: two distances, two
// lot sizes, four of eight directions each month (the other four the next).
function lotJobs(added, left = null) {
  const r = seen(),
    open = s.lines.flatMap((l) => l.points),
    extra = (a) => added.get(a) || 0,
    purse = left ?? s.cash - reserve + room();
  if (!r || purse < (left == null ? 40 : 2)) return null;
  const spots = (r.areas || [])
    .filter((a) => a.built + a.pipeline + extra(a) + 600 < roomWith(a) && open.some((p) => distance(p, a.p) < 100))
    .sort((a, b) => b.riders - a.riders)
    .slice(0, 6);
  const jobs = [];
  for (const a of spots) for (const d of [110, 190]) for (const side of [60, 85]) for (let k = s.month % 2; k < 8; k += 2) jobs.push({ a, d, side, k });
  return jobs.length ? { jobs: jobs.reverse(), purse } : null;
}
// One lot, every block kind on it; returns the better of it and best.
function weighLot({ a, d, side, k }, best, added, purse) {
  const ang = (k * Math.PI) / 4 + d,
    o = botLot([a.p[0] + d * Math.cos(ang), a.p[1] + d * Math.sin(ang)], side);
  // Each block on its own lot, clear of the others (no overlap).
  if (!o || s.sites.some((v) => distance(v.p, o.p) < side + 40)) return best;
  const extra = added.get(a) || 0,
    { ring, p: c, v } = o,
    u = uplift(c, s.lines, s.month),
    m2 = area(ring);
  for (const plan of botPlans) {
    if (!roomy(plan, m2)) continue;
    const q = project(m2, plan),
      used = (a.built + a.pipeline + extra + q.residents + q.jobs) / roomWith(a, q);
    if (used > 1) continue;
    const pull = kindDraw(plan.use, c, q);
    const total = o.total + q.cost,
      rent = rentRoll(
        { p: c, ring, land: v.land, ...q, plan, phase: "open", occupancy: 0.94 * fit(used).cap, spent: q.cost, refit: s.month, draw: pull },
        u,
        { used },
        s.month,
      ).net,
      yearly = (rent * 12) / total,
      quick = rent > 0 && total / rent <= (bot.payback ?? Infinity),
      // Yield first; more homes and jobs by a station (more riders) break
      // near ties (fill.mjs score, shared with Fill in Develop).
      score = fills.score(yearly, q),
      own = bot.left != null ? total <= bot.left : total < s.cash - reserve;
    if (bot.left != null && !own) continue;
    if (quick && (own ? yearly >= 0.045 : yearly >= (watching ? 0.08 : 0.065) && total < purse) && (!best || score > best.score))
      best = { a, ring, c, q, v, plan, land: o.land, total, yearly, score, draw: pull };
  }
  return best;
}
function buildBlock(best, added) {
  const { ring, c, q, v, plan, land, total, draw } = best;
  if (s.sites.some((x) => distance(x.p, c) < 40)) return false;
  if (bot.left != null) {
    if (total > bot.left || total > s.cash) return false;
    bot.left -= total;
  } else if (total > s.cash - reserve && !borrowFor(total)) return false;
  added.set(best.a, (added.get(best.a) || 0) + q.residents + q.jobs);
  spend(total);
  // What the computer put into blocks, against what it put into lines.
  if (bot.left == null) s.spentBlocks = (s.spentBlocks || 0) + total;
  if (v.hits.length) demolish(v.hits, ring);
  s.sites.push({
    p: c,
    ring,
    land: v.land,
    cost: land,
    clear: v.clear,
    plan: { ...plan },
    spaces: q.spaces,
    occupancy: 0.75,
    term: 12,
    name: q.name,
    residents: q.residents,
    jobs: q.jobs,
    shops: q.shops,
    rent: q.rent,
    homes: q.homes,
    floor: q.floor,
    rooms: q.rooms,
    draw: draw ?? 1,
    opens: s.month + q.time,
    months: q.time,
    spent: q.cost,
    phase: "building",
  });
  bot.target = c;
  bot.land = "Built " + q.name.toLowerCase() + " by a station · " + money(total) + " · " + (best.yearly * 100).toFixed(1) + "% a year";
  notify(q.name + " · " + (q.homes ? num(q.homes) + " homes · " : num(q.jobs) + " jobs · ") + money(total));
  sound.play("place");
  return true;
}
// Watch: the view drifts to what is being built, or along the network.
// A drag or zoom by the viewer holds it still for 20 seconds.
let hold = 0;
function glide(p) {
  const t0 = performance.now();
  const step = () => {
    if (performance.now() < hold) return;
    const [x, y] = map.screen(p),
      dx = canvas.clientWidth / 2 - x,
      dy = canvas.clientHeight / 2 - y;
    map.pan(dx * 0.05, dy * 0.05);
    if (Math.hypot(dx, dy) > 3 && performance.now() - t0 < 6000)
      requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function tour() {
  if ($("planning") && !$("planning").hidden) return;
  if (performance.now() < hold) return;
  const stops = s.lines.flatMap((l) => l.points),
    p =
      bot.target ||
      (stops.length ? stops[Math.floor(Math.random() * stops.length)] : null);
  bot.target = null;
  if (p) glide(p);
}
function play(n) {
  // The daily map stops after ten years; play shows the results again.
  if (n && $("planning") && !$("planning").hidden) { officeSpeed=0;closeOffice(); }
  if (n && daily && over(s)) {
    n = 0;
    daily.show();
  }
  if (n) resumeSpeed = n;
  speed = ui.speed = n;
  // Hyperspeed (watch only): no vehicles or riders, a month as soon as the
  // last one's forecast is back, about 10 a second.
  ui.hyper = speed === 3;
  if (ui.hyper) hyper();
  drilling();
  $("speed").innerHTML = [
    icon("M8 5v14M16 5v14"),
    icon("M7 4l12 8-12 8z"),
    icon("M2 6l9 6-9 6zM12 6l9 6-9 6z"),
    ...(watching ? [icon("M1 6l7 6-7 6zM8 6l7 6-7 6zM15 6l7 6-7 6z")] : []),
  ]
    .map((t, i) => button("sp" + i, t, i === speed ? "active" : ""))
    .join("");
  ["Pause", "One month every 5 seconds", "One month per second", ...(watching ? ["Hyperspeed"] : [])].forEach(
    (name, i) => {
      $("sp" + i).title = name + (i === 0 ? " · Space to pause or resume" : "");
      on("sp" + i, () => play(i));
    },
  );
  coachUpdate();
}
// Why a payment can't be made now, or "" when it can.
// A soft jackhammer plays while track is under construction and time runs.
function drilling() {
  sound.drill(speed > 0 && (s.works || []).some((w) => !w.ready));
}
function shortfall(cost) {
  if (!Number.isFinite(cost) || cost < 0) return "Please check the estimate.";
  if (s.cash < 0) return "Cash is below zero · borrow or sell first";
  if (s.cash < cost)
    return "Insufficient funds · need " + money(cost - s.cash) + " more";
  return "";
}
// Money spent building and buying, all told (watch shows it beside the
// treasury: Logan wants to see what the computer spent to get where it is).
function spend(v) {
  s.cash -= v;
  s.spent = (s.spent || 0) + v;
}
function pay(cost, action) {
  const short = shortfall(cost);
  if (short) return (sound.play("warn"), notify(short));
  spend(cost);
  action();
  refresh();
}
function fare(l, id) {
  return row(
    kindOf(l) === "flat" ? "Single ticket · USD" : "Boarding fare · USD",
    '<input aria-label="Ticket price in dollars" type="number" min="0" max="250" step=".25" id="' +
      id +
      '" value="' +
      l.fare.toFixed(2) +
      '">',
  );
}
function readFare(id, l) {
  const n = $(id).valueAsNumber;
  if (!Number.isFinite(n) || n < 0 || n > 250) {
    notify("Choose a fare between $0 and $250");
    $(id).value = l.fare;
    return false;
  }
  l.fare = Math.round(n * 100) / 100;
  return true;
}
const methods = {
  surface: names.surface,
  cut: names.cut,
  deep: names.deep,
  elevated: names.elevated,
};
// Track level as shown: "−28 m", "+8 m", "0 m".
const level = (k) => {
  const v = levels[k] ?? 0;
  return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v) + " m";
};
// Buses and BRT follow mapped roads. Rail stations go anywhere on land and
// their track runs between them, whatever the construction.
function routed() {
  return d.mode < 2;
}
// Every route takes waypoints: a station, taps on the map to bend it, then
// the next station. Rail track runs straight between waypoints, so it can
// skirt buildings and follow real rail corridors; buses and BRT keep to the
// streets through each one.
// While editing, rail bends lead on from the last stop to an extension.
const tunnelling = () =>
  ui.tab === 0 &&
  !ui.placing &&
  !ui.erasing &&
  !ui.sharing &&
  (!d.editing || d.mode >= 2) &&
  d.points.length > 0;
// Surface track can't run through a project. kind: how the path is built.
// Does track on this path run into one of your developments? The spot it
// first does is kept, so the error can show it (crossed).
let crossed = null;
const crossesSite = (path, kind = d.method) => {
  if (d.mode < 2 || kind !== "surface") return false;
  for (const l of s.sites)
    if (l.ring && path.some((v, i) => i && band(path[i - 1], v, l.ring)))
      return ((crossed = centre(l.ring)), true);
  return false;
};
// A track error: the notice, plus a red ring over the spot the track runs
// into a development, with the map zoomed to it (Logan, Dec 23 2026).
function conflict(text) {
  notify(text);
  if (!crossed) return;
  ui.fault = { p: crossed, until: performance.now() + 6000 };
  hold = performance.now() + 20000;
  map.focus([crossed]);
  setTimeout(() => map.render(), 6100);
}
const tell = (text) => (/^Track (conflicts|now crosses)/.test(text) ? conflict : notify)(text);
// Old rail corridors you own (s.rails, ids from corridors.mjs): every one in
// the sandbox and shared views. The worker keeps its own copy.
let oldNet = null;
function own() {
  oldNet = null;
  const ids = sandbox ? "all" : s.rails || [];
  setBought(ids);
  sim?.postMessage({ kind: "bought", ids });
}
// The corridor graph, for track that follows a corridor between stations.
function corridorNet() {
  if (!oldNet && railData?.old) {
    const owned = corridors.filter(owns).flatMap(c => c.lines);
    oldNet = railGraph({ old: { owned } });
  }
  return oldNet;
}
// Two stops on connected sections you own: rail between them follows it.
function corridorTail(from, pos) {
  if (d.mode < 2 || d.via.length) return [];
  const a = nearCorridor(from, 40, true),
    b = a && nearCorridor(pos, 40, true);
  if (!b || !corridorNet()) return [];
  const path = follow(oldNet, from, pos, 40);
  return path ? path.map((p) => p.map(Math.round)) : [];
}
// Real rail lines, loaded the first time they are shown.
let railNet = null,
  railLoading = false,
  railData = null;
// City limits load the first time the layer is turned on.
let limitsLoaded = false;
function showRails() {
  if (railNet || railLoading || !ui.rails) return;
  railLoading = true;
  (railData ? Promise.resolve(railData) : file("rails.json"))
    .then((data) => {
      railNet = railGraph(data);
      map.rails(data);
    })
    .catch(() => notify("Real rail lines didn't load. Try again later."))
    .finally(() => (railLoading = false));
}
// World distance covered by a number of screen pixels at the current zoom.
const onScreen = (px) => distance(map.world([0, 0]), map.world([px, 0]));
// A station or bend close enough to real track to follow it.
const railBeside = (p) =>
  !!(railNet && ui.rails && d.mode >= 2 && nearest(railNet, p, 150));
// After a bend on real track, the last stretch follows it to a station
// beside the track too.
function railTail(from, pos) {
  if (!railBeside(pos) || !railNet || !nearest(railNet, from, 2)) return [];
  return follow(railNet, from, pos, 150) || [];
}
// Auto rail (click): the stretch from the route's last station to pos, the
// cheapest realistic way, worked out in the worker. Taps that come while one
// is worked out wait their turn, so quick taps all land in order.
function autoStretch(pos) {
  ui.autoQueue ||= [];
  if (ui.autoBusy) return ui.autoQueue.push(pos);
  const last = d.points.at(-1);
  const next = () => {
    ui.autoBusy = false;
    const p = ui.autoQueue.shift();
    if (p) autoStretch(p);
  };
  if (!last || distance(last, pos) < 150 || d.points.some((a) => distance(a, pos) < 1)) return next();
  // Track already built between the two stations: the line runs on it.
  const net = onTrack(last, pos);
  if (net) {
    if (attachRail(pos, net.leg, net.kind, net.height)) panel();
    return next();
  }
  ui.autoBusy = true;
  const key = () => [drafts, d.points.length, String(d.points.at(-1)), d.mode].join(),
    plan = key();
  botTrack(d.mode, [last, pos], (t) => {
    if (plan !== key()) return ((ui.autoQueue = []), next());
    const {ways, w} = chooseStretch(t);
    if (!w) notify("No way to build track between these stations.");
    else if (attachRail(pos, w.leg, w.kind)) {
      ui.lastWays = { leg: w.leg, ways };
      notify(methods[w.kind] + " · the cheapest realistic way here");
      panel();
    }
    next();
  });
}
// Adds a rail stretch and its end station to the route being drawn; false
// (with a notice) when it can't be built.
function attachRail(pos, leg, kind, height = levels[kind]) {
  if (crossesSite(curve(leg, d.mode),kind)) return conflict("Track conflicts with a project. Bend around it."), false;
  const strip = blocked([curve(leg, d.mode)], d.mode, kind);
  if (strip) return notify(why(strip, d.mode)), false;
  d.legs.push(leg);
  d.kinds.push(kind);
  putDesign(d, d.points.at(-1), pos, {kind, height});
  d.points.push(pos);
  const q = quote(d, s.owned),
    // Changing level at a station needs a ramp at the trains' grade.
    steep = q.steep.find((v) => v.at === d.points.length - 2);
  if ((d.mode < 3 && q.locked) || steep) {
    d.points.pop();
    d.legs.pop();
    d.kinds.pop();
    if (steep) {
      crossed = d.points.at(-1);
      return conflict("Needs " + (steep.need / 1000).toFixed(1) + " km to change level here."), false;
    }
    return notify("Unlock the districts between stations first."), false;
  }
  d.method = kind;
  d.via = [];
  sound.play("place");
  save();
  return true;
}
function bend(p) {
  const via = d.via,
    last = d.points.at(-1),
    from = via.at(-1) || last;
  if (distance(map.screen(from), map.screen(p)) < 12) return;
  if (via.filter((v) => v.length < 3).length >= 40)
    return notify("Up to 40 bends. Tap a station to finish.");
  let pos = p.map(Math.round),
    along = [];
  if (routed()) {
    const node = roads.snap(p, 180, d.mode < 3 ? s.owned : null);
    if (node < 0) return notify("Bend on a street · buses follow roads.");
    pos = roads.point(node);
    const obstacle = roadConflict(pos, pos);
    if (obstacle) return notify(why(obstacle, d.mode));
    if (distance(pos, from) < 1) return;
  } else {
    // With real rail shown, a bend near it lands on the track, and the route
    // follows the track there from the last station or bend beside it.
    const hit = railNet && ui.rails && nearest(railNet, p, onScreen(22));
    if (hit) {
      pos = hit.p;
      along = (railBeside(from) && follow(railNet, from, pos, 150)) || [];
      if (distance(pos, from) < 1) return;
    }
    const piece = [from, ...along, pos];
    if (crossesSite(piece))
      return conflict("Track conflicts with a project. Bend around it.");
    const strip = blocked([piece], d.mode, d.method);
    if (strip) return notify(why(strip, d.mode));
    if (
      d.mode < 3 &&
      quote(
        {
          ...d,
          points: [...d.points, pos],
          legs: [...d.legs, drawn(last, [...via, ...along], pos)],
        },
        s.owned,
      ).locked
    )
      return notify("Unlock the districts on the way first.");
  }
  // Points that follow the track carry a third number, so Undo takes them
  // off with the bend that made them.
  for (const v of along) via.push([v[0], v[1], 1]);
  via.push(pos);
  sound.play("place");
  save();
}
// Deleting a station: lines through it skip it and keep their track. A line
// left with one stop retires. Nothing is refunded.
function eraseStation(v) {
  if (!v) return notify("Tap a station to delete it.");
  const job = workAt(s, v.p);
  if (job)
    return notify(
      job.ready
        ? "Built and waiting for a line · Lines"
        : "Under construction · it can be deleted once built",
    );
  const at = (l) => l.points.some((q) => distance(q, v.p) < 1),
    using = s.lines.filter(at),
    ends = using.filter((l) => withoutStation(l, v.p).points.length < 2),
    skip = using.filter((l) => !ends.includes(l)),
    names = (ls) => ls.map(lineName).join(", ");
  if (
    using.length &&
    !confirm(
      [
        "Delete this station?",
        skip.length &&
          names(skip) + (skip.length > 1 ? " skip it." : " skips it."),
        ends.length &&
          names(ends) + (ends.length > 1 ? " retire." : " retires."),
        "No refund.",
      ]
        .filter(Boolean)
        .join(" "),
    )
  )
    return;
  saves?.guard();
  if (d.editing && using.some((l) => l.id === d.editing)) resetRoute();
  else if (at(d)) {
    Object.assign(d, withoutStation(d, v.p));
    d.via = [];
  }
  // An edited real route is yours: the vehicle scaler runs it from now on.
  for (const l of using) {
    delete l.kept;
    tidy(Object.assign(l, withoutStation(l, v.p)));
  }
  for (let i = s.lines.length - 1; i >= 0; i--)
    if (s.lines[i].points.length < 2) s.lines.splice(i, 1);
  s.stations.splice(s.stations.indexOf(v), 1);
  sound.play("place");
  if (using.length) refresh();
  else save();
}
let drafts = 0;
function resetRoute() {
  drafts++;
  d.points = [];
  d.legs = [];
  d.kinds = [];
  d.via = [];
  delete d.design;
  delete d.nextHeight;
  delete d.policy;
  delete d.editing;
  delete d.color;
  // New lines start as flat fares; an edit copies its line's fare again.
  for (const k of ["fareKind", "perKm", "perZone", "offPeak", "pass", "platforms"]) delete d[k];
  ui.edits = [];
  ui.review = null;
  ui.sharing = null;
}
// Station dots are small; fingers need a wider catch radius than a mouse.
const reach = matchMedia("(pointer: coarse)").matches ? 34 : 18;
// Real routes keep their own number (scenario.mjs).
// The computer names its lines by route ("Light rail Downtown–The Domain").
const lineName = (l) =>
  modes[l.mode][0] + " " + (l.route || (l.name ? String(l.name).slice(0, 12) : l.id | 0));
// How a rail line is built, most track first, and its tunnel portals.
function alignment(l) {
  const legs = l.legs?.length === l.points.length - 1 ? l.legs : null;
  const km = (i) =>
    legs
      ? legs[i].reduce((a, v, j) => (j ? a + distance(legs[i][j - 1], v) : 0), 0)
      : distance(l.points[i], l.points[i + 1]);
  const portals = quote(l, s.owned).levels.filter((v) => v.portal).length;
  return row(
    "Alignment",
    summary(l, km)
      .map((k) => names[k])
      .join(" · ") + (portals ? " · " + portals + " portal" + (portals > 1 ? "s" : "") : ""),
  );
}
// A line's colour for markup; saves are user-editable, so only colour syntax passes.
const ink = (l) =>
  /^(#[0-9a-f]{6}|hsl\(\d{1,3} \d{1,3}% \d{1,3}%\))$/.test(l.color)
    ? l.color
    : "#5b6b70";
// The line open for editing, if any.
function edited() {
  if (!d.editing) return null;
  const l = s.lines.find((v) => v.id === d.editing);
  if (!l) resetRoute();
  return l || null;
}
// The network with the draft as its last line, in place of the line being
// edited if there is one. Previews read the last line's figures.
function withDraft() {
  const l = edited();
  return { ...s, lines: [...s.lines.filter((v) => v !== l), d] };
}
function leg(a, b) {
  const along = d.mode >= 2 && onTrack(a, b);
  if (along) return along.leg;
  if (!routed()) return [a,b];
  const part=roads.route(
        roads.snap(a, 0),
        roads.snap(b, 0),
        d.mode < 3 ? s.owned : null, d.policy || "fastest",
      );
  if (part) putDesign(d,a,b,{highway:part.highway||0});
  return part;
}
// Editing an open line: a new station goes where it adds the least track,
// a station already on the line comes off it.
function editStop(pos) {
  const k = d.points.findIndex((a) => distance(a, pos) < 1);
  if (k < 0 && routed() && !roads.canStop(roads.snap(pos, 0)))
    return notify(
      "Choose a road station. Plan it in Bus or BRT mode to snap.",
    );
  const last = d.points.at(-1),
    bent = k < 0 && d.via.length > 0;
  if (bent && distance(last, pos) < 150)
    return notify("Stations must be at least 150 m apart.");
  const next = bent
    ? {
        points: [...d.points, pos],
        legs: [...d.legs, drawn(last, d.via, pos)],
        kinds: [...d.kinds, d.method],
      }
    : k >= 0
      ? (saves?.guard(), removeStop(d, k, leg, d.mode >= 2))
      : addStop(d, pos, insertion(d.points, pos), leg, d.mode >= 2);
  if (typeof next === "string") return notify(next);
  if (grounded({ ...d, ...next }).some((t) => crossesSite(t, "surface")))
    return conflict("Track conflicts with a project. Choose another alignment.");
  // Only new track is checked; older saves may already cross a runway.
  for (const [i, v] of next.legs.entries()) {
    if (d.legs.includes(v)) continue;
    const strip = blocked(
      [curve(v, d.mode)],
      d.mode,
      kindAt({ ...d, ...next }, i),
    );
    if (strip) return notify(why(strip, d.mode));
  }
  if (d.mode < 3 && quote({ ...d, ...next }, s.owned).locked)
    return notify("Unlock the districts between stations first.");
  ui.edits.push({ points: d.points, legs: d.legs, kinds: d.kinds });
  Object.assign(d, next);
  d.via = [];
  sound.play("place");
  save();
}
// Rail between two stations over the track already built (open lines and
// track under construction), when it's there: { leg, kind } or null.
function onTrack(a, b) {
  const lines = [...others(), ...(s.works || [])];
  const match = networkLeg(lines, a, b, d.mode);
  if (!match) return null;
  for (const line of lines) {
    if (!line.design || !shares(line.mode, d.mode)) continue;
    const i = line.points.findIndex(p => distance(p, a) < 1);
    const j = line.points.findIndex(p => distance(p, b) < 1);
    if (i >= 0 && j >= 0 && Math.abs(i-j) === 1 && kindAt(line,Math.min(i,j))===match.kind) {
      match.height = heightAt(line, Math.min(i,j));
      break;
    }
  }
  return match;
}
// Open lines other than the one being edited.
const others = () => s.lines.filter((l) => l.id !== d.editing);
// Lines through the station at p whose track this route could share.
const hosts = (p) =>
  others().filter(
    (l) => shares(l.mode, d.mode) && l.points.some((q) => distance(q, p) < 1),
  );
// Share track: the first tap picks a stop on another line, the second a
// stop further along it. The edited line then runs on that line's track
// between them, serving its stations; its own stops in between come off.
function shareTap(p) {
  const at = hosts(p);
  if (!ui.sharing.from) {
    if (!at.length)
      return notify(
        d.mode >= 2 ? "Tap a stop on another rail line." : "Tap a stop on another bus or BRT line.",
      );
    ui.sharing = { from: p, lines: at.map((l) => l.id) };
    sound.play("place");
    return;
  }
  const from = ui.sharing.from;
  if (distance(from, p) < 1) {
    ui.sharing = {};
    return;
  }
  const both = at.filter((l) => ui.sharing.lines.includes(l.id));
  if (!both.length)
    return notify(
      "Tap another stop on " +
        ui.sharing.lines.map((id) => lineName(s.lines.find((l) => l.id === id))).join(" or "),
    );
  // Where both stops are on several lines, the one with fewest stops between.
  const gap = (l) => {
    const i = l.points.findIndex((q) => distance(q, from) < 1),
      j = l.points.findIndex((q) => distance(q, p) < 1);
    return Math.abs(i - j);
  };
  const host = both.sort((x, y) => gap(x) - gap(y))[0];
  const next = reroute(d, host, from, p, (a, b) => leg(a, b));
  if (typeof next === "string") {
    ui.sharing = {};
    return notify(next);
  }
  const fault = routeFault(next);
  if (fault) {
    ui.sharing = {};
    return tell(fault);
  }
  saves?.guard();
  ui.edits.push({ points: d.points, legs: d.legs, kinds: d.kinds });
  Object.assign(d, {
    points: next.points,
    legs: next.legs,
    kinds: next.kinds || next.legs.map(() => "road"),
  });
  d.via = [];
  ui.sharing = null;
  ui.confirm = "";
  sound.play("update");
  notify(
    "Shares " + next.shared + " stops with " + lineName(host) +
      (next.dropped ? " · " + next.dropped + " stop" + (next.dropped > 1 ? "s" : "") + " off the line" : "") +
      " · Undo to go back",
  );
  save();
}
// Why a rerouted route can't be built, checking only its new track.
function routeFault(next) {
  const known = new Set(
    [d, ...others()].flatMap((l) => (l.legs || []).map((v) => JSON.stringify(v))),
  );
  const plan = { ...d, ...next };
  for (const [i, v] of next.legs.entries()) {
    if (known.has(JSON.stringify(v))) continue;
    const way = curve(v, d.mode),
      kind = kindAt(plan, i);
    if (crossesSite(way, kind)) return "Track conflicts with a project. Choose other stops.";
    const strip = blocked([way], d.mode, kind);
    if (strip) return why(strip, d.mode);
  }
  if (d.mode < 3 && quote(plan, s.owned).locked)
    return "Unlock the districts on the way first.";
  return "";
}
// Rail bends on the route being drawn can be dragged. A drag on the track
// itself starts a new bend there; a tap on a bend removes it.
const shaping = () =>
  ui.tab === 0 &&
  d.mode >= 2 &&
  !ui.sharing &&
  !ui.placing &&
  !ui.erasing &&
  !collapsed &&
  ui.marker < 0;
// The bend under screen point q: { j, k } on leg j, or { via: k } for one not
// yet joined to a station. Else a new bend on the track under q, { j, k, fresh }.
function grab(q) {
  if (!shaping()) return null;
  let best = null,
    gap = reach * 0.8;
  d.legs.forEach((leg, j) => {
    for (let k = 1; k < leg.length - 1; k++) {
      const g = distance(map.screen(leg[k]), q);
      if (g < gap) ((gap = g), (best = { j, k }));
    }
  });
  d.via.forEach((v, k) => {
    const g = distance(map.screen(v), q);
    if (g < gap) ((gap = g), (best = { via: k }));
  });
  if (best) return best;
  // A route's end station can be dragged onto another station to reach it;
  // a tap on it still edits the stops. Others are tapped to edit the stops.
  if (d.points.length > 1)
    for (const end of [0, d.points.length - 1])
      if (distance(map.screen(d.points[end]), q) < reach) return { end };
  if (d.points.some((v) => distance(map.screen(v), q) < reach)) return null;
  gap = reach * 0.45;
  d.legs.forEach((leg, j) => {
    const way = curve(leg, d.mode).map(map.screen);
    for (let i = 1; i < way.length; i++)
      if (band2(way[i - 1], way[i], q) < gap) {
        gap = band2(way[i - 1], way[i], q);
        best = { j, fresh: true };
      }
  });
  if (best) best.k = splitLeg(d.legs[best.j], map.world(q))[0].length - 1;
  return best;
}
// Distance from point q to segment a–b.
function band2(a, b, q) {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    t = Math.max(
      0,
      Math.min(1, ((q[0] - a[0]) * x + (q[1] - a[1]) * y) / (x * x + y * y || 1)),
    );
  return Math.hypot(q[0] - a[0] - t * x, q[1] - a[1] - t * y);
}
// Moves the grabbed bend to world point p (a new bend is put in first).
function moveBend(hold, p) {
  const pos = p.map(Math.round);
  if (hold.end != null) {
    // The line stretches from its end to the pointer while dragged.
    hold.at = pos;
    ui.stretch = [hold.end ? d.points.at(-1) : d.points[0], pos];
    map.render();
    return;
  }
  if (hold.via != null) {
    d.via = d.via.slice();
    d.via[hold.via] = pos;
  } else {
    const leg = d.legs[hold.j].slice();
    if (hold.fresh) {
      leg.splice(hold.k, 0, pos);
      hold.fresh = false;
    } else leg[hold.k] = pos;
    d.legs = d.legs.slice();
    d.legs[hold.j] = leg;
  }
  map.render();
}
// Why the route as it now stands can't be built, or "". changed: the
// numbers of the legs that moved.
function shapeFault(changed) {
  // Each stretch is checked as it is built: ground, viaduct or tunnel.
  for (const j of changed) {
    const way = curve(d.legs[j], d.mode);
    if (crossesSite(way, kindAt(d, j)))
      return "Track conflicts with a project. Bend around it.";
    const strip = blocked([way], d.mode, kindAt(d, j));
    if (strip) return why(strip, d.mode);
  }
  if (d.mode < 3 && quote(d, s.owned).locked)
    return "Unlock the districts on the way first.";
  return "";
}
// The station under world point p, not already on the route, or null.
function dropStation(p) {
  const q = map.screen(p);
  return (
    s.stations.find(
      (v) => distance(map.screen(v.p), q) < reach && !d.points.some((a) => distance(a, v.p) < 1),
    ) || null
  );
}
// A route's end dropped on a station: the line runs on to it (Logan, Dec 23
// 2026: "connect to that station by dragging the dot onto that station").
function stretchTo(hold) {
  ui.stretch = null;
  const v = hold.at && dropStation(hold.at);
  if (!v) return (map.render(), true);
  if (hold.end) {
    // From the last stop: Auto picks the way in rail modes, else as tapped.
    if (d.mode >= 2 && d.auto !== false && !d.editing) return (autoStretch(v.p), true);
    const next = addStop(d, v.p, d.points.length, leg, d.mode >= 2);
    if (typeof next === "string") return (notify(next), true);
    return keepStops(next);
  }
  const next = addStop(d, v.p, 0, leg, d.mode >= 2);
  if (typeof next === "string") return (notify(next), true);
  return keepStops(next);
}
// A new set of stops for the route, checked like a tapped station.
function keepStops(next) {
  if (grounded({ ...d, ...next }).some((t) => crossesSite(t, "surface")))
    return (conflict("Track conflicts with a project. Choose another alignment."), true);
  for (const [i, v] of next.legs.entries()) {
    if (d.legs.includes(v)) continue;
    const strip = blocked([curve(v, d.mode)], d.mode, kindAt({ ...d, ...next }, i));
    if (strip) return (notify(why(strip, d.mode)), true);
  }
  if (d.mode < 3 && quote({ ...d, ...next }, s.owned).locked)
    return (notify("Unlock the districts between stations first."), true);
  ui.edits.push({ points: d.points, legs: d.legs, kinds: d.kinds });
  Object.assign(d, next);
  d.via = [];
  sound.play("place");
  save();
  panel();
  map.render();
  return true;
}
// A drag or tap on a bend has ended: keep the change if it can be built.
function shaped(hold, before, dragged) {
  if (hold.end != null) return dragged ? stretchTo(hold) : ((ui.stretch = null), false);
  // A bend dropped on a station puts that station into the route there
  // (Logan: "drag this band onto that new station and add that into the route").
  const onto = dragged && hold.via == null ? dropStation(d.legs[hold.j][hold.k]) : null;
  if (onto) {
    const legAt = d.legs[hold.j],
      a = [...legAt.slice(0, hold.k), onto.p],
      b = [onto.p, ...legAt.slice(hold.k + 1)];
    d.legs = [...d.legs.slice(0, hold.j), a, b, ...d.legs.slice(hold.j + 1)];
    d.points = [...d.points.slice(0, hold.j + 1), onto.p, ...d.points.slice(hold.j + 1)];
    if (d.kinds?.length) d.kinds = [...d.kinds.slice(0, hold.j + 1), d.kinds[hold.j], ...d.kinds.slice(hold.j + 1)];
    const fault = shapeFault([hold.j, hold.j + 1]);
    if (fault) {
      Object.assign(d, before);
      tell(fault);
    } else {
      ui.edits.push({ points: before.points, legs: before.legs, kinds: before.kinds });
      notify("Station added to the route");
      sound.play("place");
      save();
    }
    panel();
    map.render();
    return true;
  }
  if (!dragged) {
    if (hold.fresh) return false;
    if (hold.via != null) d.via = d.via.filter((_, k) => k !== hold.via);
    else {
      d.legs = d.legs.slice();
      d.legs[hold.j] = d.legs[hold.j].filter((_, k) => k !== hold.k);
    }
  }
  const changed =
    hold.via != null
      ? []
      : d.legs.flatMap((v, j) => (v !== before.legs[j] ? [j] : []));
  const fault = changed.length ? shapeFault(changed) : "";
  if (fault) {
    Object.assign(d, before);
    tell(fault);
  } else {
    if (hold.via == null)
      ui.edits.push({ points: before.points, legs: before.legs, kinds: d.kinds });
    sound.play("place");
    save();
  }
  panel();
  map.render();
  return true;
}
function editLine(l) {
  if (workOn(s, l.id))
    return notify(lineName(l) + " has work underway · finish it in Lines");
  if (
    d.points.length &&
    d.editing !== l.id &&
    !confirm("Drop the route you are drawing?")
  )
    return;
  saves?.guard();
  const copy = (v) => structuredClone(v);
  resetRoute();
  Object.assign(d, {
    design: copy(l.design||{}),
    policy:l.policy || (l.mode < 2 ? "manual" : undefined),
    points: copy(l.points),
    legs: copy(
      l.legs?.length === l.points.length - 1
        ? l.legs
        : l.points.slice(1).map((p, j) => [l.points[j], p]),
    ),
    kinds: kindsOf(l),
    mode: l.mode,
    // New stretches start as the line's last one is built.
    method: l.mode >= 2 ? kindAt(l, l.points.length - 2) : l.method,
    fare: l.fare,
    // Distance, zone and off-peak settings carry into the edit and its preview.
    ...fareOf(l),
    platforms:copy(l.platforms),
    editing: l.id,
    color: l.color,
  });
  ui.placing = false;
  ui.tab = 0;
  collapsed = false;
  save();
  panel();
  map.focus(l.points);
}
function selectStation(p) {
  const found = s.stations
    .filter((a) => distance(map.screen(a.p), map.screen(p)) < reach)
    .sort((a, b) => distance(p, a.p) - distance(p, b.p))[0];
  if (ui.erasing) return eraseStation(found);
  if (ui.placing) {
    const curb = routed() ? terminalStop(roads, p, s.owned) : null;
    if (curb === -1) return notify("No connected curb in unlocked districts. Try the airport access road.");
    const node = curb ?? roads.snap(p, 180, s.owned, true);
    const nearestRoad = routed() ? roads.snap(p, 18, s.owned) : -1;
    if (curb == null && nearestRoad >= 0 && !roads.canStop(nearestRoad))
      return notify("Highway · place the stop on a connecting street.");
    if (routed() && node < 0)
      return notify("Place a stop within 180 m of a road.");
    const pos = routed() ? roads.point(node) : p.map(Math.round);
    if (map.water(pos) || s.sites.some((v) => v.ring && contains(v.ring, pos)))
      return notify("Choose dry land outside a project.");
    const strip = runwayAt(pos, 20) || apronAt(pos, 10) || (airsideAt(pos, TARMAC) && [airsideAt(pos, TARMAC), "airfield"]);
    if (strip)
      return notify(strip[0] + (strip[1] === "apron" ? " apron" : strip[1] === "airfield" ? " airfield" : " runway") + " · place the station beside it.");
    if (s.stations.some((a) => distance(a.p, pos) < 35))
      return notify("Station nearby. Use Connect to select it.");
    // Planned for free; built when a confirmed route through it is finished.
    s.stations.push({ p: pos, plan: true });
    sound.play("place");
    save();
  } else {
    if (ui.sharing)
      return found ? shareTap(found.p) : notify("Tap a station on another line.");
    if (!found)
      return tunnelling()
        ? bend(p)
        : depthTap(p) ||
            notify("Select a station dot, or choose Place to add one.");
    if (d.editing) return editStop(found.p);
    const pos = found.p,
      last = d.points.at(-1);
    if (last && distance(last, pos) < 150)
      return notify("Stations must be at least 150 m apart.");
    if (d.points.some((a) => distance(a, pos) < 1))
      return notify("Already on this route.");
    if (routed() && !roads.canStop(roads.snap(pos, 0)))
      return notify(
        "Choose a road station. Plan it in Bus or BRT mode to snap.",
      );
    const attach = (leg, kind=d.method, height=d.nextHeight ?? levels[kind]) => {
      if (last) {
        if (!leg)
          return notify(
            "No connected road path. Check unlocked districts and station locations.",
          );
        if (crossesSite(curve(leg, d.mode),kind))
          return conflict("Track conflicts with a project. Bend around it.");
        const strip = blocked([curve(leg, d.mode)], d.mode, kind);
        if (strip) return notify(why(strip, d.mode));
        d.legs.push(leg);
        d.kinds.push(kind);
        if (d.mode >= 2) putDesign(d,last,pos,{kind,height});
      }
      d.points.push(pos);
      if (d.mode < 3 && quote(d, s.owned).locked) {
        d.points.pop();
        d.legs.pop();
        d.kinds.pop();
        return notify("Unlock the districts between stations first.");
      }
      d.via = [];
      sound.play("place");
      save();
    };
    // From one stop of another line to its next, the route runs on its track.
    // Auto: rail between two stations takes the cheapest realistic way (Logan:
    // rail corridors first, then cut and cover along roads, then deep under
    // everything, by cost): beside a working railway or on an old corridor you
    // own, cut and cover under the streets, deep or elevated straight, each
    // with the buildings in its way. Drag its bends to move it; the stretch
    // buttons change its method.
    if (last && d.mode >= 2 && d.auto !== false && !d.via.length)
      return autoStretch(pos);
    const along = last && !d.via.length && d.mode >= 2 && onTrack(last, pos);
    if (along) {
      return attach(along.leg, along.kind, along.height ?? levels[along.kind]);
    }
    if (!last || !routed())
      return attach(
        last
          ? drawn(
              last,
              [
                ...d.via,
                ...(railTail(d.via.at(-1) || last, pos).length
                  ? railTail(d.via.at(-1) || last, pos)
                  : corridorTail(last, pos)),
              ],
              pos,
            )
          : null,
      );
    // Long road routes are found in the worker, one stretch between
    // waypoints at a time; ignore the answer if the plan moved on.
    const key = () =>
      [
        drafts,
        d.points.length,
        String(d.points.at(-1)),
        d.via.flat().join(" "),
        d.policy,
        d.mode,
        d.method,
      ].join();
    const plan = key(),
      stops = [last, ...d.via, pos],
      parts = [];
    const step = (i) =>
      route(
        roads.snap(stops[i], 0),
        roads.snap(stops[i + 1], 0),
        d.mode < 3 ? s.owned : null,
        (leg) => {
          if (plan !== key()) return;
          if (leg && i + 2 < stops.length) {
            parts.push(leg);
            return step(i + 1);
          }
          if (leg) {
            parts.push(leg);
            const highway = parts.reduce((n, part) => n + (part.highway || 0), 0);
            putDesign(d, last, pos, { highway });
          }
          attach(leg && joined(parts));
          panel();
          map.render();
        },
      );
    step(0);
  }
}
function impactRows(v) {
  return (
    row("Buildings affected", num(v.hits.length)) +
    row("Estimated floor area", num(v.floor) + " ft²") +
    row("Land", money(v.land)) +
    row("Existing improvements", money(v.improvements)) +
    row("Buyout incl. 10% premium", money(v.cost)) +
    row("Demolition", money(v.clear))
  );
}
// Forecasts with the line being drawn, cached by route so hovering is cheap.
// They run in the worker; done(result) fires when the newest one lands.
const previews = new Map();
function forecastDraft(extra, done, slot, prepared) {
  const line = prepared || (extra
    ? {
        ...d,
        points: [...d.points, extra],
        legs: [...d.legs, drawn(d.points.at(-1), d.via, extra)],
      }
    : d);
  if (line.points.length < 2) return done(null, line);
  const base = now(),
    key =
      [
        line.mode,
        line.method,
        line.kinds?.join(),
        JSON.stringify(line.design),
        line.fare,
        kindOf(line),
        line.perKm,
        line.perZone,
        line.offPeak,
        s.lines.length,
        s.month,
        d.editing,
        line.mode < 2 ? line.legs.map(leg => leg.flat().join()).join("/") : "",
        // Dragged bends change the track without changing the stops.
        line.mode >= 2
          ? line.legs.map((v) => v.slice(1, -1).flat().join(" ")).join("/")
          : "",
      ].join() + line.points.flat().join();
  if (previews.get("base") !== base) previews.clear();
  previews.set("base", base);
  if (previews.has(key)) return done(previews.get(key), line);
  if (previews.size > 12) (previews.clear(), previews.set("base", base));
  const state = withDraft();
  state.lines[state.lines.length - 1] = line;
  preview(
    state,
    (r) => {
      previews.set(key, r);
      done(r, line);
    },
    true,
    slot,
    true,
  );
}
// Share of each area's commuters who would leave the car for this line.
function shift(r) {
  if (!r) return (ui.shift = null);
  const v = new Float32Array(r.zoneTrips.length),
    base = now().zoneTrips;
  for (let i = 0; i < v.length; i++)
    if (data.home[i]) v[i] = (r.zoneTrips[i] - base[i]) / (1.6 * data.home[i]);
  ui.shift = v;
}
const gain = (r) => "+" + num(r.settled - now().settled);
// What confirming a drawn line costs now and how long it takes to build, as
// the Build panel works it out (the panel adds any surface buyout).
// Riders, profit a month and payback for a drawn line, from its forecast.
// Other lines gain feeders or lose riders to it; that counts too.
function judge(r, plan, spend, months) {
  if (!r?.stats?.length) return null;
  const old = edited(),
    base = now(),
    i = old ? s.lines.indexOf(old) : -1,
    net = (t) => (t.revenue || 0) + (t.grant || 0) - (t.expense || 0);
  let others = 0;
  for (const t of r.stats.slice(0, -1)) others += net(t);
  base.stats.forEach((t, j) => {
    if (j !== i) others -= net(t);
  });
  return outlook({
    line: {
      ...plan,
      cost: (old?.cost || 0) + spend,
      granted: old?.granted || 0,
    },
    t: r.stats.at(-1),
    before: old ? base.stats[i] : null,
    grown: old ? adoption(old, s.month) : 1,
    spend,
    months,
    others,
  });
}
const profitText = (o) => (o.profit < 0 ? "" : "+") + money(o.profit);
// Payback only means something when confirming costs money.
const paybackText = (o, spend) => (spend > 0 ? years(o.payback) : "–");
function hover(e, p) {
  // Sharing track takes taps on stops, not a stop added where it fits.
  if (ui.sharing) {
    $("gain").hidden = true;
    ui.hovered = null;
    return;
  }
  const tag = $("gain"),
    found = s.stations
      .filter(
        (a) =>
          distance(map.screen(a.p), p) < 18 &&
          !d.points.some((q) => distance(q, a.p) < 150),
      )
      .sort(
        (a, b) => distance(map.screen(a.p), p) - distance(map.screen(b.p), p),
      )[0];
  tag.style.left = e.clientX + 16 + "px";
  tag.style.top = e.clientY - 12 + "px";
  if (found && found === ui.hovered) return;
  // The route being drawn follows the pointer until the next tap.
  if (tunnelling()) {
    ui.cursor = map.world(p);
    inspectMove(found?.p || ui.cursor, found);
    map.render();
  }
  if ((found || null) === (ui.hovered || null)) return;
  tag.hidden = true;
  ui.hovered = found || null;
  if (!found) {
    tag.hidden = true;
    forecastDraft(
      null,
      (r) => {
        if (ui.hovered) return;
        shift(r);
        map.render();
      },
      "hover",
    );
    return map.render();
  }
  if (!tunnelling()) forecastStop(found);
}
function forecastStop(found, prepared, bill, token) {
  const tag = $("gain");
  forecastDraft(
    found.p,
    (r, plan) => {
      if (ui.hovered !== found || (prepared && token !== inspecting)) return;
      shift(r);
      const { sum: spend, months } = bill || measureBuild(plan,edited()),
        o = judge(r, plan, spend, months);
      tag.textContent =
        gain(r) +
        (o ? " · " + profitText(o) + "/mo · " + paybackText(o, spend) : "");
      tag.hidden = false;
      map.render();
    },
    "hover", prepared,
  );
  map.render();
}
// Settled riders once everyone has switched. The engine's adoption layer
// (transfers work) fills stats[i].potential; until then rides are instant.
const adopted = (t) => t.potential ?? t.rides;
// Opening-month riders → riders once the line has built up.
// Shown only once the engine reports settled rides (adoption layer live).
const growth = (n) =>
  results?.settled === undefined ? num(n) : num(n * ramp(0)) + " → " + num(n);
// Kilometres of the edited route off the line's present track, remembered
// while the route is unchanged.
// Track that another open line already runs is not built or paid for again
// (reroute.mjs sharing): off is new km, borrowed km on other lines' track,
// saved the $M that borrowed track would have cost.
let sharedKey = "",
  sharedFig = null;
function sharedTrack(plan, line) {
  if (plan.points.length < 2) return { off: 0, borrowed: 0, saved: 0 };
  const rest = s.lines.filter((l) => l !== line),
    key = [
      JSON.stringify(plan.legs),
      plan.kinds?.join(),
      plan.mode,
      line?.id,
      line ? JSON.stringify(line.legs) : "",
      rest.map((l) => l.id + ":" + l.mode + ":" + l.points.flat().join(" ")).join("|"),
    ].join("/");
  if (key !== sharedKey)
    ((sharedKey = key), (sharedFig = sharing(plan, line ? trackPath(line) : null, rest)));
  return sharedFig;
}
let liftSkip = null;
const railCard = $("railCard");
let inspecting = 0,
  reviewTimer,
  profileScale = 1,
  elevDrag;
function setHeight(target, i, height) {
  const kind = kindAt(target, i),
    [lo, hi] = rangeOf[kind];
  putDesign(target, target.points[i], target.points[i + 1], {
    kind,
    height: Math.max(lo, Math.min(hi, Math.round(height))),
  });
}
function showSurvey(line, bill, pending = false, warning = "") {
  if (
    !line.legs.length ||
    collapsed ||
    ui.tab !== 0 ||
    ui.placing ||
    ui.erasing ||
    ui.sharing ||
    watching
  ) {
    railCard.hidden = true;
    return;
  }
  const { q, review, works, credit, sum, wet, months } = bill;
  const hits = review?.hits.length || 0,
    bus = line.mode < 2;
  const tight = !bus && tightest(line.legs);
  const bad = q.steep[0];
  const problem =
    warning ||
    (bad
      ? "Ramp needs " + bad.need + " m · " + Math.max(0, bad.have) + " m available"
      : q.locked && line.mode < 3
        ? "Locked district"
        : "");
  railCard.hidden = false;
  $("surveyTotal").textContent = money(sum);
  $("surveyLength").textContent = q.km.toFixed(2) + " km · " + span(months);
  $("surveyLabel").textContent = pending ? "Preview" : "Blueprint";
  $("surveyImpact").textContent = bus
    ? q.highway.toFixed(1) + " km highway · " + Math.round(q.times.at(-1)) + " min"
    : hits +
      " demolition" +
      (hits === 1 ? "" : "s") +
      " · " +
      money((review?.cost || 0) + (review?.clear || 0) - credit);
  $("surveyImpact").classList.toggle("danger", !!hits);
  $("surveyCurve").textContent =
    problem ||
    (tight
      ? "R " + tight.r + " m · " + Math.min(tight.speed, service[line.mode][0]) + " km/h"
      : "");
  $("surveyCurve").classList.toggle(
    "danger",
    !!problem || (tight && tight.speed < service[line.mode][0] * 0.6),
  );
  $("surveyDetail").textContent =
    "Works " +
    money(works) +
    " · Water " +
    money(wet) +
    " · Buyout " +
    money((review?.cost || 0) - credit) +
    " · Removal " +
    money(review?.clear || 0);
  $("profileSwitch").hidden = bus;
  $("surveyProfile").hidden = bus || !ui.showProfile;
  if (!bus && ui.showProfile) {
    const profile = drawSection($("sectionGraph"), line, wetAt);
    profileScale = profile.scale;
    $("gradeLimit").textContent =
      (100 * profile.peak).toFixed(1) +
      "% grade · " +
      (rampGrades[line.mode] * 100).toFixed(1) +
      "% max · Drag to adjust";
  }
  ui.survey = { review, problem };
}
function clearSurvey() {
  inspecting++;
  clearTimeout(reviewTimer);
  ui.survey = ui.sketch = null;
  railCard.hidden = true;
}
function inspectMove(end, found = false) {
  if (!tunnelling()) return;
  const token = ++inspecting;
  const start = d.points.at(-1);
  const finish = (leg, kind, auto = false, highway = 0, height = levels[kind]) => {
    if (token !== inspecting) return;
    const test = leg
      ? {
          ...d,
          points: [...d.points, end],
          legs: [...d.legs, leg],
          kinds: [...d.kinds, kind],
          design: { ...d.design },
        }
      : d;
    if (leg && d.mode < 2) putDesign(test, start, end, { highway });
    if (leg && d.mode >= 2)
      setHeight(test, test.legs.length - 1, auto ? height : (d.nextHeight ?? levels[kind]));
    const route = leg && curve(leg, d.mode);
    const stop = route && blocked([route], d.mode, kind);
    const issue = stop
      ? why(stop, d.mode)
      : route && crossesSite(route, kind)
        ? "Development in path"
        : "";
    ui.sketch = leg && { leg, kind, end };
    const bill = measureBuild(test, edited());
    showSurvey(test, bill, !!leg, issue);
    if (leg && found && !issue) forecastStop(found, test, bill, token);
    map.render();
  };
  clearTimeout(reviewTimer);
  function read() {
    reviewTimer = null;
    if (token !== inspecting) return;
    if (!end) return finish(null);
    if (d.mode < 2) {
      const target = roads.snap(end, found ? 0 : 180, s.owned, !!found);
      if (target < 0) {
        ui.sketch = null;
        return finish(null);
      }
      const stops = [
        start,
        ...(end === d.via.at(-1) ? d.via.slice(0, -1) : d.via),
        roads.point(target),
      ];
      const parts = [];
      const next = (i) =>
        route(
          roads.snap(stops[i - 1], 0),
          roads.snap(stops[i], 0),
          s.owned,
          (part) => {
            if (token !== inspecting) return;
            if (!part) return finish(null);
            parts.push(part);
            if (i + 1 < stops.length) return next(i + 1);
            finish(
              joined(parts),
              "road",
              false,
              parts.reduce((n, p) => n + (p.highway || 0), 0),
            );
          },
          "previewStreet",
        );
      return next(1);
    }
    if (found && !d.via.length) {
      const shared = onTrack(start, end);
      if (shared) return finish(shared.leg, shared.kind, true, 0, shared.height);
      if (d.auto !== false) {
        return botTrack(d.mode, [start, end], (t) => {
          if (token !== inspecting) return;
          const { w } = chooseStretch(t);
          if (w) finish(w.leg, w.kind, true);
          else {
            $("surveyCurve").textContent = "No available alignment";
            ui.sketch = null;
          }
        });
      }
    }
    const tail = found ? railTail(d.via.at(-1) || start, end) : [];
    const via = found
      ? [...d.via, ...(tail.length ? tail : corridorTail(start, end))]
      : end === d.via.at(-1)
        ? d.via.slice(0, -1)
        : d.via;
    finish(drawn(start, via, end), d.method);
  }
  // Coalesce to the newest pointer. Do not wait for movement to stop.
  const delay = Math.max(0, (ui.nextInspection || 0) - performance.now());
  reviewTimer = setTimeout(() => {
    ui.nextInspection = performance.now() + 70;
    read();
  }, delay);
}
function chooseStretch(t) {
  const ways = (t?.options?.[0] || []).filter(
    (w) => !w.buy.length && rampOk(d.legs.at(-1), d.kinds.at(-1), w.leg, w.kind, d.mode),
  );
  return { ways, w: pick(ways, (w) => stripCost(w.leg, w.kind, d.mode)) };
}
$("profileSwitch").onclick = () => {
  ui.showProfile = !ui.showProfile;
  $("profileSwitch").setAttribute("aria-expanded", String(ui.showProfile));
  panel();
  map.render();
};
const sectionGraph = $("sectionGraph");
sectionGraph.onpointerdown = (e) => {
  const i = Number(e.target.dataset.leg);
  if (!Number.isInteger(i) || i >= d.legs.length) return;
  const scale = (profileScale * sectionGraph.getBoundingClientRect().height) / 104;
  elevDrag = { i, y: e.clientY, scale, height: heightAt(d, i) };
  sectionGraph.setPointerCapture(e.pointerId);
};
sectionGraph.onpointermove = (e) => {
  if (!elevDrag) return;
  const { i, y, scale, height } = elevDrag;
  setHeight(d, i, height + (y - e.clientY) / scale);
  ui.confirm = "";
  inspectMove(null);
};
sectionGraph.onlostpointercapture = () => {
  if (!elevDrag) return;
  elevDrag = null;
  save();
  panel();
  map.render();
};
function exportAlignment() {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(geoAlignment(d, mapArea))], { type: "application/geo+json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "right-of-way.geojson";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
// Only the moving stretch needs a new spatial query. Bend edits replace
// the leg array. A weak key lets discarded pointer previews be collected.
const appraisals = new WeakMap();
function routeImpact(plan) {
  const epoch = [plan.mode, plan.editing, cleared.size, s.month, s.lines.length].join();
  const hits = new Map();
  let land = 0;
  plan.legs.forEach((leg, i) => {
    if (kindAt(plan, i) === "deep") return;
    let entry = appraisals.get(leg);
    if (entry?.epoch !== epoch) {
      const path = curve(leg, plan.mode);
      entry = { epoch, value: impact(path, true, db, cleared, onStreet, onRailway) };
      appraisals.set(leg, entry);
    }
    land += entry.value.land * 1e6;
    for (const v of entry.value.hits) hits.set(v.id, v);
  });
  return appraise(hits, land);
}
// Neighbours' reaction to a route's new legs, cached by those legs.
let reacted = { key: "", value: null };
function reactionTo(d, built) {
  if (!data?.zones) return null;
  const fresh = (d.legs || [])
    .map((leg, i) => ({ leg, kind: d.mode < 2 ? "road" : kindAt(d, i), old: built.has(JSON.stringify(leg) + kindAt(d, i)) }))
    .filter((v) => !v.old);
  const key = d.mode + "|" + tune.cost + tune.prices + "|" + JSON.stringify(fresh);
  if (reacted.key === key) return reacted.value;
  const v = reaction(
    d.mode,
    fresh.map(({ leg, kind }) => ({ path: d.mode >= 2 ? curve(leg, d.mode) : leg, kind })),
    data.zones,
    data.home,
  );
  // Mitigation follows Settings' build cost and price basis.
  v.cost *= tune.cost * (tune.prices === "us" ? 2 : 1);
  reacted = { key, value: v };
  return v;
}
function measureBuild(d,line) {
  const q = quote(d, s.owned),
    ready = d.points.length >= 2;
  // Every stretch but a deep tunnel buys out a 20 m strip (free along streets).
  const runs = ready ? grounded(d) : [];
  const surface = runs.length > 0;
  const path = runs.flatMap((r, i) => (i ? [null, ...r] : r));
  const pathKey = surface ? path.join(";") : "";
  const strip = surface ? pathKey + "|" + d.mode + "|" + d.editing + "|" + cleared.size + "|" + s.month + "|" + s.lines.length : "";
  // The buyout review only changes when the route, clearances or station
  // premiums change.
  if (strip !== reviewed) {
    reviewed = strip;
    liftSkip = line;
    reviewCache = surface ? routeImpact(d) : null;
    liftSkip = null;
  }
  const review = surface ? reviewCache : null;
  const before = line ? quote(line, s.owned) : null;
  const share = sharedTrack(d, line);
  // Track moved to a new alignment is built again, even when no longer;
  // track another line already runs on is there.
  const shifted = line && d.mode >= 2 ? share.off : 0;
  const works = line
    ? Math.max(editCost(before, q) - share.saved, shifted * q.rate, 0)
    : Math.max(0, q.cost - share.saved);
  const reserved = surface && !line && s.alternatives?.find(v=>v.option && v.pathKey===pathKey);
  // A reserved corridor's land is already owned: none of it is bought again,
  // whatever it is worth now. The price was locked when it was reserved.
  const credit = reserved && review ? review.land * 1.1 : 0;
  // Bridges and tunnels where new track crosses water (water.mjs).
  const old = new Set((line?.legs || []).map((v, i) => JSON.stringify(v) + kindAt(line, i))),
    wet = ready
      ? (d.legs || []).reduce(
          (a, leg, i) => (old.has(JSON.stringify(leg) + kindAt(d, i)) ? a : a + waterCost([curve(leg, d.mode)], d.mode, kindAt(d, i), wetAt)),
          0,
        )
      : 0;
  // New track or stops are built before they carry riders; an edit that only
  // drops stops takes effect at once.
  const adds =
    !line ||
    q.km - share.borrowed > before.km + 0.005 ||
    shifted > 0.01 ||
    d.points.some((p) => !line.points.some((v) => distance(v, p) < 1));
  const newKm = line
    ? Math.max(0, q.km - before.km - share.borrowed, shifted)
    : Math.max(0, q.km - share.borrowed);
  // In the sandbox, Instant build skips construction time.
  const instant = sandbox && s.instant;
  // Tunnels and viaducts take longer; only new legs count.
  const built = new Set(
    (line ? [line, ...others()] : s.lines).flatMap((l) =>
      (l.legs || []).map((v, i) => JSON.stringify(v) + kindAt(l, i)),
    ),
  );
  const slow = pace(d, (i) => !built.has(JSON.stringify(d.legs[i]) + kindAt(d, i)));
  // Realistic: neighbours of new above-ground track push back (reactions.mjs).
  const react = ready && adds && !instant && has("reactions") ? reactionTo(d, built) : null;
  const sum = works + wet + (review ? review.cost + review.clear - credit : 0) + (react?.cost || 0);
  const months = adds && !instant ? buildMonths(d.mode, slow, newKm) + (react?.months || 0) : 0;
  return { q, ready, runs, surface, pathKey, review, before, share, shifted, works, reserved, credit, wet, sum, adds, newKm, instant, slow, months, react };
}
function build() {
  const line = edited();
  if (!line) d.color = nextColor(s.lines);
  ui.hovered=null;
  $("gain").hidden=true;
  const bill=measureBuild(d,line);
  const { q, ready, runs, surface, pathKey, review, before, share, shifted, works, reserved, credit, wet, sum, adds, newKm, instant, slow, months, react }=bill;
  ui.review=review;
  showSurvey(d,bill);
  if (d.via.length) inspectMove(d.via.at(-1));
  const plan = ready
    ? [d.points.flat().join(), d.mode, d.kinds.join(), sum.toFixed(3)].join("|")
    : "";
  if (ui.confirm !== plan) ui.confirm = "";
  const confirming = ready && adds && !instant && ui.confirm === plan;
  const drafted = s.stations.filter(planned).length;
  $("panel").innerHTML =
    "<h2>" +
    (line
      ? '<span style="color:' + ink(line) + '">●</span> Edit ' + lineName(line)
      : "Build a line") +
    '</h2><div class="pair steps">' +
    button(
      "place",
      "1 · Plan stations",
      ui.placing && !ui.erasing ? "active" : "",
    ) +
    button(
      "connect",
      "2 · Connect",
      !ui.placing && !ui.erasing ? "active" : "",
    ) +
    button("erase", icon(bin), ui.erasing ? "active" : "") +
    (line ? button("follow", icon(merge), ui.sharing ? "active" : "") : "") +
    "</div>" +
    '<div class="hint">' +
    (ui.sharing
      ? ui.sharing.from
        ? "Now tap a stop further along " +
          ui.sharing.lines
            .map((id) => s.lines.find((l) => l.id === id))
            .filter(Boolean)
            .map(lineName)
            .join(" or ") +
          ". " + lineName(line) + " runs on its track and stations between the two."
        : "Tap a stop on another line where " + lineName(line) + " should join its track."
      : ui.erasing
      ? "Tap a station to delete it. Lines skip it; no refund."
      : ui.placing
        ? (routed()
            ? "Tap near a street to plan a station on the road."
            : "Tap on land to plan a rail station.") +
          " Switch to Connect when ready."
        : line
          ? "Tap a station to add it where it fits best. Tap a stop on the line to remove it." +
            (d.mode >= 2
              ? " Drag the track or a bend to reshape it; tap a bend to remove it. Tap the map first to bend an extension from the last stop."
              : "")
          : routed()
            ? "Tap stations in travel order. Tap a street between them to steer the route."
            : "Tap a station, tap the map to bend the track around buildings or along a rail corridor, then tap the next station. Drag bends to ease tight curves.") +
    "</div>" +
    (line
      ? row(
          "Service",
          modes[d.mode][0],
        )
      : '<div class="modes">' +
        modes
          .map(([name], i) =>
            button("mode" + i, name, d.mode === i ? "active" : ""),
          )
          .join("") +
        "</div>") +
    (d.mode < 2 && has("detail") ?
      '<div class="busRoute"><label for="busPolicy">Road routing</label><select id="busPolicy">'+
      ["fastest","local","express","manual"].map(k=>'<option value="'+k+'" '+((d.policy||"fastest")===k?'selected':'')+'>'+k[0].toUpperCase()+k.slice(1)+'</option>').join("")+
      '</select></div><small>'+(d.policy==="manual"?"Tap roads to set waypoints between stops.":"Highways and ramps allowed · stops on streets")+'</small>'+
      (ready?row("Highway travel",q.highway.toFixed(1)+" km · "+Math.round(q.times.at(-1))+" min total"):"")
      :"")+
    (d.mode >= 2 && has("detail")
      ? '<small>Stretch</small><div class="pair methods">' +
        button("autoWay", "Auto <small>cheapest</small>", d.auto !== false ? "active" : "") +
        Object.entries(methods)
          .map(([k, v]) =>
            button(
              k,
              v + " <small>" + level(k) + "</small>",
              d.auto === false && d.method === k ? "active" : "",
            ),
          )
          .join("") +
        "</div>"
      : "") +
    (sandbox
      ? '<div class="row instant"><span>' +
        icon(clock) +
        "Build time</span>" +
        button(
          "instant",
          s.instant ? "Instant" : "Real",
          s.instant ? "active" : "",
        ) +
        "</div>"
      : "") +
    (has("detail") ? row("Guideway / km", money(q.rate)) +
    row("Platform / stop", money(q.station)) : "") +
    (q.levels.length && has("detail")
      ? row(
          '<span title="Tunnel portals and ramps where the track changes level">Portals · ' +
            q.levels.length +
            "</span>",
          money(q.portals),
        )
      : "") +
    (ui.placing || ui.erasing
      ? row(
          "Stations",
          num(s.stations.length - drafted) +
            (drafted ? " · " + num(drafted) + " planned" : ""),
        )
      : "") +
    fare(d, "ticket") +
    row("Connected · " + q.km.toFixed(2) + " km", d.points.length) +
    // Realistic: neighbours along new above-ground track object (reactions.mjs).
    (react?.people >= 50
      ? row(
          '<span title="Residents within earshot of the new track. Hearings delay the start; noise walls and screens are added to the cost. A deep tunnel avoids both.">' +
            icon(rider) +
            " Neighbours · " +
            short(react.people) +
            "</span>",
          (react.months ? "+" + span(react.months) : "") +
            (react.months && react.cost >= 0.05 ? " · " : "") +
            (react.cost >= 0.05 ? "+" + money(react.cost) : "") || "—",
        )
      : "") +
    (!has("detail") ? "" : (q.curves >= 0.05
      ? row("Curves", "+" + q.curves.toFixed(1) + " min")
      : "") +
    // What the hills add: earthworks, and viaduct or tunnel where the
    // ground is steeper than the trains climb (terrain.mjs).
    (q.earth >= 0.5
      ? row(
          '<span title="Fill, cuts, viaducts and tunnels where the ground is steeper than the trains climb">Ground</span>',
          "+" + money(q.earth) +
            (q.viaduct >= 0.1 ? " · " + q.viaduct.toFixed(1) + " km viaduct" : "") +
            (q.bored >= 0.1 ? " · " + q.bored.toFixed(1) + " km tunnel" : ""),
        )
      : "") +
    // Track on an old rail corridor you own: no rights or districts, cheaper
    // and quicker at surface. On one you don't own yet: a nudge to Expand.
    (q.old >= 0.05
      ? row(
          '<span title="Your old rail corridor: no rights or districts to buy, surface track 30% cheaper and quicker to build">Old rail · ' +
            q.old.toFixed(1) +
            " km</span>",
          "−" + money(q.saved),
        )
      : "") +
    (q.spare >= 0.05
      ? row(
          '<span title="Buy this old rail corridor in Expand: no rights or districts, surface track 30% cheaper">Old rail · ' +
            q.spare.toFixed(1) +
            " km</span>",
          "Expand",
        )
      : "") +
    (q.freight
      ? row(
          '<span title="Freight trains use your surface track on the corridor at night: a fee per km, and no trains after ' +
            clockText((serviceDay.start + serviceDay.hours - q.night) * 60) +
            '">Freight · ' +
            q.freight.toFixed(1) +
            " km</span>",
          "+" + money(q.freight * freight.fee) + "/mo",
        )
      : "")) +
    (ready
      ? // Riders once built up, network gain, profit a month, payback.
        '<div class="facts outlook"><span title="Weekday riders once they build up">' +
        icon(rider) +
        '<b id="pred">…</b></span><span id="gainRow" title="Riders gained across the network">…</span>' +
        '<span title="Profit a month once riders build up, other lines included">' +
        icon(coins) +
        '<b id="profit">…</b></span><span title="Years to pay back, from when you confirm">' +
        icon(clock) +
        '<b id="payback">…</b></span></div>' +
        (has("detail") ? '<div id="split" class="split">…</div>' : "") +
        (!has("detail") ? "" : (share.borrowed >= 0.05
          ? row("On other lines' track", share.borrowed.toFixed(1) + " km · already built")
          : "") +
        (line
          ? row("New track, platforms & fleet", money(works))
          : row("Track, platforms & fleet", money(Math.max(0, q.cost - q.rights * 2 - share.saved))) +
            (q.rights ? row("Corridor rights", money(q.rights * 2)) : "")) +
        // Prices follow high-wage Europe; the same work at US prices today.
        (works > 0 && q.cost > 0
          ? row(
              '<span title="Prices here follow the Nordic countries and Switzerland. This is the same work at today\'s US prices.">US today</span>',
              money(works * (q.us / q.cost)),
            )
          : "") +
        (review
          ? "<hr><small>20 m right of way</small>" + impactRows(review)
          : ""))
      : "") +
    (d.points.length
      ? '<div class="row">' +
        button(
          "undoStop",
          d.via.length ? "Undo bend" : line ? "Undo" : "Undo stop",
          "",
          !!line && !ui.edits.length && !d.via.length,
        ) +
        button("cancel", line ? "Stop editing" : "Clear route") +
        "</div>"
      : "") +
    (confirming
      ? // Confirm: what it costs, how long it takes and when it is ready.
        '<div id="confirmBox" class="confirm"><div class="facts"><span>' +
        money(sum) +
        "</span><span>" +
        icon(clock) +
        span(months) +
        "</span><span>" +
        icon(crane) +
        readyOn(s.month + months) +
        "</span></div>" +
        '<div class="pair">' +
        button("back", "Back") +
        button("open", "Confirm", "primary") +
        "</div></div>"
      : ready
        ? button(
            "open",
            (adds && !instant ? icon(crane) : "") +
              (line
                ? !adds
                  ? "Save changes"
                  : review?.hits.length
                    ? "Clear & build"
                    : "Build changes"
                : review?.hits.length
                  ? "Clear & build"
                  : "Build") +
              " · " +
              money(sum) +
              '<small id="openRides">… rides</small>',
            "primary",
          )
        : "") +
    (has("detail") ? '<p class="note">' +
    (line
      ? "New track and stops are paid when you confirm, built over months or years, then added to the line in Lines. Removed track is not refunded."
      : "Plan stations and track for free. Confirm to pay and start building; once it is built, put it on a line in Lines. Changing service resets the route but keeps stations.") +
    (d.mode >= 2
      ? " Construction can change at any station; going into a tunnel needs a portal."
      : "") +
    "</p>" : "");
  if ($("busPolicy")) $("busPolicy").onchange=e=>{
    d.policy=e.target.value; ui.confirm=""; save(); update();
  };
  if(d.mode>=2 && has("detail") && d.auto===false && d.method!=="surface"){
    const [lo, hi] = rangeOf[d.method];
    $("autoWay").parentElement.insertAdjacentHTML("afterend",
      '<label class="elevation">Next stretch <input type="range" id="elevation"><b id="heightValue"></b></label>');
    const slider = $("elevation");
    slider.min = lo;
    slider.max = hi;
    slider.value = d.nextHeight ?? levels[d.method];
    $("heightValue").textContent = signedHeight(slider.valueAsNumber);
    $("elevation").oninput=e=>{
      d.nextHeight=+e.target.value;
      $("heightValue").textContent=signedHeight(d.nextHeight);
    };
    $("elevation").onchange=()=>{save();update();};
  }
  if(ready && has("detail")){
    appendPanel('<button id="exportTrack">Export alignment · GeoJSON</button>');
    on("exportTrack",exportAlignment);
  }
  if(ready && !line && !viewing && has("detail")) appendPanel('<button id="saveStudy" disabled>Save comparison</button> <button id="compareStudy">Projects · '+(s.alternatives?.length||0)+'/3</button>');
  if($("compareStudy"))on("compareStudy",()=>office("Projects"));
  if (credit) appendPanel('<p>Reserved land already owned · '+money(credit)+' not charged</p>');
  if (ready && !line && d.mode>=2 && review?.land>0 && !reserved && !viewing && !sandbox && has("detail"))
    appendPanel('<button id="preserve">Reserve corridor · '+money(review.land*1.1)+'</button><p class="note">Buy the strip at today\'s price. Land near new stations gains value, so the price is locked. Buildings stay until construction. Exact route only. Releasing it sells the land at market value, less 5%.</p>');
  if ($("preserve")) $("preserve").disabled=true;
  if (ready && !instant && adds && runs.length && has("detail") && s.sites.some(v=>v.phase==="open" && !v.spaces))
    appendPanel('<p>Properties within 100 m of surface, elevated or cut-and-cover works lose 10% of rent during construction.</p>');
  const estimate = (r, plan) => {
    shift(r);
    map.render();
    if (!r || !$("pred")) return;
    const t = r.stats.at(-1),
      o = judge(r, plan, sum, months);
    $("gainRow").textContent = gain(r);
    if (o) {
      const study = () => ({
        line: structuredClone(plan), km:q.km, cost:sum, months,
        hits: review?.hits.length || 0, month:s.month, riders:o.riders,
        profit:o.profit, payback:o.payback, gain:r.settled-now().settled,
      });
      if($("saveStudy")){
        $("saveStudy").disabled=false;
        $("saveStudy").onclick=()=>{
          const plans=s.alternatives||=[];
          if(plans.length>=3){notify("Remove a project to save another.");return office("Projects");}
          plans.push(study());
          save();panel();office("Projects");
        };
      }
      if ($("preserve")) $("preserve").disabled=false;
      if ($("preserve")) $("preserve").onclick=()=>{
        if (grounded(plan).some(v=>crossesSite(v,"surface"))) return notify("A project is already on the alignment.");
        const option=review.land*1.1;
        if ((s.alternatives?.length||0)>=3) return notify("Remove a study first.");
        if (!confirm("Reserve this alignment for "+money(option)+"? Removing it from Projects forfeits the payment.")) return;
        pay(option,()=>{
          (s.alternatives ||= []).push({...study(),option,pathKey});
        });
      };
      $("pred").textContent = num(o.riders);
      $("profit").textContent = profitText(o);
      $("profit").parentNode.classList.toggle("neg", o.profit < 0);
      $("payback").textContent = paybackText(o, sum);
      if ($("split")) $("split").textContent =
        "Opens " +
        num(o.riders * ramp(0)) +
        " · fares " +
        money(o.fares) +
        " + grants " +
        money(o.grant) +
        " − " +
        o.vehicles +
        " vehicles " +
        money(o.costs) +
        " a month";
    }
    if ($("openRides"))
      $("openRides").textContent = growth(t.rides) + " rides";
  };
  forecastDraft(null, estimate);
  function update() {
    panel();
    map.render();
  }
  $("erase").title = $("erase").ariaLabel = "Delete stations";
  if (sandbox) {
    $("instant").title = s.instant
      ? "Lines open as soon as you build them"
      : "Lines take real construction time";
    on("instant", () => {
      s.instant = !s.instant;
      ui.confirm = "";
      save();
      update();
    });
  }
  on("place", () => {
    ui.placing = true;
    ui.erasing = false;
    ui.sharing = null;
    update();
  });
  on("connect", () => {
    ui.placing = ui.erasing = false;
    ui.sharing = null;
    update();
  });
  on("erase", () => {
    ui.erasing = !ui.erasing;
    ui.sharing = null;
    update();
  });
  if (line) {
    $("follow").title = $("follow").ariaLabel = "Share another line's track";
    on("follow", () => {
      ui.sharing = ui.sharing ? null : {};
      ui.placing = ui.erasing = false;
      update();
    });
  }
  if (!line)
    modes.forEach((m, i) =>
      on("mode" + i, () => {
        if (i === d.mode) return;
        resetRoute();
        d.mode = i;
        d.fare = fares[i];
        update();
      }),
    );
  // Construction applies to the next stretch drawn; the route stays.
  // Simple has no stretch buttons (modes.mjs), so there is nothing to wire.
  if (d.mode >= 2 && has("detail")) {
    on("autoWay", () => {
      d.auto = true;
      delete d.nextHeight;
      save();
      update();
    });
    // A method by hand: next stretches use it, and the stretch Auto just drew
    // is rebuilt that way (its route for that method, or straight).
    for (const k of Object.keys(methods))
      on(k, () => {
        if (k === d.method && d.auto === false) return;
        d.auto = false;
        d.method = k;
        delete d.nextHeight;
        ui.confirm = "";
        const last = ui.lastWays;
        if (last && d.legs.at(-1) === last.leg) {
          const a = last.leg[0],
            b = last.leg.at(-1),
            w = pick(last.ways.filter((v) => v.kind === k)),
            leg = w ? w.leg : [a, b];
          if (crossesSite(curve(leg, d.mode), k)) conflict("Track conflicts with a project. Bend around it.");
          else if (blocked([curve(leg, d.mode)], d.mode, k)) notify(why(blocked([curve(leg, d.mode)], d.mode, k), d.mode));
          else {
            d.legs[d.legs.length - 1] = leg;
            d.kinds[d.kinds.length - 1] = k;
            ui.lastWays = { leg, ways: last.ways };
          }
        }
        save();
        update();
      });
  }
  $("ticket").oninput = () => {
    const n = $("ticket").valueAsNumber;
    if (Number.isFinite(n) && n >= 0 && n <= 250) {
      d.fare = Math.round(n * 100) / 100;
      if (ready) forecastDraft(null, estimate);
    }
  };
  $("ticket").onchange = () => readFare("ticket", d);
  if (d.points.length) {
    on("undoStop", () => {
      if (d.via.length) {
        d.via.pop();
        while (d.via.at(-1)?.length > 2) d.via.pop();
      }
      else if (line) Object.assign(d, ui.edits.pop());
      // A dragged bend since the last stop was added.
      else if (ui.edits.at(-1)?.points.length === d.points.length)
        Object.assign(d, ui.edits.pop());
      else {
        d.points.pop();
        d.legs.pop();
        d.kinds.pop();
      }
      save();
      update();
    });
    on("cancel", () => {
      if (line) ui.tab = 1;
      resetRoute();
      save();
      update();
    });
  }
  if (confirming)
    on("back", () => {
      ui.confirm = "";
      update();
    });
  if (ready)
    on("open", () => {
      if (!readFare("ticket", d)) return;
      if(q.steep.length && (!line || JSON.stringify(q.steep)!==JSON.stringify(before.steep))) return notify("Not enough room for the ramp. Move the station or adjust height.");
      const wide = (d.legs || []).map((leg, i) => blocked([curve(leg, d.mode)], d.mode, kindAt(d, i))).find((r) => r?.[0] === "water");
      if (wide) return notify(why(wide, d.mode));
      if (review && grounded(d).some((t) => crossesSite(t, "surface")))
        return conflict("Track now crosses a development. Change the alignment.");
      if (
        review &&
        review.hits.some((v) =>
          s.sites.some((l) => l.phase === "owned" && overlaps(l.ring, v.ring)),
        )
      )
        return notify("Clear your purchased site first.");
      // First tap shows the cost, build time and finish date to confirm.
      if (adds && !instant && !confirming) {
        const short = shortfall(sum);
        if (short) return notify(short);
        ui.confirm = plan;
        sound.play("place");
        return update();
      }
      if (
        review?.hits.length &&
        !confirm(
          "Acquire the corridor and permanently demolish " +
            num(review.hits.length) +
            " buildings for this line? Total " +
            money(sum),
        )
      )
        return;
      pay(sum, () => {
        if (reserved) {delete reserved.option;delete reserved.pathKey;}
        if (review) demolish(review.hits, track(d));
        if (line) line.fare = d.fare;
        if (!adds) {
          delete line.kept;
          Object.assign(line, {
            design: d.design, policy:d.policy,
            points: d.points,
            legs: d.legs,
            kinds: d.kinds.slice(),
            cost: (line.cost || 0) + sum,
          });
          tidy(line);
          notify(lineName(line) + " updated");
          sound.play("update");
        } else {
          const w = startWork(s, {
            design: d.design, policy:d.policy,
            points: d.points,
            legs: d.legs,
            kinds: d.kinds,
            mode: d.mode,
            method: d.method,
            fare: d.fare,
            line: line ? line.id : null,
            cost: sum,
            km: newKm,
            slow,
            extra: react?.months || 0,
          });
          if (!instant && d.mode>=2 && runs.length) {
            // Construction next to an occupied property temporarily obstructs access.
            const affected = s.sites.filter(v=>v.phase==="open" && v.ring && !v.spaces && runs.some(run=>run.some((p,i)=>i && band(run[i-1],p,v.ring,100))));
            w.disrupted=affected.length;
            for(const v of affected)v.obstructedUntil=Math.max(w.done,v.obstructedUntil||0);
          }
          if (instant) {
            // Sandbox: built at once and put on its line straight away.
            w.done = s.month;
            advanceWorks(s);
            const l = assign(s, w, w.line);
            notify(lineName(l) + " · " + num(l.points.length) + " stops");
            sound.play(w.line == null ? "open" : "update");
            worksBadge();
          } else {
            notify(
              "Construction started · ready " +
                readyOn(w.done) +
                (speed ? "" : " · press play"),
            );
            sound.play("dig");
            drilling();
          }
        }
        resetRoute();
        ui.tab = instant || has("autoOpen") ? 0 : 1;
        pop($("cash").parentNode);
      });
    });
}
// The day clock beside the date: the map's time of day, amber at rush hour.
let dialAt = null;
function dial() {
  const el = $("hour");
  if (!el || !sync?.clock) return;
  const { h, minutes } = hourOf(sync.clock()),
    step = Math.floor(minutes / 10);
  if (step === dialAt) return;
  dialAt = step;
  const hand = (turn, r) =>
    "M12 12L" +
    (12 + r * Math.sin(turn * 2 * Math.PI)).toFixed(1) +
    " " +
    (12 - r * Math.cos(turn * 2 * Math.PI)).toFixed(1);
  const busy = rushHours[h],
    text = clockText(minutes);
  el.classList.toggle("rush", busy);
  el.title = text + (busy ? " · rush hour" : "");
  el.innerHTML =
    icon(
      "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18" +
        hand((minutes % 720) / 720, 4.5) +
        hand((minutes % 60) / 60, 6.5),
    ) +
    "<span>" +
    text +
    "</span>";
}
// Hyperspeed: the next month once the last forecast is back. A jump (10 or
// 50 years) ends at its month, or early when the treasury goes below zero.
let hyperOn = false;
// Weighing a plan runs in steps between frames; if a step ever fails the plan
// is dropped after two minutes, so hyperspeed never waits on it for good.
function unstick() {
  if (!bot.busy) return void (bot.busyAt = null);
  bot.busyAt ??= performance.now();
  if (performance.now() - bot.busyAt > 120000) (bot.busy = false), (bot.busyAt = null), (bot.waitFrom = null);
}
function hyper() {
  if (hyperOn) return;
  hyperOn = true;
  const step = () => {
    if (speed !== 3) return (hyperOn = false);
    // While the computer weighs a plan, at most 2 months pass, so it still
    // builds at hyperspeed rather than watching decades go by.
    unstick();
    if (bot.busy) bot.waitFrom ??= s.month;
    else bot.waitFrom = null;
    // Weighing lots for blocks holds back one month at most.
    const thinking = bot.busy && s.month - bot.waitFrom >= (bot.busyBy === "dev" ? 1 : 2);
    if (!pending && !thinking) {
      if (bot.until && (s.month >= bot.until || s.cash < 0)) {
        notify(s.cash < 0 ? "Out of money · stopped" : "Jump done · " + readyOn(s.month));
        bot.until = 0;
        hyperOn = false;
        return play(2);
      }
      const t0 = performance.now();
      month();
      spike("month", t0);
    }
    setTimeout(step, 16);
  };
  step();
}
// What the computer has done over time (watch): rides, treasury and jobs in
// 45 minutes, every 3 months, for the timelapse chart in the thinking panel.
function lapse() {
  const r = seen();
  if (!r || s.month % 3) return;
  s.timeline ||= [];
  s.timeline.push([s.month, Math.round(r.rides || 0), Math.round(s.cash), bot.aims?.access ?? null]);
  if (s.timeline.length > 1200) s.timeline.splice(0, s.timeline.length - 1200);
}
// A small line for one series of the timeline, as inline SVG.
function spark(k) {
  const v = (s.timeline || []).map((e) => e[k]).filter((x) => x != null);
  if (v.length < 2) return "";
  const lo = Math.min(...v),
    hi = Math.max(...v),
    pts = v.map((x, i) => ((i / (v.length - 1)) * 100).toFixed(1) + "," + (22 - ((x - lo) / (hi - lo || 1)) * 20).toFixed(1));
  return '<svg viewBox="0 0 100 24" preserveAspectRatio="none"><polyline points="' + pts.join(" ") + '"/></svg>';
}
// Seconds into the current month, for smooth construction progress.
let elapsed = 0,
  tickAt = 0;
function monthPart() {
  if (!speed) return Math.min(0.999, elapsed / 5);
  const run = Math.max(0, Math.min(1, (performance.now() - tickAt) / 1000));
  return Math.min(0.999, (elapsed + run) / (speed === 1 ? 5 : 1));
}
ui.part = monthPart;
const monthsLeft = (w) =>
  span(Math.max(1, w.done - s.month)) + " · " + readyOn(w.done);
// Construction under way, and finished track and stations waiting for a line.
function worksPanel() {
  if (!s.works.length) return "";
  let first = true;
  return (
    '<div class="works">' +
    s.works
      .map((w) => {
        const l =
          w.line != null ? s.lines.find((v) => v.id === w.line) : null;
        const head =
          '<div class="what">' +
          icon(crane) +
          "<b>" +
          (l
            ? '<span style="color:' + ink(l) + '">●</span> ' + lineName(l)
            : modes[w.mode][0]) +
          '</b><span class="meta">' +
          num(w.points.length) +
          " stops · " +
          (w.km || 0).toFixed(1) +
          " km</span>" +
          button("find" + w.id, icon(pin), "find") +
          "</div>";
        if (!w.ready) {
          const k = progress(w, s.month, monthPart());
          return (
            '<div class="work" data-work="' +
            w.id +
            '">' +
            head +
            '<div class="meter"><i style="width:' +
            (100 * k).toFixed(1) +
            '%"></i></div><small class="left">' +
            monthsLeft(w) +
            "</small>"+(w.disrupted?"<p>"+w.disrupted+" properties · 10% temporary rent loss</p>":"")+"</div>"
          );
        }
        const options = targets(s, w)
          .map((t, j) => {
            const target = t == null ? null : s.lines.find((v) => v.id === t);
            const id = first && !j ? "use" : "use" + w.id + "-" + j;
            return button(
              id,
              target
                ? (w.line === t ? "Add to " : "Extend ") +
                    '<span style="color:' +
                    ink(target) +
                    '">●</span> ' +
                    lineName(target)
                  : '<span style="color:' +
                    nextColor(s.lines) +
                    '">●</span> New line',
              j ? "" : "primary",
            );
          })
          .join("");
        first = false;
        return (
          '<div class="work ready" data-work="' +
          w.id +
          '">' +
          head +
          '<div class="assign">' +
          options +
          "</div></div>"
        );
      })
      .join("") +
    "</div>"
  );
}
function worksWire() {
  let first = true;
  for (const w of s.works) {
    on("find" + w.id, () => map.focus(w.points));
    $("find" + w.id).title = $("find" + w.id).ariaLabel = "Locate";
    if (!w.ready) continue;
    targets(s, w).forEach((t, j) => {
      const id = first && !j ? "use" : "use" + w.id + "-" + j;
      on(id, () => {
        const l = assign(s, w, t);
        if (!l) return notify("That line has changed · pick again");
        if (t == null) {
          notify(lineName(l) + " open · " + num(l.points.length) + " stops");
          sound.play("open");
        } else {
          notify(lineName(l) + " · " + num(l.points.length) + " stops");
          sound.play("update");
        }
        worksBadge();
        refresh();
        coachUpdate();
      });
    });
    first = false;
  }
}
// Progress bars move each month without rebuilding the panel.
function worksTick() {
  if (ui.tab !== 1 || collapsed) return;
  for (const w of s.works) {
    const el = document.querySelector('[data-work="' + w.id + '"]');
    if (!el || w.ready) continue;
    el.querySelector(".meter i").style.width =
      (100 * progress(w, s.month, 0)).toFixed(1) + "%";
    el.querySelector(".left").textContent = monthsLeft(w);
  }
}
// A dot on the Lines tab while finished work waits for a line.
function worksBadge() {
  const n = s.works.filter((w) => w.ready).length;
  $("tab1")?.classList.toggle("badge", n > 0);
  if ($("tab1")) $("tab1").dataset.count = n || "";
}
// Late goals: big projects for a star each, no money.
function lateList(r) {
  if (!lateOpen(s)) return "";
  const got = s.late || [];
  return (
    '<div class="late" title="Late goals · a star each, no grant">' +
    lateGoals
      .map((v) => {
        const done = got.includes(v.id),
          p = !done && v.progress ? v.progress(s, r) : "";
        return (
          '<div class="' +
          (done ? "got" : "") +
          '"><b>' +
          (done ? "★" : "☆") +
          "</b><span>" +
          v.text +
          "</span>" +
          (p ? "<em>" + p + "</em>" : "") +
          "</div>"
        );
      })
      .join("") +
    "</div>"
  );
}
function network() {
  const r = now(),
    // Lines past their years like new, and what renewing them all costs.
    worn = sandbox
      ? []
      : s.lines
          .map((l, i) => [l, lineCondition(l, s.month), renewCost(l, r.stats[i], s.month)])
          .filter(([, c]) => c < 1),
    renewAll = worn.reduce((a, v) => a + v[2], 0);
  $("panel").innerHTML =
    "<h2>" +
    (viewing ? "Shared network" : "My network") +
    (s.lines.length
      ? '<span class="tools">' +
        saveButton("png", icon(pictureIcon) + '<span class="wide">Picture</span>', "Save a picture") +
        saveButton("gif", "GIF", "Save a GIF of the trains running") +
        button("share", icon(shareIcon) + "<span>Share</span>", "share") +
        "</span>"
      : "") +
    "</h2>" +
    row(icon(car) + " Cars off the road", num(r.cars)) +
    (sandbox
      ? ""
      : '<div class="ladder" title="Weekday ride milestones and their grants">' +
    milestones
      .map(
        ([n, reward]) =>
          '<span class="' +
          ((s.reached || []).includes(n)
            ? "got"
            : nextMilestone(s)?.[0] === n
              ? "next"
              : "") +
          '"><b>' +
          short(n) +
          "</b>" +
          (reward ? cash(reward) : "★") +
          (!(s.reached || []).includes(n) && held([n, reward], r)
            ? '<i class="gate">' +
              icon(lock) +
              Math.round(rules.recovery * 100) +
              "% fares</i>"
            : "") +
          "</span>",
      )
      .join("") +
    "</div>") +
    lateList(r) +
    worksPanel() +
    (worn.length > 1
      ? button("renewAll", "Renew " + worn.length + " lines · " + money(renewAll))
      : "") +
    (s.lines.length || s.works.length
      ? ""
      : "<p>Start a line in Build. Change fares here once it opens.</p>") +
    s.lines
      .map((l, i) => {
        const t = r.stats[i];
        return (
          '<hr><h3><span style="color:' +
          ink(l) +
          '">●</span> ' +
          lineName(l) +
          " · " +
          t.km.toFixed(1) +
          " km</h3>" +
          (l.mode >= 2 ? alignment(l) : "") +
          fare(l, "fare" + i) +
          row("Potential commuters", num(t.market)) +
          row(
            "Weekday rides",
            adopted(t) > t.rides
              ? num(t.rides) +
                  ' <span class="grow" title="Riders still building up">↗ ' +
                  num(adopted(t)) +
                  "</span>"
              : num(t.rides),
          ) +
          (t.transfers ? row("Changing lines", num(t.transfers)) : "") +
          row(
            icon(vehicle) + " Vehicles",
            '<span title="Every ' +
              Math.round(t.every * 10) / 10 +
              " minutes. Vehicles are added when they fill up and dropped when they run near empty at a loss.\">" +
              num(t.fleet) +
              (t.fleet > standardFleet(l.mode, t.cycle)
                ? ' <span class="pos" title="More than standard service">▲</span>'
                : t.fleet < standardFleet(l.mode, t.cycle)
                  ? ' <span class="neg" title="Less than standard service">▼</span>'
                  : "") +
              " · " +
              Math.round(t.every * 10) / 10 +
              " min · " +
              money(t.expense) +
              "/mo</span>",
          ) +
          // Realistic: a timetable per line, or Auto to follow demand.
          (has("timetables") && !viewing
            ? '<div class="row tt"><span>' +
              icon(clock) +
              "</span><b>" +
              button("ttFast" + i, "−", "", every(l) <= choices(l)[0]) +
              "<em>" +
              +every(l).toFixed(1) +
              " min</em>" +
              button("ttSlow" + i, "+", "", every(l) >= choices(l).at(-1)) +
              button("ttAuto" + i, "Auto", l.kept ? "" : "active") +
              "</b></div>"
            : "") +
          rushRows(t) +
          freightRow(l, t, i) +
          row(
            "Fares cover",
            num((t.recovery || 0) * 100) +
              "% · grant $" +
              (t.rides ? (t.grant * 1e6) / (t.rides * 22) : 0).toFixed(2) +
              "/ride",
          ) +
          (t.condition < 1
            ? row(
                "Condition",
                '<span class="' +
                  (t.condition < 0.8 ? "neg" : "") +
                  '" title="Like new for ' +
                  renewal.life[l.mode] +
                  ' years, then running costs rise and trips slow until renewed">' +
                  num(t.condition * 100) +
                  "%</span>",
              )
            : "") +
          (t.intercity ? row("Intercity trips", num(t.intercity)) : "") +
          (t.air ? row("✈ Air passengers", num(t.air)) : "") +
          '<div class="row">' +
          button("show" + i, "Locate") +
          button(
            "edit" + i,
            workOn(s, l.id)
              ? icon(crane) + "Building"
              : d.editing === l.id
                ? "Editing"
                : "Edit",
            "",
            !!workOn(s, l.id),
          ) +
          button("close" + i, "Retire") +
          (t.condition < 1
            ? button("renew" + i, "Renew · " + money(renewCost(l, t, s.month)))
            : "") +
          "</div>"
        );
      })
      .join("");
  worksWire();
  if (s.lines.length) {
    on("share", shareNetwork);
    on("gif", () => saveMap("gif"));
    on("png", () => saveMap("png"));
  }
  if (worn.length > 1)
    on("renewAll", () =>
      pay(renewAll, () => {
        for (const [l] of worn) renew(l, s.month);
        notify("Renewed " + worn.length + " lines · " + money(renewAll));
        sound.play("built");
      }),
    );
  s.lines.forEach((l, i) => {
    $("fare" + i).onchange = () => {
      if (readFare("fare" + i, l)) refresh();
    };
    on("show" + i, () => map.focus(l.points));
    on("edit" + i, () => editLine(l));
    if ($("ttFast" + i)) {
      const set = (m) => {
        holdAt(l, m);
        refresh();
      };
      on("ttFast" + i, () => set(step(l, -1)));
      on("ttSlow" + i, () => set(step(l, 1)));
      on("ttAuto" + i, () => set(l.kept ? null : every(l)));
    }
    if (r.stats[i].condition < 1)
      on("renew" + i, () => {
        const cost = renewCost(l, r.stats[i], s.month);
        pay(cost, () => {
          renew(l, s.month);
          notify(lineName(l) + " renewed · " + money(cost));
          sound.play("built");
        });
      });
    if ($("freight" + i))
      on("freight" + i, () => {
        if (l.nofreight) delete l.nofreight;
        else l.nofreight = true;
        refresh();
      });
    on("close" + i, () => {
      if (confirm("Retire " + lineName(l) + " permanently? No refund.")) {
        saves?.guard();
        if (d.editing === l.id) resetRoute();
        s.lines.splice(i, 1);
        refresh();
      }
    });
  });
}
const districts = {};
function district(k) {
  if (districts[k]) return districts[k];
  let h = 0,
    w = 0;
  data.zones.forEach((p, i) => {
    if (tile(p) === k) {
      h += data.home[i];
      w += data.work[i];
    }
  });
  return (districts[k] = { h, w, cost: districtPrice(k, h + w) });
}
function appendPanel(markup) {
  $("panel").insertAdjacentHTML("beforeend", markup);
}
// Districts that can still be bought: inside the study area and not yet owned.
const buyable = (k) =>
  !s.owned.includes(k) &&
  inside(k.split(",").map((v) => v * 4000 + 2000));
// Tiles covered by the dragged rectangle, or none.
function boxed(box = ui.box) {
  if (!box) return [];
  const out = [];
  for (let x = Math.min(box[0], box[2]); x <= Math.max(box[0], box[2]); x++)
    for (let y = Math.min(box[1], box[3]); y <= Math.max(box[1], box[3]); y++)
      if (buyable(x + "," + y)) out.push(x + "," + y);
  return out;
}
// The picks the map and checkout show: during a drag, the rectangle is added
// (or, when it started on a picked tile, taken away) as a preview.
function shownPicks() {
  const out = new Set([...ui.picks].filter(buyable));
  for (const k of boxed()) ui.box[4] ? out.add(k) : out.delete(k);
  return out;
}
ui.shown = shownPicks;
ui.price = (k) => district(k).cost;
const selectIcon = "M4 4h4M4 4v4M20 4h-4M20 4v4M4 20h4M4 20v-4M20 20h-4M20 20v-4M9 12h6M12 9v6";
// Old rail corridors picked in Expand that you don't own yet.
const railPicks = () =>
  [...ui.lines].map(byId).filter((c) => c && !owns(c));
ui.railPicks = railPicks;
function expand() {
  const picks = [...shownPicks()],
    rails = railPicks(),
    mine = corridors.filter(owns).length;
  let cost = 0,
    h = 0,
    w = 0;
  for (const k of picks) {
    const v = district(k);
    cost += v.cost;
    h += v.h;
    w += v.w;
  }
  // Free tiles (a new city's first 5) go to the dearest picks.
  const free = Math.min(s.free || 0, picks.length);
  cost -= picks
    .map((k) => district(k).cost)
    .sort((a, b) => b - a)
    .slice(0, free)
    .reduce((a, v) => a + v, 0);
  const railCost = rails.reduce((a, c) => a + priceOf(c), 0),
    count = picks.length + rails.length;
  $("panel").innerHTML =
    "<h2>Expand territory</h2>" +
    row("Owned districts", s.owned.length) +
    (s.free ? row("Free tiles", s.free) : "") +
    (corridors.length
      ? row(
          '<span title="Abandoned rail sections you can buy separately">' + icon(railIcon) + " Old rail</span>",
          mine + " / " + corridors.length,
        )
      : "") +
    '<div class="pair">' +
    button(
      "lasso",
      icon(selectIcon) + "<span>Drag to pick</span>",
      ui.lasso ? "active" : "",
    ) +
    button("unpick", "Clear", "", !count) +
    "</div>" +
    '<div class="hint">' +
    (ui.lasso
      ? "Drag across 4 × 4 km tiles to pick them. Drag from a picked tile to drop. Two fingers move the map."
      : "Tap tiles to pick or drop them. Turn on Drag to pick, or Shift-drag, for many at once.") +
    "</div>" +
    (count
      ? '<div id="basket">' +
        (picks.length
          ? row("Tiles", picks.length) +
            row("Resident workers", num(h)) +
            row("Jobs", num(w))
          : "") +
        rails
          .map((c) =>
            row(
              '<span class="corridor">' + icon(railIcon) + " " + esc(c.name) + "</span>",
              (c.km < 1 ? num(c.km * 1000) + " m" : c.km.toFixed(2) + " km") + " · " + money(priceOf(c)),
            ),
          )
          .join("") +
        button(
          "buy",
          "Buy " + count + " · " + (cost + railCost > 0 ? money(cost + railCost) : "Free"),
          "primary",
        ) +
        "</div>"
      : "") +
    '<div class="hint">Price: 1.5% of 2024 appraised land value, or $1M per 1,000 residents and jobs if more. Regional and high-speed lines can cross locked tiles with corridor rights; unlock both station areas.' +
    (corridors.length
      ? " Tap brown dashed rail to select sections up to 10 km. Tap again to remove. $" +
        corridorRate +
        "M/km: rail on it needs no rights or districts, and freight pays to use it at night."
      : "") +
    "</div>";
  on("lasso", () => {
    ui.lasso = !ui.lasso;
    panel();
  });
  on("unpick", () => {
    ui.picks.clear();
    ui.lines.clear();
    panel();
    map.render();
  });
  if (count) on("buy", () => checkout(picks, cost, rails, free));
}
function checkout(picks, cost, rails = [], free = 0) {
  if (!picks.length && !rails.length) return;
  const total = cost + rails.reduce((a, c) => a + priceOf(c), 0);
  const short = shortfall(total);
  if (short) return (sound.play("warn"), notify(short));
  spend(total);
  s.owned.push(...picks);
  if (free) s.free -= free;
  if (rails.length) {
    s.rails = [...(s.rails || []), ...rails.map((c) => c.id)];
    own();
  }
  ui.picks.clear();
  ui.lines.clear();
  sound.play("coin");
  const parts = [];
  if (picks.length)
    parts.push(picks.length === 1 ? "District" : picks.length + " districts");
  if (rails.length)
    parts.push(rails.length === 1 ? rails[0].name : rails.length + " rail sections");
  notify(parts.join(" + ") + " bought · " + money(total));
  refresh();
}
// What a reserved strip of land is worth today ($M, before sale costs).
function corridorValue(plan) {
  const path = grounded(plan).flatMap((r, i) => (i ? [null, ...r] : r));
  return path.length ? impact(path, true, db, cleared, onStreet, onRailway).land * 1.1 : 0;
}
const plan = { use: 3, stories: 5, coverage: 55, share: 70 };
function demolish(hits, ring) {
  for (const v of hits) cleared.add(v.id);
  s.removedFloor = (s.removedFloor||0) + hits.reduce((n,v)=>n+area(v.ring)*sqft*(v.height || (area(v.ring)*sqft>12000?2:1)),0);
  s.cleared = [...cleared];
  ui.animation = { hits, ring, time: performance.now() };
  ui.review = null;
  map.render();
}
// Develop: a tap on open land drops a square lot by the nearest street, ready
// to shape (lot.mjs). A tap on a site you have opens it.
function pickLot(p) {
  if (ui.drawing && ui.fill) return fillTap(p);
  if (!ui.drawing) {
    const found =
      s.sites.find((a) => a.ring && contains(a.ring, p)) ||
      s.sites.find((a) => distance(map.screen(a.p), map.screen(p)) < 12);
    if (found) return void (ui.site = found);
  }
  dropLot(p);
}
function dropLot(p) {
  if (ui.drawing && ui.ring.length) keepRing();
  else ui.ringBack = [];
  endFill();
  ui.site = null;
  ui.closeStreet = false;
  ui.drawing = true;
  ui.ring = blockLot(p) || lots.square(p, roads?.near(p, 150) || null);
  ui.dropAt = performance.now();
  sound.play("place");
  // Zoomed far out, the map comes in until the lot is big enough to shape.
  const xs = ui.ring.map((q) => map.screen(q)[0]),
    side = Math.max(...xs) - Math.min(...xs);
  if (side < 70) zoomTo(map.screen(centre(ui.ring)), 130 / Math.max(side, 1));
  lotUpdate();
}
function keepRing() {
  ui.ringBack.push(ui.ring);
  if (ui.ringBack.length > 40) ui.ringBack.shift();
}
function zoomTo(at, f) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches)
    return map.zoom(f, at);
  const t0 = performance.now();
  let done = 0;
  const step = (t) => {
    const k = Math.min(1, (t - t0) / 260),
      e = 1 - (1 - k) ** 3;
    map.zoom(f ** (e - done), at);
    done = e;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
// Why the lot can't be reviewed as drawn, or "".
// Roads under a lot (lot.mjs onRoads): main roads stay; a highway gets a cap,
// a deck over it; a local street is closed and its land bought. Deck at
// $3,800 a m² at high-wage European prices; Austin's I-35 caps come to about
// $13,000 a m² ($1.4B for 26 acres, KUT, Nov 2024), about 3.5 times, as
// for other structures. Closing a street: its land at the appraised rate plus
// about $500 a m² to move utilities and rebuild kerbs (estimate).
let mapLayers = null;
// Streets near box [x0, y0, x1, y1] as blocks.mjs segments, with widths.
function streetsIn(box) {
  const out = [];
  if (!mapLayers) return out;
  for (const kind of ["road", "main", "hwy"]) {
    const layer = mapLayers[kind],
      hw = blocks.width[kind],
      seen = new Set();
    if (!layer) continue;
    for (let a = Math.floor((box[0] - hw) / 4000); a <= Math.floor((box[2] + hw) / 4000); a++)
      for (let c = Math.floor((box[1] - hw) / 4000); c <= Math.floor((box[3] + hw) / 4000); c++)
        for (const line of layer[a + "," + c] || []) {
          if (seen.has(line)) continue;
          seen.add(line);
          for (let i = 2; i < line.length; i += 2) {
            const x1 = line[i - 2], y1 = line[i - 1], x2 = line[i], y2 = line[i + 1];
            if (Math.max(x1, x2) < box[0] - hw || Math.min(x1, x2) > box[2] + hw) continue;
            if (Math.max(y1, y2) < box[1] - hw || Math.min(y1, y2) > box[3] + hw) continue;
            out.push([x1, y1, x2, y2, hw]);
          }
        }
  }
  return out;
}
// A lot that fits its city block, lined up with the block's own streets
// (blocks.mjs): the whole block when small, else a piece about side metres
// across. null out in open country. Blocks found are kept for the next look.
const blockCache = [];
function blockLot(p, side = lots.SIDE, most = 2.2 * side * side) {
  const r = 260;
  let b = blockCache.find((v) => v.box[0] <= p[0] && v.box[2] >= p[0] && v.box[1] <= p[1] && v.box[3] >= p[1] && contains(v.ring, p));
  if (!b) {
    const found = blocks.blockAt(p, streetsIn([p[0] - r, p[1] - r, p[0] + r, p[1] + r]), r);
    if (found) {
      b = { ...found, box: bounds(found.ring) };
      blockCache.push(b);
      if (blockCache.length > 300) blockCache.shift();
    }
  }
  // Out in open country, the square faces the nearest street.
  const st = b ? null : roads?.near(p, 150),
    dir = st ? [st[1][0] - st[0][0], st[1][1] - st[0][1]] : null,
    n = dir ? Math.hypot(...dir) || 1 : 1,
    ring = fills.tidy(
      blocks.lotAt(p, b ? [] : streetsIn([p[0] - 80, p[1] - 80, p[0] + 80, p[1] + 80]), side, dir && [dir[0] / n, dir[1] / n], b || null, most) || [],
    );
  return ring.length >= 3 && area(ring) >= 150 ? ring : null;
}
const capRate = 0.0038,
  closeRate = 0.0005;
function roadWorks(ring) {
  const r = mapLayers ? lots.onRoads(ring, mapLayers) : { main: false, cap: 0, closed: 0 },
    p = centre(ring),
    cap = r.cap * capRate,
    closing = r.closed ? (r.closed * sqft * landRate(p) * 1.1) / 1e6 + r.closed * closeRate : 0;
  return { ...r, capCost: cap, closeCost: closing, cost: cap + closing };
}
const roadRows = (w) =>
  (w.cap ? row("Highway cap · " + num(w.cap) + " m²", money(w.capCost)) : "") +
  (w.closed ? row("Street closed · " + num(w.closed) + " m²", money(w.closeCost)) : "");
// The airside of every airfield (airports.mjs buildAirside), from the
// streets around it: each field's streets bucketed by 100 m once.
function airfields() {
  const near = new Map();
  for (const g of airportGrounds) {
    const [x0, y0, x1, y1] = g.box,
      r = 200,
      cells = new Map();
    for (const seg of streetsIn([x0 - r, y0 - r, x1 + r, y1 + r]))
      for (let i = Math.floor((Math.min(seg[0], seg[2]) - r) / 100); i <= Math.floor((Math.max(seg[0], seg[2]) + r) / 100); i++)
        for (let j = Math.floor((Math.min(seg[1], seg[3]) - r) / 100); j <= Math.floor((Math.max(seg[1], seg[3]) + r) / 100); j++) {
          const k = i + "," + j;
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push(seg);
        }
    near.set(g, cells);
  }
  const all = [...near.values()];
  buildAirside((p, r) => {
    const k = Math.floor(p[0] / 100) + "," + Math.floor(p[1] / 100);
    for (const cells of all)
      for (const [ax, ay, bx, by] of cells.get(k) || []) {
        const dx = bx - ax,
          dy = by - ay,
          t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy || 1)));
        if (Math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy) < r) return true;
      }
    return false;
  });
}
// Saves from before Dec 23 2026 may hold buildings over streets (yours or
// the computer's). Once per save, each is cut at the street into one
// building per block, its homes, jobs, rent and costs shared by area, tied
// by sky bridges at no charge, unless you chose to close that street.
const scaled = ["residents", "jobs", "shops", "homes", "floor", "rooms", "rent", "spent", "cost", "land", "clear", "spaces", "hard", "soft"];
function splitOld() {
  if (s.streetSplit) return;
  s.streetSplit = 1;
  const add = [];
  for (const site of s.sites) {
    if (!site.ring || site.keepClosed || site.phase === "listed") continue;
    const w = lots.onRoads(site.ring, mapLayers);
    if (!w.main && w.closed < 50) continue;
    const box = bounds(site.ring),
      parts = blocks
        .splitAt(site.ring, streetsIn([box[0] - 20, box[1] - 20, box[2] + 20, box[3] + 20]).filter((r) => r[4] < blocks.width.hwy))
        .map(fills.tidy)
        .filter((r) => r.length >= 3 && area(r) >= 150);
    if (!parts.length) continue;
    const total = parts.reduce((a, r) => a + area(r), 0),
      orig = { ...site },
      group = parts.length > 1 ? (s.nextGroup = (s.nextGroup || 0) + 1) : null,
      pieces = parts.map((ring, i) => {
        const v = i ? { ...orig, plan: orig.plan && { ...orig.plan } } : site,
          k = area(ring) / total;
        for (const f of scaled) if (typeof orig[f] === "number") v[f] = f === "spaces" || f === "homes" || f === "rooms" ? Math.round(orig[f] * k) : orig[f] * k;
        const [x, y, r, b] = bounds(ring);
        Object.assign(v, { ring, p: [(x + r) / 2, (y + b) / 2], closed: 0, bridges: 0 });
        if (group) v.group = group;
        return v;
      });
    add.push(...pieces.slice(1));
    if (parts.length > 1)
      for (const k of blocks.links(parts)) {
        const a = pieces[k.i],
          b = pieces[k.j];
        if (["building", "open"].includes(site.phase)) {
          (s.bridges ||= []).push({ a: k.a, b: k.b, pa: a.p, pb: b.p, cost: 0, built: s.month });
          a.bridges++;
          b.bridges++;
        } else (pieces[0].links ||= []).push({ a: k.a, b: k.b, pa: a.p, pb: b.p, d: Math.round(k.d), cost: Math.max(bridgeLeast, bridgeRate * k.d) });
      }
  }
  s.sites.push(...add);
}
// A lot drawn across streets: the pieces on each side, one per block (the
// streets stay open), and the sky bridges that tie them (blocks.mjs). null
// when it covers no street, or covers local streets you chose to close.
let splitMemo = null;
function splitLot(ring) {
  const key = ring.join(";") + (ui.closeStreet ? "x" : "");
  if (splitMemo?.key === key) return splitMemo.v;
  const w = roadWorks(ring);
  let v = null;
  if ((w.closed || w.main) && !(ui.closeStreet && !w.main)) {
    const box = bounds(ring),
      streets = streetsIn([box[0] - 20, box[1] - 20, box[2] + 20, box[3] + 20]).filter((r) => r[4] < blocks.width.hwy),
      parts = blocks
        .splitAt(ring, streets)
        .map(fills.tidy)
        .filter((r) => r.length >= 3 && area(r) >= 150 && !validSite(r, s, map.water));
    v = { parts, links: parts.length > 1 ? blocks.links(parts).map((k) => ({ ...k, cost: Math.max(bridgeLeast, bridgeRate * k.d) })) : [] };
  }
  splitMemo = { key, v };
  return v;
}
function lotFault(ring) {
  const issue = validSite(ring, s, map.water);
  if (issue) return issue;
  const w = roadWorks(ring),
    cut = splitLot(ring);
  if (cut && !cut.parts.length) return "No room between the streets.";
  if (w.main && !cut) return "Main roads stay open. Move the site off the main road.";
  if (
    !cut &&
    w.closed &&
    s.lines.some(
      (l) =>
        l.mode < 2 &&
        (l.legs || []).some((g) => g.some((v, i) => i && lots.touches(ring, g[i - 1], v))),
    )
  )
    return "A bus route runs on this street. Move the site or the route.";
  const p = centre(ring);
  if (
    !s.lines.some((l) => l.points.some((a) => distance(a, p) <= 900)) &&
    !s.stations.some((v) => distance(v.p, p) <= 900)
  )
    return "Keep the site centre within 900 m of a station.";
  return "";
}
// Live numbers while a lot is shaped: acres, what buying it costs and how
// full its station area gets, on the map tag and in the panel. Worked out
// once a frame however fast the corners move.
let lotFrame = 0;
function lotUpdate(paint = true) {
  if (lotFrame) return;
  lotFrame = requestAnimationFrame(() => {
    lotFrame = 0;
    lotLive(paint);
  });
}
function lotLive(paint = true) {
  const ring = ui.ring;
  if (!ui.drawing || ui.fill || ring.length < 3 || ui.tab !== 3) {
    ui.lotText = ui.lotIssue = "";
    return;
  }
  const v = impact(ring, false, db, cleared),
    p = centre(ring),
    cost = (v.land * uplift(p, s.lines, s.month) + v.improvements) * 1.1,
    a = areaAt(p),
    full = a ? (a.built + a.pipeline) / Math.max(1, a.room) : null,
    [bx, by, br, bb] = bounds(ring),
    mid = [(bx + br) / 2, (by + bb) / 2],
    fits = meets(mid, lots.acres(ring));
  ui.review = v;
  ui.lotIssue = lotFault(ring);
  const works = roadWorks(ring),
    cut = splitLot(ring),
    linkCost = cut ? sumOf(cut.links, "cost") : 0;
  ui.cut = cut && cut.parts.length > 1 ? cut : null;
  ui.lotText =
    lots.acres(ring).toFixed(2) +
    " ac · " +
    money(cost) +
    (full == null ? "" : " · " + num(full * 100) + "%") +
    (fits ? " · ▦✓" : "");
  ui.lotCost = cost;
  const live = $("lotLive");
  if (live) {
    live.innerHTML =
      row("Acres", lots.acres(ring).toFixed(2)) +
      row("Site", money(cost + v.clear + (cut ? linkCost : works.cost))) +
      (cut ? (cut.parts.length > 1 ? row("▦ " + cut.parts.length + " · ⇄ " + cut.links.length, money(linkCost)) : "") : roadRows(works)) +
      (works.closed && !works.main ? button("closeStreet", ui.closeStreet ? "Keep street open" : "Close street", ui.closeStreet ? "active" : "") : "") +
      (a ? row("Station area", fillBar(a.built + a.pipeline, a.room)) : "") +
      campusRow(mid, lots.acres(ring)) +
      (ui.lotIssue ? '<p class="note neg" id="lotIssue"></p>' : "");
    if (ui.lotIssue) $("lotIssue").textContent = ui.lotIssue;
    if ($("closeStreet")) {
      $("closeStreet").title = "Build over the street, or one building each side with a sky bridge";
      $("closeStreet").onclick = () => {
        ui.closeStreet = !ui.closeStreet;
        lotLive();
      };
    }
    $("review").disabled = !!ui.lotIssue;
    $("back").disabled = !ui.ringBack.length;
    // Bigger than two lots: Fill leads.
    const big = area(ring) > 5000;
    $("fill")?.classList.toggle("primary", big);
    $("review").classList.toggle("primary", !big);
  }
  if (paint) map.render();
}
// A lot on the market: what buying and clearing it costs. null when one of
// its buildings is already in a pending buyout.
function listing(ring) {
  const [x, y, r, b] = bounds(ring);
  const p = [(x + r) / 2, (y + b) / 2];
  const v = impact(ring, false, db, cleared);
  if (v.hits.some((hit) => s.sites.some((l) => l.phase === "owned" && overlaps(l.ring, hit.ring)))) return null;
  const u = uplift(p, s.lines, s.month),
    w = roadWorks(ring);
  return {
    p,
    ring,
    phase: "listed",
    land: v.land,
    cost: (v.land * u + v.improvements) * 1.1,
    // Site preparation includes a highway cap or closing a street.
    clear: v.clear + w.cost,
    cap: w.cap,
    closed: w.closed,
    occupied: v.hits.length > 0,
  };
}
function reviewLot() {
  const ring = ui.ring;
  const issue = lotFault(ring);
  if (issue) return notify(issue);
  const cut = splitLot(ring),
    pieces = (cut ? cut.parts : [ring]).map(listing);
  if (pieces.some((v) => !v)) return notify("One building is already in a pending buyout. Clear that site first.");
  ui.site = pieces[0];
  if (pieces.length > 1) {
    ui.site.parts = pieces.slice(1);
    ui.site.whole = ring;
    ui.site.links = cut.links.map((k) => ({ a: k.a, b: k.b, pa: pieces[k.i].p, pb: pieces[k.j].p, d: Math.round(k.d), cost: k.cost }));
  }
  ui.drawing = false;
  ui.ring = [];
  ui.ringBack = [];
  ui.lotText = ui.lotIssue = "";
  panel();
  map.render();
}
// Resident people ("home") or jobs ("work") within r metres of p, from the
// census cells. Resident workers are about 47% of residents (ACS, Travis
// County), so "home" counts are scaled up to people.
const crowd = new Map();
let crowdGrid = null;
// Census cells bucketed by kilometre, with each bucket's totals, so a wide
// catchment sums buckets and a near one only looks at nearby cells.
function crowdIndex() {
  if (crowdGrid) return crowdGrid;
  const cells = new Map();
  data.zones.forEach((z, i) => {
    const k = Math.floor(z[0] / 1000) + "," + Math.floor(z[1] / 1000);
    let c = cells.get(k);
    if (!c) cells.set(k, (c = { x: Math.floor(z[0] / 1000), y: Math.floor(z[1] / 1000), ids: [], home: 0, work: 0 }));
    c.ids.push(i);
    c.home += data.home[i];
    c.work += data.work[i];
  });
  return (crowdGrid = cells);
}
function peopleNear(p, r, of) {
  const key = of + Math.round(p[0] / 250) + "," + Math.round(p[1] / 250) + "," + r;
  if (crowd.has(key)) return crowd.get(key);
  const v = of === "home" ? data.home : data.work,
    grid = crowdIndex(),
    x0 = Math.floor((p[0] - r) / 1000),
    x1 = Math.floor((p[0] + r) / 1000),
    y0 = Math.floor((p[1] - r) / 1000),
    y1 = Math.floor((p[1] + r) / 1000);
  let n = 0;
  if (r >= 8000) {
    // Wide: whole kilometre buckets whose middle is within reach.
    for (const c of grid.values())
      if (c.x >= x0 && c.x <= x1 && c.y >= y0 && c.y <= y1 && Math.hypot(c.x * 1000 + 500 - p[0], c.y * 1000 + 500 - p[1]) < r) n += c[of];
  } else
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++) {
        const c = grid.get(x + "," + y);
        if (!c) continue;
        for (const i of c.ids) {
          const z = data.zones[i];
          if (Math.hypot(z[0] - p[0], z[1] - p[1]) < r) n += v[i];
        }
      }
  if (of === "home") n /= 0.47;
  if (crowd.size > 4000) crowd.clear();
  crowd.set(key, n);
  return n;
}
// Built and building sites as shop floor and new shoppers, bucketed by
// 250 m cell and kept until a site is added or a month passes.
let siteMemo = null;
function siteIndex() {
  const key = s.month + ":" + s.sites.length;
  if (siteMemo?.key === key) return siteMemo.cells;
  const cells = new Map();
  for (const v of s.sites)
    if (["building", "open"].includes(v.phase) && v.plan) {
      const k = Math.floor(v.p[0] / 250) + "," + Math.floor(v.p[1] / 250);
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push({ site: v, use: v.plan.use, p: v.p, floor: v.floor, rooms: v.rooms, ft: v.plan.use >= kindsFirst ? 0 : shopJobs(v) * 440, people: (v.residents || 0) / 0.47 });
    }
  siteMemo = { key, cells };
  return cells;
}
function sitesNear(p, r) {
  const cells = siteIndex(),
    out = [];
  for (let x = Math.floor((p[0] - r) / 250); x <= Math.floor((p[0] + r) / 250); x++)
    for (let y = Math.floor((p[1] - r) / 250); y <= Math.floor((p[1] + r) / 250); y++)
      for (const v of cells.get(x + "," + y) || []) if (Math.hypot(v.p[0] - p[0], v.p[1] - p[1]) < r) out.push(v);
  return out;
}
// A block of one kind leases up slower: each building of the same use within
// 250 m (built or planned) takes 12% off the next one's rent (to half).
const same = { r: 250, cut: 0.12 };
function sameness(use, p, planned, self) {
  const near = (v) => v.use === use && Math.hypot(v.p[0] - p[0], v.p[1] - p[1]) < same.r,
    n = sitesNear(p, same.r).filter((v) => v.site !== self && near(v)).length + planned.filter(near).length;
  return Math.max(0.5, 1 / (1 + same.cut * n));
}
// How the people around support a building of this use at p (q: its
// project()), 0.1..1.1 of full rent: shoppers for shops, catchments for
// kinds.mjs kinds, and the same use next door. planned: buildings planned
// beside it (Fill), each { use, p, floor, rooms, ft, people }.
function kindDraw(use, p, q, planned = [], self = null) {
  return sameness(use, p, planned, self) * needDraw(use, p, q, planned, self);
}
function needDraw(use, p, q, planned, self) {
  if ((use === 2 || use === 3) && q.shops) {
    const near = (v) => Math.hypot(v.p[0] - p[0], v.p[1] - p[1]) < shopping.r,
      around = sitesNear(p, shopping.r).filter((v) => v.site !== self).concat(planned.filter(near)),
      others = around.filter((v) => v.ft),
      fresh = around.reduce((a, v) => a + (v.people || 0), 0) + (q.residents || 0) / 0.47,
      shoppers = shopping.live * peopleNear(p, shopping.r, "home") + shopping.work * peopleNear(p, shopping.r, "work") + fresh;
    return shopDraw(p, q, others, shoppers);
  }
  if (!buildKind(use)?.catch) return 1;
  const others = s.sites
    .filter((v) => v !== self && v.plan?.use === use && ["building", "open"].includes(v.phase))
    .concat(planned.filter((v) => v.use === use));
  return kindPull(use, p, q, others, peopleNear);
}
// A plan fits the lot when the lot is at least the kind's least size.
const roomy = (plan, m2) => m2 >= (buildKind(plan.use)?.least || 0);
// Fill (fill.mjs): the zone being shaped splits into small lots and each
// gets the building that pays best there, with the watch computer's plans
// and score. Lots are priced a few at a time, about 6 ms a frame, so the map
// keeps moving; a tap on a lot changes its use, and Build buys, clears and
// starts every lot at once.
function startFill() {
  const ring = ui.ring,
    fault = fills.zoneFault(ring);
  if (fault) return notify(fault);
  // Each block's part of the zone, cut into lots along the block's own
  // streets (blocks.mjs): no lot covers a street.
  const box = bounds(ring),
    pieces = blocks
      .lotsIn(box, (x, y) => contains(ring, [x, y]), streetsIn([box[0] - 40, box[1] - 40, box[2] + 40, box[3] + 40]), lots.SIDE)
      .map(fills.tidy)
      .filter((r) => r.length >= 3 && area(r) >= 600)
      .slice(0, fills.MOST);
  if (!pieces.length) return notify("No block land in this zone.");
  const job = { ring, lots: [], left: pieces, n: pieces.length, skipped: 0, busy: true, rows: [] };
  ui.fill = job;
  ui.lotText = "";
  sound.play("place");
  panel();
  map.render();
  const slice = () => {
    if (ui.fill !== job) return;
    const t0 = performance.now();
    while (job.left.length && performance.now() - t0 < 6) priceLot(job, job.left.shift());
    if (job.left.length) {
      if ($("fillLive")) $("fillLive").textContent = "▦ " + num((100 * (job.n - job.left.length)) / job.n) + "%";
      map.render();
      return setTimeout(slice, 0);
    }
    job.busy = false;
    fillPick(job);
    panel();
    map.render();
  };
  setTimeout(slice, 0);
}
// One lot of the zone: what it costs to buy and clear, its station area and
// every plan's building on it. Lots on main roads, streets, water, land not
// yet yours, or 900 m from a station stay open.
function priceLot(job, ring) {
  const p = fills.middle(ring),
    a = areaAt(p);
  if (!a || fillFault(ring, p)) return void job.skipped++;
  const v = impact(ring, false, db, cleared),
    u = uplift(p, s.lines, s.month),
    land = (v.land * u + v.improvements) * 1.1,
    m2 = area(ring);
  job.lots.push({
    ring,
    p,
    v,
    u,
    a,
    area: a,
    land,
    site: land + v.clear,
    d: distance(p, a.p),
    qs: fills.plans.map((plan) => project(m2, plan)),
    choice: null,
    pick: -1,
    use: -1,
  });
}
function fillFault(ring, p) {
  if (validSite(ring, s, map.water)) return true;
  const w = roadWorks(ring);
  if (w.main || w.cap || w.closed) return true;
  return (
    !s.lines.some((l) => l.points.some((a) => distance(a, p) <= 900)) &&
    !s.stations.some((v) => distance(v.p, p) <= 900)
  );
}
// Plan k on a lot, with `add` already planned in its station area: net rent
// once leased up at today's market, how full the area gets, yield on cost.
function fillWeigh(lot, k, add) {
  const q = lot.qs[k],
    plan = fills.plans[k],
    a = lot.a;
  if (!roomy(plan, area(lot.ring))) return null;
  const pull = kindDraw(plan.use, lot.p, q, add.planned || []),
    room = roomWith(a, {
      residents: add.residents + q.residents,
      jobs: add.jobs + q.jobs,
      shops: add.shops + (q.shops || 0),
    }),
    used = (a.built + a.pipeline + add.n + q.residents + q.jobs) / Math.max(1, room),
    total = lot.site + q.cost,
    rent = rentRoll(
      {
        p: lot.p,
        ring: lot.ring,
        land: lot.v.land,
        ...q,
        plan,
        phase: "open",
        occupancy: 0.94 * fit(used).cap,
        spent: q.cost,
        refit: s.month,
        draw: pull,
      },
      lot.u,
      { used },
      s.month,
    ).net;
  return { rent, used, room, yearly: (12 * rent) / total, total, draw: pull };
}
// Picks every lot's building (nearest the station first), then prices them
// in that order so each sees the ones before it.
function fillPick(job) {
  const order = job.lots.map((_, i) => i).sort((i, j) => job.lots[i].d - job.lots[j].d),
    pick = fills.assign(job.lots, fillWeigh, order),
    adds = new Map(),
    planned = [];
  job.rows = [];
  for (const i of order) {
    const lot = job.lots[i],
      k = (lot.pick = pick[i]);
    lot.use = k < 0 ? -1 : fills.plans[k].use;
    if (k < 0) continue;
    const add = adds.get(lot.a) || { residents: 0, jobs: 0, shops: 0, n: 0, planned },
      q = lot.qs[k],
      w = fillWeigh(lot, k, add) || fillWeigh(lot, k, { ...add, planned: [] });
    if (!w) {
      lot.pick = -1;
      lot.use = -1;
      continue;
    }
    add.residents += q.residents;
    add.jobs += q.jobs;
    add.shops += q.shops || 0;
    add.n += q.residents + q.jobs;
    add.planned.push(fills.plannedOf(lot, fills.plans[k], q));
    adds.set(lot.a, add);
    job.rows.push({ lot, plan: fills.plans[k], q, total: w.total, rent: w.rent, draw: w.draw });
  }
  job.sum = fills.totals(job.rows);
  // The station area most of the lots share, as full as it gets.
  const main = [...adds.keys()].sort(
    (x, y) => job.lots.filter((l) => l.a === y).length - job.lots.filter((l) => l.a === x).length,
  )[0];
  job.area = main ? { a: main, add: adds.get(main) } : null;
}
// A tap on a lot changes its use: homes, offices, shops, mixed, none.
function fillTap(p) {
  const job = ui.fill;
  if (!job || job.busy) return;
  const lot = job.lots.find((l) => contains(l.ring, p));
  if (!lot) return;
  const k = fills.kinds;
  lot.choice = k[(k.indexOf(lot.use) + 1) % k.length];
  sound.play("place");
  fillPick(job);
}
function endFill() {
  ui.fill = null;
}
function buildFill() {
  const job = ui.fill;
  if (!job || job.busy) return;
  // The map may have moved on since the lots were priced.
  const rows = job.rows.filter((r) => !validSite(r.lot.ring, s, map.water)),
    total = rows.reduce((a, r) => a + r.total, 0);
  if (!rows.length) return notify("No lot left to build.");
  pay(total, () => {
    const hits = [];
    for (const r of rows) {
      const { lot, q, plan } = r;
      hits.push(...lot.v.hits);
      const site = {
        p: lot.p,
        ring: lot.ring,
        land: lot.v.land,
        cost: lot.land,
        clear: lot.v.clear,
        occupied: lot.v.hits.length > 0,
        plan: { ...plan },
        spaces: q.spaces,
        occupancy: 0.75,
        term: 12,
        name: q.name,
        residents: q.residents,
        jobs: q.jobs,
        shops: q.shops,
        rent: q.rent,
        homes: q.homes,
        floor: q.floor,
        rooms: q.rooms,
        draw: r.draw ?? 1,
        opens: s.month + q.time,
        months: q.time,
        spent: q.cost,
        phase: "building",
      };
      if (sandbox && s.instant)
        Object.assign(site, { opens: s.month, phase: "open", refit: s.month, built: s.month });
      s.sites.push(site);
    }
    if (hits.length) demolish(hits, job.ring);
    endFill();
    ui.drawing = false;
    ui.ring = [];
    ui.ringBack = [];
    ui.lotText = ui.lotIssue = "";
    sound.play("built");
    notify("▦ " + rows.length + " · " + money(total));
  });
}
function fillPanel() {
  const job = ui.fill,
    back = () => {
      endFill();
      panel();
      lotLive();
    };
  if (job.busy) {
    appendPanel(
      '<div class="fillsum" id="fillLive">▦ 0%</div>' +
        '<div class="pair">' +
        button("fillBack", "↶") +
        button("fillGo", "Build", "primary", true) +
        "</div>",
    );
    return on("fillBack", back);
  }
  const t = job.sum,
    empty = job.n - t.n,
    cell = (svg, n, name) =>
      "<span><b>" + svg + " " + num(n) + "</b><small>" + name + "</small></span>";
  appendPanel(
    '<div class="glance" id="fillLive">' +
      t.by
        .map((n, k) => k)
        .filter((k) => t.by[k])
        .map((k) => cell(symbolSvg(useSymbol(k), 14), t.by[k], labels[k]))
        .join("") +
      (empty ? cell("✕", empty, "Empty") : "") +
      "</div>" +
      (t.n
        ? row("Cost", money(t.cost)) +
          row("Net / month", '<span class="' + (t.rent >= 0 ? "pos" : "neg") + '">' + (t.rent >= 0 ? "+" : "") + money(t.rent) + "</span>") +
          row("Return", (t.yearly * 100).toFixed(1) + "% / yr") +
          row("Homes · jobs", num(t.homes) + " · " + num(t.jobs)) +
          (job.area
            ? row(
                "Station area",
                fillBar(
                  job.area.a.built + job.area.a.pipeline + job.area.add.n,
                  roomWith(job.area.a, job.area.add),
                ),
              )
            : "") +
          row("Opens", span(t.months))
        : '<p class="note">No lot here can be built. Keep lots on land you own, off main roads and streets, within 900 m of a station.</p>') +
      '<p class="note">Tap a lot to change it.</p>' +
      '<div class="pair">' +
      button("fillBack", "↶") +
      button("fillGo", "Build · " + money(t.cost), "primary", !t.n) +
      "</div>",
  );
  $("fillBack").title = $("fillBack").ariaLabel = "Back to the zone";
  on("fillBack", back);
  on("fillGo", buildFill);
}
function designer(lot) {
  const group = members(lot),
    size = group.reduce((a, v) => a + area(v.ring), 0),
    site = sumOf(group, "cost") + sumOf(group, "clear"),
    linkCost = sumOf(lot.links || [], "cost"),
    spec = lot.plan || { ...plan };
  lot.plan = spec;
  appendPanel(
    '<h3>Design a building</h3><label class="row">Use<select id="use">' +
      uses
        .map((n, i) => '<option value="' + i + '">' + n + "</option>")
        .join("") +
      "</select></label>" +
      ["stories", "coverage", "share"]
        .map(
          (k, i) =>
            '<label class="row" id="label' +
            k +
            '">' +
            ["Storeys", "Site coverage %", "Residential %"][i] +
            '<input type="number" id="' +
            k +
            '" min="' +
            [1, 15, 10][i] +
            '" max="' +
            [60, 85, 90][i] +
            '"></label>',
        )
        .join("") +
      '<div id="budget"></div>' +
      button("construct", "Start construction", "primary"),
  );
  function drawBudget() {
    const kind = buildKind(spec.use),
      most = spec.use === 4 ? 8 : kind ? kind.most : 60;
    $("stories").max = most;
    $("labelshare").style.display = spec.use === 3 ? "flex" : "none";
    const valid = ["stories", "coverage", "share"].every(
      (k) => $(k).value && $(k).validity.valid,
    );
    $("construct").disabled = !valid;
    if (!valid) {
      $("budget").textContent =
        spec.use === 4
          ? "Choose 1–8 parking levels and 15–85% coverage."
          : "Choose 1–" + most + " storeys, 15–85% coverage" + (spec.use === 3 ? " and 10–90% housing." : ".");
      return;
    }
    if (kind && size < kind.least) {
      $("construct").disabled = true;
      $("budget").textContent = kind.name + " needs " + (kind.least / 4046.86).toFixed(2) + " ac or more.";
      return;
    }
    const q = project(size, spec),
      pull = kindDraw(spec.use, lot.p, q, [], lot);
    // The station area's demand with this building added, and what it would
    // net once leased up at today's market.
    const m = now().markets?.[s.sites.indexOf(lot)],
      add = q.residents + q.jobs,
      room = m ? roomWith(m, q) : 0,
      used = m ? (m.built + m.pipeline + add) / room : 0,
      u = uplift(lot.p, s.lines, s.month),
      net = rentRoll(
        {
          ...lot,
          ...q,
          phase: "open",
          occupancy: 0.94 * fit(used).cap,
          spent: q.cost,
          refit: s.month,
          draw: pull,
        },
        u,
        { used },
        s.month,
      ).net;
    if (spec.use === 4 && (spec.stories > 8 || q.spaces < 1)) {
      $("construct").disabled = true;
      $("budget").textContent =
        "Use 1–8 levels with at least 340 ft² of parking.";
      return;
    }
    $("budget").innerHTML = q.spaces
      ? row("Parking spaces", num(q.spaces)) +
        row("Build time", q.time + " months") +
        row("Total incl. site", money(q.cost + site)) +
        '<p class="note">One level builds surface parking. More levels build a garage. Set daily fees in Portfolio.</p>'
      : (spec.use === 3
          ? '<p class="note">Retail occupies up to one floor. Remaining nonresidential space becomes offices.</p>'
          : "") +
        row("Gross floor area", num(q.floor) + " ft²") +
        (q.rooms ? row("Rooms · jobs", num(q.rooms) + " · " + num(q.jobs)) : row("Homes · jobs", num(q.homes) + " · " + num(q.jobs))) +
        (pull !== 1 ? row("Local demand", '<span class="' + (pull < 0.8 ? "neg" : "") + '">' + num(pull * 100) + "%</span>") : "") +
        row("Hard cost / ft²", "$" + num(q.rate)) +
        row("Construction", money(q.hard)) +
        row("Soft costs · 24%", money(q.soft)) +
        (group.length > 1 ? row("▦ " + group.length + " · ⇄ " + (lot.links || []).length, money(linkCost)) : "") +
        row("Total incl. site", money(q.cost + linkCost + site)) +
        (m
          ? row(
              "Station area",
              fillBar(m.built + m.pipeline + add, room),
            )
          : "") +
        row("Net rent / month", money(net)) +
        row("Build time", q.time + " months");
    $("construct").textContent = "Build · " + money(q.cost + linkCost);
    $("construct").onclick = () =>
      pay(q.cost + linkCost, () => {
        for (const v of group) {
          const one = group.length > 1 ? project(area(v.ring), spec) : q;
          Object.assign(v, {
            plan: spec,
            spaces: one.spaces,
            occupancy: 0.75,
            term: 12,
            name: one.name,
            residents: one.residents,
            jobs: one.jobs,
            shops: one.shops,
            rent: one.rent,
            homes: one.homes,
            floor: one.floor,
            rooms: one.rooms,
            draw: group.length > 1 ? kindDraw(spec.use, v.p, one, [], v) : pull,
            opens: s.month + one.time,
            months: one.time,
            spent: one.cost,
            phase: "building",
          });
          if (sandbox && s.instant)
            Object.assign(v, { opens: s.month, phase: "open", refit: s.month, built: s.month });
        }
        // The sky bridges between the pieces go up with them.
        for (const k of lot.links || []) {
          const a = group.find((v) => distance(v.p, k.pa) < 1),
            b = group.find((v) => distance(v.p, k.pb) < 1);
          if (a && b) addBridge({ a: k.a, b: k.b, from: a, to: b, cost: k.cost }, true);
        }
        delete lot.links;
        if (sandbox && s.instant) {
          notify(lot.name + " opened");
          sound.play("built");
        } else notify("Construction started. Press play to advance time.");
      });
    save();
  }
  for (const k of Object.keys(plan)) {
    $(k).value = spec[k];
    $(k).oninput = () => {
      if ($(k).value && $(k).validity.valid) spec[k] = Number($(k).value);
      // A new kind starts at its usual storeys and coverage.
      const kind = k === "use" && buildKind(spec.use);
      if (kind) for (const f of ["stories", "coverage"]) $(f).value = spec[f] = kind[f];
      drawBudget();
    };
  }
  drawBudget();
}
// A site's net income with its station area's demand, this month.
const earns = (results, v, u = uplift(v.p, s.lines, s.month)) =>
  income(v, u, results.markets?.[s.sites.indexOf(v)], s.month);
function portfolio() {
  const results = now(),
    worn = s.sites.filter(
      (v) =>
        v.phase === "open" &&
        !v.spaces &&
        !expired(v, s.month) &&
        condition(v, s.month) < 1,
    ),
    refitAll = worn.reduce((a, v) => a + refitCost(v, s.month), 0);
  $("panel").innerHTML =
    "<h2>Property portfolio</h2>" +
    button("returnLand", "← Develop land") +
    row("Rent / month", money(results.rent)) +
    row("Upkeep", money(-(results.upkeep || 0))) +
    row("Property tax", money(-(results.tax || 0))) +
    row("Net parking", money(results.parkingNet)) +
    row("Management", money(-results.fee)) +
    row(
      "Net / month",
      money(
        results.rent -
          (results.upkeep || 0) -
          (results.tax || 0) +
          results.parkingNet -
          results.fee,
      ),
    ) +
    row("Rent market", num((results.market ?? 1) * 100) + "%") +
    button(
      "manager",
      s.manager ? "Dismiss manager" : "Hire manager · 6% of rent",
      "primary",
    ) +
    (worn.length
      ? button("refitAll", "Refit " + worn.length + " · " + money(refitAll))
      : "") +
    '<p class="note">Each stop\'s area takes a set number of new homes and jobs, more as riders use it and more each year it is open. Homes and offices at the same stop add room for each other, and new homes keep shops busy. Build past that and leases and rents fall. Buildings wear out after 15 years and last 50, then need rebuilding. Managers set rents, renew leases, refit below 80% and rebuild old buildings.</p>' +
    (s.sites.length
      ? ""
      : "<p>Build your first development to start collecting rent.</p>");
  on("returnLand", () => {
    ui.portfolio = false;
    panel();
  });
  on("manager", () => {
    s.manager = !s.manager;
    refresh();
  });
  appendPanel('<div id="propertyDesk"></div>');
  propertyDesk($("propertyDesk"),s,results,pay);
  if (worn.length)
    on("refitAll", () =>
      pay(refitAll, () => {
        for (const v of worn) (v.refit = s.month), (v.worn = false);
      }),
    );
  s.sites.forEach((v, i) => {
    const p = results.lots.get(v),
      m = results.markets?.[i];
    const title =
      v.plan && ["building", "open"].includes(v.phase)
        ? symbolSvg(useSymbol(v.plan.use)) + " " + labels[v.plan.use]
        : "Land";
    const worth = saleValue(
        v,
        (site, u) => income(site, u, m, s.month),
        s.lines,
        s.month,
      ),
      premium = uplift(v.p, s.lines, s.month),
      c = condition(v, s.month),
      old = expired(v, s.month),
      fix = refitCost(v, s.month);
    appendPanel(
      "<hr><h3>" +
        (i + 1) +
        " · " +
        title +
        (s.growth?.search && undeveloped(v)
          ? " " + checkBox(meets(v.p, area(v.ring) / 4046.86), "▦ " + s.growth.search.kind)
          : "") +
        "</h3>" +
        button("loc" + i, "Locate") +
        (worth ? button("sell" + i, "Sell · " + money(worth)) : "") +
        (premium > 1.005
          ? row("Station premium", "+" + num((premium - 1) * 100) + "%")
          : "") +
        (v.phase !== "open"
          ? row(
              "Status",
              v.phase === "building"
                ? num(v.opens - s.month) + " months left"
                : v.phase === "ready"
                  ? "Cleared"
                  : "Acquired",
            )
          : p
            ? row("Parked / spaces", num(p.cars + (p.permits || 0)) + " / " + num(v.spaces)) +
              row("Weekday rides", num(2 * p.cars)) +
              row("Net / month", money(p.net)) +
              row(
                "Daily fee",
                button("less" + i, "−") +
                  " $" +
                  num(v.fee || 0) +
                  " " +
                  button("more" + i, "+"),
              )
            : row("Monthly income", money(income(v, premium, m, s.month))) +
              row("Leased", num((v.occupancy ?? 1) * 100) + "%") +
              (m
                ? row("Station area", fillBar(m.built, m.room))
                : "") +
              (c < 1 || old
                ? row(
                    "Condition",
                    '<span class="' + (old ? "neg" : "") + '">' + num(c * 100) + "%</span>",
                  ) +
                  (old
                    ? button("rebuild" + i, "Rebuild · " + money(rebuildCost(v)))
                    : button("refit" + i, "Refit · " + money(fix)))
                : "") +
              row("Renew in", num(v.term ?? 12) + " months") +
              (s.manager
                ? row("Managed rent", num((v.price ?? 1) * 100) + "%")
                : '<div class="pair">' +
                  [0.85, 1, 1.2]
                    .map((price, j) =>
                      button(
                        "rate" + i + "-" + j,
                        num(price * 100) + "% rent",
                        (v.price ?? 1) === price ? "active" : "",
                      ),
                    )
                    .join("") +
                  button("renew" + i, "Renew", "", (v.term ?? 12) > 3) +
                  button(
                    "fill" + i,
                    "Market · " + money(v.rent * 0.1),
                    "",
                    (v.occupancy ?? 1) >= 1,
                  ) +
                  "</div>")),
    );
    if (worth)
      on("sell" + i, () => {
        if (!confirm("Sell this site for " + money(worth) + "?")) return;
        dropBridges(v);
        s.sites.splice(s.sites.indexOf(v), 1);
        s.cash += worth;
        notify("Sold for " + money(worth));
        refresh();
      });
    on("loc" + i, () => {
      ui.portfolio = false;
      ui.site = v;
      ui.drawing = false;
      map.focus([v.p]);
      panel();
    });
    if (v.phase !== "open") return;
    if (old && !p)
      on("rebuild" + i, () => {
        if (
          confirm(
            "Rebuild this " +
              title.toLowerCase() +
              " for " +
              money(rebuildCost(v)) +
              "? No rent for " +
              (v.months || 24) +
              " months.",
          )
        )
          pay(rebuildCost(v), () => rebuild(v, s.month));
      });
    else if (c < 1 && !p)
      on("refit" + i, () =>
        pay(fix, () => {
          v.refit = s.month;
          v.worn = false;
        }),
      );
    if (p) {
      for (const [name, step] of [
        ["less", -1],
        ["more", 1],
      ])
        on(name + i, () => {
          v.fee = Math.max(0, Math.min(30, (v.fee || 0) + step));
          refresh();
        });
    } else if (!s.manager) {
      [0.85, 1, 1.2].forEach((price, j) =>
        on("rate" + i + "-" + j, () => {
          lease(v, price);
          refresh();
        }),
      );
      on("renew" + i, () => {
        lease(v, "renew");
        refresh();
      });
      on("fill" + i, () => pay(v.rent * 0.1, () => lease(v, "market")));
    }
  });
}
// Developments at a glance: how many of each kind are open and what each
// kind nets a month after upkeep, tax, management and parking costs.
function glance() {
  if (!s.sites.length) return "";
  const r = now(),
    groups = new Map();
  s.sites.forEach((v, i) => {
    const open = v.phase === "open",
      k = open ? (v.spaces ? 4 : (v.plan?.use ?? 0)) : -1,
      g = groups.get(k) || { n: 0, net: 0 };
    const roll = rentRoll(v, uplift(v.p, s.lines, s.month), r.markets?.[i], s.month);
    g.n++;
    g.net +=
      roll.net -
      (s.manager ? roll.gross * 0.06 : 0) +
      (v.spaces ? (r.lots.get(v)?.net ?? 0) : 0);
    groups.set(k, g);
  });
  const total = [...groups.values()].reduce((a, g) => a + g.net, 0);
  const cell = (name, g, k) =>
    "<span><b>" +
    (k >= 0 ? symbolSvg(useSymbol(k), 14) + " " : "") +
    num(g.n) +
    "</b><small>" +
    name +
    '</small><i class="' +
    (g.net >= 0 ? "pos" : "neg") +
    '">' +
    (g.net >= 0 ? "+" : "") +
    money(g.net) +
    "</i></span>";
  return (
    '<div class="glance" id="glance" title="Net a month after upkeep, tax and management · open Portfolio">' +
    labels
      .map((_, k) => k)
      .filter((k) => groups.has(k))
      .map((k) => cell(labels[k], groups.get(k), k))
      .join("") +
    (groups.has(-1) ? cell("Under way", groups.get(-1)) : "") +
    "</div>" +
    row(
      "Net / month",
      '<span class="' +
        (total >= 0 ? "pos" : "neg") +
        '">' +
        (total >= 0 ? "+" : "") +
        money(total) +
        "</span>",
    )
  );
}
const centre = (ring) =>
  [0, 1].map((k) => ring.reduce((a, p) => a + p[k], 0) / ring.length);
// Row with how full the station area around p is (with what is under way).
function stationArea(p, lot) {
  if (!p) return "";
  const m = lot ? now().markets?.[s.sites.indexOf(lot)] : null;
  if (m && m.area >= 0)
    return row("Station area", fillBar(m.built + m.pipeline, roomWith(m))) + growthRow(p);
  const a = areaAt(p);
  return a ? row("Station area", fillBar(a.built + a.pipeline, a.room)) + growthRow(p) : "";
}
// Regional growth an area near p won last year, its rank among station
// areas, and why (growth.mjs): jobs within 30 minutes, riders, built.
function growthRow(p) {
  const g = s.growth,
    a = p && areaAt(p);
  if (!g?.units || !a) return "";
  const list = (now().areas || []).filter((v) => v.gain > 0),
    rank = 1 + list.filter((v) => v.gain > a.gain).length,
    why =
      num(a.reach) +
      " jobs in 30 min · " +
      num(a.riders) +
      " riders · " +
      num(a.homes + a.jobs) +
      " built";
  return (
    '<div class="row" title="Share of the region\'s new homes and jobs this station area won last year. More jobs within 30 minutes, riders and buildings win more.">' +
    "<span>Growth / yr</span><b>▲" +
    num(a.gain) +
    (list.length > 1 ? " · #" + rank + " of " + list.length : "") +
    '</b></div><p class="note why">' +
    why +
    "</p>"
  );
}
// The region's yearly growth and your stations' share; an employer search.
function regionRows() {
  const g = s.growth;
  if (!g?.units) return "";
  let out = row(
    "Region / yr",
    '<span title="New homes and jobs across ' + (mapArea ? esc(mapArea.name) : "the Austin and San Antonio metros") + ' last year, and the share your station areas won. Transit access to jobs and new homes speed it up.">▲' +
      num(g.units) +
      " · stations " +
      num(g.share * 100) +
      "%</span>",
  );
  const f = g.search;
  if (f) {
    const named = nameAll((now().areas || []).map((a) => ({ p: a.p }))),
      fits = f.fits
        .slice(0, 3)
        .map((v) => named.get(keyOf([v[0], v[1]])) || "")
        .filter(Boolean);
    const like = pulls.kinds[f.kind];
    out +=
      '<div class="campus" id="campus">' +
      checkBox(
        campusLots().length > 0,
        campusLots().length ? "Your land meets what it wants" : "None of your land meets what it wants yet",
      ) +
      "<div><b>" +
      symbolSvg(kindSymbol(f.kind)) +
      " " +
      esc(f.kind) +
      "</b> " +
      (like
        ? '<span class="like" title="' +
          esc(like.why) +
          '">' +
          like.icon +
          " " +
          esc(like.say) +
          "</span> · "
        : "") +
      num(f.jobs) +
      " jobs · " +
      Math.max(1, f.ends - s.month) +
      " mo<small>" +
      (fits.length
        ? "Fits " + esc(fits.join(", ")) + (f.fits.length > 3 ? " +" + (f.fits.length - 3) : "")
        : "Needs ★" + f.need + " · best ★" + f.best) +
      " · " +
      f.acres +
      " ac cleared land</small></div>" +
      (campusSpots().length ? button("campusFind", icon(pin), "find") : "") +
      "</div>";
  }
  return out;
}
// Where the employer could go: your cleared lots that already qualify, then
// the fitting station areas, best first.
function campusSpots() {
  const f = s.growth?.search;
  if (!f) return [];
  return [...campusLots(), ...f.fits.map((v) => [v[0], v[1]])];
}
// Land meets the employer's conditions when it sits by a fitting station and
// is big enough. Preparing or clearing it isn't counted: every lot needs that.
function meets(p, acres) {
  const f = s.growth?.search;
  return !!(f && p && fitFor(s.growth, { p }) && acres >= f.acres);
}
const undeveloped = (v) => v.ring && ["owned", "ready"].includes(v.phase);
// Your bought, unbuilt lots that meet the conditions.
function campusLots() {
  return s.growth?.search
    ? s.sites.filter((v) => undeveloped(v) && meets(v.p, area(v.ring) / 4046.86))
    : [];
}
// A box that fills with a green check once the conditions are met.
function checkBox(ok, why) {
  return (
    '<span class="meet' +
    (ok ? " ok" : "") +
    '" role="img" aria-label="' +
    esc(why) +
    '" title="' +
    esc(why) +
    '">' +
    (ok ? "✓" : "") +
    "</span>"
  );
}
// The employer's conditions for one lot: the box, then the station score and
// the acres it wants, each in red while this lot falls short.
function campusRow(p, acres) {
  const f = s.growth?.search;
  if (!f || !p) return "";
  const like = pulls.kinds[f.kind],
    fit = !!fitFor(s.growth, { p }),
    big = acres >= f.acres,
    ok = fit && big;
  return (
    '<p class="note need">' +
    checkBox(ok, ok ? "Meets what " + f.kind + " wants" : "Doesn't meet what " + f.kind + " wants yet") +
    " " +
    symbolSvg(kindSymbol(f.kind)) +
    " " +
    esc(f.kind) +
    ' · <span class="' +
    (fit ? "" : "neg") +
    '">★' +
    f.need +
    (like ? " " + like.icon + " " + esc(like.say) : "") +
    '</span> · <span class="' +
    (big ? "" : "neg") +
    '">' +
    f.acres +
    " ac</span></p>"
  );
}
// Develop: each station area's stars for the employer that is looking, as
// small dark green text on the map (a.star, a.meets). Old saves' searches get
// their scores once.
function markStars() {
  const f = s.growth?.search,
    list = ui.areas;
  if (!f) return list.forEach((a) => (a.star = ""));
  const stars = starsFor(s.growth, list, f.stars || !list.length ? null : areaScores(s, list, f.kind));
  for (const a of list) {
    let best = null,
      d = 300;
    for (const v of stars) {
      const e = Math.hypot(v[0] - a.p[0], v[1] - a.p[1]);
      if (e < d) (d = e), (best = v);
    }
    a.star = best ? starText(best[2], f.need) : "";
    // Meeting the need goes by the search's own fits, as offers do.
    a.meets = !!best && best[2] >= f.need && !!fitFor(s.growth, { p: a.p });
  }
}
// Each press of the pin moves the map to the next spot; a lot opens.
function campusFind() {
  const spots = campusSpots();
  if (!spots.length) return;
  const v = spots[(ui.campusAt = ((ui.campusAt ?? -1) + 1) % spots.length)];
  if (Array.isArray(v)) map.focus([v]);
  else {
    ui.portfolio = false;
    ui.drawing = false;
    ui.site = v;
    map.focus([v.p]);
    panel();
  }
}
// A red count on Develop while an employer is looking for land.
function developBadge() {
  const n = s.growth?.search ? 1 : 0;
  $("tab3")?.classList.toggle("badge", n > 0);
  $("tab3")?.classList.toggle("alert", n > 0);
  if ($("tab3")) $("tab3").dataset.count = n || "";
}
// Offering a cleared lot to the employer that is looking.
function offerRows(lot) {
  const f = s.growth?.search;
  if (!f || !lot.ring) return;
  const acres = area(lot.ring) / 4046.86;
  appendPanel(campusRow(lot.p, acres));
  if (!meets(lot.p, acres)) return;
  appendPanel(button("offer", symbolSvg(kindSymbol(f.kind)) + " Offer to " + esc(f.kind) + " · +" + money(offerPrice(lot)), "primary"));
  on("offer", () => {
    const kind = f.kind,
      paid = offer(s, lot, acres);
    if (typeof paid === "string") return notify(paid);
    notify(kind + " picked your site · +" + money(paid) + " · opens in 2 years");
    sound.play("built");
    ui.site = null;
    refresh();
  });
}
// A lot drawn across streets is cut at them (splitLot): one building per
// block, bought, cleared and built as one, tied by sky bridges. Its pieces
// in the same phase as lot.
function members(lot) {
  if (lot.parts) return [lot, ...lot.parts];
  if (!lot.group) return [lot];
  return s.sites.filter((v) => v === lot || (v.group === lot.group && v.phase === lot.phase));
}
const sumOf = (list, k) => list.reduce((a, v) => a + (v[k] || 0), 0);
function land() {
  if (ui.portfolio) return portfolio();
  const lot = ui.site;
  $("panel").innerHTML =
    "<h2>Develop land</h2>" +
    button("portfolio", "Portfolio · " + s.sites.length) +
    " " +
    button(
      "draw",
      ui.drawing ? "Cancel" : "Drop a lot",
      ui.drawing ? "active" : "",
    ) +
    (watching
      ? ""
      : '<label class="row" id="autoRow"><span><input type="checkbox" id="autoDev"' +
        (s.auto?.on ? " checked" : "") +
        '> Auto</span><span><input type="range" id="autoPct" min="5" max="100" step="5" value="' +
        (s.auto?.pct ?? 25) +
        '"> <b id="autoPctN">' +
        (s.auto?.pct ?? 25) +
        "%</b></span></label>") +
    glance() +
    regionRows() +
    (s.sites.length || ui.drawing
      ? ""
      : '<p class="note">Tap land near a station to drop a lot. Drag its corners to shape it and tap + to add a corner. Stretch it into a zone and tap Fill to build a whole block. Land gains value over two years once a station opens, so buying early costs less.</p>');
  on("portfolio", () => {
    ui.portfolio = true;
    panel();
  });
  if ($("autoDev")) {
    $("autoRow").title = "Each month, spend up to this share of cash on the developments that pay best";
    $("autoDev").onchange = () => {
      s.auto = { on: $("autoDev").checked, pct: Number($("autoPct").value) };
      save();
    };
    $("autoPct").oninput = () => {
      s.auto = { on: $("autoDev").checked, pct: Number($("autoPct").value) };
      $("autoPctN").textContent = s.auto.pct + "%";
      save();
    };
  }
  if ($("campusFind")) {
    on("campusFind", campusFind);
    $("campusFind").title = $("campusFind").ariaLabel = "Locate";
  }
  if ($("glance"))
    on("glance", () => {
      ui.portfolio = true;
      panel();
    });
  on("draw", () => {
    if (ui.drawing) {
      endFill();
      ui.drawing = false;
      ui.ring = [];
      ui.ringBack = [];
      ui.lotText = ui.lotIssue = "";
      panel();
      return map.render();
    }
    // Drops a lot in the middle of the map.
    const r = canvas.getBoundingClientRect(),
      p = map.world([r.width / 2, r.height / 2]);
    if (!s.owned.includes(tile(p)) || map.water(p))
      return notify("Tap land you own to drop a lot.");
    dropLot(p);
    panel();
  });
  if (ui.drawing && ui.fill) return fillPanel();
  if (ui.drawing) {
    // A zone bigger than two lots: Fill splits it into lots and builds them.
    const big = area(ui.ring) > 5000;
    appendPanel(
      '<div id="lotLive"></div>' +
        '<div class="pair">' +
        button("back", "↶ Undo", "", !ui.ringBack.length) +
        button("fill", symbolSvg("lots", 14) + " Fill", big ? "primary" : "") +
        button("review", "Review", big ? "" : "primary", true) +
        "</div>",
    );
    $("fill").title = "Split into lots and build the best on each";
    on("fill", startFill);
    on("back", () => {
      if (!ui.ringBack.length) return;
      ui.ring = ui.ringBack.pop();
      lotLive();
    });
    on("review", reviewLot);
    lotLive();
    return;
  }
  if (!lot) return;
  const { phase, cost, occupied, ring } = lot;
  appendPanel('<hr><small id="phase"></small>');
  $("phase").textContent =
    (occupied ? "Redevelopment" : "Greenfield") + " · " + phase;
  if (ring)
    appendPanel(row("Site", (area(ring) / 4046.86).toFixed(2) + " acres"));
  if (phase !== "ready") appendPanel(stationArea(lot.p, lot));
  if ((phase === "listed" || phase === "owned") && ring)
    appendPanel(campusRow(lot.p, area(ring) / 4046.86));
  if (phase === "listed" || phase === "owned") {
    const v = impact(ring, false, db, cleared);
    ui.review = v;
    appendPanel(
      impactRows(v) +
        (uplift(lot.p, s.lines, s.month) > 1.005
          ? row(
              "Station premium on land",
              "+" + num((uplift(lot.p, s.lines, s.month) - 1) * 100) + "%",
            )
          : "") +
        (lot.cap || lot.closed ? roadRows(roadWorks(ring)) : "") +
        (members(lot).length > 1 ? row("▦ " + members(lot).length + " · ⇄ " + (lot.links || []).length, "") : "") +
        row("All-in site estimate", money(sumOf(members(lot), "cost") + sumOf(members(lot), "clear"))) +
        '<p class="note">' +
        (ring.every(hasRate)
          ? "Local appraisal sample"
          : ring.some(hasRate)
            ? "Mixed appraisal and location rates"
            : "Modelled location rate") +
        " · Whole buildings highlighted in orange are included. Estimates use your boundary, not legal parcels.</p>",
    );
    if (phase === "listed") {
      appendPanel(
        button("buy", "Acquire · " + money(sumOf(members(lot), "cost")), "primary") +
          button("revise", "Edit boundary"),
      );
      on("revise", () => {
        ui.ring = (lot.whole || ring).slice();
        ui.ringBack = [];
        ui.drawing = true;
        ui.site = null;
        panel();
        map.render();
      });
      on("buy", () => {
        const group = members(lot);
        pay(sumOf(group, "cost"), () => {
          if (group.length > 1) s.nextGroup = (s.nextGroup || 0) + 1;
          for (const v of group) {
            v.phase = "owned";
            if (v.closed && ui.closeStreet) v.keepClosed = true;
            if (group.length > 1) v.group = s.nextGroup;
            s.sites.push(v);
          }
          delete lot.parts;
          delete lot.whole;
        });
      });
    } else {
      appendPanel(
        button(
          "clear",
          (occupied ? "Demolish" : "Prepare land") + " · " + money(sumOf(members(lot), "clear")),
          "primary",
        ),
      );
      on("clear", () => {
        const group = members(lot);
        pay(sumOf(group, "clear"), () => {
          for (const g of group) {
            demolish(g === lot ? v.hits : impact(g.ring, false, db, cleared).hits, g.ring);
            g.phase = "ready";
          }
        });
      });
    }
  } else if (phase === "ready") {
    offerRows(lot);
    designer(lot);
  }
  else {
    appendPanel(
      '<h3 id="projectName"></h3>' +
        row(
          "Storeys · coverage",
          num(lot.plan.stories) + " · " + num(lot.plan.coverage) + "%",
        ) +
        row("Homes · jobs", num(lot.homes) + " · " + num(lot.jobs)) +
        row(
          phase === "open" ? "Income / month" : "Time to open",
          phase === "open"
            ? money(
                now().lots.get(lot)?.net ??
                  earns(now(), lot),
              )
            : lot.opens - s.month + " months",
        ),
    );
    $("projectName").textContent = lot.name;
    // A sky bridge to a building of yours across one street.
    const link = bridgeFrom(lot);
    if (link) {
      appendPanel(button("bridge", symbolSvg("bridge", 14) + " Sky bridge · " + money(link.cost)));
      $("bridge").title = num(link.d) + " m over the street to your " + (link.to.name || "building").toLowerCase();
      on("bridge", () => pay(link.cost, () => addBridge(link)));
    }
  }
}
// Sky bridges: a covered walkway from one of your buildings to another across
// one street (never a main road or highway), 12-45 m long. Real skyways cost
// about $2-5M a span (Minneapolis, Calgary +15): here $0.1M a metre, $2M at
// least. Tenants pay a little more for the link: rent +3% at each end, up to
// two links a building.
const bridgeRate = 0.1,
  bridgeLeast = 2;
function nearestPair(a, b) {
  let best = null;
  const seg = (p, q, r) => {
    const f = lots.foot(q[0], q[1], p);
    return f.q;
  };
  for (const [ra, rb, flip] of [[a, b, false], [b, a, true]])
    for (const p of ra)
      for (let i = 0; i < rb.length; i++) {
        const q = seg(p, [rb[i], rb[(i + 1) % rb.length]]),
          d = distance(p, q);
        if (!best || d < best.d) best = { d, a: flip ? q : p, b: flip ? p : q };
      }
  return best;
}
const linked = (x, y) =>
  (s.bridges || []).some((v) => (distance(v.pa, x.p) < 1 && distance(v.pb, y.p) < 1) || (distance(v.pa, y.p) < 1 && distance(v.pb, x.p) < 1));
function bridgeFrom(lot) {
  if (!lot?.ring || !["building", "open"].includes(lot.phase) || (lot.bridges || 0) >= 2) return null;
  let best = null;
  for (const v of s.sites) {
    if (v === lot || !v.ring || !["building", "open"].includes(v.phase) || (v.bridges || 0) >= 2) continue;
    if (distance(v.p, lot.p) > 250 || linked(lot, v)) continue;
    const pair = nearestPair(lot.ring, v.ring);
    if (!pair || pair.d < 12 || pair.d > 45) continue;
    // Exactly one street between: a local street crossed, no main road or highway.
    const box = bounds([pair.a, pair.b]),
      roadsUnder = streetsIn(box).filter(([x1, y1, x2, y2]) => lots.touches([pair.a, pair.b, pair.a], [x1, y1], [x2, y2], 0));
    if (!roadsUnder.length || roadsUnder.some((r) => r[4] > blocks.width.road)) continue;
    if (!best || pair.d < best.d) best = { ...pair, to: v, from: lot, cost: Math.max(bridgeLeast, bridgeRate * pair.d) };
  }
  return best;
}
function addBridge(link, quiet = false) {
  (s.bridges ||= []).push({ a: link.a.map(Math.round), b: link.b.map(Math.round), pa: link.from.p, pb: link.to.p, cost: link.cost, built: s.month });
  link.from.bridges = (link.from.bridges || 0) + 1;
  link.to.bridges = (link.to.bridges || 0) + 1;
  if (quiet) return;
  sound.play("place");
  notify("Sky bridge · " + money(link.cost));
}
// A sold or rebuilt building's bridges come down.
function dropBridges(site) {
  if (!s.bridges?.length) return;
  s.bridges = s.bridges.filter((v) => {
    const hit = distance(v.pa, site.p) < 1 ? v.pb : distance(v.pb, site.p) < 1 ? v.pa : null;
    if (!hit) return true;
    const other = s.sites.find((x) => distance(x.p, hit) < 1);
    if (other) other.bridges = Math.max(0, (other.bridges || 1) - 1);
    return false;
  });
}
function panel() {
  // Simple hides Expand and Stations; anything that points there opens Build.
  if ((ui.tab === 2 && !has("districts")) || (ui.tab === 5 && !has("detail"))) ui.tab = 0;
  clearSurvey();
  ui.review = null;
  ui.cursor = null;
  timing?.update();
  for (let i = 0; i < 6; i++)
    $("tab" + i).classList.toggle("active", ui.tab === i);
  developBadge();
  $("tabs").parentNode.classList.toggle("wide", ui.tab === 4 || ui.tab === 5);
  deck();
  // Folded: the panel slides away with its content, so the map is clear.
  if (collapsed) return coachUpdate();
  const pos = $("panel").scrollTop,
    outer = $("tabs").parentNode.scrollTop;
  [build, network, expand, land, moneyTab.render, stationsTab.render][ui.tab]();
  $("panel").scrollTop = pos;
  $("tabs").parentNode.scrollTop = outer;
  coachUpdate();
}
function click(p) {
  if ($("planning") && !$("planning").hidden) {
    if (officePick) {const cb=officePick;officePick=null;cb(p);}
    return;
  }
  // Watch: taps only move the map.
  if (watching) return;
  // Travel time: the tap picks the spot instead.
  if (ui.timing) return timing.tap(p);
  if (collapsed) return;
  const k = tile(p),
    mid = k.split(",").map((v) => v * 4000 + 2000);
  if (!inside(mid)) return notify(mapArea ? "Outside your area" : "Outside the Texas study area");
  // Routes may bend over water and, with corridor rights, locked land.
  const free = ui.tab === 0 && (ui.erasing || tunnelling());
  ui.cursor = null;
  if ((ui.tab === 0 || ui.tab === 3) && !free && map.water(p))
    return notify("Choose a site on dry land");
  if (ui.tab === 3 && runwayAt(p))
    return notify(runwayAt(p)[0] + " runway · choose a site beside it.");
  if (ui.tab === 2) {
    // Each tap toggles just the nearest section.
    const old = nearCorridor(p, onScreen(14));
    if (old) {
      if (owns(old.c)) return notify(old.c.name + " · yours");
      ui.lines.has(old.c.id) ? ui.lines.delete(old.c.id) : ui.lines.add(old.c.id);
    } else if (s.owned.includes(k)) return notify("Already yours");
    else ui.picks.has(k) ? ui.picks.delete(k) : ui.picks.add(k);
  } else if (ui.tab === 5) {
    stationsTab.pick((q) => distance(map.screen(q), map.screen(p)), reach * 1.5);
    return;
  } else if (ui.tab === 1 || ui.tab === 4) return void depthTap(p);
  else if (!free && !s.owned.includes(k)) {
    // Rail may reach locked land along a corridor you own: the stop sits on it.
    const old = ui.tab === 0 && d.mode >= 2 && nearCorridor(p, Math.max(60, onScreen(16)), true);
    if (!old) return notify("Locked tile · use Expand to purchase it");
    const found = s.stations.find((a) => distance(map.screen(a.p), map.screen(p)) < reach);
    selectStation(found ? p : old.p);
  } else if (ui.tab === 0) selectStation(p);
  else {
    ui.portfolio = false;
    pickLot(p);
  }
  panel();
  map.render();
}
const inks = ["#ea3c39", "#2367e0", "#098552", "#ffb600", "#9136c6"];
const history = [];
function remember() {
  history.push(structuredClone(s.drawings));
  if (history.length > 20) history.shift();
}
function marker(i) {
  ui.marker = i;
  for (let j = 0; j <= 5; j++) $("pen" + j).classList.toggle("active", j === i);
  canvas.style.cursor = i >= 0 ? "crosshair" : "grab";
  if (i >= 0) ui.ink = $("ink").checked = true;
  kitBusy();
  map.render();
}
// One toolbox button holds the pencil, zoom, home and travel-time tools. It
// opens with a CSS transition (transform/opacity only, style.css).
function toolbox(open) {
  $("toolbox").classList.toggle("open", open);
  $("kit").setAttribute("aria-expanded", open);
  $("kit").title = open ? "Close map tools" : "Map tools";
  $("kit").setAttribute("aria-label", $("kit").title);
  if (!open) pens(false);
  kitBusy();
}
function pens(open) {
  $("markers").classList.toggle("open", open);
  $("pens").classList.toggle("active", open);
  if (!open && ui.marker >= 0) marker(-1);
}
// A dot on the closed toolbox says a tool is still on.
function kitBusy() {
  $("kit").classList.toggle("busy", ui.marker >= 0 || !!(ui.timing || ui.reach));
}
function draw(p) {
  const a = map.world(p);
  if (ui.marker === 5) {
    const next = [];
    for (const [color, ...points] of s.drawings) {
      let part = [];
      for (const v of points) {
        if (distance(p, map.screen(v)) < 15) {
          if (part.length) next.push([color, ...part]);
          part = [];
        } else part.push(v);
      }
      if (part.length) next.push([color, ...part]);
    }
    s.drawings = next;
  } else {
    const path = s.drawings.at(-1);
    if (path.length === 1 || distance(p, map.screen(path.at(-1))) > 1)
      path.push(a);
  }
  map.render();
}
// Track depth: hover a line on a PC, tap it on a phone.
const toLeg = (p, a, b) => {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    t = Math.max(
      0,
      Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1)),
    );
  return Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y);
};
// The line and leg under a screen point, within px pixels.
function trackAt(sp, px) {
  const w = map.world(sp);
  let gap = onScreen(px),
    best = null;
  for (const l of s.lines) {
    if (l.id && l.id === d.editing) continue;
    const legs =
      l.legs?.length === l.points.length - 1
        ? l.legs
        : l.points.slice(1).map((q, i) => [l.points[i], q]);
    legs.forEach((raw, i) => {
      const leg = curve(raw, l.mode);
      for (let j = 1; j < leg.length; j++) {
        const g = toLeg(w, leg[j - 1], leg[j]);
        if (g < gap) ((gap = g), (best = { l, i }));
      }
    });
  }
  return best;
}
let depthTimer = 0;
// Shows the depth of the track at a screen point beside the pointer.
function depthAt(sp, x, y, px) {
  const tag = $("depth"),
    hit = trackAt(sp, px);
  clearTimeout(depthTimer);
  if (!hit) return !(tag.hidden = true);
  const k = kindAt(hit.l, hit.i);
  tag.innerHTML =
    '<span style="color:' +
    ink(hit.l) +
    '">●</span> ' +
    lineName(hit.l) +
    " · " +
    names[k] +
    " <b>" +
    signedHeight(heightAt(hit.l,hit.i)).replace("-", "−") +
    "</b>";
  tag.classList.toggle("under", below(k));
  tag.style.left = x + 16 + "px";
  tag.style.top = y - 12 + "px";
  tag.hidden = false;
  return true;
}
// A tap on track that does nothing else shows its depth for a moment.
function depthTap(p) {
  const sp = map.screen(p),
    shown = depthAt(
      sp,
      sp[0],
      sp[1] + canvas.getBoundingClientRect().top,
      Math.max(10, reach * 0.6),
    );
  if (shown) depthTimer = setTimeout(() => ($("depth").hidden = true), 2500);
  return shown;
}
// Worker and job counts for the 500 m cell under a screen point.
function inspect(at) {
  if (!zoneIndex.size)
    data.zones.forEach((z, i) => zoneIndex.set(z[0] + "," + z[1], i));
  const [x, y] = map.world(at).map((v) => Math.floor(v / 500) * 500 + 250);
  const id = zoneIndex.get(x + "," + y) ?? -1;
  $("inspect").textContent =
    num(data.home[id] || 0) +
    " resident workers · " +
    num((data.work[id] || 0) + (campusZones(data.zones, s).get(id) || 0)) +
    " jobs";
}
// The lot being shaped in Develop takes presses on its corners, + dots,
// edges (mouse) and middle. Returns what was pressed, or null.
function lotPress(q, e) {
  if (
    ui.tab !== 3 ||
    !ui.drawing ||
    ui.fill ||
    ui.ring.length < 3 ||
    collapsed ||
    ui.marker >= 0 ||
    ui.timing
  )
    return null;
  const h = lots.hit(
    ui.ring.map(map.screen),
    q,
    ui.lotGrab,
    e.pointerType === "mouse",
  );
  if (!h) return null;
  const at = map.world(q);
  return {
    ...h,
    at,
    from: ui.ring,
    // A finger rarely lands on the corner itself: it keeps its offset.
    off: h.kind === "corner" ? [0, 1].map((k) => ui.ring[h.i][k] - at[k]) : [0, 0],
    touch: e.pointerType !== "mouse",
  };
}
function lotDrag(h, q) {
  h.arm = false;
  ui.lotDoomed = -1;
  const w = map.world(q);
  if (!h.kept) {
    keepRing();
    h.kept = true;
  }
  if (h.kind === "body")
    ui.ring = lots.shift(h.from, w[0] - h.at[0], w[1] - h.at[1]);
  else {
    // Dragging a + dot or an edge makes a new corner there and moves it.
    if (h.kind !== "corner") {
      h.from = lots.insert(h.from, h.i, w);
      h.kind = "corner";
      h.i++;
      sound.play("place");
    }
    ui.ring = lots.put(h.from, h.i, [w[0] + h.off[0], w[1] + h.off[1]]);
    ui.lotHeld = h.i;
  }
  map.render();
  if (h.touch && h.kind === "corner") loupe(map.screen(ui.ring[h.i]));
  lotUpdate(false);
}
// Puts the lot back as it was before a press that is called off.
function lotDrop(h) {
  if (h.kept) ui.ring = ui.ringBack.pop() || h.from;
  ui.lotHeld = -1;
  loupe(null);
  lotLive();
}
function lotEnd(h, up, dragged, q) {
  // The lift's own spot counts: a busy page may have merged the last moves.
  if (up && dragged) lotDrag(h, q);
  ui.lotHeld = ui.lotDoomed = -1;
  loupe(null);
  if (!up) return lotDrop(h);
  if (h.arm && !dragged) return lotRemove(h);
  if (!dragged && (h.kind === "mid" || h.kind === "edge")) {
    // A tap on a + dot puts a corner at the edge's middle; a click on an
    // edge puts one where it landed.
    const a = ui.ring[h.i],
      b = ui.ring[(h.i + 1) % ui.ring.length],
      p =
        h.kind === "mid"
          ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
          : lots.foot(a, b, h.at).q;
    keepRing();
    ui.ring = lots.insert(ui.ring, h.i, p);
    sound.play("place");
  } else if (dragged) sound.play("place");
  lotLive();
}
function lotRemove(h) {
  if (ui.ring.length <= 3) return notify("A lot keeps three corners.");
  keepRing();
  ui.ring = lots.remove(ui.ring, h.i);
  sound.play("place");
  loupe(null);
  lotLive();
}
// Mouse hover over the lot: the cursor says what a press would do.
let lotCursorSet = false;
function lotCursor(q) {
  const h = lotPress(q, { pointerType: "mouse" });
  if (!h && !lotCursorSet) return;
  lotCursorSet = !!h;
  canvas.style.cursor = !h
    ? ui.marker >= 0
      ? "crosshair"
      : "grab"
    : h.kind === "corner"
      ? "pointer"
      : h.kind === "body"
        ? "move"
        : "copy";
}
// The zoom bubble: a magnified look at the corner under the finger, beside
// it, so the finger doesn't hide where the corner goes. q: the corner on
// screen (canvas pixels), or null to hide it.
let lens, lensAt, lensFrame;
function loupe(q) {
  lensAt = q;
  if (!q) {
    if (lens) lens.hidden = true;
    return;
  }
  if (!lens) {
    lens = document.createElement("canvas");
    lens.id = "loupe";
    lens.setAttribute("aria-hidden", "true");
    document.body.append(lens);
  }
  // After the map has painted this frame.
  if (!lensFrame)
    lensFrame = requestAnimationFrame(() => {
      lensFrame = 0;
      if (!lensAt) return;
      const size = 116,
        zoom = 2,
        dpr = Math.min(2, devicePixelRatio || 1),
        box = canvas.getBoundingClientRect(),
        ratio = canvas.width / Math.max(1, box.width),
        [x, y] = lensAt,
        [left, top] = lots.bubble(
          x + box.left,
          y + box.top,
          size,
          innerWidth,
          innerHeight,
        );
      lens.width = lens.height = size * dpr;
      lens.style.left = left + "px";
      lens.style.top = top + "px";
      lens.hidden = false;
      const g = lens.getContext("2d"),
        span = size / zoom;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = "#f7f6f1";
      g.fillRect(0, 0, size, size);
      g.imageSmoothingEnabled = true;
      g.drawImage(
        canvas,
        (x - span / 2) * ratio,
        (y - span / 2) * ratio,
        span * ratio,
        span * ratio,
        0,
        0,
        size,
        size,
      );
      g.strokeStyle = "#2b2118";
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(size / 2 - 9, size / 2);
      g.lineTo(size / 2 + 9, size / 2);
      g.moveTo(size / 2, size / 2 - 9);
      g.lineTo(size / 2, size / 2 + 9);
      g.stroke();
    });
}
function pointers() {
  let start, last, moved, painting, picking, holding, before, lotHold, lotTimer;
  const tileAt = (q) => tile(map.world(q)).split(",").map(Number);
  const touches = new Map();
  const point = (e) => [
    e.clientX,
    e.clientY - canvas.getBoundingClientRect().top,
  ];
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    start = last = point(e);
    touches.set(e.pointerId, last);
    moved = touches.size > 1;
    if ($("planning") && !$("planning").hidden) { painting=picking=false; return; }
    painting = ui.marker >= 0 && !moved && e.button === 0;
    // Expand: drag picks a rectangle of tiles (Drag to pick on, or Shift on a PC).
    picking =
      ui.tab === 2 &&
      !collapsed &&
      !painting &&
      !moved &&
      e.button === 0 &&
      (ui.lasso || e.shiftKey);
    if (touches.size > 1 && ui.box) {
      ui.box = null;
      panel();
      map.render();
    }
    if (picking) {
      const [x, y] = tileAt(start);
      ui.box = [x, y, x, y, !ui.picks.has(x + "," + y)];
    }
    // Rail bends: drag one, or drag the track to make one.
    if (holding && touches.size > 1) {
      Object.assign(d, before);
      holding = null;
      map.render();
    } else if (lotHold && touches.size > 1) {
      // A second finger zooms instead: the lot goes back as it was.
      lotDrop(lotHold);
      lotHold = null;
    } else if (!painting && !picking && !moved && e.button === 0) {
      holding = grab(start);
      if (holding)
        before = {
          points: d.points.slice(),
          legs: d.legs.slice(),
          kinds: d.kinds?.slice(),
          via: d.via.slice(),
        };
      else lotHold = lotPress(start, e);
      // Long-press a corner and it turns red: lift to remove it, or drag
      // to keep it. A mouse right-clicks instead.
      if (lotHold?.kind === "corner" && lotHold.touch) {
        const h = lotHold;
        clearTimeout(lotTimer);
        lotTimer = setTimeout(() => {
          if (lotHold !== h || moved) return;
          h.arm = true;
          ui.lotDoomed = h.i;
          navigator.vibrate?.(12);
          map.render();
        }, 550);
      }
    }
    if (painting) {
      remember();
      if (ui.marker < 5) s.drawings.push([inks[ui.marker]]);
      draw(last);
    }
  };
  canvas.onpointermove = (e) => {
    if (!touches.has(e.pointerId)) {
      const drafting =
        ui.tab === 0 &&
        !ui.placing &&
        !ui.erasing &&
        !d.editing &&
        d.points.length;
      if (drafting && e.pointerType === "mouse") hover(e, point(e));
      // Hovering track shows how deep it runs.
      // A tapped depth stays up on touch until its timer hides it.
      if (e.pointerType === "mouse")
        if (!drafting && !tunnelling() && ui.marker < 0)
          depthAt(point(e), e.clientX, e.clientY, 8);
        else $("depth").hidden = true;
      if (ui.heat) inspect(point(e));
      if (e.pointerType === "mouse") lotCursor(point(e));
      return;
    }
    const p = point(e);
    if (touches.size === 2) {
      const other = [...touches.keys()].find((k) => k !== e.pointerId),
        o = touches.get(other);
      map.zoom(
        distance(p, o) / Math.max(1, distance(touches.get(e.pointerId), o)),
        o,
      );
    } else if (holding) {
      if (distance(start, p) > 4) moved = true;
      if (moved) {
        moveBend(holding,map.world(p));
        inspectMove(holding.end!=null ? map.world(p) : d.via.at(-1));
      }
    } else if (lotHold) {
      if (distance(start, p) > 4) moved = true;
      if (moved) lotDrag(lotHold, p);
    } else if (picking) {
      if (distance(start, p) > 4) moved = true;
      const [x, y] = tileAt(p);
      if (ui.box && (x !== ui.box[2] || y !== ui.box[3])) {
        ui.box[2] = x;
        ui.box[3] = y;
        panel();
        map.render();
      }
    } else if (painting) {
      const n = Math.ceil(distance(p, last) / 4);
      for (let j = 1; j <= n; j++)
        draw(p.map((v, k) => last[k] + ((v - last[k]) * j) / n));
    } else if (moved || distance(start, p) > 4) {
      moved = true;
      map.pan(p[0] - last[0], p[1] - last[1]);
    }
    touches.set(e.pointerId, p);
    last = p;
  };
  canvas.onpointerup = canvas.onpointercancel = (e) => {
    touches.delete(e.pointerId);
    const hold = holding;
    holding = null;
    const lot = lotHold;
    lotHold = null;
    clearTimeout(lotTimer);
    if (hold && e.type !== "pointerup") {
      Object.assign(d, before);
      map.render();
    }
    if (lot) lotEnd(lot, e.type === "pointerup", moved, point(e));
    else if (hold && e.type === "pointerup" && shaped(hold, before, moved));
    else if (painting) save();
    else if (picking && ui.box && moved && e.type === "pointerup") {
      for (const k of boxed()) ui.box[4] ? ui.picks.add(k) : ui.picks.delete(k);
      ui.box = null;
      panel();
      map.render();
    } else if (!moved && e.type === "pointerup" && e.button === 0) {
      // A tap reads the heatmap cell too, since touch has no hover.
      // A tap on the map folds the toolbox away, and still counts.
      if (ui.marker < 0 && $("toolbox").classList.contains("open"))
        toolbox(false);
      if (ui.heat) inspect(point(e));
      click(map.world(point(e)));
    }
    if (touches.size) last = [...touches.values()][0];
    if (picking && ui.box) {
      ui.box = null;
      map.render();
    }
    painting = picking = false;
    moved = true;
  };
  canvas.onpointerleave = (e) => {
    if (e.pointerType === "mouse") $("depth").hidden = true;
    if (!ui.cursor) return;
    ui.cursor = null;
    $("gain").hidden = true;
    ui.hovered=null;
    if (ui.tab===0 && d.points.length) {
      clearSurvey();
      showSurvey(d,measureBuild(d,edited()));
      if (d.via.length) inspectMove(d.via.at(-1));
    }
    map.render();
  };
  // Right-click a corner of the lot being shaped to remove it.
  canvas.oncontextmenu = (e) => {
    const h = lotPress(point(e), e);
    if (h?.kind !== "corner") return;
    e.preventDefault();
    lotRemove(h);
  };
  canvas.onwheel = (e) => {
    e.preventDefault();
    map.zoom(Math.exp(-Math.sign(e.deltaY) * 0.2), point(e));
  };
}
const vehicle =
  "M6 3h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM4 11h16M8 21l2-4M16 21l-2-4";
const car =
  "M5 17h14M6 17v2M18 17v2M4 17v-5l2-5h12l2 5v5M4 12h16M8 14.5h.01M16 14.5h.01";
// The game's own menu (the header's ≡): field guide, settings, data export,
// reset and the main menu, in every mode.
let officeSpeed = 0,
  officePick = null,
  officeOrigin = null;
function closeOffice() {
  if (!$("planning") || $("planning").hidden) return;
  $("planning").hidden = true;
  officePick = null;
  delete latest.demand;
  ui.flows = ui.compare = null;
  map.render();
  if (!speed && officeSpeed) play(officeSpeed);
}
function office(page = "Demand") {
  if (!sim || !map || !results) return notify("Waiting for the first forecast");
  const box = $("planning");
  if (box.hidden) {
    officeSpeed = speed;
    play(0);
    marker(-1);
  }
  box.hidden = false;
  hold = performance.now() + 20000;
  officePick = null;
  delete latest.demand;
  ui.flows = ui.compare = null;
  map.render();
  const pages = [
    "Demand",
    "Projects",
    "Service",
    "Cities",
    "History",
    "Budget",
  ];
  box.innerHTML =
    '<div class="planHead"><b>Regional planning</b><button id="planClose" aria-label="Close regional planning">×</button></div><nav>' +
    pages
      .map(
        (n) => '<button aria-pressed="' + (page === n) + '">' + n + "</button>",
      )
      .join("") +
    '</nav><div id="planBody"></div>';
  $("planClose").onclick = closeOffice;
  box
    .querySelectorAll("nav button")
    .forEach((b) => (b.onclick = () => office(b.textContent)));
  const el = $("planBody");
  if (page === "Budget") budgetPanel(el, s, results, money);
  else if (page === "Service") {
    serviceDesk(el, {
      graph: data.walk,
      s,
      getStats: () => results.stats,
      getStations: () => results.stations,
      pay,
      refresh,
      money,
      lineName,
      readonly: watching || viewing || !!(daily && over(s)),
    });
  } else if (page === "History") {
    playAtlas(el, s.atlasYears || [], money);
    impacts(el,s,results);
  }
  else if (page === "Demand") {
    demandPanel(el, {
      origin:
        officeOrigin ||
        map.world([canvas.clientWidth / 2, canvas.clientHeight / 2]),
      query: (origin, done) => {
        officeOrigin = origin;
        latest.demand = {
          id: ask({
            kind: "demand",
            state: {
              lines: s.lines,
              sites: s.sites,
              owned: s.owned,
              month: s.month,
              traffic: s.traffic,
              cut: s.cut,
              growth: s.growth,
            },
            origin,
          }),
          done,
          whole: true,
        };
      },
      name: placeName,
      pick: (cb) => {
        officePick = cb;
        notify("Tap the map to choose an origin");
      },
      draw: (origin, rows, selected) => {
        ui.flows = { origin, rows, selected };
        map.render();
      },
    });
  } else if (page === "Projects") {
    const plans = s.alternatives || [];
    ui.compare = plans;
    map.render();
    el.innerHTML =
      "<p>Save up to three forecasts in Build after connecting stations. Estimates use conditions at the time of each study. Opening a study replaces your current sketch.</p>" +
      plans
        .map(
          (v, i) =>
            '<section style="border-left:4px solid ' +
            studyColors[i] +
            '"><b>' +
            (v.option?"Reserved · "+money(v.option)+" · ":"")+
            esc(modes[v.line.mode][0]) +
            " · " +
            v.km.toFixed(1) +
            " km · " +
            v.line.points.length +
            " stops</b><p>" +
            esc(placeName(v.line.points[0])) +
            " → " +
            esc(placeName(v.line.points.at(-1))) +
            " · " +
            readyOn(v.month) +
            "</p>" +
            "<strong>" +
            money(v.cost) +
            " · " +
            v.months +
            " mo · " +
            v.hits +
            " demolitions</strong><p>" +
            num(v.riders) +
            " line rides · " +
            (v.gain >= 0 ? "+" : "") +
            num(v.gain) +
            " network rides/day<br>" +
            signed(v.profit * 12) +
            " / year · " +
            paybackText(v, v.cost) +
            ' payback</p><button data-see="' +
            i +
            '">Locate</button> ' +
            (!viewing && !watching
              ? '<button data-load="' +
                i +
                '">Open in Build</button> <button data-remove="' +
                i +
                '">Remove</button>' +
                (!v.option && v.line.points.length>2 ?
                  '<p>Phase boundary <select aria-label="Split at station">'+
                  v.line.points.slice(1,-1).map((p,k)=>'<option value="'+(k+1)+'">'+(k+2)+' · '+esc(placeName(p))+'</option>').join("")+
                  '</select></p><button data-stage="1">Open phase 1</button> <button data-stage="2">Open phase 2</button>' : '')
              : "") +
            "</section>",
        )
        .join("");
    el.querySelectorAll("[data-see]").forEach(
      (b) => (b.onclick = () => map.frame(plans[b.dataset.see].line.points)),
    );
    el.querySelectorAll("[data-remove]").forEach(
      (b) =>
        (b.onclick = () => {
          const plan = plans[b.dataset.remove];
          // Released corridor land is sold at today's value, less sale costs.
          const back = plan.option ? corridorValue(plan.line) * (1 - rules.saleFee) : 0;
          if (plan.option && !confirm("Release this corridor and sell its land for " + money(back) + "?")) return;
          if (back) s.cash += back;
          plans.splice(+b.dataset.remove, 1);
          save();
          office(page);
        }),
    );
    el.querySelectorAll("[data-stage]").forEach(b=>b.onclick=()=>{
      const section=b.closest("section"), load=section.querySelector("[data-load]");
      load.dataset.split=section.querySelector("select").value;
      load.dataset.second=b.dataset.stage;
      load.click();
    });
    el.querySelectorAll("[data-load]").forEach(
      (b) =>
        (b.onclick = () => {
          const v = plans[b.dataset.load];
          if (
            v.line.points.some(
              (p) => !s.stations.some((q) => distance(q.p, p) < 1),
            )
          )
            return notify(
              "A planned station was removed. Redraw this alignment.",
            );
          closeOffice();
          resetRoute();
          const draft = b.dataset.split ? phaseOf(v.line,+b.dataset.split,b.dataset.second==="2") : v.line;
          Object.assign(d, structuredClone(draft));
          ui.placing = ui.erasing = false;
          ui.confirm = "";
          if (ui.tab !== 0 || collapsed) $("tab0").click();
          panel();
          save();
          map.frame(d.points);
        }),
    );
  } else {
    el.textContent = "Measuring the open network…";
    const id = ask({ kind: "aims", lines: s.lines, owned: s.owned });
    tracking.set(id, (m) => {
      if (!el.isConnected || box.hidden) return;
      if (!m) {
        el.textContent = "Measurement unavailable. Reopen Cities to retry.";
        return;
      }
      const goals = chapters(s, results, m);
      el.innerHTML =
        (watching
          ? '<label>Computer priority <select id="strategy">' +
            Object.entries(strategies)
              .map(([k, n]) => '<option value="' + k + '">' + n + "</option>")
              .join("") +
            "</select></label><p>Applied at the next route decision, within the budget and coverage rules.</p>"
          : "") +
        "<details><summary>Regional milestones · " +
        goals.filter((g) => g[1]).length +
        " / " +
        goals.length +
        "</summary>" +
        goals
          .map(([n, ok]) => "<p>" + (ok ? "✓ " : "○ ") + n + "</p>")
          .join("") +
        "</details>" +
        "<p>Both targets require 50% of resident workers in the 2022 commute data. Near measures 800 m in a straight line. Downtown includes walking and transit within 45 minutes.</p>" +
        m.cities
          .map(
            (c, i) =>
              '<section><button data-city="' +
              i +
              '">' +
              (c.served >= 0.5 && c.downtown >= 0.5 ? "✓ " : "") +
              esc(c.name) +
              "</button>" +
              [
                ["Near", c.served],
                ["Downtown", c.downtown],
              ]
                .map(
                  ([label, n]) =>
                    '<div class="goalMeter">' +
                    label +
                    '<meter min="0" max="1" value="' +
                    n +
                    '"></meter><b>' +
                    esc(shareText(n)) +
                    "</b></div>",
                )
                .join("") +
              "<small>Walk alone " +
              pct(c.walk) +
              " · Transit adds " +
              ((c.downtown - c.walk) * 100).toFixed(1) +
              " pts</small>" +
              (c.gaps.length
                ? "<p>Explore unserved clusters</p>" +
                  c.gaps
                    .map(
                      (g, j) =>
                        '<button data-gap="' +
                        i +
                        "," +
                        j +
                        '">' +
                        num(g[2]) +
                        "</button>",
                    )
                    .join(" ")
                : "") +
              "</section>",
          )
          .join("");
      if (watching) {
        $("strategy").value = s.strategy || "balanced";
        $("strategy").onchange = (e) => {
          s.strategy = e.target.value;
          save();
        };
      }
      el.querySelectorAll("[data-city]").forEach(
        (b) =>
          (b.onclick = () => {
            const c = m.cities[b.dataset.city];
            closeOffice();
            if (watching) {
              bot.fold = true;
              bot.thought = 0;
              think();
            }
            map.view(c.p);
          }),
      );
      el.querySelectorAll("[data-gap]").forEach(
        (b) =>
          (b.onclick = () => {
            const [i, j] = b.dataset.gap.split(",");
            officeOrigin = m.cities[i].gaps[j].slice(0, 2);
            map.view(officeOrigin);
            office("Demand");
          }),
      );
    });
  }
}
function gameMenu() {
  const fixed = dailyMode || viewing || (watching && !takeover);
  const set = settingsDialog({
    locked: fixed,
    sound: false,
    // New settings apply from a fresh start of the game.
    onClose: (changed) => {
      if (!changed) return;
      save();
      location.reload();
    },
  });
  const tile = (id, d, label) => '<button id="' + id + '">' + icon(d) + "<span>" + label + "</span></button>";
  $("help").innerHTML = icon("M4 6h16M4 12h16M4 18h16");
  $("help").title = $("help").ariaLabel = "Menu";
  const box = document.createElement("div");
  box.id = "gameMenu";
  box.hidden = true;
  box.innerHTML =
    '<button id="gm-plan">Regional planning</button><div class="gm-tiles">' +
    tile("gm-guide", "M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18", "Guide") +
    tile("gm-set", "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1", "Settings") +
    tile("gm-data", "M12 3v12M7 10l5 5 5-5M4 19h16", "Export") +
    tile("gm-reset", "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5", "Reset") +
    tile("gm-home", "M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6", "Menu") +
    '</div><div class="gm-data" id="gm-files" hidden>' +
    '<button id="gm-json">JSON</button><button id="gm-years">' +
    icon("M4 20V10M10 20V4M16 20v-8M22 20H2") +
    "Years</button><button id=\"gm-lines\">" +
    icon("M3 7h18M3 12h18M3 17h18") +
    "Lines</button><button id=\"gm-decisions\">" +
    icon("M9 11l3 3 8-8M20 12v7H4V5h11") +
    "Decisions</button></div>";
  document.querySelector("header").after(box);
  $("gm-set").classList.toggle("tuned", set.tuned());
  $("gm-reset").hidden = viewing;
  const close = () => (box.hidden = true);
  on("help", () => {
    box.hidden = !box.hidden;
    $("gm-files").hidden = true;
  });
  addEventListener("pointerdown", (e) => !box.hidden && !box.contains(e.target) && e.target.closest("#help") == null && close());
  document.body.insertAdjacentHTML("beforeend",'<div id="planning" role="region" aria-label="Regional planning" hidden></div>');
  on("gm-plan",()=>{close(); office();});
  // Simple keeps to building and watching: no Regional planning office.
  $("gm-plan").hidden = !has("detail");
  addEventListener("keydown",e=>{if(e.key==="Escape")closeOffice();});
  on("gm-guide", () => {
    close();
    play(0);
    document.querySelector("dialog").showModal();
  });
  on("gm-set", () => (close(), set.open()));
  on("gm-reset", () => (close(), $("reset").click()));
  on("gm-home", () => {
    save();
    location.href = "./";
  });
  on("gm-data", () => {
    $("gm-files").hidden = !$("gm-files").hidden;
    $("gm-decisions").hidden = !ensureLog(s).decisions.length;
  });
  const names = (l) => lineName(l),
    kinds = modes.map((m) => m[0]),
    stamp = () => "right-of-way-" + (sandbox ? "sandbox" : real ? realId : dailyMode ? "daily" : watching ? "watch" : "city") + "-" + (2026 + Math.floor(s.month / 12)) + "-" + String((s.month % 12) + 1).padStart(2, "0"),
    send = async (text, ext, type, what) => {
      const r = await deliver(new Blob([text], { type }), stamp() + (what ? "-" + what : "") + "." + ext, "Right of Way data");
      notify(r === "cancelled" ? "Not exported" : "Exported " + (what || "all data"));
    },
    log = () => withNow(s, now(), names, kinds);
  on("gm-json", () =>
    send(
      toJson(s, log(), { exported: new Date().toISOString(), mode: stamp().split("-")[3], settings: { ...tune } }),
      "json",
      "application/json",
      "",
    ),
  );
  on("gm-years", () => send(toCsv(log().years), "csv", "text/csv", "years"));
  on("gm-lines", () => send(toCsv(log().lines), "csv", "text/csv", "lines"));
  on("gm-decisions", () => send(toCsv(log().decisions), "csv", "text/csv", "decisions"));
}
function setup() {
  // Preserve Space for typing, form controls, and keyboard navigation.
  let keyboardFocus = false;
  addEventListener("pointerdown", () => { keyboardFocus = false; }, true);
  addEventListener("keydown", (e) => {
    if (e.key === "Tab") keyboardFocus = true;
    if (e.code !== "Space" || e.defaultPrevented || e.isComposing ||
        e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    const target = document.activeElement;
    if (target?.isContentEditable || target?.closest("input, textarea, select, [role=textbox]") ||
        (keyboardFocus && target?.closest("button, a")) ||
        document.querySelector('dialog[open], [aria-modal="true"]:not([hidden]), #planning:not([hidden])')) return;
    e.preventDefault();
    if (!e.repeat) play(speed ? 0 : resumeSpeed);
  });
  if (dailyMode) {
    daily = createDaily({
      s,
      $,
      onCity: () => {
        save();
        location.href = modeUrl(location.href, "");
      },
      onAgain: () => {
        resetting = true;
        localStorage.removeItem(key);
        location.reload();
      },
    });
    lookAt();
  }
  document.body.insertAdjacentHTML(
    "beforeend",
    '<div id="gain" class="gain" hidden></div><div id="depth" class="gain depth" hidden></div>',
  );
  shapes = [
    "M4 8a3 3 0 1 0 0-6 3 3 0 1 0 0 6M4 8v6q0 5 5 5h6M16 19a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
    "M3 6h18M3 12h18M3 18h18M7 3v6M16 9v6M10 15v6",
    "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 17h7m-3.5-3.5v7",
    "M2 21h20M4 20V8h6v12M10 20V3h9v17M14 7h1m-1 4h1m-1 4h1",
    "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.8 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v2m0 8v2",
    "M6 3h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM4 11h16M8 21l2-4M16 21l-2-4M8 14h.01M16 14h.01",
  ];
  tabNames = ["Build", "Lines", "Expand", "Develop", "Money", "Stations"];
  // Stations sits after Lines; tab numbers stay as they were.
  $("tabs").innerHTML = [0, 1, 5, 2, 3, 4]
    .map((i) =>
      button("tab" + i, icon(shapes[i]) + "<span>" + tabNames[i] + "</span>"),
    )
    .join("");
  // Simple: no districts to unlock and no station design (modes.mjs).
  if (!has("districts")) $("tab2").hidden = true;
  if (!has("detail")) $("tab5").hidden = true;
  worksBadge();
  // The monthly net in the header opens the Money tab.
  const net = $("net").parentNode;
  net.classList.add("link");
  net.title = "Open Money";
  net.onclick = () => {
    collapsed = false;
    ui.tab = 4;
    panel();
    $("panel").scrollTop = 0;
  };
  shapes.forEach((_, i) =>
    on("tab" + i, () => {
      collapsed = ui.tab === i && !collapsed;
      // A reviewed lot not yet bought goes back to shaping.
      if (ui.tab === 3 && i !== 3 && ui.site?.phase === "listed") {
        ui.ring = ui.site.ring.slice();
        ui.ringBack = [];
        ui.drawing = true;
        ui.site = null;
      }
      ui.tab = i;
      marker(-1);
      panel();
      $("panel").scrollTop = 0;
      $("tabs").parentNode.scrollTop = 0;
    }),
  );
  on("deck", () => {
    collapsed = !collapsed;
    panel();
  });
  if (s.coached && localStorage.getItem("right-of-way.panel") === "folded") {
    collapsed = folded = true;
    // Start folded without playing the fold.
    document.body.classList.add("folded", "still");
    requestAnimationFrame(() =>
      requestAnimationFrame(() => document.body.classList.remove("still")),
    );
  }
  $("pens").innerHTML = icon("M3 21l3-1 13-13-2-2L4 18zM15 5l2 2");
  $("markers").innerHTML =
    inks
      .map((col, i) => button("pen" + i, '<i style="--c:' + col + '"></i>'))
      .join("") +
    button("pen5", icon("M3 15 15 3l7 7-11 11H8zM7 11l8 8M10 21h12")) +
    button("undo", icon("M9 4 3 10l6 6M3 10h12a5 5 0 0 1 0 10h-3")) +
    button("wipe", "Clear all");
  ["Red", "Blue", "Green", "Yellow", "Purple", "Eraser"].forEach((name, i) => {
    $("pen" + i).title = i === 5 ? name : name + " marker";
    $("pen" + i).setAttribute("aria-label", $("pen" + i).title);
    on("pen" + i, () => marker(ui.marker === i ? -1 : i));
  });
  $("pens").title = "Sketch on the map";
  $("pens").setAttribute("aria-label", $("pens").title);
  // The pencil opens the colours beside the toolbox.
  on("pens", () => pens(!$("markers").classList.contains("open")));
  $("kit").innerHTML = icon(
    "M3 9h18v10H3zM8 9V6a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v3M3 13h7M14 13h7M10 12h4v3h-4z",
  );
  on("kit", () => toolbox(!$("toolbox").classList.contains("open")));
  toolbox(false);
  $("undo").title = "Undo drawing";
  on("undo", () => {
    if (history.length) {
      s.drawings = history.pop();
      save();
      map.render();
    }
  });
  on("wipe", () => {
    if (confirm("Clear all planning drawings?")) {
      remember();
      s.drawings = [];
      save();
      map.render();
    }
  });
  timing = createTiming({
    ui,
    $,
    icon,
    request: travelTime,
    lines: () => s.lines,
    plan: () =>
      ui.tab === 0 && d.points.length > 1 ? withDraft().lines : null,
    opts: () => ({
      owned: s.owned,
      sites: s.sites
        .filter((v) => v.phase === "open" && v.jobs)
        .map(({ phase, p, jobs, occupancy }) => ({ phase, p, jobs, occupancy }))
        .concat(openCampuses(s)),
    }),
    render: () => {
      kitBusy();
      map.render();
    },
  });
  // Picking the travel-time spot needs the map clear.
  const clockTap = $("clock").onclick;
  $("clock").onclick = (e) => {
    clockTap(e);
    if (ui.timing) toolbox(false);
  };
  on("plus", () => map.zoom(1.5));
  on("minus", () => map.zoom(1 / 1.5));
  on("center", () => {
    if (dailyMode) return lookAt();
    if (s.home && !agency) {
      map.view(s.home.p);
      const i = [...$("city").options].findIndex((o) => o.text === s.home.name);
      if (i >= 0) $("city").selectedIndex = i;
      return;
    }
    map.go(agency?.home || 0);
    $("city").selectedIndex = agency?.home || 0;
  });
  if (s.home && !agency) {
    $("center").title = "Return to " + s.home.name;
    map.view(s.home.p);
    const i = [...$("city").options].findIndex((o) => o.text === s.home.name);
    if (i >= 0) $("city").selectedIndex = i;
  }
  $("city").onchange = () => map.go($("city").selectedIndex);
  // San Antonio for VIA: the map opens on the agency's city.
  if (agency?.home) {
    map.go(agency.home);
    $("city").selectedIndex = agency.home;
  }
  $("layers").innerHTML =
    icon("M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5") + "Layers";
  // Ridership view (Realistic): riders on each stretch from the last forecast.
  $("ridersRow").hidden = !has("ridership");
  ui.loads = () => results?.stats?.map((t) => t.loads);
  on("layers", () => ($("legend").hidden = !$("legend").hidden));
  $("rails").checked = ui.rails;
  showRails();
  for (const name of [
    "grid",
    "ink",
    "actual",
    "opacity",
    "heat",
    "rails",
    "limits",
    "relief",
    "showLines",
    "showStations",
    "showVehicles",
    "showSites",
    "riders",
  ])
    $(name).oninput = (e) => {
      ui[name] =
        name === "opacity"
          ? e.target.value / 100
          : name === "heat"
            ? e.target.value
            : e.target.checked;
      if (name === "rails") {
        localStorage.setItem("right-of-way.rails", ui.rails ? "on" : "off");
        showRails();
      }
      // Elevation: the same heights that price track, drawn once when first shown.
      if (name === "relief" && ui.relief && !reliefMade) {
        const r = relief();
        if (!r) {
          ui.relief = e.target.checked = false;
          return notify("Elevation didn't load. Try again later.");
        }
        reliefMade = true;
        map.relief(r);
      }
      if (name === "limits" && ui.limits && !limitsLoaded) {
        limitsLoaded = true;
        file("limits.json")
          .then((list) => map.limits(list))
          .catch(() => ((limitsLoaded = false), notify("City limits didn't load. Try again later.")));
      }
      if (!ui.ink) marker(-1);
      $("inspect").hidden = !ui.heat;
      if (name === "heat" && ui.heat)
        $("inspect").textContent = matchMedia("(hover: none)").matches
          ? "Tap a cell for its counts"
          : "Point at a cell for its counts";
      map.render();
    };
  const speaker = () => {
    const off = sound.muted;
    $("sound").innerHTML = icon(
      "M11 5 6 9H3v6h3l5 4z" +
        (off
          ? "M16 9l5 6M21 9l-5 6"
          : "M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"),
    );
    $("sound").title = off ? "Sound off" : "Sound on";
    $("sound").setAttribute("aria-label", "Sound");
    $("sound").setAttribute("aria-pressed", String(!off));
  };
  speaker();
  on("sound", () => {
    sound.toggle();
    speaker();
    sound.play("place");
  });
  // Browsers start audio only after a tap, so wake it on the first one.
  addEventListener("pointerdown", () => sound.prime(), { once: true });
  gameMenu();
  on("close", () => document.querySelector("dialog").close());
  document.querySelector("dialog").addEventListener("close", coachUpdate);
  on("coachSkip", () => {
    s.coached = true;
    coachUpdate();
  });
  // Sandbox in and out: the header button and the guide's button.
  document.body.classList.toggle("sandbox", sandbox);
  document.body.classList.toggle("simple", simple);
  document.body.classList.toggle("viewing", viewing);
  const swap = () => {
    save();
    // A shared network goes back to the city, without the link.
    location.href = modeUrl(
      viewing ? location.href.split("#")[0] : location.href,
      sandbox ? "" : "sandbox",
    );
  };
  // Watch in and out: the eye in the header.
  document.body.classList.toggle("watching", watching);
  $("watch").innerHTML = watching
    ? icon("M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6")
    : icon("M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6");
  $("watch").title = $("watch").ariaLabel = watching
    ? "Back to my city"
    : "Watch · the computer plays its own city";
  const go = (mode) =>
    (location.href = modeUrl(viewing ? location.href.split("#")[0] : location.href, mode));
  on("watch", () => {
    save();
    // From your own city it asks first: the computer can take it over.
    // A scenario taken over goes back to that scenario.
    if (takeover) {
      const url = new URL(location.href);
      url.searchParams.delete("watch");
      return (location.href = cityAddress(url));
    }
    if (watching || viewing || sandbox || dailyMode || !saves) return go(watching ? "" : "watch");
    $("takeBox").hidden = false;
    $("takeGo").focus();
  });
  on("takeNo", () => ($("takeBox").hidden = true));
  on("takeOwn", () => go("watch"));
  on("takeGo", async () => {
    $("takeGo").disabled = true;
    write();
    try {
      await backup(localStorage, areaMode(real ? realId : "city"), JSON.stringify(s), "takeover");
    } catch {
      $("takeGo").disabled = false;
      return notify("Couldn't back up your city. Nothing changed.");
    }
    // Scenarios keep their own address: only the watch mark is added.
    const url = new URL(location.href);
    url.searchParams.set("watch", "mine");
    location.href = cityAddress(url);
  });
  // Daily map in and out: the header calendar and the guide's button.
  document.body.classList.toggle("daily", dailyMode);
  const toDaily = () => {
    save();
    location.href = modeUrl(
      viewing ? location.href.split("#")[0] : location.href,
      dailyMode ? "" : "daily",
    );
  };
  $("daily-go").innerHTML = dailyMode
    ? icon("M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6")
    : icon("M4 6h16v14H4zM4 10h16M8 3v4M16 3v4");
  $("daily-go").title = $("daily-go").ariaLabel = dailyMode
    ? "Back to my city"
    : "Daily map · same start for everyone";
  on("daily-go", toDaily);
  // Saves: three slots and the automatic backups (saves-ui.mjs).
  if (saves) {
    $("saves-go").innerHTML = icon(disk);
    on("saves-go", () => saves.open());
    // ?saves from the main menu opens the panel once.
    if (new URLSearchParams(location.search).has("saves")) {
      const url = new URL(location.href);
      url.searchParams.delete("saves");
      window.history.replaceState(null, "", cityAddress(url));
      setTimeout(() => saves.open());
    }
    saves.start({
      getJson: () => JSON.stringify(s),
      onLoad: () => {
        resetting = true;
        location.reload();
      },
    });
  } else $("saves-go").hidden = true;
  $("day-go").textContent = dailyMode ? "Back to my city" : "Daily map";
  on("day-go", toDaily);
  if (mapArea) {
    $("where").textContent = mapArea.name;
    // The map's towns to jump to (map.mjs places), then the whole map.
    for (const n of document.querySelectorAll(".gnote")) n.innerHTML = n.innerHTML.replace("~150k homes", "~" + Math.max(1, Math.round(150 * growthScale)) + "k homes");
    $("city").innerHTML = [...mapPlaces.map((p) => p[0]), "Whole map"].map((n) => "<option>" + esc(n) + "</option>").join("");
    $("daily-go").hidden = $("real-go").hidden = $("day-go").hidden = true;
    for (const id of ["real-capmetro", "real-via"]) if ($(id)) $(id).hidden = true;
  }
  if (dailyMode) {
    $("where").textContent = "#" + s.daily.n + " · " + s.daily.place;
    $("reset").textContent = "Restart today's map";
  }
  // Real networks: the bus in the header, and the guide's two buttons.
  document.body.classList.toggle("real", real);
  $("real-go").innerHTML = real
    ? icon("M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6")
    : icon("M6 4h12a2 2 0 0 1 2 2v10H4V6a2 2 0 0 1 2-2M4 11h16M8 19v2M16 19v2M4 16h16v3H4z");
  $("real-go").title = $("real-go").ariaLabel = real
    ? "Back to my city"
    : "Real networks · CapMetro or VIA today";
  const toReal = (id) => () => {
    save();
    location.href = realUrl(viewing ? location.href.split("#")[0] : location.href, id);
  };
  on("real-go", real ? toReal("") : () => {
    document.querySelector("dialog").showModal();
    $("real-help").scrollIntoView();
  });
  on("real-capmetro", toReal(realId === "capmetro" ? "" : "capmetro"));
  on("real-via", toReal(realId === "via" ? "" : "via"));
  if (real) {
    $("real-" + realId).textContent = "Back to my city";
    $("where").textContent = agency.name + " · " + agency.city;
    $("reset").textContent = "Restart " + agency.name;
  }
  $("sandbox").innerHTML = sandbox
    ? icon("M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6")
    : icon("M4 20h16M6 20l2-9h8l2 9M9 11V7a3 3 0 0 1 6 0v4");
  $("sandbox").title = $("sandbox").ariaLabel = sandbox
    ? "Back to my city"
    : "Sandbox · design with no budget";
  on("sandbox", swap);
  $("mode").textContent = sandbox ? "Back to my city" : "Open sandbox";
  on("mode", swap);
  if (sandbox) $("reset").textContent = "Clear sandbox";
  $("reset").hidden = viewing;
  if (viewing) showShared();
  else if (shared?.error) {
    notify("That share link couldn't be opened");
    window.history.replaceState(null, "", cityAddress(new URL(location.href.split("#")[0])));
  }
  // A share link pasted into this tab opens too.
  addEventListener("hashchange", () => {
    if (!hasLink(location.hash)) return;
    save();
    location.reload();
  });
  on("reset", () => {
    if (
      confirm(
        real
          ? "Start " + agency.name + " again from today's network? Your city is not touched."
          : sandbox
          ? "Clear the sandbox and start a blank one? Your city is not touched."
          : dailyMode
            ? "Start today's map again? Only your first finished run is scored. Your city is not touched."
            : "Delete your local Right of Way save and start again?",
      )
    ) {
      resetting = true;
      localStorage.removeItem(key);
      location.reload();
    }
  });
  pointers();
  // Read-only look at the lot being shaped, for the browser checks: corners
  // in page pixels, and world points in page pixels.
  const page = (p) => {
    const r = canvas.getBoundingClientRect(),
      [x, y] = map.screen(p);
    return [x + r.left, y + r.top];
  };
  window.__rightOfWayLot = {
    state: () => ({
      drawing: ui.drawing,
      ring: ui.ring.map(page),
      world: ui.ring.map((p) => p.slice()),
      text: ui.lotText,
      issue: ui.lotIssue,
      back: ui.ringBack.length,
      site: ui.site?.phase || "",
      cut: ui.cut ? [ui.cut.parts.length, ui.cut.links.length] : null,
      pieces: ui.site ? members(ui.site).length : 0,
      bridges: (s.bridges || []).length,
      fill: ui.fill && {
        busy: ui.fill.busy,
        n: ui.fill.n,
        built: ui.fill.rows.length,
        cost: ui.fill.sum?.cost || 0,
        by: ui.fill.sum?.by || [],
        lots: ui.fill.lots.map((l) => ({ p: page(l.p), use: l.use })),
      },
      sites: s.sites.map((v) => [v.phase, v.plan?.use ?? -1, v.group || 0]),
      stars: (ui.areas || []).filter((a) => a.star).map((a) => [a.star, !!a.meets]),
    }),
    at: page,
  };
  watchUpdates();
  play(0);
  if (watching) {
    // Watch starts at full speed, framed on downtown Austin.
    map.focus([homePoint()]);
    map.zoom(0.3);
    const wait = () => (hold = performance.now() + 20000);
    canvas.addEventListener("pointerdown", wait);
    canvas.addEventListener("wheel", wait, { passive: true });
    $("think").hidden = false;
    // Finances: the Money tab, to read only, over the map.
    $("ledger").innerHTML = icon(coins);
    on("ledger", () => {
      const open = document.body.classList.toggle("ledger");
      $("ledger").setAttribute("aria-pressed", String(open));
      if (open) {
        ui.tab = 4;
        collapsed = false;
        document.body.classList.remove("folded");
        panel();
      }
    });
    window.__rightOfWayWatch = () => ({ map: bot.aims?.map ?? null, access: bot.aims?.access ?? null, sites: (s.sites || []).length, spentBlocks: s.spentBlocks || 0, spentLines: s.spentLines || 0, closed: s.closed || [], built: s.builtLog || [], fares: s.fareChanges || 0, cash: s.cash, debt: s.debt || 0, net: seen()?.net ?? null, rides: seen()?.rides ?? null, fleet: (seen()?.stats || []).reduce((a, v) => a + (v.fleet || 0), 0), count: s.lines.length, say: bot.say, save: bot.save, need: (bot.need || []).length, cities: ui.cityGoals || [], hsr: (bot.aims?.hsr || []).map((h) => h.ok), wet: s.lines.filter((l) => (l.legs || []).some((leg, i) => waterBlock([curve(leg, l.mode)], l.mode, kindAt(l, i), wetAt))).length, wetStops: s.lines.reduce((a, l) => a + l.points.filter((p) => wetAt(p)).length, 0), decisions: (s.log?.decisions || []).slice(-80), years: (s.log?.years || []).slice(-12), spikes, log: bot.log, ms: bot.ms, slow: bot.slow, next: bot.next, busy: bot.busy, month: s.month, kinds: s.lines.concat(s.works || []).map((l) => [l.mode, ...(l.kinds || [])].join()) });
    // After the first forecast, which runs once setup is done.
    setTimeout(autoplay, 500);
    play(2);
    setInterval(tour, 9000);
  }
  // New players start with the guide open.
  if (fresh) document.querySelector("dialog").showModal();
  setInterval(dial, 250);
  dial();
  setInterval(() => {
    if (!speed || speed === 3) return;
    tickAt = performance.now();
    if (++elapsed >= (speed === 1 ? 5 : 1)) {
      elapsed = 0;
      const t0 = performance.now();
      month();
      spike("month", t0);
    }
  }, 1000);
}
// Share: a link with the network and its stats packed in. Phones get the
// share sheet; elsewhere the link is copied.
async function shareNetwork() {
  const r = now(),
    text = blurb(shareStats(s, r));
  let url;
  try {
    url = linkFor(location.href, await encode(pack(s, r)));
  } catch {
    return notify("This browser can't make share links");
  }
  if (navigator.share && matchMedia("(pointer: coarse)").matches)
    try {
      return await navigator.share({ title: "Right of Way", text, url });
    } catch (e) {
      if (e?.name === "AbortError") return;
    }
  try {
    await navigator.clipboard.writeText(url);
    notify(
      url.length > 8000
        ? "Link copied · long link, some apps may cut it short"
        : "Link copied",
    );
  } catch {
    prompt("Copy this link", url);
  }
}
// Save the network as a picture or a short GIF of the trains running. Phones
// get the share sheet; elsewhere the file downloads. A file that took too
// long to make for the share sheet waits on its button for one more tap.
let making = false,
  kept = null;
// A small button beside Share; reads Send while its file waits for a tap.
const saveButton = (kind, face, title) =>
  '<button id="' +
  kind +
  '" class="share save' +
  (kept?.kind === kind ? " ready" : "") +
  '" title="' +
  title +
  '" aria-label="' +
  title +
  '">' +
  face +
  (kept?.kind === kind ? "<span>Send</span>" : "") +
  "</button>";
async function saveMap(kind) {
  if (making) return;
  const name = "right-of-way." + kind;
  if (kept?.kind === kind) {
    const blob = kept.blob;
    kept = null;
    if (ui.tab === 1) panel();
    return deliver(blob, name).then((how) => {
      if (how === "saved") notify(kind === "gif" ? "GIF saved" : "Picture saved");
    });
  }
  making = true;
  kept = null;
  $(kind)?.classList.add("busy");
  try {
    const st = shareStats(s, now());
    const blob =
      kind === "gif"
        ? await clip(map, sync, s, st, (f) =>
            notify("Making GIF · " + Math.round(f * 100) + "%"),
          )
        : await still(map, sync, s, st);
    if (!blob) return notify("Build a line first");
    const how = await deliver(blob, name);
    if (how === "tap") {
      kept = { kind, blob };
      notify(kind === "gif" ? "GIF ready · tap Send GIF" : "Picture ready · tap Send");
      if (ui.tab === 1) panel();
    } else if (how === "saved")
      notify(kind === "gif" ? "GIF saved" : "Picture saved");
  } catch (e) {
    console.error(e);
    notify("This browser couldn't make the " + (kind === "gif" ? "GIF" : "picture"));
  } finally {
    making = false;
    $(kind)?.classList.remove("busy");
  }
}
// The card over a shared network: its stats as sent, Remix and close.
function showShared() {
  const st = shared.stats,
    chip = (d, v, unit, title) =>
      '<span title="' +
      title +
      '">' +
      (d ? icon(d) : "") +
      "<b>" +
      v +
      "</b><small>" +
      unit +
      "</small></span>";
  const el = $("shared");
  el.innerHTML =
    '<div class="chips">' +
    chip(rider, num(st.rides), "rides", "Weekday rides when shared") +
    chip(
      coins,
      (st.net >= 0 ? "+" : "") + money(st.net),
      "/mo",
      "Monthly net when shared",
    ) +
    chip("", st.lines, st.lines === 1 ? "line" : "lines", "Lines") +
    chip("", st.stops, "stops", "Stations") +
    chip("", st.km.toFixed(1), "km", "Route length") +
    chip("", readyOn(st.month), st.sandbox ? "sandbox" : "", "Date when shared") +
    "</div>" +
    button("remix", "Remix", "primary") +
    button("unshare", "×");
  $("unshare").title = $("unshare").ariaLabel = "Back to my city";
  $("remix").title = "Copy into your sandbox to change it";
  el.hidden = false;
  on("remix", remix);
  on("unshare", () =>
    location.assign(switchTo(location.href.split("#")[0], false)),
  );
}
// Remix: this copy becomes the sandbox. The city save is never touched.
function remix() {
  let had = 0;
  try {
    had = JSON.parse(localStorage.getItem(sandboxKey))?.lines?.length || 0;
  } catch {}
  if (
    had &&
    !confirm(
      "Replace your sandbox (" +
        had +
        (had === 1 ? " line" : " lines") +
        ") with this network? Your city is not touched.",
    )
  )
    return;
  try {
    localStorage.setItem(sandboxKey, JSON.stringify(prepare(s)));
  } catch {
    return notify("Storage unavailable. The remix cannot be saved.");
  }
  location.assign(switchTo(location.href.split("#")[0], true));
}
// Offers a reload when a new version is deployed while the game is open.
function watchUpdates() {
  const box = $("update");
  const updates = makeUpdateWatcher({
    onUpdate: () => (box.hidden = false),
  });
  on("reload", () => {
    save();
    location.reload();
  });
  on("later", () => (box.hidden = true));
  // A backup picked in the saves panel after the crash (saves-ui.mjs).
  if (recovering && restored === "loaded")
    notify("Backup loaded" + (setAside ? "; the route it had open is set aside." : "."));
  else if (recovering)
    notify(
      "Right of Way closed unexpectedly last time. Your city is kept" +
        (setAside ? "; the route you had open is set aside." : "."),
    );
  else if (mended) notify("Some track in your save was out of step and has been mended.");
  updates.check({ force: true });
  setInterval(() => updates.check(), 5 * 60 * 1000);
  addEventListener("focus", () => updates.check());
  addEventListener("online", () => updates.check());
  window.__rightOfWay = {
    checkForUpdate: () => updates.check({ force: true }),
  };
}
addEventListener("pagehide", save);
// Watch holds saves back a few seconds: write what is waiting now.
addEventListener("pagehide", write);
// Leaving the page normally clears the boot mark; a crash leaves it.
addEventListener("pagehide", () => {
  try {
    if (localStorage.getItem(bootMark) === key) localStorage.removeItem(bootMark);
  } catch {}
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) write();
  else if (window.__rightOfWay) window.__rightOfWay.checkForUpdate();
});
start().catch((e) => {
  console.error(e);
  $("notice").textContent = "Could not load the regional map. Reload to retry.";
});
