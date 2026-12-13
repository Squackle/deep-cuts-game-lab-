// Data-driven creature looks for the 3D battlefield.
// A card's printed creature types, colors, keywords and size choose a body plan,
// gear and palette, so new cards get a fitting model without a per-card entry.
// Pure module: no DOM or WebGL, safe to test in Node.

export const BODIES = ['humanoid','beast','drake','serpent','bird','tree','golem','spirit','demon','spider','swordwall','myr'];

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
  cat:'#dec6a7',angel:'#f0d4b6', demon:'#7a2a2e', orc:'#6f8a4c', dwarf:'#d9a47c', giant:'#c99c7a', faerie:'#f3d6f0',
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
  if(has(words,'spider'))return 'spider';
  if(has(words,'wall'))return 'swordwall';
  if(has(words,'myr'))return 'myr';
  if(has(words,'pegasus'))return 'beast';
  if(has(words,'cat')&&has(words,'cleric'))return 'humanoid';
  if (has(words,'dragon','drake','wyvern')) return 'drake';
  if (has(words,'serpent','leviathan','leech','kraken','octopus','fish','snake','wurm','eel','worm','naga')) return 'serpent';
  if (has(words,'treefolk','plant','fungus','dryad')) return 'tree';
  if (has(words,'construct','golem','wall','thopter','gnome','scarecrow','juggernaut','myr') && !has(words,...HUMANOID_TYPES.slice(0,12))) return 'golem';
  if (has(words,'demon','devil','horror','avatar','god','titan')) return 'demon';
  if (has(words,'djinn','spirit','elemental','shade','wisp','specter','spectre','wraith','illusion','phantom')) return 'spirit';
  if (has(words,'bird','bat','insect','griffin','hippogriff','pegasus','phoenix','owl')) return 'bird';
  if (has(words,'bear','fox','boar','rat','wolf','cat','beast','hound','dog','elk','horse','lizard','dinosaur',
    'ox','squirrel','frog','badger','ape','spider','crocodile','rhino','hyena','mole','unicorn','basilisk','salamander',
    'mouse','weasel','raccoon','otter','turtle','goat','sheep','elephant','boar','hydra','manticore','crab','scorpion')) return 'beast';
  if (card.type === 'Artifact' || card.color === 'C' && !has(words,...HUMANOID_TYPES)) return 'golem';
  return 'humanoid';
}

function beastShape(words) {
  if(has(words,'elephant'))return {snout:.35,ears:'wide',tail:'thin',bulk:1.32,horn:'elephant'};
  if(has(words,'rhino'))return {snout:.52,ears:'round',tail:'thin',bulk:1.18,horn:'rhino'};
  if(has(words,'pegasus'))return {snout:.68,ears:'tall',tail:'long',bulk:.9,horn:'',variant:'pegasus'};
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
  const race = has(words,'cat')?'cat':has(words,'goblin') ? 'goblin' : has(words,'zombie','skeleton') ? 'zombie' : has(words,'vampire') ? 'vampire' :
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
    ears: ['elf','goblin','vampire','faerie','cat'].includes(race) ? 'pointed' : '',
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

const variants={
  'elite-vanguard':{weapon:'spear',helm:'helm',palette:['#496986','#243745','#dab878','#fff2a8']},
  'ajanis-sunstriker':{variant:'cat',skin:'#f0d1a3',palette:['#f1ead6','#6c573e','#dba85a','#ffdd8c']},
  'stormfront-pegasus':{palette:['#e9e8d8','#8594a1','#b6c4cf','#f8f6e6']},
  'serra-angel':{weapon:'sword',offhand:'shield',palette:['#f0e6c5','#527eac','#c9a36c','#fff8d4']},
  'sunblast-angel':{weapon:'mace',offhand:'orb',palette:['#d5a246','#6d3f4d','#ffe6aa','#ffb55a']},
  'akroma-angel-of-wrath':{weapon:'spear',offhand:'',palette:['#eed6b4','#692935','#c39d6a','#ffe8ca']},
  'gryff-vanguard':{body:'bird',wingedRider:true,wings:'feather',beak:true},
  'aven-fleetwing':{body:'bird',wings:'feather',beak:true,palette:['#395f8d','#c5d5dc','#a9c6da','#ceecff']},
  'zephyr-sprite':{weapon:'none',offhand:'',wings:'insect',palette:['#7aa4cf','#5b4c86','#e3cde6','#ade8ff']},
  'phantom-warrior':{variant:'phantom',palette:['#523d82','#222040','#a882dc','#bfa2ff']},
  'mahamoti-djinn':{variant:'djinn',palette:['#467fa7','#bacfd6','#a48d68','#9cedff']},
  'typhoid-rats':{palette:['#718335','#3f353d','#a79c76','#d2f671']},
  'child-of-night':{weapon:'dagger',offhand:'',palette:['#611e29','#211d29','#bfafbe','#e97491']},
  'vampire-nighthawk':{weapon:'dagger',offhand:'dagger',helm:'hood',wings:'bat',palette:['#292a3c','#453044','#a89bb7','#f0b1bf']},
  'doomed-dissenter':{weapon:'none',helm:'hood',robe:true,palette:['#514754','#483c31','#a19083','#dfddba']},
  'raging-goblin':{weapon:'axe',helm:'none',skin:'#749742',palette:['#ad402f','#4e2d24','#d9b771','#ffa568']},
  'goblin-piker':{weapon:'spear',helm:'cap',palette:['#b06735','#4d3827','#a39987','#f7c088']},
  'boggart-brute':{weapon:'mace',helm:'horns',skin:'#8d9e55',palette:['#853f36','#33282f','#bd8f6d','#ef864e']},
  'lightning-elemental':{variant:'lightning',palette:['#d65329','#75362b','#ffdf7b','#fff094']},
  'two-headed-cerberus':{variant:'cerberus',palette:['#8f3b21','#2e2325','#8e7156','#ff854b']},
  'balefire-dragon':{palette:['#9b2b22','#592930','#d28b39','#ffb355']},
  'runeclaw-bear':{palette:['#a37446','#554131','#c5ab83','#d6ed99']},
  'stampeding-rhino':{palette:['#59785d','#555b60','#c8c4a5','#cce7a8']},
  'craterhoof-behemoth':{horn:'antler',bulk:1.42,variant:'hoof',palette:['#66803a','#686031','#d6b872','#d7f2a0']},
  'rimeshield-frost-giant':{weapon:'mace',skin:'#a9c7d9',palette:['#426789','#7296af','#deedf0','#bcf6ff']},
  'walker-of-the-wastes':{variant:'wastes',skin:'#a59880',palette:['#796b6b','#61564f','#dec9a7','#c6c0ee']},
  'wurmcoil-engine':{variant:'coil',palette:['#827260','#3e3a38','#bca689','#8de0af']},
  'darksteel-myr':{palette:['#636f78','#333b46','#a4b3bb','#94d4e3']},
  'token-deathtouch-wurm':{variant:'coil',palette:['#6e5055','#443235','#a57b6d','#ff99a1']},
  'token-lifelink-wurm':{variant:'coil',palette:['#857050','#4a4c45','#b3a58b','#ffe69e']},
  // Commanders and the Vampire token (Mana Legends 2.0 arena).
  'the-ur-dragon':{palette:['#9a3b2a','#3b2a52','#e2c27a','#ffd98a'],horns:'crown'},
  'edgar-markov':{weapon:'sword',offhand:'shield',helm:'helm',collar:true,palette:['#5c1c26','#1d1a24','#c9b18a','#ff7a8a']},
  'atraxa':{body:'humanoid',race:'angel',skin:'#efe6da',weapon:'spear',offhand:'shield',helm:'halo',robe:false,ears:'',fins:false,hunch:0,collar:false,
    wings:'feather',flying:true,horns:'',tail:'',ranged:false,palette:['#f2efe4','#3f6f5a','#c8b07a','#b8f3ff']},
  'vampire-token':{weapon:'dagger',offhand:'',helm:'hood',palette:['#3a1820','#1d1a24','#a89bb7','#ff8c9a']},
  'niv-mizzet':{palette:['#b8322a','#2a5c9c','#e8c66a','#7fd4ff'],horns:'crown'},
  'rafiq':{body:'humanoid',race:'human',weapon:'sword',offhand:'shield',helm:'helm',robe:false,collar:true,palette:['#3f6f9a','#2f5d3a','#e8dcb8','#fff2b0']},
  'korvold':{palette:['#3e4a2a','#5b1f24','#c9a35a','#ff9a5c'],horns:'crown'},
};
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
  Object.assign(look,variants[card.id]||{});
  look.glow=look.palette[3];
  return look;
}
