// The three commanders a run can start with. Each stands behind its board, has
// one passive and casts one spell on its own during a fight. Pure data and
// helpers: no DOM. simulate() reads these, so changing a number is a rules change.
//
// Picks: The Ur-Dragon, Edgar Markov and Atraxa, Praetors' Voice, long the three
// most-built commanders on EDHREC's all-time list. Names, type lines and colors
// match Scryfall. The passives and spells are this game's own effects, inspired
// by each card's eminence or keywords and named after a real spell in its colors;
// they are not the Oracle text.

export const COMMANDERS = [
  {
    id: 'the-ur-dragon',
    name: 'The Ur-Dragon',
    typeLine: 'Legendary Creature — Dragon Avatar',
    colors: ['W', 'U', 'B', 'R', 'G'],
    art: 'https://cards.scryfall.io/art_crop/front/1/0/10d42b35-844f-4a64-9981-c6118d45e826.jpg?1783915607',
    artist: 'Jaime Jones',
    passive: { kind: 'prism', name: 'Eminence', text: 'Every color you field counts one extra creature toward its trait.' },
    spell: {
      kind: 'breath', name: "Dragon's Fire", first: 30, every: 44, base: 20, perRound: 8,
      text: 'Breathes fire on the enemy with the highest attack.',
      art: 'https://cards.scryfall.io/art_crop/front/3/a/3a06bf6c-1b18-4b00-84a4-d7e36b7ae0c1.jpg?1783908827',
    },
  },
  {
    id: 'edgar-markov',
    name: 'Edgar Markov',
    typeLine: 'Legendary Creature — Vampire Knight',
    colors: ['R', 'W', 'B'],
    art: 'https://cards.scryfall.io/art_crop/front/a/5/a577ba08-0aa8-45be-aa83-d5078770127c.jpg?1783908078',
    artist: 'Volkan Baǵa',
    passive: { kind: 'vampire', name: 'Eminence', text: 'Each fight starts with a Vampire token with lifelink on your back row.' },
    spell: {
      kind: 'thirst', name: "Sorin's Thirst", first: 22, every: 34, base: 12, perRound: 6,
      text: 'Drains the weakest enemy and heals your weakest creature the same amount.',
      art: 'https://cards.scryfall.io/art_crop/front/c/0/c0dacbb2-21e1-4220-bf43-75a0729cdc60.jpg?1783932906',
    },
  },
  {
    id: 'atraxa',
    name: "Atraxa, Praetors' Voice",
    typeLine: 'Legendary Creature — Phyrexian Angel Horror',
    colors: ['G', 'W', 'U', 'B'],
    art: 'https://cards.scryfall.io/art_crop/front/d/0/d0d33d52-3d28-4635-b985-51e126289259.jpg?1783930136',
    artist: 'Victor Adame Minguez',
    passive: { kind: 'keywords', name: 'Praetors’ Voice', bonus: 0.35, text: 'Creatures with flying, vigilance, deathtouch or lifelink get +35% attack.' },
    spell: {
      kind: 'proliferate', name: "Tezzeret's Gambit", first: 30, every: 46, base: 5, perRound: 2,
      text: 'Proliferates: every creature you have gains attack, and shields grow.',
      art: 'https://cards.scryfall.io/art_crop/front/2/9/29ad5bb3-927d-41d0-a000-3826ea117e52.jpg?1783906052',
    },
  },
];

const byId = new Map(COMMANDERS.map(commander => [commander.id, commander]));

export function commanderById(id) {
  return byId.get(id) || null;
}

export function isCommander(id) {
  return byId.has(id);
}

// The colors The Ur-Dragon adds to: one extra count for each color you already field.
export function extraColors(commanderId, counts) {
  const extra = {};
  if (commanderById(commanderId)?.passive.kind !== 'prism') return extra;
  for (const [color, count] of Object.entries(counts)) if (count > 0) extra[color] = 1;
  return extra;
}

export const KEYWORD_SET = ['flying', 'vigilance', 'deathtouch', 'lifelink'];

// How strong a commander's spell is in a given round.
export function spellPower(commander, round) {
  const safe = Number.isInteger(round) && round > 0 ? round : 1;
  return commander.spell.base + commander.spell.perRound * safe;
}

// The Vampire token Edgar Markov makes. Not a shop card: it exists only in a fight.
export const VAMPIRE_TOKEN = {
  id: 'vampire-token',
  name: 'Vampire token',
  typeLine: 'Token Creature — Vampire',
  colors: ['B'],
  cost: 1,
  power: 1,
  toughness: 1,
  keywords: ['lifelink'],
  token: true,
};

export function tokenStats(round) {
  const safe = Number.isInteger(round) && round > 0 ? round : 1;
  return { hp: 30 + 10 * safe, atk: 4 + safe, interval: 7 };
}
