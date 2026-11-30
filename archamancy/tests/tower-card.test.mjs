import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createEngine} from "../engine.mjs";
import {KEYWORDS,CARD_PARTS,chipList,towerKeywords,recordLine,spellKeywords,castHow} from "../tower-card.mjs";

const html=readFileSync(new URL("../../archemancy/index.html",import.meta.url),"utf8");
const js=readFileSync(new URL("../main.mjs",import.meta.url),"utf8");

test("tower stats become icon chips, with attack speed shown as hits per second",()=>{
 const g=createEngine(1,"sandbox");g.command({type:"build",pad:0,kind:"pyre"});
 const chips=chipList(g.towerStats(g.state.towers[0]));
 assert.ok(chips.length>=3&&chips.length<=6);
 const dmg=chips.find(c=>c.key==="hitDamage"),spd=chips.find(c=>c.key==="attackSeconds");
 assert.equal(dmg.value,String(g.towerStats(g.state.towers[0]).hitDamage));
 assert.equal(Number(spd.value),Math.round(10/g.towerStats(g.state.towers[0]).attackSeconds)/10);
 for(const c of chips){assert.equal(c.delta,"");assert.equal(c.better,null);}
});

test("upgrade previews list improved stats first, each with a green + change",()=>{
 const g=createEngine(1,"sandbox");g.command({type:"build",pad:0,kind:"pyre"});const t=g.state.towers[0];
 const chips=chipList(g.towerStats(t),g.upgradePreview(t));
 assert.equal(chips[0].better,true);assert.match(chips[0].delta,/^\+/);
 const dmg=chips.find(c=>c.key==="hitDamage");
 assert.equal(dmg.delta,"+"+(g.upgradePreview(t).hitDamage-g.towerStats(t).hitDamage));
 // Faster attacks are an improvement even though the interval number goes down.
 const spd=chips.find(c=>c.key==="attackSeconds");if(spd?.delta)assert.equal(spd.better,true);
});

test("keyword chips explain tower traits in plain words",()=>{
 const g=createEngine(1,"sandbox");
 assert.deepEqual(towerKeywords(g.roster.pyre,{splashRadius:68,burnSeconds:1},"ground"),["ground","splash","burn"]);
 assert.ok(towerKeywords(g.roster.legion,{troopHealth:70},"ground").includes("block"));
 for(const [k,v] of Object.entries(KEYWORDS)){assert.ok(v.name&&v.icon,k);assert.match(v.text,/\.$/,k+" reads as a sentence");assert.ok(v.text.length<=120,k+" stays short");}
});

test("records show a tower's three biggest contributions, Bloons style",()=>{
 assert.deepEqual(recordLine({damage:12500,kills:40,mana:0,healing:0}).map(r=>r.value),["12.5k","40"]);
 assert.equal(recordLine({damage:0}).length,0);
 assert.equal(recordLine({damage:5,kills:1,mana:3,healing:2,draws:1}).length,3);
});

test("spell cards say how to cast and which keywords they use",()=>{
 assert.equal(castHow("tower").text,"Tap a tower");assert.equal(castHow("ground").text,"Tap the road");assert.match(castHow("none").text,/Cast/);
 assert.deepEqual(spellKeywords("Freeze enemies near a chosen point."),["slow"]);
 assert.ok(spellKeywords("Shield troops near a tower and heal 40 HP.").includes("ward"));
});

test("the HUD paints the new tower and spell card parts",()=>{
 const ids=Object.values(CARD_PARTS).flat().map(p=>p[1]);
 for(const id of ["statChips","kwChips","towerRecord","towerTip","cardType","castHow","cardKw","cardArtist"]){assert.ok(ids.includes(id),id);assert.doesNotMatch(html,new RegExp('id="'+id+'"'),id+" is mounted by tower-card.mjs, not the shared markup");}
 assert.match(html,/id="details"/);assert.match(html,/id="castHint"/);
 assert.match(js,/const ui=mountCardParts\(\)/);assert.match(js,/paintChips\(ui\.statChips/);assert.match(js,/paintRecord\(ui\.towerRecord/);
 assert.match(js,/chipList\(game\.towerStats\(t\),game\.upgradePreview\(t,option\.id\)\)/,"branch choices compare stats as chips too");
});
