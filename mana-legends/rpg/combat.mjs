import { CAMPAIGN, DEFEND, ENEMIES, HEROES, STATUS } from './data.mjs';

export const RULES_VERSION='mana-legends-rpg-1';
export const MAX_ACTIONS=360;
export const MAX_LEVEL=8;
export const levelFor=xp=>Math.min(MAX_LEVEL,1+Math.floor(xp/82));
export const definition=u=>u.hero?HEROES[u.kind]:ENEMIES[u.kind];
export const stat=(base,level)=>Object.fromEntries(Object.entries(base).map(([key,value])=>
  [key,key==='speed'?value+level-1:Math.round(value*(1+.068*(level-1)))]));
const has=(unit,id)=>Boolean(unit.status[id]);
const alive=(unit)=>unit.hp>0;
const allies=(s,u)=>s.units.filter(v=>v.side===u.side);
const foes=(s,u)=>s.units.filter(v=>v.side!==u.side&&alive(v));
const active=s=>s.units.find(u=>u.id===s.active);
const effectTime=u=>1+(u.status.haste?.value||0)-(u.status.slow?.value||0);
const interval=u=>Math.max(5,Math.round(1240/(u.stats.speed*effectTime(u))));
const ratio=u=>u.hp/u.stats.hp;
const wounded=list=>list.slice().sort((a,b)=>ratio(a)-ratio(b))[0];
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const hostile=new Set(['slow','exposed','poison','burn']);
const assert=(okay,message)=>{if(!okay)throw new Error(message);};
export function random(seed){
  let n=(seed||0x6d2b79f5)>>>0;
  n^=n<<13;n^=n>>>17;n^=n<<5;
  return n>>>0;
}
function roll(s,n){s.seed=random(s.seed);return s.seed%n;}
function event(s,kind,who,details={}){
  s.events.push({kind,who,...details});
}
function makeUnit(kind,side,slot,level=1,upgrade=0,hero=false){
  const d=(hero?HEROES:ENEMIES)[kind];
  const values=stat(d.stats,level);
  return {id:(side==='party'?'p':'e')+slot,kind,side,slot,hero,level,upgrade,stats:values,hp:values.hp,
    cd:{},status:{},acted:0,next:0,charging:false,rage:false,temporary:false};
}
export function createBattle({stageId,party,seed=1,training=false}){
  const stage=CAMPAIGN.find(entry=>entry.id===stageId);
  assert(stage&&Array.isArray(party)&&party.length===4&&new Set(party.map(u=>u.id)).size===4,'Invalid party or encounter.');
  const team=party.map(({id,level=1,upgrade=0},slot)=>{
    assert(Object.hasOwn(HEROES,id)&&Number.isInteger(level)&&level>=1&&level<=MAX_LEVEL&&
      Number.isInteger(upgrade)&&upgrade>=0&&upgrade<=3,'Invalid hero.');
    return makeUnit(id,'party',slot,level,upgrade,true);
  });
  const enemies=stage.foes.map((id,slot)=>makeUnit(id,'enemy',slot));
  const s={version:RULES_VERSION,stage:stage.id,training:Boolean(training),seed:seed>>>0,
    now:0,turn:0,active:null,result:null,units:[...team,...enemies],events:[],actions:0};
  for(const u of s.units)u.next=interval(u)+roll(s,3);
  selectNext(s);
  return s;
}
function checkEnd(s){
  const party=s.units.some(u=>u.side==='party'&&u.hero&&alive(u));
  const rival=s.units.some(u=>u.side==='enemy'&&alive(u));
  if(party&&rival&&s.actions<MAX_ACTIONS)return false;
  s.result=party&&!rival?'victory':'defeat';
  s.active=null;
  event(s,s.result,null);
  return true;
}
function defeat(s,u){
  u.hp=0;u.charging=false;
  event(s,'defeat',u.id);
  if(u.side==='enemy'){
    const mara=s.units.find(v=>v.kind==='mara'&&alive(v));
    if(mara)heal(s,mara,16);
  }
}
function shield(s,u,amount){
  const before=u.status.shield?.value||0;
  u.status.shield={value:Math.max(amount,before),left:Math.max(1,u.status.shield?.left||0),stamp:s.turn};
  event(s,'status',u.id,{status:'shield'});
}
function heal(s,u,value){
  if(!alive(u))return;
  const amount=Math.min(u.stats.hp-u.hp,Math.max(0,Math.round(value)));
  if(!amount)return;
  u.hp+=amount;
  event(s,'heal',u.id,{amount});
}
function loseHealth(s,u,amount,element,source,tag){
  if(!alive(u))return 0;
  const ward=u.status.shield;
  if(ward){
    const blocked=Math.min(ward.value,amount);
    amount-=blocked;
    ward.value-=blocked;
    if(!ward.value)delete u.status.shield;
    if(blocked)event(s,'absorb',u.id,{amount:blocked,element});
  }
  amount=Math.min(u.hp,amount);
  u.hp-=amount;
  if(amount)event(s,'hit',u.id,{amount,element,source,tag});
  if(!u.hp)defeat(s,u);
  return amount;
}
function addStatus(s,source,target,spec){
  if(!alive(target))return;
  let value=spec.value;
  if(source.kind==='nyxara'&&spec.status==='poison')value=Math.round(value*1.35);
  const before=target.status[spec.status];
  const speed=effectTime(target);
  target.status[spec.status]={value:Math.max(value,before?.value||0),left:Math.max(spec.turns,before?.left||0),stamp:s.turn};
  if(spec.status==='haste'||spec.status==='slow')rescaleClock(s,target,speed);
  event(s,'status',target.id,{status:spec.status});
}
function rescaleClock(s,u,oldSpeed){
  if(u.next<=s.now)return;
  u.next=s.now+Math.max(1,Math.round((u.next-s.now)*oldSpeed/effectTime(u)));
}
function adjustClock(s,u,adjustment){
  if(u.id===s.active)u.next+=adjustment;
  else u.next=Math.max(s.now+1,u.next+adjustment);
}
function tick(s,u){
  if(has(u,'poison'))loseHealth(s,u,u.status.poison.value,'shade',null,'Poison');
  if(has(u,'burn')&&alive(u))loseHealth(s,u,u.status.burn.value,'fire',null,'Burning');
  if(has(u,'regen')&&alive(u))heal(s,u,u.status.regen.value);
}
function selectNext(s){
  for(let tries=0;tries<16;tries++){
    if(checkEnd(s))return;
    const unit=s.units.filter(alive).sort((a,b)=>a.next-b.next||b.stats.speed-a.stats.speed||a.id.localeCompare(b.id))[0];
    s.now=unit.next;s.turn++;s.active=unit.id;
    tick(s,unit);
    if(alive(unit)){
      event(s,'turn',unit.id);
      return;
    }
  }
  checkEnd(s);
}
export function upcoming(s,count=8){
  const model=s.units.filter(alive).map(u=>({u,next:u.next}));
  const queue=[];
  for(let i=0;i<count&&model.length;i++){
    model.sort((a,b)=>a.next-b.next||b.u.stats.speed-a.u.stats.speed||a.u.id.localeCompare(b.u.id));
    const item=model[0];
    queue.push(item.u.id);
    item.next+=interval(item.u);
  }
  return queue;
}
export function targets(s,u,target){
  if(target==='self')return [u.id];
  if(target==='enemy'||target==='allEnemies')return foes(s,u).map(v=>v.id);
  const side=allies(s,u);
  if(target==='fallen'){
    const fallen=side.filter(v=>v.hero&&!alive(v)).map(v=>v.id);
    return fallen.length?fallen:[u.id];
  }
  return side.filter(alive).map(v=>v.id);
}
export function commands(s){
  const u=active(s);
  if(s.result||!u)return [];
  const d=definition(u);
  const list=[{id:'attack',ability:d.basic},...d.spells.map((ability,i)=>({id:'spell-'+i,ability})),{id:'defend',ability:DEFEND}];
  if(d.signature)list.splice(list.length-1,0,{id:'signature',ability:d.signature});
  return list.map(move=>{
    const choices=targets(s,u,move.ability.target);
    const cooldown=u.cd[move.id]||0;
    const unlock=move.ability.ultimate?Math.max(0,2-u.acted):0;
    return {...move,choices,cooldown,unlock,disabled:!!(cooldown||unlock||!choices.length)};
  });
}
export const groupTarget=type=>type==='allAllies'||type==='allEnemies';
function damage(s,u,v,a,spec){
  const d=definition(v);
  const physical=spec.physical||a.element==='steel';
  const offense=physical?u.stats.attack:u.stats.magic;
  const defense=physical?v.stats.defense:v.stats.resist;
  let multiplier=1+(u.status.power?.value||0);
  let tag='';
  if(d.weak?.includes(a.element)){multiplier*=1.3;tag='Weakness';}
  if(d.resistant?.includes(a.element)){multiplier*=.65;tag='Resist';}
  if(v.status.exposed)multiplier*=1+v.status.exposed.value;
  if(v.status.guard)multiplier*=1-v.status.guard.value;
  if(u.kind==='rhea'&&a.element==='fire'&&has(v,'burn'))multiplier*=1.24;
  if(spec.exploit&&has(v,spec.exploit))multiplier*=1.45;
  if(spec.execute&&ratio(v)<.3)multiplier*=1.36;
  if(spec.unlike&&d.affinity!==spec.unlike)multiplier*=1.34;
  if(a.cooldown>0&&u.hero)multiplier*=1+.12*u.upgrade;
  const amount=Math.max(1,Math.round((spec.power+offense*.69-defense*.53)*multiplier));
  const paid=loseHealth(s,v,amount,a.element,u.id,tag);
  if(spec.drain)heal(s,u,paid*.55);
}
function summon(s,u,kind){
  if(allies(s,u).filter(v=>v.temporary&&alive(v)).length>=1)return;
  const slot=s.units.filter(v=>v.side===u.side).reduce((max,v)=>Math.max(max,v.slot),u.side==='party'?3:-1)+1;
  const actor=makeUnit(kind,u.side,slot,u.level);
  actor.temporary=u.side==='party';
  actor.next=s.now+interval(actor);
  s.units=s.units.filter(v=>!(v.temporary&&!alive(v)));
  s.units.push(actor);
  event(s,'summon',actor.id);
}
function abilityEffect(s,u,v,a,spec){
  if(!alive(v)&&spec.op!=='revive')return;
  switch(spec.op){
    case 'damage':damage(s,u,v,a,spec);break;
    case 'heal':
      heal(s,v,spec.power+u.stats.magic*.39+u.upgrade*7);
      if(u.kind==='senn')adjustClock(s,v,-2);
      break;
    case 'status': addStatus(s,u,v,spec);break;
    case 'delay': adjustClock(s,v,spec.power);event(s,'delay',v.id);break;
    case 'advance':
      adjustClock(s,v,-spec.power);
      event(s,'advance',v.id);
      if(u.kind==='sahir'&&u.id!==v.id)shield(s,v,19);
      break;
    case 'interrupt':
      if(v.charging){
        v.charging=false;
        event(s,'interrupt',v.id);
        if(u.kind==='iven')adjustClock(s,u,-5);
      }
      adjustClock(s,v,spec.power);
      break;
    case 'cleanse': {
      const speed=effectTime(v);
      for(const id of hostile)delete v.status[id];
      rescaleClock(s,v,speed);
      event(s,'cleanse',v.id);
      break;
    }
    case 'recharge':
      for(const id of Object.keys(v.cd))v.cd[id]=Math.max(0,v.cd[id]-spec.power);
      event(s,'recharge',v.id);break;
    case 'breakShield':
      if(v.status.shield){delete v.status.shield;event(s,'breakShield',v.id);}
      break;
    case 'revive':
      if(alive(v))summon(s,u,'wisp');
      else{
        v.hp=Math.round(v.stats.hp*spec.power);
        v.next=s.now+interval(v);v.status={};
        event(s,'revive',v.id,{amount:v.hp});
      }
      break;
  }
}
function use(s,u,a,ids){
  event(s,'action',u.id,{ability:a.name,element:a.element,targets:ids,pose:a.defend?'defend':a.ultimate?'ultimate':a.melee?'melee':
    a.effects.some(e=>e.op==='heal'||e.op==='revive')?'heal':'cast'});
  for(const spec of a.effects){
    if(spec.op==='summon'){summon(s,u,spec.summon);continue;}
    const affected=spec.who?targets(s,u,spec.who):ids;
    for(const id of affected){
      const v=s.units.find(unit=>unit.id===id);
      if(v)abilityEffect(s,u,v,a,spec);
    }
  }
  if(a.defend&&u.kind==='aurel'){
    const recipient=wounded(allies(s,u).filter(v=>v.id!==u.id&&alive(v)));
    if(recipient)shield(s,recipient,32);
  }
  if(a.defend&&u.kind==='darian')for(const v of foes(s,u))loseHealth(s,v,12,'steel',u.id);
}
function enemyMove(s,u){
  const d=definition(u);
  if(d.danger){
    if(u.charging){
      u.charging=false;
      const a=u.rage&&d.apex?d.apex:d.danger;
      return {id:'charged',ability:a,ids:targets(s,u,a.target)};
    }
    if(!u.cd.charge){
      return {id:'charge',ability:null,ids:[]};
    }
  }
  const choices=commands(s).filter(move=>!move.disabled&&move.id!=='defend');
  for(const move of choices.slice().reverse()){
    const a=move.ability;
    if(a.target==='self'&&has(u,'shield'))continue;
    const eligible=s.units.filter(v=>move.choices.includes(v.id));
    if(!eligible.length)continue;
    const pick=a.target==='ally'?eligible.find(v=>definition(v).boss&&!has(v,'shield'))||wounded(eligible.filter(v=>!has(v,'shield'))):wounded(eligible);
    if(!pick)continue;
    return {...move,ids:groupTarget(a.target)?move.choices:[pick.id]};
  }
  return {id:'defend',ability:DEFEND,ids:[u.id]};
}
function advance(s,u,move){
  s.actions++;
  if(!move.ability){
    u.charging=true;
    u.cd.charge=dangerCooldown(u);
    const d=definition(u);
    event(s,'charge',u.id,{ability:u.rage&&d.apex?d.apex.name:d.windup,element:u.rage&&d.apex?d.apex.element:d.danger.element});
  }else use(s,u,move.ability,move.ids);
  for(const id of Object.keys(u.cd))if(id!==move.id)u.cd[id]=Math.max(0,u.cd[id]-1);
  if(move.ability?.cooldown)u.cd[move.id]=move.ability.cooldown;
  if(u.next<s.now-15)u.next=s.now-15;
  const time=interval(u);
  for(const [id,mark] of Object.entries(u.status)){
    if(mark.stamp<s.turn&&--mark.left<=0)delete u.status[id];
  }
  u.next=Math.max(s.now+3,u.next+time);
  u.acted++;
  const boss=s.units.find(v=>definition(v).boss&&alive(v)&&!v.rage&&ratio(v)<=.56);
  if(boss){
    boss.rage=true;
    boss.charging=false;
    boss.cd.charge=0;
    boss.stats.speed+=13;
    shield(s,boss,98);
    adjustClock(s,boss,-4);
    event(s,'phase',boss.id,{ability:'The gate fractures'});
    summon(s,boss,'skulk');
    summon(s,boss,'viper');
  }
  selectNext(s);
}
function dangerCooldown(u){return definition(u).boss?3:4;}
export function action(previous,input){
  assert(!previous.result&&previous.version===RULES_VERSION&&previous.actions<MAX_ACTIONS,'This encounter has ended.');
  const s=structuredClone(previous);
  s.events=[];
  const u=active(s);
  if(u.side==='enemy'||u.temporary){
    assert(input?.type==='auto','Wait for the next hero.');
    advance(s,u,enemyMove(s,u));
    return s;
  }
  assert(input?.type==='command','Choose a command.');
  const move=commands(s).find(m=>m.id===input.id&&!m.disabled);
  assert(move,'That ability is unavailable.');
  const type=move.ability.target;
  const automatic=groupTarget(type)||type==='self'||type==='fallen'&&move.choices[0]===u.id;
  assert(automatic||move.choices.includes(input.target),'Choose a valid target.');
  advance(s,u,{...move,ids:automatic?move.choices:[input.target]});
  return s;
}
export function replay(setup,actions){
  assert(Array.isArray(actions)&&actions.length<=MAX_ACTIONS,'Invalid replay.');
  return actions.reduce(action,createBattle(setup));
}
