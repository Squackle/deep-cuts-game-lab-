import {test} from "node:test";
import assert from "node:assert/strict";
import * as feats from "../feats.mjs";
import * as progress from "../progress.mjs";
import * as camp from "../campaign.mjs";
import {BY_ID,RELICS} from "../pool.mjs";
import {createEngine} from "../engine.mjs";
import {BY_ID as ACH} from "../achievements.mjs";

test("every feat unlocks a real feat relic, and every feat relic has a feat",()=>{
 for(const f of feats.FEATS){assert.ok(!!f.relic!==!!f.omen,f.id+" has exactly one reward");if(f.omen){assert.ok(feats.OMEN_CARDS[f.omen],f.id);continue;}const r=BY_ID[f.relic];assert.equal(r?.kind,"relic",f.id);assert.equal(r.feat,f.id);}
 for(const r of RELICS.filter(x=>x.feat))assert.equal(feats.BY_FEAT[r.feat]?.relic??ACH[r.feat]?.reward.relic,r.id,r.id);
});

test("feats are earned once, from the runs that match, never in the Proving Grounds",()=>{
 const p=progress.newProfile();
 assert.deepEqual(feats.earn(p,{mode:"sandbox",casts:99}),[]);
 assert.deepEqual(feats.earn(p,{mode:"campaign",casts:39}),[]);
 assert.deepEqual(feats.earn(p,{mode:"campaign",casts:40}).map(f=>f.id),["spellslinger"]);
 assert.deepEqual(feats.earn(p,{mode:"campaign",casts:80}),[],"only once");
 assert.deepEqual(feats.earn(p,{mode:"campaign",won:true,gauntlet:false,leaks:0}),[],"a mission or daily win is not a Gauntlet");
 assert.deepEqual(feats.earn(p,{mode:"campaign",won:true,gauntlet:true,leaks:0,relics:5}).map(f=>f.id),["untouched","arsenal"]);
 assert.deepEqual(feats.earn(p,{mode:"endless",wave:30}),[],"plain Endless Siege does not count");
 assert.deepEqual(feats.earn(p,{mode:"endless",frontier:true,wave:30}).map(f=>f.id),["frontier"]);
 assert.deepEqual(feats.earn(p,{mode:"campaign",fallen:100,wave:14}),[]);
 assert.deepEqual(feats.earn(p,{mode:"campaign",dailyDays:3,fallen:100,wave:15}).map(f=>f.id).sort(),["devotee","graveyard"]);
 assert.deepEqual(feats.relicsFor(p).sort(),feats.FEATS.map(f=>f.relic).filter(Boolean).sort());
 p.starter="krenko";p.unlocked=["krenko"];
 assert.deepEqual(progress.sanitize(JSON.parse(JSON.stringify({...p,feats:[...p.feats,"bogus",3]})),["krenko"]).feats,p.feats,"saved, junk dropped");
});

test("feat relics stay out of shops and packs until unlocked",()=>{
 const locked=RELICS.filter(r=>r.feat).map(r=>r.id);
 const seen=c=>{const out=new Set();for(let i=0;i<300;i++){c.shop=null;c.treasure=99;camp.rollShop(c,createEngine(1).cards);for(const it of c.shop.items)out.add(it.id);}return out;};
 const c=camp.newCampaign(9);assert.ok(!locked.some(id=>seen(c).has(id)),"locked relics never offered");
 assert.ok(!camp.relicPool(c).some(r=>r.feat));
 assert.deepEqual(camp.openRelics(c,["purphoros","solring"]),["purphoros"],"only feat relics open");
 assert.ok(camp.relicPool(c).some(r=>r.id==="purphoros"));
 const back=camp.sanitize(JSON.parse(JSON.stringify(c)),createEngine(1).cards);assert.deepEqual(back.open,["purphoros"]);
 let hit=false;for(let s=1;s<60&&!hit;s++){const d=camp.newCampaign(s);camp.openRelics(d,locked);hit=seen(d).size&&[...seen(d)].some(id=>locked.includes(id));}
 assert.ok(hit,"unlocked feat relics do show up");
});

test("omen feats unlock omens that make the battle harder and pay more",()=>{
 const p=progress.newProfile();
 assert.deepEqual(feats.earn(p,{mode:"campaign",won:true,gauntlet:true,onslaught:true,difficulty:"hard",health:3,leaks:4}).map(f=>f.id).sort(),["hardroad","laststand","stampede"]);
 assert.deepEqual(feats.omensFor(p).sort(),["crossroads","growth","vortex"]);
 p.omens=["growth","bogus"];assert.deepEqual(feats.activeOmens(p),["growth"]);
 const q=progress.newProfile();q.omens=["growth"];assert.deepEqual(feats.activeOmens(q),[],"locked omens never apply");
 assert.equal(feats.omenGold(14,0),14);assert.equal(feats.omenGold(14,1),18);assert.equal(feats.omenGold(14,3),25);
 const c=camp.newCampaign(4),cards=createEngine(1).cards;assert.equal(camp.finishBattle(c,{won:true,stars:3,wave:25,omens:2},cards).gold,21);
});

test("engine omens: tougher, faster enemies and a smaller fortress, set once before wave 1",async()=>{
 const {OMENS}=await import("../engine.mjs");
 const run=(omens,mode="campaign")=>{const g=createEngine(3,mode,"hollow");if(omens)assert.ok(g.command({type:"omens",omens}));g.command({type:"wave"});for(let i=0;i<40;i++)g.step();return g;};
 const base=run(null),grown=run(["growth"]),fast=run(["crossroads"]),vortex=run(["vortex"]);
 const e0=base.state.enemies[0],e1=grown.state.enemies[0];
 assert.equal(e1.maxHp??e1.hp,Math.ceil((e0.maxHp??e0.hp)*(1+OMENS.growth.hp))||e1.maxHp,"+25% health");
 assert.ok(fast.state.enemies[0].progress>base.state.enemies[0].progress*1.1,"faster");
 assert.equal(vortex.state.health,base.state.health-5);
 const g=createEngine(1,"campaign","hollow");assert.ok(g.command({type:"omens",omens:["vortex"]}));assert.equal(g.command({type:"omens",omens:["vortex"]}),false,"only once");
 assert.equal(createEngine(1,"sandbox").command({type:"omens",omens:["growth"]}),false);
 assert.deepEqual(g.playtestReport().omens,["vortex"]);
 const h=createEngine(1,"campaign","hollow");assert.ok(h.restore(g.snapshot()));assert.deepEqual(h.state.omens,["vortex"]);
});
