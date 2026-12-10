import {PRINTS} from './prints.mjs';

export const COLORS = ['W','U','B','R','G','C'];
export const FACTIONS = {
  W:{name:'Dawn',land:'Plains',tint:'#ead699'},
  U:{name:'Tide',land:'Island',tint:'#78bdeb'},
  B:{name:'Dusk',land:'Swamp',tint:'#bf9bdb'},
  R:{name:'Ember',land:'Mountain',tint:'#f59976'},
  G:{name:'Wild',land:'Forest',tint:'#9ccc9c'},
  C:{name:'Aether',land:'Wastes',tint:'#cedbd7'},
};
export const RARITIES = ['Common','Uncommon','Rare','Mythic Rare'];
const rarities={common:'Common',uncommon:'Uncommon',rare:'Rare',mythic:'Mythic Rare'};
export const LAND = Object.fromEntries(COLORS.map(color=>[color,'land-'+color.toLowerCase()]));
const F=(op,amount=0,target)=>({op,amount,target});
const K=(...keywords)=>({keywords});
const E=(op,amount,target)=>({effect:F(op,amount,target)});
const A=(cost,effect,tap=false,sacrifice=false)=>({ability:{cost,effect,tap,sacrifice}});
const specification={
  // Summaries and effects are authored for this game; printed card references are in the card inspector.
  'elite-vanguard':['',{}],
  'ajanis-sunstriker':['',K('lifelink')],
  'stormfront-pegasus':['',K('flying')],
  'serra-angel':['',K('flying','vigilance')],
  'sunblast-angel':['On entering, destroys every tapped creature.',{...K('flying'),enter:F('destroyTapped')}],
  'divine-verdict':['Destroy a creature participating in combat as an attacker or blocker.',E('destroy',0,'combatant')],
  revitalize:['Recover 3 life, then draw one card.',E('revitalize',3)],
  'tactical-advantage':['One of your blocked attackers or blockers gets +2/+2 for the rest of the turn.',E('pump',2,'friendlyEngaged')],
  'raise-the-alarm':['Muster two white Soldier tokens (1/1).',E('soldiers',2)],
  'basris-solidarity':['Give each of your creatures a +1/+1 counter.',E('growTeam',1)],
  'pillar-of-light':['Exile a creature whose toughness is at least 4.',E('exile',0,'sturdy')],
  'ajanis-welcome':['Gain 1 life whenever a creature enters on your side.',{allyArrives:F('gain',1)}],
  resurrection:['Put one creature card from your graveyard onto the field.',E('revive',0,'grave')],

  'zephyr-sprite':['',K('flying')],
  'phantom-warrior':['It slips past all blockers.',{unblockable:true}],
  'gryff-vanguard':['Draw one card on arrival.',{...K('flying'),enter:F('draw',1)}],
  'aven-fleetwing':['',K('flying','hexproof')],
  'mahamoti-djinn':['',K('flying')],
  counterspell:['Stop a spell from resolving.',E('counter',0,'spell')],
  unsummon:['Send a creature back to its owner’s hand.',E('bounce',0,'creature')],
  'quick-study':['Take two cards from your library.',E('draw',2)],
  'talrands-invocation':['Summon two blue Drake tokens (2/2, flying).',E('drakes',2)],
  'dive-down':['One of your creatures gains +0/+3 and hexproof for the rest of the turn.',E('dive',3,'friendly')],
  concentrate:['Take three cards from your library.',E('draw',3)],
  'essence-scatter':['Stop a creature spell from resolving.',E('counter',0,'creatureSpell')],
  'jayemdae-tome':['Spend {4} and tap the book to draw one card.',A('4',F('draw',1),true)],

  'typhoid-rats':['',K('deathtouch')],
  'child-of-night':['',K('lifelink')],
  'vampire-nighthawk':['',K('flying','deathtouch','lifelink')],
  'doomed-dissenter':['Its death summons a black Zombie token (2/2).',{dies:F('zombie',1)}],
  'pestilence-demon':['For {B}, it deals 1 damage to every creature and player.',{...K('flying'),...A('B',F('pestilence',1))}],
  disfigure:['A creature loses 2 power and 2 toughness for the rest of the turn.',E('wither',2,'creature')],
  murder:['Destroy a creature on the field.',E('destroy',0,'creature')],
  'altars-reap':['Sacrifice a creature to cast this. Draw two cards when it resolves.',{...E('draw',2),sacrifice:true}],
  disentomb:['Recover a creature card from your graveyard into your hand.',E('recover',0,'grave')],
  zombify:['Return one of your fallen creature cards to the field.',E('revive',0,'grave')],
  'grasp-of-darkness':['A creature loses 4 power and 4 toughness for the rest of the turn.',E('wither',4,'creature')],
  'essence-drain':['Hit a target for 3 and recover 3 life.',E('drainDamage',3,'any')],
  'bastion-of-remembrance':['On entering, muster a white Human Soldier token (1/1). Your creatures’ deaths cost your rival 1 life and restore 1 to you.',{enter:F('humanSoldier',1),allyDies:F('steal',1)}],

  'raging-goblin':['',K('haste')],
  'goblin-piker':['',{}],
  'lightning-elemental':['',K('haste')],
  'two-headed-cerberus':['',K('double strike')],
  'balefire-dragon':['After it hits a player in combat, it deals the same damage to each of that player’s creatures.',{...K('flying'),playerHit:'sweepRival'}],
  shock:['Hit a target for 2 damage.',E('damage',2,'any')],
  'flame-slash':['Hit a creature for 4 damage.',E('damage',4,'creature')],
  'kindled-fury':['Give a creature +1/+0 and first strike for the rest of the turn.',E('kindle',1,'creature')],
  'dragon-fodder':['Muster two red Goblin tokens (1/1).',E('goblins',2)],
  shatter:['Break an artifact on the field.',E('destroy',0,'artifact')],
  pyroclasm:['Deal 2 damage to every creature.',E('sweep',2)],
  'lava-axe':['Hit a player or planeswalker for 5 damage.',E('damage',5,'player')],
  'impact-tremors':['Each creature you bring into play makes this enchantment hit your opponent for 1.',{allyArrives:F('rivalDamage',1)}],

  'llanowar-elves':['Tap for one green mana.',{mana:['G']}],
  'runeclaw-bear':['',{}],
  'giant-spider':['',K('reach')],
  'stampeding-rhino':['',K('trample')],
  'craterhoof-behemoth':['On arrival, your creatures gain trample and get +1/+1 per creature you control through the turn.',{...K('haste'),enter:F('hoof')}],
  explore:['Draw a card and gain one additional land play this turn.',E('explore')],
  'giant-growth':['Give a creature +3/+3 for the rest of the turn.',E('pump',3,'creature')],
  harmonize:['Take three cards from your library.',E('draw',3)],
  'bestial-menace':['Summon a green Snake (1/1), Wolf (2/2) and Elephant (3/3).',E('menaceTokens')],
  naturalize:['Break an artifact or enchantment on the field.',E('destroy',0,'material')],
  'strength-of-the-pack':['Put two +1/+1 counters on each of your creatures.',E('growTeam',2)],
  overrun:['Your creatures gain +3/+3 and trample for the rest of the turn.',E('team',3)],
  'elemental-bond':['Draw a card when a creature with at least 3 power enters on your side.',{allyArrives:F('draw',1),allyArrivesMinPower:3}],

  'mind-stone':['Tap for one colorless mana. You can also pay {1}, tap and sacrifice it to draw a card.',{mana:['C'],...A('1',F('draw',1),true,true)}],
  'short-sword':['The equipped creature gains +1/+1. Spend {1} at sorcery timing to equip.',{equip:'1',bonus:[1,1]}],
  'walker-of-the-wastes':['Its stats increase by +1/+1 for each Wastes you control.',{...K('trample'),wastesBonus:true}],
  'wurmcoil-engine':['Its death summons two colorless Phyrexian Wurm artifact tokens (3/3), one with deathtouch and one with lifelink.',{...K('deathtouch','lifelink'),dies:F('wurmPair')}],
  'fountain-of-renewal':['Gain 1 life at the start of your upkeep. Pay {3} and sacrifice it to draw a card.',{upkeep:F('gain',1),...A('3',F('draw',1),false,true)}],
  'ichor-wellspring':['Draw one card when it enters and when it goes from the field to a graveyard.',{enter:F('draw',1),dies:F('draw',1)}],

  'wall-of-swords':['',K('defender','flying')],
  'white-knight':['',{...K('first strike','protection'),protection:['B']}],
  'akroma-angel-of-wrath':['',{...K('flying','first strike','vigilance','trample','haste','protection'),protection:['B','R']}],
  'rimeshield-frost-giant':['',{...K('ward'),ward:'3'}],
  'darksteel-myr':['',K('indestructible')],
  'boggart-brute':['',K('menace')],
  'ambush-viper':['',K('flash','deathtouch')],

  // Alpha 0.4 expansion
  'savannah-lions':['',{}],
  'glory-seeker':['',{}],
  'suntail-hawk':['',K('flying')],
  'standing-troops':['',K('vigilance')],
  'silvercoat-lion':['',{}],
  'isamaru-hound-of-konda':['',{}],
  'wall-of-omens':['Draw one card on arrival.',{...K('defender'),enter:F('draw',1)}],
  'angel-of-mercy':['Gain 3 life on arrival.',{...K('flying'),enter:F('gain',3)}],
  'wind-drake':['',K('flying')],
  'air-elemental':['',K('flying')],
  'horned-turtle':['',{}],
  'coral-merfolk':['',{}],
  'tolarian-scholar':['',{}],
  cancel:['Stop a spell from resolving.',E('counter',0,'spell')],
  divination:['Take two cards from your library.',E('draw',2)],
  'walking-corpse':['',{}],
  'yargle-glutton-of-urborg':['',{}],
  'raise-dead':['Recover a creature card from your graveyard into your hand.',E('recover',0,'grave')],
  'doom-blade':['Destroy a nonblack creature.',E('destroy',0,'nonblack')],
  'cast-down':['Destroy a nonlegendary creature.',E('destroy',0,'nonlegendary')],
  'lightning-bolt':['Hit a target for 3 damage.',E('damage',3,'any')],
  'lightning-strike':['Hit a target for 3 damage.',E('damage',3,'any')],
  'volcanic-hammer':['Hit a target for 3 damage.',E('damage',3,'any')],
  'hill-giant':['',{}],
  'gray-ogre':['',{}],
  'brute-force':['Give a creature +3/+3 for the rest of the turn.',E('pump',3,'creature')],
  'prodigal-pyromancer':['Tap: hit a target for 1 damage.',A('',F('damage',1,'any'),true)],
  'kamahl-pit-fighter':['Tap: hit a target for 3 damage.',{...K('haste'),...A('',F('damage',3,'any'),true)}],
  'grizzly-bears':['',{}],
  'centaur-courser':['',{}],
  'spined-wurm':['',{}],
  'craw-wurm':['',{}],
  'kalonian-tusker':['',{}],
  'garruks-companion':['',K('trample')],
  'colossal-dreadmaw':['',K('trample')],
  'titanic-growth':['Give a creature +4/+4 for the rest of the turn.',E('pump',4,'creature')],
  'elvish-visionary':['Draw one card on arrival.',{enter:F('draw',1)}],
  'elvish-mystic':['Tap for one green mana.',{mana:['G']}],
  'field-creeper':['',{}],
  'bronze-sable':['',{}],
  bonesplitter:['The equipped creature gains +2/+0. Spend {1} at sorcery timing to equip.',{equip:'1',bonus:[2,0]}],
  watchwolf:['',{}],
  'lightning-helix':['Hit a target for 3 and recover 3 life.',E('drainDamage',3,'any')],
  terminate:['Destroy a creature on the field.',E('destroy',0,'creature')],
  putrefy:['Destroy an artifact or creature on the field.',E('destroy',0,'artifactOrCreature')],
  'woolly-thoctar':['',{}],
};
const xArtColors=['W','W','W','U','B','R','G'];
const typeOf=t=>t.includes('Creature')?'Creature':t.includes('Land')?'Land':t.includes('Artifact')?'Artifact':t.includes('Enchantment')?'Enchantment':t;
const token=(id,name,color,power,toughness,keywords=[],artifact=false)=>({
  id:'token-'+id,name,type:'Creature',typeLine:(artifact?'Artifact ':'')+'Creature — '+name,
  color,power,toughness,keywords,artifact,token:true,
});
const tokens=[
  token('soldier','Soldier','W',1,1),token('human-soldier','Human Soldier','W',1,1),
  token('drake','Drake','U',2,2,['flying']),token('zombie','Zombie','B',2,2),
  token('goblin','Goblin','R',1,1),token('snake','Snake','G',1,1),token('wolf','Wolf','G',2,2),token('elephant','Elephant','G',3,3),
  token('deathtouch-wurm','Phyrexian Wurm','C',3,3,['deathtouch'],true),
  token('lifelink-wurm','Phyrexian Wurm','C',3,3,['lifelink'],true),
];
let model=0;
export const COLLECTIBLE=Object.freeze(PRINTS.map((row,index)=>{
  const [id,name,cost,typeLine,rarity,set,number,power,toughness]=row;
  const type=typeOf(typeLine), basic=type==='Land';
  const artColor=index<6?COLORS[index]:index<71?COLORS[Math.floor((index-6)/13)]:index<77?'C':xArtColors[index-77];
  const colors=[...new Set(cost.match(/[WUBRG]/g)||[])].join('');
  const color=basic?artColor:colors[0]||'C';
  const [description,abilities]=basic?['Tap for one '+{W:'white',U:'blue',B:'black',R:'red',G:'green',C:'colorless'}[color]+' mana.',{mana:[color]}]:specification[id];
  return Object.freeze({id,name,cost,type,typeLine,rarity:rarities[rarity],set,number,color,colors,basic,description,
    legendary:typeLine.startsWith('Legendary '),artifact:typeLine.includes('Artifact'),
    ...(type==='Creature'?{power,toughness,model:model++,keywords:[]}:{}),...abilities});
}));
export const CARDS=Object.freeze(Object.fromEntries([...COLLECTIBLE,...tokens.map(card=>Object.freeze({...card,model:model++}))].map(card=>[card.id,card])));
export const LEGACY_IDS=Object.freeze(Object.fromEntries(PRINTS.filter(row=>row[9]).map(row=>[row[9],row[0]])));
export const migrateCardId=id=>typeof id==='string'&&Object.hasOwn(LEGACY_IDS,id)?LEGACY_IDS[id]:id;
export const GROUPS=Object.freeze(Object.fromEntries(COLORS.map((color,i)=>[
  color,COLLECTIBLE.slice(i===5?71:6+i*13,i===5?77:19+i*13).map(card=>card.id),
])));
export const costText=cost=>cost?.match(/\d+|[WUBRGC]/g)?.map(pip=>'{'+pip+'}').join('')||'—';
const COLOR_WORDS={W:'white',U:'blue',B:'black',R:'red',G:'green'};
function keywordText(card,word){
  if(word==='ward')return 'Ward {'+card.ward+'}';
  if(word==='protection')return 'Protection from '+card.protection.map(c=>COLOR_WORDS[c]).join(' and from ');
  return word[0].toUpperCase()+word.slice(1);
}
export const cardRules=card=>[...(card.keywords||[]).map(word=>keywordText(card,word)),card.description].filter(Boolean).join(' · ');
export const printLabel=card=>card.set?card.set.toUpperCase()+' · '+card.number:null;
export const referenceUrl=card=>card.set?'https://scryfall.com/card/'+card.set+'/'+encodeURIComponent(card.number):null;

const distributions={
  W:[4,3,4,2,1,1,1,1,2,2,1,1,0],
  U:[4,3,2,2,1,2,2,1,1,1,1,2,1],
  B:[4,4,2,3,1,2,2,1,1,1,1,0,1],
  R:[4,4,2,2,1,3,2,1,2,1,0,0,1],
  G:[4,4,2,2,1,3,2,1,1,1,0,1,1],
};
export function starter(color){
  const group=GROUPS[color];
  const counts=distributions[color];
  const lands=40-counts.reduce((n,c)=>n+c,0);
  return [...Array(lands).fill(LAND[color]),...group.flatMap((id,i)=>Array(counts[i]).fill(id))];
}
export const STARTERS=COLORS.slice(0,5).map(color=>({id:'starter-'+color,name:FACTIONS[color].name+' Vanguard',cards:starter(color),color}));
export const KEYWORDS=new Set(['flying','reach','first strike','double strike','vigilance','haste','trample','lifelink','deathtouch','menace','hexproof','defender','indestructible','flash','ward','protection']);

export function validateCardData(){
  if(Object.keys(CARDS).length!==PRINTS.length+tokens.length)throw Error('Duplicate card ID.');
  for(const card of COLLECTIBLE){
    if(!COLORS.includes(card.color)||!RARITIES.includes(card.rarity)||!card.set||
      !['Creature','Land','Artifact','Enchantment','Sorcery','Instant'].includes(card.type)||
      !/^(?:[1-9]\d*)?[WUBRGC]*$/.test(card.cost)||(card.type==='Land')!==!card.cost)throw Error('Invalid card: '+card.id);
    if(card.type==='Creature'&&(!Number.isInteger(card.power)||!Number.isInteger(card.toughness)||card.toughness<1||
      !Number.isInteger(card.model)||card.keywords.some(word=>!KEYWORDS.has(word))))throw Error('Invalid creature: '+card.id);
    if(!!card.keywords?.includes('ward')!==/^\d+$/.test(card.ward||'')||
      !!card.keywords?.includes('protection')!==!!card.protection?.length)throw Error('Invalid keyword parameters: '+card.id);
  }
}
validateCardData();
