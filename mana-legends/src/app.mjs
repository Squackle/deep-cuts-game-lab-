import { CARDS, COLORS, COLLECTIBLE, FACTIONS, RARITIES, STARTERS } from './cards.mjs';
import { ACHIEVEMENTS, CHAPTERS, craft, craftCost, decodeSave, DEFAULT_SETTINGS, ENCOUNTERS, fresh,
  importDeck, openPack, readSave, SAVE_KEY, unlocked } from './progression.mjs';
import { validateDeck } from './rules.mjs';
import { deckProfile } from './coach.mjs';
import { createBattle } from './battle-ui.mjs';
import { setArtSource } from './card-art.mjs';
import { h,button,link,row,panel,note,field,select,cardTile,cardReference,head,screen } from './ui.mjs';

const $ = id => document.getElementById(id);
const main = $('main');
const dialog = $('modal');
const BACKUP_KEY = SAVE_KEY + '-backup';
const chapterArt = id => new URL('../assets/' + id + '.webp', import.meta.url).href;
let save,saveWarning,toastTimer,battle,pulls = null;
let persist = true;
let filter = {search:'',color:'',type:'',rarity:'',owned:false};
let deckFilter = {...filter};
let draft;
const known = new Set(['home','campaign','training','collection','decks','packs','settings','tutorial','battle']);
const makeSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
try {
  const prior = localStorage.getItem(SAVE_KEY);
  const backup = localStorage.getItem(BACKUP_KEY);
  if (prior) {
    const loaded = readSave(prior, backup);
    save = loaded.save;
    if (loaded.recovered) {
      saveWarning = 'The latest save could not be read. The previous save was restored.';
      try { localStorage.setItem(SAVE_KEY, loaded.raw); } catch { /* the restored save still lives in this session */ }
    } else {
      try { localStorage.setItem(BACKUP_KEY, prior); } catch { /* a missing backup must not block play */ }
    }
  } else save = fresh(makeSeed());
} catch {
  save = fresh(makeSeed());
  saveWarning = 'The local save could not be read. A fresh collection is open for this session.';
}
setArtSource(save.settings.cardArt);
if (!saveWarning && matchMedia('(prefers-reduced-motion: reduce)').matches && !save.tutorial && save.wins===0) save.settings.motion = false;

function announce(text) {
  clearTimeout(toastTimer);
  const toast = $('toast');
  toast.textContent=text;toast.hidden=false;
  toastTimer=setTimeout(()=>{toast.hidden=true;},4000);
}
function store(next) {
  save=next;
  if (persist) {
    try {
      const raw=JSON.stringify(save);
      const current=localStorage.getItem(SAVE_KEY);
      if (current && current!==raw) {
        try { decodeSave(current); localStorage.setItem(BACKUP_KEY, current); }
        catch { /* never replace the backup with a save this build cannot read */ }
      }
      localStorage.setItem(SAVE_KEY, raw);
    } catch {
      persist=false;
      saveWarning='Local storage is unavailable. Progress will last for this session.';
      announce(saveWarning);
    }
  }
  $('pack-count').textContent=save.packs;
}
function modal(title,...content) {
  dialog.replaceChildren(button('Close',()=>dialog.close(),'small',{class:'button small dialog-close'}),h('h2',{id:'modal-title'},title),...content.flat(Infinity).filter(Boolean));
  if (!dialog.open) dialog.showModal();
}
function chapterCard(chapter,index) {
  return h('a',{class:'chapter-art',href:'#campaign/'+chapter.id},
    h('img',{class:'chapter-photo',src:chapterArt(chapter.id),alt:'',loading:'lazy',decoding:'async',width:960,height:540}),
    h('small',{},'Chapter '+(index+1)+' · '+chapter.place),h('h3',{},chapter.name),h('span',{},chapter.description));
}
function home() {
  const hero = h('section',{class:'hero','aria-labelledby':'title'},h('div',{class:'hero-body'},
    h('div',{class:'overline'},'Deep Cuts Game Lab original'),
    h('h1',{id:'title'},'Mana',h('br'),h('em',{},'Legends')),
    h('p',{},'Build your deck, summon your champions and follow the Firstlight Road.'),
    row(link(save.cleared.length?'Continue campaign →':'Begin campaign →','#campaign','primary'),link('Training','#training','ghost')),
    h('div',{style:'margin-top:14px'},h('a',{class:'text-button',href:'#tutorial'},'How to play ↗')),
    !save.tutorial && save.wins===0 ? h('p',{class:'first-run'},'First duel: play a land, cast a spell, then attack. Training is safe to lose, and the field guide takes a few minutes.') : null));
  return h('div',{class:'shell home'},hero,
    h('div',{class:'section-heading'},h('h2',{},'The campaign'),h('a',{href:'#campaign'},'View all encounters →')),
    h('div',{class:'chapter-grid'},CHAPTERS.map(chapterCard)));
}
const activeDeck=()=>save.decks.find(d=>d.id===save.active);
function chooseDeck() {
  return field('Active deck',select(save.decks.map(d=>[d.id,d.name]),save.active,id=>store({...save,active:id})));
}
function reserveDuel(build) {
  if (!battle || battle.done()) {start(build);return;}
  modal('Start a new duel?',note('The current duel will be forfeited.'),
    row(button('Start new duel',()=>{dialog.close();start(build);},'primary'),button('Resume current duel',()=>{dialog.close();location.hash='battle';})));
}
function start(build) {
  battle?.close();
  const deck=activeDeck();
  const validation=validateDeck(deck.cards,save.inventory);
  if (validation) {announce(validation);return;}
  battle=createBattle({...build,deck,seed:makeSeed(),onSave:store,getSave:()=>save,onToast:announce,dialog:modal,
    onAdvance:next=>start({stage:next,art:CHAPTERS[next.chapter].id})});
  if (location.hash==='#battle') render();else location.hash='battle';
}
function campaign(chapterId) {
  const sections = CHAPTERS.map((chapter,idx)=>h('section',{class:'chapter-content',id:'chapter-'+chapter.id},
    chapterCard(chapter,idx),h('div',{class:'stage-list'},ENCOUNTERS.filter(e=>e.chapter===idx).map(e=>{
      const allowed=unlocked(save,e);const cleared=save.cleared.includes(e.id);
      return h('button',{class:'button stage'+(e.boss?' boss':''),type:'button',disabled:!allowed,
        onClick:()=>reserveDuel({stage:e,art:chapter.id})},
        h('small',{},e.boss?'Boss battle':'Encounter '+e.id.split('-')[1]),h('strong',{},e.name),
        h('b',{},cleared?'Cleared · '+e.style+' · a win awards 1 booster':allowed?'Ready · '+e.style+' · '+(e.boss?'first clear awards an extra booster':'a win awards 1 booster'):'Locked · clear the previous encounter'));
    }))));
  if (CHAPTERS.some(c=>c.id===chapterId)) requestAnimationFrame(()=>$('chapter-'+chapterId)?.scrollIntoView());
  return screen(head('Solo adventure','Campaign',save.cleared.length+' of '+ENCOUNTERS.length+' encounters cleared. Every win awards a booster. The first clear of a boss awards one more, and achievements add their own.',row(chooseDeck(),link('Training','#training'))),sections);
}
function training() {
  return screen(head('Practice arena','Training','Try any saved deck against a starter champion. Training duels award no boosters.',chooseDeck()),
    panel(h('h2',{},'Choose a sparring partner'),h('div',{class:'training-choices'},STARTERS.map((d,i)=>button(d.name,()=>reserveDuel({
      stage:{name:d.name,deck:d.cards,priorities:ENCOUNTERS[i].priorities},training:true,art:CHAPTERS[i%3].id,
    }),'',{style:'border-color:'+FACTIONS[d.color].tint})))));
}
function controls(query,update,ownership=false) {
  function change(key,value) {query[key]=value;update();}
  return h('div',{class:'controls'},
    field('Search cards',h('input',{type:'search',placeholder:'Name or rules',value:query.search,maxlength:100,onInput:e=>change('search',e.target.value)})),
    field('Color',select([['','All colors'],...COLORS.map(c=>[c,FACTIONS[c].name])],query.color,v=>change('color',v))),
    field('Type',select([['','All types'],...['Creature','Land','Artifact','Enchantment','Instant','Sorcery'].map(t=>[t,t])],query.type,v=>change('type',v))),
    field('Rarity',select([['','All rarities'],...RARITIES.map(r=>[r,r])],query.rarity,v=>change('rarity',v))),
    ownership&&field('Owned only',h('input',{type:'checkbox',checked:query.owned,onChange:e=>change('owned',e.target.checked)})));
}
function visibleCards(query) {
  return COLLECTIBLE.filter(card=>
    (!query.color||query.color===card.color)&&(!query.type||query.type===card.type)&&(!query.rarity||query.rarity===card.rarity)&&
    (!query.owned||card.basic||save.inventory[card.id])&&
    (card.name+' '+card.description+' '+(card.keywords||[]).join(' ')).toLowerCase().includes(query.search.toLowerCase().trim()));
}
function inspect(card,refresh) {
  const cost=craftCost(card.id),count=save.inventory[card.id]||0;
  modal(card.name,cardTile(card),cardReference(card),
    note(card.basic?'Basic lands are freely available.':count+' / 4 owned · '+save.shards+' crafting shards'),
    !card.basic&&button('Craft for '+cost+' shards',()=>{
      store(craft(save,card.id));dialog.close();refresh();announce(card.name+' crafted.');
    },'primary',{disabled:count>=4||save.shards<cost}));
}
function collection() {
  const grid=h('div',{class:'card-grid'});
  const count=h('div',{class:'muted','aria-live':'polite'});
  const update=()=>{
    const visible=visibleCards(filter);
    count.textContent=visible.length+' matching cards';
    grid.replaceChildren(...visible.map(c=>cardTile(c,{amount:c.basic?'Free':(save.inventory[c.id]||0)+' / 4',onClick:()=>inspect(c,update)})));
  };
  update();
  return screen(head('The card vault','Collection','Browse the card pool, inspect abilities and craft missing copies.',h('span',{class:'notice'},save.shards+' shards')),
    controls(filter,update,true),count,grid);
}
function newDraft() {
  draft={id:'deck-'+makeSeed().toString(36),name:'New deck',cards:[],color:'C'};
}
function draftFrom(id) {
  const original=save.decks.find(d=>d.id===id);
  draft=structuredClone(original || activeDeck());
}
function decks() {
  if (!draft) draftFrom(save.active);
  const cards=h('div',{class:'card-grid'});
  const overview=h('div',{class:'deck-group'});
  const status=h('p',{class:'muted','aria-live':'polite'});
  const summary=h('p',{class:'deck-summary'});
  const curve=h('div',{class:'mana-curve','aria-hidden':'true'});
  const name=h('input',{type:'text',value:draft.name,maxlength:36,onInput:e=>{draft.name=e.target.value;updateStatus();}});
  const submit=button('Save and equip',()=>{
    const deck={...draft,name:draft.name.trim(),cards:[...draft.cards]};
    const counts=COLORS.map(c=>[c,deck.cards.filter(id=>CARDS[id].color===c).length]).sort((a,b)=>b[1]-a[1]);
    deck.color=counts[0][0];
    const found=save.decks.some(d=>d.id===deck.id);
    store({...save,active:deck.id,decks:found?save.decks.map(d=>d.id===deck.id?deck:d):[...save.decks,deck]});
    announce('Deck saved.');render();
  },'primary');
  function updateStatus() {
    const error=validateDeck(draft.cards,save.inventory);
    const profile=deckProfile(draft.cards);
    const colors=COLORS.filter(color=>profile.colors[color]).map(color=>FACTIONS[color].name+' '+profile.colors[color]).join(' · ');
    status.textContent=draft.cards.length+' / 40 cards'+(draft.cards.length===40&&error?' · '+error:'');
    summary.textContent=profile.lands+' lands · '+profile.spells+' spells'+(colors?' · '+colors:'')+'. '+profile.landNote;
    summary.className='deck-summary'+(profile.lands>=16&&profile.lands<=18?'':' notice');
    const peak=Math.max(1,...profile.costs);
    curve.replaceChildren(...profile.costs.map((count,index)=>h('span',{},
      h('i',{style:'height:'+Math.max(2,Math.round(36*count/peak))+'px'}),
      h('b',{},index===7?'7+':String(index)),String(count))));
    submit.disabled=!!error||!draft.name.trim();
  }
  function updateCards() {
    cards.replaceChildren(...visibleCards(deckFilter).map(c=>{
      const count=draft.cards.filter(id=>id===c.id).length;
      const limit=c.basic?40:Math.min(4,save.inventory[c.id]||0);
      return cardTile(c,{amount:c.basic?count+' · free':count+' / '+limit,onClick:()=>{
        if(draft.cards.length>=40){announce('Remove a card before adding another.');return;}
        if(count>=limit){announce('You have reached the available copy limit.');return;}
        draft.cards.push(c.id);update();
      }});
    }));
  }
  function update(){
    updateStatus();updateCards();
    overview.replaceChildren(...[...new Set(draft.cards)].map(id=>{
      const c=CARDS[id],count=draft.cards.filter(item=>item===id).length;
      return h('div',{class:'deck-line'},h('span',{},count+' × '+c.name),
        button('−',()=>{draft.cards.splice(draft.cards.indexOf(id),1);update();},'small',{'aria-label':'Remove '+c.name}));
    }));
  }
  function openImport(){
    const input=h('textarea',{placeholder:'["land-w", "elite-vanguard", …]',maxlength:10000,rows:5});
    const error=h('p',{role:'status',class:'muted'});
    modal('Import a deck',note('Paste a 40-card JSON list of card IDs. Export a deck to see the format.'),field('Deck JSON',input),error,
      button('Import cards',()=>{try{draft.cards=importDeck(input.value,save.inventory);dialog.close();update();}catch(e){error.textContent=e.message;}},'primary'));
  }
  function openExport(){
    const val=h('textarea',{readonly:true,rows:5},JSON.stringify(draft.cards));
    modal('Export deck',field('Deck JSON',val),button('Select text',()=>{val.focus();val.select();},'primary'));
  }
  const actions=row(button('New deck',()=>{newDraft();render();},'',{disabled:save.decks.length>=30}),
    button('Clone',()=>{draft={...draft,id:'deck-'+makeSeed().toString(36),name:(draft.name+' Copy').slice(0,36),cards:[...draft.cards]};render();},'',{disabled:save.decks.length>=30}),
    button('Import',openImport),button('Export',openExport));
  const sidebar=h('aside',{class:'panel deck-sidebar'},h('h3',{},'Deck list'),status,summary,curve,field('Deck name',name),overview,row(submit));
  if (save.decks.length>1&&save.decks.some(d=>d.id===draft.id)){
    sidebar.append(button('Delete deck',()=>modal('Delete '+draft.name+'?',note('You can export its card list before deleting.'),button('Delete saved deck',()=>{
      const list=save.decks.filter(d=>d.id!==draft.id);
      store({...save,decks:list,active:save.active===draft.id?list[0].id:save.active});
      draftFrom(save.active);dialog.close();render();
    },'danger')),'danger small',{style:'margin-top:9px'}));
  }
  update();
  return screen(head('Deck workshop','Decks','Build a 40-card deck from your collection. Basic lands are free.',actions),
    field('Saved deck',select([...save.decks.map(d=>[d.id,d.name]),...(!save.decks.some(d=>d.id===draft.id)?[[draft.id,'Unsaved deck']]:[])],draft.id,id=>{draftFrom(id);render();})),
    h('div',{class:'deck-layout',style:'margin-top:14px'},h('div',{class:'deck-pool'},controls(deckFilter,updateCards),cards),sidebar));
}
function packs(){
  const reveal=pulls?h('section',{class:'reveal','aria-live':'polite'},h('h2',{},'Your five cards'),h('div',{class:'card-grid'},pulls.map(p=>cardTile(CARDS[p.id],{shards:p.shards})))):null;
  return screen(head('Campaign rewards','Boosters','Earn packs by winning encounters and unlocking achievements.'),
    h('section',{class:'panel pack-panel'},h('div',{class:'pack-art','aria-hidden':'true'},h('span',{},'Firstlight')),
      h('div',{class:'pack-info'},h('h2',{},save.packs+' '+(save.packs===1?'booster':'boosters')+' available'),
        note('Each pack contains three commons, one uncommon and a final slot with 87.5% rare or 12.5% mythic rare odds. Excess copies yield crafting shards.'),
        button('Open booster',()=>{
          const result=openPack(save);store(result.save);pulls=result.pulls;render();
          requestAnimationFrame(()=>document.querySelector('.reveal')?.scrollIntoView({block:'nearest'}));
        },'primary',{disabled:save.packs<1}))),
    reveal,h('section',{class:'panel progress-list'},h('h3',{},'Achievements'),
      h('ul',{},ACHIEVEMENTS.map(a=>h('li',{},a.name+' — '+a.detail+' · '+(save.achievements.includes(a.id)?'Unlocked':'Locked'))))));
}
function settings(){
  const change=(key,value)=>store({...save,settings:{...save.settings,[key]:value}});
  return screen(head('Options','Settings','Choose how the game paces the duel and how your AI spends resources.'),
    h('div',{class:'settings-grid'},
      panel(h('h3',{},'Battle'),
        field('Control mode',select([['manual','Manual'],['semi','Semi-auto · AI declares combat'],['auto','Full auto']],save.settings.mode,v=>change('mode',v))),
        field('Battle speed',select([['1','1×'],['2','2×'],['4','4×']],String(save.settings.speed),v=>change('speed',Number(v)))),
        field('Auto-payment',h('input',{type:'checkbox',checked:save.settings.autoPay,onChange:e=>change('autoPay',e.target.checked)})),
        field('3D motion and effects',h('input',{type:'checkbox',checked:save.settings.motion,onChange:e=>change('motion',e.target.checked)})),
        field('Turn hints',h('input',{type:'checkbox',checked:save.settings.hints!==false,onChange:e=>change('hints',e.target.checked)})),
        field('Card art',select([['scryfall','Printed card art · Scryfall'],['lab','Lab illustrations']],save.settings.cardArt||'scryfall',v=>{setArtSource(v);change('cardArt',v);})),
        field('Graphics quality',select([['high','High · shadows and sharper models'],['low','Low · faster on older phones']],save.settings.quality||'high',v=>change('quality',v))),
        field('Repeat on cleared campaign stages',select([['1','Off'],['2','2 duels total'],['3','3 duels total']],String(save.settings.repeat),v=>change('repeat',Number(v))))),
      panel(h('h3',{},'Automation priorities'),
        Object.keys(DEFAULT_SETTINGS.priorities).map(key=>field(key[0].toUpperCase()+key.slice(1),select(
          [['0','Low'],['1','Normal'],['2','High']],String(save.settings.priorities[key]),v=>change('priorities',{...save.settings.priorities,[key]:Number(v)})))))));
}
const lessons=[
  ['Start with seven','Both duelists begin at 20 life. Keep your opening hand or take a London mulligan. Draw seven again, then send one card to the bottom for each mulligan you have taken.'],
  ['Play a land and pay for spells','During either of your main phases, play one land per turn. Tap it for mana or let auto-payment tap available sources when you cast. An amount in braces is generic. {C} needs actual colorless mana.'],
  ['Pass priority to resolve','The most recent spell or ability resolves first after both sides pass. Cast instants while you have priority, including in response to a spell. Most other cards need your main phase and an empty stack.'],
  ['Attack and defend','Choose attackers, then confirm. On defense, assign each untapped blocker to an attacker. New creatures need haste to attack immediately. Flyers require a flying or reach blocker, and menace requires two blockers.'],
  ['Build your collection','Campaign wins earn free boosters. Save a new 40-card deck in Decks or try it in Training. Use Pause in a duel to switch from automation to manual control.'],
];
function tutorial(){
  return screen(head('Field guide','How to play','Learn a turn, then take a starter into training.'),
    h('div',{class:'settings-grid'},lessons.map(([title,desc])=>panel(h('h3',{},title),note(desc)))),
    h('div',{style:'margin-top:19px'},row(button('Start training',()=>{store({...save,tutorial:true});location.hash='training';},'primary'),link('Campaign','#campaign'))));
}
function render(){
  const [base,parameter]=location.hash.slice(1).split('/');
  const route=known.has(base)?base:'home';
  if(route!=='battle')battle?.pause();
  for(const anchor of document.querySelectorAll('nav a')){
    const active=anchor.dataset.screen===route;
    anchor.classList.toggle('active',active);
    if(active)anchor.setAttribute('aria-current','page');else anchor.removeAttribute('aria-current');
  }
  $('pack-count').textContent=save.packs;
  const screens={home,campaign,training,collection,decks,packs,settings,tutorial,battle:()=>battle?.mount()||training()};
  const page=screens[route](parameter);
  main.replaceChildren(...[saveWarning&&h('p',{class:'shell notice'},saveWarning),page].filter(Boolean));
  if(route==='battle')battle?.afterMount();
}
window.addEventListener('hashchange',()=>{if(dialog.open)dialog.close();window.scrollTo(0,0);render();});
render();
