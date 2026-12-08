import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, COLLECTIBLE, LAND, STARTERS } from '../src/cards.mjs';
import { MODELS } from '../src/arena.mjs';
import { act, attackOptions, available, canBlock, createMatch, legalTargets, payment, replay, stats, validateDeck } from '../src/rules.mjs';
import { decide, simulate } from '../src/ai.mjs';
import { ACHIEVEMENTS, ENCOUNTERS, fresh, decodeSave, importDeck, openPack, reward, craft } from '../src/progression.mjs';

const setup = {decks:[STARTERS[0].cards,STARTERS[3].cards],seed:28832};
const initial = () => createMatch(setup);
const action = (s,type,details={}) => act(s,{type,player:s.priority,...details});
const passes = s => action(action(s,'pass'),'pass');
const object = (id,card,owner=0) => ({id,card,owner});
const placed = (id,card,controller=0,props={}) => ({
  ...object(id,card,controller),controller,entered:0,tapped:false,damage:0,deathMark:false,
  counters:0,powerMod:0,toughnessMod:0,words:[],attached:null,...props,
});
function main() {
  return {...initial(),phase:'main1',choice:null,turn:3};
}
function combat(a,b) {
  const s = main();
  s.phase='combat';
  s.combat={attackers:[],blocks:{},strikes:[]};
  s.players[0].field=a;s.players[1].field=b;
  return s;
}

test('84 collectible definitions, 25 model designs, and five legal unrestricted starters', () => {
  const inventory=fresh().inventory;
  assert.equal(COLLECTIBLE.length,84);
  assert.equal(MODELS.length,25);
  assert.equal(new Set(COLLECTIBLE.filter(c=>c.type==='Creature').map(c=>c.model)).size,25);
  for (const deck of STARTERS) assert.equal(validateDeck(deck.cards,inventory),'');
  assert.equal(validateDeck([...Array(37).fill(LAND.G),...Array(3).fill(LAND.W)],inventory),'');
  assert.match(validateDeck(Array(40).fill('sparkline')),/copy limit/);
  assert.match(validateDeck(Array(40).fill('constructor')),/unknown/);
  assert.match(validateDeck(STARTERS[0].cards.slice(1)),/exactly 40/);
  assert.match(validateDeck([...Array(39).fill(LAND.W),'hearthguard-recruit'],{}),/do not own/);
});
test('London mulligan declares in starting-player order, draws seven, and bottoms in chosen order', () => {
  let s=initial();
  assert.deepEqual(s.players.map(p=>[p.hand.length,p.life]),[[7,20],[7,20]]);
  const ids=s.players[0].hand.map(p=>p.id);
  s=action(s,'mulligan');
  assert.equal(s.priority,1);
  assert.deepEqual(s.players[0].hand.map(p=>p.id),ids);
  s=action(s,'keep');
  assert.equal(s.choice,'bottom');assert.equal(s.players[0].hand.length,7);
  const first=s.players[0].hand[0];
  assert.throws(()=>action(s,'bottom',{ids:[]}),/Choose cards/);
  s=action(s,'bottom',{ids:[first.id]});
  assert.equal(s.players[0].library.at(-1).id,first.id);
  s=action(s,'mulligan');
  const second=s.players[0].hand.slice(0,2).reverse().map(p=>p.id);
  s=action(s,'bottom',{ids:second});
  assert.deepEqual(s.players[0].library.slice(-2).map(p=>p.id),second);
  s=action(s,'keep');
  assert.equal(s.phase,'upkeep');
  assert.equal(passes(s).players[0].hand.length,5,'Starting player skips first draw');
});
test('only one land per turn, mana clears between steps, and true colorless is distinct', () => {
  let s=main();
  s.players[0].hand=[object('land-a',LAND.W),object('land-b',LAND.C)];
  s=action(s,'land',{id:'land-a'});
  assert.throws(()=>action(s,'land',{id:'land-b'}),/unavailable/);
  s=action(s,'mana',{id:'land-a'});
  assert.equal(s.players[0].mana.W,1);
  assert.equal(passes(s).players[0].mana.W,0);
  assert.equal(payment({W:3,U:0,B:0,R:0,G:0,C:0},'2C'),null);
  assert.equal(payment({W:2,U:0,B:0,R:0,G:0,C:1},'2C').C,0);
  assert.equal(payment({W:0,U:0,B:0,R:0,G:0,C:3},'2').C,1);
  const mixed={W:1,U:1,B:0,R:0,G:0,C:1};
  assert.deepEqual(payment(mixed,'1C',{U:1}),{W:1,U:0,B:0,R:0,G:0,C:0});
  assert.equal(payment(mixed,'1C',{C:1}),null);
});
test('instant response counters a spell using LIFO and returns priority to the active player', () => {
  let s=main();
  s.players[0].mana.R=1;s.players[1].mana.U=2;
  s.players[0].hand=[object('bolt','sparkline')];
  s.players[1].hand=[object('seal','seal-the-rift',1)];
  s=action(s,'cast',{id:'bolt',target:'player-1',auto:false});
  assert.equal(s.priority,0);
  assert.throws(()=>act(s,{type:'pass',player:1}),/priority/);
  s=action(s,'pass');
  s=action(s,'cast',{id:'seal',target:'bolt',auto:false});
  assert.equal(s.stack.length,2);
  s=passes(s);
  assert.equal(s.priority,0);assert.equal(s.stack.length,0);
  assert.equal(s.players[1].life,20);
  assert.equal(s.players[0].grave[0].card,'sparkline');
  assert.equal(s.players[1].grave[0].card,'seal-the-rift');
});
test('enter triggers and activated abilities resolve in independent priority windows', () => {
  let s=main();
  s.players[0].hand=[object('savant','riptide-savant')];
  s.players[0].field=[placed('archive','flood-archive')];
  s.players[0].mana.U=2;s.players[0].mana.C=2;
  s=action(s,'cast',{id:'savant'});
  s=passes(s);
  assert.equal(s.players[0].field.at(-1).card,'riptide-savant');
  assert.equal(s.stack[0].kind,'trigger');
  assert.equal(legalTargets(s,0,'spell').length,0);
  s=passes(s);
  assert.equal(s.players[0].hand.length,1);
  s=action(s,'ability',{id:'archive'});
  assert.equal(s.stack[0].kind,'ability');
  s=passes(s);
  assert.equal(s.players[0].hand.length,2);
  assert.equal(s.players[0].field[0].tapped,true);
});
test('hexproof gained in response prevents a targeted spell from resolving', () => {
  let s=main();
  s.players[1].field=[placed('defender','pilgrim-of-the-rill',1)];
  s.players[1].hand=[object('veil','vanishing-act',1)];
  s.players[0].hand=[object('exile','dawn-verdict')];
  s.players[0].mana.W=4;s.players[1].mana.U=2;
  s=action(s,'cast',{id:'exile',target:'defender'});
  s=action(s,'pass');s=action(s,'cast',{id:'veil',target:'defender'});
  s=passes(s);
  assert.deepEqual(legalTargets(s,0,'enemy'),[]);
  s=passes(s);
  assert.equal(s.players[1].field.length,1);
  assert.equal(s.players[1].exile.length,0);
});
test('sickness, haste, vigilance, reach, menace, first and double strike', () => {
  let s=combat(
    [placed('duelist','bramblebrand-duelist'),placed('vigil','bridgeway-marshal'),placed('haste','coalroad-courier',0,{entered:3}),placed('slow','hearthguard-recruit',0,{entered:3})],
    [placed('blocker','hearthguard-recruit',1),placed('reach','coral-gatekeeper',1)],
  );
  assert.deepEqual(attackOptions(s,0).map(p=>p.id),['duelist','vigil','haste']);
  assert(!canBlock(s,s.players[1].field[0],placed('wing','lantern-aerie')));
  assert(canBlock(s,s.players[1].field[1],placed('wing','lantern-aerie')));
  s=passes(s);s=action(s,'attack',{ids:['duelist','vigil']});
  assert.equal(s.players[0].field[1].tapped,false);
  s=passes(s);s=action(s,'block',{pairs:[['blocker','duelist']]});
  s=passes(s);assert.equal(s.phase,'firstDamage');
  assert.equal(s.players[1].field.some(p=>p.id==='blocker'),false);
  s=passes(s);assert.equal(s.players[1].life,17,'A blocked double striker cannot hit a player without trample');
  s=combat([placed('menace','sepulcher-stalker')],[placed('b1','hearthguard-recruit',1),placed('b2','hearthguard-recruit',1)]);
  s=passes(s);s=action(s,'attack',{ids:['menace']});s=passes(s);
  assert.throws(()=>action(s,'block',{pairs:[['b1','menace']]}),/Menace/);
  assert.equal(action(s,'block',{pairs:[['b1','menace'],['b2','menace']]}).choice,null);
});
test('trample, lethal combat damage, lifelink, and deathtouch apply with state-based actions', () => {
  let s=combat([placed('charge','briarhide-charger',0,{words:['lifelink','deathtouch']})],
    [placed('wall','canopy-bowyer',1)]);
  s=passes(s);s=action(s,'attack',{ids:['charge']});s=passes(s);s=action(s,'block',{pairs:[['wall','charge']]});
  s=passes(s);
  assert.equal(s.players[0].life,24);
  assert.equal(s.players[1].life,17);
  assert.equal(s.players[1].grave[0].card,'canopy-bowyer');
  assert.equal(s.players[0].field[0].damage,2);
});
test('defender cannot attack, flash casts at instant speed, and indestructible survives damage and destroy', () => {
  let s=combat([placed('wall','gatehold-bastion'),placed('rev','unbroken-revenant')],[]);
  assert.deepEqual(attackOptions(s,0).map(p=>p.id),['rev'],'702.3b defender cannot attack');
  // 702.8a flash: castable with priority on the opponent's turn.
  s=main();s.active=1;s.priority=0;s.phase='combat';
  s.players[0].hand=[object('ambush','thicketstalk-ambusher')];s.players[0].mana.G=3;
  assert(available(s,0).some(a=>a.id==='ambush'&&a.type==='cast'));
  s.players[0].hand=[object('elf','canopy-bowyer')];
  assert(!available(s,0).some(a=>a.id==='elf'),'Creatures without flash wait for a main phase');
  // 702.12b indestructible: lethal damage and destroy effects do not destroy it; 0 toughness still does.
  s=main();
  s.players[1].field=[placed('rev','unbroken-revenant',1)];
  s.players[0].hand=[object('crater','crater-bloom'),object('doom','dust-to-dust')];
  s.players[0].mana.R=3;s.players[0].mana.B=3;
  s=action(s,'cast',{id:'crater',target:'rev'});s=passes(s);
  assert.equal(s.players[1].field[0].damage,4);assert.equal(s.players[1].field.length,1);
  s=action(s,'cast',{id:'doom',target:'rev'});s=passes(s);
  assert.equal(s.players[1].field.length,1);
  s.players[0].hand=[object('wither','hunger-beyond')];s.players[0].mana.B=3;s.players[0].mana.C=0;
  s=action(s,'cast',{id:'wither',target:'rev'});s=passes(s);
  assert.equal(s.players[1].field.length,0,'704.5f applies to indestructible creatures');
});
test('protection from black stops black targeting, blocking and damage', () => {
  let s=main();
  s.players[1].field=[placed('pal','dawnward-paladin',1)];
  assert.deepEqual(legalTargets(s,0,'creature',['B']),[]);
  assert.deepEqual(legalTargets(s,0,'creature',['R']),['pal']);
  s.players[0].hand=[object('cut','cut-the-thread'),object('spark','sparkline')];s.players[0].mana.B=2;
  assert(!available(s,0).some(a=>a.id==='cut'),'No legal black-spell target');
  s=combat([placed('pal','dawnward-paladin')],[placed('rat','fenrat-sneak',1),placed('fox','cinderjaw-fox',1)]);
  assert(!canBlock(s,s.players[1].field[0],s.players[0].field[0]),'702.16e black creatures cannot block it');
  assert(canBlock(s,s.players[1].field[1],s.players[0].field[0]));
  s=combat([placed('rat','fenrat-sneak')],[placed('pal','dawnward-paladin',1)]);
  s=passes(s);s=action(s,'attack',{ids:['rat']});s=passes(s);s=action(s,'block',{pairs:[['pal','rat']]});s=passes(s);
  assert.equal(s.players[1].field.length,1,'Damage from a black deathtouch source is prevented');
  assert.equal(s.players[0].field.length,0);
});
test('ward counters an opposing spell unless its controller pays, and the legend rule keeps one copy', () => {
  let s=main();
  s.players[1].field=[placed('drake','veilward-drake',1)];
  s.players[0].hand=[object('push','undertow')];s.players[0].mana.U=1;
  s=action(s,'cast',{id:'push',target:'drake',auto:false});
  assert.equal(s.stack.at(-1).effect.op,'ward');
  s=passes(s);
  assert.equal(s.stack.length,0,'Unpaid ward counters the spell');
  assert.equal(s.players[1].field.length,1);
  assert.equal(s.players[0].grave[0].card,'undertow');
  s=main();
  s.players[1].field=[placed('drake','veilward-drake',1)];
  s.players[0].hand=[object('push','undertow')];
  s.players[0].field=[0,1,2].map(i=>placed('l'+i,'land-u'));
  s=action(s,'cast',{id:'push',target:'drake'});
  s=passes(s);
  assert.equal(s.stack.length,1,'Ward is paid automatically from remaining sources');
  assert(s.players[0].field.every(p=>p.tapped));
  s=passes(s);
  assert.equal(s.players[1].field.length,0);
  s=main();
  s.players[0].field=[placed('a1','aurel-first-lantern')];
  s.players[0].hand=[object('a2','aurel-first-lantern')];s.players[0].mana.W=5;
  s=action(s,'cast',{id:'a2'});s=passes(s);
  assert.deepEqual(s.players[0].field.map(p=>p.id).length,1,'704.5j legend rule');
  assert.equal(s.players[0].grave.at(-1).card,'aurel-first-lantern');
});
test('equipment and counters modify permanent stats without changing printed values', () => {
  let s=main();
  const c=placed('fighter','pilgrim-of-the-rill');
  s.players[0].field=[c,placed('blade','wayfarer-blade')];
  s.players[0].mana.W=4;
  s=action(s,'equip',{id:'blade',target:'fighter'});
  s=passes(s);
  assert.deepEqual(stats(s,s.players[0].field[0]),[4,2]);
  s.players[0].hand=[object('boon','firstlight-boon')];
  s=passes(action(s,'cast',{id:'boon',target:'fighter'}));
  assert.deepEqual(stats(s,s.players[0].field[0]),[6,4]);
  assert.equal(CARDS['pilgrim-of-the-rill'].power,2);
});
test('tokens, sacrifice costs, grave triggers, and revival use the same reducer', () => {
  let s=main();
  s.players[0].field=[placed('collector','twilight-collector')];
  s.players[0].hand=[object('offering','last-offering'),object('return','dusk-vow'),object('standard','raise-the-standard')];
  s.players[0].mana.B=5;s.players[0].mana.W=3;s.players[0].mana.C=3;
  s=action(s,'cast',{id:'offering',sacrifice:'collector'});
  assert.equal(s.stack.at(-1).kind,'trigger');
  s=passes(s);assert.equal(s.players[1].life,18);
  s=passes(s);
  s=passes(action(s,'cast',{id:'return',target:s.players[0].grave.find(p=>p.card==='twilight-collector').id}));
  s=passes(action(s,'cast',{id:'standard'}));
  assert.equal(s.players[0].field.filter(p=>p.card==='token-recruit').length,2);
  assert.equal(s.players[0].field.some(p=>p.card==='twilight-collector'),true);
});
test('lethal life and empty-library draws end the match', () => {
  let s=main();
  s.players[1].life=2;s.players[0].mana.R=1;s.players[0].hand=[object('line','sparkline')];
  s=passes(action(s,'cast',{id:'line',target:'player-1'}));
  assert.equal(s.finished,true);assert.equal(s.winner,0);
  s=main();s.phase='upkeep';s.players[0].library=[];
  s=passes(s);assert.equal(s.winner,1);
});
test('save migration, validated imports, deterministic pack slots and duplicate shards', () => {
  const base=fresh(456);
  const v1={...base,version:1,cleared:[ENCOUNTERS[0].id]};
  delete v1.achievements;
  assert.deepEqual(decodeSave(JSON.stringify(v1)).achievements,[ACHIEVEMENTS[0].id]);
  assert.throws(()=>decodeSave(JSON.stringify({...base,version:98})),/Unknown save/);
  assert.throws(()=>decodeSave(JSON.stringify({...base,inventory:{constructor:2}})),/owned card/);
  assert.deepEqual(importDeck(JSON.stringify(STARTERS[0].cards),base.inventory),STARTERS[0].cards);
  const saturated={...base,inventory:Object.fromEntries(COLLECTIBLE.filter(c=>!c.basic).map(c=>[c.id,4]))};
  const a=openPack(saturated);
  assert.deepEqual(a,openPack(saturated));
  assert.deepEqual(a.pulls.slice(0,4).map(p=>CARDS[p.id].rarity),['Common','Common','Common','Uncommon']);
  assert(a.pulls.every(p=>p.shards>0));
  assert.equal(a.save.packs,0);
  const rareCounts={Rare:0,'Mythic Rare':0};
  let s={...saturated,packs:8000};
  while(s.packs){
    const opened=openPack(s);s=opened.save;
    rareCounts[CARDS[opened.pulls[4].id].rarity]++;
  }
  assert(Math.abs(rareCounts['Mythic Rare']/8000-.125)<.015);
  assert.equal(craft({...base,shards:40},'archive-gate').inventory['archive-gate'],2);
  assert.equal(reward(base,ENCOUNTERS[0]).packs,2);
  assert.throws(()=>reward(base,ENCOUNTERS[2]),/locked/);
});
test('60 deterministic AI duels across every encounter and replay parity through public actions',()=>{
  const wins=[0,0,0];
  for (const [index,e] of ENCOUNTERS.entries()) for(let j=0;j<3;j++){
    const run={...setup,first:j%2,seed:28832+index*17+j,decks:[STARTERS[(index+j)%5].cards,e.deck]};
    const initial=createMatch(run);
    const {state,actions}=simulate(initial,[e.priorities,e.priorities]);
    assert(state.finished);
    assert.doesNotMatch(state.log.at(-1).message,/limit/);
    wins[state.winner??2]++;
    if(j===0)assert.deepEqual(replay(run,JSON.parse(JSON.stringify(actions))),state);
    assert(available(state,0).length===0);
    assert.deepEqual(decide(initial),actions[0]);
  }
  assert(wins[0]>0&&wins[1]>0);
});
