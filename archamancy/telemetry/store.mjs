import {digest} from './auth.mjs';
import {ENVIRONMENTS, OUTCOMES} from './schema.mjs';
function canonical(value){
 if(Array.isArray(value))return value.map(canonical);
 if(value!==null&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]));
 return value;
}
export async function insertRun(db,{id,outcome,report},environment,now=new Date()){
 const fingerprint=environment==='historical'?await digest(JSON.stringify(canonical(report))):id;
 const result=await db.prepare(`INSERT INTO runs(run_id,fingerprint,received_at,environment,outcome,game_version,rules_version,schema_version,map,mission,difficulty,mode,report)
 VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING`).bind(id,fingerprint,now.toISOString(),environment,outcome,report.version,report.rulesVersion||report.version,report.schema,report.map,report.mission??null,report.difficulty??null,report.mode??null,JSON.stringify(report)).run();
 return result.meta.changes>0;
}
export async function ingestQuota(db,environment,now=Date.now()){
 const bucket=Math.floor(now/60000);
 return !!await db.prepare(`INSERT INTO ingest_windows(environment,bucket,accepted) VALUES(?,?,1)
 ON CONFLICT(environment,bucket) DO UPDATE SET accepted=accepted+1 WHERE accepted<240 RETURNING accepted`).bind(environment,bucket).first();
}
const columns={environment:'environment',version:'game_version',rules:'rules_version',map:'map',mission:'mission',mode:'mode',difficulty:'difficulty',outcome:'outcome'};
const scalar={season:'$.season',seed:'$.seed',commander:'$.commander.id',colors:'$.monoColor'};
const sets={relic:'$.kit.relics',boon:'$.kit.boons',perk:'$.perks',spell:'$.spellbook'};
export function parseFilters(query,{cursor=true}={}){
 const conditions=[],values=[],applied={};
 const set=(key,expression,value)=>{applied[key]=value;conditions.push(expression);values.push(value);};
 for(const [key,col] of Object.entries(columns)){
  const value=query.get(key);if(!value)continue;
  if(key==='environment'&&value==='all'){applied.environment='all';continue;}
  if(!/^[a-zA-Z0-9._-]{1,96}$/.test(value)||key==='environment'&&!ENVIRONMENTS.includes(value)||key==='outcome'&&!OUTCOMES.includes(value))throw Error('Invalid filter');
  set(key,`${col} = ?`,value);
 }
 for(const key of ['from','to']){
  const value=query.get(key);if(!value)continue;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))throw Error('Invalid date filter');
  set(key,key==='from'?'received_at >= ?':'received_at < date(?, \'+1 day\')',value);
 }
 for(const [key,path] of Object.entries(scalar)){
  const value=query.get(key);if(!value)continue;
  if(!/^[a-zA-Z0-9._-]{1,96}$/.test(value))throw Error('Invalid filter');
  set(key,`CAST(json_extract(report,'${path}') AS TEXT) = ?`,value);
 }
 const combination=query.get('combination');
 if(combination){
  if(!/^[BGRUW]{1,5}$/.test(combination))throw Error('Invalid color combination');
  set('combination',`(SELECT group_concat(value,'') FROM (SELECT value FROM json_each(report,'$.towerColors') ORDER BY value)) = ?`,[...new Set(combination)].sort().join(''));
 }
 for(const [key,path] of Object.entries(sets)){
  const value=query.get(key);if(!value)continue;
  if(!/^[\p{L}\p{N} .,'’_-]{1,80}$/u.test(value))throw Error('Invalid filter');
  const field=['perk','spell'].includes(key)?'key':'value';
  set(key,`EXISTS (SELECT 1 FROM json_each(report,'${path}') WHERE ${field} = ?)`,value);
 }
 for(const [key,field] of [['tower','kind'],['specialization','specialization']]){
  const value=query.get(key);if(!value)continue;
  if(value.length>80)throw Error('Invalid filter');
  applied[key]=value;conditions.push(`(EXISTS (SELECT 1 FROM json_each(report,'$.towers') t WHERE json_extract(t.value,'$.${field}')=?) OR EXISTS (SELECT 1 FROM json_each(report,'$.soldTowers') t WHERE json_extract(t.value,'$.${field}')=?))`);values.push(value,value);
 }
 if(cursor&&query.has('after')){
  const value=Number(query.get('after'));if(!Number.isSafeInteger(value)||value<0)throw Error('Invalid cursor');
  conditions.push('seq > ?');values.push(value);
 }
 return {where:conditions.length?' WHERE '+conditions.join(' AND '):'',values,applied};
}
export async function readRuns(db,filter,limit,ordered='ASC'){
 const result=await db.prepare(`SELECT seq,run_id,environment,outcome,received_at,report FROM runs${filter.where} ORDER BY seq ${ordered==='DESC'?'DESC':'ASC'} LIMIT ?`).bind(...filter.values,limit).all();
 return result.results.map(({report,...row})=>({...row,verified:false,report:JSON.parse(report)}));
}

export async function readCoverage(db,filter){
 // Metadata-only rollups count the whole filtered cohort. Raw report parsing stays separately bounded.
 const [{results},total]=await Promise.all([
  db.prepare(`SELECT rules_version AS rulesVersion,environment,outcome,COUNT(*) AS count
   FROM runs${filter.where} GROUP BY rules_version,environment,outcome
   ORDER BY COUNT(*) DESC,rules_version,environment,outcome LIMIT 257`).bind(...filter.values).all(),
  db.prepare(`SELECT COUNT(*) AS count FROM runs${filter.where}`).bind(...filter.values).first()
 ]);
 return {total:total.count,groups:results.slice(0,256),truncated:results.length>256};
}
