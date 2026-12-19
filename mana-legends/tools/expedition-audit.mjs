// Run from mana-legends/ with Node. No network, profile or browser.
//   node tools/expedition-audit.mjs [seedsPerPlane=24] [baseline.json] > audit.json
// Reads the *real* shop, lineup, economy, commander and fight code. Fail on any
// rejected action rather than silently counting an incomplete run as a defeat.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as game from '../autobattler/economy.mjs';
import { COMMANDERS, commanderFit, synergiesOf } from '../autobattler/commanders.mjs';
import { CENTER_OUT, ECONOMY, RULES_VERSION, UNITS, capFor, cardById } from '../autobattler/roster.mjs';
import { PLANES, planeFor } from '../autobattler/planes.mjs';
import { countColors } from '../autobattler/traits.mjs';
import { roleOf } from '../autobattler/roles.mjs';
import { mixSeed } from '../autobattler/rng.mjs';
import { reachOf, simulate } from '../autobattler/simulate.mjs';

const samples = Number(process.argv[2] ?? 24);
assert(Number.isInteger(samples) && samples >= 1 && samples <= 10000, 'Expected 1–10000 seeds per plane');
const pilots = ['power', 'formation', 'engine'];
const checked = result => {
  assert(result.ok, result.error);
  return result.state;
};
const mean = list => list.reduce((a, b) => a + b, 0) / list.length;
const percent = x => +(100 * x).toFixed(2);
const owned = state => [...state.board, ...state.bench];

// Only the evaluation of the recruit varies. All pilots merge, buy levels,
// reroll, take the first Cache option and put ranged attackers behind melee.
function scoreFor(state, pilot) {
  const pips = countColors(state.board);
  const context = { owned: owned(state).map(u => u.cardId), colors: new Set(Object.keys(pips).filter(c => pips[c])) };
  return id => {
    const card = cardById(id);
    if (pilot === 'engine' && commanderFit(state.commander, card, context)) return card.cost + 3;
    if (pilot === 'formation') return card.cost + Math.min(3, card.colors.reduce((sum, c) => sum + pips[c], 0));
    return card.cost;
  };
}

function deploy(state, pilot) {
  const score = scoreFor(state, pilot);
  const value = u => score(u.cardId) + 5 * u.star;
  const team = owned(state).sort((a, b) => value(b) - value(a)).slice(0, capFor(state.level));
  const chosen = new Set(team.map(u => u.instanceId));
  if (state.board.length < team.length) state = checked(game.fillBoard(state));
  for (const u of team) {
    if (!state.bench.some(b => b.instanceId === u.instanceId)) continue;
    const out = state.board.find(b => !chosen.has(b.instanceId));
    state = checked(game.place(state, u.instanceId, out.col, out.row));
  }
  const counts = Array(ECONOMY.rows).fill(0);
  for (const u of team) {
    const row = reachOf(cardById(u.cardId)) > 1 ? ECONOMY.rows - 1 : 0;
    const col = CENTER_OUT[counts[row]++];
    const current = state.board.find(b => b.instanceId === u.instanceId);
    if (current.col !== col || current.row !== row) state = checked(game.place(state, u.instanceId, col, row));
  }
  for (const gear of game.looseGear(state)) {
    const wearer = team.find(u => state.board.some(b => b.instanceId === u.instanceId && !b.gear));
    if (wearer) state = checked(game.equip(state, gear, wearer.instanceId));
  }
  return state;
}

function shop(state, pilot, visit) {
  if (state.cache) state = checked(game.pickArtifact(state, state.cache.offer[0]));
  if (game.bargainOffered(state) && (visit & 1)) {
    const offer = game.chooseBargain(state);
    if (offer.ok) state = offer.state;
    else assert.match(offer.error, /Not enough life/);
  }
  if (game.eliteOffered(state) && (visit & 2)) state = checked(game.chooseElite(state));
  const goal = Math.min(7, state.round + 1);
  if (state.level < goal && state.mana >= game.levelCost(state) + 4) state = checked(game.buyXp(state));
  for (let pass = 0; pass < 3; pass++) {
    for (let offer = 0; offer < ECONOMY.shopSize; offer++) {
      const score = scoreFor(state, pilot);
      const copies = id => owned(state).filter(u => u.cardId === id && u.star === 1).length;
      const rank = id => score(id) + 7 * copies(id);
      const pick = state.shop.map(({cardId, sold}, i) => ({id: cardId, sold, i}))
        .filter(o => !o.sold && o.id && cardById(o.id).cost <= state.mana)
        .sort((a, b) => rank(b.id) - rank(a.id))[0];
      if (!pick) break;
      if (state.bench.length >= ECONOMY.benchSize && copies(pick.id) < 2) {
        const weakest = state.bench.filter(u => u.star === 1 && copies(u.cardId) === 1)
          .sort((a, b) => score(a.cardId) - score(b.cardId))[0];
        if (!weakest || weakest.cardId === pick.id || score(weakest.cardId) >= rank(pick.id)) break;
        state = checked(game.sell(state, weakest.instanceId));
      }
      state = checked(game.buy(state, pick.i));
    }
    state = deploy(state, pilot);
    if (pass === 2 || state.mana < game.rerollCost(state) + 3) break;
    state = checked(game.reroll(state));
  }
  return state;
}

function expedition(commander, pilot, seed, plane, i) {
  // Within each plane, cycle all four evolution paths on the same seeds for
  // all pilots and commanders. Older rules without choices skip these steps.
  const path = [i % 2, (i >> 1) % 2];
  let state = checked(game.chooseCommander(game.freshRun(seed), commander));
  assert.equal(state.plane, plane);
  for (let round = 1; round <= ECONOMY.roundsToWin; round++) {
    assert.equal(state.round, round);
    if (state.evolution) state = checked(game.pickEvolution(state, state.evolution.offer[path[state.evolution.tier - 1]]));
    state = checked(game.fight(shop(state, pilot, Math.floor(i / 4) % 4)));
    if (state.phase === 'resolve') state = checked(game.nextRound(state));
    else break;
  }
  assert(['victory', 'defeat'].includes(state.phase));
  return { commander, pilot, seed, plane, path: state.evolutions?.join(''), won: +(state.phase === 'victory'), fights: state.round, wins: state.record.wins };
}

// Probe each card in the same slot against the same AI. A synthetic fixture
// deliberately bypasses the shop: changing just one card isolates the trade
// against equal-cost alternatives, including changes to its team's bonds.
function probe(commander, seed, plane, results) {
  const round = 6;
  const mine = game.buildOpponent(mixSeed(seed, 13), round, 'expedition', plane);
  const opponent = game.buildOpponent(seed, round, 'expedition', plane);
  const index = seed % mine.units.length;
  for (const card of UNITS) {
    const units = mine.units.map((u, i) => i === index ? { ...u, cardId: card.id } : u);
    const board = game.toBoard(units, round, mine.level, commander, mine.relics, plane);
    const { winner } = simulate(board, opponent, mixSeed(seed, 400000 + round));
    results[card.id][commander] += +(winner === 'A');
  }
}

function summarize(rows) {
  return { runs: rows.length, fights: rows.reduce((n, row) => n + row.fights, 0),
    victories: rows.reduce((n, row) => n + row.won, 0), winPct: percent(mean(rows.map(r => r.won))),
    meanWins: +mean(rows.map(r => r.wins)).toFixed(3) };
}
function group(rows, key, list) {
  return Object.fromEntries(list.map(id => [id, summarize(rows.filter(r => r[key] === id))]));
}
// Average differences within a seed before estimating uncertainty. The same
// shops and opponents across pilots are neither independent nor extra samples.
function compare(current, file) {
  const prior = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(prior.paired.length, current.length);
  const grouped = new Map(planes.map(p => [p, new Map()]));
  current.forEach((row, index) => {
    const old = prior.paired[index];
    for (const key of ['commander', 'pilot', 'seed', 'plane']) assert.equal(old[key], row[key], 'Unmatched ' + key);
    const plane = grouped.get(row.plane);
    if (!plane.has(row.seed)) plane.set(row.seed, []);
    plane.get(row.seed).push(row.won - old.won);
  });
  const strata = [...grouped.values()].map(plane => [...plane.values()].map(mean));
  const diff = mean(strata.map(mean));
  const out = { priorRules: prior.rules, deltaPP: percent(diff) };
  if (samples > 1) {
    // Independent plane strata receive equal weight, seeds are the clusters.
    let variance = 0;
    for (const values of strata) {
      const m = mean(values);
      variance += mean(values.map(v => (v - m) ** 2)) / (values.length - 1);
    }
    const half = 1.96 * Math.sqrt(variance) / strata.length;
    out.approx95PP = [percent(diff - half), percent(diff + half)];
  }
  return out;
}
const commanders = COMMANDERS.map(c => c.id);
const planes = PLANES.map(p => p.id);
const seeds = Object.fromEntries(planes.map(p => [p, []]));
for (let i = 0; planes.some(p => seeds[p].length < samples); i++) {
  const seed = 1000 + 7919 * i;
  const stratum = seeds[planeFor(seed)];
  if (stratum.length < samples) stratum.push(seed);
}

const paired = [];
const probes = Object.fromEntries(UNITS.map(c => [c.id, Object.fromEntries(commanders.map(id => [id, 0]))]));
const fixturesPerPlane = Math.min(samples, 8);
for (const plane of planes) for (const [i, seed] of seeds[plane].entries()) {
  for (const commander of commanders) {
    for (const pilot of pilots) paired.push(expedition(commander, pilot, seed, plane, i));
    if (i < fixturesPerPlane) probe(commander, seed, plane, probes);
  }
}
const fixtures = fixturesPerPlane * planes.length;
const roster = UNITS.map(card => {
  const wins = probes[card.id];
  const peers = UNITS.filter(c => c.cost === card.cost && c.id !== card.id);
  const byCommander = Object.fromEntries(commanders.map(id => [id, percent(wins[id] / fixtures)]));
  const own = mean(Object.values(wins));
  const others = mean(peers.map(c => mean(Object.values(probes[c.id]))));
  return { card: card.id, cost: card.cost, role: roleOf(card).name, synergies: synergiesOf(card).map(s => s.commander),
    vsPeersPP: percent((own - others) / fixtures), byCommander };
});
console.log(JSON.stringify({ rules: RULES_VERSION, samples, seeds, total: summarize(paired),
  byPilot: group(paired, 'pilot', pilots), byCommander: group(paired, 'commander', commanders),
  comparison: process.argv[3] ? compare(paired, process.argv[3]) : undefined,
  byPlane: group(paired, 'plane', planes), fixturesPerCommander: fixtures, roster, paired }, null, 2));
