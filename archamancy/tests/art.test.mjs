import {test} from "node:test";
import assert from "node:assert/strict";
import {createEngine} from "../engine.mjs";
import {createArt} from "../art.mjs";
test("all tower tiers, creature models and projectile families can render with cached sprites",()=>{
 const counts={drawImage:0,createElement:0};const ctx=new Proxy({}, {get:(o,k)=>k in o?o[k]:(...args)=>{if(k==="drawImage")counts.drawImage++;for(const a of args)if(typeof a==="number")assert.ok(Number.isFinite(a));if(String(k).endsWith("Gradient"))return {addColorStop(){}};}});
 const old=globalThis.document;globalThis.document={createElement:()=>{counts.createElement++;return {getContext:()=>ctx}}};
 try{const art=createArt(ctx),game=createEngine(1);assert.deepEqual(art.towerKeys.slice().sort(),Object.keys(game.roster).sort());assert.deepEqual(art.enemyKeys.slice().sort(),Object.keys(game.types).sort());
 for(const kind of art.towerKeys)for(let tier=1;tier<=4;tier++)art.tower({kind,tier},{x:220,y:47});
 for(const kind of [...art.enemyKeys,...art.allyKeys])art.unit(kind,100,100,{ally:art.allyKeys.includes(kind),hp:0.8,dir:-1,ward:1,animate:true,time:10});
 for(const kind of art.towerKeys)for(const branch of ["A","B"])for(const tier of [3,4])art.tower({kind,tier,branch},{x:220,y:47});
 const initial=counts.createElement;art.tower({kind:"legion",tier:1},{x:220,y:47});assert.equal(counts.createElement,initial);
 for(const kind of ["strike","arcane","mirror","hex","splash","chain","root","melee","heal"])art.projectile({kind,x:20,y:50,tx:80,ty:50,start:2,duration:5},6);
 assert.equal(initial,171);// Sprites, a shared outline canvas, a shared edge-light canvas and one reusable contact shadow
assert.ok(counts.drawImage>=134);
 }finally{if(old===undefined)delete globalThis.document;else globalThis.document=old;}
});
test("enemies are drawn as card-based models (no card-art tokens) and mirror to face their direction",()=>{
 const calls=[];const ctx=new Proxy({}, {get:(o,k)=>k in o?o[k]:(...args)=>{if(k==="scale"||k==="drawImage")calls.push([k,args]);if(String(k).endsWith("Gradient"))return {addColorStop(){}};}});
 const old=globalThis.document;globalThis.document={createElement:()=>({getContext:()=>ctx})};
 const img={naturalWidth:626,naturalHeight:457},asked=[];
 try{const art=createArt(ctx,{portrait:k=>{asked.push(k);return img;}});
  for(const k of ["raider","tyrant","runner"])art.unit(k,100,100,{hp:1,dir:-1});
  assert.deepEqual(asked,[]);
  assert.equal(calls.filter(([k,a])=>k==="drawImage"&&a[0]===img).length,0);
  assert.equal(calls.filter(([k,a])=>k==="scale"&&a[0]<0).length,3);
 }finally{if(old===undefined)delete globalThis.document;else globalThis.document=old;}
});
test("models animate with rigged frames: walking legs, weapon swings, wing beats and a tower firing kick",()=>{
 const made=[];const ctx=new Proxy({}, {get:(o,k)=>k in o?o[k]:(...args)=>{if(String(k).endsWith("Gradient"))return {addColorStop(){}};}});
 const old=globalThis.document;globalThis.document={createElement:()=>{const c={getContext:()=>ctx};made.push(c);return c;}};
 try{const art=createArt(ctx);
  const count=()=>made.length;
  art.unit("raider",100,100,{hp:1});const base=count();
  // A full walk cycle adds the stride frames once, then reuses them.
  for(let t=0;t<40;t+=.5)art.unit("raider",100,100,{hp:1,animate:true,time:t,id:3,gait:{speed:10,moving:true}});
  const walked=count()-base;assert.ok(walked>=2&&walked<=3,"walk frames: "+walked);
  for(let t=0;t<40;t+=.5)art.unit("raider",100,100,{hp:1,animate:true,time:t,id:7,gait:{speed:10,moving:true}});
  assert.equal(count()-base,walked,"other raiders share the cached frames");
  // Wind-up and strike are their own frames.
  art.unit("raider",100,100,{hp:1,atk:.1});art.unit("raider",100,100,{hp:1,atk:.5});
  assert.equal(count()-base-walked,2);
  // Fliers beat their wings; idle and dying units keep the base sprite.
  const before=count();for(let t=0;t<10;t+=.3)art.unit("wing",100,100,{hp:1,flying:true,animate:true,time:t,gait:{speed:12,moving:true}});
  assert.ok(count()-before>=2);
  const still=count();art.unit("raider",100,100,{hp:1,animate:true,time:5,gait:{speed:10,moving:false}});art.unit("raider",100,100,{die:.4});
  assert.equal(count(),still);
  // Every model can be painted in every pose without throwing.
  for(const k of [...art.enemyKeys,...art.allyKeys])for(const atk of [.1,.5])art.unit(k,50,50,{hp:1,atk});
  art.tower({kind:"arcanum",tier:2},{x:220,y:47},.2);art.tower({kind:"pyre",tier:4},{x:220,y:47},.8);
 }finally{if(old===undefined)delete globalThis.document;else globalThis.document=old;}
});
