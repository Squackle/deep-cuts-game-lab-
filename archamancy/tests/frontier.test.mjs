import {test} from "node:test";
import assert from "node:assert/strict";
import {createEngine} from "../engine.mjs";
import * as frontier from "../frontier.mjs";
import * as progress from "../progress.mjs";
import * as camp from "../campaign.mjs";

test("Endless Frontier opens once the Ember Wastes has been won",()=>{
 const p=progress.newProfile();assert.equal(frontier.isOpen(p),false);
 progress.recordStars(p,"easy",1,"hollow");assert.equal(frontier.isOpen(p),false);
 progress.recordStars(p,"normal",1,"caldera");assert.equal(frontier.isOpen(p),true);
});

test("every 5th Frontier wave pays Treasure once, growing to 3",()=>{
 assert.deepEqual([4,5,10,15,20,25,40].map(frontier.payFor),[0,1,2,2,3,3,3]);
 let r=frontier.payout([1,2,3,4,5,6],0);assert.deepEqual(r,{gold:1,paidTo:6});
 r=frontier.payout([5,6,7,8,9,10],r.paidTo);assert.deepEqual(r,{gold:2,paidTo:10},"already-paid waves never pay twice");
});

test("the best Frontier wave per battlefield survives a save",()=>{
 const p=progress.newProfile();p.starter="krenko";p.unlocked=["krenko"];
 assert.ok(frontier.recordBest(p,"pass",31));assert.equal(frontier.recordBest(p,"pass",12),false);
 const back=progress.sanitize(JSON.parse(JSON.stringify(p)),["krenko"]);assert.equal(frontier.best(back,"pass"),31);
 assert.deepEqual(progress.sanitize({frontier:{pass:"x",Bad:3,hollow:-1,frostfen:9}},["krenko"]).frontier,{frostfen:9});
});

test("an Endless run takes the campaign kit before wave 1 and keeps it through a save",()=>{
 const c=camp.newCampaign(3);c.relics=["solring","honor"];
 const g=createEngine(5,"endless","caldera");
 assert.ok(g.command({type:"kit",...camp.kitFor(c)}));
 assert.deepEqual(g.state.kit.relics,["solring","honor"]);assert.equal(g.state.deck.length,camp.STARTER_DECK.length);
 g.state.frontier={paidTo:0,gold:0};
 const h=createEngine(1,"endless","caldera");assert.ok(h.restore(g.snapshot()));
 assert.deepEqual(h.state.frontier,{paidTo:0,gold:0});assert.deepEqual(h.state.kit.relics,["solring","honor"]);
 const won=createEngine(5,"campaign","hollow");won.state.phase="won";assert.ok(won.command({type:"continue"}));
 assert.equal(won.command({type:"kit",...camp.kitFor(c)}),false,"a Gauntlet that rolled into endless cannot swap kits");
});
