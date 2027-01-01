// Boot: load the city list, show the menu (title card), start today's puzzle.
import {dayNumber, puzzle, listOf, busesFor, rng, dateOf} from "./daily.mjs";
import {play} from "./play.mjs";
import * as store from "./store.mjs";
import {setSound} from "./sound.mjs";

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const settings = store.settings();
setSound(settings.sound);

async function getJSON(url) {
  const r = await fetch(url, {cache: "no-cache"});
  if (!r.ok) throw new Error(url + " " + r.status);
  return r.json();
}

// Real maps live in data/ (city maps task). Until they land, a small made-up
// city in tests/fixtures keeps the game playable.
async function cities() {
  if (!params.has("fixture")) {
    try { const index = await getJSON("./data/index.json"); if (listOf(index).length) return {index, base: "./data/"}; } catch {}
  }
  return {index: await getJSON("./tests/fixtures/index.json"), base: "./tests/fixtures/"};
}

let session = null, menu = null;
const {index, base} = await cities();
const today = Math.max(1, Number(params.get("day")) || dayNumber());

function todayInfo() {
  const p = puzzle(index, today);
  return {day: p.day, date: p.date, city: p.city.city || p.city.id, state: p.city.state || "", buses: p.buses};
}
// Results by date, the shape the menu reads.
function history() {
  const out = {}, s = store.stats();
  for (const [d, r] of Object.entries(s.days)) out[dateOf(+d)] = {score: Math.round(r.score), stars: r.stars};
  return out;
}

async function start({day = today, practiceId = null} = {}) {
  $("loading").classList.remove("gone");
  let entry, buses, practice = false;
  if (practiceId !== null) {
    const list = listOf(index), others = list.filter(c => c.id !== practiceId);
    const pool = others.length ? others : list, r = rng("free-" + Date.now());
    entry = pool[Math.floor(r() * pool.length)]; buses = busesFor(entry, r()); practice = true;
  } else if (params.get("city") && day === today) {
    entry = listOf(index).find(c => c.id === params.get("city"));
    if (!entry) { params.delete("city"); return start({day}); }
    buses = busesFor(entry); practice = true;
  } else ({city: entry, buses} = puzzle(index, day));
  const json = await getJSON(base + (entry.file || entry.id + ".json"));
  menu?.hide();
  session = await play({json, entry, day, buses, practice, settings,
    onMenu: showMenu, onPractice: id => start({practiceId: id})});
  $("loading").classList.add("gone");
  if (!store.read("seenHow")) { store.write("seenHow", 1); howTo(); }
}

async function showMenu() {
  session = null;
  const root = $("menu"); root.hidden = false;
  $("loading").classList.add("gone");
  if (menu) { menu.update({today: todayInfo(), history: history()}); menu.show(); return; }
  const opts = {
    today: todayInfo(), history: history(), settings: {...settings},
    cityFor: d => { const p = puzzle(index, d); return p ? p.city.city || p.city.id : ""; },
    onPlay: ({day}) => start({day: day > 0 && day <= today ? day : today}),
    onSettings: s => { Object.assign(settings, s); setSound(settings.sound); }
  };
  try {
    const m = await import("./menu/menu.mjs");
    menu = m.startMenu(root, opts);
  } catch (err) {
    console.warn(err);
    placeholderMenu(root, opts);
  }
}

// Plain stand-in if the title card fails to load.
function placeholderMenu(root, opts) {
  const t = opts.today;
  root.innerHTML = `<div class="placeholder"><div>
    <h1>Fix the Bus</h1>
    <p>#${t.day} · ${t.city}${t.state ? ", " + t.state : ""} · 🚌 ${t.buses}</p>
    <button class="btn main" id="m-play">Play</button>
  </div></div>`;
  $("m-play").onclick = () => { root.textContent = ""; opts.onPlay({day: t.day}); };
  menu = {hide() { root.textContent = ""; }, show() { placeholderMenu(root, opts); }, update(n) { Object.assign(opts, n); }};
}

function howTo() {
  const sheet = $("sheet");
  sheet.innerHTML = `<div class="card">
    <div class="how">
      <div><span class="n">＋</span>Tap or drag along streets to place stops</div>
      <div><span class="n">🚌</span>Share out your buses: more buses, shorter wait</div>
      <div><span class="n">💼</span>Score: jobs the average resident reaches in 30 min by walking, waiting and riding</div>
      <div><span class="n">📍</span>Tap the map to see where you can get from there</div>
      <div><span class="n">⚑</span>Beat the planner for ★★★. Same city for everyone today</div>
    </div>
    <button class="btn main" id="h-ok">Got it</button></div>`;
  if (!sheet.open) sheet.showModal();
  $("h-ok").onclick = () => sheet.close();
  sheet.onclick = e => { if (e.target === sheet) sheet.close(); };
}

if (params.has("play") || params.has("city")) start(); else showMenu();
