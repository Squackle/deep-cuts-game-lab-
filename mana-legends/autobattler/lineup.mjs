// The run's lineup: the smaller set of creatures one expedition draws from.
// With all fifty-odd creatures in every shop, the copies a merge needs were
// spread too thin. Each run draws a set by cost from its seed, so the same
// creatures come back shop after shop and pairs turn into merges. The rival AI
// recruits from the same set. Every color, an early creature in every color
// and a few cards for each commander's plan are always in it, so no
// commander starts a run without its tools.
import { COLORS, ECONOMY, UNITS, cardById } from './roster.mjs';
import { COMMANDERS, commanderFit } from './commanders.mjs';
import { mixSeed, mulberry32 } from './rng.mjs';

const LINEUP_SALT = 0x4c494e45; // 'LINE'
// How many attempts at a draw that meets every rule before the closest one is kept.
const TRIES = 400;

// Creatures per cost in one run's lineup.
export function lineupSize() {
  return ECONOMY.lineup || null;
}
export function lineupTotal() {
  const size = lineupSize();
  return size ? Object.values(size).reduce((sum, count) => sum + count, 0) : UNITS.length;
}

// Rules a lineup keeps (see the comment at the top).
export const LINEUP_RULES = { perColor: 4, earlyPerColor: 1, perCommander: 3 };

// How far a set of cards is from meeting the rules: 0 means it meets all of them.
export function lineupShortfall(cards) {
  let missing = 0;
  for (const color of COLORS) {
    const all = cards.filter(card => card.colors.includes(color)).length;
    const early = cards.filter(card => card.cost <= 2 && card.colors.includes(color)).length;
    missing += Math.max(0, LINEUP_RULES.perColor - all) + Math.max(0, LINEUP_RULES.earlyPerColor - early);
  }
  for (const commander of COMMANDERS) {
    const onPlan = cards.filter(card => commanderFit(commander.id, card, { owned: [], colors: new Set() })).length;
    missing += Math.max(0, LINEUP_RULES.perCommander - onPlan);
  }
  return missing;
}

// The lineup for a seed: card ids in roster order. Null when the rules have no
// lineup (every creature is offered).
export function drawLineup(seed) {
  const size = lineupSize();
  if (!size) return null;
  const rng = mulberry32(mixSeed(seed >>> 0, LINEUP_SALT));
  let best = null;
  for (let attempt = 0; attempt < TRIES; attempt++) {
    const picked = [];
    for (const [cost, count] of Object.entries(size)) {
      const tier = UNITS.filter(card => card.cost === Number(cost));
      // A partial Fisher-Yates shuffle: the first `count` cards are the draw.
      const deck = [...tier];
      for (let i = 0; i < Math.min(count, deck.length); i++) {
        const j = i + Math.floor(rng() * (deck.length - i));
        [deck[i], deck[j]] = [deck[j], deck[i]];
        picked.push(deck[i]);
      }
    }
    const shortfall = lineupShortfall(picked);
    if (!best || shortfall < best.shortfall) best = { picked, shortfall };
    if (!shortfall) break;
  }
  const chosen = new Set(best.picked.map(card => card.id));
  return UNITS.filter(card => chosen.has(card.id)).map(card => card.id);
}

// The creatures a run can recruit: its lineup, or every creature for a run
// saved before lineups (or rules without one).
export function lineupCards(lineup) {
  return Array.isArray(lineup) && lineup.length ? lineup.map(cardById) : UNITS;
}

export function validLineup(lineup) {
  if (lineup === undefined || lineup === null) return true;
  if (!Array.isArray(lineup) || !lineup.length || lineup.length > UNITS.length) return false;
  const ids = new Set(UNITS.map(card => card.id));
  return new Set(lineup).size === lineup.length && lineup.every(id => typeof id === 'string' && ids.has(id));
}
