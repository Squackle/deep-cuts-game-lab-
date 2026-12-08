import { CARDS } from './cards.mjs';
import { act, attackOptions, available, canBlock, has, parseCost, permanent, stats } from './rules.mjs';
import { PRIORITIES } from './progression.mjs';

const lookup = object => CARDS[object.card];
const objects = (s,who) => s.players[who].field.filter(p => lookup(p).type === 'Creature');
const cost = card => Object.values(parseCost(card.cost)).reduce((a,b)=>a+b,0);
function bottom(s,who,count) {
  const hand = s.players[who].hand;
  const lands = hand.filter(p => lookup(p).type === 'Land').length;
  return hand.map(p => ({p,value:lookup(p).type === 'Land' ? (lands > 3 ? 12 : -4) : cost(lookup(p))}))
    .sort((a,b) => b.value-a.value).slice(0,count).map(item => item.p.id);
}
function attacks(s,who,profile) {
  const enemy = objects(s,1-who);
  const options = attackOptions(s,who);
  if (!enemy.length) return options.filter(p => stats(s,p)[0] > 0).map(p => p.id);
  const consider = attacker => {
    const [power,toughness] = stats(s,attacker);
    if (power <= 0) return false;
    const blockers = enemy.filter(p => canBlock(s,p,attacker));
    if (!blockers.length || has(attacker,'menace') && blockers.length < 2) return true;
    if (has(attacker,'vigilance') && profile.aggression > 0 && power >= 2) return true;
    const unsafe = blockers.some(p => {
      const [pPower,pToughness] = stats(s,p);
      if (has(attacker,'first strike') && !has(p,'first strike') && power >= pToughness-p.damage) return false;
      return pPower >= toughness-attacker.damage || pPower > 0 && has(p,'deathtouch');
    });
    return !unsafe && power >= 2 || profile.aggression === 2 && power >= 4;
  };
  return options.filter(consider).map(p => p.id);
}
function blocks(s,who) {
  const remaining = objects(s,who).slice().sort((a,b) => stats(s,a)[0]-stats(s,b)[0]);
  const pairs = [];
  const attackers = s.combat.attackers.map(id => permanent(s,id)).filter(Boolean)
    .sort((a,b) => stats(s,b)[0]-stats(s,a)[0]);
  const pressure = attackers.reduce((n,p) => n+Math.max(0,stats(s,p)[0])*(has(p,'double strike') ? 2 : 1),0);
  for (const attacker of attackers) {
    const [power,toughness] = stats(s,attacker);
    if (power <= 0) continue;
    const candidates = remaining.filter(p => canBlock(s,p,attacker));
    const count = has(attacker,'menace') ? 2 : 1;
    if (candidates.length < count) continue;
    const trade = candidates.find(p => {
      const [pPower,pToughness] = stats(s,p);
      const survivesFirst = !(has(attacker,'first strike') || has(attacker,'double strike')) ||
        has(p,'first strike') || has(p,'double strike') || pToughness-p.damage > power;
      if (has(attacker,'deathtouch') && power > 0 && pPower < power-1) return false;
      return survivesFirst && (pPower >= toughness-attacker.damage || pPower > 0 && has(p,'deathtouch')) ||
        !has(attacker,'deathtouch') && pToughness-p.damage > power;
    });
    if (!trade && pressure < s.players[who].life && (s.players[who].life > 6 || power < 3)) continue;
    const take = trade ? [trade,...candidates.filter(p => p !== trade)].slice(0,count) : candidates.slice(0,count);
    for (const p of take) {
      pairs.push([p.id,attacker.id]);
      remaining.splice(remaining.indexOf(p),1);
    }
  }
  return pairs;
}
function score(s,who,d,spec,target,profile) {
  if (!spec) return d.type === 'Creature' ? 4 + 0.4*cost(d) + 0.3*profile.aggression : d.mana ? 4+profile.mana : 3.8;
  const p = permanent(s,target);
  const hostile = p && p.controller !== who;
  const combatant = id => s.combat?.attackers.includes(id) || Object.values(s.combat?.blocks || {}).some(blocks => blocks.includes(id));
  const isRival = target === 'player-'+(1-who);
  const [power,toughness] = p && lookup(p).type === 'Creature' ? stats(s,p) : [0,1];
  const committed = s.stack.some(item => item.controller !== who && item.target === target);
  switch (spec.op) {
    case 'counter': return s.stack.some(item => item.id === target && item.controller !== who) ? 7+profile.protection : -1;
    case 'drainDamage': case 'damage':
      if (isRival) return s.players[1-who].life <= spec.amount ? 30 : s.phase === 'end' ? 3+profile.aggression : profile.aggression-1;
      return hostile && spec.amount >= toughness-p.damage ? 6+power+profile.removal : -1;
    case 'destroy': case 'exile': case 'bounce': case 'wither':
      return hostile && (spec.op !== 'wither' || toughness-p.damage <= spec.amount) ?
        4+power+profile.removal+(combatant(target) ? 1 : 0) : -1;
    case 'dive': case 'kindle': case 'pump':
      return p?.controller === who && (committed || (combatant(target) && s.phase !== 'combatEnd' && s.phase !== 'damage')) ?
        6+profile.protection : -1;
    case 'equip': case 'grow': return p?.controller === who ? 3+power : -1;
    case 'draw': return s.players[who].library.length >= spec.amount && s.players[who].hand.length <= 7 ? 4+profile.conservation/2 : -1;
    case 'explore': return s.players[who].library.length > 1 && s.players[who].hand.some(p=>lookup(p).type==='Land') ? 4+profile.mana : 1;
    case 'gain': case 'revitalize': return s.players[who].life <= 10 || spec.op==='revitalize'&&s.players[who].library.length>1 ? 3 : -1;
    case 'soldiers': case 'drakes': case 'goblins': case 'menaceTokens': return 5+profile.aggression/2;
    case 'steal': return s.players[1-who].life <= spec.amount ? 30 : 6;
    case 'growTeam': return objects(s,who).length ? 3+objects(s,who).length : -1;
    case 'team': return s.phase === 'main1' && objects(s,who).length >= 2 ? 7 : -1;
    case 'pestilence': return s.players[1-who].life===1&&s.players[who].life>1?30:-1;
    case 'sweep': return objects(s,1-who).filter(p => stats(s,p)[1]-p.damage <= spec.amount).length >
      objects(s,who).filter(p => stats(s,p)[1]-p.damage <= spec.amount).length ? 7 : -1;
    case 'revive': case 'recover': {
      const fallen = s.players[who].grave.find(item => item.id === target);
      return 4 + (fallen ? cost(lookup(fallen))/3 : 0);
    }
    default: return 0;
  }
}
export function decide(s,profile = PRIORITIES) {
  const who = s.priority;
  const player = s.players[who];
  const result = {player:who};
  if(s.choice==='legend') return {...result,type:'keepLegend',id:s.decision.ids.at(-1)};
  if(s.choice==='ward') return {...result,type:'payWard'};
  if (s.choice === 'mulligan') {
    const lands = player.hand.filter(p => lookup(p).type === 'Land').length;
    return {...result,type:s.opening[who].count < 2 && (lands < 2 || lands > 5) ? 'mulligan' : 'keep'};
  }
  if (s.choice === 'bottom') return {...result,type:'bottom',ids:bottom(s,who,s.opening[who].count)};
  if (s.choice === 'discard') return {...result,type:'discard',ids:bottom(s,who,player.hand.length-7)};
  if (s.choice === 'attack') return {...result,type:'attack',ids:attacks(s,who,profile)};
  if (s.choice === 'block') return {...result,type:'block',pairs:blocks(s,who)};
  const actions = available(s,who);
  const land = actions.find(a => a.type === 'land');
  if (land) return {...result,type:land.type,id:land.id};
  let best = {...result,type:'pass'};
  let bestValue = 0;
  for (const a of actions) {
    if (a.type === 'mana') continue;
    const d = lookup(player.hand.find(p => p.id === a.id) || permanent(s,a.id));
    const spec = d.effect || d.ability?.effect || (a.type === 'equip' ? {op:'equip'} : undefined);
    const sacrifice = a.sacrifices?.map(id => permanent(s,id)).sort((a,b) => stats(s,a)[0]-stats(s,b)[0])[0];
    for (const target of a.targets || [undefined]) {
      if (a.type === 'equip' && permanent(s,a.id).attached === target) continue;
      const value = score(s,who,d,spec,target,profile) - (sacrifice ? stats(s,sacrifice)[0] : 0);
      if (value > bestValue) {
        best = {...result,type:a.type,id:a.id,target,sacrifice:sacrifice?.id};
        bestValue = value;
      }
    }
  }
  return best;
}
export function simulate(initial,profiles = [PRIORITIES,PRIORITIES]) {
  let state = initial;
  const actions = [];
  while (!state.finished) {
    const a = decide(state,profiles[state.priority]);
    state = act(state,a); actions.push(a);
  }
  return {state,actions};
}
