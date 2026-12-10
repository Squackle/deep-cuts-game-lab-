import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMPAIGN, HEROES, RARITY, STARTERS } from '../rpg/data.mjs';
import { RULES_VERSION, action, commands, createBattle, replay, upcoming } from '../rpg/combat.mjs';
import { ARCHIVE_KEY, SAVE_KEY, acquire, battleParty, chance, decode, fresh, saveParty, store, summon, upgrade, victory } from '../rpg/save.mjs';
import { position } from '../rpg/stage.mjs';

const options=(stageId=CAMPAIGN[0].id,party=STARTERS,seed=14)=>({stageId,seed,party:party.map(id=>({id,level:1,upgrade:0}))});
const unit=(s,id)=>s.units.find(u=>u.id===id);
function force(s,id){
  const next=structuredClone(s);
  next.active=id;
  unit(next,id).next=next.now;
  return next;
}
const play=(s,id,target)=>action(s,{type:'command',id,target});
const byKind=(s,id)=>s.units.find(u=>u.kind===id);

test('eight distinct originals cover the five colors and fit two formations',()=>{
  assert.equal(Object.keys(HEROES).length,8);
  assert.deepEqual(new Set(Object.values(HEROES).flatMap(hero=>[...hero.identity])),new Set('WUBRG'));
  assert.deepEqual(new Set(Object.values(HEROES).map(hero=>hero.passive.name)).size,8);
  assert.equal(Object.values(HEROES).every(h=>h.spells.length===3&&h.signature.ultimate&&h.basic.cooldown===0),true);
  const s=createBattle(options());
  assert(s.units.filter(u=>u.side==='party').every(u=>position(u).x>0));
  assert(s.units.filter(u=>u.side==='enemy').every(u=>position(u).x<0));
  assert.equal(upcoming(s,9).length,9);
  assert.equal(upcoming(s,9)[0],s.active);
  assert.equal(Object.hasOwn(s,'stack'),false);
  assert.equal(Object.hasOwn(unit(s,'p0'),'mana'),false);
});

test('mana pays for spells, basic attacks stay free, and signatures wait for a full cost',()=>{
  let s=force(createBattle(options()),'p2');
  s.mana={W:0,U:0,B:0,R:1,G:0};
  s.manaStamp=s.turn;
  assert.throws(()=>play(s,'spell-0','p0'),/target/);
  s.mana={W:0,U:0,B:0,R:0,G:0};
  assert.equal(commands(s).find(m=>m.id==='attack').disabled,false);
  assert.equal(commands(s).find(m=>m.id==='spell-0').disabled,true);
  assert.equal(commands(s).find(m=>m.id==='signature').disabled,true);
  s.mana.R=1;
  const formerly=unit(s,'e0').hp;
  s=play(s,'spell-0','e0');
  assert(unit(s,'e0').hp<formerly);
  assert.equal(unit(s,'p2').cd['spell-0']||0,0);
  s=force(createBattle(options()),'p2');
  s.mana={W:0,U:0,B:0,R:3,G:0};
  s.manaStamp=s.turn;
  assert.equal(commands(s).find(m=>m.id==='signature').disabled,false);
});

test('element weaknesses and resistances belong to individual enemies',()=>{
  const s=force(createBattle(options()),'p1');
  const weak=play(s,'attack','e0');
  assert(weak.events.some(e=>e.kind==='hit'&&e.tag==='Weakness'));
  const rhea=force(s,'p2');
  const resist=play(rhea,'spell-2','e0');
  assert(resist.events.some(e=>e.kind==='hit'&&e.tag==='Resist'));
  const steel=play(force(s,'p0'),'attack','e2');
  assert(steel.events.some(e=>e.kind==='hit'&&e.tag==='Resist'));
});

test('Defend shields the most vulnerable ally and Shelter cleanses harmful status',()=>{
  let s=force(createBattle(options()),'p0');
  unit(s,'p1').hp=30;
  s=play(s,'defend');
  assert.equal(unit(s,'p0').status.guard.value,.5);
  assert.equal(unit(s,'p1').status.shield.value,32);
  s=force(s,'p0');
  unit(s,'p1').status.poison={value:12,left:2,stamp:s.turn};
  unit(s,'p1').status.slow={value:.28,left:2,stamp:s.turn};
  s=play(s,'spell-1','p1');
  assert.equal(unit(s,'p1').status.poison,undefined);
  assert.equal(unit(s,'p1').status.slow,undefined);
  assert.equal(unit(s,'p1').status.shield.value,48);
});

test('a charged boss attack can be interrupted and the boss changes phase with reinforcements',()=>{
  let s=force(createBattle(options('wyrm-at-the-gate')),'e0');
  s=action(s,{type:'auto'});
  assert.equal(unit(s,'e0').charging,true);
  assert(s.events.some(e=>e.kind==='charge'&&e.ability==='Riftfall'));
  s=play(force(s,'p1'),'spell-0','e0');
  assert.equal(unit(s,'e0').charging,false);
  assert(s.events.some(e=>e.kind==='interrupt'&&e.who==='e0'));
  s=force(s,'p2');
  unit(s,'e0').hp=500;
  s=play(s,'spell-0','e0');
  assert.equal(unit(s,'e0').rage,true);
  assert(s.events.some(e=>e.kind==='phase'));
  assert.equal(s.events.filter(e=>e.kind==='summon').length,2);
  s=action(force(s,'e0'),{type:'auto'});
  assert(s.events.some(e=>e.kind==='charge'&&e.ability==='Fracture the Gate'));
  s=action(force(s,'e0'),{type:'auto'});
  assert(s.events.some(e=>e.kind==='action'&&e.ability==='Fracture the Gate'));
  assert(s.events.filter(e=>e.kind==='hit').length>2);
});

test('poison punishes shielded enemies, power changes damage and accelerated turns change order',()=>{
  let s=force(createBattle(options('lantern-crossing',['nyxara','sahir','rhea','senn'])),'p0');
  s=play(s,'spell-0','e2');
  assert(unit(s,'e2').status.poison.value>19);
  s=force(s,'p0');
  unit(s,'e2').status.shield={value:100,left:2,stamp:s.turn};
  const poisoned=play(s,'spell-1','e2');
  assert(poisoned.events.some(e=>e.kind==='breakShield'));
  delete unit(s,'e2').status.poison;
  const clear=play(s,'spell-1','e2');
  assert(unit(poisoned,'e2').hp<unit(clear,'e2').hp);
  s=force(createBattle(options('lantern-crossing',['nyxara','sahir','rhea','senn'])),'p1');
  unit(s,'p3').next=s.now+14;
  const hastened=play(s,'spell-0','p3');
  assert(unit(hastened,'p3').next<unit(s,'p3').next);
  assert(unit(hastened,'p3').status.haste);
  assert(unit(hastened,'p3').status.shield);
});

test('revival and temporary companions use the same timeline and enemy action path',()=>{
  let s=force(createBattle(options('lantern-crossing',['mara','aurel','rhea','senn'])),'p0');
  unit(s,'p0').acted=2;unit(s,'p1').hp=0;
  s.mana={W:0,U:0,B:3,R:0,G:0};s.manaStamp=s.turn;
  s=play(s,'signature','p1');
  assert(unit(s,'p1').hp>0);
  assert(s.events.some(e=>e.kind==='revive'));
  s=force(s,'p3');unit(s,'p3').acted=2;
  s.mana={...s.mana,G:3};s.manaStamp=s.turn;
  s=play(s,'signature');
  const companion=byKind(s,'thornling');
  assert.equal(companion.temporary,true);
  s=action(force(s,companion.id),{type:'auto'});
  assert(s.events.some(e=>e.kind==='action'&&e.who===companion.id));
});

function bestAction(s){
  const u=unit(s,s.active);
  if(!u.hero)return {type:'auto'};
  const moves=commands(s).filter(m=>!m.disabled);
  const charged=s.units.find(v=>v.charging&&v.hp);
  const weakest=s.units.filter(v=>v.side==='party'&&v.hp).sort((a,b)=>a.hp/a.stats.hp-b.hp/b.stats.hp)[0];
  let move,target;
  if(charged){
    move=moves.find(m=>m.ability.effects.some(e=>e.op==='interrupt'));
    if(move)target=charged.id;
  }
  if(!move&&weakest.hp/weakest.stats.hp<.57){
    move=moves.find(m=>m.ability.effects.some(e=>e.op==='heal'));
    if(move)target=weakest.id;
  }
  if(!move){
    const enemy=s.units.filter(v=>v.side==='enemy'&&v.hp).sort((a,b)=>a.hp-b.hp)[0];
    target=enemy.id;
    move=moves.filter(m=>['enemy','allEnemies'].includes(m.ability.target)).sort((a,b)=>{
      const value=m=>(m.ability.effects.find(e=>e.op==='damage')?.power||0)+(m.ability.target==='allEnemies'&&s.units.filter(v=>v.side==='enemy'&&v.hp).length>1?25:0);
      return value(b)-value(a);
    })[0];
  }
  return {type:'command',id:move?.id||'defend',target};
}
function fight(setup){
  let s=createBattle(setup);
  const tape=[];
  while(!s.result){const move=bestAction(s);tape.push(move);s=action(s,move);}
  assert.deepEqual(replay(setup,tape),s);
  return s;
}

test('three seeded campaigns reach victory with the earned XP curve, replays and exact-once rewards',()=>{
  for(const seed of [14,887,76592]){
    let save=fresh(seed);
    const story=CAMPAIGN.filter(stage=>stage.chapter==='dominaria');
    for(const [index,stage] of story.entries()){
      const state=fight({...options(stage.id,STARTERS,seed+index),party:battleParty(save)});
      assert.equal(state.result,'victory',stage.id);
      const receipt='battle-'+index;
      const result=victory(save,state,receipt);
      assert(result.reward.seals>=stage.seals);
      save=result.s;
      assert.equal(victory(save,state,receipt).reward,null);
      assert.deepEqual(decode(JSON.stringify(save)),save);
    }
    assert.equal(save.victories.length,5);
    assert(save.achievements.includes('closed'));
  }
});

test('single and ten pulls, equipped formation, upgrades, pity and duplicate echoes persist',()=>{
  const seed=fresh(21);
  seed.seals=15;seed.echoes=180;seed.pity=9;
  const one=summon(seed,1);
  assert.equal(one.pulls[0].guaranteed,true);
  assert.equal(one.pulls[0].duplicate,false);
  const ten=summon(one.s,10);
  assert.equal(ten.s.seals,4+ten.s.achievements.reduce((sum,id)=>sum+(id==='company'?3:id==='full'?6:0),0));
  assert.equal(ten.s.history.length,11);
  assert.equal(ten.s.lastPull.length,10);
  const id=one.pulls[0].hero;
  const equipped=saveParty(ten.s,[id,...STARTERS.slice(0,3)]);
  const grown=upgrade(upgrade(equipped,id,'level'),id,'ability');
  assert.equal(grown.owned[id].xp,82);
  assert.equal(grown.owned[id].upgrade,1);
  assert.throws(()=>saveParty(grown,[id,id,STARTERS[0],STARTERS[1]]),/different/);
  const stillMissing=Object.keys(HEROES).find(key=>!grown.owned[key]);
  if(stillMissing)assert(acquire(grown,stillMissing).owned[stillMissing]);
  assert.deepEqual(decode(JSON.stringify(grown)),grown);
});

test('base rarity probabilities match observed seeded draws within two points',()=>{
  let save=fresh(1244);
  save.seals=6000;
  for(const id of Object.keys(HEROES))save.owned[id]={...(save.owned[id]||{xp:0,upgrade:0}),awaken:5};
  assert.equal(Object.keys(HEROES).reduce((n,id)=>n+chance(id).hero,0),100);
  const count={};
  for(let i=0;i<600;i++){
    const result=summon(save,10);
    for(const pull of result.pulls){
      const rarity=HEROES[pull.hero].rarity;
      count[rarity]=(count[rarity]||0)+1;
      assert(pull.duplicate&&pull.echoes>0&&!pull.guaranteed);
    }
    save=result.s;
  }
  for(const tier of RARITY)assert(Math.abs(count[tier.name]/60-tier.weight)<2,tier.name);
  assert.equal(save.seals,9);
  assert.equal(save.history.length,80);
});

test('storage commits results before reveal and a failed write leaves the previous receipt and currency',async()=>{
  const legacy=JSON.stringify({version:3,cleared:['stage-1','stage-2'],wins:2,shards:20,packs:3,inventory:{shock:1},settings:{motion:false},rng:4});
  const mock=new Map([[SAVE_KEY,legacy]]);
  let blocked=false;
  const storage={getItem:key=>mock.get(key)??null,setItem:(key,value)=>{if(blocked)throw new Error('Quota');mock.set(key,value);}};
  const repo=store(storage);
  const initial=repo.open();
  assert.equal(initial.seals,3);
  assert.equal(initial.echoes,20);
  assert.equal(initial.legacy.shards,20);
  assert.equal(initial.legacy.packs,3);
  assert.equal(initial.wins,2);
  assert.equal(repo.archive(),legacy);
  await repo.transact(s=>summon(s,1));
  assert.equal(store(storage).open().lastPull.length,1);
  const backup=mock.get(SAVE_KEY);
  blocked=true;
  await assert.rejects(repo.transact(s=>summon(s,1)),/Quota/);
  assert.equal(mock.get(SAVE_KEY),backup);
  const corrupt=JSON.parse(backup);
  corrupt.pity=10;
  assert.throws(()=>decode(JSON.stringify(corrupt)),/balances/);
  assert.equal(repo.archive(),legacy);
});
