// Creature roles and shop hints. Display only: a role describes how a creature
// already fights under simulate(); it never changes a stat. Pure: no DOM.
import { commanderById, commanderFit } from './commanders.mjs';
import { TRAIT_TABLE, cardById } from './roster.mjs';
import { reachOf } from './simulate.mjs';
import { countColors } from './traits.mjs';

export const ROLES = {
  tank: { name: 'Tank', icon: '⛊', text: 'Lots of life. Holds the front so others can work.' },
  fighter: { name: 'Fighter', icon: '⚔', text: 'Walks up and trades blows in melee.' },
  assassin: { name: 'Assassin', icon: '🗡', text: 'Takes down one important enemy fast.' },
  flier: { name: 'Flier', icon: '🜁', text: 'Flies over the front line to hit the back row.' },
  mage: { name: 'Mage', icon: '✦', text: 'Attacks or casts from range.' },
  support: { name: 'Support', icon: '✚', text: 'Shields, speeds up or strengthens allies.' },
  healer: { name: 'Healer', icon: '♥', text: 'Restores life to keep the board standing.' },
  disruptor: { name: 'Disruptor', icon: '⌛', text: 'Stops, grounds or strips enemies.' },
};

// Chosen per creature from what it does in a fight.
const ROLE_OF = {
  'healers-hawk': 'flier', 'siren-stormtamer': 'support', 'typhoid-rats': 'assassin', 'goblin-guide': 'fighter',
  'llanowar-elves': 'support', 'adanto-vanguard': 'tank', 'child-of-night': 'fighter', 'viashino-pyromancer': 'mage',
  'runeclaw-bear': 'fighter', 'qasali-pridemage': 'support', 'ice-fang-coatl': 'flier', 'phantom-warrior': 'assassin',
  'banisher-priest': 'disruptor', 'aether-adept': 'disruptor', 'vampire-nighthawk': 'flier', guttersnipe: 'mage',
  'centaur-courser': 'fighter', 'mayhem-devil': 'fighter', 'reflector-mage': 'disruptor', hellrider: 'fighter',
  'rumbling-baloth': 'tank', 'bloodbraid-elf': 'fighter', 'sheoldred-the-apocalypse': 'fighter', 'serra-angel': 'flier',
  mulldrifter: 'support', 'gray-merchant-of-asphodel': 'mage', 'baneslayer-angel': 'flier', 'consecrated-sphinx': 'flier',
  'thundermaw-hellkite': 'disruptor', thragtusk: 'healer',
};

export function roleOf(card) {
  const id = ROLE_OF[card.id];
  if (id) return { id, ...ROLES[id] };
  if (card.keywords.includes('flying')) return { id: 'flier', ...ROLES.flier };
  if (reachOf(card) > 1) return { id: 'mage', ...ROLES.mage };
  return { id: card.toughness >= 5 ? 'tank' : 'fighter', ...ROLES[card.toughness >= 5 ? 'tank' : 'fighter'] };
}

export const ROLE_IDS = Object.keys(ROLES);

const FRONT_ROLES = new Set(['tank', 'fighter', 'assassin']);

// What one more copy of a card would do for this run, best first. Each hint is
// { id, text }. `state` is the run (board, bench, commander).
export function shopHints(state, card) {
  const hints = [];
  const owned = [...state.bench, ...state.board];
  const sameOne = owned.filter(unit => unit.cardId === card.id && unit.star === 1).length;
  const sameTwo = owned.filter(unit => unit.cardId === card.id && unit.star === 2).length;
  if (sameOne >= 2) hints.push({ id: 'merge', text: sameTwo >= 2 ? 'Completes 3★ upgrade' : 'Completes 2★ upgrade' });
  else if (sameOne === 1) hints.push({ id: 'pair', text: 'Pair: 2 of 3 for 2★' });
  const fieldColors = new Set(state.board.flatMap(unit => cardById(unit.cardId).colors));
  const fit = state.commander ? commanderFit(state.commander, card, { owned: owned.map(unit => unit.cardId), colors: fieldColors }) : null;
  if (fit) hints.push({ id: 'commander', text: 'Commander synergy: ' + fit });
  const counts = countColors(state.board);
  for (const color of card.colors) {
    const next = TRAIT_TABLE[color].thresholds.find(row => row.count > counts[color]);
    if (next && next.count === counts[color] + 1) { hints.push({ id: 'color', text: 'Activates ' + TRAIT_TABLE[color].name + ': ' + next.label }); break; }
  }
  const roles = state.board.map(unit => roleOf(cardById(unit.cardId)).id);
  const role = roleOf(card).id;
  if (FRONT_ROLES.has(role) && roles.filter(id => FRONT_ROLES.has(id)).length < 2) hints.push({ id: 'front', text: 'Adds frontline' });
  else if (reachOf(card) > 1 && !state.board.some(unit => reachOf(cardById(unit.cardId)) > 1)) hints.push({ id: 'ranged', text: 'Adds ranged' });
  return hints;
}

// A short line on what a commander's board is missing, for the shop header.
export function boardNeeds(state) {
  if (!state.board.length) return 'Place a creature on a glowing tile to fight.';
  const roles = state.board.map(unit => roleOf(cardById(unit.cardId)).id);
  if (!roles.some(id => FRONT_ROLES.has(id))) return 'Your board has no frontline: add a Tank or Fighter.';
  if (!state.board.some(unit => reachOf(cardById(unit.cardId)) > 1) && state.board.length >= 3) return 'Consider a Mage or Flier to reach the back row.';
  const commander = commanderById(state.commander);
  return commander ? 'Plan: ' + commander.plan.text : null;
}
