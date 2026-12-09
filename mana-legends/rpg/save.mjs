import { ACHIEVEMENTS, CAMPAIGN, HEROES, RARITY, STARTERS } from './data.mjs';
import { MAX_LEVEL, RULES_VERSION, levelFor, random } from './combat.mjs';

export const SAVE_KEY='mana-legends-rpg-save';
export const LEGACY_KEY='mana-legends-save';
export const SAVE_VERSION=1;
export const PITY_AT=10;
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
const makeHero=()=>({xp:0,upgrade:0});
export function fresh(seed,legacy=null){
  const migrated=legacyCredit(legacy);
  return {
    v:SAVE_VERSION,seed:(seed>>>0)||0x62abe211,
    seals:migrated.seals,echoes:migrated.echoes,legacy:migrated.level,
    pity:0,total:0,history:[],lastPull:[],
    owned:Object.fromEntries(STARTERS.map(id=>[id,makeHero()])),party:[...STARTERS],
    victories:[],wins:0,achievements:[],receipts:[],settings:{...baseSettings,...migrated.settings},
  };
}
export function legacyCredit(raw){
  const empty={level:0,seals:0,echoes:0,settings:{}};
  if(typeof raw!=='string'||raw.length>75000)return empty;
  try{
    const old=JSON.parse(raw);
    const oldStages=Array.from({length:20},(_,i)=>'stage-'+(i+1));
    if(!plain(old)||![1,2,3].includes(old.version)||!unique(old.cleared,oldStages)||!integer(old.wins,0,1000000)||
      old.wins<old.cleared.length||!integer(old.shards,0,1000000))return empty;
    const settings={};
    if(typeof old.settings?.motion==='boolean')settings.motion=old.settings.motion;
    if(['high','low'].includes(old.settings?.quality))settings.quality=old.settings.quality;
    if([1,2,4].includes(old.settings?.speed))settings.speed=old.settings.speed;
    return {level:old.version,seals:Math.min(6,old.cleared.length),echoes:Math.min(40,Math.floor(old.shards/4)),settings};
  }catch{return empty;}
}
function validPull(entry,number){
  return plain(entry)&&integer(entry.n,1,number)&&ids.includes(entry.hero)&&typeof entry.guaranteed==='boolean'&&
    typeof entry.duplicate==='boolean'&&entry.echoes===(entry.duplicate?table.find(t=>t.ids.includes(entry.hero)).echoes:0);
}
export function decode(raw){
  fail(typeof raw==='string'&&raw.length<=80000,'Save data exceeds the limit.');
  const s=JSON.parse(raw);
  fail(plain(s)&&s.v===SAVE_VERSION,'This save uses an unknown version.');
  fail(integer(s.seed,1,0xffffffff)&&integer(s.seals,0,LIMIT)&&integer(s.echoes,0,LIMIT)&&integer(s.pity,0,PITY_AT-1)&&
    integer(s.total,0,LIMIT)&&integer(s.wins,0,LIMIT)&&integer(s.legacy,0,3),'Save balances are invalid.');
  fail(plain(s.owned)&&STARTERS.every(id=>Object.hasOwn(s.owned,id)),'Starter heroes are missing.');
  for(const [id,hero] of Object.entries(s.owned)){
    fail(ids.includes(id)&&plain(hero)&&integer(hero.xp,0,LIMIT)&&integer(hero.upgrade,0,3),'A hero record is invalid.');
  }
  fail(formation(s.party,s.owned),'The saved party is invalid.');
  fail(unique(s.victories,stageIds)&&s.wins>=s.victories.length&&
    stageIds.slice(0,s.victories.length).every(id=>s.victories.includes(id))&&unique(s.achievements,achievedIds),'Campaign progress is invalid.');
  fail(Array.isArray(s.history)&&s.history.length===Math.min(s.total,RECORDS)&&
    s.history.every((entry,index)=>validPull(entry,s.total)&&entry.n===s.total-index&&Object.hasOwn(s.owned,entry.hero)),'Summon history is invalid.');
  fail(Array.isArray(s.lastPull)&&[0,1,10].includes(s.lastPull.length)&&s.lastPull.length<=s.history.length&&
    s.lastPull.every((n,i)=>n===s.total-s.lastPull.length+i+1),'The last summoning batch is invalid.');
  fail(Array.isArray(s.receipts)&&s.receipts.length<=80&&new Set(s.receipts).size===s.receipts.length&&
    s.receipts.every(id=>typeof id==='string'&&/^[a-z0-9-]{1,58}$/.test(id)),'Battle receipts are invalid.');
  fail(plain(s.settings)&&['high','low'].includes(s.settings.quality)&&typeof s.settings.motion==='boolean'&&
    typeof s.settings.sound==='boolean'&&[1,2,4].includes(s.settings.speed),'Game settings are invalid.');
  return s;
}
export function checkedSeed(source=globalThis.crypto){return source.getRandomValues(new Uint32Array(1))[0]||0x62abe211;}
const advanceSeed=s=>{s.seed=random(s.seed);return s.seed;};
export function chance(id){
  const tier=table.find(t=>t.ids.includes(id));
  return tier?{tier:tier.weight,hero:tier.weight/tier.ids.length}:null;
}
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
  const echoes=duplicate?table.find(t=>t.ids.includes(id)).echoes:0;
  if(duplicate)grant(s,'echoes',echoes);
  else s.owned[id]=makeHero();
  s.pity=duplicate&&unowned.length?Math.min(PITY_AT-1,s.pity+1):0;
  return {n:++s.total,hero:id,guaranteed,duplicate,echoes};
}
function checkAchievements(s){
  for(const a of ACHIEVEMENTS){
    if(!s.achievements.includes(a.id)&&a.test(s)){s.achievements.push(a.id);grant(s,'seals',a.seals);}
  }
}
export function summon(previous,count){
  fail([1,10].includes(count)&&previous.seals>=count&&previous.total+count<=LIMIT,'You need more seals.');
  const s=structuredClone(previous);
  s.seals-=count;
  const pulls=Array.from({length:count},()=>draw(s));
  s.history=[...pulls.slice().reverse(),...s.history].slice(0,RECORDS);
  s.lastPull=pulls.map(p=>p.n);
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
export function saveParty(previous,party){
  fail(formation(party,previous.owned),'Select four different owned heroes.');
  return {...previous,party:[...party]};
}
export function battleParty(s){return s.party.map(id=>({id,level:levelFor(s.owned[id].xp),upgrade:s.owned[id].upgrade}));}
export function unlocked(s,index){return index===0||s.victories.includes(stageIds[index-1]);}
export function victory(previous,battle,receipt){
  const index=stageIds.indexOf(battle.stage);
  fail(index>=0&&unlocked(previous,index)&&battle.result==='victory'&&!battle.training&&battle.version===RULES_VERSION&&
    typeof receipt==='string'&&/^[a-z0-9-]{1,58}$/.test(receipt),'Invalid campaign result.');
  if(previous.receipts.includes(receipt))return {s:previous,reward:null};
  const s=structuredClone(previous);
  const stage=CAMPAIGN[index];
  const first=!s.victories.includes(stage.id);
  if(first)s.victories.push(stage.id);
  s.receipts=[receipt,...s.receipts].slice(0,80);
  const seals=first?stage.seals:1, echoes=first?10+index*2:4, xp=first?stage.xp:Math.floor(stage.xp/3);
  grant(s,'wins',1);grant(s,'seals',seals);grant(s,'echoes',echoes);
  const team=battle.units.filter(u=>u.hero).map(u=>u.kind);
  for(const id of team)if(Object.hasOwn(s.owned,id))s.owned[id].xp=Math.min(LIMIT,s.owned[id].xp+xp);
  checkAchievements(s);
  return {s,reward:{seals:s.seals-previous.seals,echoes,xp,first}};
}
export function updateSettings(s,patch){return {...s,settings:{...s.settings,...patch}};}

// Keep balance, collection, and the reveal receipt in one atomic storage write.
export function store(storage){
  const read=()=>decode(storage.getItem(SAVE_KEY));
  const write=s=>{
    const bytes=JSON.stringify(s);
    decode(bytes);
    storage.setItem(SAVE_KEY,bytes);
    return s;
  };
  return {
    read,
    open(){
      const raw=storage.getItem(SAVE_KEY);
      if(raw!==null)return decode(raw);
      return write(fresh(checkedSeed(),storage.getItem(LEGACY_KEY)));
    },
    transact(update){
      const apply=()=>{
        const result=update(read());
        const updated=write(result.s||result);
        return result.s?{...result,s:updated}:updated;
      };
      return globalThis.navigator?.locks?.request(SAVE_KEY,apply)||Promise.resolve().then(apply);
    },
    replace:write,
  };
}
