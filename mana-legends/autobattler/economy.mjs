import { ECONOMY, MAX_LEVEL, RULES_VERSION, UNITS, capFor, cardById, copiesForStar, incomeFor, interestFor, levelRow, poolMax, sellValue, shopOdds } from './roster.mjs';
import { mixSeed, mulberry32 } from './rng.mjs';
import { COMMANDERS, isCommander, treasureFor } from './commanders.mjs';
import { simulate } from './simulate.mjs';
import { activeTraits } from './traits.mjs';

function ok(state, notice = '') {
  return { ok: true, state, notice, error: '' };
}
function fail(previous, error) {
  return { ok: false, state: previous, notice: '', error };
}

export function emptyPool() {
  return Object.fromEntries(UNITS.map(card => [card.id, poolMax(card)]));
}

function pickTier(rng, level) {
  const odds = shopOdds(level);
  let roll = rng() * 100;
  for (let i = 0; i < odds.length; i++) {
    roll -= odds[i];
    if (roll < 0) return i + 1;
  }
  for (let i = odds.length - 1; i >= 0; i--) if (odds[i] > 0) return i + 1;
  return 1;
}

function offerFrom(rng, pool, level) {
  const first = pickTier(rng, level);
  for (let step = 0; step < 5; step++) {
    const tier = ((first - 1 + step) % 5) + 1;
    const choices = UNITS.filter(card => card.cost === tier && pool[card.id] > 0);
    if (!choices.length) continue;
    const card = choices[Math.floor(rng() * choices.length)];
    pool[card.id] -= 1;
    return { cardId: card.id, sold: false };
  }
  return { cardId: null, sold: true };
}

function restoreOffer(state, offer) {
  if (!offer?.cardId || offer.sold) return;
  const card = cardById(offer.cardId);
  state.pool[card.id] = Math.min(poolMax(card), (state.pool[card.id] || 0) + 1);
}

export function rollShop(state) {
  for (const offer of state.shop || []) restoreOffer(state, offer);
  const rng = mulberry32(mixSeed(state.seed, state.round * 10000 + state.shopRolls));
  state.shop = Array.from({ length: ECONOMY.shopSize }, () => offerFrom(rng, state.pool, state.level));
  return state;
}

export function toBoard(units, round, level, commander = null) {
  const placed = units.map(unit => ({
    instanceId: unit.instanceId,
    cardId: unit.cardId,
    star: unit.star,
    col: unit.col,
    row: unit.row,
  }));
  const board = { round, level, units: placed, traits: activeTraits(placed) };
  if (isCommander(commander)) board.commander = commander;
  return board;
}

export function buildOpponent(seed, round) {
  const rng = mulberry32(mixSeed(seed, 800000 + round));
  const level = Math.min(7, 1 + round);
  const cap = capFor(level);
  let mana = 2 + round * 3;
  const chosen = [];
  let guard = 0;
  while (chosen.length < cap && mana > 0 && guard++ < 40) {
    const tier = pickTier(rng, level);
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
    instanceId: 'opp-' + round + '-' + index,
    cardId: card.id,
    star: round >= 6 && index === 0 ? 2 : 1,
    col: index % ECONOMY.cols,
    row: Math.floor(index / ECONOMY.cols),
  }));
  const commander = COMMANDERS[Math.floor(rng() * COMMANDERS.length)].id;
  return { round, level, units, traits: activeTraits(units), commander };
}

export function freshRun(seed) {
  const safe = (seed >>> 0) || 1;
  const state = {
    version: RULES_VERSION,
    seed: safe,
    runId: crypto.randomUUID(),
    nextId: 1,
    round: 1,
    level: ECONOMY.startLevel,
    xp: ECONOMY.startXp,
    mana: incomeFor(1) + ECONOMY.startBonus,
    health: ECONOMY.startHealth,
    phase: 'shop',
    shopRolls: 0,
    shopLocked: false,
    commander: null,
    pool: emptyPool(),
    shop: [],
    bench: [],
    board: [],
    opponent: null,
    opponentLabel: 'AI board',
    match: { source: 'ai', id: null, seed: null },
    lastResult: null,
    career: { wins: 0, bestRound: 0 },
    settings: { sound: false, motion: true },
    coachSeen: false,
    ledger: { reported: false, buys: {}, sells: {}, stars: {} },
  };
  rollShop(state);
  state.opponent = buildOpponent(state.seed, state.round);
  return state;
}

function completesMerge(state, cardId) {
  const copies = [...state.bench, ...state.board].filter(unit => unit.cardId === cardId && unit.star === 1).length;
  return copies >= 2;
}

function mergeNotice(merges) {
  return merges.map(merge => cardById(merge.cardId).name + ' merges into ' + merge.star + ' stars.').join(' ');
}

export function mergeAll(state) {
  const merges = [];
  let guard = 0;
  while (guard++ < 12) {
    const groups = new Map();
    const all = [
      ...state.bench.map(unit => ({ ...unit, zone: 'bench' })),
      ...state.board.map(unit => ({ ...unit, zone: 'board' })),
    ];
    for (const unit of all) {
      if (unit.star >= 3) continue;
      const key = unit.cardId + ':' + unit.star;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(unit);
    }
    const found = [...groups.values()].find(list => list.length >= 3);
    if (!found) break;
    found.sort((a, b) => {
      if (a.zone !== b.zone) return a.zone === 'bench' ? -1 : 1;
      if (a.zone === 'board' && b.zone === 'board') return a.row - b.row || a.col - b.col || (a.instanceId < b.instanceId ? -1 : 1);
      return a.instanceId < b.instanceId ? -1 : 1;
    });
    const chosen = found.slice(0, 3);
    const spot = chosen.filter(unit => unit.zone === 'board').sort((a, b) => a.row - b.row || a.col - b.col)[0];
    const remove = new Set(chosen.map(unit => unit.instanceId));
    state.bench = state.bench.filter(unit => !remove.has(unit.instanceId));
    state.board = state.board.filter(unit => !remove.has(unit.instanceId));
    const merged = { instanceId: 'u' + state.nextId++, cardId: chosen[0].cardId, star: chosen[0].star + 1 };
    if (spot) state.board.push({ ...merged, col: spot.col, row: spot.row });
    else state.bench.push(merged);
    merges.push(merged);
  }
  return merges;
}

function ensureLedger(state) {
  if (!state.ledger || typeof state.ledger !== 'object') state.ledger = { reported: false, buys: {}, sells: {}, stars: {} };
  state.ledger.buys ||= {};
  state.ledger.sells ||= {};
  state.ledger.stars ||= {};
  return state.ledger;
}

function noteStars(state) {
  const ledger = ensureLedger(state);
  for (const unit of [...state.bench, ...state.board]) {
    ledger.stars[unit.cardId] = Math.max(ledger.stars[unit.cardId] || 0, unit.star);
  }
}

export function buy(previous, index) {
  const offer = previous.shop[index];
  if (!offer || offer.sold || !offer.cardId) return fail(previous, 'That shop slot is empty.');
  const card = cardById(offer.cardId);
  if (previous.mana < card.cost) return fail(previous, 'You need ' + card.cost + ' mana.');
  if (previous.bench.length >= ECONOMY.benchSize && !completesMerge(previous, card.id)) return fail(previous, 'The bench is full.');
  const state = structuredClone(previous);
  state.mana -= card.cost;
  state.shop[index] = { ...offer, sold: true };
  state.bench.push({ instanceId: 'u' + state.nextId++, cardId: card.id, star: 1 });
  const merges = mergeAll(state);
  const ledger = ensureLedger(state);
  ledger.buys[card.id] = (ledger.buys[card.id] || 0) + 1;
  noteStars(state);
  return ok(state, mergeNotice(merges));
}

export function reroll(previous) {
  if (previous.mana < ECONOMY.rerollCost) return fail(previous, 'Reroll costs ' + ECONOMY.rerollCost + ' mana.');
  const state = structuredClone(previous);
  state.mana -= ECONOMY.rerollCost;
  state.shopRolls += 1;
  rollShop(state);
  return ok(state);
}

// Spend mana for XP now instead of waiting for the passive XP each round.
export function buyXp(previous) {
  if (previous.phase !== 'shop') return fail(previous, 'Level up between fights.');
  if (previous.level >= MAX_LEVEL) return fail(previous, 'You are at the top level.');
  if (previous.mana < ECONOMY.xpBuyCost) return fail(previous, 'Leveling up costs ' + ECONOMY.xpBuyCost + ' mana.');
  const state = structuredClone(previous);
  state.mana -= ECONOMY.xpBuyCost;
  state.xp += ECONOMY.xpBuyAmount;
  state.level = levelRow(state.xp).level;
  const notice = state.level > previous.level
    ? 'Level ' + state.level + '. You can field ' + capFor(state.level) + ' creatures.'
    : '+' + ECONOMY.xpBuyAmount + ' XP.';
  return ok(state, notice);
}

// A locked shop is kept for the next round instead of rolling a new one.
export function toggleLock(previous) {
  const state = structuredClone(previous);
  state.shopLocked = !previous.shopLocked;
  return ok(state, state.shopLocked ? 'Shop locked for next round.' : 'Shop unlocked.');
}

// What the next round pays, given the current mana and the fight just played.
export function incomePreview(state, won) {
  const base = incomeFor(state.round + 1);
  const win = won ? ECONOMY.winBonus : 0;
  const interest = interestFor(state.mana);
  // Korvold: mana for your creatures that died in the last fight.
  const treasure = treasureFor(state.commander, state.lastResult);
  return { base, win, interest, treasure, total: base + win + interest + treasure };
}

export function sell(previous, instanceId) {
  const unit = previous.board.find(entry => entry.instanceId === instanceId) || previous.bench.find(entry => entry.instanceId === instanceId);
  if (!unit) return fail(previous, 'Select a creature to sell.');
  const card = cardById(unit.cardId);
  const value = sellValue(card, unit.star);
  const state = structuredClone(previous);
  state.mana += value;
  state.pool[card.id] = Math.min(poolMax(card), state.pool[card.id] + copiesForStar(unit.star));
  state.board = state.board.filter(entry => entry.instanceId !== instanceId);
  state.bench = state.bench.filter(entry => entry.instanceId !== instanceId);
  const ledger = ensureLedger(state);
  ledger.sells[card.id] = (ledger.sells[card.id] || 0) + 1;
  return ok(state, 'Sold ' + card.name + ' for ' + value + ' mana.');
}

export function place(previous, instanceId, col, row) {
  if (!Number.isInteger(col) || !Number.isInteger(row) || col < 0 || row < 0 || col >= ECONOMY.cols || row >= ECONOMY.rows) {
    return fail(previous, 'That cell is off the board.');
  }
  const fromBench = previous.bench.findIndex(unit => unit.instanceId === instanceId);
  const fromBoard = previous.board.findIndex(unit => unit.instanceId === instanceId);
  if (fromBench < 0 && fromBoard < 0) return fail(previous, 'Select a creature first.');
  const state = structuredClone(previous);
  const occupant = state.board.findIndex(unit => unit.col === col && unit.row === row && unit.instanceId !== instanceId);
  if (fromBench >= 0) {
    const moving = state.bench[fromBench];
    if (occupant >= 0) {
      const swapped = state.board[occupant];
      state.bench[fromBench] = { instanceId: swapped.instanceId, cardId: swapped.cardId, star: swapped.star };
      state.board[occupant] = { instanceId: moving.instanceId, cardId: moving.cardId, star: moving.star, col, row };
      return ok(state);
    }
    if (state.board.length >= capFor(state.level)) return fail(state, 'Your level fields ' + capFor(state.level) + ' creatures. Sell, bench, or merge one.');
    state.bench.splice(fromBench, 1);
    state.board.push({ ...moving, col, row });
    return ok(state);
  }
  const moving = state.board[fromBoard];
  if (occupant >= 0) {
    const swapped = state.board[occupant];
    const previousCol = moving.col;
    const previousRow = moving.row;
    moving.col = col;
    moving.row = row;
    swapped.col = previousCol;
    swapped.row = previousRow;
    return ok(state);
  }
  moving.col = col;
  moving.row = row;
  return ok(state);
}

export function recall(previous, instanceId) {
  const index = previous.board.findIndex(unit => unit.instanceId === instanceId);
  if (index < 0) return fail(previous, 'That creature is not on the board.');
  if (previous.bench.length >= ECONOMY.benchSize) return fail(previous, 'The bench is full.');
  const state = structuredClone(previous);
  const [unit] = state.board.splice(index, 1);
  state.bench.push({ instanceId: unit.instanceId, cardId: unit.cardId, star: unit.star });
  return ok(state);
}

// A run starts by choosing one commander. It cannot change until the next run.
export function chooseCommander(previous, id) {
  if (!isCommander(id)) return fail(previous, 'Choose one of the three commanders.');
  if (previous.commander) return fail(previous, 'Your commander is set for this run.');
  const state = structuredClone(previous);
  state.commander = id;
  return ok(state);
}

export function fight(previous) {
  if (!previous.board.length) return fail(previous, 'Place at least one creature.');
  const state = structuredClone(previous);
  const boardA = toBoard(state.board, state.round, state.level, state.commander);
  const boardB = state.opponent?.units?.length ? { ...state.opponent, round: state.round } : buildOpponent(state.seed, state.round);
  const combatSeed = state.match?.source === 'player' && Number.isInteger(state.match.seed)
    ? (state.match.seed >>> 0) || 1
    : mixSeed(state.seed, 400000 + state.round);
  const result = simulate(boardA, boardB, combatSeed);
  state.lastResult = result;
  state.opponent = boardB;
  state.career.bestRound = Math.max(state.career.bestRound || 0, state.round);
  if (result.winner === 'A') {
    state.phase = state.round >= ECONOMY.roundsToWin ? 'victory' : 'resolve';
    if (state.phase === 'victory') state.career.wins = (state.career.wins || 0) + 1;
  } else {
    state.health = Math.max(0, state.health - result.healthLoss.A);
    state.phase = state.health <= 0 ? 'defeat' : 'resolve';
  }
  return ok(state);
}

export function nextRound(previous) {
  if (previous.phase !== 'resolve') return fail(previous, 'The fight is not over.');
  const state = structuredClone(previous);
  const won = state.lastResult?.winner === 'A';
  const lifeLoss = won ? 0 : state.lastResult?.healthLoss?.A || 0;
  state.lastLog = (state.lastResult?.log || state.lastLog || []).slice(-80);
  const pay = incomePreview(state, won);
  state.round += 1;
  state.xp += ECONOMY.xpPerRound;
  state.level = levelRow(state.xp).level;
  state.mana += pay.total;
  state.phase = 'shop';
  state.shopRolls = 0;
  state.lastResult = null;
  const keep = state.shopLocked && state.shop.some(offer => offer.cardId && !offer.sold);
  state.shopLocked = false;
  if (!keep) rollShop(state);
  state.opponent = buildOpponent(state.seed, state.round);
  state.opponentLabel = 'AI board';
  state.match = { source: 'ai', id: null, seed: null };
  const parts = [pay.base + ' income'];
  if (pay.win) parts.push(pay.win + ' for the win');
  if (pay.interest) parts.push(pay.interest + ' interest');
  if (pay.treasure) parts.push(pay.treasure + ' from Korvold');
  const notice = (won ? 'You won the fight. ' : 'You lost ' + lifeLoss + ' life. ') + '+' + pay.total + ' mana (' + parts.join(', ') + ')' + (keep ? '. Shop kept.' : '.');
  return ok(state, notice);
}

export function applyOpponent(previous, offer) {
  if (!offer?.opponent?.units?.length || typeof offer.matchId !== 'string' || !Number.isInteger(offer.seed)) return previous;
  const state = structuredClone(previous);
  state.opponent = { ...offer.opponent, round: state.round };
  state.opponentLabel = String(offer.name || 'Planeswalker').slice(0, 32);
  state.match = { source: 'player', id: offer.matchId, seed: offer.seed >>> 0 };
  return state;
}

export function restart(previous, seed) {
  const next = freshRun(seed);
  next.career = {
    wins: previous?.career?.wins || 0,
    bestRound: previous?.career?.bestRound || 0,
  };
  next.settings = {
    sound: previous?.settings?.sound === true,
    motion: previous?.settings?.motion !== false,
  };
  // Volume and fight speed are preferences, not run state, so they carry over.
  if (Number.isFinite(previous?.settings?.volume)) next.settings.volume = Math.min(100, Math.max(0, previous.settings.volume));
  if (previous?.settings?.speed === 2) next.settings.speed = 2;
  if (previous?.settings?.quality === 'low') next.settings.quality = 'low';
  next.coachSeen = previous?.coachSeen === true;
  return next;
}
