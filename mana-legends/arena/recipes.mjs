// Character designs for the battlefield figurines.
// Each creature in the roster has its own recipe, written from what the card's
// illustration and type line show (anatomy, outfit, weapon, palette). Cards without
// a recipe get a sensible figure from their creature types, so a new card never
// renders as a blank. Pure module: no DOM or WebGL, safe to test in Node.

// Body plans the model builder knows.
export const PLANS = ['biped', 'quad', 'drake', 'serpent', 'bird', 'fish', 'centaur', 'rider', 'sphinx', 'praetor'];

// Attack presentations. Each one has its own animation and effect in the arena.
export const ATTACKS = ['swing', 'thrust', 'chop', 'stab', 'claw', 'cast', 'bite', 'gore', 'slam', 'breath', 'sting', 'peck'];

const MAGIC = { W: 'holy', U: 'arcane', B: 'shadow', R: 'fire', G: 'nature', C: 'arcane' };

// Colors are [skin, main cloth, second cloth, metal/trim, glow].
const R = {
  'healers-hawk': {
    plan: 'bird', size: .86, flying: true, attack: 'peck', gait: 'glide', projectile: null,
    colors: { main: '#f4efe2', second: '#9fb7c9', trim: '#e3b04a', glow: '#fff4b8', eye: '#2a2030' },
    crest: true, aura: 'holy',
  },
  'siren-stormtamer': {
    plan: 'biped', size: .9, flying: true, attack: 'cast', gait: 'glide', projectile: 'frost',
    build: 'slim', head: 'human', hair: 'long', hairColor: '#cfeee8', eyes: 'kind', outfit: 'leather',
    colors: { skin: '#a9cfd9', main: '#2f6f8f', second: '#1d3c52', trim: '#d9c37a', glow: '#9ff0ff' },
    wings: 'feather', wingColor: '#3f86c0', weapon: 'staff', staffTop: 'storm', lower: 'legs',
  },
  'typhoid-rats': {
    plan: 'quad', size: .62, attack: 'bite', gait: 'scurry', species: 'rat',
    colors: { skin: '#7c6a5a', main: '#7c6a5a', second: '#cdb8a6', trim: '#d8c9b6', glow: '#b7f06a', eye: '#ff4a3a' },
    fumes: true,
  },
  'goblin-guide': {
    plan: 'biped', size: .74, attack: 'stab', gait: 'quick', build: 'goblin', head: 'goblin', ears: 'goblin', eyes: 'sly', grin: true,
    hair: 'none', outfit: 'leather', colors: { skin: '#8bb04a', main: '#9a4a2c', second: '#5a3a26', trim: '#c9a35a', glow: '#ffb35c' },
    weapon: 'dagger', offhand: 'none', backpack: true, scarf: '#c8402e',
  },
  'llanowar-elves': {
    plan: 'biped', size: .84, attack: 'cast', gait: 'quick', projectile: 'nature', build: 'slim', head: 'elf', ears: 'elf', eyes: 'kind',
    hair: 'long', hairColor: '#6b4424', helm: 'leafhood', outfit: 'robe',
    colors: { skin: '#e7c39a', main: '#3f7a3a', second: '#6a4a2a', trim: '#a8c46a', glow: '#c9f27a' },
    weapon: 'staff', staffTop: 'leaf',
  },
  'adanto-vanguard': {
    plan: 'biped', size: .88, attack: 'swing', gait: 'march', build: 'normal', head: 'vampire', eyes: 'fierce', hair: 'short', hairColor: '#e6e0d6',
    helm: 'morion', outfit: 'plate', cape: '#a3242f',
    colors: { skin: '#e4dbe0', main: '#f1e6cf', second: '#7a2028', trim: '#d9aa4c', glow: '#ff6a7a' },
    weapon: 'sabre', offhand: 'shield', shield: 'round',
  },
  'child-of-night': {
    plan: 'biped', size: .74, attack: 'claw', gait: 'prowl', build: 'child', head: 'vampire', eyes: 'glow', fangs: true,
    hair: 'messy', hairColor: '#1e1a24', outfit: 'tunic', cape: '#2a1620',
    colors: { skin: '#e6dde6', main: '#3a1a26', second: '#1c1820', trim: '#8a7a96', glow: '#ff4d6d' },
    weapon: 'claws', offhand: 'claws',
  },
  'viashino-pyromancer': {
    plan: 'biped', size: .86, attack: 'cast', gait: 'quick', projectile: 'fire', build: 'slim', head: 'lizard', eyes: 'sly',
    hair: 'none', outfit: 'robe', tail: 'lizard', horns: 'nubs',
    colors: { skin: '#c8643a', main: '#6a3a2a', second: '#3a2a22', trim: '#e0a24a', glow: '#ffb03a' },
    weapon: 'flame', offhand: 'flame',
  },
  'runeclaw-bear': {
    plan: 'quad', size: .92, attack: 'claw', gait: 'stomp', species: 'bear',
    colors: { skin: '#8a5a34', main: '#8a5a34', second: '#c8a07a', trim: '#3a2a1e', glow: '#7fe0ff', eye: '#1a1210' },
    runes: true,
  },
  'qasali-pridemage': {
    plan: 'biped', size: .9, attack: 'cast', gait: 'prowl', projectile: 'holy', build: 'normal', head: 'cat', ears: 'cat', eyes: 'kind',
    hair: 'mane', hairColor: '#b9773a', outfit: 'robe',
    colors: { skin: '#d9a868', main: '#efe7cf', second: '#4f7a3a', trim: '#d9b45a', glow: '#fff0a8' },
    weapon: 'staff', staffTop: 'sun', tail: 'cat',
  },
  'ice-fang-coatl': {
    plan: 'serpent', size: .8, flying: true, attack: 'bite', gait: 'glide', projectile: null,
    colors: { skin: '#5fb8b0', main: '#5fb8b0', second: '#e8f6f4', trim: '#2f6f8f', glow: '#b8f4ff', eye: '#16202a' },
    wings: 'feather', wingColor: '#e2f4f2', frill: true, segments: 6,
  },
  'phantom-warrior': {
    plan: 'biped', size: .9, attack: 'swing', gait: 'glide', build: 'normal', head: 'helm', eyes: 'glow', ghost: true,
    helm: 'greathelm', outfit: 'plate', lower: 'wisp',
    colors: { skin: '#9ec4ff', main: '#6f8fd8', second: '#3a4a9a', trim: '#cfe0ff', glow: '#bfe0ff' },
    weapon: 'sword', offhand: 'shield', shield: 'kite',
  },
  'banisher-priest': {
    plan: 'biped', size: .86, attack: 'cast', gait: 'march', projectile: 'holy', build: 'slim', head: 'human', eyes: 'calm',
    hair: 'bun', hairColor: '#e6cf9a', helm: 'mitre', outfit: 'robe',
    colors: { skin: '#e8bf98', main: '#f3eddc', second: '#c9a35a', trim: '#e0b85a', glow: '#fff1b0' },
    weapon: 'none', offhand: 'lighthand',
  },
  'aether-adept': {
    plan: 'biped', size: .86, attack: 'cast', gait: 'march', projectile: 'arcane', build: 'slim', head: 'human', eyes: 'calm',
    hair: 'short', hairColor: '#2a2420', beard: 'goatee', outfit: 'robe',
    colors: { skin: '#c8956a', main: '#2f5f9a', second: '#d6e4ee', trim: '#9ab8d0', glow: '#8fe3ff' },
    weapon: 'aether', offhand: 'aether',
  },
  'vampire-nighthawk': {
    plan: 'biped', size: .88, flying: true, attack: 'cast', gait: 'glide', projectile: 'shadow', build: 'slim', head: 'vampire', eyes: 'glow', fangs: true,
    hair: 'slick', hairColor: '#1a1820', outfit: 'leather',
    colors: { skin: '#dcd2dc', main: '#2a2234', second: '#4a1c2a', trim: '#9a8aa8', glow: '#ff5a7a' },
    wings: 'bat', wingColor: '#3a2030', weapon: 'dagger', offhand: 'dagger',
  },
  'guttersnipe': {
    plan: 'biped', size: .76, attack: 'cast', gait: 'quick', projectile: 'fire', build: 'goblin', head: 'goblin', ears: 'goblin', eyes: 'fierce', grin: true,
    hair: 'spiky', hairColor: '#e06a2a', outfit: 'rags',
    colors: { skin: '#9aa84a', main: '#7a3a2a', second: '#3a2a22', trim: '#b88a4a', glow: '#ff8a2a' },
    weapon: 'flame', offhand: 'flame',
  },
  'centaur-courser': {
    plan: 'centaur', size: 1.0, attack: 'thrust', gait: 'gallop', head: 'human', eyes: 'fierce', hair: 'long', hairColor: '#3a2618', beard: 'full',
    colors: { skin: '#c8905e', main: '#6a4a2a', second: '#8a5a34', trim: '#a8c46a', glow: '#c9f27a', coat: '#7a4a2a' },
    weapon: 'spear', offhand: 'none',
  },
  'mayhem-devil': {
    plan: 'biped', size: .8, attack: 'claw', gait: 'quick', build: 'imp', head: 'devil', eyes: 'glow', grin: true, horns: 'devil',
    hair: 'flame', outfit: 'none', tail: 'devil', wings: 'bat', wingColor: '#5a1a1a',
    colors: { skin: '#c0392b', main: '#5a1a1a', second: '#2a1414', trim: '#e0a24a', glow: '#ffd23a' },
    weapon: 'claws', offhand: 'flame',
  },
  'reflector-mage': {
    plan: 'biped', size: .88, attack: 'cast', gait: 'march', projectile: 'arcane', build: 'slim', head: 'human', eyes: 'calm',
    hair: 'long', hairColor: '#d9d4c8', helm: 'circlet', outfit: 'robe',
    colors: { skin: '#e2b893', main: '#e9edf2', second: '#3f6fa8', trim: '#c9d8e8', glow: '#c8f0ff' },
    weapon: 'staff', staffTop: 'crystal', offhand: 'mirror',
  },
  'hellrider': {
    plan: 'rider', size: 1.02, attack: 'thrust', gait: 'gallop', head: 'devil', eyes: 'glow', grin: true, horns: 'devil',
    colors: { skin: '#b8352a', main: '#3a1c1c', second: '#2a1414', trim: '#d08a3a', glow: '#ffb03a', coat: '#4a2622', mane: '#ff7a2a' },
    weapon: 'lance', mount: 'flamehorse',
  },
  'rumbling-baloth': {
    plan: 'quad', size: 1.12, attack: 'gore', gait: 'stomp', species: 'baloth',
    colors: { skin: '#4f7a3a', main: '#4f7a3a', second: '#a8b878', trim: '#d8cfb0', glow: '#c9f27a', eye: '#f2d24a' },
    moss: true,
  },
  'bloodbraid-elf': {
    plan: 'biped', size: .9, attack: 'chop', gait: 'quick', build: 'normal', head: 'elf', ears: 'elf', eyes: 'fierce', warpaint: true,
    hair: 'braid', hairColor: '#b8321e', outfit: 'leather',
    colors: { skin: '#e2b086', main: '#5a3a22', second: '#3f5a2a', trim: '#c9a35a', glow: '#ff7a3a' },
    weapon: 'axe', offhand: 'axe',
  },
  'sheoldred-the-apocalypse': {
    plan: 'praetor', size: 1.14, attack: 'sting', gait: 'skitter', head: 'praetor', eyes: 'glow',
    colors: { skin: '#e8e2d6', main: '#1c1a20', second: '#4a4450', trim: '#c9c0b0', glow: '#c78bff' },
  },
  'serra-angel': {
    plan: 'biped', size: 1.02, flying: true, attack: 'swing', gait: 'glide', build: 'tall', head: 'human', eyes: 'calm',
    hair: 'long', hairColor: '#f0d89a', helm: 'none', outfit: 'plate', halo: true,
    colors: { skin: '#f0d2b4', main: '#e9edf2', second: '#3f6fa8', trim: '#d9b45a', glow: '#fff4cc' },
    wings: 'feather', wingColor: '#fbf7ec', weapon: 'sword', offhand: 'none',
  },
  'mulldrifter': {
    plan: 'fish', size: .92, flying: true, attack: 'bite', gait: 'glide',
    colors: { skin: '#4f8fc8', main: '#4f8fc8', second: '#d8ecf6', trim: '#2a4f7a', glow: '#bff0ff', eye: '#141a28' },
  },
  'gray-merchant-of-asphodel': {
    plan: 'biped', size: 1.0, attack: 'slam', gait: 'shamble', build: 'fat', head: 'zombie', eyes: 'glow', grin: true,
    hair: 'none', outfit: 'robe', jewelry: true,
    colors: { skin: '#9aa096', main: '#4a3a4a', second: '#2a2230', trim: '#e0b84a', glow: '#c78bff' },
    weapon: 'chalice', offhand: 'none',
  },
  'baneslayer-angel': {
    plan: 'biped', size: 1.08, flying: true, attack: 'swing', gait: 'glide', build: 'tall', head: 'human', eyes: 'fierce',
    hair: 'long', hairColor: '#e8c87a', helm: 'wingedhelm', outfit: 'plate', halo: false,
    colors: { skin: '#f0d2b4', main: '#f2e2b8', second: '#c9a35a', trim: '#f0c95a', glow: '#fff1b0' },
    wings: 'feather', wingColor: '#fffaf0', weapon: 'greatsword', offhand: 'none',
  },
  'consecrated-sphinx': {
    plan: 'sphinx', size: 1.08, flying: true, attack: 'claw', gait: 'prowl', head: 'human', eyes: 'calm',
    colors: { skin: '#c99a5a', main: '#c99a5a', second: '#2f5f9a', trim: '#e0c46a', glow: '#bfe8ff', coat: '#b8864a' },
    wings: 'feather', wingColor: '#e8dcc0',
  },
  'thundermaw-hellkite': {
    plan: 'drake', size: 1.14, flying: true, attack: 'breath', gait: 'glide', projectile: 'lightning',
    colors: { skin: '#a82a22', main: '#a82a22', second: '#2a1a1a', trim: '#f0c95a', glow: '#ffe066', belly: '#e0a24a' },
    horns: 'swept', wingColor: '#5a1a1a', spikes: true,
  },
  'thragtusk': {
    plan: 'quad', size: 1.16, attack: 'gore', gait: 'stomp', species: 'thragtusk',
    colors: { skin: '#5a6a4a', main: '#5a6a4a', second: '#8a8a6a', trim: '#efe6d0', glow: '#c9f27a', eye: '#f2a23a' },
    tusks: true, plates: true,
  },
  // The commanders (they stand on a raised dais behind each board).
  'the-ur-dragon': {
    plan: 'drake', size: 1.0, flying: true, attack: 'breath', gait: 'glide', projectile: 'prism',
    colors: { skin: '#b8442a', main: '#b8442a', second: '#3a2a52', trim: '#f0d27a', glow: '#ffd98a', belly: '#e8c07a' },
    horns: 'crown', wingColor: '#6a2a3a', prism: true, spikes: true, big: true,
  },
  'edgar-markov': {
    plan: 'biped', size: 1.0, attack: 'swing', gait: 'march', build: 'tall', head: 'vampire', eyes: 'fierce', fangs: true,
    hair: 'swept', hairColor: '#8d90ad', helm: 'none', outfit: 'plate', cape: '#8a1626', collar: true,
    colors: { skin: '#e8d2cb', main: '#3b2a45', second: '#8a1626', trim: '#d9a94a', glow: '#ff4d6d', eye: '#c8142e', brow: '#5a5468' },
    weapon: 'rapier', offhand: 'none',
  },
  'atraxa': {
    plan: 'biped', size: 1.0, flying: true, attack: 'thrust', gait: 'glide', build: 'tall', head: 'angel', eyes: 'glow',
    hair: 'none', helm: 'angel', outfit: 'porcelain', lower: 'legs',
    colors: { skin: '#ece6dc', main: '#24222c', second: '#1c1a20', trim: '#5fc7a4', glow: '#9ff6ff', plates: '#f6f2ea', brow: '#2a2632' },
    wings: 'four', wingColor: '#f6f3ea', weapon: 'spear', offhand: 'none',
  },
  'niv-mizzet': {
    plan: 'drake', size: .96, flying: true, attack: 'breath', gait: 'glide', projectile: 'lightning',
    colors: { skin: '#c8322a', main: '#c8322a', second: '#2a5c9c', trim: '#e8c66a', glow: '#7fd4ff', belly: '#e8a05a' },
    horns: 'long', wingColor: '#2a5c9c', frill: true, slender: true,
  },
  'rafiq': {
    plan: 'biped', size: 1.0, attack: 'swing', gait: 'march', build: 'tall', head: 'human', eyes: 'fierce',
    hair: 'short', hairColor: '#2a2018', helm: 'plumed', outfit: 'plate', cape: '#2f5f9a',
    colors: { skin: '#c8905e', main: '#c3ccd8', second: '#2f5f9a', trim: '#e0b85a', glow: '#fff2b0', eye: '#3a2a1e' },
    weapon: 'greatsword', offhand: 'shield', shield: 'kite', crest: '#3f7a3a',
  },
  'korvold': {
    plan: 'drake', size: 1.04, flying: true, attack: 'bite', gait: 'stomp', projectile: null,
    colors: { skin: '#6a3a2a', main: '#6a3a2a', second: '#3a4a2a', trim: '#e0b84a', glow: '#ff9a5c', belly: '#b8a06a' },
    horns: 'antler', wingColor: '#4a2a2a', crown: true, fat: true, spikes: true,
  },
  'vampire-token': {
    plan: 'biped', size: .82, attack: 'stab', gait: 'prowl', build: 'slim', head: 'vampire', eyes: 'glow', fangs: true,
    hair: 'slick', hairColor: '#20182a', outfit: 'leather', cape: '#4a1420',
    colors: { skin: '#e2dae2', main: '#2a1a24', second: '#4a1420', trim: '#a89bb7', glow: '#ff8c9a' },
    weapon: 'dagger', offhand: 'none',
  },
};

// ----- fallback figures from type lines -----
const words = card => String(card.typeLine || '').toLowerCase().split(/[^a-z]+/).filter(Boolean);
const has = (list, ...names) => names.some(name => list.includes(name));
const PALETTE = {
  W: { skin: '#e8bf98', main: '#efe7cf', second: '#5d7894', trim: '#d4b06a', glow: '#fff1b8' },
  U: { skin: '#d8b08a', main: '#3f78b0', second: '#24425e', trim: '#b8c9d6', glow: '#8fe3ff' },
  B: { skin: '#d9d0d6', main: '#3a2a48', second: '#1f1a28', trim: '#8c7a96', glow: '#c78bff' },
  R: { skin: '#e0b088', main: '#b8452f', second: '#4a2620', trim: '#d49a52', glow: '#ffb35c' },
  G: { skin: '#e0b88e', main: '#4f7a3a', second: '#5a4028', trim: '#a8834c', glow: '#c9f27a' },
  C: { skin: '#9e9a8c', main: '#8c8e88', second: '#575a57', trim: '#b9a77f', glow: '#bfe8ff' },
};

function fallback(card) {
  const w = words(card);
  const color = (card.colors || [card.color || 'C'])[0] || 'C';
  const colors = { ...PALETTE[color] || PALETTE.C };
  const flying = (card.keywords || []).includes('flying');
  const base = { size: .9, flying, colors, generated: true };
  if (has(w, 'dragon', 'drake', 'wyvern', 'hellkite')) return { ...base, plan: 'drake', attack: 'breath', gait: 'glide', projectile: MAGIC[color], horns: 'swept', flying: true, wingColor: colors.second };
  if (has(w, 'serpent', 'snake', 'wurm', 'leviathan', 'naga', 'eel')) return { ...base, plan: 'serpent', attack: 'bite', gait: 'slither', wings: flying ? 'feather' : '' };
  if (has(w, 'fish', 'whale', 'shark')) return { ...base, plan: 'fish', attack: 'bite', gait: 'glide' };
  if (has(w, 'bird', 'bat', 'griffin', 'phoenix', 'owl', 'hawk')) return { ...base, plan: 'bird', attack: 'peck', gait: 'glide', flying: true };
  if (has(w, 'centaur')) return { ...base, plan: 'centaur', attack: 'thrust', gait: 'gallop', head: 'human', hair: 'long', weapon: 'spear' };
  if (has(w, 'sphinx')) return { ...base, plan: 'sphinx', attack: 'claw', gait: 'prowl', head: 'human', wings: 'feather', flying: true };
  if (has(w, 'praetor', 'scorpion', 'spider')) return { ...base, plan: 'praetor', attack: 'sting', gait: 'skitter', head: 'praetor' };
  if (has(w, 'bear', 'wolf', 'cat', 'beast', 'boar', 'rat', 'hound', 'elk', 'rhino', 'dinosaur', 'lizard', 'ox', 'elephant') && !has(w, 'wizard', 'shaman', 'warrior', 'cleric')) {
    const species = has(w, 'rat', 'mouse') ? 'rat' : has(w, 'bear') ? 'bear' : has(w, 'cat', 'wolf', 'hound') ? 'cat' : 'baloth';
    return { ...base, plan: 'quad', attack: species === 'baloth' ? 'gore' : 'bite', gait: species === 'rat' ? 'scurry' : 'stomp', species };
  }
  const caster = has(w, 'wizard', 'shaman', 'druid', 'cleric', 'warlock');
  const knight = has(w, 'knight', 'soldier', 'samurai');
  const head = has(w, 'goblin') ? 'goblin' : has(w, 'elf') ? 'elf' : has(w, 'vampire') ? 'vampire' : has(w, 'zombie', 'skeleton') ? 'zombie'
    : has(w, 'lizard', 'viashino') ? 'lizard' : has(w, 'cat', 'leonin') ? 'cat' : has(w, 'devil', 'demon') ? 'devil' : 'human';
  return {
    ...base, plan: 'biped', head, build: head === 'goblin' ? 'goblin' : 'normal',
    ears: ['goblin', 'elf', 'cat'].includes(head) ? head : 'none', eyes: head === 'vampire' || head === 'zombie' ? 'glow' : 'calm',
    hair: head === 'zombie' ? 'none' : 'short', hairColor: '#4a3020', outfit: caster ? 'robe' : knight ? 'plate' : 'tunic',
    helm: knight ? 'greathelm' : caster ? 'hood' : 'none',
    weapon: caster ? 'staff' : knight ? 'sword' : has(w, 'berserker', 'barbarian') ? 'axe' : 'sword', offhand: knight ? 'shield' : 'none',
    attack: caster ? 'cast' : 'swing', gait: head === 'zombie' ? 'shamble' : 'march', projectile: caster ? MAGIC[color] : null,
    wings: flying ? (head === 'vampire' || head === 'devil' ? 'bat' : 'feather') : '', wingColor: colors.main,
    tail: head === 'lizard' ? 'lizard' : head === 'devil' ? 'devil' : '',
  };
}

// The resolved recipe for a card (and star level, which adds upgrade details).
export function figureRecipe(card, star = 1) {
  const recipe = R[card.id] ? structuredClone(R[card.id]) : fallback(card);
  recipe.id = card.id;
  recipe.star = Math.max(1, Math.min(3, star || 1));
  recipe.colors = { skin: '#e0b88e', main: '#8c8e88', second: '#575a57', trim: '#c9a35a', glow: '#ffe7a8', eye: '#1d1a22', ...recipe.colors };
  recipe.projectile ??= null;
  recipe.legendary = !!card.legendary || /Legendary/.test(card.typeLine || '');
  return recipe;
}

export function hasRecipe(id) { return !!R[id]; }
export const RECIPE_IDS = Object.keys(R);
