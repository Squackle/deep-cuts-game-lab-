// Character designs for the battlefield figurines.
// Each creature in the roster has its own recipe, written from what the card's
// illustration and type line show (anatomy, outfit, weapon, palette). Cards without
// a recipe get a sensible figure from their creature types, so a new card never
// renders as a blank. Pure module: no DOM or WebGL, safe to test in Node.

// Body plans the model builder knows.
export const PLANS = ['biped', 'quad', 'drake', 'serpent', 'bird', 'thopter', 'fish', 'jelly', 'centaur', 'rider', 'sphinx', 'praetor'];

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
    plan: 'drake', size: .7, flying: true, attack: 'breath', gait: 'glide', projectile: 'lightning',
    colors: { skin: '#a82a22', main: '#a82a22', second: '#2a1a1a', trim: '#f0c95a', glow: '#ffe066', belly: '#e0a24a' },
    horns: 'swept', wingColor: '#5a1a1a', spikes: true,
  },
  'thragtusk': {
    plan: 'quad', size: 1.16, attack: 'gore', gait: 'stomp', species: 'thragtusk',
    colors: { skin: '#5a6a4a', main: '#5a6a4a', second: '#8a8a6a', trim: '#efe6d0', glow: '#c9f27a', eye: '#f2a23a' },
    tusks: true, plates: true,
  },
  // ----- added in 2.7 -----
  // Walking Ballista: a little wooden construct with brass joints and aether
  // eyes, carrying the ballista it is named for. It shoots bolts from range.
  'walking-ballista': {
    plan: 'biped', size: .72, attack: 'thrust', gait: 'march', projectile: 'bolt', build: 'slim', head: 'helm', eyes: 'glow',
    helm: 'greathelm', outfit: 'plate',
    colors: { skin: '#a07a4e', main: '#8a6440', second: '#4a3626', trim: '#d0a44e', glow: '#6fd8ff' },
    weapon: 'crossbow', offhand: 'none',
  },
  'ornithopter': {
    plan: 'thopter', size: .72, flying: true, attack: 'thrust', gait: 'glide', projectile: null,
    colors: { main: '#cc8439', second: '#285368', trim: '#ffd674', glow: '#45f4ff' },
  },
  'stromkirk-noble': {
    plan: 'biped', size: .82, attack: 'stab', gait: 'prowl', build: 'slim', head: 'vampire', eyes: 'fierce', fangs: true,
    hair: 'slick', hairColor: '#2a1a1a', outfit: 'leather', cape: '#7a1626', collar: true,
    colors: { skin: '#e2d4d8', main: '#5a1a24', second: '#2a1418', trim: '#c9a35a', glow: '#ff4d6d' },
    weapon: 'sabre', offhand: 'none',
  },
  'soul-warden': {
    plan: 'biped', size: .8, attack: 'cast', gait: 'march', projectile: 'holy', build: 'slim', head: 'human', eyes: 'kind',
    hair: 'long', hairColor: '#e8d8b0', helm: 'hood', outfit: 'robe',
    colors: { skin: '#e8bf98', main: '#efe7cf', second: '#b89a5a', trim: '#d9b45a', glow: '#fff1b0' },
    weapon: 'staff', staffTop: 'sun', offhand: 'lighthand',
  },
  'young-pyromancer': {
    plan: 'biped', size: .8, attack: 'cast', gait: 'quick', projectile: 'fire', build: 'slim', head: 'human', eyes: 'fierce',
    model: 'pyromancer', hair: 'ponytail', hairColor: '#e21e32', outfit: 'tunic', cape: '#794026',
    colors: { skin: '#ffc38c', main: '#c71d34', second: '#841528', trim: '#ffb52c', glow: '#ffb03a', eye: '#ee7517' },
    weapon: 'none', offhand: 'flame',
  },
  'thalia-guardian-of-thraben': {
    plan: 'biped', size: .88, attack: 'thrust', gait: 'march', build: 'slim', head: 'human', eyes: 'calm',
    hair: 'long', hairColor: '#e8d8a8', helm: 'none', outfit: 'plate', cape: '#3f5f8a',
    colors: { skin: '#f0d2b4', main: '#e9edf2', second: '#3f5f8a', trim: '#d9b45a', glow: '#fff4cc' },
    weapon: 'rapier', offhand: 'none',
  },
  'steel-overseer': {
    plan: 'biped', size: .86, attack: 'slam', gait: 'march', build: 'normal', head: 'helm', eyes: 'glow',
    helm: 'greathelm', outfit: 'plate',
    colors: { skin: '#9aa0a8', main: '#8c939c', second: '#4f5660', trim: '#c9a35a', glow: '#7fd4ff' },
    weapon: 'staff', staffTop: 'orb', offhand: 'none',
  },
  'bloodghast': {
    plan: 'biped', size: .82, attack: 'claw', gait: 'glide', build: 'slim', head: 'vampire', eyes: 'glow', fangs: true, ghost: true,
    hair: 'messy', hairColor: '#2a2030', outfit: 'rags', lower: 'wisp',
    colors: { skin: '#c8c0d8', main: '#4a3a5a', second: '#2a2032', trim: '#8a7a96', glow: '#c78bff' },
    weapon: 'claws', offhand: 'claws',
  },
  'stoneforge-mystic': {
    plan: 'biped', size: .84, attack: 'swing', gait: 'march', build: 'slim', head: 'human', eyes: 'calm',
    hair: 'bun', hairColor: '#f2f0ea', outfit: 'robe',
    colors: { skin: '#d8dde4', main: '#c9b28a', second: '#6a5a8a', trim: '#d9b45a', glow: '#fff1b0' },
    weapon: 'sword', offhand: 'none',
  },
  'spellstutter-sprite': {
    plan: 'biped', size: .64, flying: true, attack: 'cast', gait: 'glide', projectile: 'arcane', build: 'child', head: 'elf', ears: 'elf', eyes: 'sly',
    hair: 'messy', hairColor: '#2a2a5a', outfit: 'leather', lower: 'legs',
    colors: { skin: '#b8c8e8', main: '#2a3a6a', second: '#1a1a3a', trim: '#9ab8d0', glow: '#9ff0ff' },
    wings: 'four', wingColor: '#bff0ff', weapon: 'aether', offhand: 'none',
  },
  'sakura-tribe-elder': {
    plan: 'biped', size: .84, attack: 'cast', gait: 'march', projectile: 'nature', build: 'normal', head: 'lizard', eyes: 'calm',
    hair: 'none', outfit: 'robe', tail: 'lizard',
    colors: { skin: '#7a9a5a', main: '#d8a0b8', second: '#5a4028', trim: '#f0c8d8', glow: '#ffc8e0' },
    weapon: 'staff', staffTop: 'leaf', offhand: 'none',
  },
  'man-o-war': {
    plan: 'jelly', size: .88, attack: 'sting', gait: 'glide', projectile: 'frost',
    colors: { skin: '#7fb8e8', main: '#7fb8e8', second: '#d8ecf6', trim: '#4a7ab8', glow: '#bff0ff', eye: '#16202a' },
  },
  'kitchen-finks': {
    plan: 'biped', size: .7, attack: 'stab', gait: 'quick', build: 'goblin', head: 'goblin', ears: 'goblin', eyes: 'kind', grin: true,
    hair: 'messy', hairColor: '#6a8a3a', outfit: 'rags',
    colors: { skin: '#c8d8a0', main: '#e8e0c8', second: '#4f7a3a', trim: '#a8c46a', glow: '#c9f27a' },
    weapon: 'dagger', offhand: 'none',
  },
  'eternal-witness': {
    plan: 'biped', size: .84, attack: 'cast', gait: 'march', projectile: 'nature', build: 'slim', head: 'human', eyes: 'calm',
    hair: 'long', hairColor: '#3a2618', helm: 'leafhood', outfit: 'robe',
    colors: { skin: '#e2b893', main: '#4f7a3a', second: '#8a6a3a', trim: '#c9d88a', glow: '#c9f27a' },
    weapon: 'staff', staffTop: 'leaf', offhand: 'lighthand',
  },
  'solemn-simulacrum': {
    plan: 'biped', size: .96, attack: 'slam', gait: 'march', build: 'tall', head: 'helm', eyes: 'glow',
    helm: 'greathelm', outfit: 'plate',
    colors: { skin: '#a8a090', main: '#9a9484', second: '#5a564e', trim: '#c9a35a', glow: '#7fd4ff' },
    weapon: 'none', offhand: 'none',
  },
  'ravenous-chupacabra': {
    plan: 'quad', size: .92, attack: 'bite', gait: 'prowl', species: 'cat',
    colors: { skin: '#3a3a4a', main: '#3a3a4a', second: '#5a4a5a', trim: '#d8cfb0', glow: '#c78bff', eye: '#ff4a3a' },
    plates: true,
  },
  'restoration-angel': {
    plan: 'biped', size: 1.0, flying: true, attack: 'swing', gait: 'glide', build: 'tall', head: 'human', eyes: 'calm',
    hair: 'long', hairColor: '#d8c8a0', helm: 'circlet', outfit: 'plate', cape: '#2f4f8a',
    colors: { skin: '#f0d2b4', main: '#6f8fc8', second: '#2f4f8a', trim: '#e8eef6', glow: '#d8f0ff' },
    wings: 'feather', wingColor: '#eef4fb', weapon: 'sword', offhand: 'none',
  },
  'murderous-redcap': {
    plan: 'biped', size: .74, attack: 'stab', gait: 'quick', build: 'goblin', head: 'goblin', ears: 'goblin', eyes: 'fierce', grin: true,
    hair: 'none', helm: 'hood', outfit: 'rags',
    colors: { skin: '#7a8a5a', main: '#b8282a', second: '#3a2a22', trim: '#9a9aa0', glow: '#ff5a3a' },
    weapon: 'dagger', offhand: 'dagger',
  },
  'kalitas-traitor-of-ghet': {
    plan: 'biped', size: 1.0, attack: 'swing', gait: 'march', build: 'tall', head: 'vampire', eyes: 'fierce', fangs: true,
    hair: 'none', outfit: 'plate', cape: '#3a1a2a', collar: true,
    colors: { skin: '#c8b8c0', main: '#2a2230', second: '#5a1a2a', trim: '#a89bb7', glow: '#ff4d6d' },
    weapon: 'sword', offhand: 'claws',
  },
  'wurmcoil-engine': {
    plan: 'serpent', size: 1.1, attack: 'bite', gait: 'slither', segments: 5, girth: 2, plating: true,
    colors: { skin: '#8c8e88', main: '#8c8e88', second: '#4a4c48', trim: '#c9a35a', glow: '#7fd4ff', eye: '#ff4a3a' },
    frill: true, wingColor: '#c9a35a',
  },
  'craterhoof-behemoth': {
    plan: 'quad', size: 1.24, attack: 'gore', gait: 'stomp', species: 'baloth',
    colors: { skin: '#8a6a3a', main: '#8a6a3a', second: '#c8b08a', trim: '#efe6d0', glow: '#c9f27a', eye: '#f2a23a' },
    tusks: true, plates: true,
  },
  // The commanders (they stand on a raised dais behind each board).
  // Each commander follows its card illustration: palette, silhouette and props.
  // Ur-Dragon (Jaime Jones): golden-bronze hide, tan membranes, a ruff of dark spines.
  'the-ur-dragon': {
    plan: 'drake', size: .82, flying: true, attack: 'breath', gait: 'glide', projectile: 'prism',
    colors: { skin: '#a8823e', main: '#a8823e', second: '#3e3226', trim: '#e2c26a', glow: '#ffd98a', belly: '#d9bf86', eye: '#ffcf3a' },
    horns: 'crown', wingColor: '#b8925a', spikes: true, big: true, mane: 'spines', plates: '#5c4a30', plateEdge: '#e8cf8a',
  },
  // Edgar Markov (Volkan Baǵa): long white hair, silver plate inlaid with red, red robes, a sword and a chalice.
  'edgar-markov': {
    plan: 'biped', size: 1.0, attack: 'swing', gait: 'march', build: 'tall', head: 'vampire', eyes: 'fierce', fangs: true,
    hair: 'long', hairColor: '#ece8df', helm: 'none', outfit: 'plate', cape: '#9c1622', collar: true,
    colors: { skin: '#e8d6cf', main: '#dcd8d4', second: '#9c1622', trim: '#c01e2a', glow: '#ff4d6d', eye: '#f0a81e', brow: '#cfcac2' },
    weapon: 'sword', offhand: 'chalice', boots: '#4a2228',
  },
  // Atraxa (Victor Adame Minguez): porcelain body, bony wings with ember undersides, a long spined tail.
  'atraxa': {
    plan: 'biped', size: 1.0, flying: true, attack: 'thrust', gait: 'glide', build: 'tall', head: 'angel', eyes: 'glow',
    hair: 'none', helm: 'angel', outfit: 'porcelain', lower: 'legs', tail: 'phyrexian',
    colors: { skin: '#ece6dc', main: '#2c2a32', second: '#1c1a20', trim: '#c8603c', glow: '#ffd2a0', plates: '#f6f2ea', brow: '#2a2632' },
    wings: 'four', wingColor: '#f2eee4', weapon: 'spear', offhand: 'none', boots: '#e8e2d6',
  },
  // Niv-Mizzet (Svetlin Velinov): crimson scales and wings, a fan of blue spines around the head.
  'niv-mizzet': {
    plan: 'drake', size: .8, flying: true, attack: 'breath', gait: 'glide', projectile: 'lightning',
    colors: { skin: '#b02a26', main: '#b02a26', second: '#3f8fd8', trim: '#d8443a', glow: '#7fd4ff', belly: '#c85a44', eye: '#f4e6a0' },
    horns: 'none', wingColor: '#9a2422', slender: true, mane: 'fan', plates: '#8a1e1c', plateEdge: '#7fd4ff',
  },
  // Rafiq (Michael Komarck): bareheaded and bearded, dark steel studded with gold coins, a gold-hilted greatsword.
  'rafiq': {
    plan: 'biped', size: 1.0, attack: 'swing', gait: 'march', build: 'tall', head: 'human', eyes: 'fierce',
    hair: 'short', hairColor: '#2a2018', beard: 'full', helm: 'none', outfit: 'plate', cape: '#ece4d0',
    colors: { skin: '#c8905e', main: '#6c727e', second: '#ece4d0', trim: '#d8a840', glow: '#fff2b0', eye: '#3a2a1e' },
    weapon: 'greatsword', offhand: 'none',
  },
  // Korvold (Wisnu Tan): slate-green scales, a crown of pale horns, a red sash and embers glowing in the chest.
  'korvold': {
    plan: 'drake', size: .86, flying: true, attack: 'bite', gait: 'stomp', projectile: null,
    colors: { skin: '#4e5648', main: '#4e5648', second: '#2e342c', trim: '#e6dcc2', glow: '#ff8a3a', belly: '#6e6c58', eye: '#ff9a3a' },
    horns: 'crown', wingColor: '#33382f', fat: true, spikes: true, sash: '#b01c22', embers: true, plates: '#3a4036', plateEdge: '#ff9a4a',
  },
  'vampire-token': {
    plan: 'biped', size: .82, attack: 'stab', gait: 'prowl', build: 'slim', head: 'vampire', eyes: 'glow', fangs: true,
    hair: 'slick', hairColor: '#20182a', outfit: 'leather', cape: '#4a1420',
    colors: { skin: '#e2dae2', main: '#2a1a24', second: '#4a1420', trim: '#a89bb7', glow: '#ff8c9a' },
    weapon: 'dagger', offhand: 'none',
  },
  // Tokens made during a fight (autobattler/tokens.mjs).
  'elemental-token': {
    plan: 'biped', size: .62, attack: 'claw', gait: 'glide', build: 'imp', head: 'devil', eyes: 'glow', ghost: true,
    hair: 'flame', outfit: 'none', lower: 'wisp',
    colors: { skin: '#ff7a2a', main: '#e0501e', second: '#7a2a1a', trim: '#ffd23a', glow: '#ffd23a' },
    weapon: 'flame', offhand: 'flame',
  },
  'zombie-token': {
    plan: 'biped', size: .78, attack: 'claw', gait: 'shamble', build: 'normal', head: 'zombie', eyes: 'glow',
    hair: 'none', outfit: 'rags',
    colors: { skin: '#8a9a7a', main: '#4a4a3a', second: '#2a2a22', trim: '#8a7a6a', glow: '#c78bff' },
    weapon: 'claws', offhand: 'claws',
  },
  'wurm-token': {
    plan: 'serpent', size: .8, attack: 'bite', gait: 'slither', segments: 4, girth: 1.5, plating: true,
    colors: { skin: '#8c8e88', main: '#8c8e88', second: '#4a4c48', trim: '#c9a35a', glow: '#c78bff', eye: '#ff4a3a' },
  },
  'wurm-token-lifelink': {
    plan: 'serpent', size: .8, attack: 'bite', gait: 'slither', segments: 4, girth: 1.5, plating: true,
    colors: { skin: '#8c8e88', main: '#8c8e88', second: '#4a4c48', trim: '#c9a35a', glow: '#9dffb8', eye: '#3aff8a' },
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
  if (has(w, 'thopter')) return { ...base, plan: 'thopter', size: .72, attack: 'thrust', gait: 'glide', flying: true };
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
