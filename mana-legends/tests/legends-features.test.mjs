import test from 'node:test';
import assert from 'node:assert/strict';
import { HEROES, SYNERGIES } from '../rpg/data.mjs';
import { action, createBattle, loyaltyPhase, reactions } from '../rpg/combat.mjs';
import { PUBLISHED_ODDS, fresh, saveParty, summon } from '../rpg/save.mjs';
import { HOUR_MS, idleDue, rollDay } from '../rpg/daily.mjs';
import { takeIdle } from '../rpg/save.mjs';
import { prose } from '../rpg/log.mjs';
import { arenaFight, createDefenseBook, ghostTeams } from '../rpg/arena.mjs';
import { simulate } from '../rpg/ai.mjs';

const party=ids=>ids.map(id=>({id,level:1,upgrade:0,awaken:0}));
const starters=['aurel','iven','rhea','senn'];
const unit=(s,kind)=>s.units.find(entry=>entry.kind===kind);
function force(s,kind){
  const next=structuredClone(s);
  const actor=unit(next,kind);
  next.active=actor.id;
  actor.next=next.now;
  next.window=actor.side==='enemy'?'reaction':null;
  return next;
}

test('two- and three-color teams unlock guild and shard bonuses',()=>{
  const azorius=createBattle({stageId:'lantern-crossing',seed:4,commander:'sahir',party:party(['sahir','aurel','iven','darian'])});
  assert.equal(azorius.synergy.name,'Azorius');
  assert.equal(azorius.synergy.kind,'guild');
  assert.equal(unit(azorius,'sahir').stats.resist,HEROES.sahir.stats.resist+4+6);
  const open=createBattle({stageId:'lantern-crossing',seed:4,party:party(starters)});
  assert.equal(open.synergy,null);
  assert.deepEqual(open.colors,[...'WURG']);
  const jund=createBattle({stageId:'lantern-crossing',seed:4,party:party(['nyxara','mara','rhea','senn'])});
  assert.equal(jund.synergy.name,'Jund');
  assert.equal(jund.synergy.kind,'shard');
  assert.equal(SYNERGIES.filter(entry=>entry.kind==='guild').length,10);
  assert.equal(SYNERGIES.filter(entry=>entry.kind==='shard').length,5);
});

test('the commander color identity limits the party and grants an aura',()=>{
  const save=fresh(8);
  save.owned.sahir={xp:0,upgrade:0,awaken:0};
  save.owned.darian={xp:0,upgrade:0,awaken:0};
  const legal=saveParty(save,['sahir','aurel','iven','darian'],'sahir');
  assert.equal(legal.commander,'sahir');
  assert.throws(()=>saveParty(save,['sahir','aurel','iven','rhea'],'sahir'),/identity/);
  const led=createBattle({stageId:'lantern-crossing',seed:2,commander:'sahir',party:party(['sahir','aurel','iven','darian'])});
  assert.equal(unit(led,'aurel').stats.resist,HEROES.aurel.stats.resist+4+6);
});

test('each allied turn adds mana for the team colors and spells spend it',()=>{
  let s=force(createBattle({stageId:'lantern-crossing',seed:5,party:party(starters)}),'rhea');
  s.mana={W:0,U:0,B:0,R:0,G:0};
  s.manaStamp=s.turn-1;
  s=action(s,{type:'command',id:'attack',target:'e0'});
  assert(s.events.some(event=>event.kind==='draw'));
  assert(unit(s,'rhea').deck.length<5);
  assert.equal(unit(s,'rhea').hand[0].kind,'instant');
});

test('counter and fog reactions resolve on the enemy turn',()=>{
  let s=force(createBattle({stageId:'the-storm-choir',seed:6,party:party(starters)}),'conductor');
  s.intent={id:'charge',ability:{name:'Tempest Call',element:'storm',target:'allEnemies',effects:[{op:'charge'}],description:'',cost:{}},ids:[]};
  s.mana.U=2;
  const iven=unit(s,'iven');
  assert.equal(iven.hand[0].name,'Dismiss');
  assert(reactions(s).some(move=>move.ability.name==='Dismiss'&&!move.disabled));
  s=action(s,{type:'react',unit:iven.id,id:'card-0'});
  assert(s.events.some(event=>event.kind==='countered'||event.kind==='fizzle'));
  assert.equal(unit(s,'conductor').charging,false);
  let fog=force(createBattle({stageId:'lantern-crossing',seed:6,party:party(starters)}),'skulk');
  fog.intent={id:'attack',ability:HEROES.aurel.basic,ids:[unit(fog,'aurel').id]};
  fog.mana.G=2;
  const before=unit(fog,'aurel').hp;
  fog=action(fog,{type:'react',unit:unit(fog,'senn').id,id:'card-0'});
  assert(fog.events.some(event=>event.kind==='fog'));
  assert.equal(unit(fog,'aurel').hp,before);
});

test('duplicates awaken a hero until the cap, then become echoes',()=>{
  let save=fresh(3);
  save.seals=2;
  for(const id of Object.keys(HEROES))save.owned[id]={xp:0,upgrade:0,awaken:0};
  const first=summon(save,1);
  assert.equal(first.pulls[0].duplicate,true);
  assert.equal(first.pulls[0].awaken,true);
  assert.equal(first.pulls[0].echoes,0);
  assert.equal(first.s.owned[first.pulls[0].hero].awaken,1);
  for(const hero of Object.values(first.s.owned))hero.awaken=5;
  first.s.seals=1;
  const capped=summon(first.s,1);
  assert.equal(capped.pulls[0].awaken,false);
  assert(capped.pulls[0].echoes>0);
  assert.equal(PUBLISHED_ODDS.reduce((sum,tier)=>sum+tier.weight,0),100);
});

test('planeswalker loyalty phases and the transforming parish boss change the fight',()=>{
  assert.equal(loyaltyPhase(6),'ultimate');
  assert.equal(loyaltyPhase(4),'duel');
  assert.equal(loyaltyPhase(1),'ascendant');
  let walker=force(createBattle({stageId:'seer-of-the-spark',seed:7,party:party(starters)}),'seerspark');
  walker.manaStamp=walker.turn;
  unit(walker,'seerspark').loyalty=6;
  walker=action(walker,{type:'pass'});
  assert.equal(unit(walker,'seerspark').loyalty,1);
  assert(walker.events.some(event=>event.kind==='loyalty'&&event.phase==='ultimate'));
  assert(prose(walker.events,walker.units).some(line=>/loyalty 1/.test(line)));
  let parish=force(createBattle({stageId:'parish-harvest',seed:7,party:party(starters)}),'parish');
  const horror=unit(parish,'parish');
  horror.hp=Math.floor(horror.stats.hp*.5);
  parish=action(parish,{type:'pass'});
  assert.equal(unit(parish,'parish').transformed,true);
  assert(parish.events.some(event=>event.ability==='The parish transforms'));
});

test('daily reset clears quests and idle rewards stop at eight hours',()=>{
  const save=fresh(9);
  save.day='2026-12-09';
  save.quests[0].progress=1;
  save.arenaUses=4;
  const same=rollDay(save,Date.parse('2026-12-09T12:00:00Z'));
  assert.equal(same.quests[0].progress,1);
  const next=rollDay(save,Date.parse('2026-12-10T00:00:00Z'));
  assert.equal(next.day,'2026-12-10');
  assert.equal(next.quests[0].progress,0);
  assert.equal(next.arenaUses,0);
  save.lastIdle=1_000;
  const due=idleDue(save,save.lastIdle+10*HOUR_MS);
  assert.equal(due.seals,8);
  assert.equal(due.capped,true);
  assert.equal(idleDue(save,save.lastIdle+2*HOUR_MS).seals,2);
  assert.equal(takeIdle(save,save.lastIdle+3*HOUR_MS).seals,3);
});

test('arena ghosts are seeded and a fight replays through the same reducer',()=>{
  const book=createDefenseBook();
  assert.equal(book.mode,'ghost');
  assert.match(book.needs,/KV/);
  const ghosts=ghostTeams(21);
  assert.equal(ghosts.length,5);
  assert.deepEqual(ghostTeams(21),ghosts);
  const fight=arenaFight(party(starters),ghosts[0],21);
  const again=simulate({stageId:'arena',seed:21,party:party(starters),rival:ghosts[0].party,training:true});
  assert.equal(fight.state.result,again.state.result);
  assert.equal(fight.tape.length,again.tape.length);
  assert(['victory','defeat'].includes(fight.state.result));
});
