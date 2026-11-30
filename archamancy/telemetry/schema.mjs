export const MAX_REPORT_BYTES = 384 * 1024;
export const ENVIRONMENTS = ['lab','production','preview','development','synthetic','historical'];
export const OUTCOMES = ['victory','defeat','endless-complete','abandoned','incomplete'];
const idPattern = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/;
const fields = new Set(`game version rulesVersion schema mission towerColors monoColor map season seed initialMode mode wave phase simulationSeconds health mana difficulty onslaught perks stars enemyHealthScale stats enemyKills enemyLeaks remainingEnemies queuedEnemies cardCasts spellbook hand library graveyard commander kit echoArmed prismCharges towers soldTowers soldTowerCount waveHistory completedWaveCount waveCalls pendingWaves leakLog bossLog commanderDeaths castLog waveTop telemetry`.split(' '));
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const within = (value,max) => Number.isFinite(value) && value >= 0 && value <= max;
export function validateReport(input) {
 if (!isObject(input) || input.game !== 'ARCHEMANCY' || ![1,2].includes(input.schema)) throw Error('Unsupported report schema');
 if (typeof input.version !== 'string' || !idPattern.test(input.version) || typeof input.map !== 'string' || !idPattern.test(input.map)) throw Error('Invalid version or map');
 for (const key of ['rulesVersion','mission']) if (input[key] != null && (typeof input[key] !== 'string' || !idPattern.test(input[key]))) throw Error(`Invalid ${key}`);
 for (const [key, max] of [['seed',4294967295],['wave',100000],['health',10000],['mana',1e12],['simulationSeconds',1e8],['completedWaveCount',100000],['stars',3]]) {
  if (input[key] != null && !within(input[key],max)) throw Error(`Invalid ${key}`);
 }
 if (input.difficulty != null && !['easy','normal','hard'].includes(input.difficulty)) throw Error('Invalid difficulty');
 if (input.mode != null && !['campaign','endless','sandbox'].includes(input.mode)) throw Error('Invalid mode');
 if (input.towerColors != null && (!Array.isArray(input.towerColors) || input.towerColors.length > 5 || input.towerColors.some(x=>!['W','U','B','R','G'].includes(x)))) throw Error('Invalid colors');
 if (input.stats != null && (!isObject(input.stats) || Object.values(input.stats).some(x=>!within(x,1e13)))) throw Error('Invalid statistics');
 for (const [key, limit] of [['towers',96],['soldTowers',128],['waveHistory',100],['castLog',500],['leakLog',500],['waveCalls',1500],['bossLog',500]]) {
  const collection=input[key];
  if (collection != null && (!Array.isArray(collection) || collection.length>limit || collection.some(item=>!isObject(item)))) throw Error(`Invalid ${key}`);
 }
 if(input.commander!=null&&(!isObject(input.commander)||typeof input.commander.id!=='string'||!idPattern.test(input.commander.id)))throw Error('Invalid commander');
 let nodes = 0;
 function clean(value, depth = 0) {
  if (++nodes > 50000 || depth > 10) throw Error('Report too complex');
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 1e15) return value;
  if (typeof value === 'string' && value.length <= 256 && /^[\p{L}\p{N}\p{Zs} .,!?:;()'’—+*/%#≤≥&–×\-]*$/u.test(value)) return value;
  if (Array.isArray(value) && value.length <= 1500) return value.map(item=>clean(item,depth+1));
  if (isObject(value) && Object.keys(value).length <= 256) {
   const out = Object.create(null);
   for (const [key, item] of Object.entries(value)) {
    if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,95}$/u.test(key) || ['__proto__','prototype','constructor'].includes(key)) throw Error('Invalid report key');
    if (['email','ua','nameEmail','playerName','userAgent','errors','credentials'].includes(key)) continue;
    out[key] = clean(item,depth+1);
   }
   return out;
  }
  throw Error('Invalid report field');
 }
 // Manual reports may contain UA, screen pixels, stack traces and unrelated export metadata.
 const report = Object.fromEntries(Object.entries(input).filter(([key])=>fields.has(key)).map(([key,value])=>[key,clean(value)]));
 if (new TextEncoder().encode(JSON.stringify(report)).length > MAX_REPORT_BYTES) throw Error('Report too large');
 return report;
}

export function outcomeOf(report) {
 if (report.phase === 'won') return 'victory';
 if (report.phase === 'lost') return report.mode === 'endless' ? 'endless-complete' : 'defeat';
 return 'incomplete';
}
export function validateEnvelope(body) {
 if (!isObject(body) || typeof body.id !== 'string' || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(body.id)) throw Error('Invalid run ID');
 const report = validateReport(body.report);
 const outcome = outcomeOf(report);
 if (body.outcome === 'abandoned' && outcome === 'incomplete' && report.wave > 0) return {id:body.id,report,outcome:'abandoned'};
 if (body.outcome !== outcome || outcome === 'incomplete') throw Error('Invalid outcome');
 return {id:body.id,report,outcome};
}
