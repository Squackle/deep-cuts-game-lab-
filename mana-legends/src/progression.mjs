import {CARDS, COLORS, COLLECTIBLE, GROUPS, LAND, RARITIES, STARTERS, migrateCardId} from './cards.mjs';
import {random, validateDeck} from './rules.mjs';

export const SAVE_KEY = 'mana-legends-save';
export const SAVE_VERSION = 3;
export const PACK_ODDS = {rare:0.875,mythic:0.125};
export const PRIORITIES = {mana:1,removal:1,protection:1,aggression:1,conservation:1};
export const DEFAULT_SETTINGS = {mode:'manual',speed:1,autoPay:true,motion:true,quality:'high',cardArt:'scryfall',repeat:1,hints:true,priorities:{...PRIORITIES}};
export const CHAPTERS = [
  {id:'firstlight',name:'The Firstlight Road',place:'The borderlands',description:'Answer the lantern call. Learn the rhythm of the frontier.',color:'W'},
  {id:'mirror',name:'The Drowned Archive',place:'The mist coast',description:'Outwit tidekeepers in the ruins beneath the moon.',color:'U'},
  {id:'cinder',name:'The Cinder Crown',place:'The ash frontier',description:'Break the last siege at the heart of the caldera.',color:'R'},
];
const encounters = [
  ['Lantern at the Gate','R','balanced'],['Coalroad Ambush','R','rush'],
  ['The Warden’s Grove','G','ramp'],['Mist at the Crossing','U','control'],
  ['The Broken Reliquary','B','attrition'],['Bridgeway Marshal','W','ramp',1],
  ['Under a Glass Moon','U','control'],['The Hollow Wharf','B','attrition'],
  ['Aerie in the Mists','W','balanced'],['Tidewall Corsairs','U','rush'],
  ['The Canopy Below','G','ramp'],['The Fen Collector','B','attrition'],
  ['Leviathan’s Wake','U','control',1],['The Road of Sparks','R','rush'],
  ['Guardians of Rootcrown','G','ramp'],['The Empty Standard','W','balanced'],
  ['Siege of the Salt Kilns','R','control'],['Mournwing’s Bargain','B','attrition'],
  ['The Pale Verge','C','ramp',1],['The Crown of Cinders','R','rush',1],
];
const profiles = {
  balanced:PRIORITIES, rush:{mana:0,removal:1,protection:1,aggression:2,conservation:0},
  ramp:{mana:2,removal:0,protection:1,aggression:1,conservation:1},
  control:{mana:1,removal:2,protection:2,aggression:0,conservation:2},
  attrition:{mana:1,removal:2,protection:0,aggression:1,conservation:2},
};
// Authored opponent decklists (Alpha 0.4): each encounter has its own strategy, and chapters two and
// three introduce two-color factions. Lands are listed by color, spells by card ID and copies.
const L=(W=0,U=0,B=0,R=0,G=0,C=0)=>Object.entries({W,U,B,R,G,C}).flatMap(([c,n])=>Array(n).fill(LAND[c]));
const D=(lands,spells)=>[...lands,...Object.entries(spells).flatMap(([id,n])=>Array(n).fill(id))];
const DECKLISTS=[
  D(L(0,0,0,17),{'raging-goblin':4,'goblin-piker':4,'gray-ogre':4,'hill-giant':3,shock:4,'brute-force':2,'lightning-elemental':2}),
  D(L(0,0,0,16),{'raging-goblin':4,'goblin-piker':4,'lightning-elemental':4,'boggart-brute':4,'two-headed-cerberus':2,shock:4,'lightning-bolt':2}),
  D(L(0,0,0,0,17),{'llanowar-elves':4,'elvish-mystic':2,'grizzly-bears':4,'centaur-courser':3,'giant-spider':3,'spined-wurm':2,'craw-wurm':1,'giant-growth':2,'titanic-growth':2}),
  D(L(0,17),{'coral-merfolk':3,'horned-turtle':3,'tolarian-scholar':3,'wind-drake':4,'air-elemental':2,unsummon:3,'essence-scatter':2,divination:2,cancel:1}),
  D(L(0,0,17),{'typhoid-rats':4,'walking-corpse':4,'child-of-night':3,'doomed-dissenter':3,disfigure:3,'raise-dead':2,murder:2,'essence-drain':2}),
  D(L(17),{'savannah-lions':3,'elite-vanguard':3,'glory-seeker':3,'standing-troops':2,'wall-of-omens':2,'serra-angel':3,'angel-of-mercy':2,'raise-the-alarm':2,'divine-verdict':2,'ajanis-welcome':1}),
  D(L(0,9,8),{'zephyr-sprite':2,'gryff-vanguard':2,'aven-fleetwing':3,'vampire-nighthawk':2,counterspell:3,'doom-blade':2,unsummon:2,'quick-study':2,murder:2,'mahamoti-djinn':2,'essence-scatter':1}),
  D(L(0,0,9,8),{'walking-corpse':4,'doomed-dissenter':3,'goblin-piker':3,'boggart-brute':3,'altars-reap':2,terminate:3,shock:2,'bastion-of-remembrance':1,zombify:2}),
  D(L(9,8),{'suntail-hawk':3,'stormfront-pegasus':4,'wind-drake':3,'serra-angel':2,'aven-fleetwing':2,'wall-of-swords':2,'dive-down':2,'tactical-advantage':2,'pillar-of-light':1,unsummon:2}),
  D(L(0,9,0,8),{'coral-merfolk':4,'phantom-warrior':3,'goblin-piker':3,'lightning-elemental':2,'two-headed-cerberus':2,shock:3,'lightning-strike':2,unsummon:2,'kindled-fury':2}),
  D(L(8,0,0,0,9),{'llanowar-elves':4,'elvish-visionary':3,watchwolf:4,'silvercoat-lion':3,'kalonian-tusker':2,'centaur-courser':2,'raise-the-alarm':2,'basris-solidarity':2,'giant-growth':1}),
  D(L(0,0,9,0,8),{'typhoid-rats':3,'ambush-viper':3,'runeclaw-bear':3,'vampire-nighthawk':2,'giant-spider':2,putrefy:3,disentomb:2,zombify:1,'grasp-of-darkness':2,'stampeding-rhino':2}),
  D(L(0,17),{'zephyr-sprite':2,'tolarian-scholar':3,'horned-turtle':2,'rimeshield-frost-giant':3,'mahamoti-djinn':3,'air-elemental':2,counterspell:3,cancel:1,unsummon:2,concentrate:1,'talrands-invocation':1}),
  D(L(8,0,0,9),{'savannah-lions':4,'raging-goblin':3,'elite-vanguard':3,'goblin-piker':3,'boggart-brute':2,'lightning-helix':3,'lightning-bolt':3,'brute-force':2}),
  D(L(0,0,0,8,9),{'llanowar-elves':4,'kalonian-tusker':3,'garruks-companion':3,'stampeding-rhino':2,'colossal-dreadmaw':2,'craw-wurm':1,'lightning-strike':3,'titanic-growth':2,overrun:1,explore:2}),
  D(L(9,0,8),{'elite-vanguard':3,'doomed-dissenter':3,'glory-seeker':3,'child-of-night':2,'raise-the-alarm':3,'bastion-of-remembrance':2,'basris-solidarity':2,'ajanis-welcome':2,murder:2,'angel-of-mercy':1}),
  D(L(0,0,0,17),{'prodigal-pyromancer':3,'kamahl-pit-fighter':1,'hill-giant':3,pyroclasm:3,'flame-slash':3,'lightning-strike':3,'volcanic-hammer':2,'darksteel-myr':2,bonesplitter:1,'balefire-dragon':1,'two-headed-cerberus':1}),
  D(L(0,0,17),{'pestilence-demon':2,'vampire-nighthawk':3,'typhoid-rats':3,'child-of-night':3,'yargle-glutton-of-urborg':1,'doom-blade':2,'cast-down':2,murder:2,'essence-drain':2,'altars-reap':1,disentomb:2}),
  D(L(0,0,0,0,0,17),{'field-creeper':4,'bronze-sable':3,'darksteel-myr':3,'walker-of-the-wastes':4,'wurmcoil-engine':2,'mind-stone':3,'short-sword':1,bonesplitter:2,'fountain-of-renewal':1}),
  D(L(4,0,0,7,6),{'woolly-thoctar':3,watchwolf:3,'savannah-lions':2,'kalonian-tusker':2,'balefire-dragon':1,'lightning-helix':3,'lightning-bolt':3,'giant-growth':2,'llanowar-elves':3,'boggart-brute':1}),
];
const deckColors=deck=>[...new Set(deck.flatMap(id=>[...(CARDS[id].colors||'')]))].join('')||'C';
export const ENCOUNTERS = encounters.map(([name,color,style,boss],i) => {
  const deck = DECKLISTS[i];
  const problem = validateDeck(deck);
  if (problem) throw Error('Invalid campaign deck: '+name+' · '+problem);
  return {
    id:'stage-'+(i+1),name,color,colors:deckColors(deck),style,boss:!!boss,chapter:i < 6 ? 0 : i < 13 ? 1 : 2,
    deck, priorities:{...profiles[style]},
  };
});
export const ACHIEVEMENTS = [
  {id:'first-win',name:'First Light',detail:'Clear 1 encounter for an extra booster',test:s => s.cleared.length >= 1},
  {id:'three-wins',name:'Trailblazer',detail:'Clear 3 encounters for an extra booster',test:s => s.cleared.length >= 3},
  {id:'ten-wins',name:'Wayfarer',detail:'Clear 10 encounters for an extra booster',test:s => s.cleared.length >= 10},
  {id:'first-boss',name:'Crownbreaker',detail:'Clear a boss for an extra booster',test:s => ENCOUNTERS.some(e => e.boss && s.cleared.includes(e.id))},
  {id:'campaign',name:'Mana Legend',detail:'Clear all 20 encounters for an extra booster',test:s => s.cleared.length === ENCOUNTERS.length},
];
const between = (n,min,max) => Number.isInteger(n) && n >= min && n <= max;
const validId = value => typeof value === 'string' && /^[a-zA-Z0-9-]{1,36}$/.test(value);
const own = key => typeof key === 'string' && Object.hasOwn(CARDS,key) && CARDS[key].rarity;
const inventoryCards = COLLECTIBLE.filter(card => !card.basic);
const byRarity = RARITIES.map(rarity => inventoryCards.filter(card => card.rarity === rarity));
export function fresh(seed = 27) {
  const inventory = {};
  for (const deck of STARTERS) for (const id of deck.cards) if (!CARDS[id].basic) inventory[id] = (inventory[id] || 0) + 1;
  for (const card of inventoryCards) inventory[card.id] = Math.max(inventory[card.id] || 0,card.rarity === 'Common' ? 2 : 1);
  return {
    version:SAVE_VERSION,rng:seed >>> 0,inventory,decks:STARTERS.map(deck => structuredClone(deck)),
    active:STARTERS[0].id,packs:1,shards:0,cleared:[],wins:0,achievements:[],tutorial:false,
    settings:structuredClone(DEFAULT_SETTINGS),
  };
}
export function decodeSave(raw) {
  if (typeof raw !== 'string' || raw.length > 75000) throw Error('Invalid save size.');
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || ![1,2,SAVE_VERSION].includes(parsed.version)) throw Error('Unknown save version.');
  const save = fresh();
  if (!between(parsed.rng,0,0xffffffff) || !between(parsed.packs,0,99999) || !between(parsed.shards,0,999999) ||
      !between(parsed.wins,0,999999) || !parsed.inventory || typeof parsed.inventory !== 'object' || Array.isArray(parsed.inventory)) {
    throw Error('Invalid collection counters.');
  }
  Object.assign(save,{rng:parsed.rng,packs:parsed.packs,shards:parsed.shards,wins:parsed.wins,inventory:{}});
  for(const [key,count] of Object.entries(parsed.inventory)){
    const id=parsed.version<SAVE_VERSION?migrateCardId(key):key;
    if(!own(id)||CARDS[id].basic||!between(count,0,4)||Object.hasOwn(save.inventory,id)) throw Error('Invalid owned card.');
    save.inventory[id]=count;
  }
  if (!Array.isArray(parsed.decks) || parsed.decks.length < 1 || parsed.decks.length > 30) throw Error('Invalid deck list.');
  const ids = new Set();
  save.decks = parsed.decks.map((deck) => {
    if(!deck||!validId(deck.id)||ids.has(deck.id)||typeof deck.name!=='string'||!deck.name.trim()||
      deck.name.length>36||!Array.isArray(deck.cards)||deck.cards.length!==40) throw Error('Invalid saved deck.');
    const cards=parsed.version<SAVE_VERSION?deck.cards.map(migrateCardId):deck.cards.slice();
    if(validateDeck(cards,save.inventory))throw Error('Invalid saved deck.');
    ids.add(deck.id);
    return {id:deck.id,name:deck.name,cards,color:COLORS.includes(deck.color)?deck.color:'C'};
  });
  if (!ids.has(parsed.active)) throw Error('Invalid active deck.');
  save.active = parsed.active;
  if (!Array.isArray(parsed.cleared) || parsed.cleared.length > ENCOUNTERS.length ||
      parsed.cleared.some(id => !ENCOUNTERS.some(e => e.id === id)) ||
      new Set(parsed.cleared).size !== parsed.cleared.length) throw Error('Invalid campaign progress.');
  save.cleared = [...parsed.cleared];
  if (parsed.version >= 2) {
    if (!Array.isArray(parsed.achievements) || parsed.achievements.length > ACHIEVEMENTS.length ||
        new Set(parsed.achievements).size !== parsed.achievements.length ||
        parsed.achievements.some(id => !ACHIEVEMENTS.some(a => a.id === id))) throw Error('Invalid achievements.');
    save.achievements = [...parsed.achievements];
  } else {
    save.achievements = ACHIEVEMENTS.filter(a => a.test(save)).map(a => a.id);
  }
  save.tutorial = parsed.tutorial === true;
  const settings = parsed.settings || {};
  const configured = save.settings;
  if (['manual','semi','auto'].includes(settings.mode)) configured.mode = settings.mode;
  if ([1,2,4].includes(settings.speed)) configured.speed = settings.speed;
  if ([1,2,3].includes(settings.repeat)) configured.repeat = settings.repeat;
  if (['high','low'].includes(settings.quality)) configured.quality = settings.quality;
  if (['scryfall','lab'].includes(settings.cardArt)) configured.cardArt = settings.cardArt;
  for (const key of ['autoPay','motion','hints']) if (typeof settings[key] === 'boolean') configured[key] = settings[key];
  for (const key of Object.keys(PRIORITIES)) if (between(settings.priorities?.[key],0,2)) configured.priorities[key] = settings.priorities[key];
  return save;
}
export function readSave(primary, backup) {
  try {
    return {save:decodeSave(primary), recovered:false};
  } catch (error) {
    if (!backup || backup === primary) throw error;
    try {
      return {save:decodeSave(backup), recovered:true, raw:backup};
    } catch {
      throw error;
    }
  }
}
export function importDeck(raw,inventory) {
  if (typeof raw !== 'string' || raw.length > 10000) throw Error('Deck import is too large.');
  const source = JSON.parse(raw);
  const input=Array.isArray(source)?source:source?.cards;
  if(!Array.isArray(input)||input.length!==40)throw Error('Decks must contain exactly 40 cards.');
  const cards=input.map(migrateCardId);
  const error=validateDeck(cards,inventory);
  if(error)throw Error(error);
  return cards;
}
const step = s => (s.rng = random(s.rng));
const poolPick = (s,index) => byRarity[index][step(s) % byRarity[index].length];
export function openPack(previous) {
  if (previous.packs < 1) throw Error('Earn a booster in the campaign first.');
  const s = structuredClone(previous);
  s.packs--;
  const indices = [0,0,0,1,step(s) / 0x100000000 < PACK_ODDS.mythic ? 3 : 2];
  const pulls = indices.map(index => {
    const d = poolPick(s,index);
    const dust = (s.inventory[d.id] || 0) >= 4 ? [1,2,5,10][index] : 0;
    if (dust) s.shards = Math.min(999999,s.shards+dust);
    else s.inventory[d.id] = (s.inventory[d.id] || 0)+1;
    return {id:d.id,shards:dust};
  });
  return {save:s,pulls};
}
export const craftCost = id => [4,8,20,40][RARITIES.indexOf(CARDS[id]?.rarity)];
export function craft(s,id) {
  if (!own(id) || CARDS[id].basic || (s.inventory[id] || 0) >= 4 || s.shards < craftCost(id)) throw Error('This card cannot be crafted.');
  return {...s,shards:s.shards-craftCost(id),inventory:{...s.inventory,[id]:(s.inventory[id] || 0)+1}};
}
export function unlocked(s,stage) {
  const index = ENCOUNTERS.indexOf(stage);
  return index === 0 || index > 0 && s.cleared.includes(ENCOUNTERS[index-1].id);
}
export function reward(previous,stage) {
  if (!unlocked(previous,stage)) throw Error('This stage is locked.');
  const s = structuredClone(previous);
  s.wins = Math.min(999999,s.wins+1);
  const first = !s.cleared.includes(stage.id);
  if (first) s.cleared.push(stage.id);
  const earned = ACHIEVEMENTS.filter(a => !s.achievements.includes(a.id) && a.test(s));
  s.achievements.push(...earned.map(a => a.id));
  const packs = 1 + Number(first && stage.boss) + earned.length;
  s.packs = Math.min(99999,s.packs+packs);
  return {save:s,packs,earned:earned.map(a => a.name),first};
}
