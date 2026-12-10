import {CARDS, COLORS, COLLECTIBLE, GROUPS, LAND, RARITIES, STARTERS, migrateCardId} from './cards.mjs';
import {random, validateDeck} from './rules.mjs';

export const SAVE_KEY = 'mana-legends-save';
export const SAVE_VERSION = 3;
export const PACK_ODDS = {rare:0.875,mythic:0.125};
export const PRIORITIES = {mana:1,removal:1,protection:1,aggression:1,conservation:1};
export const DEFAULT_SETTINGS = {mode:'manual',speed:1,autoPay:true,motion:true,quality:'high',repeat:1,hints:true,priorities:{...PRIORITIES}};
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
function enemyDeck(color,index,boss) {
  if (color === 'C') {
    const colossus=GROUPS.C;
    return [...Array(18).fill(LAND.C),...colossus.flatMap((id,i) => Array(i >= 4 ? 3 : 4).fill(id))];
  }
  const baseline = STARTERS.find(deck => deck.color === color).cards.slice();
  if (index <= 1) return baseline;
  const pool=GROUPS[color];
  const replace = (from,to) => {
    const position = baseline.lastIndexOf(pool[from]);
    if (position >= 0 && baseline.filter(id => id === pool[to]).length < 4) baseline[position] = pool[to];
  };
  replace(0,5+(index % 8));
  replace(6,8+(index % 5));
  if (boss) { replace(2,4); replace(6,12); }
  return baseline;
}
export const ENCOUNTERS = encounters.map(([name,color,style,boss],i) => {
  const deck = enemyDeck(color,i,boss);
  if (validateDeck(deck)) throw Error('Invalid campaign deck: '+name);
  return {
    id:'stage-'+(i+1),name,color,style,boss:!!boss,chapter:i < 6 ? 0 : i < 13 ? 1 : 2,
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
