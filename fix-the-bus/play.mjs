// The play screen: draw bus routes on a real city, share out a fixed number
// of buses, and watch how many jobs the average resident reaches in 30 min.
import {prepare, nearestNode, near, RULES} from "./city.mjs";
import {buildRoute, evaluate, reachFrom, streetPath} from "./engine.mjs";
import {plan, stars as starsFor} from "./planner.mjs";
import {View, decorate, COLORS} from "./render.mjs";
import {sfx, setSound, unlock} from "./sound.mjs";
import {fmt, shareText} from "./share.mjs";
import * as store from "./store.mjs";

const $ = id => document.getElementById(id);
const DRAG_STOP = 380;  // metres between stops when you drag a route
const SNAP_PX = 18;     // tap this close to another route's stop to reuse it

export async function play({json, entry, day, buses, practice, onMenu, onPractice, settings}) {
  const city = prepare(json);
  extras(city);
  const game = $("game"), canvas = $("map"), view = new View(canvas);
  game.hidden = false; view.resize(); view.fit(city.box);
  const key = store.slotKey(practice ? 0 : day, entry.id);
  const saved = store.loadSlot(key);
  const S = {
    routes: [], built: [], draft: null, selected: -1, layer: "reach",
    score: city.baseline, shown: city.baseline, reach: null, pending: 0, target: null, planner: null,
    reachView: null, ghost: null, clock: 0, finished: false, busy: false
  };
  if (saved?.v === 1) S.routes = saved.routes.map(r => ({stops: r.stops.map(id => city.index.get(id)).filter(i => i !== undefined), buses: r.buses | 0, color: r.color | 0})).filter(r => r.stops.length >= 2);
  const worker = startWorker(city, json);

  // ---------- scoring ----------
  let scoreTimer = 0;
  const asIds = routes => routes.map(r => ({stops: r.stops.map(i => city.ids[i]), buses: r.buses, color: r.color}));
  function requestScore() {
    clearTimeout(scoreTimer);
    scoreTimer = setTimeout(async () => {
      const id = ++S.pending, res = await worker.score(asIds(S.routes));
      if (id !== S.pending || !res) return;
      const up = res.score - S.score;
      S.score = res.score; S.reach = res.reach; view.dirty = true;
      if (up > 50) { sfx.gain(); pop(); }
      paintScore();
    }, 60);
    store.saveSlot(key, {v: 1, routes: asIds(S.routes)});
  }
  worker.plan(buses).then(p => { if (!p) return; S.target = p.score; S.planner = p.routes; paintScore(); });

  // ---------- state changes ----------
  function rebuild() {
    S.built = decorate(city, S.routes.map(r => buildRoute(city, asIdsOne(r))));
    S.built.forEach((b, i) => { b.color = S.routes[i].color; b.buses = S.routes[i].buses; });
    paintDock(); paintPanel(); requestScore();
  }
  const asIdsOne = r => ({stops: r.stops.map(i => city.ids[i]), buses: r.buses, color: r.color});
  const used = () => S.routes.reduce((a, r) => a + r.buses, 0);
  const left = () => buses - used();
  const freeColor = () => { for (let c = 0; c < 64; c++) if (!S.routes.some(r => r.color === c)) return c; return 0; };

  function startDraft(editing = -1) {
    closeReach();
    const src = editing >= 0 ? S.routes[editing] : null;
    S.draft = {stops: src ? src.stops.slice() : [], color: src ? src.color : freeColor(), editing, buses: src ? src.buses : 0};
    S.selected = -1; game.classList.add("drawing");
    $("acts").hidden = true; $("drawacts").hidden = false; $("panel").hidden = true;
    $("new").classList.remove("glow");
    if (!S.routes.length && editing < 0) toast(matchMedia("(pointer:coarse)").matches ? "Tap or drag along streets" : "Click or drag along streets");
    paintDraft();
  }
  function paintDraft() {
    if (!S.draft) return;
    const b = buildRoute(city, {stops: S.draft.stops.map(i => city.ids[i]), buses: 1, color: S.draft.color});
    S.draftBuilt = decorate({...city}, [b])[0];
    if (S.draft.stops.length >= 2) chip(`<i style="--c:${COLORS[S.draft.color % COLORS.length]}">${Math.round(b.minutes)} min</i><i style="--c:#9aa6bf">${(b.metres / 1000).toFixed(1)} km</i><i style="--c:#9aa6bf">${S.draft.stops.length} stops</i>`);
    else chip("");
  }
  function addStop(px, py, quiet = false) {
    const d = S.draft, wx = view.wx(px), wy = view.wy(py);
    let node = snapStop(px, py);
    if (node < 0) node = nearestNode(city, wx, wy, Math.max(140, 70 / view.cam.s));
    if (node < 0) { if (!quiet) toast("No street here"); return false; }
    const last = d.stops[d.stops.length - 1];
    if (node === last) return false;
    if (last !== undefined) {
      if (Math.hypot(city.nx[node] - city.nx[last], city.ny[node] - city.ny[last]) < RULES.stopGap && !quiet) return false;
      if (!streetPath(city, last, node)) { if (!quiet) toast("Can't reach by road"); return false; }
    }
    d.stops.push(node); sfx.stop(d.stops.length - 1); buzz(6); paintDraft();
    return true;
  }
  function snapStop(px, py) {
    let best = -1, bd = SNAP_PX * SNAP_PX;
    const all = S.routes.flatMap(r => r.stops);
    for (const s of all) {
      const dx = view.sx(city.nx[s]) - px, dy = view.sy(city.ny[s]) - py, dd = dx * dx + dy * dy;
      if (dd < bd) { bd = dd; best = s; }
    }
    return best;
  }
  function finishDraft() {
    const d = S.draft; if (!d) return;
    endDraft();
    if (d.stops.length < 2) { if (d.editing >= 0) { S.selected = d.editing; paintPanel(); } return; }
    if (d.editing >= 0) { S.routes[d.editing].stops = d.stops; S.selected = d.editing; }
    else {
      const cycle = buildRoute(city, {stops: d.stops.map(i => city.ids[i]), buses: 1}).cycle;
      const n = Math.max(0, Math.min(left(), Math.max(1, Math.round(cycle / 15))));
      S.routes.push({stops: d.stops, buses: n, color: d.color}); S.selected = S.routes.length - 1;
      if (!n) { toast("No buses left: take some from another route"); shakePool(); }
    }
    sfx.done(); buzz(14); rebuild();
  }
  function endDraft() {
    S.draft = null; S.draftBuilt = null; game.classList.remove("drawing");
    $("acts").hidden = false; $("drawacts").hidden = true; chip("");
  }
  function setBuses(i, n) {
    const r = S.routes[i]; if (!r) return;
    n = Math.max(0, n);
    if (n > r.buses && left() <= 0) { shakePool(); sfx.tap(); return; }
    if (n === r.buses) return;
    sfx.bus(n > r.buses); r.buses = n; rebuild();
  }
  function removeRoute(i) {
    S.routes.splice(i, 1); S.selected = -1; sfx.remove(); rebuild();
  }

  function buzz(ms) { if (settings.haptics !== false) try { navigator.vibrate?.(ms); } catch {} }

  // ---------- reach from one spot ----------
  async function showReach(px, py) {
    const wx = view.wx(px), wy = view.wy(py), buf = [];
    let cell = -1, bd = Infinity;
    for (const c of near(city.cellGrid, city.cx, city.cy, wx, wy, 900, buf)) {
      const d = Math.hypot(city.cx[c] - wx, city.cy[c] - wy); if (d < bd) { bd = d; cell = c; }
    }
    if (cell < 0) { closeReach(); return; }
    sfx.tap();
    const res = await worker.reach(asIds(S.routes), cell);
    if (!res) return;
    S.reachView = {cell, times: res.times, x: city.cx[cell], y: city.cy[cell]}; view.dirty = true;
    chip(`<b>${fmt(res.jobs)}</b><i style="--c:#ffd65c">10</i><i style="--c:#7bd88f">20</i><i style="--c:#2aa6b8">30 min</i><button id="chipx" aria-label="Close">✕</button>`);
    $("chipx").onclick = closeReach;
  }
  function closeReach() { if (!S.reachView && !S.ghost) return; S.reachView = null; S.ghost = null; view.dirty = true; chip(""); }

  // ---------- painting the HUD ----------
  let tween = 0;
  function paintScore() {
    cancelAnimationFrame(tween);
    const from = S.shown, to = S.score, t0 = performance.now();
    const stepScore = () => {
      const f = Math.min(1, (performance.now() - t0) / 450), e = 1 - (1 - f) ** 3;
      S.shown = from + (to - from) * e; $("jobs").textContent = fmt(S.shown);
      if (f < 1) tween = requestAnimationFrame(stepScore);
    };
    stepScore();
    const g = city.baseline ? Math.round((S.score / city.baseline - 1) * 100) : 0;
    const gi = $("gain"); gi.textContent = g ? (g > 0 ? "+" : "") + g + "%" : ""; gi.classList.toggle("down", g < 0);
    $("target").textContent = S.target ? fmt(S.target) : "";
    const st = S.target ? starsFor(S.score, city.baseline, S.target) : 0;
    $("stars").innerHTML = S.target ? starRow(st) : "";
  }
  function pop() { const b = $("jobs"); b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop"); }
  function paintDock() {
    $("left").textContent = left(); $("total").textContent = "/" + buses;
    const box = $("routes"); box.textContent = "";
    S.routes.forEach((r, i) => {
      const b = document.createElement("button");
      b.className = "rt" + (i === S.selected ? " on" : "") + (r.buses ? "" : " idle");
      b.innerHTML = `<span class="d" style="background:${COLORS[r.color % COLORS.length]}"></span>${r.buses}`;
      b.setAttribute("aria-label", `Route ${i + 1}, ${r.buses} buses`);
      b.onclick = () => { select(i === S.selected ? -1 : i); sfx.tap(); };
      box.appendChild(b);
    });
    $("new").classList.toggle("glow", !S.routes.length && !S.draft);
  }
  function paintPanel() {
    const p = $("panel"), r = S.routes[S.selected], b = S.built[S.selected];
    if (!r || !b || S.draft) { p.hidden = true; return; }
    p.hidden = false;
    $("pdot").style.background = COLORS[r.color % COLORS.length];
    const every = $("every");
    every.textContent = r.buses ? Math.max(1, Math.round(b.headway)) + "′" : "–";
    every.classList.toggle("slow", r.buses > 0 && b.headway > 20);
    $("span").textContent = Math.round(b.minutes) + "′";
    $("count").textContent = r.buses;
  }
  function select(i) { S.selected = i; closeReach(); paintDock(); paintPanel(); }
  function chip(html) { const c = $("chip"); c.innerHTML = html; c.hidden = !html; }
  let toastTimer = 0;
  function toast(text) {
    const t = $("toast"); t.textContent = text; t.hidden = false; t.style.animation = "none"; void t.offsetWidth; t.style.animation = "";
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, 2200);
  }
  function shakePool() { const p = $("pool"); p.classList.remove("shake"); void p.offsetWidth; p.classList.add("shake"); }
  $("where").textContent = (practice ? "🎲 " : "#" + day + " · ") + city.name;
  $("credit").textContent = json.credit || "";

  // ---------- input ----------
  const pts = new Map();
  let gesture = null;
  canvas.onpointerdown = e => {
    unlock();
    canvas.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, {x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, button: e.button});
    if (pts.size === 2) gesture = {kind: "pinch", ...pinchOf()};
    else if (pts.size === 1) gesture = {kind: "maybe", id: e.pointerId, pan: e.button === 1 || e.button === 2 || !S.draft};
  };
  canvas.onpointermove = e => {
    const p = pts.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (!gesture) return;
    if (gesture.kind === "pinch" && pts.size >= 2) {
      const now = pinchOf();
      view.pan(now.cx - gesture.cx, now.cy - gesture.cy);
      view.zoomAt(now.cx, now.cy, now.d / gesture.d);
      gesture.cx = now.cx; gesture.cy = now.cy; gesture.d = now.d; view.clamp(city.box); return;
    }
    if (gesture.kind === "maybe" && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > 8) {
      gesture.kind = gesture.pan ? "pan" : "draw";
      if (gesture.kind === "draw") { if (!S.draft.stops.length) addStop(p.x0, p.y0, true); }
    }
    if (gesture.kind === "pan") { view.pan(dx, dy); view.clamp(city.box); }
    else if (gesture.kind === "draw") {
      const last = S.draft.stops[S.draft.stops.length - 1], wx = view.wx(e.clientX), wy = view.wy(e.clientY);
      if (last === undefined) addStop(e.clientX, e.clientY, true);
      else if (Math.hypot(city.nx[last] - wx, city.ny[last] - wy) >= DRAG_STOP) addStop(e.clientX, e.clientY, true);
      S.drag = {x: e.clientX, y: e.clientY};
    }
  };
  const up = e => {
    const p = pts.get(e.pointerId); pts.delete(e.pointerId);
    if (!p || !gesture) return;
    if (gesture.kind === "maybe" && pts.size === 0) tap(p.x0, p.y0);
    if (gesture.kind === "draw") {
      const last = S.draft?.stops[S.draft.stops.length - 1];
      if (last !== undefined && Math.hypot(city.nx[last] - view.wx(p.x), city.ny[last] - view.wy(p.y)) > DRAG_STOP * 0.45) addStop(p.x, p.y, true);
      S.drag = null;
    }
    if (pts.size === 1 && gesture.kind === "pinch") { const [id, q] = [...pts][0]; q.x0 = q.x; q.y0 = q.y; gesture = {kind: "pan", id}; }
    else if (!pts.size) gesture = null;
  };
  canvas.onpointerup = up; canvas.onpointercancel = up;
  canvas.oncontextmenu = e => e.preventDefault();
  canvas.onwheel = e => { e.preventDefault(); view.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015))); view.clamp(city.box); };
  function pinchOf() {
    const [a, b] = [...pts.values()];
    return {cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, d: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y))};
  }
  function tap(px, py) {
    if (S.draft) { addStop(px, py); return; }
    const hit = hitRoute(px, py);
    if (hit >= 0) { select(hit === S.selected ? -1 : hit); sfx.tap(); return; }
    if (S.selected >= 0) { select(-1); return; }
    if (S.reachView) { closeReach(); return; }
    showReach(px, py);
  }
  function hitRoute(px, py) {
    let best = -1, bd = 16;
    S.built.forEach((r, i) => {
      for (let k = 1; k < r.path.length; k++) {
        const a = r.path[k - 1], b = r.path[k];
        const d = segDist(px, py, view.sx(city.nx[a]), view.sy(city.ny[a]), view.sx(city.nx[b]), view.sy(city.ny[b]));
        if (d < bd) { bd = d; best = i; }
      }
    });
    return best;
  }

  // ---------- buttons ----------
  $("new").onclick = () => { unlock(); sfx.tap(); startDraft(); };
  $("ok").onclick = finishDraft;
  $("cancel").onclick = () => { const d = S.draft; endDraft(); if (d && d.editing >= 0) select(d.editing); sfx.remove(); };
  $("undo").onclick = () => { if (S.draft?.stops.length) { S.draft.stops.pop(); sfx.remove(); paintDraft(); } };
  $("plus").onclick = () => setBuses(S.selected, S.routes[S.selected].buses + 1);
  $("minus").onclick = () => setBuses(S.selected, S.routes[S.selected].buses - 1);
  $("edit").onclick = () => startDraft(S.selected);
  $("del").onclick = () => removeRoute(S.selected);
  $("finish").onclick = () => results();
  $("back").onclick = () => { stop(); onMenu(); };
  $("layer").onclick = () => {
    S.layer = S.layer === "reach" ? "jobs" : "reach"; view.dirty = true; sfx.tap();
    toast(S.layer === "jobs" ? "💼 Where the jobs are" : "🏠 Jobs each home reaches in 30 min");
  };
  const soundBtn = $("sound");
  const paintSound = () => soundBtn.classList.toggle("off", !settings.sound);
  soundBtn.onclick = () => { settings.sound = !settings.sound; setSound(settings.sound); store.saveSettings(settings); paintSound(); if (settings.sound) { unlock(); sfx.tap(); } };
  paintSound();
  const keys = e => {
    if ($("sheet").open) return;
    if (e.key === "Enter" && S.draft) finishDraft();
    else if (e.key === "Escape") { if (S.draft) $("cancel").onclick(); else select(-1); }
    else if ((e.key === "Backspace" || e.key === "z") && S.draft) $("undo").onclick();
    else if ((e.key === "+" || e.key === "=") && S.selected >= 0) $("plus").onclick();
    else if (e.key === "-" && S.selected >= 0) $("minus").onclick();
    else if (e.key === "n" && !S.draft) startDraft();
  };
  addEventListener("keydown", keys);
  const onResize = () => { view.resize(); view.clamp(city.box); };
  addEventListener("resize", onResize);

  // ---------- results ----------
  async function results() {
    sfx.tap();
    const sheet = $("sheet");
    if (!S.target) { // planner still working (a few seconds on big cities)
      sheet.innerHTML = `<div class="card"><div class="loading" style="position:static;background:none;height:120px"><div class="spin"></div></div></div>`;
      if (!sheet.open) sheet.showModal();
      while (!S.target && game.isConnected) await wait(150);
    }
    await wait(80);
    const st = starsFor(S.score, city.baseline, S.target), nRoutes = S.routes.filter(r => r.buses > 0).length;
    let stats = store.stats(), best = S.score;
    if (!practice) {
      stats = store.record(day, {score: S.score, stars: st, city: entry.id, used: used(), routes: nRoutes});
      best = stats.days[day].score;
    }
    const streak = practice ? 0 : store.streak(stats, day);
    const text = shareText({day, city: city.name, state: city.state, buses, used: used(), routes: nRoutes, score: best, baseline: city.baseline, stars: starsFor(best, city.baseline, S.target)});
    const bus = `<svg viewBox="0 0 24 24" class="ic"><rect x="4" y="4" width="16" height="13" rx="3"/><path d="M4 11h16M8 20v-3M16 20v-3"/></svg>`;
    sheet.innerHTML = `<div class="card">
      <h2>${practice ? "🎲 " : "#" + day + " · "}${esc(city.name)}${city.state ? ", " + esc(city.state) : ""}</h2>
      <div class="bigstars">${starRow(st)}</div>
      <div class="rows">
        <div class="row me">${bus}<span>You · ${used()}/${buses}</span><b>${fmt(S.score)}</b></div>
        <div class="row"><span>⚑</span><span>Planner</span><b>${fmt(S.target)}</b></div>
        <div class="row"><span>🚶</span><span>Walking</span><b>${fmt(city.baseline)}</b></div>
        ${streak ? `<div class="row"><span>🔥</span><span>Streak</span><b>${streak}</b></div>` : ""}
      </div>
      <div class="legend">💼 jobs the average resident reaches in 30 min</div>
      <div class="btns" style="margin-top:14px">
        ${practice ? "" : `<button class="btn main" id="r-share">Share</button>`}
        <button class="btn" id="r-ghost">⚑ Planner's map</button>
        <button class="btn" id="r-keep">Keep going</button>
        <button class="btn" id="r-more">🎲 Another city</button>
      </div></div>`;
    if (!sheet.open) sheet.showModal();
    sfx.finish(st);
    const close = () => sheet.close();
    sheet.onclick = e => { if (e.target === sheet) close(); };
    $("r-keep").onclick = close;
    $("r-ghost").onclick = () => {
      close();
      S.ghost = decorate(city, S.planner.map(r => buildRoute(city, r)));
      decorate(city, S.built);
      chip(`<span>⚑ ${fmt(S.target)}</span><button id="chipx" aria-label="Close">✕</button>`); $("chipx").onclick = closeReach;
    };
    $("r-more").onclick = () => { close(); stop(); onPractice(entry.id); };
    const sh = $("r-share");
    if (sh) sh.onclick = async () => {
      try {
        if (navigator.share && matchMedia("(pointer:coarse)").matches) await navigator.share({text});
        else { await navigator.clipboard.writeText(text); sh.textContent = "Copied ✓"; }
      } catch { sh.textContent = "Copied ✓"; try { await navigator.clipboard.writeText(text); } catch {} }
    };
  }

  // ---------- loop ----------
  let raf = 0, lastT = performance.now(), alive = true;
  function loop(t) {
    if (!alive) return;
    if ($("sheet").open) { lastT = t; raf = requestAnimationFrame(loop); return; } // nothing moves under a sheet
    const dt = Math.min(0.1, (t - lastT) / 1000); lastT = t;
    S.clock = (S.clock + dt * 1.5) % 100000;
    const resting = !view.lastMove || t - view.lastMove > 140;
    const off = view.cached && (view.cached.s !== view.cam.s || view.cached.x !== view.cam.x || view.cached.y !== view.cam.y);
    if (view.dirty || (resting && off)) {
      const layer = S.reachView ? {kind: "time", times: S.reachView.times} : {kind: S.layer, reach: S.reach};
      view.drawBase(city, layer);
    }
    view.frame(city, {
      routes: S.built, selected: S.selected, clock: S.clock, ghost: S.ghost,
      draft: S.draftBuilt,
      pin: S.reachView
    });
    raf = requestAnimationFrame(loop);
  }
  function stop() {
    alive = false; cancelAnimationFrame(raf); worker.close();
    removeEventListener("keydown", keys); removeEventListener("resize", onResize);
    game.hidden = true; $("sheet").open && $("sheet").close(); endDraft(); chip("");
  }
  rebuild(); paintScore();
  raf = requestAnimationFrame(loop);
  // Hooks for browser tests (read-only use).
  globalThis.__fixTheBus = {
    S, city, view, buses, left, addStopAt: (px, py) => addStop(px, py), finishDraft, startDraft, setBuses,
    screenOf: node => [view.sx(city.nx[node]), view.sy(city.ny[node])], nodeNear: (x, y) => nearestNode(city, x, y, 2000)
  };
  return {stop};
}

// ---------- helpers ----------

function extras(city) {
  const h = [], j = [];
  for (let c = 0; c < city.C; c++) { if (city.homes[c]) h.push(city.homes[c]); if (city.jobs[c]) j.push(city.jobs[c]); }
  const pct = (a, q) => { if (!a.length) return 1; a.sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(q * a.length))] || 1; };
  city.topHomes = pct(h, 0.97); city.topJobs = pct(j, 0.97);
  const walk = Array.from(city.walkOnly).filter(Boolean);
  city.scaleJobs = Math.max(1, Math.min(city.totalJobs, pct(walk, 0.99) * 2.2));
  // Typical spacing between neighbouring cells, for bubble size.
  const buf = [], gaps = [];
  for (let c = 0; c < city.C; c += Math.max(1, Math.floor(city.C / 300))) {
    let bd = Infinity;
    for (const d of near(city.cellGrid, city.cx, city.cy, city.cx[c], city.cy[c], 1500, buf)) {
      if (d === c) continue; const dd = Math.hypot(city.cx[d] - city.cx[c], city.cy[d] - city.cy[c]); if (dd < bd && dd > 1) bd = dd;
    }
    if (bd < Infinity) gaps.push(bd);
  }
  city.spacing = gaps.length ? pct(gaps, 0.5) : 400;
}

function startWorker(city, json) {
  // Two workers: one scores every change, one builds the planner's target
  // (seconds on a big city) so scoring never waits behind it.
  const make = () => {
    let w = null, seq = 0; const waiting = new Map();
    try {
      w = new Worker(new URL("./worker.mjs", import.meta.url), {type: "module"});
      w.onmessage = e => { const f = waiting.get(e.data.id); if (f) { waiting.delete(e.data.id); f(e.data.kind === "error" ? null : e.data); } };
      w.onerror = () => { w = null; waiting.forEach(f => f(null)); waiting.clear(); };
      w.postMessage({kind: "load", json, id: 0});
    } catch { w = null; }
    return {
      ask(msg, local) {
        if (!w) return Promise.resolve().then(local);
        const id = ++seq;
        return new Promise(res => { waiting.set(id, v => res(v ?? local())); w.postMessage({...msg, id}); });
      },
      close() { w?.terminate(); w = null; }
    };
  };
  const scorer = make();
  let planner = null;
  return {
    score: routes => scorer.ask({kind: "score", routes}, () => evaluate(city, routes)),
    reach: (routes, cell) => scorer.ask({kind: "reach", routes, cell}, () => reachFrom(city, routes, cell)),
    plan: async buses => { planner = make(); const p = await planner.ask({kind: "plan", buses}, () => plan(city, buses)); planner.close(); return p; },
    close: () => { scorer.close(); planner?.close(); }
  };
}

const starRow = n => [0, 1, 2].map(i => i < n ? "★" : `<span class="no">★</span>`).join("");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const wait = ms => new Promise(r => setTimeout(r, ms));
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}
