import {authorizeOwner,authorizeReader} from './auth.mjs';
import {MAX_REPORT_BYTES,validateEnvelope,validateReport,outcomeOf} from './schema.mjs';
import {ingestQuota,insertRun,parseFilters,readCoverage,readRuns} from './store.mjs';
import {analyze} from './analytics.mjs';
import {dashboard,script,styles} from './dashboard.mjs';

const prefix='/archemancy/balance';
const security={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin',
 'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"};
const json=(body,status=200,extra={})=>Response.json(body,{status,headers:{...security,...extra}});
const asset=(body,type)=>new Response(body,{headers:{...security,'Content-Type':type}});
const attachment=(body,type,name)=>new Response(body,{headers:{...security,'Content-Type':type,'Content-Disposition':`attachment; filename="${name}"`}});
async function readJSON(request,limit){
 if(request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')throw Error('JSON required');
 if(Number(request.headers.get('content-length'))>limit||!request.body)throw Error('Payload absent or too large');
 const reader=request.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let body='',size=0;
 try{
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw Error('Payload too large');}body+=decoder.decode(value,{stream:true});}
  return JSON.parse(body+decoder.decode());
 }finally{reader.releaseLock();}
}
const csvCell=value=>{const raw=value==null?'':typeof value==='object'?JSON.stringify(value):String(value);const safe=typeof value==='string'&&/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(value)?"'"+raw:raw;return '"'+safe.replaceAll('"','""')+'"';};
function csv(rows){
 const cols=[...new Set(rows.flatMap(r=>Object.keys(r)))];
 return [cols.map(csvCell).join(','),...rows.map(row=>cols.map(key=>csvCell(row[key])).join(','))].join('\r\n')+'\r\n';
}
const localOrigins={lab:'LAB_ORIGIN',production:'PRODUCTION_ORIGIN',preview:'PREVIEW_ORIGIN',development:'DEVELOPMENT_ORIGIN',synthetic:'SYNTHETIC_ORIGIN'};
async function ingest(request,env,source){
 if(request.method!=='POST')return json({error:'Method not allowed'},405,{Allow:'POST'});
 if(env.TELEMETRY_ACTIVE!=='yes'||!env.DB||!env.INGEST_LIMIT)return json({error:'Telemetry is unavailable'},503);
 const configured=env[localOrigins[source]];
 if(!configured||request.headers.get('origin')!==configured)return json({error:'Forbidden'},403);
 if(!(await env.INGEST_LIMIT.limit({key:source})).success)return json({error:'Retry later'},429,{'Retry-After':'60'});
 let envelope;
 try{envelope=validateEnvelope(await readJSON(request,MAX_REPORT_BYTES+1024));}catch{return json({error:'Invalid report'},400);}
 if(!await ingestQuota(env.DB,source))return json({error:'Retry later'},429,{'Retry-After':'60'});
 const inserted=await insertRun(env.DB,envelope,source);
 return json({accepted:true,duplicate:!inserted},inserted?201:200);
}
const analyticsSections=['colors','towers','commanders','spells','enchantments','enemies','missions','waves','environments'];
function applyDefaultSources(filter){
 if(!filter.applied.environment){
  filter.where+=(filter.where?' AND ':' WHERE ')+"environment IN ('lab','production')";
  filter.applied.environment='lab + production';
 }
 return filter;
}
async function querySummary(db,filter){
 // Each aggregate is limited by raw payload size and Worker memory, with cursor retrieval for full datasets.
 const [coverage,rows]=await Promise.all([readCoverage(db,filter),readRuns(db,filter,41,'DESC')]);
 return {...analyze(rows.slice(0,40),filter.applied,rows.length>40),coverage};
}
export async function handle(request,env,owner=authorizeOwner,reader=authorizeReader){
 const url=new URL(request.url),path=url.pathname;
 if(path.startsWith('/ingest/')){
  const source=path.slice('/ingest/'.length);
  return Object.hasOwn(localOrigins,source)?ingest(request,env,source):json({error:'Not found'},404);
 }
 if(path!==prefix&& !path.startsWith(prefix+'/'))return json({error:'Not found'},404);
 if(!env.DB)return json({error:'Unavailable'},503);
 const endpoint=path.slice(prefix.length)||'/';
 const feed=endpoint==='/api/feed';
 if(feed?request.method!=='GET'||!await reader(request,env):!await owner(request,env))return json({error:'Unauthorized'},401);
 if(endpoint==='/api/import'){
  if(request.method!=='POST')return json({error:'Method not allowed'},405);
  if(!env.LAB_ORIGIN||request.headers.get('origin')!==env.LAB_ORIGIN)return json({error:'Forbidden'},403);
  let items;
  try{items=await readJSON(request,1024*1024);if(!Array.isArray(items)||items.length>20||!items.length)throw Error();}catch{return json({error:'Expected 1–20 JSON reports within 1 MB'},400);}
  const result=[];
  for(const [index,item] of items.entries()){
   let report;try{report=validateReport(item);}catch{result.push({index,status:'invalid'});continue;}
   const inserted=await insertRun(env.DB,{id:crypto.randomUUID(),outcome:outcomeOf(report),report},'historical');
   result.push({index,status:inserted?'imported':'duplicate'});
  }
  return json({result});
 }
 if(request.method!=='GET')return json({error:'Method not allowed'},405);
 if(endpoint==='/')return asset(dashboard,'text/html; charset=utf-8');
 if(endpoint==='/app.js')return asset(script,'application/javascript; charset=utf-8');
 if(endpoint==='/style.css')return asset(styles,'text/css; charset=utf-8');
 if(/^\/api\/run\/\d{1,15}$/.test(endpoint)){
  const row=await env.DB.prepare('SELECT seq,environment,outcome,received_at,report FROM runs WHERE seq=?').bind(Number(endpoint.split('/').at(-1))).first();
  return row?json({...row,report:JSON.parse(row.report),verified:false}):json({error:'Not found'},404);
 }
 let filter;
 try{filter=parseFilters(url.searchParams);}catch{return json({error:'Invalid filters or cursor'},400);}
 // Exploratory cohorts default to real Lab and production submissions. Imported and synthetic runs require explicit filters.
 applyDefaultSources(filter);
 if(['/api/feed','/api/runs','/api/export/raw'].includes(endpoint)){
  const all=await readRuns(env.DB,filter,16),runs=all.slice(0,15);
  const body={schema:1,filters:filter.applied,runs,next:runs.at(-1)?.seq??Number(url.searchParams.get('after')||0),hasMore:all.length>15};
  return endpoint.endsWith('/raw')?attachment(JSON.stringify(body),'application/json','archemancy-runs.json'):json(body);
 }
 if(['/api/summary','/api/export/balance','/api/export/csv'].includes(endpoint)){
  const report=await querySummary(env.DB,filter);
  if(endpoint.endsWith('/balance')){
   let comparison;
   const other=url.searchParams.get('compare');
   if(other!=null){
    let second;
    try{if(other.length>4096)throw Error();second=applyDefaultSources(parseFilters(new URLSearchParams(other),{cursor:false}));}
    catch{return json({error:'Invalid comparison filters'},400);}
    comparison=await querySummary(env.DB,second);
   }
   return attachment(JSON.stringify({...report,comparison,generatedAt:new Date().toISOString()},null,2),'application/json','archemancy-balance-report.json');
  }
  if(endpoint.endsWith('/csv')){
   const section=url.searchParams.get('section')||'versions';
   if(!['versions',...analyticsSections].includes(section))return json({error:'Invalid export section'},400);
   const rows=report.byRulesVersion.flatMap(({key,...version})=>section==='versions'?[{rulesVersion:key,runs:version.n,wins:version.wins,defeats:version.defeats,winRate:version.winRate,perfect:version.perfect,abandoned:version.abandoned}]:version[section].map(row=>({rulesVersion:key,...row})));
   return attachment(csv(rows),'text/csv; charset=utf-8',`archemancy-${section}.csv`);
  }
  return json(report);
 }
 return json({error:'Not found'},404);
}
export default {
 async fetch(request,env){try{return await handle(request,env);}catch{console.error(JSON.stringify({component:'archemancy-telemetry',event:'request-failed'}));return json({error:'Telemetry request unavailable'},503);}},
 async scheduled(_event,env){
  const end=new Date(Date.now()-90*86400000).toISOString(),oldBucket=Math.floor(Date.now()/60000)-1440;
  const expire=env.DB.prepare('DELETE FROM runs WHERE seq IN (SELECT seq FROM runs WHERE received_at < ? LIMIT 1000)').bind(end);
  for(let batch=0;batch<20;batch++)if((await expire.run()).meta.changes<1000)break;
  await env.DB.prepare('DELETE FROM ingest_windows WHERE bucket < ?').bind(oldBucket).run();
 }
};
