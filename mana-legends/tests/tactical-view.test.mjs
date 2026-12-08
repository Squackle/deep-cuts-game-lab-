import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { CARDS, COLLECTIBLE, STARTERS } from '../src/cards.mjs';
import { arenaCamera, arenaFormation } from '../src/arena.mjs';
import { illustration } from '../src/card-art.mjs';
import { eventText, handAction } from '../src/battle-view.mjs';
import { available, createMatch, manaForecast } from '../src/rules.mjs';

test('camera keeps both full formations separated and inside the viewport',()=>{
  const match={
    players:[0,1].map(owner=>({field:Array.from({length:7},(_,i)=>({
      id:owner+'-'+i,card:owner?'cinderjaw-fox':'hearthguard-recruit',
    }))})),
    combat:{attackers:['1-0','1-1','1-2','1-3','1-4'],blocks:{'1-2':['0-1']}},
    choice:'block',
  };
  const actors=arenaFormation(match,new Map([['0-0','1-1']]));
  assert.equal(actors.length,14,'Five front and up to six back-row models per side');
  assert.equal(actors.filter(p=>p.row===1).length,4);
  assert.equal(actors.find(p=>p.object.id==='0-0').defending,true);
  assert.equal(actors.find(p=>p.object.id==='1-0').advancing,true);
  for(const [width,height] of [[1100,425],[360,263]]) {
    const project=arenaCamera(width,height);
    const row=side=>actors.filter(p=>p.side===side).map(p=>project(p.x,0,p.z));
    assert(Math.max(...row(1).map(([,y])=>y))<Math.min(...row(0).map(([,y])=>y)),'Projected rows stay separate');
    // The Canvas 2D fallback camera frames the front rows; back rows may sit at the edges.
    assert(actors.filter(p=>!p.row).every(p=>{
      const [x,y]=project(p.x,0,p.z);
      return x>width*.07&&x<width*.93&&y>0&&y+30<height;
    }));
  }
});
test('hand explanations distinguish floating mana, ready sources, and color shortages',()=>{
  const match=createMatch({decks:[STARTERS[0].cards,STARTERS[3].cards],seed:10});
  match.choice=null;
  match.phase='main1';
  match.players[0].hand=[{card:'hearthguard-recruit',id:'recruit'},{card:'pilgrim-of-the-rill',id:'pilgrim'}];
  match.players[0].field=[{card:'land-w',id:'source',tapped:false}];
  const [recruit,pilgrim]=match.players[0].hand;
  const potential=manaForecast(match,0);
  const ready=available(match,0).find(action=>action.id==='recruit');
  assert.equal(potential.W,1);
  assert.equal(handAction(match,recruit,{action:ready,human:true,autoPay:true,potential}).label,'Cast spell');
  assert.match(handAction(match,recruit,{action:ready,human:true,autoPay:false,potential}).reason,/Needs 1 more white mana.*Tap/);
  assert.match(handAction(match,pilgrim,{human:true,autoPay:true,potential}).reason,/Needs 1 more mana of any type/);
  assert.equal(eventText({message:'You takes 1 damage.'}),'You take 1 damage.');
});
test('every collectible references local art and the visible Dawn starters have distinct illustrations',()=>{
  assert(COLLECTIBLE.every(card=>existsSync(new URL(illustration(card)))));
  const starters=['land-w','hearthguard-recruit','lantern-aerie','pilgrim-of-the-rill','sanctuary-lantern','stand-the-line'];
  assert.equal(new Set(starters.map(id=>illustration(CARDS[id]))).size,starters.length);
});
