import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {dashboard,script} from '../telemetry/dashboard.mjs';
import {createEngine} from '../engine.mjs';
import {authorizeOwner,authorizeReader,digest} from '../telemetry/auth.mjs';
import {analyze} from '../telemetry/analytics.mjs';
import {createTelemetry} from '../telemetry/client.mjs';
import {MAX_REPORT_BYTES,validateEnvelope,validateReport} from '../telemetry/schema.mjs';
import {ingestQuota} from '../telemetry/store.mjs';
import {handle} from '../telemetry/worker.mjs';
import {onRequest as production} from '../telemetry/integration/production-page-function.js';
import {onRequest as lab} from '../../functions/archemancy/api/telemetry.js';
import {onRequest as balanceMenu} from '../../functions/archemancy/api/balance-menu.js';
import {onRequest as balance} from '../../functions/archemancy/balance/[[path]].js';

const labOrigin='https://lab.example', productionOrigin='https://public.example', prefix='/archemancy/balance';
const report=(extra={})=>({game:'ARCHEMANCY',version:'0.1.0-beta.13.82',schema:1,map:'caldera',mission:'vent-watch',seed:23,
 phase:'won',mode:'campaign',wave:16,health:20,mana:400,difficulty:'hard',towerColors:['B','R'],monoColor:null,stats:{damage:8000},
 towers:[{kind:'Inferno Cannon',damage:5000,invested:240,activeCombatTicks:3000,builtTick:10,damageByEnemy:{warden:850}}],
 kit:{relics:['wild-sigil'],boons:['early-harvest']},spellbook:{meteor:1},commander:{id:'torbran',damage:1000,passiveDamage:950}, ...extra});
function database(t){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(readFileSync(new URL('../telemetry/migrations/0001_runs.sql',import.meta.url),'utf8'));
 t.after(()=>sqlite.close());
 return {prepare(sql){return {bind(...values){
  return {async run(){const result=sqlite.prepare(sql).run(...values);return {meta:{changes:result.changes}};},
   async first(){return sqlite.prepare(sql).get(...values)??null;},
   async all(){return {results:sqlite.prepare(sql).all(...values)};}};
 }};}};
}
const request=(path,{body,origin,headers,...options}={})=>new Request(labOrigin+path,{...options,headers:{...(origin?{origin}:{}),...(body!==undefined?{'content-type':'application/json'}:{}),...headers},...(body!==undefined?{method:'POST',body:typeof body==='string'?body:JSON.stringify(body)}:{})});
const envelope=(item=report(),outcome='victory',id=crypto.randomUUID())=>({report:item,outcome,id});
function harness(t){
 const env={DB:database(t),LAB_ORIGIN:labOrigin,PRODUCTION_ORIGIN:productionOrigin,TELEMETRY_ACTIVE:'yes',INGEST_LIMIT:{limit:async()=>({success:true})}};
 const app=req=>handle(req,env,r=>r.headers.get('cf-access-jwt-assertion')==='owner',r=>authorizeReader(r,env));
 const service={fetch:(url,init)=>app(new Request(url,{...init,...(init.body?{duplex:'half'}:{})}))};
 const owner=(path,opts={})=>app(request(prefix+path,{...opts,headers:{'cf-access-jwt-assertion':'owner',...opts.headers}}));
 const ingest=(item,source='lab',origin=labOrigin)=>app(request('/ingest/'+source,{origin,body:item}));
 return {env,app,service,owner,ingest};
}

test('runtime terminal and replacement outcomes must match report state',()=>{
 for(const [phase,mode,outcome] of [['won','campaign','victory'],['lost','campaign','defeat'],['lost','endless','endless-complete'],['active','campaign','abandoned']]){
  assert.equal(validateEnvelope(envelope(report({phase,mode}),outcome)).outcome,outcome);
  assert.throws(()=>validateEnvelope(envelope(report({phase,mode}),'incomplete')));
 }
 assert.throws(()=>validateEnvelope(envelope(report({phase:'ready',wave:0}),'abandoned')));
});

test('schema strips manual client data and rejects dangerous, malformed and oversized input',async t=>{
 const {ingest}=harness(t);
 const old=validateReport(report({version:'0.1.0-beta.13.47',client:{ua:'private browser string'},email:'test@example.org'}));
 assert.equal(old.version,'0.1.0-beta.13.47');assert.equal(old.client,undefined);assert.equal(old.email,undefined);
 assert.throws(()=>validateReport(report({health:-1})));
 assert.throws(()=>validateReport(report({towers:[{kind:'<script>alert(1)</script>'}]})));
 assert.throws(()=>validateReport(report({telemetry:JSON.parse('{"constructor":{"prototype":true}}')})));
 assert.throws(()=>validateReport(report({towers:Array(97).fill({kind:'Tower'})})));
 assert.throws(()=>validateReport(report({towers:[{kind:'Tower',activeCombatTicks:{toString:'poison'}}]})));
 assert.throws(()=>validateReport(report({towers:[{kind:'Tower',enchantments:[{bad:'shape'}]}]})));
 assert.equal((await ingest('{bad')).status,400);
 assert.equal((await ingest(' '.repeat(MAX_REPORT_BYTES+2048))).status,400);
});

test('consent and queued offline retries preserve run ID across a reload',async()=>{
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 let time=400000,offline=true;const submissions=[],pending=[];
 const make=()=>createTelemetry({storage,now:()=>time,schedule:(fn,delay)=>{pending.push({fn,delay});return pending.length;},send:async(url,opts)=>{
  assert.equal(url,'/archemancy/api/telemetry');submissions.push(JSON.parse(opts.body));if(offline)throw Error('offline');return {ok:true};
 }});
 const data=envelope(),client=make();
 client.record(data.id,data.outcome,data.report);await client.flush();assert.equal(submissions.length,0);
 client.setEnabled(true);await client.flush();client.record(data.id,data.outcome,data.report);await client.flush();
 assert.equal(submissions.length,1);assert.match(values.get('archemancy.telemetry.queue.v1'),new RegExp(data.id));
 const loaded=make();await loaded.flush();assert.equal(submissions.length,1);assert.equal(pending.at(-1).delay,4000);
 offline=false;time+=4000;await loaded.flush();assert.deepEqual(submissions,[data,data]);
 loaded.record(crypto.randomUUID(),'defeat',report({phase:'lost'}));loaded.setEnabled(false);await loaded.flush();
 assert.equal(values.get('archemancy.telemetry.queue.v1'),'[]');assert.equal(submissions.length,2);
});

test('binding attributes environments, deduplicates and rejects the public admin route',async t=>{
 const {env,app,service,owner,ingest}=harness(t);
 const data=envelope();
 const relay={ARCHEMANCY_TELEMETRY:service,ARCHEMANCY_TELEMETRY_SOURCE:'lab'};
 assert.equal((await lab({request:request('/archemancy/api/telemetry',{origin:labOrigin,body:{...data,environment:'production'},headers:{'x-source':'production'}}),env:relay})).status,201);
 assert.deepEqual(await (await ingest(data)).json(),{accepted:true,duplicate:true});
 assert.equal((await production({request:request('/archemancy/api/telemetry',{origin:productionOrigin,body:{...data,environment:'lab'}}),env:relay})).status,201);
 assert.equal((await ingest(data,'production',labOrigin)).status,403);
 assert.equal((await app(request('/ingest/unknown',{origin:labOrigin,body:data}))).status,404);
 assert.equal((await app(request(prefix+'/api/summary'))).status,401);
 assert.equal((await balance({request:request(prefix+'/',{headers:{'cf-access-jwt-assertion':'owner'}}),env:{...relay,ARCHEMANCY_TELEMETRY_SOURCE:'production'}})).status,404);
 const summary=await (await owner('/api/summary?environment=production')).json();
 assert.equal(summary.sampleSize,1);assert.equal(summary.byRulesVersion[0].environments[0].key,'production');
 env.INGEST_LIMIT={limit:async()=>({success:false})};assert.equal((await ingest(data)).status,429);
 env.TELEMETRY_ACTIVE='no';assert.equal((await ingest(data)).status,503);
 for(let i=0;i<240;i++)assert.equal(await ingestQuota(env.DB,'preview',0),true);
 assert.equal(await ingestQuota(env.DB,'preview',0),false);
 assert.equal(await ingestQuota(env.DB,'preview',60000),true);
});

test('the Balance Center menu signal is limited to a bound Lab and grants no dashboard access',async t=>{
 const {service,app}=harness(t);
 const menuRequest=request('/archemancy/api/balance-menu');
 const binding={ARCHEMANCY_TELEMETRY:service,ARCHEMANCY_TELEMETRY_SOURCE:'lab'};
 const available=balanceMenu({request:menuRequest,env:binding});
 assert.equal(available.status,204);
 assert.equal(await available.text(),'');
 assert.equal(available.headers.get('cache-control'),'no-store');
 assert.equal(balanceMenu({request:menuRequest,env:{ARCHEMANCY_TELEMETRY_SOURCE:'lab'}}).status,200);
 for(const source of ['production','preview','development','synthetic']){
  assert.equal(balanceMenu({request:menuRequest,env:{...binding,ARCHEMANCY_TELEMETRY_SOURCE:source}}).status,404);
 }
 assert.equal(balanceMenu({request:request('/archemancy/api/balance-menu',{method:'POST'}),env:binding}).status,405);
 assert.equal((await app(request(prefix+'/'))).status,401);
});

test('authorize Access only with a signed assertion, valid audience, issuer and owner allowlist',async()=>{
 const key=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:Uint8Array.of(1,0,1),hash:'SHA-256'},true,['sign','verify']);
 const jwk={...await crypto.subtle.exportKey('jwk',key.publicKey),kid:'test-key'};
 const env={ACCESS_ISSUER:'https://synthetic.cloudflareaccess.com',ACCESS_AUDIENCE:'balance-center',OWNER_ALLOWLIST:'owner@example.test'};
 const claims={aud:[env.ACCESS_AUDIENCE],iss:env.ACCESS_ISSUER,exp:Math.floor(Date.now()/1000)+60,sub:'fixture',email:env.OWNER_ALLOWLIST};
 const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 async function token(overrides={}){
  const unsigned=encode({alg:'RS256',kid:jwk.kid})+'.'+encode({...claims,...overrides});
  const signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key.privateKey,new TextEncoder().encode(unsigned));
  return unsigned+'.'+Buffer.from(signature).toString('base64url');
 }
 const verify=value=>authorizeOwner(request(prefix+'/',{headers:{'cf-access-jwt-assertion':value}}),env,async url=>{
  assert.equal(url,env.ACCESS_ISSUER+'/cdn-cgi/access/certs');return Response.json({keys:[jwk]});
 });
 assert.equal(await verify(await token()),true);
 assert.equal(await verify(await token({aud:['other']})),false);
 assert.equal(await verify(await token({email:'reader@example.test'})),false);
 assert.equal(await verify(await token({exp:0})),false);
 assert.equal(await verify((await token()).replace(/\.[^.]+$/,'.Zm9yZ2Vk')),false);
});

test('owner imports old reports idempotently, exports only with authorization, and isolates rules',async t=>{
 const {owner,ingest,app,env}=harness(t);
 const old=report({version:'0.1.0-beta.13.47'});
 const options={body:[old,Object.fromEntries(Object.entries(old).reverse()),{bad:true}],origin:labOrigin};
 assert.equal((await app(request(prefix+'/api/import',options))).status,401);
 assert.equal((await owner('/api/import',{...options,origin:productionOrigin})).status,403);
 const imports=await (await owner('/api/import',options)).json();
 assert.deepEqual(imports.result.map(r=>r.status),['imported','duplicate','invalid']);
 assert.equal((await (await owner('/api/summary?environment=historical')).json()).byRulesVersion[0].key,'0.1.0-beta.13.47');
 await ingest(envelope(report({rulesVersion:'separate-patch'})));
 await ingest(envelope(report({phase:'lost'}),'defeat'));
 const filtered=await (await owner('/api/summary?combination=RB&tower=Inferno%20Cannon&spell=meteor&relic=wild-sigil&seed=23')).json();
 assert.equal(filtered.sampleSize,2);assert.equal(filtered.byRulesVersion.length,2);
 assert.equal(filtered.byRulesVersion.find(r=>r.key==='separate-patch').towers[0].activeDps,5000/300);
 assert.equal((await owner('/api/summary?after=-4')).status,400);
 assert.equal((await (await owner('/api/summary?environment=all')).json()).sampleSize,3);
 assert.equal((await app(request(prefix+'/api/export/raw'))).status,401);
 const csv=await owner('/api/export/csv?section=towers');assert.match(csv.headers.get('content-disposition'),/archemancy-towers/);assert.match(await csv.text(),/Inferno Cannon/);
 const readerToken=crypto.randomUUID().replaceAll('-','').repeat(2);env.ANALYTICS_TOKEN_HASH=await digest(readerToken);
 const headers={authorization:'Bearer '+readerToken};
 assert.equal((await app(request(prefix+'/api/feed',{headers:{authorization:'Bearer '+readerToken.toUpperCase()}}))).status,401);
 const first=await (await app(request(prefix+'/api/feed',{headers}))).json();
 assert.equal(first.runs.length,2);assert.equal(first.runs.every(r=>r.verified===false),true);
 assert.equal((await app(request(prefix+'/api/feed?after='+first.next,{headers}))).status,200);
 assert.equal((await app(request(prefix+'/api/summary',{headers}))).status,401);
 assert.equal((await app(request(prefix+'/api/feed',{headers,body:[]}))).status,401);
});

test('newest aggregate sample stays bounded and stable cursors cover older runs',async t=>{
 const {ingest,owner}=harness(t);
 for(let i=0;i<47;i++)assert.equal((await ingest(envelope(report({seed:i})))).status,201);
 const summary=await (await owner('/api/summary')).json();
 assert.equal(summary.sampleSize,40);assert.equal(summary.truncated,true);
 assert.equal(summary.coverage.total,47);assert.equal(summary.coverage.groups[0].count,47);
 let next=0,total=0;
 for(let i=0;i<4;i++){const page=await (await owner('/api/runs?after='+next)).json();assert.ok(page.next>next);next=page.next;total+=page.runs.length;}
 assert.equal(total,47);
});

test('Torbran bonus is observational, with no double count, through snapshots',()=>{
 const game=createEngine(7,'campaign','hollow');
 assert(game.command({type:'commander',id:'torbran'}));
 const kind=Object.keys(game.roster).find(id=>game.roster[id].color==='R'&&game.roster[id].kind==='splash');
 for(const pad of game.map.pads){if(game.command({type:'build',pad:pad.id,kind}))break;}
 assert(game.command({type:'wave'}));
 for(let i=0;i<400;i++)game.step();
 const current=JSON.parse(JSON.stringify(game.playtestReport()));
 assert.ok(current.commander.passiveDamage>0);
 assert.ok(current.commander.passiveDamage<=current.stats.towerDamage);
 const bySource=Object.values(current.telemetry.enemies).flatMap(e=>Object.entries(e)).filter(([key])=>key.endsWith('Damage')&&key!=='resistedDamage').reduce((sum,[,n])=>sum+n,0);
 assert.equal(current.stats.damage,bySource);
 assert.ok(current.towers[0].tierTicks[0]>0);
 assert.ok(Object.values(current.telemetry.enemySpawned).some(n=>n>0));
 const restored=createEngine(1,'campaign','hollow');assert(restored.restore(game.snapshot()));
 for(let i=0;i<150;i++){restored.step();game.step();}
 assert.deepEqual(restored.playtestReport(),game.playtestReport());
 assert.doesNotThrow(()=>validateReport(JSON.parse(JSON.stringify(restored.playtestReport()))));
});

test('balance investigation gates sparse evidence and reports observed versions separately',()=>{
 const rows=[], push=(count,rulesVersion,outcome,difficulty,earlyCalls)=>{
  for(let i=0;i<count;i++)rows.push({seq:rows.length+1,environment:'lab',outcome,report:report({rulesVersion,difficulty,
   stats:{damage:8000,earlyCalls,deathDamage:5400},phase:outcome==='victory'?'won':'lost',wave:19,mana:1100})});
 };
 push(12,'previous','defeat','normal',0);
 push(12,'candidate','victory','normal',1);
 assert.equal(analyze(rows.slice(0,2)).byRulesVersion[0].flags.length,0);
 assert.equal(analyze(rows).versionSignals.length,1);
 push(12,'candidate','defeat','normal',0);
 const candidate=analyze(rows,{mission:'vent-watch'}).byRulesVersion.find(v=>v.key==='candidate');
 assert.ok(candidate.flags.some(flag=>flag.type==='Early-call cohort advantage'&&flag.filters.mission==='vent-watch'&&flag.n===24));
 assert.ok(candidate.flags.some(flag=>flag.type==='Death-trigger concentration'&&flag.interval.length===2));
 assert.equal(candidate.interval.length,2);
});

test('CSV downloads protect spreadsheet formulas and structured reports keep both filters',async t=>{
 const {owner,ingest}=harness(t);
 await ingest(envelope(report({towers:[{kind:'+SUM(1)',damage:12}]})));
 const response=await owner('/api/export/csv?section=towers');
 assert.match(await response.text(),/"'\+SUM\(1\)"/);
 const comparative=await (await owner('/api/export/balance?environment=lab&compare=environment%3Dproduction')).json();
 assert.equal(comparative.filters.environment,'lab');
 assert.equal(comparative.comparison.filters.environment,'production');
 assert.equal(comparative.comparison.sampleSize,0);
});

test('standalone dashboard script initializes without Worker bundle helpers and opens historical data', async()=>{
 const ids=new Map();
 class Element {
  constructor(tag){this.tag=tag;this.children=[];this.attributes={};this.dataset={};this.value='';this.hidden=false;this.textContent='';this.name='';}
  append(...children){for(const child of children){child.parent=this;this.children.push(child);}}
  replaceChildren(...children){this.children=[];this.append(...children);}
  setAttribute(key,value){this.attributes[key]=String(value);if(key==='value')this.value=String(value);}
  removeAttribute(key){delete this.attributes[key];delete this[key];}
  get childElementCount(){return this.children.length;}
  querySelectorAll(selector){return this.children.flatMap(child=>[...(selector==='[name]'&&child.name||selector==='[name="environment"]'&&child.name==='environment'?[child]:[]),...child.querySelectorAll(selector)]);}
  querySelector(selector){return this.querySelectorAll(selector)[0];}
  closest(tag){return this.tag===tag?this:this.parent?.closest(tag);}
 }
 for(const match of dashboard.matchAll(/<([a-z]+)[^>]*\bid="([^"]+)"/g))ids.set(match[2],new Element(match[1]));
 const sources=['lab','production','historical','all'];
 for(const source of sources){const tab=ids.get('source-'+source);assert.ok(tab);tab.id='source-'+source;tab.dataset.source=source;ids.get('run-sources').append(tab);}
 const requests=[],errors=[];
 const fetch=async url=>{requests.push(url);const environment=new URL(url,'https://fixture.test').searchParams.get('environment');return {ok:true,json:async()=>url.includes('/summary')?{coverage:{total:0,groups:[]},filters:{environment},sampleSize:0,byRulesVersion:[],limitations:[]}:{runs:[],next:0,hasMore:false}};};
 runInNewContext(script,{document:{getElementById:id=>ids.get(id),createElement:tag=>new Element(tag)},fetch,URLSearchParams,Intl,console:{error:(...args)=>errors.push(args)}});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(ids.get('filters').children.length,2);
 assert.equal(ids.get('status').textContent,'Filters applied.');
 assert.equal(typeof ids.get('apply').onclick,'function');
 ids.get('source-historical').onclick();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(ids.get('historical-imports').hidden,false);
 assert.ok(requests.some(url=>url.includes('summary?')&&url.includes('environment=historical')));
 assert.match(ids.get('export-balance').href,/environment=historical/);
 assert.deepEqual(errors,[]);
});
