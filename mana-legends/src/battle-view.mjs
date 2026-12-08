import { CARDS, COLORS } from './cards.mjs';
import { colorsOf, legalTargets, parseCost, payment } from './rules.mjs';

const MANA_NAMES={W:'white',U:'blue',B:'black',R:'red',G:'green',C:'colorless'};
function manaShortage(pool,cost) {
  const need=parseCost(cost);
  const lacking=COLORS.filter(color=>need[color]>pool[color])
    .map(color=>(need[color]-pool[color])+' more '+MANA_NAMES[color]);
  if(lacking.length) return 'Needs '+lacking.join(' and ')+' mana.';
  const remaining=COLORS.reduce((total,color)=>total+pool[color]-need[color],0);
  return 'Needs '+(need.generic-remaining)+' more mana of any type.';
}
export function handAction(match,object,{action,human,autoPay,potential}) {
  const d=CARDS[object.card];
  if (match.finished) return {reason:'This duel is over.'};
  if (!human) return {reason:'Manual control is paused for automation.'};
  if (match.priority!==0) return {reason:'Wait until you have priority.'};
  if (match.choice) return {reason:'Finish the current choice first.'};
  if (action?.type==='land') return {action,label:'Play land'};
  if (action?.type==='cast') {
    if(autoPay||payment(match.players[0].mana,d.cost)) return {action,label:'Cast spell'};
    return {reason:manaShortage(match.players[0].mana,d.cost)+' Tap a mana source to pay for this spell.'};
  }
  const main=match.active===0 && ['main1','main2'].includes(match.phase);
  if(d.type!=='Instant'&&!d.keywords?.includes('flash')) {
    if(!main) return {reason:d.type==='Land'?'You can play a land during your own main phase.':'You can cast this during your own main phase.'};
    if(match.stack.length) return {reason:'Wait until the stack is empty.'};
    if(d.type==='Land') return {reason:'You have used your land plays this turn.'};
  }
  const target=d.effect?.target;
  if(target&&target!=='none'&&!legalTargets(match,0,target,colorsOf(d)).length) return {reason:'There is no legal target.'};
  if(d.sacrifice&&!match.players[0].field.some(p=>CARDS[p.card].type==='Creature')) return {reason:'You need a creature to sacrifice.'};
  return {reason:manaShortage(potential,d.cost)};
}
export const eventText = event => event.message.replace(/^You takes /,'You take ').replace(/^You concedes/,'You concede');
