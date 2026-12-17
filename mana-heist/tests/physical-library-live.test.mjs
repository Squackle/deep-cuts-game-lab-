import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {VERSION,PHYSICAL_LIBRARY_VERSION,CARDS,initial,actions,reduce,playable} from "../src/engine.js";
import {replay,solve} from "../src/solver.js";
import {LEVELS} from "../src/levels.js";
import {LEARN_LEVELS} from "../src/expanded-learn.js";
import {BONUS_TRIALS} from "../src/bonus-trials.js";
import {DECISION_LADDER} from "../src/decision-ladder.js";
import {createReferenceCache,referenceFor} from "../src/readiness-audit.js";

const hasFetch=p=>[...p.field,...p.hand].some(c=>CARDS[c.card]?.kind==="fetch");

test("#342 live play: a fetched card leaves the reserve and cannot be fetched twice",()=>{
 const legacy={id:"mh-342-live",version:VERSION,turnLimit:2,life:20,
  field:[{id:"f1",card:"fetchUR"},{id:"f2",card:"fetchUR"}],hand:[],
  library:[{id:"blue",card:"island"}],stages:[{name:"Two blue",cost:{U:2}}]};
 const p=playable(legacy);
 assert.equal(p.version,PHYSICAL_LIBRARY_VERSION);assert.equal(legacy.version,VERSION);
 const s=initial(p),first=actions(p,s).find(a=>a.type==="fetch"&&a.id==="f1"&&a.targetId==="blue");
 const out=reduce(p,s,first);assert.ok(out.ok,out.error);
 assert.equal(actions(p,out.state).some(a=>a.type==="fetch"&&a.targetId==="blue"),false);
 assert.equal(reduce(p,out.state,{...first,id:"f2"}).ok,false);
});

test("#342 live play: only fetch boards switch rules; IDs and definitions are untouched",()=>{
 for(const p of [...LEVELS,...LEARN_LEVELS,...BONUS_TRIALS,...DECISION_LADDER]){
  const live=playable(p);
  assert.equal(live.id,p.id);
  if(hasFetch(p)&&p.library.length){assert.equal(live.version,PHYSICAL_LIBRARY_VERSION,p.id);assert.deepEqual({...live,version:p.version},p);}
  else assert.equal(live,p,p.id);
 }
});

test("#342 live play: every fetch board stays solvable and its reference route still replays",{timeout:180000},()=>{
 const cache=createReferenceCache();let checked=0;
 for(const p of LEVELS.filter(hasFetch)){
  const proof=referenceFor(p,cache).proof;assert.equal(proof?.status,"solved",p.id);
  const live=playable(p);assert.ok(replay(live,proof.actions).ok,p.id);checked++;
  initial(live);
 }
 for(const p of [...LEARN_LEVELS,...BONUS_TRIALS,...DECISION_LADDER].filter(hasFetch))assert.equal(solve(playable(p)).status,"solved",p.id);
 assert.equal(checked,43);
});

test("#342 live play: the game uses playable() for every board it starts",()=>{
 const src=readFileSync(new URL("../src/main.js",import.meta.url),"utf8");
 assert.match(src,/level=playable\(LEVELS\[index\]\)/);
 assert.match(src,/level=playable\(decisionIndex!==null/);
});
