export const dashboard=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>ARCHEMANCY · Balance Center</title><link rel="stylesheet" href="/archemancy/balance/style.css"><script src="/archemancy/balance/app.js" defer></script></head><body><main>
<header class="masthead"><div><p>ARCHEMANCY</p><h1>Balance Center</h1></div><a href="/archemancy/">Back to the game</a></header>
<div id="run-sources" class="run-sources" role="tablist" aria-label="Run source">
 <button id="source-lab" type="button" role="tab" data-source="lab" aria-selected="false" tabindex="-1" aria-controls="source-panel">Game Lab Runs</button>
 <button id="source-production" type="button" role="tab" data-source="production" aria-selected="false" aria-controls="source-panel" tabindex="-1">Main Site Runs</button>
 <button id="source-historical" type="button" role="tab" data-source="historical" aria-selected="false" aria-controls="source-panel" tabindex="-1">Historical Runs</button>
 <button id="source-all" type="button" role="tab" data-source="all" aria-selected="true" aria-controls="source-panel">All Sources</button>
</div>
<div id="source-panel" class="source-panel" role="tabpanel" aria-labelledby="source-all" tabindex="0">
<section class="panel controls" aria-labelledby="cohort-title"><details id="filter-drawer"><summary id="cohort-title">Filters &amp; comparison</summary><div class="row"><label><input type="checkbox" id="compare"> Compare two groups</label></div><div id="filters" class="cohort-grid"></div><div class="actions"><button id="apply">Apply filters</button></div></details><div class="toolbar"><button id="refresh" type="button">Refresh data</button><details class="export-drawer"><summary>Exports</summary><div class="actions"><a class="button" id="export-balance">Balance report (JSON)</a><a id="export-csv">Section CSV</a><a id="export-raw">Run page JSON</a></div></details></div><p id="status" role="status" aria-live="polite">Loading controls… If this message remains, reload the page or check your browser console.</p></section>
<section id="overview" class="cohort-grid" aria-label="Cohort overview"></section><nav id="tabs" aria-label="Analysis sections"><label for="section-select">Analyze</label><select id="section-select" aria-label="Analysis section"></select></nav><section id="analysis" class="cohort-grid" aria-label="Balance analysis"></section>
<section class="panel" aria-labelledby="explorer-title"><div class="row"><h2 id="explorer-title">Run explorer</h2><button id="more">Load more</button></div><p>Select a run to see its damage breakdown, tower performance and wave charts. Select two to compare.</p><div id="runs"></div><div id="run-detail" class="cohort-grid"></div></section>
<section id="historical-imports" class="panel" aria-labelledby="import-title" hidden><details><summary id="import-title">Import historical reports</summary><p>Import up to 20 JSON reports (individual files or an array), within 1 MB. Existing records are deduplicated.</p><input id="file" type="file" multiple accept="application/json,.json,.txt" aria-label="Battle report JSON files"><button id="import">Import selected reports</button><p id="import-status" role="status"></p></details></section>
</div>
</main></body></html>`;

// Ship a literal browser script: Worker bundlers may inject helpers into function.toString().
export const script=`try { (function mount(){
 const $=id=>document.getElementById(id), base='/archemancy/balance/api/';
 const el=(tag,text,attrs={})=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;for(const [key,value] of Object.entries(attrs))n.setAttribute(key,value);return n;};
 const names={versions:'Versions',environments:'Environments',colors:'Colors',towers:'Towers',commanders:'Commanders',spells:'Spells',enchantments:'Enchantments',missions:'Missions',enemies:'Enemies',waves:'Waves',flags:'Investigation flags'};
 const fields={from:'From',to:'Through',environment:'Environment',version:'Game version',rules:'Rules version',mission:'Mission',map:'Map',season:'Season',seed:'Seed',difficulty:'Difficulty',mode:'Mode',colors:'Mono color',combination:'Color combination',commander:'Commander ID',tower:'Tower',specialization:'Specialization',perk:'Perk ID',relic:'Relic',boon:'Boon',spell:'Spell ID',outcome:'Outcome'};
 const options={environment:['lab','production','all','preview','development','synthetic','historical'],difficulty:['easy','normal','hard'],mode:['campaign','endless','sandbox'],colors:['W','U','B','R','G'],outcome:['victory','defeat','endless-complete','abandoned','incomplete']};
 const sourceLabels={lab:'Game Lab',production:'Main Site',all:'All Sources',preview:'Preview',development:'Development',synthetic:'Synthetic',historical:'Historical'};
 const sourceTabs=[...$('run-sources').children];
 const sets=[], primary=new Set(['from','to','environment','rules','mission','difficulty']);
 let source='all',active='missions',cohorts=[],appliedQueries=[],cursor=0,runEpoch=0,refreshEpoch=0,detailEpoch=0,selected=[];
 for(const name of ['A','B']){
  const group=el('fieldset'), details=el('details'), main=el('div',null,{class:'filter-grid'}), advanced=el('div',null,{class:'filter-grid'});
  group.append(el('legend','Cohort '+name));details.append(el('summary','More filters'));
  for(const [key,label] of Object.entries(fields)){
   const control=options[key]?el('select'):el('input',null,{type:['from','to'].includes(key)?'date':'text',maxlength:'96'});
   control.name=key;if(options[key])for(const value of ['',...options[key]])control.append(el('option',key==='environment'?(sourceLabels[value]??'Choose source'):value||'Any',{value}));
   if(key==='environment')control.value='all';
   const field=el('label',label);field.append(control);(primary.has(key)?main:advanced).append(field);
  }
  details.append(advanced);group.append(main,details);$('filters').append(group);sets.push(group);
 }
 sets[1].hidden=true;
 function queryFor(group){
  const query=new URLSearchParams([...group.querySelectorAll('[name]')].filter(x=>x.value.trim()).map(x=>[x.name,x.value.trim()]));
  if(source!=='all'||!query.has('environment'))query.set('environment',source);
  return query;
 }
 const qs=(path,p)=>base+path+'?'+p;
 async function get(url,options){const result=await fetch(url,options);if(!result.ok)throw Error(result.status===401?'Sign in through the owner Access policy.':\`Request failed (\${result.status}).\`);return result.json();}
 for(const [id,name] of Object.entries(names))$('section-select').append(el('option',name,{value:id}));
 $('section-select').value=active;$('section-select').onchange=()=>{active=$('section-select').value;renderAnalysis();exports();};
 const format=(value,key)=>value==null?'—':Array.isArray(value)?value.map(v=>format(v,key.startsWith('interval')?'winRate':key)).join(' – '):typeof value==='number'?/rate|share|usage/i.test(key)?(value*100).toFixed(1)+'%':new Intl.NumberFormat('en',{maximumFractionDigits:1}).format(value):String(value);
 const caption=key=>key.replace(/([A-Z])/g,' $1').replace(/^./,s=>s.toUpperCase());
 function table(rows){
  if(!rows.length)return el('p','No observations in this cohort.');
  const keys=[...new Set(rows.flatMap(Object.keys))], wrap=el('div',null,{class:'table-wrap'}), t=el('table'), head=el('thead'), tr=el('tr'), data=el('tbody');let order=1,last='';
  for(const key of keys){const th=el('th',null,{scope:'col'}),b=el('button',caption(key));b.onclick=()=>{order=last===key?-order:1;last=key;show([...rows].sort((a,b)=>{if(a[key]==null)return b[key]==null?0:1;if(b[key]==null)return -1;return order*(typeof a[key]==='number'&&typeof b[key]==='number'?b[key]-a[key]:String(a[key]).localeCompare(String(b[key])));}));};th.append(b);tr.append(th);}
  head.append(tr);t.append(head,data);wrap.append(t);show(rows);return wrap;
  function show(ordered){data.replaceChildren(...ordered.map(row=>{const tr=el('tr');for(const key of keys)tr.append(el('td',format(row[key],key)));return tr;}));}
 }
 function card(title){const panel=el('article',null,{class:'panel'});panel.append(el('h2',title));return panel;}

 const titleCase=value=>String(value??'Unknown').replace(/[-_]/g,' ').replace(/\\b\\w/g,c=>c.toUpperCase());
 const versionLabel=value=>String(value).replace(/^0\\.1\\.0-beta\\./,'Beta ');
 const colorNames={W:'White',U:'Blue',B:'Black',R:'Red',G:'Green'};
 const colorLabel=value=>String(value).split('').map(c=>colorNames[c]||c).join(' + ');
 const pickedVersions=[];
 const fmt=(v,key)=>v==null?'—':key==='duration'?format(v,'seconds')+' s':format(v,key);
 function metric(label,value,foot){const node=el('div',null,{class:'metric-tile'});node.append(el('span',label),el('strong',value));if(foot)node.append(el('small',foot));return node;}
 function charts(...items){const grid=el('div',null,{class:'chart-grid'});grid.append(...items);return grid;}
 function chartPicker(grid){const box=el('div',null,{class:'metric-picker'}),items=[...grid.children];if(items.length<=1)return grid;const label=el('label','Chart metric '),select=el('select',null,{'aria-label':'Chart metric'});items.forEach((item,i)=>{select.append(el('option',item.children[0].textContent,{value:String(i)}));item.hidden=i!==0;});select.value='0';select.onchange=()=>{items.forEach((item,i)=>item.hidden=i!==Number(select.value));};label.append(select);box.append(label,grid);return box;}
 function graphPanel(title,subtitle){const box=el('section',null,{class:'chart-panel'});box.append(el('h3',title));if(subtitle)box.append(el('p',subtitle,{class:'note'}));return box;}
 function barChart(title,rows,key,{label=r=>titleCase(r.key),rate=false,sort=true,limit=12,unit='',tone='gold',subtitle='',sample=r=>r.n,toneFor=null}={}){
  const box=graphPanel(title,subtitle);
  const valid=rows.filter(r=>Number.isFinite(r[key])&&r[key]>=0);
  const visible=(sort?[...valid].sort((a,b)=>b[key]-a[key]):valid).slice(0,limit);
  if(!visible.length){box.append(el('p','No measured data for this metric.',{class:'empty-note'}));return box;}
  const max=rate?1:Math.max(1,...visible.map(r=>r[key]));
  for(const row of visible){
   const name=label(row),val=rate?format(row[key],'winRate'):format(row[key],key)+unit;
   const item=el('div',null,{class:'bar-row'}),head=el('div',null,{class:'bar-label'});
   const left=el('span',name);const n=sample(row);if(Number.isFinite(n))left.append(el('small',' · n='+n));
   head.append(left,el('strong',val));
   const meter=el('meter',null,{min:'0',max:String(max),value:String(Math.min(row[key],max)),class:'bar-meter tone-'+(toneFor?toneFor(row):tone),'aria-label':name+' '+val});
   item.append(head,meter);box.append(item);
  }
  if(valid.length>visible.length)box.append(el('p','Showing '+visible.length+' of '+valid.length+' measured entries. Full data below.',{class:'note'}));
  return box;
 }
 function lineChart(title,rows,key,{unit='',maxValue,subtitle='',tone='gold'}={}){
  const box=graphPanel(title,subtitle);
  const points=rows.map(r=>({x:Number(r.key??r.wave),y:r[key]})).filter(p=>Number.isFinite(p.x)).sort((a,b)=>a.x-b.x);
  const data=points.filter(p=>Number.isFinite(p.y)&&p.y>=0);
  if(!data.length){box.append(el('p','No measured data for this metric.',{class:'empty-note'}));return box;}
  const minX=Math.min(...points.map(p=>p.x)),maxX=Math.max(...points.map(p=>p.x)),max=Math.max(maxValue||1,...data.map(p=>p.y));
  const svg=(tag,attrs={},text)=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(text!=null)n.textContent=text;return n;};
  const w=560,h=210,left=60,right=24,top=18,bottom=36;
  const sx=x=>left+(x-minX)/Math.max(1,maxX-minX)*(w-left-right);
  const sy=y=>top+(1-y/max)*(h-top-bottom);
  const chart=svg('svg',{viewBox:'0 0 '+w+' '+h,class:'line-chart tone-'+tone,role:'img','aria-label':title+' by wave, minimum '+format(Math.min(...data.map(p=>p.y)),key)+', maximum '+format(Math.max(...data.map(p=>p.y)),key)});
  for(let i=0;i<=4;i++){const value=max*i/4,y=sy(value);chart.append(svg('line',{x1:left,y1:y,x2:w-right,y2:y,class:'chart-gridline'}),svg('text',{x:left-8,y:y+4,'text-anchor':'end',class:'chart-axis'},format(value,key)));}
  const ticks=[...new Set([minX,...[.25,.5,.75].map(q=>Math.round(minX+(maxX-minX)*q)),maxX])];
  for(const tick of ticks)chart.append(svg('text',{x:sx(tick),y:h-15,'text-anchor':'middle',class:'chart-axis'},'W'+tick));
  let segment=[];
  const flush=()=>{if(segment.length>1)chart.append(svg('polyline',{points:segment.map(p=>sx(p.x)+','+sy(p.y)).join(' '),class:'chart-line',fill:'none'}));segment=[];};
  for(const p of points){if(!Number.isFinite(p.y)||p.y<0){flush();continue;}segment.push(p);}flush();
  for(const p of data){const dot=svg('circle',{cx:sx(p.x),cy:sy(p.y),r:3.2,class:'chart-dot'});dot.append(svg('title',{},'Wave '+p.x+': '+format(p.y,key)+unit));chart.append(dot);}
  box.append(chart,el('p','Wave '+data[0].x+': '+format(data[0].y,key)+unit+' → Wave '+data.at(-1).x+': '+format(data.at(-1).y,key)+unit,{class:'note'}));
  return box;
 }
 function dataDetails(rows,label='Full data table'){const details=el('details',null,{class:'data-details'});details.append(el('summary',label),table(rows));return details;}
 const versionOrder=(a,b)=>String(b.key).localeCompare(String(a.key),undefined,{numeric:true});
 function chosenVersion(cohort,i){const versions=[...cohort.byRulesVersion].sort(versionOrder);return versions.find(v=>v.key===pickedVersions[i])||versions[0];}
 function selectedGraphs(version,section){
  const rows=version[section]||[], common={sample:r=>r.n};
  const bar=(title,key,opts={})=>barChart(title,rows,key,{...common,...opts});
  if(section==='colors')return charts(bar('Win rate by color','winRate',{label:r=>colorLabel(r.key),rate:true,tone:'green',subtitle:'Decided runs; n includes all outcomes.'}),bar('Average damage','damage',{label:r=>colorLabel(r.key)}),bar('Damage per mana','damagePerMana',{label:r=>colorLabel(r.key)}),bar('Mana remaining','mana',{label:r=>colorLabel(r.key),tone:'blue'}));
  if(section==='towers')return charts(bar('Damage per mana','damagePerMana',{subtitle:'Average per tower instance; not normalized for position or upgrades.',sample:r=>r.instances}),bar('Average damage','averageDamage',{sample:r=>r.instances}),bar('Active-window DPS','activeDps',{sample:r=>r.instances,subtitle:'Only available when recorded.'}),bar('Lifetime DPS','lifetimeDps',{sample:r=>r.instances}),bar('Build popularity','usage',{rate:true,tone:'blue',subtitle:'Share of runs using the tower family.'}),bar('Support: average blocking seconds','blockingSeconds',{tone:'green',sample:r=>r.instances}),bar('Support: average mana generated','mana',{tone:'blue',sample:r=>r.instances}),bar('Support: average healing','healing',{tone:'green',sample:r=>r.instances}));
  if(section==='commanders')return charts(bar('Win rate when selected','winRate',{rate:true,tone:'green'}),bar('Average direct damage','directDamage'),bar('Average passive bonus damage','passiveDamage',{subtitle:'Already included in other damage totals.'}),bar('Average army damage','armyDamage'),bar('Average mana income','income',{tone:'blue'}));
  if(section==='spells')return charts(bar('Total casts','casts',{tone:'blue'}),bar('Average damage','damage'),bar('Average healing','healing',{tone:'green'}),bar('Average mana spent','manaSpent'));
  if(section==='enemies')return charts(bar('Observed leak rate','leakShare',{rate:true,tone:'red',subtitle:'Leaks divided by killed + leaked; surviving enemies excluded.'}),bar('Enemies leaked','leaked',{tone:'red'}),bar('Enemies killed','killed',{tone:'green'}),bar('Enemies remaining','remaining',{tone:'blue'}));
  if(section==='missions')return charts(bar('Win rate by mission / difficulty','winRate',{rate:true,tone:'green'}),bar('Average final mana','mana',{tone:'blue'}),bar('Average defeat wave','defeatWave',{tone:'red'}),bar('Average early wave calls','earlyCalls'));
  if(section==='waves')return charts(lineChart('Health remaining',rows,'health',{maxValue:20,tone:'green',subtitle:'Mean of recorded wave-completion snapshots.'}),lineChart('Mana reserves',rows,'mana',{tone:'blue'}),lineChart('Damage attributed to wave',rows,'damageToWave'),lineChart('Enemies leaked from wave',rows,'leaksFromWave',{tone:'red'}),lineChart('Cumulative spending',rows,'cumulativeSpending',{tone:'blue'}));
  if(section==='enchantments')return charts(bar('Average tower damage','towerDamage'),bar('Average death-effect damage','deathDamage',{tone:'red'}),bar('Average mana income','manaIncome',{tone:'blue'}),bar('Win rate when selected','winRate',{rate:true,tone:'green'}));
  if(section==='environments')return charts(bar('Recorded runs','n',{tone:'blue',sample:()=>null}),bar('Win rate','winRate',{rate:true,tone:'green'}));
  return charts();
 }

 function renderOverview(){
  $('overview').replaceChildren(...cohorts.map((cohort,i)=>{
   const panel=card(cohorts.length===1?'Overview':'Cohort '+['A','B'][i]+' overview');
   const total=cohort.coverage.total;
   const versions=[...cohort.byRulesVersion].sort(versionOrder);
   const current=chosenVersion(cohort,i);
   const coverage=cohort.coverage.groups||[];
   const counts=new Map();for(const group of coverage)counts.set(group.outcome,(counts.get(group.outcome)||0)+group.count);
   const victories=counts.get('victory')||0,defeats=counts.get('defeat')||0;
   const complete=!cohort.coverage.truncated;
   const grid=el('div',null,{class:'metrics headline-metrics'});
   grid.append(metric('Recorded runs',format(total,'n')),metric('Victories',complete?format(victories,'n'):'—'),metric('Defeats',complete?format(defeats,'n'):'—'),metric('Overall observed win rate',complete&&victories+defeats?format(victories/(victories+defeats),'winRate'):'—','Descriptive across versions'));
   panel.append(grid);
   if(!cohort.sampleSize){panel.append(el('p','No runs match these filters. Try another source or reset filters.',{class:'empty-note'}));return panel;}
   panel.append(el('p','Detailed metrics use '+cohort.sampleSize+' of '+total+' matching reports'+(cohort.truncated?' (latest sample).':'.')+' All runs are client-reported and unverified.',{class:'note'}));
   const outcomes=[...counts].map(([key,n])=>({key,n}));const sources=new Map();for(const row of coverage)sources.set(row.environment,(sources.get(row.environment)||0)+row.count);
   const sourceRows=[...sources].map(([key,n])=>({key,n}));
   if(complete)panel.append(charts(barChart('Run outcomes',outcomes,'n',{sample:()=>null,toneFor:r=>r.key==='victory'?'green':r.key==='defeat'?'red':'gold'}),barChart('Runs by source',sourceRows,'n',{sample:()=>null,tone:'blue',label:r=>sourceLabels[r.key]||r.key})));
   const versionCharts=el('details',null,{class:'data-details'});versionCharts.append(el('summary','Version comparison charts'),charts(barChart('Win rate by rules version',versions,'winRate',{rate:true,sort:false,limit:12,tone:'green',label:r=>versionLabel(r.key),sample:r=>r.decided,subtitle:'n = decided runs; small samples are not evidence of balance.'}),barChart('Runs in each rules version',versions,'n',{sort:false,limit:12,tone:'blue',sample:()=>null,label:r=>versionLabel(r.key)})));panel.append(versionCharts);
   if(current){
    const header=el('div',null,{class:'row version-heading'}),label=el('label','Detailed rules version '),select=el('select',null,{'aria-label':'Detailed rules version cohort '+(i+1)});
    for(const v of versions)select.append(el('option',versionLabel(v.key)+' · '+v.n+' runs',{value:v.key}));
    select.value=current.key;select.onchange=()=>{pickedVersions[i]=select.value;renderOverview();renderAnalysis();};
    label.append(select);header.append(el('h3','Version detail'),label);panel.append(header);
    const detail=el('div',null,{class:'metrics'});
    for(const [key,name] of [['winRate','Win rate'],['perfect','Perfect victories'],['averageWave','Average wave'],['health','Average final health'],['duration','Average duration'],['mana','Average final mana']])detail.append(metric(name,fmt(current[key],key)));
    const versionDetails=el('details',null,{class:'data-details'});versionDetails.append(el('summary','Detailed version statistics'),detail);if(current.interval)versionDetails.append(el('p',current.wins+' wins / '+current.decided+' decided runs · 95% interval '+format(current.interval,'interval'),{class:'note'}));panel.append(versionDetails);
   }
   const note=el('details',null,{class:'data-details'});note.append(el('summary','Measurement notes'),el('p',cohort.limitations.join(' '),{class:'note'}));panel.append(note);return panel;
  }));
 }

 function renderAnalysis(){
  $('analysis').replaceChildren(...cohorts.map((cohort,i)=>{
   const panel=card(names[active]+(cohorts.length>1?' · '+['A','B'][i]:''));const versions=[...cohort.byRulesVersion].sort(versionOrder);
   if(!versions.length){panel.append(el('p','No observations in this cohort.',{class:'empty-note'}));return panel;}
   if(active==='versions'){
    panel.append(charts(barChart('Win rate by rules version',versions,'winRate',{rate:true,sort:false,tone:'green',label:r=>versionLabel(r.key),sample:r=>r.decided}),barChart('Perfect victories by rules version',versions,'perfect',{sort:false,label:r=>versionLabel(r.key)})));
    panel.append(dataDetails(versions.map(v=>({rules:v.key,n:v.n,wins:v.wins,defeats:v.defeats,winRate:v.winRate,interval:v.interval,perfect:v.perfect,abandoned:v.abandoned})),'Version comparison table'));
    if(cohort.versionSignals?.length)panel.append(el('h3','Observed patch differences'),table(cohort.versionSignals));return panel;
   }
   const version=chosenVersion(cohort,i);
   panel.append(el('p',versionLabel(version.key)+' · '+version.n+' reports. Change the detailed rules version in Overview.',{class:'note'}));
   if(active==='flags'){
    if(!version.flags.length)panel.append(el('p','No signal met the investigation thresholds. This does not establish balanced gameplay.',{class:'empty-note'}));
    for(const flag of version.flags){const box=el('section',null,{class:'flag'});box.append(el('h4',flag.type),el('p',flag.n+' runs · '+flag.confidence),el('p',Object.entries(flag.evidence).map(([k,v])=>caption(k)+' '+(typeof v==='object'?JSON.stringify(v):v)).join(' · ')),el('p',flag.investigation),el('p',flag.confounders.join(' · '),{class:'note'}));panel.append(box);}
   }else{panel.append(chartPicker(selectedGraphs(version,active)),dataDetails(version[active]||[]));}
   return panel;
  }));
 }
 function exports(){
  if(!appliedQueries.length)return;
  const query=new URLSearchParams(appliedQueries[0]),balance=new URLSearchParams(query);
  if(appliedQueries[1])balance.set('compare',appliedQueries[1].toString());
  $('export-balance').href=qs('export/balance',balance);$('export-raw').href=qs('export/raw',query);query.set('section',active==='flags'?'versions':active);$('export-csv').href=qs('export/csv',query);}
 async function refresh(){
  const epoch=++refreshEpoch; ++runEpoch;++detailEpoch;
  const requestedQueries=sets.filter(g=>!g.hidden).map(queryFor);
  appliedQueries=[];cohorts=[];selected=[];cursor=0;
  for(const id of ['overview','analysis','runs','run-detail'])$(id).replaceChildren();
  for(const id of ['export-balance','export-csv','export-raw'])$(id).removeAttribute('href');
  $('more').disabled=true;
  $('status').textContent='Loading balance data…';
  try{
   const results=await Promise.all(requestedQueries.map(query=>get(qs('summary',query))));
   if(epoch!==refreshEpoch)return;
   cohorts=results;appliedQueries=requestedQueries;exports();renderOverview();renderAnalysis();await loadMore();
   if(epoch===refreshEpoch){$('status').textContent='Filters applied.';$('status').setAttribute('title','Updated '+new Date().toLocaleString());}
  }catch(error){if(epoch===refreshEpoch)$('status').textContent=error.message;}
 }
 async function loadMore(){
  const epoch=++runEpoch;$('more').disabled=true;
  try{
   const query=new URLSearchParams(appliedQueries[0]);query.set('after',cursor);
   const data=await get(qs('runs',query));if(epoch!==runEpoch)return;cursor=data.next;
   for(const row of [...data.runs].reverse()){
    const b=el('button',null,{class:'run-card',type:'button','aria-pressed':'false'});const report=row.report, heading=el('span',null,{class:'run-heading'});heading.append(el('strong',titleCase(report.mission||report.map)),el('span',titleCase(row.outcome),{class:'run-outcome '+(row.outcome==='victory'?'victory':row.outcome==='defeat'?'defeat':'neutral')}));b.append(heading,el('span',[('#'+row.seq),versionLabel(report.version),titleCase(report.difficulty||'Unknown'),sourceLabels[row.environment]||row.environment].join(' · '),{class:'run-meta'}),el('span',[report.health==null?null:'Health '+report.health,report.wave==null?null:'Wave '+report.wave,report.stats?.damage==null?null:format(report.stats.damage,'damage')+' damage'].filter(Boolean).join(' · '),{class:'run-meta'}));b.setAttribute('data-run',String(row.seq));
    b.onclick=()=>inspect(row.seq);$('runs').append(b);
   }
   if(!data.runs.length&&!$('runs').childElementCount)$('runs').append(el('p','No matching reports.'));
   $('more').disabled=!data.hasMore;
  }catch(error){if(epoch===runEpoch){$('status').textContent=error.message;$('more').disabled=false;}}
 }
 async function inspect(id){
  selected=selected.includes(id)?selected.filter(x=>x!==id):[...selected.slice(-1),id];for(const button of $('runs').children)if(button.getAttribute('data-run'))button.setAttribute('aria-pressed',String(selected.includes(Number(button.getAttribute('data-run')))));const epoch=++detailEpoch;
  try{
   const runs=await Promise.all(selected.map(id=>get(base+'run/'+id)));if(epoch!==detailEpoch)return;
   $('run-detail').replaceChildren(...runs.map(run=>{const panel=card('Run '+run.seq);panel.append(el('p',run.environment+' · '+run.outcome+' · unverified'));
    const metadata={map:run.report.map,mission:run.report.mission,version:run.report.version,rules:run.report.rulesVersion??run.report.version,difficulty:run.report.difficulty,wave:run.report.wave,health:run.report.health,mana:run.report.mana};
    panel.append(table(Object.entries(metadata).filter(([,v])=>v!=null).map(([field,value])=>({field:caption(field),value}))));
    const report=run.report, history=report.waveHistory||[], builds=[...(report.towers||[]),...(report.soldTowers||[])].map(t=>({...t,key:(t.specialization||t.kind)+' · Pad '+t.pad}));const stats=report.stats||{};const sources=[['towerDamage','Towers'],['troopDamage','Troops'],['deathDamage','Death effects'],['spellDamage','Spells'],['commanderDamage','Commander'],['hazardDamage','Hazards']].map(([key,label])=>({key:label,value:stats[key]}));panel.append(chartPicker(charts(barChart('Recorded damage by source',sources,'value',{sample:()=>null,label:r=>r.key}),barChart('Tower damage by build',builds,'damage',{sample:()=>null,label:r=>r.key}),barChart('Damage per mana by build',builds.map(t=>({...t,efficiency:t.invested>0&&Number.isFinite(t.damage)?t.damage/t.invested:null})),'efficiency',{sample:()=>null,label:r=>r.key}),lineChart('Health by wave',history,'health',{maxValue:20,tone:'green'}),lineChart('Mana by wave',history,'mana',{tone:'blue'}),lineChart('Cumulative damage by wave',history,'damage'))));const waves=dataDetails(history.map(({wave,health,mana,leaks,damage})=>({wave,health,mana,leaks,damage})),'Wave history');
    const raw=el('details');raw.append(el('summary','Raw report JSON'),el('pre',JSON.stringify(run.report,null,2)));panel.append(waves,raw);return panel;}));
  }catch(error){if(epoch===detailEpoch)$('status').textContent=error.message;}
 }
 $('compare').onchange=()=>{sets[1].hidden=!$('compare').checked;};$('apply').onclick=()=>{$('filter-drawer').open=false;void refresh();};$('refresh').onclick=refresh;$('more').onclick=loadMore;
 function selectSource(tab){
  source=tab.dataset.source;
  for(const item of sourceTabs){
   item.setAttribute('aria-selected',String(item===tab));
   item.tabIndex=item===tab?0:-1;
  }
  $('source-panel').setAttribute('aria-labelledby',tab.id);
  $('historical-imports').hidden=source!=='all'&&source!=='historical';
  for(const group of sets)group.querySelector('[name="environment"]').closest('label').hidden=source!=='all';
  void refresh();
 }
 sourceTabs.forEach((tab,index)=>{
  tab.onclick=()=>{if(tab.dataset.source!==source)selectSource(tab);};
  tab.onkeydown=event=>{
   const next={ArrowRight:(index+1)%sourceTabs.length,ArrowLeft:(index+sourceTabs.length-1)%sourceTabs.length,Home:0,End:sourceTabs.length-1}[event.key];
   if(next==null)return;
   event.preventDefault();
   sourceTabs[next].focus();
   selectSource(sourceTabs[next]);
  };
 });
 $('import').onclick=async()=>{
  const files=[...$('file').files];const status=$('import-status');
  if(!files.length||files.length>20||files.reduce((a,f)=>a+f.size,0)>1000000){status.textContent='Select 1–20 files totaling under 1 MB.';return;}
  const items=[];const names=[];let skipped=0;
  for(const file of files){try{const parsed=JSON.parse(await file.text()), reports=Array.isArray(parsed)?parsed:[parsed];for(const [i,report] of reports.entries()){items.push(report);names.push(file.name+(Array.isArray(parsed)?' #'+(i+1):''));}}catch{skipped++;}}
  if(items.length>20){status.textContent='Select at most 20 reports per import.';return;}
  if(!items.length){status.textContent='None of the supplied files contained readable JSON.';return;}
  try{const response=await get(base+'import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(items)});status.replaceChildren(...response.result.map(r=>el('div',names[r.index]+' · '+r.status)));if(skipped)status.append(el('div',\`\${skipped} unreadable files skipped.\`));await refresh();}
  catch(error){status.textContent=error.message;}
 };
 selectSource(sourceTabs.find(tab=>tab.dataset.source==='all'));
})(); } catch (error) { console.error('Balance Center initialization failed', error); const status = document.getElementById('status'); if (status) status.textContent = 'Balance Center could not initialize. Reload or contact the owner.'; }
`;
export const styles=`
:root{color-scheme:dark;font:15px/1.45 system-ui,sans-serif;background:#121e19;color:#f0e9d5;--gold:#f1d59c;--line:#88774b}*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at top,#2a4232,#14231c 70%);min-height:100vh}main{max-width:1320px;margin:auto;padding:clamp(12px,3vw,36px);display:grid;gap:14px}h1,h2,h3,h4,p{margin:0}h1,h2,h3{font-family:Georgia,serif;color:var(--gold)}h1{font-size:clamp(2rem,5vw,3.65rem);line-height:1.02}h2{font-size:1.37rem}h3{font-size:1.08rem;margin:9px 0}a{color:#ffe0a3}button,.button,select,input{font:inherit}button,.button{cursor:pointer;border:1px solid var(--line);border-radius:6px;background:#20382b;color:#fff1d5;padding:.4rem .65rem;text-decoration:none}button:disabled{opacity:.6}button[aria-pressed=true],.run-sources [aria-selected=true],.actions button{background:var(--gold);color:#211c11}a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #ffecb8;outline-offset:2px}.masthead{display:flex;align-items:center;justify-content:space-between;gap:12px;border:1px solid var(--line);border-radius:12px;padding:clamp(16px,3.4vw,42px);background:linear-gradient(90deg,#102019 9%,#14271fef 34%,#12221aa8 70%,#102019b8),url('/archamancy/assets/atlas/world.webp') center 43%/cover}.masthead p{color:#d1b978;font-weight:700;letter-spacing:.15em}.panel{min-width:0;background:#1b2d24;border:1px solid #766644;border-radius:12px;padding:clamp(10px,2vw,19px);box-shadow:0 4px 20px #0003}.panel p{margin:.35rem 0;color:#d5d7c2}.row,.actions,nav{display:flex;align-items:center;gap:8px 12px;flex-wrap:wrap}.row{justify-content:space-between}.actions{margin-top:8px}.cohort-grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,370px),1fr))}fieldset{min-width:0;border:1px solid #726241;border-radius:8px;margin:0;padding:10px}legend,summary{color:var(--gold);font-weight:600}summary{cursor:pointer}fieldset>details{margin-top:7px}#compare{accent-color:var(--gold)}.filter-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,126px),1fr));gap:7px;margin-top:8px}.filter-grid label{display:grid;gap:2px;font-size:.81rem}input:not([type=checkbox]),select{width:100%;border:1px solid #6d775c;border-radius:4px;background:#14251e;color:inherit;min-height:32px;padding:2px 5px}.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:5px}.metrics div,.flag{padding:8px;border-left:2px solid #c7a269;background:#13251d}.metrics span{display:block;font-size:.73rem;color:#d5d2ba}.metrics strong{font-size:1.15rem;color:#fff4da}.table-wrap{overflow:auto}table{border-collapse:collapse;width:100%;font-size:.78rem}th,td{padding:5px 7px;border-bottom:1px solid #53604c;text-align:left;white-space:nowrap}th button{padding:1px 4px}tr:nth-child(even){background:#24392c}.note{font-size:.78rem}.metrics+meter{width:100%;height:16px;margin-top:10px;accent-color:#c8cd88}meter::-webkit-meter-optimum-value{background:#bec984}meter::-moz-meter-bar{background:#bec984}#run-detail details{margin-top:9px}.flag{margin:6px 0}#runs{display:grid;gap:4px}#runs button{text-align:left}#run-detail{margin-top:10px}pre{max-height:450px;overflow:auto;color:#dceadb;font-size:.75rem}#file{margin:.5rem 0}.run-sources{display:flex;flex-wrap:wrap;gap:6px;padding:5px;border:1px solid #88774b;border-radius:10px;background:#15271e}.run-sources button{flex:1 1 auto;min-height:40px;font-weight:750;padding-inline:12px}.run-sources button:hover:not([aria-selected=true]){background:#2d4838}.source-panel{display:grid;gap:14px;min-width:0}.source-panel:focus-visible{outline:2px solid #ffecb8;outline-offset:4px}
[hidden]{display:none!important}@media(max-width:570px){.masthead{align-items:flex-start;flex-direction:column}main{gap:10px}.panel{border-radius:8px}}

/* Data-first Balance Center: no inline styles or chart dependencies. */
main{max-width:1480px;gap:18px}.source-panel{gap:18px}.masthead{padding:28px 34px;min-height:130px}.panel{padding:20px;background:#1a2b23;border-color:#485c4c;box-shadow:0 3px 14px #0002}.panel h2{font-size:1.35rem}.panel h3{font-size:1rem;color:#ead9b0}.panel p.note,.note{color:#bbcbbd;line-height:1.55;font-size:.81rem}.controls fieldset{border-color:#485c4c}.filter-grid{gap:10px;grid-template-columns:repeat(auto-fit,minmax(min(100%,145px),1fr))}.filter-grid label{font-size:.78rem;color:#c6d0c6}.filter-grid input,.filter-grid select{min-height:37px}.actions{gap:8px 16px}.actions a:not(.button){font-size:.82rem}.metrics{grid-template-columns:repeat(auto-fit,minmax(min(100%,130px),1fr));gap:10px;margin:12px 0}.metrics .metric-tile{padding:14px 12px;border:1px solid #425648;border-radius:8px;background:#12251c;min-width:0}.metric-tile span{font-size:.75rem;color:#bdcdbf;font-weight:650;line-height:1.35}.metrics .metric-tile strong{font-size:clamp(1.3rem,2.2vw,1.75rem);font-variant-numeric:tabular-nums;display:block;line-height:1.2;margin-top:5px;color:#fff3d6}.metric-tile small{display:block;color:#a5b9aa;font-size:.65rem;margin-top:5px}.headline-metrics{grid-template-columns:repeat(4,minmax(0,1fr))}.chart-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:14px;margin:12px 0}.chart-panel{min-width:0;background:#11251c;border:1px solid #415548;border-radius:9px;padding:16px 17px}.chart-panel h3{margin:0 0 6px;font-family:system-ui,sans-serif;font-weight:700;font-size:.94rem}.chart-panel p{margin:0 0 8px}.chart-panel .bar-row{margin-top:13px}.bar-label{display:flex;align-items:baseline;justify-content:space-between;gap:8px;font-size:.79rem;line-height:1.35}.bar-label span{overflow-wrap:anywhere;min-width:0;color:#d5e1d6}.bar-label small{font-size:.67rem;color:#a5b7aa;white-space:nowrap}.bar-label strong{color:#fff3d6;white-space:nowrap;font-variant-numeric:tabular-nums}.bar-meter{display:block;width:100%;height:10px;appearance:none;margin-top:6px;border:0;border-radius:8px;background:#2a4134;overflow:hidden;--series:#e0b96d}.tone-green{--series:#80c59c}.tone-red{--series:#e39279}.tone-blue{--series:#82b1d0}.tone-gold{--series:#e0b96d}.bar-meter::-webkit-meter-bar{background:#2a4134;border:0;border-radius:8px;height:10px}.bar-meter::-webkit-meter-optimum-value,.bar-meter::-webkit-meter-suboptimum-value,.bar-meter::-webkit-meter-even-less-good-value{background:var(--series);border-radius:8px}.bar-meter::-moz-meter-bar{background:var(--series);border-radius:8px}.line-chart{width:100%;height:auto;display:block;overflow:visible;--series:#e0b96d}.line-chart.tone-green{--series:#80c59c}.line-chart.tone-blue{--series:#82b1d0}.line-chart.tone-red{--series:#e39279}.chart-gridline{stroke:#3c5143;stroke-width:1}.chart-axis{font-size:11px;fill:#c6d3c7;font-family:system-ui,sans-serif}.chart-line{stroke:var(--series);stroke-width:2.7;stroke-linecap:round;stroke-linejoin:round}.chart-dot{fill:var(--series);stroke:#11251c;stroke-width:1}.version-heading{border-top:1px solid #405348;padding-top:13px;margin-top:16px}.version-heading label{font-size:.78rem;color:#c5d1c5;min-width:min(100%,235px)}.version-heading select{display:block;margin-top:4px;min-height:37px}.data-details{border-top:1px solid #405348;margin-top:14px;padding-top:12px}.data-details summary{font:650 .83rem system-ui,sans-serif;color:#e3cb91}.data-details[open] summary{margin-bottom:12px}.table-wrap{border:1px solid #43584a;border-radius:7px}table{font-size:.82rem}th,td{padding:8px 10px}th button{font-size:.76rem;background:transparent;border:0;color:#e3cb91;text-align:left}.empty-note{padding:14px 0;color:#aabfaf!important;font-size:.86rem}#tabs{gap:6px;padding:8px;border:1px solid #485c4c;border-radius:10px;background:#14271e}#tabs button{font-size:.8rem;padding:8px 10px;border-color:transparent}#tabs button[aria-pressed=true]{border-color:#e0b96d}#runs{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr));gap:9px;margin-top:14px}#runs .run-card{min-width:0;padding:13px;background:#12251c;border:1px solid #485d4f;border-radius:9px;display:grid;gap:7px;color:#f0e9d5}#runs .run-card:hover,#runs .run-card[aria-pressed=true]{border-color:#f1d59c;background:#263c2e}.run-heading{display:flex;justify-content:space-between;align-items:baseline;gap:8px}.run-heading strong{font-size:.88rem;color:#f1dfba;overflow-wrap:anywhere}.run-outcome{font-size:.68rem;font-weight:700;white-space:nowrap}.run-outcome.victory{color:#90d3ab}.run-outcome.defeat{color:#f2a28b}.run-outcome.neutral{color:#d9c89f}.run-meta{font-size:.72rem;color:#c0cfc2;line-height:1.4}#run-detail{margin-top:16px}#run-detail>.panel{background:#172b20}#run-detail .chart-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr))}@media(max-width:760px){.headline-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.masthead{padding:20px}.panel{padding:14px}.chart-panel{padding:13px}.chart-grid{gap:10px}.run-sources button{flex:1 1 45%}.version-heading label{width:100%}}


/* Compact owner workflow: short overview, opt-in details, metric selectors. */
main{max-width:1160px;padding:clamp(10px,2vw,24px);gap:10px}.source-panel{gap:10px}.masthead{min-height:0;padding:14px 20px}.masthead h1{font-size:clamp(1.65rem,3vw,2.3rem)}.masthead p{font-size:.65rem}.panel{padding:12px 15px;border-radius:9px}.panel h2{font-size:1.1rem}.run-sources{padding:3px;gap:4px}.run-sources button{min-height:32px;font-size:.78rem;padding:5px 9px}.controls{display:grid;gap:7px}.controls>details>summary{font-size:.84rem}.controls>details[open]{padding-bottom:8px}.toolbar{display:flex;align-items:center;gap:14px;flex-wrap:wrap}.toolbar button{font-size:.8rem;padding:5px 11px}.export-drawer summary{font-size:.8rem}.export-drawer .actions{margin-top:5px}.controls #status{margin:0;font-size:.76rem;color:#a9c0ae}.metrics{gap:7px;margin:8px 0}.metrics .metric-tile{padding:8px 10px}.metrics .metric-tile strong{font-size:1.35rem;margin-top:2px}.metric-tile small{margin-top:2px}.chart-grid{margin:8px 0;gap:8px;grid-template-columns:repeat(2,minmax(0,1fr))}.chart-panel{padding:10px 12px}.chart-panel h3{font-size:.83rem;margin:0 0 4px}.chart-panel .bar-row{margin-top:7px}.bar-meter{height:7px;margin-top:4px}.bar-meter::-webkit-meter-bar{height:7px}.chart-panel .note{font-size:.72rem}.data-details{margin-top:8px;padding-top:8px}.version-heading{margin-top:8px;padding-top:8px}.version-heading select{min-height:30px;margin-top:2px}.version-heading label{min-width:180px}#tabs{padding:7px 12px;display:flex;align-items:center;gap:10px}#tabs label,.metric-picker>label{font-size:.78rem;font-weight:700;color:#d5c49e}#tabs select{width:auto;min-width:180px;min-height:32px}.metric-picker>label{display:flex;align-items:center;gap:10px;margin:5px 0}.metric-picker select{width:auto;max-width:100%;min-height:32px}.metric-picker .chart-grid{grid-template-columns:1fr}.metric-picker .chart-panel{max-width:100%}.metric-picker .line-chart{max-height:220px}.metric-picker .bar-row{max-width:900px}#runs{grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:5px;margin-top:8px;max-height:300px;overflow:auto}#runs .run-card{padding:8px 10px;gap:3px}.run-meta{font-size:.68rem}.run-heading strong{font-size:.82rem}#run-detail{margin-top:8px}.panel .empty-note{padding:5px 0}.panel p.note{font-size:.75rem}@media(max-width:600px){.chart-grid{grid-template-columns:1fr}.headline-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.metric-picker>label{display:grid;gap:4px}.metric-picker select,#tabs select{width:100%}.panel{padding:10px}.version-heading label{width:100%}}

`;
