export const dashboard=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>ARCHEMANCY · Balance Center</title><link rel="stylesheet" href="/archemancy/balance/style.css"><script src="/archemancy/balance/app.js" defer></script></head><body><main>
<header class="masthead"><div><p>ARCHEMANCY</p><h1>Balance Center</h1></div><a href="/archemancy/">Back to the game</a></header>
<div id="run-sources" class="run-sources" role="tablist" aria-label="Run source">
 <button id="source-lab" type="button" role="tab" data-source="lab" aria-selected="true" aria-controls="source-panel">Game Lab Runs</button>
 <button id="source-production" type="button" role="tab" data-source="production" aria-selected="false" aria-controls="source-panel" tabindex="-1">Main Site Runs</button>
 <button id="source-historical" type="button" role="tab" data-source="historical" aria-selected="false" aria-controls="source-panel" tabindex="-1">Historical Runs</button>
 <button id="source-all" type="button" role="tab" data-source="all" aria-selected="false" aria-controls="source-panel" tabindex="-1">All Sources</button>
</div>
<div id="source-panel" class="source-panel" role="tabpanel" aria-labelledby="source-lab" tabindex="0">
<section class="panel controls" aria-labelledby="cohort-title"><div class="row"><h2 id="cohort-title">Cohorts</h2><label><input type="checkbox" id="compare"> Compare two cohorts</label></div><div id="filters" class="cohort-grid"></div><div class="actions"><button id="apply">Apply filters</button><a class="button" id="export-balance">Export Balance Report</a><a id="export-csv">Export section CSV</a><a id="export-raw">Export run page</a></div><p id="status" role="status" aria-live="polite">Loading controls… If this message remains, reload the page or check your browser console.</p></section>
<section id="overview" class="cohort-grid" aria-label="Cohort overview"></section><nav id="tabs" aria-label="Analysis sections"></nav><section id="analysis" class="cohort-grid" aria-label="Balance analysis"></section>
<section class="panel" aria-labelledby="explorer-title"><div class="row"><h2 id="explorer-title">Run explorer</h2><button id="more">Load more</button></div><p>Browse runs matching cohort A. Select two for a side-by-side report.</p><div id="runs"></div><div id="run-detail" class="cohort-grid"></div></section>
<section id="historical-imports" class="panel" aria-labelledby="import-title" hidden><h2 id="import-title">Historical imports</h2><p>Import up to 20 JSON reports (individual files or an array), within 1 MB. Existing records are deduplicated.</p><input id="file" type="file" multiple accept="application/json,.json,.txt" aria-label="Battle report JSON files"><button id="import">Import selected reports</button><p id="import-status" role="status"></p></section>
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
 let source='lab',active='missions',cohorts=[],appliedQueries=[],cursor=0,runEpoch=0,refreshEpoch=0,detailEpoch=0,selected=[];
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
 for(const [id,name] of Object.entries(names)){
  const b=el('button',name,{type:'button','aria-pressed':String(id===active)});b.onclick=()=>{active=id;for(const tab of $('tabs').children)tab.setAttribute('aria-pressed',String(tab===b));renderAnalysis();exports();};$('tabs').append(b);
 }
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
 function renderOverview(){
  $('overview').replaceChildren(...cohorts.map((cohort,i)=>{
   const panel=card('Cohort '+['A','B'][i]);
   const total=cohort.coverage.total;
   panel.append(el('p',\`\${total.toLocaleString()} runs\${cohort.truncated?' · detailed analysis uses the latest '+cohort.sampleSize:''}\`));
   if(!cohort.sampleSize){
    const environment=cohort.filters.environment;
    const message=environment==='lab'||environment==='production'?\`No \${sourceLabels[environment]} runs match these filters.\`:'No runs match these filters.';
    panel.append(el('p',message));
   }else panel.append(el('p',Object.entries(cohort.filters).map(([key,value])=>\`\${fields[key]||key} · \${key==='environment'?(sourceLabels[value]??value):value}\`).join(' · '),{class:'note'}));
   const sourceCounts=new Map();
   for(const group of cohort.coverage.groups)sourceCounts.set(group.environment,(sourceCounts.get(group.environment)||0)+group.count);
   if(sourceCounts.size>1)panel.append(el('p',[...sourceCounts].map(([source,n])=>\`\${sourceLabels[source]??source} \${n.toLocaleString()}\`).join(' · '),{class:'note'}));
   if(cohort.coverage.truncated)panel.append(el('p','Source subtotals omit additional version and outcome groups.',{class:'note'}));
   for(const version of cohort.byRulesVersion){
    panel.append(el('h3',version.key));const grid=el('div',null,{class:'metrics'});
    for(const key of ['winRate','defeatRate','abandonRate','perfect','endlessCompleted','averageWave','health','duration','mana']){
     const tile=el('div');tile.append(el('span',caption(key)),el('strong',format(version[key],key)));grid.append(tile);
    }
    panel.append(grid);
    if(version.winRate!=null){
     const bar=el('meter',null,{min:'0',max:'1',value:version.winRate,'aria-label':'Victory rate'});
     panel.append(bar,el('p',\`\${version.wins} victories across \${version.decided} decided runs · 95% interval \${format(version.interval,'interval')}\`,{class:'note'}));
    }
   }
   panel.append(el('p',cohort.limitations.join(' '),{class:'note'}));return panel;
  }));
 }
 function renderAnalysis(){
  $('analysis').replaceChildren(...cohorts.map((cohort,i)=>{
   const panel=card(names[active]+' · '+['A','B'][i]);
   if(active==='versions'||!cohort.byRulesVersion.length)panel.append(table(cohort.byRulesVersion.map(v=>({rules:v.key,n:v.n,wins:v.wins,winRate:v.winRate,interval:v.interval,perfect:v.perfect,abandoned:v.abandoned}))));
   if(active==='versions'&&cohort.versionSignals?.length){
    panel.append(el('h3','Observed patch differences'),table(cohort.versionSignals));
   }
   if(active!=='versions')for(const version of cohort.byRulesVersion){
    panel.append(el('h3',version.key));
    if(active==='flags'){
     if(!version.flags.length)panel.append(el('p','No signal met the investigation thresholds.'));
     for(const flag of version.flags){const box=el('section',null,{class:'flag'});box.append(el('h4',flag.type),el('p',\`\${flag.n} runs · \${flag.confidence}\`),el('p',Object.entries(flag.evidence).map(([k,v])=>caption(k)+' '+(typeof v==='object'?JSON.stringify(v):v)).join(' · ')),el('p',flag.investigation),el('p',flag.confounders.join(' · '),{class:'note'}));panel.append(box);}
    }else panel.append(table(version[active]||[]));
   }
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
   if(epoch===refreshEpoch)$('status').textContent='Filters applied.';
  }catch(error){if(epoch===refreshEpoch)$('status').textContent=error.message;}
 }
 async function loadMore(){
  const epoch=++runEpoch;$('more').disabled=true;
  try{
   const query=new URLSearchParams(appliedQueries[0]);query.set('after',cursor);
   const data=await get(qs('runs',query));if(epoch!==runEpoch)return;cursor=data.next;
   for(const row of data.runs){
    const b=el('button',\`#\${row.seq} · \${row.report.mission||row.report.map} · \${row.outcome} · \${sourceLabels[row.environment]??row.environment} · \${row.received_at.slice(0,10)}\`);
    b.onclick=()=>inspect(row.seq);$('runs').append(b);
   }
   if(!data.runs.length&&!$('runs').childElementCount)$('runs').append(el('p','No matching reports.'));
   $('more').disabled=!data.hasMore;
  }catch(error){if(epoch===runEpoch){$('status').textContent=error.message;$('more').disabled=false;}}
 }
 async function inspect(id){
  selected=selected.includes(id)?selected.filter(x=>x!==id):[...selected.slice(-1),id];const epoch=++detailEpoch;
  try{
   const runs=await Promise.all(selected.map(id=>get(base+'run/'+id)));if(epoch!==detailEpoch)return;
   $('run-detail').replaceChildren(...runs.map(run=>{const panel=card('Run '+run.seq);panel.append(el('p',run.environment+' · '+run.outcome+' · unverified'));
    const metadata={map:run.report.map,mission:run.report.mission,version:run.report.version,rules:run.report.rulesVersion??run.report.version,difficulty:run.report.difficulty,wave:run.report.wave,health:run.report.health,mana:run.report.mana};
    panel.append(table(Object.entries(metadata).filter(([,v])=>v!=null).map(([field,value])=>({field:caption(field),value}))));
    const waves=el('details');waves.append(el('summary','Wave history'),table((run.report.waveHistory||[]).map(({wave,health,mana,leaks})=>({wave,health,mana,leaks}))));
    const raw=el('details');raw.append(el('summary','Raw report JSON'),el('pre',JSON.stringify(run.report,null,2)));panel.append(waves,raw);return panel;}));
  }catch(error){if(epoch===detailEpoch)$('status').textContent=error.message;}
 }
 $('compare').onchange=()=>{sets[1].hidden=!$('compare').checked;};$('apply').onclick=refresh;$('more').onclick=loadMore;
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
 selectSource(sourceTabs[0]);
})(); } catch (error) { console.error('Balance Center initialization failed', error); const status = document.getElementById('status'); if (status) status.textContent = 'Balance Center could not initialize. Reload or contact the owner.'; }
`;
export const styles=`
:root{color-scheme:dark;font:15px/1.45 system-ui,sans-serif;background:#121e19;color:#f0e9d5;--gold:#f1d59c;--line:#88774b}*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at top,#2a4232,#14231c 70%);min-height:100vh}main{max-width:1320px;margin:auto;padding:clamp(12px,3vw,36px);display:grid;gap:14px}h1,h2,h3,h4,p{margin:0}h1,h2,h3{font-family:Georgia,serif;color:var(--gold)}h1{font-size:clamp(2rem,5vw,3.65rem);line-height:1.02}h2{font-size:1.37rem}h3{font-size:1.08rem;margin:9px 0}a{color:#ffe0a3}button,.button,select,input{font:inherit}button,.button{cursor:pointer;border:1px solid var(--line);border-radius:6px;background:#20382b;color:#fff1d5;padding:.4rem .65rem;text-decoration:none}button:disabled{opacity:.6}button[aria-pressed=true],.run-sources [aria-selected=true],.actions button{background:var(--gold);color:#211c11}a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid #ffecb8;outline-offset:2px}.masthead{display:flex;align-items:center;justify-content:space-between;gap:12px;border:1px solid var(--line);border-radius:12px;padding:clamp(16px,3.4vw,42px);background:linear-gradient(90deg,#102019 9%,#14271fef 34%,#12221aa8 70%,#102019b8),url('/archamancy/assets/atlas/world.webp') center 43%/cover}.masthead p{color:#d1b978;font-weight:700;letter-spacing:.15em}.panel{min-width:0;background:#1b2d24;border:1px solid #766644;border-radius:12px;padding:clamp(10px,2vw,19px);box-shadow:0 4px 20px #0003}.panel p{margin:.35rem 0;color:#d5d7c2}.row,.actions,nav{display:flex;align-items:center;gap:8px 12px;flex-wrap:wrap}.row{justify-content:space-between}.actions{margin-top:8px}.cohort-grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,370px),1fr))}fieldset{min-width:0;border:1px solid #726241;border-radius:8px;margin:0;padding:10px}legend,summary{color:var(--gold);font-weight:600}summary{cursor:pointer}fieldset>details{margin-top:7px}#compare{accent-color:var(--gold)}.filter-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,126px),1fr));gap:7px;margin-top:8px}.filter-grid label{display:grid;gap:2px;font-size:.81rem}input:not([type=checkbox]),select{width:100%;border:1px solid #6d775c;border-radius:4px;background:#14251e;color:inherit;min-height:32px;padding:2px 5px}.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:5px}.metrics div,.flag{padding:8px;border-left:2px solid #c7a269;background:#13251d}.metrics span{display:block;font-size:.73rem;color:#d5d2ba}.metrics strong{font-size:1.15rem;color:#fff4da}.table-wrap{overflow:auto}table{border-collapse:collapse;width:100%;font-size:.78rem}th,td{padding:5px 7px;border-bottom:1px solid #53604c;text-align:left;white-space:nowrap}th button{padding:1px 4px}tr:nth-child(even){background:#24392c}.note{font-size:.78rem}.metrics+meter{width:100%;height:16px;margin-top:10px;accent-color:#c8cd88}meter::-webkit-meter-optimum-value{background:#bec984}meter::-moz-meter-bar{background:#bec984}#run-detail details{margin-top:9px}.flag{margin:6px 0}#runs{display:grid;gap:4px}#runs button{text-align:left}#run-detail{margin-top:10px}pre{max-height:450px;overflow:auto;color:#dceadb;font-size:.75rem}#file{margin:.5rem 0}.run-sources{display:flex;flex-wrap:wrap;gap:6px;padding:5px;border:1px solid #88774b;border-radius:10px;background:#15271e}.run-sources button{flex:1 1 auto;min-height:40px;font-weight:750;padding-inline:12px}.run-sources button:hover:not([aria-selected=true]){background:#2d4838}.source-panel{display:grid;gap:14px;min-width:0}.source-panel:focus-visible{outline:2px solid #ffecb8;outline-offset:4px}
[hidden]{display:none!important}@media(max-width:570px){.masthead{align-items:flex-start;flex-direction:column}main{gap:10px}.panel{border-radius:8px}}
`;
