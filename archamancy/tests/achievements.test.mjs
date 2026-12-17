import {test} from "node:test";
import assert from "node:assert/strict";
import * as ach from "../achievements.mjs";
import * as progress from "../progress.mjs";
import {BY_ID as POOL,RELICS} from "../pool.mjs";
import {OMEN_CARDS,FEATS} from "../feats.mjs";
import {CHAPTERS,CHALLENGES} from "../missions.mjs";
import {createEngine} from "../engine.mjs";

const g=createEngine(1);
const cat={towers:Object.keys(g.roster).length,branches:Object.keys(g.roster).length*2,spells:Object.keys(g.cards).length,enemies:Object.keys(g.types).length,codex:Object.keys(g.types).length+Object.keys(g.roster).length+Object.keys(g.cards).length,commanders:Object.keys(g.commanders).length};
const fresh=()=>{const p=progress.newProfile();progress.chooseStarter(p,"krenko");ach.sanitize(p,{});return p;};
const ctx=(p,o={})=>ach.context(p,{cat,...o});

test("50+ achievements, unique ids, every category filled, every reward real",()=>{
 assert.ok(ach.TOTAL>=50,"total "+ach.TOTAL);
 assert.equal(new Set(ach.ACHIEVEMENTS.map(a=>a.id)).size,ach.TOTAL);
 for(const c of ach.CATEGORIES)assert.ok(ach.ACHIEVEMENTS.filter(a=>a.cat===c.id).length>=5,c.id);
 for(const a of ach.ACHIEVEMENTS){
  assert.ok(ach.CATEGORIES.some(c=>c.id===a.cat),a.id);assert.ok(ach.TIERS[a.tier],a.id);assert.ok(a.name&&a.text&&a.icon,a.id);
  const r=a.reward;assert.ok(r.gold||r.relic||r.omen||r.title,a.id+" has a reward");
  if(r.relic){assert.equal(POOL[r.relic]?.kind,"relic",a.id);assert.ok(POOL[r.relic].feat===a.id||POOL[r.relic].feat===a.feat,a.id+" relic gated by it");}
  if(r.omen)assert.ok(OMEN_CARDS[r.omen],a.id);
  if(a.secret)assert.ok(a.hint,a.id+" secret has a hint");
 }
 for(const r of RELICS.filter(x=>x.feat))assert.ok(ach.ACHIEVEMENTS.some(a=>a.reward.relic===r.id),r.id+" is some achievement's reward");
 assert.equal(ach.ACHIEVEMENTS.filter(a=>a.feat).length,FEATS.length,"every feat is listed");
 assert.ok(ach.ACHIEVEMENTS.filter(a=>a.secret).length>=5);
});

test("a fresh profile has nothing; old saves back-fill what they prove",()=>{
 const p=fresh();assert.deepEqual(ach.check(p,ctx(p)),[]);
 const old=fresh();old.badges["mono:R"]=true;old.feats=["spellslinger"];old.stars={normal:3};
 for(const m of CHAPTERS.hollow.filter(m=>!m.category&&!m.finale))old.missionStars[m.id]=3;
 old.xp=progress.xpToReach(progress.MAX_LEVEL);
 const got=ach.check(old,ctx(old),"2026-12-03").map(a=>a.id);
 for(const id of ["mono-R","feat-spellslinger","firstwin","region-hollow","level6"])assert.ok(got.includes(id),id);
 assert.equal(old.ach["mono-R"],"2026-12-03");assert.deepEqual(old.achNew.sort(),got.sort());
 assert.deepEqual(ach.check(old,ctx(old)),[],"only once");
 assert.ok(ach.seen(old,["mono-R"]));assert.ok(!old.achNew.includes("mono-R"));
});

test("progress is reported for locked achievements",()=>{
 const p=fresh();p.life.kills=420;const c=ctx(p);
 const s=ach.status(ach.BY_ID.kills1k,c);assert.deepEqual([s.earned,s.have,s.goal],[false,420,1000]);
 assert.equal(ach.status(ach.BY_ID.challengesall,c).goal,CHALLENGES.length);
 assert.equal(ach.status(ach.BY_ID.cmdall,c).goal,cat.commanders);
});

test("banking a battle adds only what is new, keeps bests and sets, and ignores the Proving Grounds",()=>{
 const life=ach.newLife();
 let seen=ach.bank(life,{mode:"campaign",kills:10,casts:3,built:2,kinds:["legion"],spells:["meteor"],mana:500},{});
 seen=ach.bank(life,{mode:"campaign",kills:25,casts:3,built:4,kinds:["legion","pyre"],spells:["meteor"],mana:900},seen);
 assert.equal(life.kills,25);assert.equal(life.built,4);assert.equal(life.best.mana,900);assert.deepEqual(life.kinds,["legion","pyre"]);
 seen=ach.bank(life,{mode:"campaign",over:true,won:true,kills:25,season:"winter",commander:"krenko",health:1,gauntlet:true,commanderFell:false,colors:5},seen);
 ach.bank(life,{mode:"campaign",over:true,won:true,kills:25},seen);
 assert.equal(life.wins,1,"a battle ends once");assert.deepEqual(life.seasons,["winter"]);assert.deepEqual(life.cmdWins,["krenko"]);
 for(const f of ["closecall","unbroken","rainbow"])assert.ok(life.flags.includes(f),f);
 ach.bank(life,{mode:"sandbox",kills:9999,over:true,won:true},{});assert.equal(life.kills,25);assert.equal(life.wins,1);
 ach.bank(life,{mode:"endless",wave:44,waves:20},{});assert.equal(life.best.endless,44);
});

test("lifetime records earn achievements, pay rewards once and survive a save round-trip",()=>{
 const p=fresh();Object.assign(p.life,{kills:1000,casts:500});p.life.flags.push("closecall");
 const got=ach.check(p,ctx(p)).map(a=>a.id);
 for(const id of ["kills1k","casts500","closecall"])assert.ok(got.includes(id),id);
 assert.ok(!got.includes("kills25k"));
 p.ach.realm="2026-12-03";p.title="Realm Warden";
 const back=progress.sanitize(JSON.parse(JSON.stringify({...p,ach:{...p.ach,bogus:"2026-01-01",kills1k:"nope"},title:"Fake"})),["krenko"]);
 ach.sanitize(back,{...back});
 assert.equal(back.ach.bogus,undefined);assert.equal(back.ach.kills1k,undefined,"bad dates dropped");assert.equal(back.title,null,"unknown titles dropped");
 assert.equal(back.life.kills,1000);
 const q=fresh();q.ach.realm="2026-12-03";q.title="Realm Warden";assert.equal(ach.wornTitle(q),"Realm Warden");q.title="Warlord";assert.equal(ach.wornTitle(q),null,"only earned titles can be worn");
 assert.ok(ach.treasureEarned(p)>0);
});

test("daily stats: days, wins and the longest streak",()=>{
 const book={days:{"2026-12-01":{tries:1,best:{won:true}},"2026-12-02":{tries:2,best:{won:false}},"2026-12-03":{tries:1,best:{won:true}},"2026-12-07":{tries:1,best:{won:true}}}};
 assert.deepEqual(ach.dailyStats(book),{days:4,wins:3,streak:3});
 const life=ach.newLife();life.best.streak=6;assert.equal(ach.dailyStats(book,life).streak,6,"lifetime best kept after the book drops old days");
});

test("every achievement has a label for its reward",()=>{
 for(const a of ach.ACHIEVEMENTS)assert.ok(ach.rewardParts(a,id=>POOL[id].name).length>0,a.id);
 assert.deepEqual(ach.rewardParts(ach.BY_ID.realm).map(p=>p.kind),["title","gold"]);
});
