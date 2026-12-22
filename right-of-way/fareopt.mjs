// Best-profit fares for every line at once. Pure: the Money tab passes in
// evaluate(networks) → Promise of each network's monthly net (fares, ride
// grants, running costs and how riders and transfers respond), so this tries
// settings and the forecast does the counting.
//
// One line and one setting at a time (fare, distance or zone rate, off-peak
// discount), keeping the best before moving on, so each line's pick already
// counts the other lines' new fares. Then a finer look around each pick.
import { clampFare, fareTrials } from "./finance.mjs";
import { knob, offOf, offPeak } from "./fares.mjs";

const cents = (n) => Math.round(n * 100) / 100;
// What one line can change, the values to try, and how fine a step can be.
export function dials(l) {
  const out = [{ key: "fare", trials: fareTrials(l), grain: 0.05 }];
  const k = knob(l);
  if (k) out.push({ key: k.key, trials: k.trials, grain: k.key === "perKm" ? 0.01 : 0.05 });
  out.push({ key: "offPeak", trials: offPeak.steps, grain: 0 });
  return out;
}
export const valueOf = (l, key) =>
  key === "fare" ? clampFare(l.fare || 0) : key === "offPeak" ? offOf(l) : knob(l)?.value ?? 0;

// Halfway to each neighbour of v among the values tried, on the dial's grain.
export function between(tried, v, grain) {
  const all = [...new Set(tried)].sort((a, b) => a - b),
    i = all.indexOf(v),
    out = [];
  for (const n of [all[i - 1], all[i + 1]]) {
    if (n === undefined) continue;
    const mid = cents(Math.round((v + n) / 2 / grain) * grain);
    if (mid !== v && mid !== n && !all.includes(mid)) out.push(mid);
  }
  return out;
}

// Rough number of forecasts, for the progress shown while it runs.
export const plan = (lines, fine = 2) =>
  1 +
  lines.reduce(
    (n, l) => n + dials(l).reduce((m, d) => m + d.trials.length + (d.grain ? 2 * fine : 0), 0),
    0,
  );

// lines: the network now. Returns { lines, from, to, changes } with copies of
// the lines at their best settings, or null when stop() says to give up.
export async function optimize(lines, evaluate, { fine = 2, stop = () => false, step = () => {} } = {}) {
  let cur = lines.map((l) => ({ ...l })),
    done = 0;
  const total = plan(lines, fine),
    tried = lines.map(() => ({})),
    ask = async (nets) => {
      const r = await evaluate(nets);
      done += nets.length;
      step(Math.min(done, total), total);
      return stop() ? null : r;
    };
  const first = await ask([cur]);
  if (!first) return null;
  const from = first[0];
  let best = from;
  // Try values of one setting on line i; keep the best if it earns more.
  async function tune(i, key, values) {
    const fresh = values.filter((v) => v !== valueOf(cur[i], key));
    (tried[i][key] ??= []).push(...values);
    if (!fresh.length) return true;
    const nets = fresh.map((v) => cur.map((l, j) => (j === i ? { ...l, [key]: v } : l)));
    const got = await ask(nets);
    if (!got) return false;
    let k = -1;
    got.forEach((n, j) => {
      if (Number.isFinite(n) && n > best + Math.abs(best) * 1e-9 + 1e-12 && (k < 0 || n > got[k])) k = j;
    });
    if (k >= 0) ((best = got[k]), (cur = nets[k]));
    return true;
  }
  for (let i = 0; i < cur.length; i++)
    for (const d of dials(cur[i])) if (!(await tune(i, d.key, d.trials))) return null;
  for (let r = 0; r < fine; r++)
    for (let i = 0; i < cur.length; i++)
      for (const d of dials(cur[i])) {
        if (!d.grain) continue;
        const v = valueOf(cur[i], d.key),
          near = between(tried[i][d.key] || d.trials, v, d.grain);
        if (!(await tune(i, d.key, near))) return null;
      }
  const changes = [];
  lines.forEach((l, i) => {
    for (const d of dials(l)) {
      const a = valueOf(l, d.key),
        b = valueOf(cur[i], d.key);
      if (a !== b) changes.push({ i, key: d.key, from: a, to: b });
    }
  });
  return { lines: cur, from, to: best, changes };
}

// The fare settings of a line, to put back on Undo.
export const fareFields = (l) => ({
  fare: l.fare,
  perKm: l.perKm,
  perZone: l.perZone,
  offPeak: l.offPeak,
});
