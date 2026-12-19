// Browser-safe fixtures for simulate(a,b,seed) and arena.play(result,...).
// Node 24: node --expose-gc tools/stress.mjs 120
// Copies and stars here deliberately bypass the shop pool. Never submit these
// synthetic boards to matchmaking. The expedition soak uses ordinary shops.
import { simulate } from '../autobattler/simulate.mjs';
import { COMMANDERS } from '../autobattler/commanders.mjs';
import { CENTER_OUT, ECONOMY, RULES_VERSION, capFor } from '../autobattler/roster.mjs';
import { bargainOffered, chooseBargain, eliteOffered, chooseElite } from '../autobattler/economy.mjs';
import { buy, buyXp, chooseCommander, equip, fight, fillBoard, freshRun, looseGear, nextRound, pickArtifact, pickEvolution, runBoard } from '../autobattler/economy.mjs';
import { validSave } from '../autobattler/save.mjs';

function squad(commander, cards, plane = 'innistrad') {
  return {
    commander, plane, round: ECONOMY.roundsToWin, level: 7, relics: ['jeweled-lotus', 'arcane-signet'],
    units: cards.map(([cardId, star = 3, row = 0, col], i) => ({ cardId, star, col: col ?? CENTER_OUT[i], row })),
  };
}

export function stressScenarios() {
  const mirror = (name, commander, cards, seed) => ({ name, seed, a: squad(commander, cards), b: squad(commander, cards) });
  return [
    mirror('swarm', 'edgar-markov', [
      ['young-pyromancer', 3, 2, 1], ['young-pyromancer', 3, 2, 4],
      ['wurmcoil-engine'], ['wurmcoil-engine'], ['wurmcoil-engine'],
    ], 773),
    mirror('burst', 'edgar-markov', Array(5).fill(['young-pyromancer', 3, 2]), 773),
    mirror('cascade', 'korvold', [
      ['sakura-tribe-elder', 1], ['solemn-simulacrum', 1],
      ['mayhem-devil', 3, 2], ['mayhem-devil', 3, 2], ['mayhem-devil', 3, 2],
    ], 250),
    mirror('regrowth', 'atraxa', [
      ['wurmcoil-engine', 1], ['murderous-redcap', 1], ['kitchen-finks', 1],
      ['eternal-witness', 3, 2], ['eternal-witness', 3, 2],
    ], 817),
    {
      name: 'barrage', seed: 921,
      a: squad('niv-mizzet', [
        ['baneslayer-angel'], ['murderous-redcap'], ['guttersnipe', 3, 2],
        ['walking-ballista', 3, 2], ['man-o-war', 3, 2],
      ]),
      b: squad('the-ur-dragon', [
        ['baneslayer-angel'], ['bloodbraid-elf'], ['wurmcoil-engine'],
        ['siren-stormtamer', 3, 2], ['sheoldred-the-apocalypse', 3, 2],
      ]),
    },
    {
      name: 'champion', seed: 908,
      a: squad('rafiq', [['baneslayer-angel'], ['qasali-pridemage'], ['phantom-warrior']]),
      b: squad('edgar-markov', [
        ['child-of-night'], ['vampire-nighthawk'], ['kalitas-traitor-of-ghet'],
        ['bloodghast'], ['stromkirk-noble'],
      ]),
    },
  ];
}

export function pressure(result) {
  let living = result.opening.length, peakLive = living, tick = -1, events = 0, deaths = 0;
  const counts = { peakEvents: 0, peakDeaths: 0, spawns: 0, revivals: 0, spells: 0, sparks: 0 };
  for (const e of result.events) {
    if (e.tick !== tick) { tick = e.tick; events = deaths = 0; }
    counts.peakEvents = Math.max(counts.peakEvents, ++events);
    if (e.kind === 'death') {
      living--;
      counts.peakDeaths = Math.max(counts.peakDeaths, ++deaths);
    } else if (e.kind === 'spawn') {
      peakLive = Math.max(peakLive, ++living);
      counts.spawns++;
      if (!e.unit.token) counts.revivals++;
    } else if (e.kind === 'commander') {
      if (e.spellKind === 'spark') counts.sparks++;
      else counts.spells++;
    }
  }
  return { events: result.events.length, ticks: result.ticks, peakLive, ...counts };
}

function checked(action) {
  if (!action.ok) throw new Error(action.error);
  return action.state;
}

// Rehydrate all boards through JSON as a remote replay would. Never retain
// entire runs in the profiler, which would make memory sampling meaningless.
export function soakRun(index) {
  const seed = 1000 + index * 7919;
  let state = checked(chooseCommander(freshRun(seed), COMMANDERS[index % COMMANDERS.length].id));
  for (let round = 1; round <= ECONOMY.roundsToWin; round++) {
    if (state.cache) state = checked(pickArtifact(state, state.cache.offer[0]));
    if (state.evolution) state = checked(pickEvolution(state, state.evolution.offer[index % 2]));
    if (eliteOffered(state) && index % 2) state = checked(chooseElite(state));
    if (bargainOffered(state) && index % 3) {
      const deal = chooseBargain(state);
      if (deal.ok) state = deal.state;
      else if (!/Not enough life/.test(deal.error)) throw new Error(deal.error);
    }
    if (round > 1 && state.level < 4 && state.mana >= 6) state = checked(buyXp(state));
    for (let slot = 0; slot < state.shop.length; slot++) {
      const action = buy(state, slot);
      if (action.ok) state = action.state;
    }
    if (state.bench.length && state.board.length < capFor(state.level)) state = checked(fillBoard(state));
    for (const gear of looseGear(state)) {
      const wearer = state.board.find(u => !u.gear);
      if (wearer) state = checked(equip(state, gear, wearer.instanceId));
    }
    if (!validSave(state)) throw new Error('Invalid save at seed ' + seed + ', round ' + round);
    const board = runBoard(state);
    state = checked(fight(state));
    const result = state.lastResult;
    const pair = JSON.parse(JSON.stringify([board, state.opponent]));
    const replay = simulate(...pair, result.seed);
    if (JSON.stringify(replay) !== JSON.stringify(result)) throw new Error('Replay mismatch at seed ' + seed + ', round ' + round);
    if (state.phase === 'victory' || state.phase === 'defeat') {
      return { rounds: round, path: state.record.path, commander: state.commander, plane: state.plane };
    }
    state = checked(nextRound(state));
  }
  throw new Error('Expedition did not finish at seed ' + seed);
}

function percentiles(samples) {
  samples.sort((a, b) => a - b);
  const p = n => +samples[Math.ceil(n * samples.length / 100) - 1].toFixed(3);
  return { p50: p(50), p95: p(95), p99: p(99), max: p(100) };
}

function measure(count) {
  if (!Number.isInteger(count) || count < 1 || count > 10000) throw new Error('Specify 1 to 10000 expeditions.');
  const fixtures = stressScenarios().map(({ name, a, b, seed }) => {
    const result = simulate(a, b, seed);
    return { name, a, b, seed, expected: JSON.stringify(result), pressure: pressure(result), samples: new Float64Array(count) };
  });
  const memory = [];
  function sample(runs) {
    globalThis.gc?.();
    memory.push({ runs, heapUsedBytes: process.memoryUsage().heapUsed });
  }
  // Warm code and caches, including all commanders, before sampling memory.
  for (let i = 0; i < COMMANDERS.length; i++) soakRun(i);
  sample(0);
  let fights = 0, bossRuns = 0;
  for (let i = 0; i < count; i++) {
    for (const test of fixtures) {
      const start = performance.now();
      const result = simulate(test.a, test.b, test.seed);
      test.samples[i] = performance.now() - start;
      if (JSON.stringify(result) !== test.expected) throw new Error(test.name + ' diverged on iteration ' + i);
    }
    const { rounds } = soakRun(i);
    fights += rounds;
    if (rounds === ECONOMY.roundsToWin) bossRuns++;
    if ((i + 1) % Math.ceil(count / 10) === 0 || i + 1 === count) sample(i + 1);
  }
  return {
    rules: RULES_VERSION, node: process.version, runs: count, bossRuns, replayCheckedFights: fights,
    forcedGC: !!globalThis.gc, memory,
    scenarios: fixtures.map(test => ({ name: test.name, ...test.pressure, simulationMs: percentiles(test.samples) })),
  };
}

// Node-only headless playback. Counts Three.js work and verifies the delivery
// of the complete simulation log, without pretending to measure real GPU FPS.
// node tools/stress.mjs --render high 3
export async function renderStress(quality, cycles = 1, fixtures = stressScenarios()) {
  if (!['low', 'balanced', 'high'].includes(quality) || !Number.isInteger(cycles) || cycles < 1) {
    throw new Error('Use --render low|balanced|high [cycles]');
  }
  const { installHeadless } = await import('./headless-gl.mjs');
  const host = installHeadless();
  const { makeArena } = await import('../arena/stage.mjs');
  const { cardById } = await import('../autobattler/roster.mjs');
  const { tokenCard } = await import('../autobattler/tokens.mjs');
  const { commanderById } = await import('../autobattler/commanders.mjs');
  const arena = makeArena(host.canvas, { quality: () => quality, autoQuality: () => false, motion: () => true });
  const cardFor = unit => tokenCard(unit.cardId) || cardById(unit.cardId);
  const scenes = [];
  try {
    for (let cycle = 1; cycle <= cycles; cycle++) for (const { name, a, b, seed } of fixtures) {
      const result = simulate(a, b, seed);
      const expected = JSON.stringify(result);
      const commanders = [a, b].map((board, i) => {
        const side = i ? 'B' : 'A';
        const { id, name, typeLine, colors } = commanderById(board.commander);
        const card = { id, name, typeLine, colors, cost: 6, toughness: 6, keywords: [] };
        return { key: side + ':' + side + '-commander', commander: true, card, side, hp: 1, maxHp: 1, star: 1 };
      });
      let frames = 0, peakCalls = 0, peakTriangles = 0, events = 0, done = false;
      arena.play(result, {
        cardFor, commanders, speed: () => 3,
        onEvent(e) {
          if (result.events[events++] !== e) throw new Error(name + ' playback changed event order');
        },
        onDone() { done = true; },
      });
      while (!done && frames < 4000) {
        host.frame(1000 / 30);
        frames++;
        const stats = arena.stats();
        peakCalls = Math.max(peakCalls, stats.calls);
        peakTriangles = Math.max(peakTriangles, stats.triangles);
      }
      if (!done || events !== result.events.length || expected !== JSON.stringify(result)) {
        throw new Error(name + ' incomplete or mutated replay');
      }
      arena.setScene({ units: [], commanders: [], shop: true });
      host.frame();
      const { geometries, actors, programs } = arena.stats();
      if (actors !== 0) throw new Error(name + ' left actors after clearing the board');
      scenes.push({ cycle, name, frames, events, peakCalls, peakTriangles, geometriesAfterClear: geometries, programsAfterClear: programs });
    }
  } finally {
    arena.dispose();
  }
  return { quality, scenes };
}

if (import.meta.main) {
  const [, , action, quality = 'low', cycles = '1'] = process.argv;
  const report = action === '--render' ? await renderStress(quality, Number(cycles)) : measure(Number(action ?? 120));
  console.log(JSON.stringify(report, null, 2));
}
