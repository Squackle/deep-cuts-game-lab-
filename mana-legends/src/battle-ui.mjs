import { CARDS, COLORS, FACTIONS, cardRules, costText } from './cards.mjs';
import { act, attackOptions, available, canBlock, createMatch, has, parseCost, payment, permanent, PHASES, random, stats } from './rules.mjs';
import { reward } from './progression.mjs';
import { decide } from './ai.mjs';
import { makeArena } from './arena.mjs';
import { h,button,link,row,panel,note,field,select,cardTile } from './ui.mjs';

const title = object => CARDS[object.card].name;
const matchesId = id => object => object.id === id;
export function createBattle({stage,training,art,deck,seed,getSave,onSave,onToast,dialog}) {
  const repeat = !training && getSave().cleared.includes(stage.id) ? getSave().settings.repeat : 1;
  let setup = {decks:[deck.cards,stage.deck],seed,first:seed%2,opponent:stage.name};
  let match=createMatch(setup);
  let mode=getSave().settings.mode;
  let speed=getSave().settings.speed;
  let yielding=false;
  let automationPaused=false;
  let loops=1,counter=[];
  let picked = new Set(), blocks = new Map(), spell=null, error='', rewardText='';
  let timer=null,mounted=false, arena=null, refs=null,root=null,modeSignature='';
  const options = () => available(match,0);
  const optionsFor = id => options().filter(item=>item.id===id);
  const hand = () => match.players[0].hand;
  const isHuman = () => match.priority===0;
  const humanChoice = () => isHuman() && mode!=='auto' && !(mode==='semi'&&['attack','block'].includes(match.choice));
  const pickable = () => (spell?.targets || []);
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
      match=next;spell=null;picked.clear();blocks.clear();error='';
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
    match=createMatch(setup);counter=[];rewardText='';picked.clear();blocks.clear();spell=null;error='';yielding=false;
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
  function chooseCard(object) {
    if (humanChoice() && ['bottom','discard'].includes(match.choice)) {
      if (picked.has(object.id)) picked.delete(object.id);else picked.add(object.id);
      render();return;
    }
    const option=optionsFor(object.id)[0];
    if (isHuman() && mode!=='auto' && option) {choose(option);return;}
    dialog(title(object),cardTile(CARDS[object.card]),note('This card stays in hand until it can be played.'));
  }
  function seePermanent(object) {
    if (pickable().includes(object.id) || spell?.sacrifices?.includes(object.id)) {castTarget(object.id);return;}
    if (humanChoice() && match.choice==='attack' && attackOptions(match,0).some(matchesId(object.id))) {
      if (picked.has(object.id)) picked.delete(object.id);else picked.add(object.id);
      render();return;
    }
    const actions=isHuman()&&mode!=='auto'?optionsFor(object.id):[];
    if (actions.length===1&&actions[0].type==='mana') {choose(actions[0]);return;}
    dialog(title(object),cardTile(CARDS[object.card]),note((object.tapped?'Tapped. ':'Ready. ')+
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
    const direct=pickable().includes('player-'+who);
    const life=direct?button(p.life+' life',()=>castTarget('player-'+who),'primary small',{class:'life button primary small'}):
      h('b',{class:'life'},p.life+' life');
    const zoneButton=(name,heading)=>h('button',{type:'button',class:'zone',onClick:()=>zone(who,name,heading)},heading+' '+p[name].length);
    return h('div',{class:'player-bar'},
      h('div',{class:'player-label'},who?stage.name:'You',life),
      h('div',{class:'player-details'},h('span',{class:'zone'},'Library '+p.library.length),
        who?h('span',{class:'zone'},'Hand '+p.hand.length):null,zoneButton('grave','Graveyard'),zoneButton('exile','Exile')));
  }
  function permanentRow(who) {
    const side=match.players[who];
    const entries=side.field.map(object=>{
      const def=CARDS[object.card];
      const [power,toughness]=def.type==='Creature'?stats(match,object):[];
      const liveCombat=match.combat;
      const attacking=liveCombat?.attackers.includes(object.id);
      const blocking=Object.values(liveCombat?.blocks||{}).flat().includes(object.id);
      const sick=def.type==='Creature'&&object.entered===match.turn&&!has(object,'haste');
      const flags=[object.tapped&&'tapped',attacking&&'attacking',blocking&&'blocking',sick&&'summoning sickness'].filter(Boolean);
      const selected=picked.has(object.id);
      return h('button',{class:['permanent',...flags.filter(x=>!x.includes(' ')),selected&&'selected',
        (pickable().includes(object.id)||spell?.sacrifices?.includes(object.id))&&'target'].filter(Boolean).join(' '),
        type:'button',title:cardRules(def)||def.name,'data-object':object.id,'aria-pressed':selected?true:null,onClick:()=>seePermanent(object)},
      def.name,power!=null?h('b',{},' '+power+'/'+toughness):null,
      object.damage?' · '+object.damage+' dmg':'',object.counters?' · +'+object.counters:'',flags.length?' · '+flags.join(', '):'');
    });
    return entries.length?entries:[note(who?'Opponent’s battlefield is empty.':'Your battlefield is empty.')];
  }
  function blockOptions() {
    const attackers=match.combat.attackers.map(id=>permanent(match,id)).filter(Boolean);
    const possibles=match.players[0].field.filter(p=>attackers.some(a=>canBlock(match,p,a)));
    return h('div',{},possibles.map(p=>{
      const legal=attackers.filter(a=>canBlock(match,p,a)).map(a=>[a.id,title(a)]);
      return field(title(p),select([['','Do not block'],...legal],blocks.get(p.id)||'',value=>{
        if(value)blocks.set(p.id,value);else blocks.delete(p.id);
      }));
    }));
  }
  function openReplay() {
    const output=h('textarea',{readonly:true,rows:6},JSON.stringify({version:match.rules,setup,actions:counter}));
    dialog('Duel replay',note('The rules version, seed, decks and recorded actions can reproduce this duel.'),
      field('Replay JSON',output),button('Select text',()=>{output.focus();output.select();},'primary'));
  }
  function controls() {
    if (match.finished) {
      const title=match.winner===0?'Victory':match.winner===1?'Defeat':'Draw';
      return [h('h2',{},title),note(rewardText||(training?'Training duel complete.':'This encounter awarded no boosters.')),
        row(button('Rematch',()=>{loops=repeat;newDuel();},'primary'),link(training?'Training':'Campaign',training?'#training':'#campaign'),button('Replay JSON',openReplay,'small'))];
    }
    if (automationPaused) return [
      h('h2',{},'Paused'),note(error||'Duel paused. Switch to manual or resume automation.'),
      row(button('Resume',()=>{automationPaused=false;render();},'primary'))];
    if(!humanChoice()||!isHuman())return [h('h2',{},isHuman()?'Auto battle':'Opponent’s decision'),note(yielding?'Yielding until you have a playable action.':'Waiting for the next action.')];
    if (match.choice==='mulligan') return [
      h('h2',{},'Opening hand'),note('Keep your hand or draw seven again. A mulligan puts one more card on the bottom.'),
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
      h('h2',{},'Declare blockers'),note('Assign each blocker to one attacker. Menace requires at least two blockers.'),
      blockOptions(),row(button('Confirm blocks',()=>commit({type:'block',pairs:[...blocks]}),'primary'),button('No blocks',()=>commit({type:'block',pairs:[]})))];
    if (spell) {
      const object=hand().find(matchesId(spell.id))||permanent(match,spell.id);
      return [h('h2',{},spell.sacrifices?'Choose a sacrifice':'Choose a target'),note(title(object)),
        row((spell.targets||spell.sacrifices).map(id=>button(describe(id),()=>castTarget(id),'small'))),
        row(button('Cancel',()=>{spell=null;render();}))];
    }
    return [h('h2',{},'Your priority'),note(match.stack.length?'Pass to let the top stack item resolve once both players pass.':'Play a card or pass priority.'),
      row(button(match.stack.length?'Pass on stack':'Pass priority',()=>commit({type:'pass'}),'primary'),
        button('Yield to next action',()=>{yielding=true;commit({type:'pass'});},'small'))];
  }
  function reports(){
    const entries=match.stack.slice().reverse();
    const stack=entries.length?entries.map(object=>pickable().includes(object.id)?
      button(title(object),()=>castTarget(object.id),'small'):h('div',{class:'stack-item'},title(object)+' · '+object.kind)):
      note('Stack is empty.');
    const mana=h('div',{class:'mana-pool'},COLORS.map(c=>h('span',{class:'mana-mark',style:'color:'+FACTIONS[c].tint},
      c+' '+match.players[0].mana[c])));
    return [panel(h('h2',{},'Mana pool'),mana),panel(h('h2',{},'Stack'),stack),
      panel(h('h2',{},'Battle log'),h('ul',{class:'log-list'},match.log.slice(-20).reverse().map(item=>h('li',{},item.message))))];
  }
  function render() {
    if (!refs || !mounted) return;
    refs.enemy.replaceChildren(playerBar(1));refs.you.replaceChildren(playerBar(0));
    refs.fieldEnemy.replaceChildren(...permanentRow(1));refs.fieldYou.replaceChildren(...permanentRow(0));
    const step=PHASES[match.phase];
    refs.status.textContent=match.choice==='mulligan'||match.choice==='bottom'?'Opening hand':
      'Turn '+match.turn+' · '+step+' · '+(match.active===0?'Your turn':'Rival turn');
    refs.caption.textContent=match.finished?'Duel complete':match.choice==='mulligan'||match.choice==='bottom'?'Prepare your opening hand':step;
    const handFocus = document.activeElement?.dataset.hand;
    const legal = options();
    const playable = new Set(legal.map(a=>a.id));
    if (yielding && isHuman() && (match.choice || legal.some(a=>a.type!=='mana'))) yielding=false;
    refs.hand.replaceChildren(...hand().map(object=>{
      const tile=cardTile(CARDS[object.card],{onClick:()=>chooseCard(object),available:playable.has(object.id),selected:picked.has(object.id)});
      tile.dataset.hand=object.id;return tile;
    }));
    if(handFocus)Array.from(refs.hand.children).find(node=>node.dataset.hand===handFocus)?.focus({preventScroll:true});
    refs.controls.replaceChildren(...controls(),error?h('p',{class:'notice',role:'status'},error):'');
    refs.reports.replaceChildren(...reports());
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
    arena?.update(match,[...picked,...pickable()]);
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
    };
    root=h('section',{class:'battle'},h('div',{class:'battle-top'},
      h('div',{},h('span',{class:'overline'},training?'Training duel':'Campaign duel'),h('h1',{},stage.name)),
      refs.status,refs.mode),
      h('div',{class:'battle-layout'},h('div',{class:'battle-board'},
        h('div',{class:'ring'},refs.enemy,refs.fieldEnemy,
          h('div',{class:'arena art-'+art},canvas,refs.caption),refs.fieldYou,refs.you),
        h('section',{class:'hand'},h('h2',{},'Your hand'),refs.hand)),
        h('aside',{class:'battle-side'},refs.controls,refs.reports)),
      h('div',{class:'actions',style:'margin-top:12px'},link(training?'Back to training':'Back to campaign',training?'#training':'#campaign','small'),
        button('Duel replay',openReplay,'small')));
    return root;
  }
  return {
    mount,
    afterMount(){mounted=true;if(!arena)arena=makeArena(root.querySelector('canvas'),{motion:()=>getSave().settings.motion});render();},
    pause(){mounted=false;clearTimeout(timer);arena?.close();arena=null;},
    close(){mounted=false;clearTimeout(timer);arena?.close();arena=null;root=null;refs=null;},
    done:()=>match.finished,
  };
}
