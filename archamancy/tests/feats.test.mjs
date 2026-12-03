import {test} from "node:test";
import assert from "node:assert/strict";
import * as feats from "../feats.mjs";
import * as progress from "../progress.mjs";
import * as camp from "../campaign.mjs";
import {BY_ID,RELICS} from "../pool.mjs";
import {createEngine} from "../engine.mjs";

test("every feat unlocks a real feat relic, and every feat relic has a feat",()=>{
 for(const f of feats.FEATS){const r=BY_ID[f.relic];assert.equal(r?.kind,"relic",f.id);assert.equal(r.feat,f.id);}
 for(const r of RELICS.filter(x=>x.feat))assert.equal(feats.BY_FEAT[r.feat]?.relic,r.id,r.id);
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
 assert.deepEqual(feats.relicsFor(p).sort(),feats.FEATS.map(f=>f.relic).sort());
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
