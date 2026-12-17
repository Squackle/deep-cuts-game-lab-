// 13.90: harvest mana lands with its gem, Endless Siege grows without a ceiling, and player levels go to 50.
import {test} from "node:test";
import assert from "node:assert/strict";
import {createEngine,MANA_FLIGHT,endlessCrowd,endlessPace,endlessBossIndex,endlessBosses} from "../engine.mjs";
import * as progress from "../progress.mjs";
import * as ach from "../achievements.mjs";

const all=Object.keys(createEngine().commanders);
const grove=()=>{const g=createEngine(3,"campaign");assert.ok(g.command({type:"build",pad:20,kind:"grove"}));assert.ok(g.command({type:"wave"}));return g;};

test("grove mana is added only when its gem lands, MANA_FLIGHT ticks after the harvest",()=>{
 const g=grove();let launch=null,before=0;
 for(let i=0;i<400&&!launch;i++){before=g.state.mana;g.step();launch=g.state.events.find(e=>e.type==="harvest")||null;}
 assert.ok(launch,"a grove harvest happened");assert.equal(launch.ticks,MANA_FLIGHT);assert.equal(launch.land,g.state.tick+MANA_FLIGHT);
 assert.ok(!g.state.events.some(e=>e.type==="mana"&&e.why==="farm"),"no farm mana on the harvest tick");
 const farm0=g.state.stats.farmMana;
 while(g.state.tick<launch.land-1){g.step();assert.ok(!g.state.events.some(e=>e.type==="mana"&&e.why==="farm"&&e.amount===launch.amount&&g.state.tick<launch.land));}
 g.step();assert.equal(g.state.tick,launch.land);
 const landed=g.state.events.find(e=>e.type==="mana"&&e.why==="farm");assert.ok(landed,"mana lands on the landing tick");assert.equal(landed.amount,launch.amount);
 assert.ok(g.state.stats.farmMana>=farm0+launch.amount);assert.ok(before>=0);
});

test("a wave waits for every gem in the air; flights survive save and restore",()=>{
 const g=grove();let saved=null;
 for(let i=0;i<8000&&g.state.phase==="active";i++){g.step();if(!saved&&g.state.manaFlights?.length)saved=g.snapshot();}
 assert.equal(g.state.phase,"ready");assert.equal(g.state.manaFlights.length,0,"nothing left in the air between waves");
 const paid=Object.values(g.state.farmPaid).reduce((a,b)=>a+b,0);assert.equal(g.state.stats.farmMana,paid,"every harvested gem was banked");
 const h=createEngine(3,"campaign");assert.ok(h.restore(saved));assert.ok(h.state.manaFlights.length>0);
 for(let i=0;i<8000&&h.state.phase==="active";i++)h.step();assert.equal(h.state.phase,"ready");assert.equal(h.state.stats.farmMana,g.state.stats.farmMana,"restored run lands the same mana");
});

test("Endless Siege keeps growing with no ceiling or last wave",()=>{
 const g=createEngine(1,"endless");let prevHp=g.scale(25),prevCount=0;
 const count=w=>g.waveSpec(w).reduce((a,s)=>a+Number(s.split(":")[1]),0);
 for(let w=26;w<=400;w++){const hp=g.scale(w);assert.ok(hp>prevHp,"health grows at wave "+w);prevHp=hp;assert.ok(Number.isFinite(hp));}
 for(const w of [30,50,100,200,400,1000]){const c=count(w);assert.ok(c>prevCount,"crowd grows by wave "+w);prevCount=c;for(const s of g.waveSpec(w))assert.ok(Object.hasOwn(g.types,s.split(":")[0]),s);}
 assert.ok(endlessCrowd(100)>endlessCrowd(50)&&endlessCrowd(1000)>endlessCrowd(100));
 assert.ok(endlessPace(25)===1&&endlessPace(50)>1.2&&endlessPace(200)>endlessPace(100));
 const bossWaves=lo=>Array.from({length:30},(_,i)=>lo+i).filter(w=>endlessBossIndex(w)>=0).length;
 assert.equal(bossWaves(26),6);assert.ok(bossWaves(61)>bossWaves(26)&&bossWaves(111)>bossWaves(61),"bosses come more often");
 assert.ok(endlessBosses(115)>endlessBosses(50),"and in bigger groups");
 // A deep wave still starts, spawns faster enemies with finite health, and the run keeps going.
 g.state.wave=149;g.state.health=1e6;assert.ok(g.command({type:"wave"}));for(let i=0;i<60;i++)g.step();
 const e=g.state.enemies[0];assert.ok(e&&Number.isFinite(e.hp)&&e.hp>0);assert.ok(e.speed>g.types[e.kind].speed,"deep waves walk faster");
 for(let i=0;i<20000&&g.state.phase==="active";i++)g.step();assert.notEqual(g.state.phase,"won","endless never ends in a win");
});

test("player levels run to 50 with milestone rewards; older saves keep their XP and get paid once",()=>{
 assert.equal(progress.MAX_LEVEL,50);assert.equal(progress.xpToReach(6),900,"levels 1-6 cost what they did");
 for(let n=2;n<=50;n++)assert.ok(progress.xpToReach(n)>progress.xpToReach(n-1));
 assert.ok(progress.xpToReach(50)>20000&&progress.xpToReach(50)<35000);
 const p=progress.newProfile();progress.chooseStarter(p,"krenko");p.xp=progress.xpToReach(50)+5e5;assert.equal(progress.level(p),50);
 assert.equal(progress.levelReward(6),null);assert.deepEqual(progress.levelReward(7),{gold:1,star:0,title:null});assert.deepEqual(progress.levelReward(25),{gold:3,star:1,title:"Battlemage"});assert.deepEqual(progress.levelReward(50),{gold:5,star:1,title:"Archmancer"});
 assert.equal(progress.levelStars(p),9);
 const r=progress.claimLevelRewards(p);assert.equal(r.levels.length,44);assert.equal(r.levels[0].level,7);assert.ok(r.gold>44);assert.equal(progress.claimLevelRewards(p).gold,0,"paid once");
 // A level-6 save from 13.89 with extra XP lands on the new curve, keeps its XP, and is owed the levels it now holds.
 const old=progress.sanitize({starter:"krenko",xp:4000,perks:{W:1}},all);assert.equal(old.xp,4000);assert.equal(old.levelPaid,6);
 const lv=progress.level(old);assert.ok(lv>10&&lv<50,"level "+lv);assert.equal(progress.claimLevelRewards(old).levels.at(-1).level,lv);
 // Mastery stars pay for Star Upgrades and survive a reload.
 const m=progress.newProfile();progress.chooseStarter(m,"krenko");m.xp=progress.xpToReach(10);assert.equal(progress.freeStars(m),1);assert.ok(progress.buyPerk(m,"W"));
 const back=progress.sanitize(JSON.parse(JSON.stringify(m)),all);assert.deepEqual(back.perks,{W:1});assert.equal(back.levelPaid,m.levelPaid);
 // Level-up results carry their reward; achievements hand out the level 25 and 50 titles.
 const q=progress.newProfile();q.xp=progress.xpToReach(9);const ups=progress.gainXp(q,[300],"campaign");assert.ok(ups.some(u=>u.level===10&&u.reward.star===1));
 for(const id of ["level6","level10","level25","level50"])assert.ok(ach.BY_ID[id],id);
 assert.equal(ach.BY_ID.level25.reward.title,"Battlemage");assert.equal(ach.BY_ID.level50.goal,50);assert.equal(ach.BY_ID.level6.goal,6);
});
