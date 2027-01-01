// Pure helpers for the Fix the Bus menu: day numbers, saved settings and the numbers the menu
// shows. No DOM here, so node tests can run them.

// Day 1 is January 1, 2027. Days follow the player's own calendar date.
export const EPOCH = '2027-01-01';
const DAY = 864e5;
const utc = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const isoDate = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const dayOf = (iso = isoDate()) => Math.floor((utc(iso) - utc(EPOCH)) / DAY) + 1;
export const dateOfDay = day => new Date(utc(EPOCH) + (day - 1) * DAY).toISOString().slice(0, 10);

export const SETTINGS_KEY = 'fix-the-bus:settings';
export const DEFAULTS = Object.freeze({ sound: true, haptics: true, motion: 'full' });

export function readSettings(store, base = {}) {
  let saved = {};
  try { saved = JSON.parse(store?.getItem(SETTINGS_KEY) || '{}') || {}; } catch { saved = {}; }
  const out = { ...DEFAULTS, ...base };
  for (const key of Object.keys(DEFAULTS)) if (typeof saved[key] === typeof DEFAULTS[key]) out[key] = saved[key];
  if (out.motion !== 'full' && out.motion !== 'reduced') out.motion = 'full';
  return out;
}
export function writeSettings(store, settings) {
  const clean = {};
  for (const key of Object.keys(DEFAULTS)) clean[key] = settings[key];
  try { store?.setItem(SETTINGS_KEY, JSON.stringify(clean)); } catch { /* private mode: keep it for this visit */ }
  return clean;
}

// Days in a row played, ending today or yesterday (a streak survives until today is over).
export function streak(history = {}, today = dayOf()) {
  const played = day => !!history[dateOfDay(day)];
  let day = played(today) ? today : today - 1, count = 0;
  while (day >= 1 && played(day)) { count++; day--; }
  return count;
}
export const playedCount = (history = {}) => Object.values(history).filter(Boolean).length;

// 950, 1.2k, 12k, 1.4M: riders fit on a small tile.
export function compact(n) {
  if (!Number.isFinite(n)) return '';
  const a = Math.abs(n), sign = n < 0 ? '−' : '';
  if (a < 1000) return sign + Math.round(a);
  if (a < 999500) return sign + (a < 1e4 ? (a / 1e3).toFixed(1).replace(/\.0$/, '') : Math.round(a / 1e3)) + 'k';
  return sign + (a < 1e7 ? (a / 1e6).toFixed(1).replace(/\.0$/, '') : Math.round(a / 1e6)) + 'M';
}

// The list the past-days sheet shows, newest first.
export function pastDays({ today = dayOf(), cityFor = null, history = {} } = {}) {
  const out = [];
  for (let day = today; day >= 1; day--) {
    const date = dateOfDay(day);
    out.push({ day, date, city: cityFor?.(day, date) || null, result: history[date] || null, today: day === today });
  }
  return out;
}
