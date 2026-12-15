// Advice shown on the commander screen and in the guide. Display only: nothing
// here is read by simulate(). Recommended creatures follow each commander's
// passive and spell as the rules in commanders.mjs define them.

export const COMMANDER_GUIDE = {
  'the-ur-dragon': {
    difficulty: 2,
    style: 'Flexible midrange',
    strengths: ['Every color bonus activates sooner', 'Dragon\'s Fire grows with each color you field', 'Works with almost any creature'],
    weaknesses: ['Few merges: spreading colors means fewer copies', 'Splash needs three colors and grouped enemies'],
    recommended: ['llanowar-elves', 'viashino-pyromancer', 'mulldrifter', 'thundermaw-hellkite'],
    team: ['adanto-vanguard', 'llanowar-elves', 'viashino-pyromancer', 'ice-fang-coatl', 'child-of-night'],
    tip: 'Field one creature of each color early, then upgrade the best ones.',
  },
  'edgar-markov': {
    difficulty: 1,
    style: 'Wide lifelink swarm',
    strengths: ['Free Vampire tokens every fight', 'Lifelink keeps a wide board alive', 'A finishing drain powers up your Vampires'],
    weaknesses: ['Area damage punishes many small creatures', 'Needs Vampires to make the most tokens'],
    recommended: ['child-of-night', 'vampire-nighthawk', 'bloodbraid-elf', 'gray-merchant-of-asphodel'],
    team: ['child-of-night', 'vampire-nighthawk', 'adanto-vanguard', 'typhoid-rats', 'goblin-guide'],
    tip: 'Every Vampire you field adds a token, up to three.',
  },
  atraxa: {
    difficulty: 2,
    style: 'Keyword value',
    strengths: ['+35% attack on creatures with keywords', 'Proliferate grows every shield', 'Strong late game'],
    weaknesses: ['Shield breakers like Qasali Pridemage', 'Slow start without keyword creatures'],
    recommended: ['serra-angel', 'vampire-nighthawk', 'typhoid-rats', 'healers-hawk'],
    team: ['serra-angel', 'healers-hawk', 'typhoid-rats', 'vampire-nighthawk', 'ice-fang-coatl'],
    tip: 'Vigilance gives a shield, and Proliferate grows it.',
  },
  'niv-mizzet': {
    difficulty: 3,
    style: 'Ability engine',
    strengths: ['Every ability your creatures use deals extra damage', 'Abilities recharge 35% faster', 'Sparks charge a bigger back-row blast'],
    weaknesses: ['Plain fighters add nothing to the engine', 'Fragile casters need a front line'],
    recommended: ['siren-stormtamer', 'viashino-pyromancer', 'aether-adept', 'mulldrifter'],
    team: ['adanto-vanguard', 'viashino-pyromancer', 'aether-adept', 'siren-stormtamer', 'mulldrifter'],
    tip: 'Count your casters: each one triggers Niv-Mizzet.',
  },
  rafiq: {
    difficulty: 2,
    style: 'Go tall',
    strengths: ['Up to +48% life and attack with open space', 'Unflinching Courage turns one creature into a threat', 'Rewards merging stars'],
    weaknesses: ['Few creatures means one removal hurts', 'Swarm boards can surround you'],
    recommended: ['centaur-courser', 'rumbling-baloth', 'serra-angel', 'baneslayer-angel'],
    team: ['rumbling-baloth', 'centaur-courser', 'serra-angel'],
    tip: 'Leave space open under your creature limit and merge copies instead.',
  },
  korvold: {
    difficulty: 3,
    style: 'Sacrifice for value',
    strengths: ['Each death makes your other creatures stronger', 'Pays mana for creatures that died', 'Fling turns a small creature into a big hit'],
    weaknesses: ['Needs cheap creatures that die first', 'Weak if your board is all big creatures'],
    recommended: ['goblin-guide', 'typhoid-rats', 'mayhem-devil', 'thragtusk'],
    team: ['goblin-guide', 'typhoid-rats', 'mayhem-devil', 'llanowar-elves', 'bloodbraid-elf'],
    tip: 'Put cheap creatures in front: they fall first and fuel the rest.',
  },
};

export const DIFFICULTY = ['', 'Easy', 'Medium', 'Hard'];

export const HOW_TO = [
  { title: 'Buy', text: 'Spend mana in the shop. Mana is only for recruiting; your commander casts spells on its own in battle.' },
  { title: 'Place', text: 'Drag creatures onto the glowing tiles, or tap one and then a tile. Your level sets how many fight.' },
  { title: 'Merge', text: 'Three copies of a creature merge into a 2★ version. Three 2★ make a 3★.' },
  { title: 'Fight', text: 'Creatures walk, shoot and cast on their own. Melee fights the nearest enemy; fliers go for the back row.' },
  { title: 'Artifacts', text: 'After fights 2, 4 and 6 the Artifact Cache opens: pick one of three for free. Drag equipment onto a creature (one each); relics work on their own. You hold three at most, and the shop never sells them.' },
  { title: 'Win', text: 'An expedition is 8 fights. Round 8 is the boss. Lose all your life and the run ends early.' },
];
