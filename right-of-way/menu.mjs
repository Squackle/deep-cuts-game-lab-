// Right of Way's main menu: pick a region and a start town, carry on or start
// a city, open any mode, and tune the game in Settings. It loads only small
// modules, so it shows at once; the game itself loads after a choice.
import { region } from "./region.mjs";
import { number, today } from "./days.mjs";
import { backup, forgetArea, wipe } from "./saves.mjs";
import { clean, presetOf, presets, readSettings, steps, writeSettings } from "./settings.mjs";
import { drop, openDraw, readList } from "./draw.mjs";
import { readMode, writeMode } from "./modes.mjs";

// The same keys as sandbox.mjs (careerKey) and game.mjs (start town), kept
// here so the menu doesn't load the engine. A test checks they match.
export const careerKey = "right-of-way.tx.1";
export const startKey = "right-of-way.start";
const soundKey = "right-of-way.sound";

// Regions with complete, reliable data. Each needs its own map files, so a
// region joins this list only once its data is built (any-city plan).
export const regions = [
  {
    id: "tx",
    name: "Austin · San Antonio",
    state: "TX",
    counties: region.counties.length,
    towns: region.towns,
    rings: region.rings,
    bounds: region.bounds,
  },
];
// Towns big enough to start in: 10,000 people or more, biggest first.
export const starts = (r) =>
  r.towns
    .filter((t) => t[3] >= 10000)
    .sort((a, b) => b[3] - a[3])
    .map(([name, x, y, people]) => ({ name, p: [x, y], people }));

const $ = (id) => document.getElementById(id);
const esc = (t) =>
  String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const icon = (d, size = 22) =>
  '<svg aria-hidden="true" width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  d +
  '"/></svg>';
const paths = {
  play: "M7 4l13 8-13 8z",
  plus: "M12 5v14M5 12h14",
  sandbox: "M4 20h16M6 20l2-9h8l2 9M9 11V7a3 3 0 0 1 6 0v4",
  daily: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  bus: "M6 4h12a2 2 0 0 1 2 2v10H4V6a2 2 0 0 1 2-2M4 11h16M8 19v2M16 19v2M4 16h16v3H4z",
  watch: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6",
  saves: "M5 3h11l3 3v15H5zM8 3v5h7V3M8 21v-7h8v7",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  crane: "M4 21h8M7 21V4l13 3M7 4l5 3M20 7v4M18 11h4v3h-4zM7 9h5",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
  coins:
    "M4 7c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3M4 7v5c0 1.7 3.6 3 8 3s8-1.3 8-3V7M4 12v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5",
  rider: "M9 7a3 3 0 1 0 6 0a3 3 0 1 0-6 0M5 21v-1a7 7 0 0 1 14 0v1",
  grant: "M3 21h18M5 21V10M9 21V10M15 21V10M19 21V10M2 10l10-6 10 6z",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 7v5l3 2",
  sound: "M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11",
  mute: "M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6",
  easy: "M4 20c0-9 6-15 16-16-1 10-7 16-16 16zM4 20l9-9",
  real: "M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11zM12 10h.01",
  hard: "M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 3 3 5 1-3 0-6 1-9z",
  pen: "M4 20l4-1 11-11-3-3L5 16zM14 6l3 3",
  x: "M6 6l12 12M18 6L6 18",
  reset: "M4 12a8 8 0 1 0 2.4-5.7M4 4v5h5",
  bin: "M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3",
  // Simple and Realistic modes (modes.mjs).
  simple: "M12 3l2.4 5.6L20 11l-5.6 2.4L12 19l-2.4-5.6L4 11l5.6-2.4z",
  realistic: "M3 21h18M5 21V11M10 21V6M15 21V13M20 21V8",
};
// The two ways to play a new city.
export const modeNames = { simple: "Simple", real: "Realistic" };
// A drawn area's outline ([lon, lat] points) as a small map, like mapSvg.
function areaSvg(ring) {
  const lat0 = ring.reduce((a, p) => a + p[1], 0) / (ring.length || 1),
    c = Math.cos((lat0 * Math.PI) / 180),
    pts = ring.map(([lon, lat]) => [lon * c * 1000, -lat * 1000]),
    xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]),
    l = Math.min(...xs),
    tp = Math.min(...ys),
    w = Math.max(...xs) - l || 1,
    h = Math.max(...ys) - tp || 1;
  return (
    '<svg class="mmap" viewBox="' +
    [l - w * 0.1, tp - h * 0.1, w * 1.2, h * 1.2].join(" ") +
    '" aria-hidden="true"><path d="' +
    pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join("") +
    'Z"/></svg>'
  );
}

// People as "1.5M" or "135k".
export const short = (n) =>
  n >= 1e6 ? +(n / 1e6).toFixed(1) + "M" : n >= 1e3 ? Math.round(n / 1e3) + "k" : String(n);
// Money in $M as "$850M" or "$1.2B".
const cashText = (m) => (m >= 1000 ? "$" + +(m / 1000).toFixed(1) + "B" : "$" + m + "M");
const times = (v) => "×" + v;
const show = {
  cost: times,
  prices: (v) => (v === "us" ? "US" : "Nordic"),
  cash: cashText,
  riders: times,
  grants: (v) => (v ? times(v) : "None"),
  time: times,
};

// What the saved city shows on Continue: its date and lines.
export function summary(json) {
  // Deflated or moved to IndexedDB to make room (saves.mjs writeLive): it's
  // there, but its details aren't read here.
  if (json === "idb" || json?.startsWith?.("z.")) return { date: "Saved city", lines: 0, home: null };
  try {
    const s = JSON.parse(json);
    if (!s || !Array.isArray(s.lines)) return null;
    const date = new Date(2026, s.month || 0, 1).toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
    });
    return { date, lines: s.lines.length, home: s.home?.name || null, mode: s.mode === "simple" ? "simple" : "real" };
  } catch {
    return null;
  }
}

// The region's outline and towns as a small map.
function mapSvg(r, pick) {
  const [l, t, rt, b] = r.bounds,
    w = rt - l,
    h = b - t;
  const outline = r.rings
    .map((ring) => {
      let d = "";
      for (let i = 0; i < ring.length; i += 2) d += (i ? "L" : "M") + ring[i] + " " + ring[i + 1];
      return d + "Z";
    })
    .join("");
  const dots = starts(r)
    .map(
      (c) =>
        '<circle data-town="' +
        esc(c.name) +
        '" cx="' +
        c.p[0] +
        '" cy="' +
        c.p[1] +
        '" r="' +
        Math.round(700 + Math.sqrt(c.people) * 4.2) +
        '"' +
        (c.name === pick ? ' class="on"' : "") +
        "/>",
    )
    .join("");
  return (
    '<svg class="mmap" viewBox="' +
    [l - 4000, t - 4000, w + 8000, h + 8000].join(" ") +
    '" role="img" aria-label="' +
    esc(r.name) +
    '"><path d="' +
    outline +
    '"/>' +
    dots +
    "</svg>"
  );
}

// A yes/no sheet: icon, one line, Cancel and a red button. Resolves true on yes.
function ask(d, text, yes) {
  document.getElementById("m-ask")?.remove();
  document.body.insertAdjacentHTML(
    "beforeend",
    '<dialog id="m-ask">' +
      icon(d, 30) +
      "<p>" +
      esc(text) +
      '</p><div><button data-v="">Cancel</button><button data-v="1" class="mdanger">' +
      esc(yes) +
      "</button></div></dialog>",
  );
  const box = document.getElementById("m-ask");
  return new Promise((ok) => {
    box.onclick = (e) => {
      const b = e.target.closest("button");
      if (b || e.target === box) box.close(b?.dataset.v || "");
    };
    box.addEventListener("close", () => (ok(box.returnValue === "1"), box.remove()), { once: true });
    box.showModal();
  });
}

export function startMenu({ store = localStorage, go = (url) => location.assign(url) } = {}) {
  const el = $("menu");
  const r = regions[0];
  // Areas drawn on this device (draw.mjs), and the one picked, if any.
  const areas = readList(store);
  let chosen = null;
  const towns = starts(r);
  let saved = null;
  try {
    saved = store.getItem(careerKey);
  } catch {}
  const info = saved ? summary(saved) : null;
  let pick = towns.find((t) => t.name === info?.home) || towns.find((t) => t.name === "Austin") || towns[0];
  const day = number(today());
  // Simple or Realistic for a new city: the last pick, Simple at first.
  let mode = readMode(store) || "simple";
  const url = (flag) => location.pathname + "?" + flag;

  const tile = (id, d, label, extra = "") =>
    '<button id="' + id + '" class="mtile">' + icon(d, 24) + "<span>" + label + extra + "</span></button>";
  el.innerHTML =
    '<div class="mtop"><a href="/" class="mback" title="Game Lab" aria-label="Back to Game Lab">‹</a>' +
    '<div class="mlogo"><svg viewBox="0 0 40 40" width="34" aria-hidden="true"><rect width="40" height="40" rx="10" fill="#ff693d"/><path d="M9 36V22Q9 18 13 15L26 4M20 36V27Q20 24 23 21L36 10" fill="none" stroke="white" stroke-width="5"/><circle cx="20" cy="29" r="5" stroke="white" stroke-width="3" fill="#ff693d"/></svg><h1>Right of Way</h1></div>' +
    '<button id="m-gear" class="mround" title="Settings" aria-label="Settings">' +
    icon(paths.gear) +
    "</button></div>" +
    '<div class="mbody">' +
    '<div class="mregions">' +
    regions
      .map(
        (g, i) =>
          '<button class="mregion' +
          (i ? "" : " on") +
          '" aria-pressed="' +
          !i +
          '">' +
          mapSvg(g, pick.name) +
          '<span class="mname"><b>' +
          esc(g.name) +
          "</b><small>" +
          g.state +
          " · " +
          g.counties +
          " counties</small></span></button>",
      )
      .join("") +
    areas
      .map(
        (a) =>
          '<div class="mareabox" data-box="' +
          esc(a.id) +
          '"><button class="mregion marea" data-area="' +
          esc(a.id) +
          '" aria-pressed="false">' +
          areaSvg(a.ring || []) +
          '<span class="mname"><b>' +
          esc(a.name) +
          "</b><small>" +
          (a.ready ? "" : icon(paths.clock, 14) + " ") +
          Number(a.km2 || 0).toLocaleString("en-US") +
          ' km²</small></span></button><button class="mx" data-forget="' +
          esc(a.id) +
          '" title="Delete map" aria-label="Delete ' +
          esc(a.name) +
          '">' +
          icon(paths.x, 16) +
          "</button></div>",
      )
      .join("") +
    '<button id="m-draw" class="mregion mdraw" aria-label="Draw a map">' +
    icon(paths.pen, 40) +
    "<span><b>Draw</b><small>Any US area</small></span></button>" +
    "</div>" +
    '<div class="mtowns" role="listbox" aria-label="Start town">' +
    towns
      .map(
        (c) =>
          '<button role="option" data-town="' +
          esc(c.name) +
          '" aria-selected="' +
          (c === pick) +
          '"><b>' +
          esc(c.name) +
          "</b><small>" +
          short(c.people) +
          "</small></button>",
      )
      .join("") +
    "</div>" +
    '<div class="mkind" role="radiogroup" aria-label="Mode for a new city">' +
    ["simple", "real"]
      .map(
        (m) =>
          '<button role="radio" data-mode="' +
          m +
          '" aria-checked="' +
          (m === mode) +
          '">' +
          icon(m === "simple" ? paths.simple : paths.realistic, 18) +
          "<span>" +
          modeNames[m] +
          "</span></button>",
      )
      .join("") +
    "</div>" +
    '<div class="mplay">' +
    (info
      ? '<button id="m-continue" class="primary">' +
        icon(paths.play) +
        "<span><b>Continue</b><small>" +
        (info.mode ? icon(info.mode === "simple" ? paths.simple : paths.realistic, 12) + " " : "") +
        esc((info.home ? info.home + " · " : "") + info.date + " · " + info.lines + (info.lines === 1 ? " line" : " lines")) +
        '</small></span></button><button id="m-new" title="New city">' +
        icon(paths.plus) +
        '<span><b>New</b><small id="m-where">' +
        esc(pick.name) +
        "</small></span></button>"
      : '<button id="m-new" class="primary">' +
        icon(paths.play) +
        '<span><b>Play</b><small id="m-where">' +
        esc(pick.name) +
        "</small></span></button>") +
    "</div>" +
    '<div class="mmodes">' +
    tile("m-sandbox", paths.sandbox, "Sandbox") +
    tile("m-daily", paths.daily, "Daily", day > 0 ? " <em>#" + day + "</em>" : "") +
    tile("m-capmetro", paths.bus, "CapMetro") +
    tile("m-via", paths.bus, "VIA") +
    tile("m-watch", paths.watch, "Watch") +
    tile("m-saves", paths.saves, "Saves") +
    tile("m-draw2", paths.pen, "Draw") +
    tile("m-reset", paths.reset, "Reset") +
    "</div></div>";
  const set = settingsDialog({ store, onPaint: (p) => $("m-gear").classList.toggle("tuned", p !== "real") });

  const setPick = (name) => {
    pick = towns.find((t) => t.name === name) || pick;
    for (const b of el.querySelectorAll(".mtowns button")) b.ariaSelected = String(b.dataset.town === pick.name);
    for (const c of el.querySelectorAll(".mmap circle")) c.classList.toggle("on", c.dataset.town === pick.name);
    $("m-where").textContent = pick.name;
  };
  el.querySelector(".mkind").onclick = (e) => {
    const b = e.target.closest("[data-mode]");
    if (!b) return;
    mode = b.dataset.mode;
    for (const x of el.querySelectorAll(".mkind button")) x.ariaChecked = String(x.dataset.mode === mode);
  };
  el.querySelector(".mtowns").onclick = (e) => {
    const b = e.target.closest("button");
    if (b) setPick(b.dataset.town);
  };
  el.querySelector(".mmap").onclick = (e) => {
    const c = e.target.closest("circle");
    if (c) {
      setPick(c.dataset.town);
      el.querySelector('.mtowns [aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "center" });
    }
  };
  // Draw: the US map, search and the build's progress (draw.mjs).
  const drawBox = document.createElement("div");
  drawBox.id = "d-screen";
  drawBox.hidden = true;
  el.append(drawBox);
  const showDraw = (id = null) => {
    drawBox.hidden = false;
    document.body.classList.add("drawing");
    openDraw({ el: drawBox, store, go, id, onClose: () => {
      drawBox.hidden = true;
      document.body.classList.remove("drawing");
      history.replaceState(null, "", location.pathname);
      location.reload();
    } });
  };
  $("m-draw").onclick = $("m-draw2").onclick = () => showDraw();
  const drawn = new URLSearchParams(location.search).get("draw");
  if (drawn !== null) showDraw(/^[a-z0-9]{6,32}$/.test(drawn) ? drawn : null);
  // Picking a drawn area: its own city, sandbox, watch and saves (?area=).
  const pickArea = (id) => {
    chosen = areas.find((a) => a.id === id) || null;
    for (const b of el.querySelectorAll(".mregion:not(.mdraw)"))
      b.classList.toggle("on", chosen ? b.dataset.area === id : !b.dataset.area);
    el.classList.toggle("on-area", !!chosen);
    if (!chosen) return location.reload();
    if (!chosen.ready) return showDraw(id);
    let mine = null;
    try {
      mine = summary(store.getItem(careerKey + ".area." + id));
    } catch {}
    el.querySelector(".mplay").innerHTML =
      '<button id="m-area-play" class="primary">' +
      icon(paths.play) +
      "<span><b>" +
      (mine ? "Continue" : "Play") +
      "</b><small>" +
      esc(mine ? mine.date + " · " + mine.lines + (mine.lines === 1 ? " line" : " lines") : chosen.name) +
      "</small></span></button>";
    $("m-area-play").onclick = () => {
      if (!mine) writeMode(mode, store);
      go(url("area=" + id + "&play"));
    };
  };
  for (const b of el.querySelectorAll(".marea")) b.onclick = () => pickArea(b.dataset.area);
  el.querySelector(".mregion:not(.marea):not(.mdraw)").onclick = () => chosen && pickArea(null);
  const flag = (f) => url((chosen ? "area=" + chosen.id + "&" : "") + f);
  if (info) $("m-continue").onclick = () => go(url("play"));
  $("m-new").onclick = async () => {
    if (saved) {
      if (!confirm("Start a new city in " + pick.name + "? Your city is kept in Saves.")) return;
      try {
        await backup(store, "city", saved, "new");
        store.removeItem(careerKey);
      } catch {
        return alert("Couldn't back up your city. Nothing changed.");
      }
    }
    try {
      store.setItem(startKey, JSON.stringify({ name: pick.name, p: pick.p }));
    } catch {}
    writeMode(mode, store);
    go(url("play"));
  };
  $("m-sandbox").onclick = () => go(flag("sandbox"));
  $("m-daily").onclick = () => go(url("daily"));
  $("m-capmetro").onclick = () => go(url("real=capmetro"));
  $("m-via").onclick = () => go(url("real=via"));
  $("m-watch").onclick = () => go(flag("watch"));
  $("m-saves").onclick = () => go(flag("saves"));
  $("m-gear").onclick = set.open;
  // The x on a drawn map: off this device with its saves (the built map
  // stays on the server for anyone else who drew it).
  for (const b of el.querySelectorAll("[data-forget]"))
    b.onclick = async () => {
      const id = b.dataset.forget,
        a = areas.find((x) => x.id === id);
      if (!(await ask(paths.bin, a?.name || "Map", "Delete"))) return;
      drop(id, store);
      await forgetArea(store, id);
      if (chosen?.id === id) return location.reload();
      areas.splice(areas.indexOf(a), 1);
      b.closest(".mareabox").remove();
    };
  // Reset everything: every city, save, map and setting on this device.
  $("m-reset").onclick = async () => {
    if (!(await ask(paths.reset, "Delete every city, save, map and setting?", "Reset"))) return;
    await wipe(store);
    location.replace(location.pathname);
  };
  // A share link pasted into this tab opens it.
  addEventListener("hashchange", () => /^#net=/.test(location.hash) && location.reload());
}

const rows = [
  ["cost", paths.crane, "Build cost"],
  ["prices", paths.globe, "Prices"],
  ["cash", paths.coins, "Start cash"],
  ["riders", paths.rider, "Riders"],
  ["grants", paths.grant, "Grants"],
  ["time", paths.clock, "Build time"],
];
function settingsHtml(locked) {
  return (
    '<dialog id="m-set" aria-labelledby="m-set-title"' +
    (locked ? ' class="locked"' : "") +
    '><div class="mset-top">' +
    icon(locked ? "M6 11h12v10H6zM9 11V7a3 3 0 0 1 6 0v4" : paths.gear) +
    '<h2 id="m-set-title">Settings</h2><button id="m-set-x" class="mround" aria-label="Close">×</button></div>' +
    '<div class="mpresets">' +
    ["easy", "real", "hard"]
      .map(
        (p) =>
          '<button data-preset="' +
          p +
          '">' +
          icon(paths[p]) +
          "<span>" +
          p[0].toUpperCase() +
          p.slice(1) +
          "</span></button>",
      )
      .join("") +
    "</div>" +
    rows
      .map(
        ([k, d, label]) =>
          '<div class="mrow">' +
          icon(d) +
          "<span>" +
          label +
          "</span>" +
          (k === "prices"
            ? '<span class="mseg" data-k="prices"><button data-v="eu">Nordic</button><button data-v="us">US</button></span>'
            : '<input type="range" min="0" max="' +
              (steps[k].length - 1) +
              '" step="1" data-k="' +
              k +
              '" aria-label="' +
              label +
              '"><output data-k="' +
              k +
              '"></output>') +
          "</div>",
      )
      .join("") +
    '<label class="mrow">' +
    '<span id="m-sound-i"></span><span>Sound</span><input type="checkbox" id="m-sound" class="mswitch"></label>' +
    "</dialog>"
  );
}
// The settings dialog, for the main menu and the game's own menu. locked:
// shown but fixed at the defaults (daily map, shared links, the computer's
// own city). onClose(changed) runs when it closes.
export function settingsDialog({ store = localStorage, locked = false, sound: withSound = true, onPaint = () => {}, onClose = () => {} } = {}) {
  document.body.insertAdjacentHTML("beforeend", settingsHtml(locked));
  // In the game the header keeps its own sound button.
  if (!withSound) $("m-sound").closest(".mrow").hidden = true;
  const box = $("m-set");
  let t = locked ? clean() : readSettings(store);
  const first = JSON.stringify(t);
  for (const el of box.querySelectorAll("input, .mseg button, [data-preset]")) el.disabled = locked;
  const paint = () => {
    for (const input of box.querySelectorAll("input[type=range]")) input.value = String(steps[input.dataset.k].indexOf(t[input.dataset.k]));
    for (const out of box.querySelectorAll("output")) out.textContent = show[out.dataset.k](t[out.dataset.k]);
    for (const b of box.querySelectorAll(".mseg button")) b.classList.toggle("active", b.dataset.v === t.prices);
    const p = presetOf(t);
    for (const b of box.querySelectorAll("[data-preset]")) b.classList.toggle("active", b.dataset.preset === p);
    onPaint(p);
  };
  const set = (next) => {
    if (locked) return;
    t = writeSettings(next, store);
    paint();
  };
  box.oninput = (e) => {
    const k = e.target.dataset?.k;
    if (k && e.target.type === "range") set({ ...t, [k]: steps[k][+e.target.value] });
  };
  box.onclick = (e) => {
    if (e.target === box) return box.close();
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.preset) set({ ...presets[b.dataset.preset] });
    else if (b.dataset.v) set({ ...t, prices: b.dataset.v });
  };
  let muted = false;
  try {
    muted = store.getItem(soundKey) === "off";
  } catch {}
  const sound = () => {
    $("m-sound").checked = !muted;
    $("m-sound-i").innerHTML = icon(muted ? paths.mute : paths.sound);
  };
  $("m-sound").disabled = false;
  $("m-sound").onchange = () => {
    muted = !$("m-sound").checked;
    try {
      store.setItem(soundKey, muted ? "off" : "on");
    } catch {}
    sound();
  };
  $("m-set-x").onclick = () => box.close();
  box.addEventListener("close", () => onClose(JSON.stringify(t) !== first));
  sound();
  paint();
  return { open: () => box.showModal(), tuned: () => presetOf(t) !== "real" };
}
