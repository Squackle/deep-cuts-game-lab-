import {test} from "node:test";
import assert from "node:assert/strict";
import {createEngine,GUILDS,guildKey,BOND_PCT,BOND_MAX,vetRank,VET_PCT,stormBonus,STORM_MAX} from "../engine.mjs";
import {bondLines,vetLine,bondEffect} from "../tower-card.mjs";

const build=(g,pad,kind)=>assert.ok(g.command({type:"build",pad,kind}),kind+" on "+pad);

test("all ten two-color guilds have a name and one bonus",()=>{
 assert.equal(Object.keys(GUILDS).length,10);
 for(const [k,[name,stat]] of Object.entries(GUILDS)){assert.equal(guildKey(k[1],k[0]),k);assert.ok(name);assert.ok(["damage","speed","range"].includes(stat));}
 assert.equal(GUILDS[guildKey("R","U")][0],"Izzet");assert.equal(GUILDS[guildKey("W","R")][0],"Boros");
});

test("two nearby towers of different colors bond and both get the guild bonus",()=>{
 const g=createEngine(1,"sandbox");build(g,0,"pyre");
 const before=g.towerStats(g.state.towers[0]).attackSeconds;
 assert.equal(g.bonds().length,0);
 const pv=g.bondPreview(1,"arcanum");assert.equal(pv.length,1);assert.equal(pv[0].name,"Izzet");
 build(g,1,"arcanum");
 assert.deepEqual(g.bonds().map(b=>[b.a,b.b,b.name,b.stat]),[[0,1,"Izzet","speed"]]);
 assert.ok(g.towerStats(g.state.towers[0]).attackSeconds<before,"Izzet speeds up the Pyre");
 // Same color never bonds; support towers never bond.
 const h=createEngine(1,"sandbox");build(h,0,"pyre");build(h,1,"goblin");build(h,4,"grove");assert.equal(h.bonds().length,0);
});

test("a tower counts at most two bonds and selling breaks a bond",()=>{
 const g=createEngine(1,"sandbox");g.state.mana=9999;build(g,5,"pyre");for(const [p,k] of [[4,"arcanum"],[6,"judgment"],[1,"hex"],[9,"thorn"]])build(g,p,k);
 for(const id of Object.keys(g.state.towers))assert.ok(g.bondsOf({id:+id}).length<=BOND_MAX);
 const g2=createEngine(1,"sandbox");build(g2,0,"pyre");build(g2,1,"arcanum");assert.equal(g2.bonds().length,1);
 assert.ok(g2.command({type:"sell",pad:1}));assert.equal(g2.bonds().length,0);
});

test("bonded damage applies to troops too, and bonds survive save and restore",()=>{
 const g=createEngine(1,"sandbox");build(g,0,"legion");const solo=g.towerStats(g.state.towers[0]).troopDamage;
 build(g,1,"necropolis");const b=g.bonds()[0];assert.equal(b.name,"Orzhov");
 assert.ok(g.towerStats(g.state.towers[0]).troopDamage>solo);
 const copy=createEngine(1,"sandbox");assert.ok(copy.restore(JSON.parse(JSON.stringify(g.snapshot()))));
 assert.deepEqual(copy.bonds(),g.bonds());
});

test("veteran ranks come from kills and add damage",()=>{
 assert.deepEqual([0,19,20,59,60,149,150,999].map(vetRank),[0,0,1,1,2,2,3,3]);
 const g=createEngine(1,"sandbox");build(g,0,"pyre");const t=g.state.towers[0],base=g.towerStats(t).hitDamage;
 t.kills=60;assert.equal(g.towerStats(t).hitDamage,Math.round(base*(1+2*VET_PCT)));
 assert.match(vetLine(60),/^Elite: \+16% damage\. Next rank at 150 kills/);assert.equal(vetLine(0),"");assert.match(vetLine(200),/Top rank/);
});

test("storm: each spell cast this wave makes the next one stronger, capped",()=>{
 assert.equal(stormBonus(0),0);assert.equal(stormBonus(2),.1);assert.equal(stormBonus(99),STORM_MAX);
 const hit=storm=>{const g=createEngine(3,"sandbox");g.command({type:"wave"});for(let i=0;i<60;i++)g.step();g.state.storm=storm;g.state.mana=9999;g.state.hand=["meteor"];for(const x of g.state.enemies){x.hp=x.maxHp=1e6;x.armor=x.resist=0;}const e=g.state.enemies[0];const q=g.pointAt(e.progress);const before=g.state.stats.spellDamage;assert.ok(g.command({type:"cast",index:0,x:q.x,y:q.y}));return g.state.stats.spellDamage-before;};
 const first=hit(0),third=hit(2);
 assert.ok(third>first*1.08&&third<first*1.12,"third spell of the wave hits ~10% harder: "+first+" vs "+third);
});

test("bond and veteran text is plain words",()=>{
 assert.equal(bondEffect("speed",false,BOND_PCT),"+10% attack speed");assert.equal(bondEffect("range",true,BOND_PCT),"+15% troop health");
 assert.deepEqual(bondLines([{a:0,b:1,name:"Izzet",stat:"speed"}],1,()=>"Pyre Battery",false),["Izzet Bond with Pyre Battery: +10% attack speed"]);
});
