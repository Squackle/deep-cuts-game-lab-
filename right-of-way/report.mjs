// Run log and data export, kept in the save on this device: a snapshot each
// game year (money in and out, riders, coverage, goals), a row per line each
// year, and the computer's decisions in watch mode (each build, close,
// shorten or skip, why, and the money it expected). Exported as JSON or CSV
// from the in-game menu. Pure: no DOM. Money in $M.
import { incomeOf, costsOf } from "./finance.mjs";

// Most rows kept, oldest dropped first, so a 300-year run stays small.
export const caps = { years: 400, lines: 2500, decisions: 1000 };
const r2 = (n) => Math.round((n || 0) * 100) / 100;
const r3 = (n) => Math.round((n || 0) * 1000) / 1000;

export function ensureLog(s) {
  if (!s.log || typeof s.log !== "object") s.log = {};
  for (const k of ["years", "lines", "decisions"]) if (!Array.isArray(s.log[k])) s.log[k] = [];
  return s.log;
}
const cap = (list, n) => list.length > n && list.splice(0, list.length - n);
const yearOf = (month) => 2026 + Math.floor((month || 0) / 12);

// One decision by the computer (watch mode). act: build | close | shorten |
// straighten | skip. gain: expected change in monthly net, $M a month.
export function logDecision(s, { act, line = "", mode = null, cost = 0, gain = null, fares = null, blocks = null, reason = "" }) {
  const log = ensureLog(s);
  log.decisions.push({
    m: s.month || 0,
    year: yearOf(s.month),
    act,
    line,
    ...(mode != null ? { mode } : {}),
    cost: r2(cost),
    gain: gain == null ? null : r3(gain),
    ...(fares != null ? { fares: r3(fares) } : {}),
    ...(blocks != null ? { blocks: r3(blocks) } : {}),
    reason,
  });
  cap(log.decisions, caps.decisions);
}

// The year to date: money summed over its months from the ledger
// (finance.mjs), the network as it stands, and a row for every line.
// r: the month's forecast; names(l): a line's name; modeNames by index.
export function yearRow(s, r, from = (s.month || 0) - 12) {
  const months = (s.ledger || []).filter((e) => e.m >= from && e.m < s.month),
    sum = (k) => r2(months.reduce((a, e) => a + (k(e) || 0), 0));
  return {
    year: yearOf(Math.max(0, (s.month || 0) - 1)),
    m: s.month || 0,
    months: months.length,
    cash: r2(s.cash),
    debt: r2(s.debt),
    fares: sum((e) => e.f),
    rideGrants: sum((e) => e.g),
    buildGrants: sum((e) => e.b),
    developments: sum((e) => e.rent + Math.max(0, e.park || 0)),
    salesTax: sum((e) => e.lv),
    freight: sum((e) => e.fr),
    income: sum(incomeOf),
    running: sum((e) => e.ops),
    paratransit: sum((e) => e.oh),
    interest: sum((e) => e.i),
    property: sum((e) => (e.fee || 0) + (e.tax || 0) + (e.up || 0) + Math.max(0, -(e.park || 0))),
    costs: sum(costsOf),
    net: sum((e) => e.net),
    riders: Math.round(r?.rides || 0),
    lines: s.lines.length,
    stations: (s.stations || []).filter((v) => !v.plan).length,
    developments_open: (s.sites || []).filter((v) => v.phase === "open").length,
  };
}
export function lineRows(s, r, year, names = (l) => "Line " + l.id, modeNames = []) {
  return s.lines.map((l, i) => {
    const t = r?.stats?.[i] || {};
    return {
      year,
      m: s.month || 0,
      id: l.id,
      name: names(l),
      mode: modeNames[l.mode] || l.mode,
      riders: Math.round(t.rides || 0),
      fares_mo: r3(t.revenue),
      costs_mo: r3((t.expense || 0) + (t.repairs || 0)),
      grants_mo: r3((t.grant || 0) + (t.build || 0)),
      full_pct: Math.round((t.top || 0) * 100),
      fleet: t.fleet ?? null,
      every: t.every ?? null,
    };
  });
}
// The year just ended, into the log. Line money is that month's ($M a month).
export function logYear(s, r, names, modeNames) {
  const log = ensureLog(s),
    year = yearRow(s, r);
  log.years.push(year);
  cap(log.years, caps.years);
  log.lines.push(...lineRows(s, r, year.year, names, modeNames));
  cap(log.lines, caps.lines);
  return year;
}
// The log plus a row for the year so far, for an export.
export function withNow(s, r, names, modeNames) {
  const log = ensureLog(s),
    last = log.years.at(-1)?.m ?? Math.floor((s.month || 0) / 12) * 12,
    now = { ...yearRow(s, r, last), now: true };
  return {
    years: [...log.years, now],
    lines: [...log.lines, ...lineRows(s, r, now.year + " now", names, modeNames)],
    decisions: log.decisions,
  };
}

// Coverage and goals (aims.mjs measure) for a year, when the worker answers.
export function addAims(s, m, aims, floors) {
  const y = ensureLog(s).years.find((v) => v.m === m);
  if (!y || !aims) return null;
  y.jobs45 = aims.access ?? null;
  y.coverage = r3(aims.map);
  y.cities = aims.cities.map((c) => ({ name: c.name, served: r3(c.served), downtown: c.downtown == null ? null : r3(c.downtown) }));
  y.citiesMet = aims.cities.filter((c) => c.served >= floors.served && (c.downtown ?? 0) >= floors.downtown).length;
  y.hsr = aims.hsr.filter((h) => h.ok).length + "/" + aims.hsr.length;
  return y;
}

// Everything, as one JSON document.
export function toJson(s, log, meta = {}) {
  return JSON.stringify(
    {
      game: "Right of Way",
      units: "Money in $M: years are totals for the year, lines are that month (_mo); riders are weekday trips; gain is the expected change in monthly net",
      exported: meta.exported || null,
      mode: meta.mode || "city",
      settings: meta.settings || null,
      month: s.month || 0,
      years: log.years,
      lines: log.lines,
      decisions: log.decisions,
      ledger: s.ledger || [],
    },
    null,
    1,
  );
}

const cell = (v) => {
  if (v == null) return "";
  if (typeof v === "object") v = JSON.stringify(v);
  const t = String(v);
  return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
};
// A table as CSV: columns from the first rows' keys (nested cities flattened).
export function toCsv(rows) {
  const flat = rows.map((row) => {
    const o = {};
    for (const [k, v] of Object.entries(row))
      if (k === "cities" && Array.isArray(v))
        for (const c of v) {
          o[c.name + " served"] = c.served;
          o[c.name + " downtown"] = c.downtown;
        }
      else o[k] = v;
    return o;
  });
  const cols = [];
  for (const o of flat) for (const k of Object.keys(o)) if (!cols.includes(k)) cols.push(k);
  return [cols.map(cell).join(","), ...flat.map((o) => cols.map((k) => cell(o[k])).join(","))].join("\n") + "\n";
}
