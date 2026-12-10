import { CARDS, COLORS, FACTIONS, cardRules, costText } from './cards.mjs';
import { act, attackOptions, available, canBlock, createMatch, has, manaForecast, parseCost, payment, permanent, PHASES, random, stats, summoningSick } from './rules.mjs';
import { ENCOUNTERS, reward, unlocked } from './progression.mjs';
import { decide } from './ai.mjs';
import { arenaFormation } from './arena.mjs';
import { coachLine, mulliganAdvice } from './coach.mjs';
import { eventText, handAction } from './battle-view.mjs';
import { h,button,link,row,panel,note,field,select,cardTile,cardReference } from './ui.mjs';

const title = object => CARDS[object.card].name;
// Turn structure shown as a step tracker (CR 500.1: beginning, precombat main, combat, postcombat main, ending).
const STEP_GROUPS = [['Untap',['untap']],['Upkeep',['upkeep']],['Draw',['draw']],['Main 1',['main1']],
  ['Combat',['combat','attackers','blockers','firstDamage','damage','combatEnd']],['Main 2',['main2']],['End',['end','cleanup']]];
const matchesId = id => object => object.id === id;
export function createBattle({stage,training,art,deck,seed,getSave,onSave,onToast,dialog,onAdvance}) {
  const repeat = !training && getSave().cleared.includes(stage.id) ? getSave().settings.repeat : 1;
  let setup = {decks:[deck.cards,stage.deck],seed,first:seed%2,opponent:stage.name};
  let match=createMatch(setup);
  let mode=getSave().settings.mode;
  let speed=getSave().settings.speed;
  let yielding=false;
  let automationPaused=false;
  let loops=1,counter=[];
  let picked = new Set(), blocks = new Map(), spell=null, error='', rewardText='', selectedBlocker=null;
  let recentImpacts=[null,null], latestEvent='';
  let timer=null,mounted=false, arena=null, refs=null,root=null,modeSignature='';
  const options = () => available(match,0);
  const optionsFor = id => options().filter(item=>item.id===id);
  const hand = () => match.players[0].hand;
  const isHuman = () => match.priority===0;
  const humanChoice = () => isHuman() && mode!=='auto' && !(mode==='semi'&&['attack','block'].includes(match.choice));
  const pickable = () => (spell?.targets || spell?.sacrifices || []);
  const attackers = () => (match.combat?.attackers || []).map(id=>permanent(match,id)).filter(Boolean);
  const isCreature = object => CARDS[object.card].type==='Creature';
  function describe(id) {
    if (id==='player-0')return 'Your life';
    if (id==='player-1')return stage.name;
    const object=permanent(match,id)||match.stack.find(matchesId(id))||match.players.flatMap(p=>p.grave).find(matchesId(id));
    return object ? title(object) : 'Chosen target';
  }
  function commit(a,player=0,record=true) {
    try {
      const next=act(match,{...a,player});
      if (record) counter.push({...a,player});
      const newEvents=next.log.filter(event=>event.seq>match.eventId);
      const damage=[0,0];
      for(const event of newEvents) {
        if(event.kind==='damage'&&!event.id) damage[event.side]+=event.amount;
      }
      for(const side of [0,1]) if(damage[side]) recentImpacts[side]={amount:damage[side],at:performance.now()};
      const highlight=newEvents.findLast(event=>['damage','summon','death','leave','result'].includes(event.kind)) ||
        newEvents.findLast(event=>['casting','resolve','declare','turn'].includes(event.kind));
      if(highlight) latestEvent=eventText(highlight);
      match=next;spell=null;picked.clear();blocks.clear();selectedBlocker=null;error='';
      if (match.finished) {
        if (match.winner===0&&!training) {
          const result=reward(getSave(),stage);
          onSave(result.save);
          rewardText='Earned '+result.packs+' '+(result.packs===1?'booster':'boosters')+
            (result.earned.length?' · '+result.earned.join(', '):'');
        }
        yielding=false;
      }
      render();
    } catch (e) {
      error=e.message;
      yielding=false;
      if (player===1 || mode==='auto') {
        automationPaused=true;
        onToast('Automation paused: '+error);
      }
      render();
    }
  }
  function newDuel() {
    setup={...setup,seed:random(setup.seed),first:1-setup.first};
    match=createMatch(setup);counter=[];rewardText='';picked.clear();blocks.clear();selectedBlocker=null;spell=null;error='';yielding=false;recentImpacts=[null,null];latestEvent='';
    render();
  }
  function schedule() {
    clearTimeout(timer);
    timer=null;
    if (!mounted || automationPaused) return;
    if (match.finished) {
      if (match.winner===0 && mode==='auto' && loops<repeat) timer=setTimeout(()=>{loops++;newDuel();},900/speed);
      return;
    }
    const opponent=!isHuman();
    const semi=mode==='semi'&&['attack','block'].includes(match.choice);
    const full=mode==='auto';
    const canYield=yielding&&isHuman()&&!match.choice&&!options().some(a=>a.type!=='mana');
    if (!opponent&&!semi&&!full&&!canYield) {yielding=false;return;}
    if (match.choice || !yielding) {
      timer=setTimeout(()=>{
        const a=decide(match,opponent?stage.priorities:getSave().settings.priorities);
        commit(a,match.priority);
      },(match.choice ? 180 : match.log.at(-1)?.kind==='casting' ? 210 : opponent ? 84 : 65)/speed);
    } else {
      timer=setTimeout(()=>{
        const a=canYield ? {type:'pass'} : decide(match,stage.priorities);
        commit(a,match.priority);
      },46/speed);
    }
  }
  function execute(a) {
    const auto=getSave().settings.autoPay;
    if (auto || !['ability','cast','equip'].includes(a.type)) {commit({...a,auto});return;}
    const object=hand().find(matchesId(a.id))||permanent(match,a.id);
    const d=CARDS[object.card];
    const cost=a.type==='equip'?d.equip:a.type==='ability'?d.ability.cost:d.cost;
    const pool=match.players[0].mana;
    const need=parseCost(cost);
    const nonempty=COLORS.filter(c=>pool[c]>need[c]);
    if (!payment(pool,cost) || !need.generic || nonempty.length<2) {commit({...a,auto});return;}
    const spend={};
    const confirm=button('Spend mana',()=>{
      document.getElementById('modal').close();commit({...a,auto,spend});
    },'primary',{disabled:true});
    const inputs=nonempty.map(c=>field('Spend '+c,h('input',{type:'number',min:0,max:pool[c]-need[c],value:0,onInput:e=>{
      spend[c]=e.target.value===''?0:Number(e.target.value);
      confirm.disabled=!payment(pool,cost,spend);
    }})));
    dialog('Pay '+costText(cost),note('Exact pips are paid first. Choose which floating mana covers the '+need.generic+' generic.'),inputs,confirm);
  }
  function choose(item) {
    clearTimeout(timer);yielding=false;
    if (item.targets || item.sacrifices) {spell=item;render();}
    else execute({type:item.type,id:item.id});
  }
  function castTarget(target) {
    if (!spell) return;
    const key=spell.sacrifices?'sacrifice':'target';
    execute({type:spell.type,id:spell.id,[key]:target});
  }
  function handStatus(object,legal=options(),potential=manaForecast(match,0)) {
    return handAction(match,object,{
      action:legal.find(item=>item.id===object.id),human:mode!=='auto',
      autoPay:getSave().settings.autoPay,potential,
    });
  }
  function chooseCard(object) {
    if (humanChoice() && ['bottom','discard'].includes(match.choice)) {
      if (picked.has(object.id)) picked.delete(object.id);else picked.add(object.id);
      render();return;
    }
    const status=handStatus(object);
    if (status.action) {choose(status.action);return;}
    dialog(title(object),cardTile(CARDS[object.card]),cardReference(CARDS[object.card]),h('p',{class:'notice'},status.reason));
  }
  function creatureAction(object) {
    if(!humanChoice()) return '';
    if(pickable().includes(object.id)) return spell.sacrifices?'Select sacrifice':'Select target';
    if(spell) return '';
    if(match.choice==='attack' && object.controller===0 && attackOptions(match,0).some(matchesId(object.id))) return 'Select attacker';
    if(match.choice==='block') {
      if(object.controller===0&&attackers().some(attacker=>canBlock(match,object,attacker))) return 'Select blocker';
      if(object.controller===1 && attackers().includes(object) &&
        canBlock(match,permanent(match,selectedBlocker),object)) return 'Assign blocker here';
    }
    return '';
  }
  function seePermanent(object) {
    if (pickable().includes(object.id)) {castTarget(object.id);return;}
    const action=creatureAction(object);
    if(action==='Select attacker') {
      if (picked.has(object.id)) picked.delete(object.id);else picked.add(object.id);
      render();return;
    }
    if(action==='Select blocker') {
      selectedBlocker=selectedBlocker===object.id?null:object.id;
      render();return;
    }
    if(action==='Assign blocker here') {
      if(blocks.get(selectedBlocker)===object.id) blocks.delete(selectedBlocker);
      else blocks.set(selectedBlocker,object.id);
      selectedBlocker=null;render();return;
    }
    const actions=humanChoice()?optionsFor(object.id):[];
    if (actions.length===1&&actions[0].type==='mana') {choose(actions[0]);return;}
    dialog(title(object),cardTile(CARDS[object.card]),cardReference(CARDS[object.card]),note((object.tapped?'Tapped. ':'Ready. ')+
      (object.damage?'Damage marked: '+object.damage+'. ':'')+
      (object.counters?'Counters: '+object.counters+'. ':'')+
      (object.attached?'Attached to '+describe(object.attached)+'. ':'')),
      row(actions.map(a=>button(({mana:'Tap for mana',ability:'Activate ability',equip:'Bind to creature'})[a.type],
        ()=>{document.getElementById('modal').close();choose(a);},'primary'))));
  }
  function zone(who,name,heading) {
    const stack=match.players[who][name];
    dialog(heading,stack.length?h('div',{class:'card-grid'},stack.map(p=>cardTile(CARDS[p.card],{
      onClick:pickable().includes(p.id)?()=>{document.getElementById('modal').close();castTarget(p.id);}:undefined,
    }))):note('This zone is empty.'));
  }
  function playerBar(who) {
    const p=match.players[who];
    const targeted=pickable().includes('player-'+who);
    const label=p.life+' life';
    const hit=recentImpacts[who];
    const hitAge=hit?performance.now()-hit.at:1200;
    const life=targeted?button(label,()=>castTarget('player-'+who),'primary small',{class:'life button primary small','aria-label':'Target '+(who?'rival':'yourself')+' · '+label}):
      h('b',{class:'life'},label);
    const zoneButton=(name,heading)=>h('button',{type:'button',class:'zone',onClick:()=>zone(who,name,heading)},heading+' '+p[name].length);
    return h('div',{class:'player-bar '+(who?'rival-bar':'your-bar')},
      h('div',{class:'player-label'},who?(training?stage.name:'Rival'):'You',life,
        hitAge<1100?h('span',{class:'life-hit','aria-label':hit.amount+' damage',style:'animation-delay:-'+hitAge+'ms'},'−'+hit.amount):null),
      h('div',{class:'player-details'},h('span',{class:'zone'},'Library '+p.library.length),
        who?h('span',{class:'zone'},'Hand '+p.hand.length):null,zoneButton('grave','Graveyard'),zoneButton('exile','Exile')));
  }
  function unitInfo(object) {
    const [power,toughness]=stats(match,object);
    const attack=match.combat?.attackers.includes(object.id);
    const block=blocks.has(object.id)||Object.values(match.combat?.blocks||{}).some(ids=>ids.includes(object.id));
    const fresh=summoningSick(match,object);
    const status=[object.tapped&&'Tapped',block&&'Blocking',attack&&'Attacking',fresh&&'New',
      object.counters&&'+'+object.counters+' counters',object.damage&&object.damage+' damage'].filter(Boolean);
    const markers=[object.tapped&&'Tapped',object.counters&&'+'+object.counters,object.damage&&object.damage+' dmg',
      block&&'Block',attack&&'Atk',fresh&&'New'].filter(Boolean);
    return {statsText:power+'/'+toughness,status,markers};
  }
  function actorButton({object,side,advancing,defending},wide) {
    const {statsText,status,markers}=unitInfo(object);
    const action=creatureAction(object);
    const selected=picked.has(object.id)||selectedBlocker===object.id;
    return h('button',{type:'button',class:['arena-unit',side?'rival-unit':'your-unit',object.tapped&&'tapped',
      wide&&'loose',advancing&&'advancing',defending&&'blocking',selected&&'selected',action&&'actionable'].filter(Boolean).join(' '),
      'data-object':object.id,'data-side':side,'aria-label':[title(object),statsText,...status,action].filter(Boolean).join(', '),
      title:[title(object),...status,action].filter(Boolean).join(' · '),
      'aria-pressed':action?.startsWith('Select')?String(selected):null,onClick:()=>seePermanent(object)},
      h('span',{class:'unit-plate'},h('span',{class:'unit-title'},title(object)),
        h('b',{class:'unit-stats'},statsText),
        markers.length?h('span',{class:'unit-state'},markers.join(' · ')):null));
  }
  function permanentRow(who) {
    const shown=new Set(arenaFormation(match,blocks,picked).map(actor=>actor.object.id));
    const extras=match.players[who].field.filter(object=>!shown.has(object.id));
    return extras.map(object=>{
      const def=CARDS[object.card];
      const action=creatureAction(object);
      const creature=isCreature(object);
      const {statsText,status}=creature?unitInfo(object):{statsText:null,status:object.tapped?['Tapped']:[]};
      const ready=humanChoice()&&optionsFor(object.id).some(item=>item.type==='mana');
      return h('button',{class:['permanent',object.tapped&&'tapped', (action||ready)&&'target'].filter(Boolean).join(' '),
        type:'button',title:[cardRules(def),action,ready&&'Tap for mana'].filter(Boolean).join(' · '),
        'data-object':object.id,onClick:()=>seePermanent(object)},
        h('span',{},def.name), statsText?h('b',{},statsText):null,
        status.length?h('span',{class:'permanent-state'},status.join(' · ')):null);
    });
  }
  function namedPlayable(handMoves) {
    const move=handMoves.find(item=>item.type==='cast')||handMoves.find(item=>item.type==='land');
    const object=move&&hand().find(matchesId(move.id));
    return object?title(object):'';
  }
  function nextEncounter() {
    if (training||!onAdvance||!stage?.id) return null;
    const next=ENCOUNTERS[ENCOUNTERS.findIndex(encounter=>encounter.id===stage.id)+1];
    return next&&unlocked(getSave(),next)?next:null;
  }
  function openReplay() {
    const output=h('textarea',{readonly:true,rows:6},JSON.stringify({version:match.rules,setup,actions:counter}));
    dialog('Duel replay',note('The rules version, seed, decks and recorded actions can reproduce this duel.'),
      field('Replay JSON',output),button('Select text',()=>{output.focus();output.select();},'primary'));
  }
  function controls(handMoves,legal) {
    if (match.finished) {
      const title=match.winner===0?'Victory':match.winner===1?'Defeat':'Draw';
      const next=nextEncounter();
      return [h('h2',{},title),note(rewardText||(training?'Training duel complete.':'This encounter awarded no boosters.')),
        row(next?button('Next: '+next.name,()=>onAdvance(next),'primary'):null,
          button('Rematch',()=>{loops=repeat;newDuel();},next?'':'primary'),
          link(training?'Training':'Campaign',training?'#training':'#campaign'),
          button('Replay JSON',openReplay,'small'))];
    }
    if (automationPaused) return [
      h('h2',{},'Paused'),note(error||'Duel paused. Switch to manual or resume automation.'),
      row(button('Resume',()=>{automationPaused=false;render();},'primary'))];
    if(!humanChoice()||!isHuman())return [h('h2',{},isHuman()?'Auto battle':'Opponent’s decision'),note(yielding?'Yielding until you have a playable action.':'Waiting for the next action.')];
    if(match.choice==='ward'){
      const cost=costText(match.decision.cost);
      return [h('h2',{},'Ward'),note('Pay '+cost+' to keep your spell or ability on the stack.'),
        row(button('Pay '+cost,()=>commit({type:'payWard'}),'primary'),button('Decline',()=>commit({type:'declineWard'})))];
    }
    if(match.choice==='legend'){
      return [h('h2',{},'Choose a legend to keep'),note('Choose one copy. The others go to the graveyard.'),
        row(match.decision.ids.map((id,index)=>button(describe(id)+' · Copy '+(index+1),()=>commit({type:'keepLegend',id}),'small')))];
    }
    if (match.choice==='mulligan') return [
      h('h2',{},'Opening hand'),note(mulliganAdvice(hand(), match.opening[0].count)+' Keep this hand, or draw seven again.'),
      row(button('Keep hand',()=>commit({type:'keep'}),'primary'),button('Mulligan',()=>commit({type:'mulligan'})))];
    if (match.choice==='bottom'||match.choice==='discard'){
      const bottom=match.choice==='bottom';
      const count=bottom?match.opening[0].count:hand().length-7;
      return [h('h2',{},bottom?'Bottom cards':'Cleanup'),note('Select '+count+' '+(count===1?'card':'cards')+' in your hand. '+picked.size+' selected.'),
        row(button(bottom?'Put on bottom':'Discard',()=>commit({type:match.choice,ids:[...picked]}),'primary',{disabled:picked.size!==count}))];
    }
    if (match.choice==='attack') return [
      h('h2',{},'Declare attackers'),note('Choose ready creatures on your battlefield. '+picked.size+' selected.'),
      row(button('Attack with selected',()=>commit({type:'attack',ids:[...picked]}),'primary',{disabled:!picked.size}),
        button('No attacks',()=>commit({type:'attack',ids:[]})))];
    if (match.choice==='block') return [
      h('h2',{},'Declare blockers'),
      note(selectedBlocker?'Choose which attacker '+describe(selectedBlocker)+' will block.':
        (blocks.size?blocks.size+' assigned. Select another blocker or confirm.':'Select one of your creatures, then a rival attacker.')),
      attackers().some(p=>has(p,'menace'))?note('An attacker with menace needs at least two blockers.'):'',
      blocks.size?h('ul',{class:'block-pairs'},[...blocks].map(([blocker,attacker])=>
        h('li',{},describe(blocker)+' → '+describe(attacker),
          button('Remove',()=>{blocks.delete(blocker);render();},'small',{'aria-label':'Remove block by '+describe(blocker)})))):'',
      row(button('Confirm blocks',()=>commit({type:'block',pairs:[...blocks]}),'primary'),
        button('No blocks',()=>commit({type:'block',pairs:[]})))];
    if (spell) {
      const object=hand().find(matchesId(spell.id))||permanent(match,spell.id);
      return [h('h2',{},spell.sacrifices?'Choose a sacrifice':'Choose a target'),note(title(object)),
        row((spell.targets||spell.sacrifices).map(id=>button(describe(id),()=>castTarget(id),'small'))),
        row(button('Cancel',()=>{spell=null;render();}))];
    }
    if (handMoves.length) {
      const lands=handMoves.filter(move=>move.type==='land');
      const named=lands.length && lands.every(move=>hand().find(matchesId(move.id)).card===hand().find(matchesId(lands[0].id)).card);
      const primary=named?button('Play '+title(hand().find(matchesId(lands[0].id))),()=>choose(lands[0]),'primary'):
        button('View playable cards',()=>{
          const tile=Array.from(refs.hand.children).find(node=>node.dataset.hand===handMoves[0].id);
          tile?.scrollIntoView({block:'nearest',inline:'center'});tile?.focus({preventScroll:true});
        },'primary');
      return [h('h2',{},match.stack.length?'You can respond':'Your move'),
        note(handMoves.length+' '+(handMoves.length===1?'card is':'cards are')+' playable.'),
        row(primary),
        row(button(match.stack.length?'Pass on stack':'Pass priority',()=>commit({type:'pass'}),'small'),
          button('Yield to next action',()=>{yielding=true;commit({type:'pass'});},'small'))];
    }
    const sources=legal.filter(item=>item.type==='mana');
    if(!getSave().settings.autoPay&&sources.length&&legal.some(item=>item.type==='cast')){
      const source=permanent(match,sources[0].id);
      const tap=sources.length===1?button('Tap '+title(source),()=>choose(sources[0]),'primary'):
        button('View ready sources',()=>{
          const control=[...root.querySelectorAll('[data-object]')].find(el=>el.dataset.object===source.id);
          control?.scrollIntoView({block:'nearest'});control?.focus({preventScroll:true});
        },'primary');
      return [h('h2',{},'Pay for a spell'),note('Tap a mana source to make spells playable from your hand.'),
        row(tap),row(button(match.stack.length?'Pass on stack':'Pass priority',()=>commit({type:'pass'}),'small'))];
    }
    return [h('h2',{},'Your priority'),
      note(match.stack.length?title(match.stack.at(-1))+' is on the stack.':'No cards in hand can be played right now.'),
      row(button(match.stack.length?'Pass on stack':'Pass priority',()=>commit({type:'pass'}),'primary'),
        button('Yield to next action',()=>{yielding=true;commit({type:'pass'});},'small'))];
  }
  function reports(potential){
    const entries=match.stack.slice().reverse();
    const stack=entries.length?entries.map((object,index)=>pickable().includes(object.id)?
      button(title(object),()=>castTarget(object.id),'small'):h('div',{class:'stack-item'},title(object)+' · '+object.kind+(index===0?' · Top':''))):
      note('Stack is empty.');
    const pool=match.players[0].mana;
    const mana=(counts,heading)=>h('div',{class:'mana-line'},h('span',{},heading),
      h('div',{class:'mana-pool'},COLORS.map(c=>h('span',{class:'mana-mark',style:'color:'+FACTIONS[c].tint},
        c+' '+counts[c]))));
    const untapped=Object.fromEntries(COLORS.map(c=>[c,potential[c]-pool[c]]));
    return [panel(h('h2',{},'Mana'),mana(pool,'Floating'),mana(untapped,'From ready sources')),panel(h('h2',{},'Stack'),stack)];
  }
  function render() {
    if (!refs || !mounted) return;
    const focused=document.activeElement?.dataset;
    refs.enemy.replaceChildren(playerBar(1));refs.you.replaceChildren(playerBar(0));
    refs.fieldEnemy.replaceChildren(...permanentRow(1));refs.fieldYou.replaceChildren(...permanentRow(0));
    const figures=arenaFormation(match,blocks,picked);
    const rowSize=[figures.filter(p=>p.side===0).length,figures.filter(p=>p.side===1).length];
    refs.figures.replaceChildren(...figures.map(actor=>actorButton(actor,rowSize[actor.side]<=2)));
    refs.arena.classList.toggle('targeting',!!spell);
    const step=PHASES[match.phase];
    refs.status.textContent=['mulligan','bottom'].includes(match.choice)?'Opening hand':
      'Turn '+match.turn+' · '+step+' · '+(match.active===0?'Your turn':'Rival turn');
    const stepIndex=STEP_GROUPS.findIndex(([,phases])=>phases.includes(match.phase));
    refs.phases.replaceChildren(...STEP_GROUPS.map(([name],i)=>h('li',{class:[i===stepIndex&&'current',i<stepIndex&&'past'].filter(Boolean).join(' '),
      'aria-current':i===stepIndex?'step':null},name)));
    refs.phases.dataset.side=match.active===0?'you':'rival';
    refs.phases.hidden=['mulligan','bottom'].includes(match.choice);
    refs.caption.textContent=match.finished?'Duel complete':
      match.choice==='attack'?'Choose attackers':match.choice==='block'?'Assign blockers':
      match.phase==='combatEnd'?'Combat complete':'';
    refs.caption.hidden=!refs.caption.textContent;
    const legal = options();
    const potential=manaForecast(match,0);
    const handStates=hand().map(object=>[object,handStatus(object,legal,potential)]);
    const handMoves=handStates.flatMap(([,status])=>status.action?[status.action]:[]);
    if (yielding && isHuman() && (match.choice || legal.some(a=>a.type!=='mana'))) yielding=false;
    refs.hand.replaceChildren(...handStates.map(([object,status])=>{
      const selecting=humanChoice()&&['bottom','discard'].includes(match.choice);
      const tile=cardTile(CARDS[object.card],{onClick:()=>chooseCard(object),available:!!status.action,
        selected:selecting?picked.has(object.id):undefined,action:status.label,reason:selecting?null:status.reason});
      tile.dataset.hand=object.id;return tile;
    }));
    const advice=coachLine({
      hints:getSave().settings.hints!==false,finished:!!match.finished,paused:automationPaused,mode,
      human:humanChoice(),priority:match.priority,active:match.active,choice:match.choice,stack:match.stack.length,
      top:match.stack.length?title(match.stack.at(-1)):'',targeting:!!spell,
      playableLands:handMoves.filter(move=>move.type==='land').length,
      playableSpells:handMoves.filter(move=>move.type==='cast').length,
      playableName:namedPlayable(handMoves),picked:picked.size,selectingBlocker:!!selectedBlocker,
      phase:match.phase,handLands:hand().some(object=>CARDS[object.card].type==='Land'),
      handSpells:hand().some(object=>CARDS[object.card].type!=='Land'),
    });
    refs.controls.replaceChildren(...[advice?h('p',{class:'coach'},advice):null,...controls(handMoves,legal),
      error?h('p',{class:'notice',role:'status'},error):null,
      match.finished?null:h('p',{class:'key-hints muted'},'Keyboard: Space passes priority, Y yields, A toggles full auto, Esc cancels a target.')].filter(Boolean));
    refs.reports.replaceChildren(...reports(potential));
    const feed=latestEvent || 'The duel is starting.';
    if(refs.latest.textContent!==feed) refs.latest.textContent=feed;
    refs.log.replaceChildren(...match.log.slice(-25).reverse().map(item=>h('li',{},eventText(item))));
    if(focused?.hand) [...refs.hand.children].find(el=>el.dataset.hand===focused.hand)?.focus({preventScroll:true});
    if(focused?.object) [...root.querySelectorAll('[data-object]')].find(el=>el.dataset.object===focused.object)?.focus({preventScroll:true});
    const currentMode = [mode,speed,yielding].join(':');
    if (modeSignature !== currentMode) {
      modeSignature=currentMode;
      refs.mode.replaceChildren(...[
        field('Control',select([['manual','Manual'],['semi','Semi-auto'],['auto','Full auto']],mode,v=>{
          mode=v;yielding=false;automationPaused=false;render();
        })),
        field('Speed',select([['1','1×'],['2','2×'],['4','4×']],String(speed),v=>{speed=Number(v);render();})),
        mode==='auto'||mode==='semi'||yielding?button('Pause automation',()=>{
          mode='manual';automationPaused=false;yielding=false;
          if (match.finished) loops=repeat;
          render();onToast('Manual control enabled.');
        },'small',{style:'align-self:end'}):null].filter(Boolean));
    }
    arena?.update(match,{selected:[...picked,...pickable(),selectedBlocker],blocks,attackers:picked});
    schedule();
  }
  function mount() {
    if (root) return root;
    const canvas=h('canvas',{'aria-hidden':'true'});
    refs={
      enemy:h('div'),you:h('div'),fieldEnemy:h('div',{class:'field-row'}),fieldYou:h('div',{class:'field-row'}),
      controls:h('div',{class:'panel battle-controls'}),reports:h('div',{class:'battle-reports'}),
      hand:h('div',{class:'hand-row'}),status:h('span',{class:'battle-status'}),
      caption:h('span',{class:'arena-caption'}),mode:h('div',{class:'actions'}),
      phases:h('ol',{class:'phase-track','aria-label':'Turn steps'}),
      figures:h('div',{class:'arena-figures','aria-label':'Battlefield creatures'}),
      latest:h('p',{class:'combat-feed','aria-live':'polite'}),
      log:h('ul',{class:'log-list'}),
    };
    refs.arena=h('div',{class:'arena art-'+art},canvas,refs.figures,refs.caption);
    const logPanel=h('details',{class:'panel battle-log'},h('summary',{},'Battle log'),refs.log);
    root=h('section',{class:'battle'},h('div',{class:'battle-top'},
      h('div',{},h('span',{class:'overline'},training?'Training duel':'Campaign duel'),h('h1',{},stage.name)),
      h('div',{class:'battle-turn'},refs.status,refs.phases),refs.mode),
      h('div',{class:'battle-layout'},h('div',{class:'battle-board'},
        h('div',{class:'ring'},refs.enemy,refs.fieldEnemy,
          refs.arena,refs.fieldYou,refs.you),
        h('section',{class:'hand'},h('h2',{},'Your hand'),refs.hand)),
        h('aside',{class:'battle-side'},refs.controls,h('div',{class:'battle-reports'},refs.reports,
          panel(refs.latest),logPanel))),
      h('div',{class:'actions',style:'margin-top:12px'},link(training?'Back to training':'Back to campaign',training?'#training':'#campaign','small'),
        button('Duel replay',openReplay,'small')));
    return root;
  }
  // Keyboard: Space/Enter passes priority, Y yields, Esc cancels targeting, A toggles full auto.
  function onKey(event){
    if(!mounted||event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey) return;
    if(/^(INPUT|SELECT|TEXTAREA|BUTTON|A)$/.test(event.target?.tagName)&&event.key!=='Escape') return;
    if(document.querySelector('dialog[open]')) return;
    const key=event.key.toLowerCase();
    if(key==='escape'&&(spell||selectedBlocker)){spell=null;selectedBlocker=null;render();event.preventDefault();return;}
    if(key==='a'){mode=mode==='auto'?'manual':'auto';yielding=false;automationPaused=false;render();onToast(mode==='auto'?'Full auto on. Press A to take control.':'Manual control enabled.');event.preventDefault();return;}
    if(!humanChoice()||match.choice||spell) return;
    if(key===' '||key==='enter'){commit({type:'pass'});event.preventDefault();}
    else if(key==='y'){yielding=true;commit({type:'pass'});event.preventDefault();}
  }
  return {
    mount,
    afterMount(){
      mounted=true;
      document.addEventListener('keydown',onKey);
      if(!arena){
        import('./stage3d.mjs').then(({makeStage})=>{
          if(!mounted||arena||!root) return;
          arena=makeStage(root.querySelector('canvas'),{
            art,speed:()=>speed,quality:()=>getSave().settings.quality||'high',
            motion:()=>getSave().settings.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches,
            onLayout(positions){
              const byId=new Map(positions.map(position=>[position.id,position]));
              for(const el of refs.figures.children){
                const pos=byId.get(el.dataset.object);
                if(!pos)continue;
                el.style.setProperty('--unit-x',pos.x+'px');
                el.style.setProperty('--unit-y',pos.y+'px');
                el.style.setProperty('--unit-h',Math.max(pos.height,30)+'px');
                el.classList.add('placed');
              }
            },
          });
          render();
        }).catch(()=>onToast('The battlefield view could not load. Cards still work; refresh to retry the 3D stage.'));
      }
      render();
    },
    pause(){mounted=false;document.removeEventListener('keydown',onKey);clearTimeout(timer);arena?.close();arena=null;},
    close(){mounted=false;document.removeEventListener('keydown',onKey);clearTimeout(timer);arena?.close();arena=null;root=null;refs=null;},
    done:()=>match.finished,
  };
}
