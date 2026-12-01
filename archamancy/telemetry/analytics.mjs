const finite = value => Number.isFinite(value)?value:null;
const avg = values => {const numbers=values.filter(Number.isFinite);return numbers.length?numbers.reduce((a,b)=>a+b,0)/numbers.length:null;};
const median = values => {const n=values.filter(Number.isFinite).sort((a,b)=>a-b);return n.length?(n[Math.floor((n.length-1)/2)]+n[Math.floor(n.length/2)])/2:null;};
const fraction=(n,d)=>d>0?n/d:null;
const won=row=>row.outcome==='victory';
const towersOf=report=>[...(report.towers||[]),...(report.soldTowers||[])];
const sum = values => values.filter(Number.isFinite).reduce((total,value)=>total+value,0);
const averageRate=(rows,numerator,denominator)=>avg(rows.map(r=>Number.isFinite(numerator(r))?fraction(numerator(r),denominator(r)):null));
const settled = rows => rows.filter(row=>['victory','defeat'].includes(row.outcome));
export function wilson(wins,n){if(!n)return null;const z=1.96,p=wins/n,den=1+z*z/n,center=(p+z*z/(2*n))/den,range=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n)/den;return [Math.max(0,center-range),Math.min(1,center+range)];}
function grouped(rows, key, summary){
 const groups=new Map();
 for(const row of rows){const id=key(row);if(id==null)continue;if(!groups.has(id))groups.set(id,[]);groups.get(id).push(row);}
 return [...groups].map(([key,cohort])=>({key,...summary(cohort)})).sort((a,b)=>b.n-a.n||a.key.localeCompare(b.key));
}
function outcomes(rows){
 const decided=settled(rows);
 const wins=decided.filter(won).length, perfect=decided.filter(row=>won(row)&&Number.isFinite(row.report.health)&&row.report.health===(row.report.telemetry?.startingHealth??20)).length;
 return {n:rows.length,decided:decided.length,wins,winRate:fraction(wins,decided.length),interval:wilson(wins,decided.length),perfect,
  defeats:decided.length-wins,defeatRate:fraction(decided.length-wins,decided.length),abandoned:rows.filter(r=>r.outcome==='abandoned').length,abandonRate:fraction(rows.filter(r=>r.outcome==='abandoned').length,rows.length),endlessCompleted:rows.filter(r=>r.outcome==='endless-complete').length};
}
function towerRows(rows){
 const members=rows.flatMap(run=>towersOf(run.report).filter(t=>typeof t.kind==='string').map(tower=>({run,tower})));
 return grouped(members,x=>x.tower.kind,set=>{
  const data=set.map(x=>x.tower),runs=[...new Set(set.map(x=>x.run))];
  return {...outcomes(runs),instances:data.length,usage:fraction(runs.length,rows.length),medianDamage:median(data.map(t=>t.damage)),averageDamage:avg(data.map(t=>t.damage)),
   damagePerMana:avg(data.map(t=>Number.isFinite(t.damage)?fraction(t.damage,t.invested):null)),
   lifetimeDps:avg(set.map(({run,tower:t})=>Number.isFinite(t.builtTick)?fraction(t.damage,((t.soldTick??run.report.simulationSeconds*10)-t.builtTick)/10):null)),
   activeDps:avg(data.map(t=>fraction(t.damage,t.activeCombatTicks/10))),averageKills:avg(data.map(t=>t.kills)),healing:avg(data.map(t=>t.healing)),mana:avg(data.map(t=>t.mana)),
   blockingSeconds:avg(data.map(t=>t.blockedSeconds)),control:avg(data.map(t=>t.control)),waveBuilt:avg(data.map(t=>t.builtWave)),bossDamage:avg(data.map(t=>t.bossDamage)),
   flyingDamage:avg(data.map(t=>t.flyingDamage)),enemyDamage:JSON.stringify(Object.fromEntries([...new Set(data.flatMap(t=>Object.keys(t.damageByEnemy||{})))].sort().map(kind=>[kind,sum(data.map(t=>t.damageByEnemy?.[kind]))]))),
   troopLosses:avg(data.map(t=>t.troopLosses)),deathDamage:avg(data.map(t=>t.deathDamage)),splashDamage:avg(data.map(t=>t.splashDamage)),burnDamage:avg(data.map(t=>t.burnDamage)),upgradedRate:fraction(data.filter(t=>t.tier>1).length,data.length)};
 });
}
function spellRows(rows){
 const keys=new Set(rows.flatMap(({report})=>Object.keys(report.cardCasts||{})));
 return [...keys].map(key=>{
  const set=rows.filter(r=>Object.hasOwn(r.report.cardCasts||{},key));
  const metric=field=>avg(set.map(r=>r.report.telemetry?.spells?.[key]?.[field]));
  return {key,...outcomes(set),usage:fraction(set.length,rows.length),casts:sum(set.map(r=>r.report.cardCasts[key])),damage:avg(set.map(r=>r.report.telemetry?.spellDamage?.[key])),
   manaSpent:metric('manaSpent'),manaGenerated:metric('mana'),healing:metric('healing'),control:metric('control'),draws:metric('draws'),troops:metric('troops'),sacrifices:metric('sacrifices'),
   upgradedRuns:set.filter(r=>r.report.kit?.upgrades?.[key]>0).length};
 }).sort((a,b)=>b.casts-a.casts||a.key.localeCompare(b.key));
}
function enemyRows(rows){
 const keys=new Set(rows.flatMap(({report})=>['enemyKills','enemyLeaks','remainingEnemies'].flatMap(field=>Object.keys(report[field]||{})).concat(Object.keys(report.telemetry?.enemySpawned||{}))));
 return [...keys].map(key=>{
  const tracked=rows.filter(r=>Object.hasOwn(r.report.telemetry?.enemySpawned||{},key)),spawned=sum(tracked.map(r=>r.report.telemetry.enemySpawned[key]));
  const set=rows.filter(r=>tracked.includes(r)||['enemyKills','enemyLeaks','remainingEnemies'].some(field=>Object.hasOwn(r.report[field]||{},key)));
  const killed=sum(set.map(r=>r.report.enemyKills?.[key])),leaked=sum(set.map(r=>r.report.enemyLeaks?.[key]));
  const metric=field=>avg(tracked.map(r=>r.report.telemetry?.enemies?.[key]?.[field]));
  return {key,n:set.length,spawned:tracked.length?spawned:null,killed,leaked,remaining:sum(set.map(r=>r.report.remainingEnemies?.[key])),
   leakShare:fraction(leaked,killed+leaked),healthAtSpawn:fraction(sum(tracked.map(r=>r.report.telemetry.enemies?.[key]?.spawnHealth)),spawned),speed:metric('speed'),armor:metric('armor'),
   resistance:metric('resistance'),innateHealing:metric('regenerated'),immunities:metric('immuneHits'),towerDamage:metric('towerDamage'),spellDamage:metric('spellDamage')};
 }).sort((a,b)=>b.leaked-a.leaked||b.killed-a.killed||a.key.localeCompare(b.key));
}
function enchantmentRows(rows){
 const instances=rows.flatMap(run=>towersOf(run.report).filter(t=>Array.isArray(t.enchantments)&&t.enchantments.length).map(tower=>({run,tower})));
 return grouped(instances,x=>x.tower.enchantments.slice().sort().join(' + '),set=>{
  const builds=set.map(x=>x.tower),runs=[...new Set(set.map(x=>x.run))];
  return {...outcomes(runs),instances:builds.length,towerDamage:avg(builds.map(t=>t.damage)),deathDamage:avg(builds.map(t=>t.deathDamage)),
   summons:avg(builds.map(t=>t.summons)),investment:avg(builds.map(t=>t.invested)),manaIncome:avg(builds.map(t=>t.mana))};
 });
}
function waveRows(rows){
 return grouped(rows.flatMap(r=>(r.report.waveHistory||[]).filter(w=>Number.isFinite(w.wave)).map(w=>({...w,metrics:r.report.telemetry?.waves?.[w.wave]}))),w=>String(w.wave),set=>({
  n:set.length,mana:avg(set.map(w=>w.mana)),health:avg(set.map(w=>w.health)),damageToWave:avg(set.map(w=>w.metrics?.damage)),
  leaksFromWave:avg(set.map(w=>w.metrics?.leaks)),healthLost:avg(set.map(w=>w.metrics?.healthLost)),activeSeconds:avg(set.map(w=>Number.isFinite(w.tick)&&Number.isFinite(w.metrics?.startTick)?(w.tick-w.metrics.startTick)/10:null)),
  earlyCallRate:avg(set.map(w=>typeof w.metrics?.early==='boolean'?Number(w.metrics.early):null)),cumulativeSpending:avg(set.map(w=>w.spent))
 })).sort((a,b)=>Number(a.key)-Number(b.key));
}
function investigationFlags(rows,key,filters,towers,commanders){
 const flags=[];
 const add=(type,n,evidence,investigation,interval=null)=>flags.push({type,n,evidence,investigation,interval,filters,rulesVersion:key,confidence:interval?'95% Wilson interval for observed rate':'Descriptive signal',confounders:['Difficulty and mission mix','Unlocks, player skill and progression','Repeated runs may be correlated','Client reports are unverified']});
 if(rows.length<20)return flags;
 const wealthy=rows.filter(r=>r.report.wave>=15&&r.report.mana>=1000);
 if(wealthy.length>=8)add('Late mana reserves',rows.length,{qualifying:wealthy.length,condition:'Wave 15+ and at least 1000 unspent mana'},'Compare earn and spend by wave and tower coverage on the same mission and difficulty.',wilson(wealthy.length,rows.length));
 for(const group of [...towers,...commanders])if(group.decided>=12&&group.interval[0]>.65)add('High observed success',group.decided,{choice:group.key,winRate:group.winRate},'Compare same-version builds against matched difficulty, mission, wave and upgrades before attributing an advantage.',group.interval);
 for(const group of towers)if(group.n<=2)add('Low observed tower use',rows.length,{tower:group.key,runs:group.n},'Check unlocks, role coverage, cost and build timing. Compare support using income, control and healing.');
 const attributed=rows.filter(r=>r.report.stats?.damage>0);
 const shareFlags=[
  ['Death-trigger concentration',r=>r.report.stats?.deathDamage,'Check Funeral and Resonance together. Match troop losses, sacrifice counts and time each tower was active.'],
  ['Splash tower damage concentration',r=>sum(towersOf(r.report).filter(t=>t.currentStats?.splashRadius>0).map(t=>t.damage)),'Check Inferno Cannon burn and splash separately under matched builds and area density.']
 ];
 for(const [type,observe,next] of shareFlags){
  const hits=attributed.filter(r=>observe(r)/r.report.stats.damage>=.45);
  if(attributed.length>=20&&hits.length>=8)add(type,attributed.length,{qualifying:hits.length,minimumDamageShare:.45},next,wilson(hits.length,attributed.length));
 }
 for(const stack of enchantmentRows(rows)){
  if(!stack.key.includes(' + ')||stack.decided<12||stack.interval[0]<=.65)continue;
  add('Enchantment stack success',stack.decided,{stack:stack.key,winRate:stack.winRate,instances:stack.instances,deathDamage:stack.deathDamage},
   'Compare the same tower, placement, commander and upgrades between no enchantment, single enchantment, and layered enchantments.',stack.interval);
 }
 const compared=grouped(settled(rows),r=>[r.report.mission||r.report.map,r.report.difficulty,r.report.onslaught?'onslaught':'timed'].join(' / '),set=>({n:set.length,set}));
 for(const group of compared){
  const early=group.set.filter(r=>r.report.stats?.earlyCalls>0),standard=group.set.filter(r=>r.report.stats?.earlyCalls===0);
  if(early.length<10||standard.length<10)continue;
  const a=outcomes(early),b=outcomes(standard);
  if(a.interval[0]>b.interval[1])add('Early-call cohort advantage',group.n,{cohort:group.key,early:{n:a.n,rate:a.winRate,interval:a.interval},standard:{n:b.n,rate:b.winRate,interval:b.interval}},'Match roster and tower placement for both groups. Compare source-attributed damage for concurrent waves.');
 }
 const difficulty=grouped(settled(rows),r=>r.report.mission||r.report.map,set=>({n:set.length,set}));
 for(const group of difficulty){
  const easy=outcomes(group.set.filter(r=>r.report.difficulty==='easy')),hard=outcomes(group.set.filter(r=>r.report.difficulty==='hard'));
  if(easy.n>=10&&hard.n>=10&&hard.interval[0]>easy.interval[1])add('Difficulty inversion',group.n,
   {mission:group.key,easy:{n:easy.n,winRate:easy.winRate,interval:easy.interval},hard:{n:hard.n,winRate:hard.winRate,interval:hard.interval}},
   'Check the same mission with the same roster, perks and early-call policy on both difficulties.');
 }
 for(const group of enemyRows(rows))if(group.killed+group.leaked>=30&&group.n>=8&&group.leakShare>=.35)add('Enemy counterplay',group.n,{enemy:group.key,leakShare:group.leakShare,leaked:group.leaked,killed:group.killed},'Filter by mono-color and inspect immunity, air coverage and towers present on the originating wave.');
 return flags;
}
function analyzeVersion(rows,key,filters){
 const counts=outcomes(rows),towers=towerRows(rows),commanders=grouped(rows,r=>r.report.commander?.id,set=>({...outcomes(set),directDamage:avg(set.map(r=>r.report.commander.damage)),armyDamage:avg(set.map(r=>r.report.commander.armyDamage)),income:avg(set.map(r=>r.report.commander.income)),tokens:avg(set.map(r=>r.report.commander.tokenProduction)),blockingSeconds:avg(set.map(r=>Number.isFinite(r.report.commander.blockingTicks)?r.report.commander.blockingTicks/10:null)),deaths:avg(set.map(r=>r.report.commander.deaths)),passiveDamage:avg(set.map(r=>r.report.commander.passiveDamage))}));
 const recent=rows.slice(0,8).map(r=>({id:r.seq,map:r.report.map,environment:r.environment,outcome:r.outcome}));
 const core={key,...counts,averageWave:avg(rows.map(r=>r.report.wave)),health:avg(rows.map(r=>r.report.health)),duration:avg(rows.map(r=>r.report.simulationSeconds)),mana:avg(rows.map(r=>r.report.mana)),
  environments:grouped(rows,r=>r.environment,outcomes),colors:grouped(rows,r=>r.report.towerColors?.slice().sort().join('')||'none',set=>({...outcomes(set),damage:avg(set.map(r=>r.report.stats?.damage)),damagePerMana:averageRate(set,r=>r.report.stats?.damage,r=>r.report.stats?.spent),mana:avg(set.map(r=>r.report.mana)),flyingDamage:avg(set.map(r=>r.report.stats?.flyingDamage))})),
  towers,commanders,spells:spellRows(rows),enchantments:enchantmentRows(rows),enemies:enemyRows(rows),
  missions:grouped(rows,r=>`${r.report.mission||r.report.map} / ${r.report.difficulty||'unknown'}`,set=>({...outcomes(set),defeatWave:avg(set.filter(r=>r.outcome==='defeat').map(r=>r.report.wave)),firstLeakSeconds:avg(set.map(r=>Number.isFinite(r.report.leakLog?.[0]?.tick)?r.report.leakLog[0].tick/10:null)),mana:avg(set.map(r=>r.report.mana)),earlyCalls:avg(set.map(r=>r.report.stats?.earlyCalls))})),
  waves:waveRows(rows),recent};
 return {...core,flags:investigationFlags(rows,key,filters,towers,commanders)};
}
export function compareVersions(versions){
 const reliable=versions.filter(v=>v.decided>=12&&v.interval);
 const results=[];
 for(const [index,a] of reliable.entries())for(const b of reliable.slice(index+1)){
  if(a.interval[0]>b.interval[1]||b.interval[0]>a.interval[1])results.push({a:a.key,b:b.key,nA:a.decided,nB:b.decided,rateA:a.winRate,rateB:b.winRate,intervalA:a.interval,intervalB:b.interval,
   investigation:'Compare matched cohorts across the two versions, then inspect the patch notes and wave failures. Player progression and sample mix may explain the change.'});
 }
 return results;
}
export function analyze(rows,filters={},truncated=false){
 const byRulesVersion=grouped(rows,r=>r.report.rulesVersion||r.report.version,(group)=>({n:group.length,group})).map(({key,group})=>analyzeVersion(group,key,filters));
 return {schema:1,filters,sampleSize:rows.length,truncated,byRulesVersion,versionSignals:compareVersions(byRulesVersion),limitations:['Client-reported observations are unverified.','Rates use victory and defeat; abandons and endless outcomes are counted separately.','Unknown historical fields are omitted from averages.','Enemy leak share uses killed + leaked enemies as its denominator.','Newest matching sample is capped. Compare like-for-like filters across cohorts.']};
}
