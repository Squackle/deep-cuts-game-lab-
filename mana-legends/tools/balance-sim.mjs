// Plays whole expeditions through the real economy and fight code, so balance
// numbers come from the game itself rather than estimates.
//
//   node mana-legends/tools/balance-sim.mjs [runsPerCommander=200] [--json]
//     [--practice] [--plane=<id>] [--no-planes] [--elite] [--bargain]
//     [--planner] [--commanders=a,b] [--color=W|U|B|R|G] [--chase]
//
// --elite takes every elite encounter (rounds 4 and 6) instead of the usual rival.
// --bargain takes every bargain (rounds 2 and 5) it can afford, before shopping.
//
// Each run visits the plane its seed rolls, as in the game, and the report
// splits victories by plane. --plane=<id> puts every run on one plane;
// --no-planes plays the plain rules (streak bonuses still pay).
//
// Two scripted players:
//  - novice: buys the first creature it can afford, fills the board in shop
//    order, never levels up or rerolls.
//  - planner: buys toward merges and its commander's plan, keeps interest,
//    levels on a schedule, rerolls when rich, and stands melee in front.
// Both face the game's own AI opponent (buildOpponent), as an offline run does.
import { COMMANDERS, commanderFit } from '../autobattler/commanders.mjs';
import { bargainOffered, buildOpponent, chooseBargain, chooseElite, eliteOffered, equip, buy, pickEvolution, buyXp, chooseCommander, fight, freshRun, levelCost, looseGear, nextRound, pickArtifact, place, recall, reroll, rerollCost, sell } from '../autobattler/economy.mjs';
import { PLANES, isPlane } from '../autobattler/planes.mjs';
import { mixSeed, mulberry32 } from '../autobattler/rng.mjs';
import { CENTER_OUT, ECONOMY, UNITS, capFor, cardById, shopOdds } from '../autobattler/roster.mjs';
import { reachOf } from '../autobattler/simulate.mjs';
import { activeTraits } from '../autobattler/traits.mjs';

const runs = Number(process.argv[2]) || 200;
const asJson = process.argv.includes('--json');
// --ai=legacy replays the 2.1 opponent builder, for comparison.
const legacy = process.argv.includes('--ai=legacy');
const trace = process.argv.includes('--trace');
// --no-artifacts skips every Artifact Cache, for comparison with 2.6.
const noArtifacts = process.argv.includes('--no-artifacts');
const noPlanes = process.argv.includes('--no-planes');
const elites = process.argv.includes('--elite');
const bargains = process.argv.includes('--bargain');
// --color=<W|U|B|R|G> makes the planner chase one color (off-color creatures
// only for merges), to compare how strong each color's plan is.
const chaseColor = (process.argv.find(arg => arg.startsWith('--color=')) || '').slice('--color='.length) || null;
// --commanders=a,b limits the run to those commanders.
const onlyCommanders = ((process.argv.find(arg => arg.startsWith('--commanders=')) || '').slice('--commanders='.length) || '').split(',').filter(Boolean);
// --chase makes the planner keep and buy copies of its 2-star creatures (3-star hunting).
const chaseStars = process.argv.includes('--chase');
// --planner skips the novice.
const plannerOnly = process.argv.includes('--planner');
const forcedPlane = (process.argv.find(arg => arg.startsWith('--plane=')) || '').slice('--plane='.length) || null;
if (forcedPlane && !isPlane(forcedPlane)) throw new Error('Unknown plane ' + forcedPlane + '. Try one of: ' + PLANES.map(plane => plane.id).join(', '));

// The Artifact Cache: the novice takes the first card, the planner takes its
// favourite. Loose equipment goes on the strongest creature on the field.
const PLANNER_PICKS = ['sword-of-fire-and-ice', 'loxodon-warhammer', 'bonesplitter', 'arcane-signet', 'jeweled-lotus', 'sol-ring', 'skullclamp', 'lightning-greaves', 'mind-stone'];
function takeCache(state, smart) {
  if (!state.cache) return state;
  if (noArtifacts) return { ...state, cache: null };
  const offer = state.cache.offer;
  const id = smart ? [...offer].sort((a, b) => PLANNER_PICKS.indexOf(a) - PLANNER_PICKS.indexOf(b))[0] : offer[0];
  return ok(pickArtifact(state, id), state);
}
// Commander evolutions (2.13): pick one of the two offered, by the run's seed,
// so a before/after comparison picks the same way.
function takeEvolution(state) {
  if (!state.evolution) return state;
  const offer = state.evolution.offer;
  const choice = offer[mixSeed(state.seed, 700000 + state.evolution.tier) % offer.length];
  return ok(pickEvolution(state, choice.id || choice), state);
}
function wearGear(state) {
  let next = state;
  for (const id of looseGear(next)) {
    const wearer = [...next.board].filter(unit => !unit.gear).sort((a, b) => b.star - a.star || cardById(b.cardId).cost - cardById(a.cardId).cost)[0];
    if (!wearer) break;
    next = ok(equip(next, id, wearer.instanceId), next);
  }
  return next;
}

// The 2.1 opponent, copied unchanged except for its exports.
function legacyOpponent(seed, round) {
  const rng = mulberry32(mixSeed(seed, 800000 + round));
  const pickTier = level => {
    const odds = shopOdds(level);
    let roll = rng() * 100;
    for (let i = 0; i < odds.length; i++) { roll -= odds[i]; if (roll < 0) return i + 1; }
    for (let i = odds.length - 1; i >= 0; i--) if (odds[i] > 0) return i + 1;
    return 1;
  };
  const level = Math.min(7, 1 + round);
  const cap = capFor(level);
  let mana = 2 + round * 3;
  const chosen = [];
  let guard = 0;
  while (chosen.length < cap && mana > 0 && guard++ < 40) {
    const tier = pickTier(level);
    const affordable = UNITS.filter(card => card.cost <= mana && (card.cost === tier || chosen.length + 1 === cap));
    const choices = affordable.filter(card => card.cost === tier);
    const pool = choices.length ? choices : UNITS.filter(card => card.cost <= mana);
    if (!pool.length) break;
    const card = pool[Math.floor(rng() * pool.length)];
    mana -= card.cost;
    chosen.push(card);
  }
  chosen.sort((a, b) => b.toughness - a.toughness || b.power - a.power || (a.id < b.id ? -1 : 1));
  const units = chosen.map((card, index) => ({
    instanceId: 'opp-' + round + '-' + index, cardId: card.id, star: round >= 6 && index === 0 ? 2 : 1,
    col: index % ECONOMY.cols, row: Math.floor(index / ECONOMY.cols),
  }));
  const commander = COMMANDERS[Math.floor(rng() * COMMANDERS.length)].id;
  return { round, level, units, traits: activeTraits(units), commander };
}

const ok = (result, fallback) => (result.ok ? result.state : fallback);
const power = unit => cardById(unit.cardId).cost * (unit.star === 3 ? 9 : unit.star === 2 ? 3 : 1);

// Puts the chosen creatures on the field. The planner fields its strongest,
// melee in front and ranged behind; the novice keeps what it has and fills
// empty places from the bench in order.
function arrange(state, smart) {
  let next = state;
  const cap = capFor(next.level);
  const pool = [...next.board, ...next.bench];
  const desired = (smart ? [...pool].sort((a, b) => power(b) - power(a)) : pool).slice(0, cap);
  const keep = new Set(desired.map(unit => unit.instanceId));
  // 1. Off the field with anything not chosen: to the bench, or sold if it is full.
  for (const unit of next.board.filter(entry => !keep.has(entry.instanceId))) {
    next = next.bench.length < ECONOMY.benchSize ? ok(recall(next, unit.instanceId), next) : ok(sell(next, unit.instanceId), next);
  }
  const cells = [];
  for (let row = 0; row < ECONOMY.rows; row++) for (const col of CENTER_OUT) cells.push({ col, row });
  const free = () => cells.find(cell => !next.board.some(unit => unit.col === cell.col && unit.row === cell.row));
  // 2. Field the chosen bench creatures in empty places.
  for (const unit of desired) {
    if (next.board.some(entry => entry.instanceId === unit.instanceId)) continue;
    const cell = free();
    if (cell) next = ok(place(next, unit.instanceId, cell.col, cell.row), next);
  }
  if (!smart) return next;
  // 3. Melee to the front rows, ranged behind: board-to-board swaps only.
  const fielded = desired.filter(unit => next.board.some(entry => entry.instanceId === unit.instanceId));
  const melee = fielded.filter(unit => reachOf(cardById(unit.cardId)) <= 1);
  const ranged = fielded.filter(unit => reachOf(cardById(unit.cardId)) > 1);
  [...melee, ...ranged].forEach((unit, index) => { next = ok(place(next, unit.instanceId, cells[index].col, cells[index].row), next); });
  return next;
}

function shopNovice(state) {
  let next = state;
  for (let guard = 0; guard < 10; guard++) {
    const index = next.shop.findIndex(offer => offer.cardId && !offer.sold && cardById(offer.cardId).cost <= next.mana);
    if (index < 0 || next.bench.length + next.board.length >= ECONOMY.benchSize + capFor(next.level)) break;
    next = ok(buy(next, index), next);
  }
  return arrange(next, false);
}

function wantScore(state, card) {
  const owned = [...state.bench, ...state.board];
  const same = owned.filter(unit => unit.cardId === card.id && unit.star === 1).length;
  const colors = new Set(state.board.flatMap(unit => cardById(unit.cardId).colors));
  let score = card.cost;
  if (same >= 2) score += 20;
  else if (same === 1) score += 6;
  // A copy toward a 3-star: it already holds this creature at 2 stars.
  if (chaseStars && owned.some(unit => unit.cardId === card.id && unit.star === 2)) score += same >= 1 ? 14 : 8;
  if (commanderFit(state.commander, card, { owned: owned.map(unit => unit.cardId), colors })) score += 5;
  if (chaseColor && same < 2) score += card.colors.includes(chaseColor) ? 8 : card.colors.length ? -8 : -2;
  return score;
}

function shopPlanner(state) {
  let next = state;
  // Trim the bench: sell lone 1-star creatures that are not on the way to a merge.
  for (const unit of [...next.bench].sort((a, b) => power(a) - power(b))) {
    if (next.bench.length <= 4) break;
    const copies = [...next.bench, ...next.board].filter(entry => entry.cardId === unit.cardId && entry.star === unit.star).length;
    const climbing = chaseStars && [...next.bench, ...next.board].some(entry => entry.cardId === unit.cardId && entry.star === 2);
    if (unit.star === 1 && copies === 1 && !climbing) next = ok(sell(next, unit.instanceId), next);
  }
  // Level on a schedule: early levels are cheap and add a creature to the field.
  const target = Math.min(7, 2 + Math.floor(next.round / 2) + (next.round >= 6 ? 1 : 0));
  while (next.level < target && next.mana >= levelCost(next) + 2) next = ok(buyXp(next), next);
  for (let pass = 0; pass < 3; pass++) {
    for (let guard = 0; guard < 8; guard++) {
      const options = next.shop.map((offer, index) => ({ offer, index }))
        .filter(({ offer }) => offer.cardId && !offer.sold && cardById(offer.cardId).cost <= next.mana)
        .map(entry => ({ ...entry, score: wantScore(next, cardById(entry.offer.cardId)) }))
        .sort((a, b) => b.score - a.score);
      if (!options.length) break;
      const full = next.bench.length >= ECONOMY.benchSize;
      if (full) {
        // Sell the weakest bench creature that is not part of a pair.
        const weakest = [...next.bench].filter(unit => unit.star === 1).sort((a, b) => power(a) - power(b))[0];
        if (!weakest || options[0].score < 20) break;
        next = ok(sell(next, weakest.instanceId), next);
      }
      // Keep 10 mana for interest once the board is decent, unless finishing a merge.
      const keep = next.round >= 3 && next.board.length >= capFor(next.level) ? 10 : 0;
      if (options[0].score < 20 && next.mana - cardById(options[0].offer.cardId).cost < keep) break;
      next = ok(buy(next, options[0].index), next);
    }
    // Rerolls when rich; on a plane where they are cheap, a little sooner.
    if (next.mana >= 12 + rerollCost(next) && pass < 2) next = ok(reroll(next), next);
    else break;
  }
  return arrange(next, true);
}

function playRun(commander, seed, smart) {
  let state = ok(chooseCommander(freshRun(seed), commander), null);
  if (process.argv.includes('--practice')) state.mode = 'practice';
  if (noPlanes || forcedPlane) {
    state.plane = noPlanes ? null : forcedPlane;
    state.opponent = buildOpponent(state.seed, state.round, state.mode, state.plane);
  }
  const rounds = [];
  for (let guard = 0; guard < 12; guard++) {
    state = takeCache(state, smart);
    state = takeEvolution(state);
    if (bargains && bargainOffered(state)) state = ok(chooseBargain(state, true), state);
    state = smart ? shopPlanner(state) : shopNovice(state);
    if (!state.board.length) {
      // Nothing affordable on the field: the run still has to fight.
      const index = state.bench.length ? -1 : state.shop.findIndex(offer => offer.cardId && !offer.sold);
      if (index >= 0) state = ok(buy(state, index), state);
      state = arrange(state, smart);
    }
    state = wearGear(state);
    if (elites && eliteOffered(state)) state = ok(chooseElite(state, true), state);
    if (legacy) state = { ...state, opponent: legacyOpponent(state.seed, state.round) };
    const result = fight(state);
    if (!result.ok) break;
    state = result.state;
    rounds.push(state.lastResult.winner === 'A');
    if (trace) {
      const show = units => units.map(unit => cardById(unit.cardId).name.split(' ')[0] + '★'.repeat(unit.star) + '@' + unit.col + unit.row).join(' ');
      console.log('R' + state.round, state.lastResult.winner, 'L' + state.level, 'mana', state.mana, '| A', show(state.board), '| bench', state.bench.length, '| B L' + state.opponent.level, show(state.opponent.units));
    }
    if (state.phase === 'victory' || state.phase === 'defeat') break;
    state = ok(nextRound(state), state);
  }
  // Highest star each creature reached this run (the ledger keeps it).
  const stars = Object.values(state.ledger?.stars || {});
  const threeByCost = [0, 0, 0, 0, 0];
  for (const [id, star] of Object.entries(state.ledger?.stars || {})) if (star >= 3) threeByCost[cardById(id).cost - 1] += 1;
  return { threeByCost, victory: state.phase === 'victory', wins: state.record.wins, rounds, ended: rounds.length, health: state.health, reason: state.endReason, plane: state.plane || 'none',
    twoStars: stars.filter(star => star >= 2).length, threeStars: stars.filter(star => star >= 3).length };
}

if (trace) {
  for (const smart of [false, true]) for (let index = 0; index < 3; index++) { console.log('--- ' + (smart ? 'planner' : 'novice') + ' run ' + index); playRun('edgar-markov', 1000 + index * 7919, smart); }
  process.exit(0);
}
const report = {};
for (const smart of plannerOnly ? [true] : [false, true]) {
  const label = smart ? 'planner' : 'novice';
  report[label] = { commanders: {}, byRound: Array.from({ length: ECONOMY.roundsToWin }, () => ({ played: 0, won: 0 })), planes: {} };
  report[label].threeByCost = [0, 0, 0, 0, 0];
  for (const commander of COMMANDERS.filter(entry => !onlyCommanders.length || onlyCommanders.includes(entry.id))) {
    let victories = 0, wins = 0, ended = 0, lostToLife = 0, twoStars = 0, threeStars = 0, anyTwo = 0, anyThree = 0;
    for (let index = 0; index < runs; index++) {
      const run = playRun(commander.id, 1000 + index * 7919, smart);
      if (run.victory) victories += 1;
      const plane = report[label].planes[run.plane] ||= { runs: 0, victories: 0 };
      plane.runs += 1;
      if (run.victory) plane.victories += 1;
      if (run.reason === 'life') lostToLife += 1;
      wins += run.wins;
      ended += run.ended;
      twoStars += run.twoStars;
      threeStars += run.threeStars;
      if (run.twoStars) anyTwo += 1;
      if (run.threeStars) anyThree += 1;
      run.threeByCost.forEach((count, cost) => { report[label].threeByCost[cost] += count; });
      run.rounds.forEach((won, round) => { report[label].byRound[round].played += 1; if (won) report[label].byRound[round].won += 1; });
    }
    report[label].commanders[commander.id] = {
      victoryRate: +(victories / runs).toFixed(3),
      averageWins: +(wins / runs).toFixed(2),
      averageFights: +(ended / runs).toFixed(2),
      outOfLife: +(lostToLife / runs).toFixed(3),
      // Distinct creatures that reached 2 or 3 stars, per run, and the share of runs with any.
      twoStarsPerRun: +(twoStars / runs).toFixed(2),
      threeStarsPerRun: +(threeStars / runs).toFixed(3),
      runsWithTwoStar: +(anyTwo / runs).toFixed(3),
      runsWithThreeStar: +(anyThree / runs).toFixed(3),
    };
  }
}

if (asJson) console.log(JSON.stringify({ runs, report }, null, 2));
else {
  for (const [label, data] of Object.entries(report)) {
    console.log('\n' + label + ' (' + runs + ' runs per commander)');
    console.log('commander'.padEnd(16) + 'victory  avg wins  avg fights  out of life  2★/run  3★/run');
    for (const [id, row] of Object.entries(data.commanders)) {
      console.log(id.padEnd(16) + (row.victoryRate * 100).toFixed(1).padStart(6) + '%' + row.averageWins.toFixed(2).padStart(10) + row.averageFights.toFixed(2).padStart(12) + (row.outOfLife * 100).toFixed(1).padStart(12) + '%' + row.twoStarsPerRun.toFixed(2).padStart(8) + row.threeStarsPerRun.toFixed(3).padStart(8));
    }
    console.log('3★ per 1,000 runs by cost: ' + data.threeByCost.map((count, cost) => (cost + 1) + ': ' + (count / (runs * Object.keys(data.commanders).length) * 1000).toFixed(1)).join('  '));
    console.log('win rate by round: ' + data.byRound.map((row, index) => 'R' + (index + 1) + ' ' + (row.played ? Math.round(row.won / row.played * 100) + '%' : '-')).join('  '));
    console.log('victory by plane: ' + Object.entries(data.planes).sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, row]) => id + ' ' + (row.victories / row.runs * 100).toFixed(1) + '% (' + row.runs + ')').join('  '));
  }
}
