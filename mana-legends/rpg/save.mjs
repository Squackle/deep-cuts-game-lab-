import { ACHIEVEMENTS, CAMPAIGN, HEROES, RARITY, STARTERS, identityAllows } from './data.mjs';
import { MAX_LEVEL, RULES_VERSION, levelFor, random } from './combat.mjs';
import { ARENA_DAILY_CAP, blankQuests, bumpQuest, claimIdle, claimQuest, rollDay } from './daily.mjs';

export const SAVE_KEY='mana-legends-save';
export const BACKUP_KEY=SAVE_KEY+'-backup';
export const ARCHIVE_KEY='mana-legends-save-legacy';
export const PREVIEW_KEY='mana-legends-rpg-save';
export const SAVE_VERSION=4;
export const PITY_AT=10;
export const AWAKEN_CAP=5;
const LIMIT=200000;
const RECORDS=80;
const ids=Object.keys(HEROES);
const stageIds=CAMPAIGN.map(stage=>stage.id);
const achievedIds=ACHIEVEMENTS.map(a=>a.id);
const baseSettings={quality:'high',motion:true,sound:false,speed:1};
const table=RARITY.map(tier=>({...tier,ids:ids.filter(id=>HEROES[id].rarity===tier.name)}));
const integer=(n,low,high)=>Number.isInteger(n)&&n>=low&&n<=high;
const fail=(condition,message)=>{if(!condition)throw new Error(message);};
const plain=o=>o&&Object.getPrototypeOf(o)===Object.prototype;
const unique=(list,keys,max=keys.length)=>Array.isArray(list)&&list.length<=max&&new Set(list).size===list.length&&
  list.every(x=>keys.includes(x));
const formation=(party,owned)=>unique(party,ids,4)&&party.length===4&&party.every(id=>Object.hasOwn(owned,id));
const grant=(s,key,amount)=>{s[key]=Math.min(LIMIT,s[key]+amount);};
const makeHero=()=>({xp:0,upgrade:0,awaken:0});
const ownedIds=owned=>Object.keys(owned);
function blankLegacy(){return {version:0,packs:0,shards:0,wins:0,cleared:0};}
export function fresh(seed,legacy=null){
  const migrated=legacyCredit(legacy);
  return {
    version:SAVE_VERSION,seed:(seed>>>0)||0x62abe211,
    seals:migrated.seals,echoes:migrated.echoes,legacy:migrated.legacy,
    pity:0,total:0,history:[],lastPull:[],
    owned:Object.fromEntries(STARTERS.map(id=>[id,makeHero()])),party:[...STARTERS],commander:'gate',
    victories:[],wins:migrated.legacy.wins,achievements:[],receipts:[],settings:{...baseSettings,...migrated.settings},
    day:'',quests:blankQuests(),lastIdle:Date.now(),arenaUses:0,arenaWins:0,arenaRating:0,defense:null,
  };
}
export function legacyCredit(raw){
  const empty={seals:0,echoes:0,legacy:blankLegacy(),settings:{}};
  if(typeof raw!=='string'||raw.length>75000)return empty;
  try{
    const old=JSON.parse(raw);
    const oldStages=Array.from({length:20},(_,i)=>'stage-'+(i+1));
    if(!plain(old)||![1,2,3].includes(old.version)||!old.inventory||!unique(old.cleared||[],oldStages))return empty;
    if(!integer(old.wins??0,0,1000000)||!integer(old.shards??0,0,1000000))return empty;
    const packs=integer(old.packs,0,99999)?old.packs:0;
    const cleared=(old.cleared||[]).length;
    const settings={};
    if(typeof old.settings?.motion==='boolean')settings.motion=old.settings.motion;
    if(['high','low'].includes(old.settings?.quality))settings.quality=old.settings.quality;
    if([1,2,4].includes(old.settings?.speed))settings.speed=old.settings.speed;
    return {
      seals:Math.min(LIMIT,packs+(packs>0?0:Math.min(6,cleared))),
      echoes:Math.min(LIMIT,old.shards||0),
      legacy:{version:old.version,packs,shards:old.shards||0,wins:old.wins||0,cleared},
      settings,
    };
  }catch{return empty;}
}
function validPull(entry){
  if(!plain(entry)||!integer(entry.n,1,LIMIT)||!ids.includes(entry.hero)||typeof entry.guaranteed!=='boolean'||
    typeof entry.duplicate!=='boolean'||typeof entry.awaken!=='boolean')return false;
  const tier=table.find(item=>item.ids.includes(entry.hero));
  const echoes=entry.duplicate&&!entry.awaken?tier.echoes:0;
  return entry.echoes===echoes;
}
function checkLegacy(value){
  return plain(value)&&integer(value.version,0,3)&&integer(value.packs,0,99999)&&integer(value.shards,0,1000000)&&
    integer(value.wins,0,1000000)&&integer(value.cleared,0,20);
}
export function decode(raw){
  fail(typeof raw==='string'&&raw.length<=80000,'Save data exceeds the limit.');
  const s=JSON.parse(raw);
  fail(plain(s)&&s.version===SAVE_VERSION,'This save uses an unknown version.');
  fail(integer(s.seed,1,0xffffffff)&&integer(s.seals,0,LIMIT)&&integer(s.echoes,0,LIMIT)&&integer(s.pity,0,PITY_AT-1)&&
    integer(s.total,0,LIMIT)&&integer(s.wins,0,LIMIT),'Save balances are invalid.');
  fail(checkLegacy(s.legacy),'Earlier currency was not preserved.');
  fail(plain(s.owned)&&STARTERS.every(id=>Object.hasOwn(s.owned,id)),'Starter heroes are missing.');
  for(const [id,hero] of Object.entries(s.owned)){
    fail(ids.includes(id)&&plain(hero)&&integer(hero.xp,0,LIMIT)&&integer(hero.upgrade,0,3)&&integer(hero.awaken,0,AWAKEN_CAP),'A hero record is invalid.');
  }
  fail(formation(s.party,s.owned)&&(s.commander==='gate'||(ids.includes(s.commander)&&s.party.includes(s.commander)&&
    s.party.every(id=>identityAllows(s.commander,id)))),'The saved party is invalid.');
  fail(s.defense===null||formation(s.defense,s.owned),'The defense team is invalid.');
  fail(unique(s.victories,stageIds)&&s.wins>=s.victories.length&&
    stageIds.slice(0,s.victories.length).every(id=>s.victories.includes(id))&&unique(s.achievements,achievedIds),'Campaign progress is invalid.');
  fail(Array.isArray(s.history)&&s.history.length===Math.min(s.total,RECORDS)&&
    s.history.every((entry,index)=>validPull(entry)&&entry.n===s.total-index&&Object.hasOwn(s.owned,entry.hero)),'Summon history is invalid.');
  fail(Array.isArray(s.lastPull)&&[0,1,10].includes(s.lastPull.length)&&s.lastPull.length<=s.history.length&&
    s.lastPull.every((n,i)=>n===s.total-s.lastPull.length+i+1),'The last summoning batch is invalid.');
  fail(Array.isArray(s.receipts)&&s.receipts.length<=80&&new Set(s.receipts).size===s.receipts.length&&
    s.receipts.every(id=>typeof id==='string'&&/^[a-z0-9-]{1,58}$/.test(id)),'Battle receipts are invalid.');
  fail(plain(s.settings)&&['high','low'].includes(s.settings.quality)&&typeof s.settings.motion==='boolean'&&
    typeof s.settings.sound==='boolean'&&[1,2,4].includes(s.settings.speed),'Game settings are invalid.');
  fail(s.day===''||/^\d{4}-\d{2}-\d{2}$/.test(s.day),'The daily stamp is invalid.');
  fail(Array.isArray(s.quests)&&s.quests.length===3&&blankQuests().every((quest,index)=>s.quests[index].id===quest.id&&
    integer(s.quests[index].progress,0,quest.goal)&&typeof s.quests[index].claimed==='boolean'),'Daily quests are invalid.');
  fail(integer(s.lastIdle,0,1e14)&&integer(s.arenaUses,0,ARENA_DAILY_CAP)&&integer(s.arenaWins,0,LIMIT)&&
    integer(s.arenaRating,0,LIMIT),'Daily and arena records are invalid.');
  return s;
}
function fromPreview(parsed){
  const save=fresh(parsed.seed||1);
  save.seals=parsed.seals||0;save.echoes=parsed.echoes||0;save.pity=parsed.pity||0;save.total=parsed.total||0;
  save.wins=parsed.wins||0;save.history=parsed.history||[];save.lastPull=parsed.lastPull||[];
  save.victories=parsed.victories||[];save.achievements=parsed.achievements||[];save.receipts=parsed.receipts||[];
  save.party=parsed.party||save.party;save.settings={...save.settings,...(parsed.settings||{}),sound:false};
  save.owned={};
  for(const id of STARTERS)save.owned[id]=makeHero();
  for(const [id,hero] of Object.entries(parsed.owned||{})){
    if(ids.includes(id))save.owned[id]={xp:hero.xp||0,upgrade:hero.upgrade||0,awaken:0};
  }
  save.history=save.history.map(entry=>({...entry,awaken:false}));
  return decode(JSON.stringify(save));
}
export function interpret(raw){
  fail(typeof raw==='string','Save data exceeds the limit.');
  const parsed=JSON.parse(raw);
  if(plain(parsed)&&parsed.version===SAVE_VERSION)return decode(raw);
  if(plain(parsed)&&parsed.v===1&&plain(parsed.owned)&&integer(parsed.seals,0,LIMIT))return fromPreview(parsed);
  const credit=legacyCredit(raw);
  if(credit.legacy.version){
    const save=fresh(parsed.rng||1,raw);
    return decode(JSON.stringify(save));
  }
  throw new Error('Unknown save version.');
}
export function checkedSeed(source=globalThis.crypto){return source.getRandomValues(new Uint32Array(1))[0]||0x62abe211;}
const advanceSeed=s=>{s.seed=random(s.seed);return s.seed;};
export function chance(id){
  const tier=table.find(t=>t.ids.includes(id));
  return tier?{tier:tier.weight,hero:tier.weight/tier.ids.length,weight:tier.weight,pool:tier.ids.length}:null;
}
export const PUBLISHED_ODDS=RARITY.map(tier=>({name:tier.name,weight:tier.weight,heroes:ids.filter(id=>HEROES[id].rarity===tier.name).length}));
function draw(s){
  const unowned=ids.filter(id=>!Object.hasOwn(s.owned,id));
  const guaranteed=s.pity===PITY_AT-1&&unowned.length>0;
  let id;
  if(guaranteed)id=unowned[advanceSeed(s)%unowned.length];
  else{
    let weight=advanceSeed(s)/0x100000000*100;
    const tier=table.find(t=>(weight-=t.weight)<0);
    id=tier.ids[advanceSeed(s)%tier.ids.length];
  }
  const duplicate=Object.hasOwn(s.owned,id);
  const tier=table.find(t=>t.ids.includes(id));
  let echoes=0,awaken=false;
  if(!duplicate)s.owned[id]=makeHero();
  else if(s.owned[id].awaken<AWAKEN_CAP){s.owned[id].awaken++;awaken=true;}
  else{echoes=tier.echoes;grant(s,'echoes',echoes);}
  s.pity=duplicate&&unowned.length?Math.min(PITY_AT-1,s.pity+1):0;
  return {n:++s.total,hero:id,guaranteed,duplicate,awaken,echoes};
}
function checkAchievements(s){
  for(const a of ACHIEVEMENTS){
    if(!s.achievements.includes(a.id)&&a.test(s)){s.achievements.push(a.id);grant(s,'seals',a.seals);}
  }
}
export function summon(previous,count){
  fail([1,10].includes(count)&&previous.seals>=count&&previous.total+count<=LIMIT,'You need more seals.');
  let s=structuredClone(previous);
  s.seals-=count;
  const pulls=Array.from({length:count},()=>draw(s));
  s.history=[...pulls.slice().reverse(),...s.history].slice(0,RECORDS);
  s.lastPull=pulls.map(p=>p.n);
  s=bumpQuest(s,'summon');
  checkAchievements(s);
  return {s,pulls};
}
export function acquire(previous,id){
  fail(ids.includes(id)&&!Object.hasOwn(previous.owned,id)&&previous.echoes>=75,'Recruiting this hero costs 75 echoes.');
  const s=structuredClone(previous);
  s.echoes-=75;s.owned[id]=makeHero();s.pity=0;checkAchievements(s);
  return s;
}
export function upgrade(previous,id,type){
  const info=previous.owned[id];
  fail(ids.includes(id)&&info&&['level','ability'].includes(type),'Choose an owned hero.');
  const cost=type==='level'?22:18+info.upgrade*12;
  fail(type==='level'?levelFor(info.xp)<MAX_LEVEL:info.upgrade<3,'This upgrade is already at its limit.');
  fail(previous.echoes>=cost,'You need more echoes.');
  const s=structuredClone(previous);
  s.echoes-=cost;
  if(type==='level')s.owned[id].xp=Math.min(LIMIT,s.owned[id].xp+82);
  else s.owned[id].upgrade++;
  checkAchievements(s);
  return s;
}
export function saveParty(previous,party,commander=previous.commander){
  fail(formation(party,previous.owned),'Select four different owned heroes.');
  fail(commander==='gate'||(party.includes(commander)&&party.every(id=>identityAllows(commander,id))),
    'That hero is outside the commander’s color identity.');
  return {...previous,party:[...party],commander};
}
export function battleParty(s){return s.party.map(id=>({id,level:levelFor(s.owned[id].xp),upgrade:s.owned[id].upgrade,awaken:s.owned[id].awaken||0}));}
export function unlocked(s,index){return index===0||s.victories.includes(stageIds[index-1]);}
export function victory(previous,battle,receipt){
  const index=stageIds.indexOf(battle.stage);
  fail(index>=0&&unlocked(previous,index)&&battle.result==='victory'&&!battle.training&&battle.version===RULES_VERSION&&
    typeof receipt==='string'&&/^[a-z0-9-]{1,58}$/.test(receipt),'Invalid campaign result.');
  if(previous.receipts.includes(receipt))return {s:previous,reward:null};
  let s=structuredClone(previous);
  const stage=CAMPAIGN[index];
  const first=!s.victories.includes(stage.id);
  if(first)s.victories.push(stage.id);
  s.receipts=[receipt,...s.receipts].slice(0,80);
  const seals=first?stage.seals:1, echoes=first?10+index*2:4, xp=first?stage.xp:Math.floor(stage.xp/3);
  grant(s,'wins',1);grant(s,'seals',seals);grant(s,'echoes',echoes);
  const team=battle.units.filter(u=>u.hero).map(u=>u.kind);
  for(const id of team)if(Object.hasOwn(s.owned,id))s.owned[id].xp=Math.min(LIMIT,s.owned[id].xp+xp);
  s=bumpQuest(s,'win');
  checkAchievements(s);
  return {s,reward:{seals:s.seals-previous.seals,echoes,xp,first}};
}
export function noteReaction(previous){return bumpQuest(previous,'react');}
export function touchDay(previous,now){return rollDay(previous,now);}
export function takeIdle(previous,now){
  const result=claimIdle(previous,now,LIMIT);
  return {s:result.save,seals:result.seals,capped:result.capped};
}
export function takeQuest(previous,id){return claimQuest(previous,id,LIMIT);}
export function setDefense(previous,party=previous.party){
  fail(formation(party,previous.owned),'Select four different owned heroes.');
  return {...previous,defense:[...party]};
}
export function finishArena(previous,won){
  fail(previous.arenaUses<ARENA_DAILY_CAP,'The arena is done for today.');
  const s=structuredClone(previous);
  s.arenaUses++;
  if(won){s.arenaWins++;s.arenaRating=Math.min(LIMIT,s.arenaRating+1);grant(s,'echoes',2);}
  return s;
}
export function updateSettings(s,patch){return {...s,settings:{...s.settings,...patch}};}
function isDeckbuilder(raw){
  try{const parsed=JSON.parse(raw);return plain(parsed)&&[1,2,3].includes(parsed.version)&&!!parsed.inventory;}
  catch{return false;}
}
export function store(storage){
  let recovered=false;
  const write=s=>{
    const bytes=JSON.stringify(s);
    decode(bytes);
    const current=storage.getItem(SAVE_KEY);
    if(current&&current!==bytes){
      if(isDeckbuilder(current)&&!storage.getItem(ARCHIVE_KEY))storage.setItem(ARCHIVE_KEY,current);
      try{interpret(current);storage.setItem(BACKUP_KEY,current);}catch{/* Keep the last readable backup. */}
    }
    storage.setItem(SAVE_KEY,bytes);
    return decode(bytes);
  };
  return {
    get recovered(){return recovered;},
    read:()=>interpret(storage.getItem(SAVE_KEY)),
    open(){
      recovered=false;
      const raw=storage.getItem(SAVE_KEY);
      const backup=storage.getItem(BACKUP_KEY);
      if(raw!==null){
        try{
          const save=interpret(raw);
          return isDeckbuilder(raw)?write(save):save;
        }
        catch(error){
          if(backup&&backup!==raw){
            const save=interpret(backup);
            recovered=true;
            return write(save);
          }
          throw error;
        }
      }
      const preview=storage.getItem(PREVIEW_KEY);
      return write(preview?interpret(preview):fresh(checkedSeed(),null));
    },
    transact(update){
      const apply=()=>{
        const result=update(interpret(storage.getItem(SAVE_KEY)));
        const updated=write(result.s||result);
        return result.s?{...result,s:updated}:updated;
      };
      return globalThis.navigator?.locks?.request(SAVE_KEY,apply)||Promise.resolve().then(apply);
    },
    replace:write,
    archive:()=>storage.getItem(ARCHIVE_KEY),
  };
}
export const ownedHeroes=ownedIds;
