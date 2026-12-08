export const COLORS = ['W', 'U', 'B', 'R', 'G', 'C'];
export const FACTIONS = {
  W: {name:'Dawn', land:'Sunfield', tint:'#ead699', motif:'☀'},
  U: {name:'Tide', land:'Mistwater', tint:'#78bdeb', motif:'≈'},
  B: {name:'Dusk', land:'Hollow', tint:'#bf9bdb', motif:'◒'},
  R: {name:'Ember', land:'Cinderpeak', tint:'#f59976', motif:'✧'},
  G: {name:'Wild', land:'Greenreach', tint:'#9ccc9c', motif:'❋'},
  C: {name:'Aether', land:'Pale Verge', tint:'#cedbd7', motif:'◇'},
};
export const RARITIES = ['Common', 'Uncommon', 'Rare', 'Mythic Rare'];
export const LAND = Object.fromEntries(COLORS.map(color => [color, 'land-' + color.toLowerCase()]));
const cards = [];
const slug = name => name.toLowerCase().replaceAll(/[^a-z ]/g, '').replaceAll(' ', '-');
const keys = words => words ? words.split(',') : [];
const effect = (op, amount, target) => ({op, amount, target});
function add(color, name, type, cost, rarity, description, options = {}) {
  const id = options.id || slug(name);
  const card = {id, color, name, type, cost, rarity:RARITIES[rarity], description, ...options};
  cards.push(card);
  return card;
}
for (const color of COLORS) {
  add(color, FACTIONS[color].land, 'Land', '', 0, 'Tap to add one {' + color + '} mana.', {id:LAND[color], basic:true, mana:[color]});
}
function creature(color, name, cost, pt, typeLine, rarity, words, description, model, options) {
  return add(color, name, 'Creature', cost, rarity, description, {
    power:pt[0], toughness:pt[1], typeLine, keywords:keys(words), model, ...options,
  });
}
function spell(color, name, type, cost, rarity, description, op, amount, target) {
  return add(color, name, type, cost, rarity, description, {effect:effect(op, amount, target)});
}
const I = 'Instant', S = 'Sorcery';
const F = effect;
creature('W','Hearthguard Recruit','W',[1,2],'Human Soldier',0,'','A shield on every step.',0);
creature('W','Pilgrim of the Rill','1W',[2,2],'Human Cleric',0,'lifelink','',1);
creature('W','Lantern Aerie','2W',[2,2],'Bird Knight',0,'flying','',2);
creature('W','Bridgeway Marshal','2WW',[3,4],'Human Knight',1,'vigilance','On arrival, muster a 1/1 Dawn recruit.',3,{enter:F('token',1)});
creature('W','Seraph of First Light','4WW',[4,5],'Angel',3,'flying,vigilance','',4);
spell('W','Light Unbound',I,'1W',0,'Exile an attacking or blocking creature.','exile',0,'combatant');
spell('W','Evening Benediction',I,'W',0,'Recover 4 life.','gain',4);
spell('W','Stand the Line',I,'W',0,'Give a creature +1/+3 until cleanup.','guard',1,'creature');
spell('W','Raise the Standard',S,'2W',0,'Muster two 1/1 Dawn recruits.','token',2);
spell('W','Firstlight Boon',S,'1W',1,'Put two +1/+1 counters on one of your creatures.','grow',2,'friendly');
spell('W','Dawn Verdict',S,'3W',2,'Exile an opposing creature.','exile',0,'enemy');
add('W','Sanctuary Lantern','Enchantment','1W',1,'Whenever one of your creatures arrives, recover 1 life.',{allyArrives:F('gain',1)});
spell('W','Second Sunrise Watch',S,'3WW',2,'Return a creature from your discard pile to the field.','revive',0,'grave');

creature('U','Siltglass Sprite','U',[1,1],'Faerie',0,'flying','',5);
creature('U','Riptide Savant','1U',[1,3],'Merfolk Wizard',0,'','On arrival, draw a card.',6,{enter:F('draw',1)});
creature('U','Coral Gatekeeper','2U',[2,3],'Merfolk Soldier',0,'reach','',7);
creature('U','Quietwater Shade','3U',[3,2],'Spirit',1,'flying,hexproof','',8);
creature('U','Stormglass Leviathan','5UU',[6,6],'Leviathan',3,'trample,hexproof','',9);
spell('U','Seal the Rift',I,'UU',0,'Counter a spell on the stack.','counter',0,'spell');
spell('U','Undertow',I,'U',0,'Return a creature to its owner’s hand.','bounce',0,'creature');
spell('U','Read the Tides',I,'2U',0,'Draw two cards.','draw',2);
spell('U','Mirror the Moon',S,'2U',1,'Summon two 1/1 flying Wisps.','wisp',2);
spell('U','Vanishing Act',I,'1U',1,'Grant one of your creatures hexproof until cleanup.','veil',0,'friendly');
spell('U','Vault of Echoes',S,'3U',2,'Draw three cards.','draw',3);
spell('U','Scatter the Aether',I,'1U',0,'Counter a creature spell on the stack.','counter',0,'creatureSpell');
add('U','Flood Archive','Artifact','2U',2,'Tap and spend {2} to draw one card.',{ability:{cost:'2',tap:true,effect:F('draw',1)}});

creature('B','Fenrat Sneak','B',[1,1],'Rat Rogue',0,'deathtouch','',10);
creature('B','Mireworn Leech','1B',[2,1],'Leech',0,'lifelink','',11);
creature('B','Sepulcher Stalker','2B',[3,2],'Undead Rogue',0,'menace','',12);
creature('B','Twilight Collector','3B',[3,3],'Human Warlock',1,'','When this creature dies, each opponent loses 2 life.',13,{dies:F('drain',2)});
creature('B','Mournwing Regent','4BB',[5,5],'Demon',3,'flying,menace','',14);
spell('B','Cut the Thread',I,'1B',0,'Destroy an opposing creature with power 3 or less.','destroy',0,'smallEnemy');
spell('B','Dust to Dust',I,'2B',0,'Destroy a creature.','destroy',0,'creature');
spell('B','Last Offering',S,'B',0,'Sacrifice a creature as a casting cost. Draw two cards.','draw',2,'none').sacrifice = true;
spell('B','Call from the Fen',S,'1B',0,'Return a creature from your discard pile to your hand.','recover',0,'grave');
spell('B','Dusk Vow',S,'3B',1,'Return a creature from your discard pile to the field.','revive',0,'grave');
spell('B','Hunger Beyond',I,'2B',1,'Give one creature −3/−3 until cleanup.','wither',3,'creature');
spell('B','Midnight Toll',S,'4B',2,'Your rival loses 5 life. Recover 5 life.','steal',5);
add('B','Reliquary of Last Names','Enchantment','2B',2,'When one of your creatures dies, your rival loses 1 life.',{allyDies:F('drain',1)});

creature('R','Coalroad Courier','R',[1,1],'Human Scout',0,'haste','',15);
creature('R','Cinderjaw Fox','1R',[2,2],'Fox',0,'first strike','',16);
creature('R','Kiln Raider','2R',[3,2],'Human Raider',0,'haste','',17);
creature('R','Bramblebrand Duelist','2RR',[2,3],'Human Knight',1,'double strike','',18);
creature('R','Citadel Furnace Drake','4RR',[5,4],'Drake',3,'flying,haste','',19);
spell('R','Sparkline',I,'R',0,'Deal 2 damage to a creature or player.','damage',2,'any');
spell('R','Crater Bloom',S,'2R',0,'Deal 4 damage to a creature.','damage',4,'creature');
spell('R','Furnace Gust',I,'1R',0,'Give a creature +3/+0 until cleanup.','fury',3,'creature');
spell('R','Ashwake Riders',S,'2R',0,'Summon two 1/1 Dawn recruits.','token',2);
spell('R','Scald the Mechanism',I,'1R',1,'Destroy an artifact.','destroy',0,'artifact');
spell('R','Ridgefire',S,'3R',1,'Deal 2 damage to each creature.','sweep',2);
spell('R','Meteorwake',S,'4R',2,'Deal 5 damage to a creature or player.','damage',5,'any');
add('R','Flare Harness','Enchantment','2R',2,'When one of your creatures arrives, deal 1 damage to your rival.',{allyArrives:F('rivalDamage',1)});

creature('G','Sprigtrail Keeper','G',[1,1],'Elf Druid',0,'','Tap to add one {G} mana.',20,{mana:['G']});
creature('G','Amberback Cub','1G',[2,3],'Bear',0,'','',21);
creature('G','Canopy Bowyer','2G',[2,4],'Elf Archer',0,'reach','',22);
creature('G','Briarhide Charger','3G',[4,3],'Boar',1,'trample','',23);
creature('G','Ancient Rootcrown','5GG',[7,7],'Treefolk',3,'trample,vigilance','',24);
spell('G','Find the Grove',S,'1G',0,'Find a Greenreach in your library and put it onto the field tapped, then shuffle.','ramp',1);
spell('G','Verdant Surge',I,'G',0,'Give a creature +3/+3 until cleanup.','pump',3,'creature');
spell('G','Mossbound Path',S,'2G',0,'Draw two cards.','draw',2);
spell('G','Grove Kin',S,'3G',0,'Summon two 2/2 Wild guardians.','guardians',2);
spell('G','Branchbreak',I,'1G',1,'Destroy an artifact or enchantment.','destroy',0,'material');
spell('G','Deepwood Promise',S,'2G',1,'Put three +1/+1 counters on one of your creatures.','grow',3,'friendly');
spell('G','Last Wild March',S,'4G',2,'Give your creatures +2/+2 and trample until cleanup.','team',2);
add('G','Old Grove Shrine','Enchantment','1G',2,'At the start of your upkeep, recover 2 life.',{upkeep:F('gain',2)});

add('C','Roadglass Compass','Artifact','2',0,'Tap to add one {C} mana.',{mana:['C']});
add('C','Wayfarer Blade','Artifact','1',1,'The bearer gets +2/+0. Bind to one of your creatures for {2} during your main phase with an empty stack.',{typeLine:'Equipment',equip:'2',bonus:[2,0]});
creature('C','Ruin Sentinel','2C',[3,3],'Construct',1,'vigilance','',7);
creature('C','Palekeep Colossus','4CC',[6,5],'Golem',2,'trample','',24);
add('C','Ivory Astrolabe','Artifact','3',2,'Tap and spend {2} to recover 3 life.',{ability:{cost:'2',tap:true,effect:F('gain',3)}});
add('C','Archive Gate','Artifact','5',3,'On arrival, draw two cards.',{enter:F('draw',2)});
// Rules showcase cards for keywords added in rules 0.2 (CR 702.3 defender, 702.8 flash,
// 702.12 indestructible, 702.16 protection, 702.21 ward, 704.5j legend rule).
creature('W','Gatehold Bastion','1W',[0,5],'Wall',0,'defender','',3);
creature('W','Dawnward Paladin','2W',[2,2],'Human Knight',1,'protection','Protection from black.',3,{protection:['B']});
creature('W','Aurel, First Lantern','3WW',[4,4],'Angel',3,'flying,lifelink','',4,{legendary:true});
creature('U','Veilward Drake','3U',[3,3],'Drake',1,'flying,ward','Ward {2}.',19,{ward:'2'});
creature('B','Unbroken Revenant','3BB',[3,3],'Zombie Knight',2,'indestructible','',12);
creature('R','Emberline Ambusher','1R',[2,1],'Goblin Warrior',0,'flash,haste','',15);
creature('G','Thicketstalk Ambusher','2G',[3,2],'Elf Warrior',0,'flash','',22);
const tokens = [
  {id:'token-recruit',name:'Dawn Recruit',type:'Creature',typeLine:'Soldier',color:'W',power:1,toughness:1,keywords:[],model:0},
  {id:'token-wisp',name:'Moon Wisp',type:'Creature',typeLine:'Spirit',color:'U',power:1,toughness:1,keywords:['flying'],model:8},
  {id:'token-guardian',name:'Wild Guardian',type:'Creature',typeLine:'Plant',color:'G',power:2,toughness:2,keywords:[],model:24},
];
export const COLLECTIBLE = Object.freeze(cards.map(card => Object.freeze(card)));
export const CARDS = Object.freeze(Object.fromEntries([...cards,...tokens].map(card => [card.id,Object.freeze(card)])));
export const costText = cost => cost?.match(/\d+|[WUBRGC]/g)?.map(pip => '{'+pip+'}').join('') || '—';
const COLOR_WORDS = {W:'white',U:'blue',B:'black',R:'red',G:'green'};
function keywordText(card, word) {
  if (word === 'ward') return 'Ward {' + card.ward + '}';
  if (word === 'protection') return 'Protection from ' + (card.protection || []).map(c => COLOR_WORDS[c]).join(' and from ');
  return word[0].toUpperCase() + word.slice(1);
}
export const cardRules = card => [
  card.legendary ? 'Legendary' : '',
  ...(card.keywords || []).map(word => keywordText(card, word)),
  ['ward','protection'].some(word => card.keywords?.includes(word)) ? '' : card.description,
].filter(Boolean).join(' · ');

export function starter(color) {
  const pool = COLLECTIBLE.filter(card => card.color === color && !card.basic);
  const counts = [4,3,3,2,1,3,2,2,1,1,0,1,0];
  return [
    ...Array(17).fill(LAND[color]),
    ...pool.flatMap((card, index) => Array(counts[index] || 0).fill(card.id)),
  ];
}
export const STARTERS = COLORS.slice(0,5).map(color => ({
  id:'starter-'+color, name:FACTIONS[color].name+' Vanguard', cards:starter(color), color,
}));
const operations = new Set(['token','wisp','guardians','damage','rivalDamage','gain','guard','grow','exile','revive','draw','counter','bounce','veil','destroy','recover','drain','wither','steal','fury','sweep','ramp','pump','team']);
const targets = new Set(['none','combatant','creature','friendly','enemy','grave','spell','creatureSpell','smallEnemy','any','artifact','material']);
export const KEYWORDS = new Set(['flying','reach','first strike','double strike','vigilance','haste','trample','lifelink','deathtouch','menace','hexproof',
  'defender','indestructible','flash','ward','protection']);
export function validateCardData() {
  if (Object.keys(CARDS).length !== cards.length + tokens.length) throw Error('Duplicate card ID.');
  for (const card of cards) {
    if (!COLORS.includes(card.color) || !RARITIES.includes(card.rarity) ||
        !['Creature','Land','Artifact','Enchantment','Sorcery','Instant'].includes(card.type) ||
        !/^(?:[1-9]\d*)?[WUBRGC]*$/.test(card.cost) || (card.type === 'Land') !== !card.cost) throw Error('Invalid card: '+card.id);
    if (card.type === 'Creature' && (!Number.isInteger(card.power) || !Number.isInteger(card.toughness) || card.toughness < 1 ||
        !Number.isInteger(card.model) || card.keywords.some(word => !KEYWORDS.has(word)))) throw Error('Invalid creature: '+card.id);
    if (!!card.keywords?.includes('ward') !== /^\d+$/.test(card.ward || '') ||
        !!card.keywords?.includes('protection') !== (Array.isArray(card.protection) && card.protection.length > 0 &&
          card.protection.every(color => 'WUBRG'.includes(color)))) throw Error('Invalid keyword parameter: '+card.id);
    for (const spec of [card.effect,card.enter,card.dies,card.allyDies,card.allyArrives,card.upkeep,card.ability?.effect].filter(Boolean)) {
      if (!operations.has(spec.op) || (spec.target && !targets.has(spec.target)) || !Number.isInteger(spec.amount)) throw Error('Invalid effect: '+card.id);
    }
  }
}
validateCardData();
