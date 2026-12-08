// Data-driven creature looks for the 3D battlefield.
// A card's printed creature types, colors, keywords and size choose a body plan,
// gear and palette, so new cards get a fitting model without a per-card entry.
// Pure module: no DOM or WebGL, safe to test in Node.

export const BODIES = ['humanoid','beast','drake','serpent','bird','tree','golem','spirit','demon'];

// Palettes: [primary cloth, secondary cloth, metal/trim, accent glow]
export const PALETTES = {
  W:['#e9dfc4','#5d7894','#d4b06a','#fff1b8'],
  U:['#4f86b8','#24425e','#b8c9d6','#8fe3ff'],
  B:['#4a3858','#1f1a28','#8c7a96','#c78bff'],
  R:['#b8452f','#4a2620','#d49a52','#ffb35c'],
  G:['#5d8a45','#3d4f2d','#a8834c','#c9f27a'],
  C:['#8c8e88','#575a57','#b9a77f','#bfe8ff'],
};
const SKIN = {
  human:'#e8bf98', elf:'#eccfa8', goblin:'#7fa046', zombie:'#8f9e7c', vampire:'#d9d3da', merfolk:'#7fb3c4',
  angel:'#f0d4b6', demon:'#7a2a2e', orc:'#6f8a4c', dwarf:'#d9a47c', giant:'#c99c7a', faerie:'#f3d6f0',
};
const has = (words, ...names) => names.some(name => words.includes(name));

const HUMANOID_TYPES = ['human','elf','goblin','zombie','vampire','merfolk','angel','dwarf','orc','giant','faerie',
  'knight','soldier','cleric','wizard','warlock','rogue','archer','druid','shaman','monk','warrior','scout','raider',
  'berserker','assassin','pirate','noble','advisor','citizen','peasant','artificer','samurai','ninja','skeleton',
  'minion','kor','kithkin','vedalken','viashino','leonin'];

export function creatureWords(card) {
  return String(card.typeLine || '').toLowerCase().split(/[^a-z]+/).filter(Boolean);
}

function bodyFor(words, card) {
  if (has(words,'dragon','drake','wyvern')) return 'drake';
  if (has(words,'serpent','leviathan','leech','kraken','octopus','fish','snake','wurm','eel','worm','naga')) return 'serpent';
  if (has(words,'treefolk','plant','fungus','dryad')) return 'tree';
  if (has(words,'construct','golem','wall','thopter','gnome','scarecrow','juggernaut','myr') && !has(words,...HUMANOID_TYPES.slice(0,12))) return 'golem';
  if (has(words,'demon','devil','horror','avatar','god','titan')) return 'demon';
  if (has(words,'spirit','elemental','shade','wisp','specter','spectre','wraith','illusion','phantom')) return 'spirit';
  if (has(words,'bird','bat','insect','griffin','hippogriff','pegasus','phoenix','owl')) return 'bird';
  if (has(words,'bear','fox','boar','rat','wolf','cat','beast','hound','dog','elk','horse','lizard','dinosaur',
    'ox','squirrel','frog','badger','ape','spider','crocodile','rhino','hyena','mole','unicorn','basilisk','salamander',
    'mouse','weasel','raccoon','otter','turtle','goat','sheep','boar','hydra','manticore','crab','scorpion')) return 'beast';
  if (card.type === 'Artifact' || card.color === 'C' && !has(words,...HUMANOID_TYPES)) return 'golem';
  return 'humanoid';
}

function beastShape(words) {
  if (has(words,'rat','mouse','squirrel','weasel')) return {snout:.5,ears:'round',tail:'thin',bulk:.62,horn:''};
  if (has(words,'fox','hound','dog','wolf','hyena')) return {snout:.62,ears:'tall',tail:'bushy',bulk:.8,horn:''};
  if (has(words,'cat','manticore')) return {snout:.38,ears:'tall',tail:'thin',bulk:.85,horn:''};
  if (has(words,'bear','badger','ape','mole','raccoon')) return {snout:.42,ears:'round',tail:'stub',bulk:1.15,horn:''};
  if (has(words,'boar')) return {snout:.55,ears:'round',tail:'stub',bulk:1,horn:'tusk'};
  if (has(words,'elk','ox','goat','sheep','unicorn','rhino')) return {snout:.55,ears:'round',tail:'stub',bulk:1.05,horn:'antler'};
  if (has(words,'spider','scorpion','crab')) return {snout:.25,ears:'none',tail:'stub',bulk:.9,horn:'mandible'};
  if (has(words,'lizard','dinosaur','crocodile','salamander','basilisk','hydra','turtle','frog')) return {snout:.7,ears:'none',tail:'long',bulk:1,horn:'spines'};
  return {snout:.55,ears:'tall',tail:'bushy',bulk:1,horn:''};
}

function humanoidLook(words, card) {
  const race = has(words,'goblin') ? 'goblin' : has(words,'zombie','skeleton') ? 'zombie' : has(words,'vampire') ? 'vampire' :
    has(words,'merfolk') ? 'merfolk' : has(words,'angel') ? 'angel' : has(words,'elf') ? 'elf' : has(words,'dwarf') ? 'dwarf' :
    has(words,'orc') ? 'orc' : has(words,'giant') ? 'giant' : has(words,'faerie') ? 'faerie' : 'human';
  let weapon = 'sword', offhand = '', helm = 'none', robe = false;
  if (has(words,'knight','samurai')) { weapon = 'sword'; offhand = 'shield'; helm = 'helm'; }
  else if (has(words,'soldier','warrior')) { weapon = 'spear'; offhand = 'shield'; helm = 'cap'; }
  else if (has(words,'cleric','monk','advisor')) { weapon = 'mace'; offhand = 'orb'; helm = 'hood'; robe = true; }
  else if (has(words,'wizard','artificer','shaman')) { weapon = 'staff'; offhand = 'orb'; helm = has(words,'shaman') ? 'horns' : 'hat'; robe = true; }
  else if (has(words,'warlock','assassin','ninja')) { weapon = 'dagger'; offhand = 'orb'; helm = 'hood'; robe = has(words,'warlock'); }
  else if (has(words,'rogue','pirate')) { weapon = 'dagger'; offhand = 'dagger'; helm = 'hood'; }
  else if (has(words,'archer','ranger')) { weapon = 'bow'; helm = 'hood'; }
  else if (has(words,'druid')) { weapon = 'staff'; helm = 'antlers'; robe = true; }
  else if (has(words,'scout')) { weapon = 'dagger'; helm = 'cap'; }
  else if (has(words,'raider','berserker','barbarian')) { weapon = 'axe'; helm = 'horns'; }
  else if (has(words,'noble','citizen','peasant')) { weapon = 'none'; helm = 'none'; robe = true; }
  if (race === 'zombie') { weapon = has(words,'knight','soldier','warrior') ? weapon : 'claws'; if (offhand === 'shield') offhand = ''; }
  if (race === 'angel') { helm = 'halo'; if (weapon === 'sword') offhand = offhand || 'shield'; }
  return {race, skin:SKIN[race] || SKIN.human, weapon, offhand, helm, robe,
    ears: ['elf','goblin','vampire','faerie'].includes(race) ? 'pointed' : '',
    fins: race === 'merfolk', hunch: race === 'zombie' ? .35 : race === 'goblin' ? .15 : 0,
    collar: race === 'vampire'};
}

const manaValue = cost => {
  const text = String(cost || '');
  return Number(text.match(/^\d+/)?.[0] || 0) + text.replace(/^\d+/,'').replace(/[^WUBRGC]/g,'').length;
};

// Stable 0..1 hash so the same card always gets the same small variations.
export function hash(text) {
  let n = 2166136261;
  for (const ch of String(text)) n = Math.imul(n ^ ch.charCodeAt(0), 16777619);
  return ((n >>> 0) % 10000) / 10000;
}

export function creatureLook(card) {
  const words = creatureWords(card);
  const body = bodyFor(words, card);
  const keywords = card.keywords || [];
  const colors = String(card.colors || card.color || 'C').split('').filter(c => PALETTES[c]);
  const palette = [...PALETTES[colors[0] || 'C']];
  if (colors[1]) { palette[1] = PALETTES[colors[1]][0]; palette[3] = PALETTES[colors[1]][3]; }
  const mv = manaValue(card.cost);
  const toughness = Number(card.toughness) || 1;
  // Bigger cards read bigger, but stay inside one formation slot.
  let size = Math.min(1.25, .82 + mv * .038 + Math.min(toughness,8) * .016);
  if (card.token) size *= .9;
  const flying = keywords.includes('flying');
  const look = {
    id: card.id, body, palette, size, flying, legendary: !!card.legendary || /legendary/i.test(card.supertype || ''),
    seed: hash(card.id), words,
    wings: '', tail: '', horns: '', glow: palette[3],
    ranged: false,
  };
  if (body === 'humanoid') {
    Object.assign(look, humanoidLook(words, card));
    if (look.race === 'giant') look.size = Math.min(1.35, look.size * 1.2);
    if (look.race === 'goblin' || look.race === 'faerie') look.size *= .82;
    if (look.race === 'angel') look.wings = 'feather';
    else if (look.race === 'faerie') look.wings = 'insect';
    else if (flying) look.wings = look.race === 'vampire' ? 'bat' : 'feather';
    look.ranged = ['bow','staff','orb'].includes(look.weapon) || look.offhand === 'orb';
  } else if (body === 'beast') {
    Object.assign(look, beastShape(words));
    if (flying) look.wings = 'feather';
  } else if (body === 'drake') {
    look.wings = 'bat'; look.tail = 'long'; look.horns = has(words,'dragon') ? 'crown' : 'swept';
    look.ranged = true; look.flying = true;
  } else if (body === 'serpent') {
    look.fins = true; look.wings = flying ? 'bat' : '';
  } else if (body === 'bird') {
    look.wings = has(words,'bat') ? 'bat' : has(words,'insect') ? 'insect' : 'feather';
    look.flying = true; look.beak = !has(words,'bat','insect');
  } else if (body === 'demon') {
    look.horns = 'ram'; look.wings = flying || has(words,'demon') ? 'bat' : ''; look.tail = 'thin';
    look.skin = card.color === 'R' ? '#9a3326' : '#5a2d48';
  } else if (body === 'spirit') {
    look.ranged = true;
    look.skin = palette[3];
  } else if (body === 'golem') {
    look.skin = card.color === 'C' ? '#9e9a8c' : palette[2];
  }
  return look;
}
