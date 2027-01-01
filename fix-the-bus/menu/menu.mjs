import { busSvg, icon, logoSvg, skySvg, stopSvg } from './art.mjs';
import { compact, dateOfDay, dayOf, isoDate, pastDays, playedCount, readSettings, streak, writeSettings } from './core.mjs';
import { play, setSound, unlock } from './sounds.mjs';

// Fix the Bus main menu: a title card with a bus that stops for a rider, then Play today's city,
// past days, how to play, sound and settings.
//
// const menu = startMenu(root, {
//   today: { city: 'Austin', state: 'TX', buses: 8 },  // optional, and settable later with menu.update()
//   cityFor: (day, date) => 'Austin',                  // optional: city names on the past-days sheet
//   history: { '2027-01-01': { score: 12400 } },       // optional: results by date
//   onPlay: ({ day, date, past }) => promise|void,     // a promise keeps a loading bus on Play until it settles
//   onHowTo: () => {},                                 // optional: replaces the built-in how-to sheet
//   onSettings: settings => {},                        // called after any settings change
//   settings: { sound: true, haptics: true, motion: 'full' }  // defaults; saved choices win
// });
// menu.update({ today, history, cityFor }); menu.show(); menu.hide(); menu.destroy(); menu.settings();
//
// The menu covers the whole screen (position: fixed) and loads its own stylesheet.

const store = (() => { try { return globalThis.localStorage; } catch { return null; } })();
const css = new URL('./menu.css', import.meta.url).href;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function loadStyles(doc) {
  if (doc.querySelector(`link[data-ftb-menu]`)) return;
  const link = doc.createElement('link');
  link.rel = 'stylesheet'; link.href = css; link.dataset.ftbMenu = '';
  doc.head.append(link);
}

export function startMenu(root, opts = {}) {
  const doc = root.ownerDocument;
  loadStyles(doc);
  const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let settings = readSettings(store, { motion: reduce ? 'reduced' : 'full', ...(opts.settings || {}) });
  let state = { today: opts.today || null, history: opts.history || {}, cityFor: opts.cityFor || null };
  let busy = false, sheet = null, lastFocus = null, sign = null;
  setSound(settings.sound);

  const el = doc.createElement('div');
  el.className = 'ftb-menu';
  el.innerHTML =
    `<div class="ftb-card">${skySvg()}<div class="ftb-logo">${logoSvg()}</div>` +
    `<div class="ftb-road"><div class="ftb-stop-wrap">${stopSvg()}</div><div class="ftb-lane"><div class="ftb-bus-wrap"></div></div></div></div>` +
    `<div class="ftb-panel">` +
    `<button type="button" class="ftb-play" data-act="play"></button>` +
    `<div class="ftb-stats" aria-live="polite"></div>` +
    `<div class="ftb-row">` +
    `<button type="button" class="ftb-btn" data-act="past" aria-label="Past days">${icon('calendar')}<span class="ftb-badge" hidden></span><span class="ftb-cap">Days</span></button>` +
    `<button type="button" class="ftb-btn" data-act="how" aria-label="How to play">${icon('help')}<span class="ftb-cap">How</span></button>` +
    `<button type="button" class="ftb-btn" data-act="sound" aria-label="Sound"></button>` +
    `<button type="button" class="ftb-btn" data-act="settings" aria-label="Settings">${icon('gear')}<span class="ftb-cap">Settings</span></button>` +
    `</div></div><div class="ftb-scrim" hidden></div>`;
  root.append(el);
  const q = s => el.querySelector(s);

  const todayDay = () => state.today?.day || dayOf();
  const todayDate = () => state.today?.date || dateOfDay(todayDay());
  const cityName = () => state.today?.city || state.cityFor?.(todayDay(), todayDate()) || '';

  function haptic(ms = 8) { if (settings.haptics) try { navigator.vibrate?.(ms); } catch { /* unsupported */ } }
  function applyMotion() { el.dataset.motion = settings.motion; }

  function renderPlay() {
    const day = todayDay(), city = cityName(), result = state.history[todayDate()];
    const buses = state.today?.buses;
    q('.ftb-play').innerHTML =
      `<span class="ftb-play-ic">${busy ? '<span class="ftb-dots"><i></i><i></i><i></i></span>' : icon('play')}</span>` +
      `<span class="ftb-play-main"><b>${esc(city || 'Day ' + day)}</b>${state.today?.state ? `<small>${esc(state.today.state)}</small>` : ''}</span>` +
      `<span class="ftb-play-meta"><span class="ftb-chip" title="Day">#${day}</span>` +
      (buses ? `<span class="ftb-chip" title="Buses">${icon('bus')}${buses}</span>` : '') +
      (result?.score != null ? `<span class="ftb-chip ftb-chip-done" title="Your score">${icon('person')}${compact(result.score)}</span>` : '') + `</span>`;
    q('.ftb-play').setAttribute('aria-label', `${result ? 'Replay' : 'Play'} day ${day}${city ? ', ' + city : ''}${buses ? ', ' + buses + ' buses' : ''}`);
    q('.ftb-play').classList.toggle('busy', busy);
    const nextSign = city || 'DAY ' + day; // redraw the bus only when its sign changes, so it keeps driving
    if (nextSign !== sign) { sign = nextSign; q('.ftb-bus-wrap').innerHTML = busSvg(sign); }
  }
  function renderStats() {
    const run = streak(state.history, todayDay()), count = playedCount(state.history);
    q('.ftb-stats').innerHTML = count ?
      `<span title="Days in a row">${icon('flame')}${run}</span><span title="Days played">${icon('check')}${count}</span>` : '';
    const missed = todayDay() - count;
    const badge = q('.ftb-badge');
    badge.hidden = !(missed > 1);
    badge.textContent = missed > 99 ? '99+' : String(missed);
  }
  function renderSound() {
    const b = q('[data-act="sound"]');
    b.innerHTML = icon(settings.sound ? 'soundOn' : 'soundOff') + `<span class="ftb-cap">${settings.sound ? 'Sound' : 'Muted'}</span>`;
    b.setAttribute('aria-pressed', String(settings.sound));
    b.setAttribute('aria-label', settings.sound ? 'Sound on' : 'Sound off');
  }
  function render() { applyMotion(); renderPlay(); renderStats(); renderSound(); }

  function save(change) {
    settings = { ...settings, ...change };
    writeSettings(store, settings);
    setSound(settings.sound);
    applyMotion();
    renderSound();
    opts.onSettings?.({ ...settings });
  }

  // Sheets: one at a time, as a bottom sheet on phones and a card on wide screens.
  function openSheet(name, html, label) {
    closeSheet(true);
    lastFocus = doc.activeElement;
    sheet = doc.createElement('div');
    sheet.className = `ftb-sheet ftb-sheet-${name}`;
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', label);
    sheet.innerHTML = `<div class="ftb-grab" aria-hidden="true"></div><button type="button" class="ftb-x" data-act="close" aria-label="Close">${icon('close')}</button>${html}`;
    el.append(sheet);
    q('.ftb-scrim').hidden = false;
    el.classList.add('ftb-has-sheet');
    requestAnimationFrame(() => requestAnimationFrame(() => { sheet?.classList.add('open'); q('.ftb-scrim').classList.add('open'); }));
    play('open'); haptic();
    (sheet.querySelector('.ftb-first') || sheet.querySelector('.ftb-x')).focus({ preventScroll: true });
  }
  function closeSheet(quiet = false) {
    if (!sheet) return;
    const old = sheet; sheet = null;
    old.classList.remove('open'); q('.ftb-scrim').classList.remove('open');
    el.classList.remove('ftb-has-sheet');
    const done = () => { old.remove(); if (!sheet) q('.ftb-scrim').hidden = true; };
    if (quiet || settings.motion === 'reduced') done(); else setTimeout(done, 260);
    if (!quiet) { play('close'); lastFocus?.focus?.({ preventScroll: true }); }
  }

  function pastSheet() {
    const days = pastDays({ today: todayDay(), cityFor: state.cityFor, history: state.history });
    const tiles = days.map(d => {
      const city = d.today ? cityName() : d.city;
      return `<button type="button" class="ftb-day${d.today ? ' today' : ''}${d.result ? ' done' : ''}" data-day="${d.day}" aria-label="Day ${d.day}${city ? ', ' + esc(city) : ''}${d.result?.score != null ? ', score ' + d.result.score : ''}">` +
        `<b>${d.day}</b>${city ? `<span class="ftb-day-city">${esc(city)}</span>` : ''}` +
        (d.result ? `<span class="ftb-day-score">${d.result.score != null ? icon('person') + compact(d.result.score) : icon('check')}</span>` : '') + `</button>`;
    }).join('');
    openSheet('past', `<h2 class="ftb-h">${icon('calendar')}<span>${days.length}</span></h2><div class="ftb-days">${tiles}</div>`, 'Past days');
    sheet.querySelector('.ftb-day')?.classList.add('ftb-first');
    sheet.querySelector('.ftb-first')?.focus({ preventScroll: true });
  }
  function howSheet() {
    const step = (ic, text, extra = '') => `<li>${extra || `<span class="ftb-step-ic">${icon(ic)}</span>`}<span>${text}</span></li>`;
    const buses = state.today?.buses;
    openSheet('how',
      `<ol class="ftb-steps">` +
      step('route', 'Draw bus routes on real streets.') +
      step('clock', 'Choose how often each one runs.') +
      step('', 'Score one point for each person who can reach a job within 30 minutes.', `<span class="ftb-step-ic ftb-thirty">${icon('person')}<b>30′</b>${icon('job')}</span>`) +
      step('bus', `${buses ? `You get ${buses} buses` : 'Buses are limited'}, so every route is a trade.`) +
      `</ol><p class="ftb-note">${icon('calendar')}Everyone gets the same city. A new one comes each day.</p>` +
      `<button type="button" class="ftb-ok ftb-first" data-act="close">${icon('check')}</button>`, 'How to play');
  }
  function settingsSheet() {
    const row = (key, ic, label, on) => `<button type="button" class="ftb-toggle" role="switch" data-set="${key}" aria-checked="${on}">` +
      `${icon(ic)}<span>${label}</span><i class="ftb-switch" aria-hidden="true"></i></button>`;
    openSheet('settings',
      `<h2 class="ftb-h">${icon('gear')}</h2><div class="ftb-toggles">` +
      row('sound', settings.sound ? 'soundOn' : 'soundOff', 'Sound', settings.sound) +
      (typeof navigator !== 'undefined' && 'vibrate' in navigator ? row('haptics', 'vibrate', 'Vibration', settings.haptics) : '') +
      row('motion', 'motion', 'Motion', settings.motion === 'full') + `</div>`, 'Settings');
    sheet.querySelector('.ftb-toggle')?.classList.add('ftb-first');
    sheet.querySelector('.ftb-first')?.focus({ preventScroll: true });
  }

  async function start(day, past) {
    if (busy) return;
    const date = dateOfDay(day);
    play('bell'); haptic(14);
    closeSheet(true);
    let result;
    try { result = opts.onPlay?.({ day, date, past }); } catch (err) { console.error(err); return; }
    if (result && typeof result.then === 'function') {
      busy = true; renderPlay();
      try { await result; } catch (err) { console.error(err); busy = false; renderPlay(); return; }
      busy = false; renderPlay();
    }
    if (result !== false) hide();
  }

  function onClick(event) {
    unlock();
    const t = event.target.closest('button, .ftb-scrim');
    if (!t || !el.contains(t)) return;
    if (t.classList.contains('ftb-scrim')) return closeSheet();
    const act = t.dataset.act;
    if (t.dataset.day) return start(Number(t.dataset.day), Number(t.dataset.day) !== todayDay());
    if (t.dataset.set) {
      const key = t.dataset.set;
      const next = key === 'motion' ? { motion: settings.motion === 'full' ? 'reduced' : 'full' } : { [key]: !settings[key] };
      save(next);
      const on = key === 'motion' ? settings.motion === 'full' : settings[key];
      t.setAttribute('aria-checked', String(on));
      if (key === 'sound') t.querySelector('.ftb-ic').outerHTML = icon(on ? 'soundOn' : 'soundOff');
      play('toggle'); haptic();
      return;
    }
    if (act === 'play') return start(todayDay(), false);
    if (act === 'close') return closeSheet();
    if (act === 'past') return pastSheet();
    if (act === 'how') { if (opts.onHowTo) { play('tap'); return opts.onHowTo(); } return howSheet(); }
    if (act === 'settings') return settingsSheet();
    if (act === 'sound') { save({ sound: !settings.sound }); play('toggle'); haptic(); }
  }
  function onKey(event) {
    if (el.hidden) return;
    if (event.key === 'Escape' && sheet) { event.preventDefault(); closeSheet(); }
    else if (event.key === 'Tab' && sheet) { // keep focus inside the open sheet
      const items = [...sheet.querySelectorAll('button')];
      const i = items.indexOf(doc.activeElement);
      if (event.shiftKey && i <= 0) { event.preventDefault(); items.at(-1).focus(); }
      else if (!event.shiftKey && i === items.length - 1) { event.preventDefault(); items[0].focus(); }
    }
  }
  // Swipe a sheet down to close it.
  let drag = null;
  function onDown(e) { if (sheet && e.target.closest('.ftb-grab')) drag = { y: e.clientY, id: e.pointerId }; }
  function onMove(e) { if (drag && sheet && e.pointerId === drag.id) sheet.style.transform = `translateY(${Math.max(0, e.clientY - drag.y)}px)`; }
  function onUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const moved = e.clientY - drag.y; drag = null;
    if (!sheet) return;
    sheet.style.transform = '';
    if (moved > 70) closeSheet();
  }

  el.addEventListener('click', onClick);
  el.addEventListener('pointerdown', onDown);
  doc.addEventListener('pointermove', onMove);
  doc.addEventListener('pointerup', onUp);
  doc.addEventListener('keydown', onKey);

  function show() {
    el.hidden = false;
    el.classList.remove('ftb-out');
    el.classList.remove('ftb-intro'); void el.offsetWidth; el.classList.add('ftb-intro');
    render();
    if (globalThis.matchMedia?.('(hover: hover)').matches) q('.ftb-play').focus({ preventScroll: true });
  }
  function hide() {
    closeSheet(true);
    if (settings.motion === 'reduced') { el.hidden = true; return; }
    el.classList.add('ftb-out');
    setTimeout(() => { if (el.classList.contains('ftb-out')) el.hidden = true; }, 340);
  }
  function destroy() {
    el.removeEventListener('click', onClick);
    el.removeEventListener('pointerdown', onDown);
    doc.removeEventListener('pointermove', onMove);
    doc.removeEventListener('pointerup', onUp);
    doc.removeEventListener('keydown', onKey);
    el.remove();
  }
  show();
  return {
    el, show, hide, destroy,
    settings: () => ({ ...settings }),
    update(next = {}) {
      if ('today' in next) state.today = next.today;
      if ('history' in next) state.history = next.history || {};
      if ('cityFor' in next) state.cityFor = next.cityFor;
      render();
    }
  };
}

export { dayOf, dateOfDay, isoDate };
