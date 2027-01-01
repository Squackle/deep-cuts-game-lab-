// Local saves (this device only). Keys start with "fix-the-bus:".
const P = "fix-the-bus:";
const mem = new Map();
const ls = () => { try { return globalThis.localStorage || null; } catch { return null; } };
export function read(k, fallback = null) {
  try { const s = ls(); const v = s ? s.getItem(P + k) : mem.get(P + k); return v == null ? fallback : JSON.parse(v); }
  catch { return fallback; }
}
export function write(k, v) {
  const text = JSON.stringify(v);
  try { const s = ls(); if (s) s.setItem(P + k, text); else mem.set(P + k, text); } catch { mem.set(P + k, text); }
}

export const settings = () => ({sound: true, ...read("settings", {})});
export const saveSettings = s => write("settings", s);

// Today's work in progress (routes you drew), one slot per day or practice city.
export const slotKey = (day, city) => day ? "day:" + day : "free:" + city;
export const loadSlot = key => read(key, null);
export const saveSlot = (key, data) => write(key, data);

// Results: best score per day, streak of days in a row with a result.
export function stats() { return {days: {}, ...read("stats", {})}; }
export function record(day, result) {
  const s = stats(), old = s.days[day];
  if (!old || result.score > old.score) s.days[day] = result;
  write("stats", s);
  return s;
}
export function streak(s, today) {
  let n = 0;
  for (let d = today; s.days[d]; d--) n++;
  if (!n && s.days[today - 1]) for (let d = today - 1; s.days[d]; d--) n++;
  return n;
}
