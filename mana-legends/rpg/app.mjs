import { ACHIEVEMENTS, CAMPAIGN, CHAPTER, COLORS, ELEMENTS, HEROES, RARITY, cardReference, portrait } from './data.mjs';
import { MAX_LEVEL, RULES_VERSION, createBattle, levelFor, stat } from './combat.mjs';
import { LEGACY_KEY, PITY_AT, SAVE_KEY, acquire, battleParty, chance, checkedSeed, decode, fresh, saveParty, store, summon, unlocked,
  updateSettings, upgrade, victory } from './save.mjs';
import { h, small, button, link, actionRow, img, screenHead, external, download } from './dom.mjs';
import { mountBattle } from './battle.mjs';
import { stage } from './stage.mjs';
import { makeSound } from './sound.mjs';

const main=document.querySelector('main');
const modal=document.querySelector('dialog');
const announce=document.querySelector('#toast');
const sound=makeSound();
const repo=store(localStorage);
const keys=Object.keys(HEROES);
const SESSION='mana-legends-rpg-session';
const screens=['home','campaign','heroes','party','summoning','spellbook','achievements','settings','battle'];
const chapterIndex=new Map(CAMPAIGN.map((entry,index)=>[entry.id,index]));
let save=null,session=null,error=null,cleanup=()=>{},modalCleanup=()=>{},views={},toastTimer;
let formationDraft=null,formationSlot=0,spellId=keys[0],selectA=keys[0],selectB=keys[1];
let busy=false;

const phaseColor=(id)=>COLORS[HEROES[id].identity[0]].tint;
const art=key=>new URL('../assets/rpg/'+key+'.webp',import.meta.url).href;
const checkpoint=s=>{try{if(s)sessionStorage.setItem(SESSION,JSON.stringify(s));else sessionStorage.removeItem(SESSION);}catch{/* Battles remain playable in memory. */}};
function restoreSession(){
  try{
    const raw=sessionStorage.getItem(SESSION);
    if(!raw||raw.length>30000)return null;
    const battle=JSON.parse(raw);
    if(battle.version!==RULES_VERSION||!/^[a-z0-9-]{1,58}$/.test(battle.receipt)||
       !Array.isArray(battle.actions)||battle.actions.length>360)return null;
    createBattle(battle.setup);
    return battle;
  }catch{return null;}
}
function report(message){
  clearTimeout(toastTimer);
  announce.textContent=message;announce.hidden=false;
  toastTimer=setTimeout(()=>{announce.hidden=true;},3050);
}
function closeDialog(){
  modalCleanup();modalCleanup=()=>{};
  if(modal.open)modal.close();
}
modal.addEventListener('close',()=>{if(!modal.open){modalCleanup();modalCleanup=()=>{};}});
function dialog(title,...body){
  closeDialog();
  modal.replaceChildren(
    h('div',{class:'dialog-head'},h('h2',{id:'dialog-title'},title),button('Close',closeDialog,'quiet')),
    h('div',{class:'dialog-body'},body));
  modal.showModal();
}
function setHeader(route){
  document.body.classList.toggle('in-battle',route==='battle');
  document.body.classList.toggle('no-motion',save?.settings.motion===false);
  for(const a of document.querySelectorAll('[data-screen]')){
    if(a.dataset.screen===route)a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  }
  document.querySelector('#seal-count').textContent=String(save?.seals??0);
}
function open(){
  try{
    save=repo.open();
    error=null;
  }catch(e){error=e.message;}
}
function navigate(){const route=location.hash.slice(1);if(route!=='main')render();}
window.addEventListener('hashchange',navigate);
window.addEventListener('storage',event=>{
  if(event.key!==SAVE_KEY)return;
  const route=location.hash.slice(1);
  if(route==='battle'){open();setHeader('battle');return;}
  open();render();
});
window.addEventListener('pointerdown',()=>sound.unlock(),{once:true});
function route(to){
  if(location.hash==='#'+to)render();
  else location.hash=to;
}
function screen(node){main.replaceChildren(h('section',{class:'shell view'},node));}
function render(){
  const requested=location.hash.slice(1);
  const current=screens.includes(requested)?requested:'home';
  closeDialog();cleanup();cleanup=()=>{};
  setHeader(current);
  if(error||!save){recovery();return;}
  if(current!=='battle')sound.change(current==='summoning'?'gate':null);
  views[current]();
}
async function update(change,after){
  if(busy)return;
  busy=true;
  try{
    const result=await repo.transact(change);
    save=result.s||result;
    setHeader(location.hash.slice(1));
    after?.(result);
  }catch(e){report(e.message);}
  finally{busy=false;}
}
function recovery(){
  screen([
    screenHead('Recover progress','The browser could not open the current save. '+(error||'')),
    actionRow(
      button('Export saved data',()=>download('mana-legends-recovery.json',localStorage.getItem(SAVE_KEY)||''),'quiet'),
      button('Import saved data',()=>{
        const input=h('input',{type:'file',accept:'.json,application/json',onChange:async event=>{
          try{save=repo.replace(decode(await event.target.files[0].text()));error=null;render();}
          catch(e){report(e.message);}
        }});
        dialog('Import RPG save',input);
      },'quiet'),
      button('Start a new journey',()=>dialog('Replace this save?',h('p',{},'Export a copy first if you want to keep the existing data.'),
        button('Replace save',()=>{
          try{save=repo.replace(fresh(checkedSeed(),localStorage.getItem(LEGACY_KEY)));error=null;render();}
          catch(e){report(e.message);}
        },'primary')),'primary')),
  ]);
}
function teamStrip(){
  return h('div',{class:'party-strip'},save.party.map(id=>h('a',{href:'#heroes',title:HEROES[id].name},
    img(portrait(id)),h('span',{},HEROES[id].name.split(' ')[0]),h('small',{},'Lv. '+levelFor(save.owned[id].xp)))));
}
function home(){
  const next=CAMPAIGN.find(stage=>!save.victories.includes(stage.id))||CAMPAIGN.at(-1);
  screen([
    h('section',{class:'home-hero'},
      h('div',{class:'home-copy'},small('DEEP CUTS GAME LAB'),
        h('h1',{},'Mana ',h('em',{},'Legends')),
        h('p',{},'Assemble your party. Cross the shattered causeway and seal the breach beyond it.'),
        actionRow(link(save.victories.length?'Continue campaign':'Begin campaign','#campaign','primary'),
          link('Planar Gate','#summoning','quiet')))),
    h('section',{class:'home-below'},
      h('div',{},small('CAMPAIGN'),h('h2',{},CHAPTER.title),h('p',{},next.name+' · '+save.victories.length+' of '+CAMPAIGN.length+' encounters cleared'),
        link('Open campaign','#campaign','text-link')),
      h('div',{},h('div',{class:'section-line'},h('h2',{},'Your party'),link('Edit formation','#party','text-link')),teamStrip())),
    save.legacy>0&&h('p',{class:'migration-note'},'Your earlier Mana Legends playtest contributed starting rewards. Its save remains stored separately.'),
  ]);
}
function campaign(){
  screen([
    h('section',{class:'chapter-banner'},h('div',{},small(CHAPTER.plane),h('h1',{},CHAPTER.title),h('p',{},CHAPTER.description)),
      h('aside',{},h('strong',{},save.victories.length+' / '+CAMPAIGN.length),small('Encounters cleared'))),
    session&&h('div',{class:'session-note'},h('span',{},'Encounter in progress'),link('Resume battle','#battle','primary')),
    h('div',{class:'chapter-list'},CAMPAIGN.map((entry,index)=>{
      const cleared=save.victories.includes(entry.id);
      const open=unlocked(save,index);
      return h('article',{class:'encounter-row '+entry.field+(cleared?' cleared':'')},
        h('div',{class:'encounter-icon','aria-hidden':'true'},entry.kind==='Boss'?'✦':entry.kind==='Elite'?'◈':'◇'),
        h('div',{class:'encounter-name'},small(entry.kind+(cleared?' · Cleared':'')),h('h2',{},entry.name),h('p',{},entry.description)),
        h('span',{class:'encounter-reward'},cleared?'Replay':'◈ '+entry.seals+' seals'),
        button(open?(cleared?'Replay encounter':'Enter battle'):'Locked',()=>newBattle(entry.id),open?'primary':'quiet',
          {disabled:!open,'aria-label':open?'Enter '+entry.name:entry.name+' locked'}));
    }))
  ]);
}
function newBattle(id){
  if(!unlocked(save,chapterIndex.get(id)))return;
  const start=()=>{
    const seed=checkedSeed();
    session={version:RULES_VERSION,receipt:id+'-'+seed.toString(36)+'-'+Date.now().toString(36),
      setup:{stageId:id,party:battleParty(save),seed},actions:[]};
    checkpoint(session);route('battle');
  };
  if(session)dialog('Start this encounter?',h('p',{},'Your current battle will end.'),button('Start encounter',start,'primary'));
  else start();
}
function battle(){
  if(!session){
    screen([screenHead('No active encounter','Choose an encounter to take your party into battle.'),link('Campaign','#campaign','primary')]);
    return;
  }
  try{
    cleanup=mountBattle(main,session,{
      settings:save.settings,sound,dialog,
      onCheckpoint:checkpoint,onError:report,onExit:()=>route('campaign'),
      onComplete:async (state,id)=>{
        if(state.result==='victory'){
          const result=await repo.transact(s=>victory(s,state,id));
          save=result.s;session=null;checkpoint(null);setHeader('battle');return result.reward;
        }
        session=null;checkpoint(null);return null;
      },
    });
  }catch(e){session=null;checkpoint(null);report(e.message);route('campaign');}
}
function heroBadge(id){
  const spec=HEROES[id];
  return h('span',{class:'color-id',style:'--energy:'+phaseColor(id)},[...spec.identity].map(c=>COLORS[c].label).join(' / '));
}
function heroTile(id,options={}){
  const u=HEROES[id];
  const data=save.owned[id];
  const label=options.label||u.name+(data?'':' · Recruitable');
  return h('button',{type:'button',onClick:options.click||(()=>inspectHero(id)),class:'hero-tile'+(data?'':' unowned')+(options.selected?' chosen':''),
    'aria-label':label,'aria-pressed':options.selected==null?null:String(options.selected),style:'--energy:'+phaseColor(id),disabled:options.disabled},
    img(portrait(id),{loading:'lazy'}),
    h('span',{class:'tile-rarity'},u.rarity),
    h('span',{class:'tile-info'},heroBadge(id),h('strong',{},u.name),h('span',{},u.role),
      h('small',{},data?'Level '+levelFor(data.xp):'Recruitable')));
}
function heroes(){
  screen([
    screenHead('Heroes',Object.keys(save.owned).length+' of '+keys.length+' heroes recruited.',button('Compare heroes',compare,'quiet')),
    h('div',{class:'hero-grid'},keys.map(id=>heroTile(id))),
  ]);
}
function formatStats(stats){
  const labels={hp:'Health',attack:'Attack',magic:'Magic',defense:'Defense',resist:'Resistance',speed:'Speed'};
  return h('dl',{class:'stat-grid'},Object.entries(stats).map(([key,n])=>h('div',{},h('dt',{},labels[key]),h('dd',{},n))));
}
function spellLine(item){
  return h('li',{class:'spell-line',style:'--energy:'+ELEMENTS[item.element].tint},
    h('div',{},h('strong',{},item.name),h('span',{},ELEMENTS[item.element].label+' · '+(item.cooldown?item.cooldown+' turn cooldown':'Basic attack'))),
    h('p',{},item.description),external('Card reference',cardReference(item.reference)));
}
function modelDisplay(id){
  const canvas=h('canvas',{'aria-hidden':'true'});
  const unit=h('div',{class:'dossier-art',style:'--energy:'+phaseColor(id)},canvas);
  requestAnimationFrame(()=>{
    if(!unit.isConnected)return;
    const instance=stage(canvas,{preview:true,motion:save.settings.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches,
      quality:save.settings.quality,field:'crossing'});
    instance.refresh({units:[{id:'preview',kind:id,hero:true,side:'party',slot:0,hp:1}],active:null});
    if(canvas.dataset.renderer==='sprites')unit.append(img(new URL('../assets/rpg/unit-'+id+'.webp',import.meta.url).href));
    modalCleanup=()=>instance.close();
  });
  return unit;
}
function inspectHero(id){
  const spec=HEROES[id];
  const info=save.owned[id];
  const level=info?levelFor(info.xp):1;
  const rankCost=info?18+info.upgrade*12:0;
  dialog(spec.name,h('div',{class:'dossier'},
    modelDisplay(id),
    h('div',{class:'dossier-data'},h('div',{class:'dossier-tags'},heroBadge(id),small(spec.role),small(spec.rarity)),h('p',{},spec.lore),
      info&&h('p',{class:'dossier-level'},'Level '+level+' · Spell rank '+(info.upgrade+1)+' / 4'),
      info&&level<MAX_LEVEL&&h('progress',{max:82,value:info.xp%82,'aria-label':'Experience toward next level'}),
      formatStats(stat(spec.stats,level)),
      info?actionRow(
        button(level===MAX_LEVEL?'Maximum level':'Train · 22 echoes',()=>update(s=>upgrade(s,id,'level'),()=>inspectHero(id)),'quiet',
          {disabled:level>=MAX_LEVEL||save.echoes<22}),
        button(info.upgrade===3?'Fully upgraded':'Upgrade spells · '+rankCost+' echoes',()=>update(s=>upgrade(s,id,'ability'),()=>inspectHero(id)),'quiet',
          {disabled:info.upgrade===3||save.echoes<rankCost})):
        actionRow(button('Recruit · 75 echoes',()=>update(s=>acquire(s,id),()=>inspectHero(id)),'primary',{disabled:save.echoes<75})),
      h('p',{},'Magic character reference ',external(spec.reference,cardReference(spec.reference))))),
    h('div',{class:'passive'},small('Passive'),h('strong',{},spec.passive.name),h('p',{},spec.passive.description)),
    h('ul',{class:'spell-list'},[spec.basic,...spec.spells,spec.signature].map(spellLine)));
}
function compare(){
  function select(value,onChange,aria){
    const node=h('select',{'aria-label':aria,onChange:e=>{onChange(e.target.value);compare();}},
      keys.map(id=>h('option',{value:id,selected:id===value},HEROES[id].name)));
    return node;
  }
  function column(id){
    const spec=HEROES[id];
    return h('div',{class:'compare-col'},img(portrait(id)),h('strong',{},spec.name),heroBadge(id),
      formatStats(stat(spec.stats,save.owned[id]?levelFor(save.owned[id].xp):1)),
      h('p',{},spec.role),small('Signature'),h('strong',{},spec.signature.name),h('p',{},spec.signature.description));
  }
  dialog('Compare heroes',h('div',{class:'compare-controls'},select(selectA,v=>selectA=v,'First hero'),select(selectB,v=>selectB=v,'Second hero')),
    h('div',{class:'compare-grid'},column(selectA),column(selectB)));
}
function party(){
  const selection=formationDraft||[...save.party];
  const equipped=id=>{
    const next=[...selection], index=next.indexOf(id);
    if(index>=0)[next[formationSlot],next[index]]=[next[index],next[formationSlot]];
    else next[formationSlot]=id;
    formationDraft=next;
    party();
  };
  const saved=selection.every((id,i)=>id===save.party[i]);
  screen([
    screenHead('Party formation','Choose a position, then select a hero to fill it.',
      button(saved?'Formation saved':'Save formation',()=>update(s=>saveParty(s,selection),()=>{
        formationDraft=null;party();report('Party formation saved.');
      }),'primary',{disabled:saved})),
    h('div',{class:'formation'},selection.map((id,i)=>h('button',{type:'button',class:'formation-cell'+(i===formationSlot?' picked':''),
      onClick:()=>{formationSlot=i;party();},'aria-label':'Position '+(i+1)+' · '+HEROES[id].name,'aria-pressed':String(i===formationSlot)},
      img(portrait(id)),small('Position '+(i+1)),h('strong',{},HEROES[id].name),h('span',{},HEROES[id].role)))),
    h('h2',{class:'party-subheading'},'Available heroes'),
    h('div',{class:'hero-grid party-grid'},keys.filter(id=>save.owned[id]).map(id=>heroTile(id,{
      click:()=>equipped(id),selected:id===selection[formationSlot],label:'Assign '+HEROES[id].name+' to position '+(formationSlot+1)
    }))),
  ]);
}
function summoning(){
  const pooled=save.history;
  const all=Object.keys(save.owned).length===keys.length;
  const canShow=save.lastPull.length>0;
  screen([
    h('section',{class:'gate-hero'},
      h('div',{class:'gate-copy'},small('HERO RECRUITMENT'),h('h1',{},'Planar Gate'),
        h('p',{},'Earn seals in the campaign and open the gate to recruit heroes. A duplicate grants echoes for training and recruitment.'),
        h('div',{class:'balance'},h('b',{},'◈ '+save.seals+' seals'),h('span',{},save.echoes+' echoes')),
        actionRow(button('Summon 1 · 1 seal',()=>summonFromGate(1),'primary',{disabled:save.seals<1}),
          button('Summon 10 · 10 seals',()=>summonFromGate(10),'quiet',{disabled:save.seals<10}),
          canShow&&button('View last reveal',()=>reveal(pooled.filter(p=>save.lastPull.includes(p.n)).reverse()),'quiet')),
        h('div',{class:'pity'},all?'All heroes recruited':('New hero guaranteed within '+(PITY_AT-save.pity)+' '+(PITY_AT-save.pity===1?'summon':'summons')),
          !all&&h('progress',{value:save.pity,max:PITY_AT,'aria-label':'Guaranteed new hero progress'})))),
    h('div',{class:'gate-details'},h('section',{},h('h2',{},'Obtainable heroes'),
      h('p',{},'Standard odds per draw. Guaranteed draws choose equally among heroes you have yet to recruit.'),
      h('div',{class:'rarity-row'},RARITY.map(t=>h('span',{},t.name+' '+t.weight+'%'))),
      h('ul',{class:'gate-pool'},keys.map(id=>h('li',{},img(portrait(id),{loading:'lazy'}),
        button(HEROES[id].name,()=>inspectHero(id),'text-link'),h('span',{},chance(id).hero.toFixed(1)+'%'),
        h('small',{},save.owned[id]?'Owned':HEROES[id].rarity))))),
      h('section',{},h('h2',{},'Summon history'),pooled.length?h('ol',{class:'summon-history'},pooled.map(p=>h('li',{},
        h('span',{},'#'+p.n+' · '+HEROES[p.hero].name),h('small',{},p.duplicate?'+'+p.echoes+' echoes':p.guaranteed?'Guaranteed recruit':'New recruit')))):
        h('p',{},'Your summons will appear here.'))),
  ]);
}
function summonFromGate(count){
  update(s=>summon(s,count),result=>{summoning();sound.play('reveal');reveal(result.pulls);});
}
function reveal(pulls){
  if(!pulls.length)return;
  let current=0;
  function page(){
    const p=pulls[current];
    const spec=HEROES[p.hero];
    dialog(pulls.length===1?'Gate opened':'Gate opened · '+(current+1)+' of '+pulls.length,
      h('div',{class:'reveal',style:'--energy:'+phaseColor(p.hero)},
        h('div',{class:'reveal-identity'},small(spec.rarity),h('h3',{},spec.name),h('p',{},p.duplicate?'Duplicate · +'+p.echoes+' echoes':p.guaranteed?'Guaranteed new hero':'New hero recruited')),
        modelDisplay(p.hero)),
      pulls.length>1&&h('div',{class:'reveal-tray'},pulls.map((entry,i)=>h('button',{type:'button',onClick:()=>{current=i;page();},
        'aria-label':'Summon '+(i+1)+' · '+HEROES[entry.hero].name,'aria-pressed':String(i===current)},img(portrait(entry.hero))))),
      actionRow(current>0&&button('Previous',()=>{current--;page();},'quiet'),current+1<pulls.length&&button('Next',()=>{current++;page();},'primary'),
        button('Done',closeDialog,'quiet')));
  }
  page();
}
function spellbook(){
  const spec=HEROES[spellId];
  screen([
    screenHead('Spellbook','Inspect the abilities each hero takes into battle.'),
    h('div',{class:'spellbook-layout'},
      h('nav',{class:'spell-roster','aria-label':'Choose a hero'},keys.map(id=>button(
        [img(portrait(id)),HEROES[id].name],()=>{spellId=id;spellbook();},'spell-tab',{'aria-pressed':String(id===spellId)}))),
      h('section',{},h('div',{class:'section-line'},h('h2',{},spec.name),heroBadge(spellId)),
        h('div',{class:'passive'},small('Passive'),h('strong',{},spec.passive.name),h('p',{},spec.passive.description)),
        h('ul',{class:'spell-list'},[spec.basic,...spec.spells,spec.signature].map(spellLine)))),
  ]);
}
function achievements(){
  screen([
    screenHead('Achievements',save.achievements.length+' of '+ACHIEVEMENTS.length+' complete. Rewards go directly to your seal balance.'),
    h('div',{class:'achievement-list'},ACHIEVEMENTS.map(a=>{
      const completed=save.achievements.includes(a.id);
      return h('article',{class:completed?'complete':''},h('span',{'aria-hidden':'true'},completed?'✦':'◇'),
        h('div',{},h('h2',{},a.title),h('p',{},a.text)),small(completed?'Earned · '+a.seals+' seals':a.seals+' seals'));
    })),
  ]);
}
function settings(){
  const checkbox=(label,key)=>h('label',{class:'setting'},h('span',{},label),h('input',{type:'checkbox',checked:save.settings[key],
    onChange:e=>update(s=>updateSettings(s,{[key]:e.target.checked}),()=>{if(key==='sound')sound.setEnabled(save.settings.sound);})}));
  const select=(label,key,options)=>h('label',{class:'setting'},h('span',{},label),h('select',{onChange:e=>{
    const value=key==='speed'?Number(e.target.value):e.target.value;update(s=>updateSettings(s,{[key]:value}));
  }},options.map(([value,name])=>h('option',{value,selected:save.settings[key]===value},name))));
  screen([
    screenHead('Settings','Adjust performance, motion and audio.'),
    h('div',{class:'settings-list'},
      checkbox('Battle motion and effects','motion'),checkbox('Music and sound effects','sound'),
      select('Graphics quality','quality',[['high','High'],['low','Performance']]),
      select('Battle animation speed','speed',[[1,'1×'],[2,'2×'],[4,'4×']])),
    actionRow(button('Export progress',()=>download('mana-legends-progress.json',JSON.stringify(save)),'quiet')),
  ]);
}
views={home,campaign,heroes,party,summoning,spellbook,achievements,settings,battle};
open();
session=restoreSession();
if(save)sound.setEnabled(save.settings.sound);
render();
