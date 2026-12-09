import { CAMPAIGN, ELEMENTS, STATUS, portrait, title } from './data.mjs';
import { RULES_VERSION, action, commands, definition, groupTarget, replay, upcoming } from './combat.mjs';
import { stage } from './stage.mjs';
import { actionRow, button, download, h, img, link, small } from './dom.mjs';

const automatic=u=>u.side==='enemy'||u.temporary;
const sprite=id=>new URL('../assets/rpg/unit-'+id+'.webp',import.meta.url).href;
const byId=(s,id)=>s.units.find(u=>u.id===id);
const pct=u=>Math.max(0,Math.round(u.hp/u.stats.hp*100));
const shortNames={bulwark:'Sentinel',viper:'Viper',wight:'Wight',conductor:'Herald',wyrm:'Wyrm'};
const waitTime=(settings,ms)=>Math.max(100,Math.round(ms/settings.speed));

export function mountBattle(host,session,{settings,sound,onCheckpoint,onComplete,onError,dialog,onExit}){
  const encounter=CAMPAIGN.find(s=>s.id===session.setup.stageId);
  let state=replay(session.setup,session.actions);
  let selected=null, busy=false, paused=false, closed=false, committed=false,timer=null,intent='';
  let dom=new Map(),lastLayout=[],rendererKind='webgl',history=[],reward=null;

  const agenda=h('div',{class:'timeline','aria-label':'Upcoming turn order'});
  const phaseLabel=small(encounter.kind);
  const titleNode=h('div',{class:'battle-location'},phaseLabel,h('h1',{},encounter.name));
  const badge=h('div',{class:'battle-banner','aria-live':'polite'});
  const canvas=h('canvas',{'aria-hidden':'true'});
  const actorLayer=h('div',{class:'actor-layer'});
  const effectLayer=h('div',{class:'effect-layer','aria-hidden':'true'});
  const battlefield=h('div',{class:'battlefield field-'+encounter.field},canvas,actorLayer,effectLayer,badge);
  const activeView=h('div',{class:'active-view'});
  const controls=h('section',{class:'battle-controls','aria-label':'Battle commands'});
  const hint=h('div',{class:'battle-hint','aria-live':'polite'});
  const resultLayer=h('div',{class:'result-layer'});
  const pauseButton=button('Pause',togglePause,'quiet',{class:'btn quiet pause-battle'});
  host.replaceChildren(h('section',{class:'battle-shell'},
    h('header',{class:'battle-head'},titleNode,agenda,pauseButton),
    battlefield,
    h('div',{class:'battle-dock'},activeView,h('div',{class:'battle-command-well'},hint,controls)),
    resultLayer,
  ));
  const motion=settings.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  const arena=stage(canvas,{field:encounter.field,quality:settings.quality,motion,onLayout:layout});
  sound.change(encounter.kind==='Boss'?'boss':'crossing');

  function unitLabel(u,pick){
    return (pick?'Select ':'Inspect ')+title(u.kind)+(u.hp?' · '+u.hp+' of '+u.stats.hp+' health':' · defeated');
  }
  function layout(points,kind){
    lastLayout=points;rendererKind=kind;
    for(const p of points){
      const item=dom.get(p.id);
      if(!item)continue;
      const {element,shadow}=item;
      const w=battlefield.clientWidth;
      const separation=w<620?23:42;
      element.style.setProperty('--x',Math.min(w-separation,Math.max(separation,p.x))+'px');
      element.style.setProperty('--feet',p.y+'px');
      element.style.setProperty('--height',Math.max(45,p.y-Math.max(0,p.top))+'px');
      element.style.zIndex=String(Math.max(1,p.y));
      if(shadow){
        shadow.style.setProperty('--x',p.x+'px');
        shadow.style.setProperty('--feet',p.y+'px');
        shadow.style.setProperty('--height',Math.max(45,p.scale)+'px');
      }
    }
  }
  function statuses(u){
    return Object.keys(u.status).map(id=>h('span',{class:'status-pip '+id,title:STATUS[id].label},STATUS[id].name));
  }
  function inspect(u){
    const d=definition(u);
    const marks=statuses(u);
    const weak=d.weak?.map(e=>ELEMENTS[e].label).join(', ');
    const resistant=d.resistant?.map(e=>ELEMENTS[e].label).join(', ');
    dialog(d.name,h('p',{},u.hp+' / '+u.stats.hp+' health'),weak&&h('p',{},'Weak to '+weak),
      resistant&&h('p',{},'Resists '+resistant),marks.length&&h('div',{class:'battle-statuses'},marks),
      u.charging&&h('p',{class:'danger-text'},(u.rage&&d.apex?d.apex.name:d.windup)+' is charging. Interrupt it before this enemy acts again.'));
  }
  function updateActors(){
    const moves=selected?.choices||[];
    for(const [id,view] of dom)if(!byId(state,id)){view.element.remove();view.shadow?.remove();dom.delete(id);}
    for(const u of state.units){
      const picked=moves.includes(u.id);
      let view=dom.get(u.id);
      if(!view){
        const control=h('button',{type:'button',class:'actor-hit',onClick:()=>{
          const target=byId(state,u.id);
          if(selected?.choices.includes(u.id)&&!busy&&!paused)submit({type:'command',id:selected.id,target:u.id});
          else inspect(target);
        }});
        view={element:control};
        actorLayer.append(control);dom.set(u.id,view);
      }
      const slot=state.units.filter(v=>v.kind===u.kind).length>1?String(u.slot+1):'';
      view.element.className='actor-hit '+u.side+(picked?' targetable':'')+(u.id===state.active?' acting':'')+(!u.hp?' defeated':'');
      view.element.setAttribute('aria-label',unitLabel(u,picked)+(slot?' · unit '+slot:''));
      view.element.replaceChildren(h('span',{class:'actor-label'},
        h('span',{class:'actor-name'},h('span',{class:'unit-full'},title(u.kind)),
          h('span',{class:'unit-short'},u.hero?title(u.kind).split(' ')[0]:shortNames[u.kind]||title(u.kind)),
          u.charging&&h('span',{class:'charge-mark','aria-label':'Charging'},'!')),
        h('span',{class:'hp-track',role:'meter','aria-label':title(u.kind)+' health','aria-valuemin':'0','aria-valuemax':u.stats.hp,'aria-valuenow':u.hp},
          h('span',{style:'width:'+pct(u)+'%'})),
        h('span',{class:'actor-marks'},statuses(u).slice(0,3)),
      ));
      if(rendererKind==='sprites'||canvas.dataset.renderer==='sprites'){
        if(!view.shadow){
          view.shadow=img(sprite(u.kind),{class:'fallback-unit '+u.side,'aria-hidden':'true',onError:e=>{e.currentTarget.hidden=true;}});
          actorLayer.prepend(view.shadow);
        }
        view.shadow.classList.toggle('down',!u.hp);
      }
    }
    layout(lastLayout,rendererKind);
    arena.select(moves);
  }
  function order(){
    agenda.replaceChildren(small('Turn order'),h('ol',{},upcoming(state,9).map((id,index)=>{
      const u=byId(state,id);
      const d=definition(u);
      const face=u.hero?img(portrait(u.kind)):h('span',{class:'turn-rune','aria-hidden':'true'},d.boss?'✦':d.name[0]);
      return h('li',{class:(index===0?'current ':'')+u.side,title:d.name+(u.charging?' · Charging':''),'aria-label':d.name+(u.charging?' · Charging':'')},
        face,u.charging&&h('b',{'aria-hidden':'true'},'!'));
    })));
  }
  function choose(move){
    if(busy||paused||move.disabled)return;
    const type=move.ability.target;
    if(groupTarget(type)||type==='self'||move.choices.length===1){submit({type:'command',id:move.id,target:move.choices[0]});return;}
    selected=selected?.id===move.id?null:move;
    render();
  }
  function dock(){
    const u=byId(state,state.active);
    if(!u||state.result){
      activeView.replaceChildren(small(encounter.kind),h('b',{},encounter.name));
      hint.textContent='';controls.replaceChildren();
      return;
    }
    const isEnemy=automatic(u);
    const d=definition(u);
    activeView.replaceChildren(
      u.hero?img(portrait(u.kind)):h('span',{class:'combat-rune','aria-hidden':'true'},isEnemy?'✦':'◆'),
      h('div',{},small(isEnemy?(u.temporary?'Ally companion':'Enemy turn'):'Your turn'),
        h('strong',{},d.name),h('span',{class:'active-hp'},u.hp+' / '+u.stats.hp+' HP')),
    );
    if(paused||busy||isEnemy){
      hint.textContent=paused?'Battle paused':busy?intent:u.charging?'Charged attack incoming':'Enemy is preparing a move';
      controls.replaceChildren(paused?button('Resume battle',togglePause,'primary'):h('span',{class:'wait-indicator'},''),
        paused&&button('Export replay',exportReplay,'quiet'),
        paused&&button('Leave battle',onExit,'quiet'));
      return;
    }
    if(selected){
      hint.textContent='Choose a target for '+selected.ability.name+'.';
      controls.replaceChildren(h('div',{class:'target-options'},selected.choices.map(id=>{
        const v=byId(state,id);
        const number=state.units.filter(other=>other.kind===v.kind).length>1?' '+(v.slot+1):'';
        return button(title(v.kind)+number,()=>submit({type:'command',id:selected.id,target:id}),'choice');
      }),button('Cancel',()=>{selected=null;render();},'quiet')));
      return;
    }
    hint.textContent='Choose a command';
    controls.replaceChildren(...commands(state).map((move,index)=>{
      const a=move.ability;
      const label=move.unlock?'Unlocks in '+move.unlock+(move.unlock===1?' turn':' turns'):move.cooldown?'Cooldown '+move.cooldown:
        a.ultimate?'Signature':a.basic?'Basic attack':a.defend?'Reduce damage':a.target==='allEnemies'?'All enemies':a.target==='allAllies'?'Party':'Ready';
      return button([h('span',{class:'command-key','aria-hidden':'true'},index+1),h('strong',{},a.basic?'Attack':a.name),h('small',{},label)],
        ()=>choose(move),(a.ultimate?'signature ':'')+'command',
        {title:a.description,'aria-label':(a.basic?'Attack':a.name)+(move.disabled?' · '+label:''),disabled:move.disabled,'data-command':move.id,style:'--energy:'+ELEMENTS[a.element].tint});
    }));
  }
  function warning(){
    const charged=state.units.filter(u=>u.charging&&u.hp);
    if(charged.length){
      badge.className='battle-banner threat';
      badge.replaceChildren(h('span',{class:'warning-sigil','aria-hidden':'true'},'!'),
        h('div',{},small('Incoming attack'),h('strong',{},charged.map(u=>{const d=definition(u);return u.rage&&d.apex?d.apex.name:d.windup;}).join(' · '))));
    }else if(intent&&busy){
      badge.className='battle-banner move';
      badge.textContent=intent;
    }else{
      badge.className='battle-banner';
      badge.textContent='';
    }
  }
  function render(){
    pauseButton.textContent=paused?'Resume':'Pause';
    pauseButton.disabled=!!state.result;
    if(encounter.kind==='Boss')phaseLabel.textContent=state.units.some(u=>u.rage)?'Boss · Phase II':'Boss · Phase I';
    updateActors();order();dock();warning();
  }
  function exportReplay(){
    download('mana-legends-battle.json',JSON.stringify({version:RULES_VERSION,setup:session.setup,actions:session.actions}));
  }
  function float(events){
    const visible=events.filter(e=>['hit','heal','absorb','interrupt','revive'].includes(e.kind));
    for(const [index,e] of visible.entries()){
      const p=lastLayout.find(a=>a.id===e.who);
      if(!p)continue;
      let label;
      if(e.kind==='interrupt')label='Interrupted';
      else if(e.kind==='absorb')label='Blocked '+e.amount;
      else label=(e.kind==='heal'||e.kind==='revive'?'+':'')+e.amount;
      const node=h('span',{class:'float '+e.kind,style:'left:'+p.hitX+'px;top:'+(p.hitY-(index%2)*15)+'px'},
        label,e.tag&&h('small',{},e.tag));
      effectLayer.append(node);
      setTimeout(()=>node.remove(),920);
    }
  }
  function summarize(events){
    for(const e of events){
      const u=byId(state,e.who);
      if(!u)continue;
      const d=definition(u);
      if(e.kind==='action'||e.kind==='charge')history.push(d.name+' · '+e.ability);
      if(e.kind==='interrupt')history.push(d.name+' was interrupted.');
      if(e.kind==='phase')history.push(e.ability+'. Reinforcements arrive.');
    }
    history=history.slice(-12);
  }
  function submit(input){
    if(closed||paused||busy||state.result)return;
    let after;
    try{after=action(state,input);}
    catch(error){onError(error.message);return;}
    const move=after.events.find(e=>e.kind==='action'||e.kind==='charge');
    intent=move?.ability||'';
    selected=null;busy=true;
    session.actions.push(input);
    onCheckpoint(session);
    render();
    const duration=arena.play(after.events,waitTime(settings,move?.pose==='ultimate'?1110:650));
    if(move)sound.play(move.kind==='charge'?'warning':move.element);
    timer=setTimeout(()=>{
      if(closed)return;
      state=after;arena.refresh(state);
      const phase=state.events.find(e=>e.kind==='phase');
      if(phase)intent=phase.ability;
      float(state.events);
      summarize(state.events);
      if(state.events.some(e=>e.kind==='heal'||e.kind==='revive'))sound.play('heal');
      render();
      timer=setTimeout(()=>{
        if(closed)return;
        busy=false;intent='';render();
        if(state.result)finish();
        else schedule();
      },Math.max(65,duration*.32));
    },Math.max(50,duration*.61));
  }
  async function finish(){
    if(committed||closed)return;
    committed=true;
    if(state.result==='victory')arena.celebrate('party');
    sound.play(state.result);
    sound.change(null);
    try{reward=await onComplete(state,session.receipt);}
    catch(error){
      committed=false;
      if(!closed)resultLayer.replaceChildren(h('div',{class:'end-card'},h('h2',{},'Could not save rewards'),h('p',{},error.message),button('Try again',finish,'primary')));
      return;
    }
    if(closed)return;
    const won=state.result==='victory';
    const resultNode=h('div',{class:'end-card'},small(encounter.name),h('h2',{},won?'Victory':'Defeat'),
      h('p',{},won?(reward?.first?'The next encounter is open.':'The party returns from the fight.'):
        'Change the party or try a different set of abilities.'),
      reward&&h('dl',{class:'reward-row'},h('div',{},h('dt',{},'Gate seals'),h('dd',{},'+'+reward.seals)),
        h('div',{},h('dt',{},'Echoes'),h('dd',{},'+'+reward.echoes)),h('div',{},h('dt',{},'Party XP'),h('dd',{},'+'+reward.xp))),
      actionRow(link('Campaign','#campaign','primary'),won&&link('Planar Gate','#summoning','quiet'),button('Replay data',exportReplay,'quiet')),
      history.length>0&&h('details',{},h('summary',{},'Battle log'),h('ol',{},history.map(e=>h('li',{},e)))));
    resultLayer.replaceChildren(resultNode);
  }
  function schedule(){
    clearTimeout(timer);
    if(paused||closed||busy||state.result)return;
    const u=byId(state,state.active);
    if(automatic(u))timer=setTimeout(()=>submit({type:'auto'}),waitTime(settings,380));
  }
  function togglePause(){
    paused=!paused;
    selected=null;
    if(paused&&!busy)clearTimeout(timer);
    render();
    if(!paused&&!busy)schedule();
  }
  function key(event){
    if(event.isComposing||event.metaKey||event.ctrlKey||event.altKey||document.querySelector('dialog[open]'))return;
    if(event.key==='Escape'&&selected){selected=null;render();return;}
    if(event.key==='Escape'){togglePause();return;}
    if(busy||paused||selected||state.result||automatic(byId(state,state.active)))return;
    const n=Number(event.key);
    if(n>0&&n<=6){const move=commands(state)[n-1];if(move)choose(move);}
  }
  document.addEventListener('keydown',key);
  arena.refresh(state);render();
  if(state.result)finish();
  else schedule();
  return ()=>{closed=true;clearTimeout(timer);arena.close();sound.change(null);document.removeEventListener('keydown',key);};
}
