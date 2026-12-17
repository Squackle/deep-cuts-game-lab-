// Repeatable performance scenarios for the 3D arena, run headlessly in Node
// with a no-op WebGL context (tools/headless-gl.mjs).
//
// What it measures: the arena's main-thread (JavaScript) work per frame, draw
// calls, triangles, live effects, canvases painted, shader programs compiled
// mid-fight, and memory across back-to-back fights. What it cannot measure:
// GPU time, fill rate or a real frame rate. A phone runs the same JavaScript
// several times slower than a desktop CPU in Node, so compare runs of this
// tool with each other, never with a device's frame budget.
//
//   node --expose-gc mana-legends/tools/perf-bench.mjs [--scenario all|reference|summons|deaths|casts|longest|marathon]
//        [--quality low|balanced|high] [--batch 0] [--runs 3] [--json]
//
// Every scenario is a fixed pair of round 8 boards and a fixed fight seed, so
// the fight (and its events) is identical from run to run and across graphics
// settings; scenarios were picked by searching seeds 1-300 for the most
// summons, the most deaths within two ticks, the most spell casts and the most
// events (tools/perf-bench.mjs --find reproduces the search).
import { installHeadless, created } from './headless-gl.mjs';

export const SCENARIOS = {
  // A typical round 8 fight between two AI boards (as in tools/scene-cost.mjs).
  reference: { seedA: 777, seedB: 4242, sim: 99, plane: null, note: 'typical round 8 fight' },
  // Seven summons and revivals on Innistrad (the first death on each side returns).
  summons: { seedA: 176, seedB: 1393757, sim: 176, plane: 'innistrad', note: 'most summons and revivals' },
  // Five creatures die within two ticks.
  deaths: { seedA: 208, seedB: 1647165, sim: 208, plane: 'innistrad', note: 'most deaths at once' },
  // 89 spell and ability casts in one fight.
  casts: { seedA: 123, seedB: 974050, sim: 123, plane: 'innistrad', note: 'most spells and abilities' },
  // The longest fight found: 1012 events over 316 ticks.
  longest: { seedA: 125, seedB: 989888, sim: 125, plane: 'innistrad', note: 'most events (1012)' },
};

const pct = (sorted, p) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : 0;
const round2 = v => Math.round(v * 100) / 100;
const median = list => { const s = list.slice().sort((a, b) => a - b); return s[s.length >> 1]; };

let modules = null;
async function load() {
  if (modules) return modules;
  const [{ makeArena }, economy, sim, roster, tokens, commanders] = await Promise.all([
    import('../arena/stage.mjs'), import('../autobattler/economy.mjs'), import('../autobattler/simulate.mjs'),
    import('../autobattler/roster.mjs'), import('../autobattler/tokens.mjs'), import('../autobattler/commanders.mjs'),
  ]);
  modules = { makeArena, ...economy, ...sim, ...roster, ...tokens, ...commanders };
  return modules;
}

export async function fightOf({ seedA, seedB, sim, plane }) {
  const m = await load();
  const a = m.buildOpponent(seedA, 8, 'expedition', plane), b = m.buildOpponent(seedB, 8, 'expedition', plane);
  return { a, b, result: m.simulate(a, b, sim) };
}

function sceneFor(m, a, b) {
  const commanderCard = id => { const c = m.commanderById(id); return c && { id: c.id, name: c.name, typeLine: c.typeLine, colors: c.colors, cost: 6, toughness: 6, keywords: [] }; };
  const commanders = [['A', a.commander], ['B', b.commander]].map(([side, id]) => ({ key: side + ':' + side + '-commander', card: commanderCard(id), commander: true, side, hp: 1, maxHp: 1, star: 1 })).filter(c => c.card);
  const units = [];
  for (const [side, board] of [['A', a], ['B', b]]) for (const unit of board.units) {
    const cell = m.fieldCell(side, unit.col, unit.row);
    units.push({ key: side + ':' + unit.instanceId, instanceId: unit.instanceId, card: m.cardById(unit.cardId), star: unit.star, side, x: cell.x, y: cell.y, hp: 100, maxHp: 100 });
  }
  return { units, commanders };
}

// Plays one fight in an arena. Returns per-frame numbers and the events the
// arena applied, in order (used by tests to show playback never changes).
export async function playFight(arena, host, fightSpec, { frames = 12000, dt = 1000 / 60 } = {}) {
  const m = await load();
  const { a, b, result } = await fightOf(fightSpec);
  const { units, commanders } = sceneFor(m, a, b);
  arena.setScene({ units, commanders, shop: true, pop: false });
  for (let i = 0; i < 20; i++) host.frame(dt);
  const programsBefore = arena.stats().programs, canvasesBefore = created.canvas;
  const cardFor = unit => m.tokenCard(unit.cardId) || m.cardById(unit.cardId);
  const applied = [];
  let done = false;
  arena.play(result, { cardFor, commanders, speed: () => 1, onEvent: event => applied.push(event), onDone: () => { done = true; } });
  const ms = [], calls = [], tris = [], live = [], update = [], render = [];
  let count = 0;
  // The intro runs 4 s at speed 1; canvases painted after it are mid-fight work.
  let introCanvases = null;
  for (; count < frames && !done; count++) {
    if (count === Math.round(4000 / dt)) introCanvases = created.canvas;
    const t0 = performance.now();
    host.frame(dt);
    ms.push(performance.now() - t0);
    const s = arena.stats();
    calls.push(s.calls); tris.push(s.triangles); live.push(s.particles + s.effects);
    if (s.updateMs != null) { update.push(s.updateMs); render.push(s.renderMs); }
  }
  return { result, applied, done, count, ms, calls, tris, live, update, render, programs: arena.stats().programs - programsBefore, canvases: created.canvas - canvasesBefore, canvasesMidFight: introCanvases === null ? 0 : created.canvas - introCanvases };
}

function summarize(runs) {
  // Median of each statistic across runs, to damp Node's noise.
  const of = fn => round2(median(runs.map(fn)));
  const sorted = run => run._sorted ||= run.ms.slice().sort((x, y) => x - y);
  const first = runs[0];
  const avg = list => list.reduce((x, y) => x + y, 0) / Math.max(1, list.length);
  return {
    frames: first.count, finished: first.done, events: first.result.events.length,
    cpuMs: { p50: of(r => pct(sorted(r), .5)), p95: of(r => pct(sorted(r), .95)), p99: of(r => pct(sorted(r), .99)), max: of(r => sorted(r).at(-1)) },
    over4ms: of(r => r.ms.filter(v => v > 4).length), over8ms: of(r => r.ms.filter(v => v > 8).length),
    split: first.update.length ? { updateP50: of(r => pct(r.update.slice().sort((x, y) => x - y), .5)), renderP50: of(r => pct(r.render.slice().sort((x, y) => x - y), .5)) } : null,
    calls: { avg: Math.round(avg(first.calls)), max: Math.max(...first.calls) },
    triangles: { avg: Math.round(avg(first.tris)), max: Math.max(...first.tris) },
    liveEffects: { max: Math.max(...first.live) },
    canvasesInFight: first.canvases, canvasesMidFight: first.canvasesMidFight, programsCompiledInFight: first.programs,
  };
}

// batch: false draws bases, gems and health bars one by one, as before 2.12.
let batchOn = true;
function arenaOptions(quality) {
  return { quality: () => quality, autoLite: () => 0, autoQuality: () => false, motion: () => true, effects: () => 'full', batch: () => batchOn };
}

export async function runScenario(name, { quality = 'high', runs = 3, frames } = {}) {
  const host = installHeadless({ width: 390, height: 844, ratio: 3 });
  const m = await load();
  const out = [];
  for (let i = 0; i < runs; i++) {
    const arena = m.makeArena(host.canvas, arenaOptions(quality));
    out.push(await playFight(arena, host, SCENARIOS[name], { frames }));
    arena.dispose();
  }
  return { scenario: name, quality, note: SCENARIOS[name].note, pixelRatio: null, ...summarize(out) };
}

// Ten fights back to back in one arena (all scenarios twice), the way an
// expedition reuses its stage. Memory that keeps climbing would show here.
export async function marathon({ quality = 'high', loops = 2 } = {}) {
  const host = installHeadless({ width: 390, height: 844, ratio: 3 });
  const m = await load();
  const arena = m.makeArena(host.canvas, arenaOptions(quality));
  const samples = [];
  const gc = globalThis.gc || (() => {});
  for (let loop = 0; loop < loops; loop++) for (const name of Object.keys(SCENARIOS)) {
    await playFight(arena, host, SCENARIOS[name]);
    for (let i = 0; i < 120; i++) host.frame();
    gc(); gc();
    const s = arena.stats();
    samples.push({ fight: samples.length + 1, scenario: name, heapMB: round2(process.memoryUsage().heapUsed / 1048576), geometries: s.geometries, textures: s.textures, programs: s.programs, objects: s.objects });
  }
  arena.dispose();
  return { scenario: 'marathon', quality, gcExposed: !!globalThis.gc, samples };
}

async function find() {
  const m = await load();
  const best = {};
  for (const plane of [null, 'innistrad']) for (let s = 1; s <= 300; s++) {
    const spec = { seedA: s, seedB: s * 7919 + 13, sim: s, plane };
    const { result } = await fightOf(spec);
    const ev = result.events, deaths = ev.filter(e => e.kind === 'death').map(e => e.tick);
    let burst = 0;
    for (let i = 0; i < deaths.length; i++) { let n = 0; for (let j = i; j < deaths.length && deaths[j] - deaths[i] <= 2; j++) n++; burst = Math.max(burst, n); }
    const scores = { summons: ev.filter(e => e.kind === 'spawn').length * 100 + ev.length / 100, deaths: burst * 100 + deaths.length, casts: ev.filter(e => e.kind === 'ability' || e.kind === 'commander').length, longest: ev.length };
    for (const [k, v] of Object.entries(scores)) if (!best[k] || v > best[k].score) best[k] = { score: v, ...spec };
  }
  return best;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
  if (process.argv.includes('--find')) { console.log(JSON.stringify(await find(), null, 1)); process.exit(0); }
  const quality = arg('quality', 'high'), runs = Number(arg('runs', 3)), which = arg('scenario', 'all');
  batchOn = arg('batch', '1') !== '0';
  const names = which === 'all' ? [...Object.keys(SCENARIOS), 'marathon'] : [which];
  const results = [];
  for (const name of names) results.push(name === 'marathon' ? await marathon({ quality }) : await runScenario(name, { quality, runs }));
  if (process.argv.includes('--json')) console.log(JSON.stringify(results, null, 1));
  else for (const r of results) {
    if (r.samples) { console.log(`marathon (${r.quality}): ` + r.samples.map(s => `#${s.fight} ${s.heapMB}MB g${s.geometries} t${s.textures} p${s.programs} o${s.objects}`).join(' | ')); continue; }
    console.log(`${r.scenario.padEnd(9)} ${r.quality.padEnd(8)} frames ${String(r.frames).padStart(5)}  cpu p50 ${r.cpuMs.p50} p95 ${r.cpuMs.p95} p99 ${r.cpuMs.p99} max ${r.cpuMs.max}  >4ms ${r.over4ms} >8ms ${r.over8ms}  ${r.split ? `upd ${r.split.updateP50} rnd ${r.split.renderP50}  ` : ''}calls ${r.calls.avg}/${r.calls.max}  tris ${r.triangles.max}  fx ${r.liveEffects.max}  canvases ${r.canvasesInFight} (mid-fight ${r.canvasesMidFight})  programs ${r.programsCompiledInFight}`);
  }
}
