import { action, commands, createBattle, reactions } from './combat.mjs';

export function chooseAction(state){
  const unit=state.units.find(entry=>entry.id===state.active);
  if(!unit||state.result)return {type:'pass'};
  if(state.window==='reaction'){
    const dangerous=state.intent?.id==='charge'||state.intent?.ability?.target==='allEnemies'||state.intent?.phase==='ultimate';
    const ready=reactions(state).filter(move=>!move.disabled);
    if(dangerous){
      const reaction=ready.find(move=>move.ability.effects.some(effect=>effect.op==='counter'))
        ||ready.find(move=>move.ability.effects.some(effect=>effect.op==='fog'));
      if(reaction)return {type:'react',unit:reaction.unit,id:reaction.id,target:reaction.choices[0]};
    }
    return {type:'pass'};
  }
  if(unit.side==='enemy'||unit.temporary)return {type:'auto'};
  const moves=commands(state).filter(move=>!move.disabled);
  const charged=state.units.find(entry=>entry.charging&&entry.hp);
  const weakest=state.units.filter(entry=>entry.side==='party'&&entry.hp).sort((a,b)=>a.hp/a.stats.hp-b.hp/b.stats.hp)[0];
  let move,target;
  if(charged){
    move=moves.find(entry=>entry.ability.effects.some(effect=>effect.op==='interrupt'));
    if(move)target=charged.id;
  }
  if(!move&&weakest&&weakest.hp/weakest.stats.hp<.57){
    move=moves.find(entry=>entry.ability.effects.some(effect=>effect.op==='heal'));
    if(move)target=weakest.id;
  }
  if(!move){
    const enemy=state.units.filter(entry=>entry.side==='enemy'&&entry.hp).sort((a,b)=>a.hp-b.hp)[0];
    target=enemy?.id;
    move=moves.filter(entry=>['enemy','allEnemies'].includes(entry.ability.target)).sort((a,b)=>{
      const value=entry=>(entry.ability.effects.find(effect=>effect.op==='damage')?.power||0)+(entry.ability.target==='allEnemies'?25:0);
      return value(b)-value(a);
    })[0];
  }
  return {type:'command',id:move?.id||'defend',target};
}
export function simulate(setup){
  let state=createBattle(setup);
  const tape=[];
  while(!state.result&&tape.length<360){
    const move=chooseAction(state);
    tape.push(move);
    state=action(state,move);
  }
  return {state,tape};
}
