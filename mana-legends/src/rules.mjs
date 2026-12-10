import {CARDS, COLORS, LAND} from './cards.mjs';

export const RULES_VERSION = 'mana-legends-0.4.0';
export const MAX_ACTIONS = 10000;
const MAX_TURNS = 150;
export const PHASES = {
  upkeep:'Upkeep', draw:'Draw', main1:'First main', combat:'Beginning of combat',
  attackers:'Declare attackers', blockers:'Declare blockers', firstDamage:'First-strike damage',
  damage:'Combat damage', combatEnd:'End of combat', main2:'Second main', end:'End step',
  cleanup:'Cleanup', untap:'Untap',
};
const emptyMana = () => Object.fromEntries(COLORS.map(color => [color,0]));
const fail = (check, message) => { if (!check) throw Error(message); };
const other = p => 1 - p;
const card = p => CARDS[p.card];
export function random(seed) {
  let n = seed | 0 || 0x9e3779b9;
  n ^= n << 13; n ^= n >>> 17; n ^= n << 5;
  return n >>> 0;
}
export function shuffle(values, step) {
  for (let i = values.length - 1; i > 0; i--) {
    const j = step() % (i + 1);
    [values[i],values[j]] = [values[j],values[i]];
  }
  return values;
}
export function validateDeck(deck, inventory) {
  if (!Array.isArray(deck) || deck.length !== 40) return 'Decks must contain exactly 40 cards.';
  const counts = new Map();
  for (const id of deck) {
    const definition = typeof id === 'string' && Object.hasOwn(CARDS,id) && CARDS[id];
    if (!definition?.rarity) return 'The deck contains an unknown card.';
    if (definition.basic) continue;
    const copies = (counts.get(id) || 0) + 1;
    if (copies > (definition.copyLimit ?? 4)) return definition.name + ' exceeds its copy limit.';
    if (inventory && copies > (inventory[id] || 0)) return 'You do not own enough copies of ' + definition.name + '.';
    counts.set(id,copies);
  }
  return '';
}
export function parseCost(cost) {
  const out = emptyMana();
  out.generic = Number(cost.match(/^\d+/)?.[0] || 0);
  for (const letter of cost.replace(/^\d+/,'')) out[letter]++;
  return out;
}
export function payment(pool,cost,genericPayment) {
  const need = parseCost(cost);
  const remaining = {...pool};
  for (const color of COLORS) {
    remaining[color] -= need[color];
    if (remaining[color] < 0) return null;
  }
  let generic = need.generic;
  if (genericPayment !== undefined) {
    if (!genericPayment || typeof genericPayment !== 'object' || Array.isArray(genericPayment)) return null;
    for (const [color,count] of Object.entries(genericPayment)) {
      if (!COLORS.includes(color) || !Number.isInteger(count) || count < 0 || count > remaining[color]) return null;
      remaining[color] -= count; generic -= count;
    }
    return generic === 0 ? remaining : null;
  }
  for (const color of ['C','W','U','B','R','G']) {
    const spent = Math.min(remaining[color],generic);
    generic -= spent;
    remaining[color] -= spent;
  }
  return generic ? null : remaining;
}

export const permanent = (s,id) => s.players.flatMap(player => player.field).find(p => p.id === id);
const creature = p => p && card(p).type === 'Creature';
const creatures = (s,who) => s.players[who].field.filter(creature);
export const has = (p,word) => card(p).keywords?.includes(word) || p.words?.includes(word) || false;
// A card's colors: explicit `colors` (multicolor cards) or its single faction color; lands and colorless are colorless.
export const colorsOf = d => d.type === 'Land' ? [] : String(d.colors ?? (d.color === 'C' ? '' : d.color || '')).split('').filter(Boolean);
// 702.16: protection from a color.
export const protectedFrom = (p,colors) => !!colors?.length && (card(p).protection || []).some(color => colors.includes(color));
const legendary = p => !!card(p).legendary;
const artifact = p => card(p).artifact;
export const summoningSick=(s,p)=>creature(p)&&!has(p,'haste')&&p.entered>=s.turn-Number(s.active!==p.controller);
export const landLimit=player=>1+(player.extraLands||0);
export function stats(s,p) {
  const [equipPower,equipToughness] = s.players.flatMap(player => player.field)
    .filter(item => item.attached === p.id).reduce(([power,toughness],item) =>
      [power+card(item).bonus[0],toughness+card(item).bonus[1]],[0,0]);
  const wastes=card(p).wastesBonus?s.players[p.controller].field.filter(land=>land.card===LAND.C).length:0;
  return [card(p).power+p.counters+p.powerMod+equipPower+wastes,card(p).toughness+p.counters+p.toughnessMod+equipToughness+wastes];
}
function log(s,message,event = {}) {
  s.log.push({message,...event,seq:++s.eventId});
  if (s.log.length > 100) s.log.shift();
}
const label = (s,p) => p === 0 ? 'You' : s.names[1];
const playerId = p => 'player-'+p;
const allocate = s => 'o'+(++s.serial);
const makeCard = (s,id,owner) => ({id:allocate(s),card:id,owner});
const intoLibrary = (s,p,cards) => shuffle(cards,() => (s.rng = random(s.rng)));
function draw(s,p,n) {
  const player = s.players[p];
  for (let i = 0; i < n; i++) {
    const object = player.library.shift();
    if (object) player.hand.push(object);
    else player.emptyDraw = true;
  }
}
export function createMatch({decks,seed,first=0,opponent='The Sentinel'}) {
  fail(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff,'Invalid seed.');
  fail(Array.isArray(decks) && decks.length === 2 && decks.every(deck => !validateDeck(deck)),'Invalid match decks.');
  fail(first === 0 || first === 1,'Invalid starting player.');
  const s = {
    rules:RULES_VERSION,rng:seed,seed,serial:0,eventId:0,names:['You',String(opponent).slice(0,64)],players:[],
    active:first, priority:first,turn:1,phase:'untap',passes:0,choice:'mulligan',combat:null,
    opening:[{count:0,kept:false,decided:false},{count:0,kept:false,decided:false}], bottomQueue:[],
    stack:[],pending:[],decision:null,log:[],winner:null,finished:false,actions:0,
  };
  s.players = decks.map((deck,p) => ({
    life:20, library:intoLibrary(s,p,deck.map(id => makeCard(s,id,p))), hand:[],field:[],
    grave:[],exile:[],mana:emptyMana(),lands:0,extraLands:0,emptyDraw:false,
  }));
  draw(s,0,7); draw(s,1,7);
  return s;
}
const mayMain = (s,p) => p === s.active && (s.phase === 'main1' || s.phase === 'main2') && s.stack.length === 0;
const canMana = (s,p) => !!card(p).mana&&!p.tapped&&!summoningSick(s,p);
export function manaForecast(s,who) {
  const pool={...s.players[who].mana};
  for(const source of s.players[who].field.filter(p=>canMana(s,p))) {
    for(const color of card(source).mana) pool[color]++;
  }
  return pool;
}
function useSource(s,who,source) {
  source.tapped = true;
  for (const color of card(source).mana) s.players[who].mana[color]++;
  log(s,card(source).name+' channels mana.',{kind:'mana',side:who,card:source.card});
}
function planPayment(s,who,cost,excluded) {
  const pool = {...s.players[who].mana};
  const sources = s.players[who].field.filter(p => p.id!==excluded&&canMana(s,p));
  const use = [];
  function tapUntil(test, suitable) {
    for (const source of sources) {
      if (test()) break;
      if (use.includes(source) || !suitable(source)) continue;
      use.push(source);
      for (const color of card(source).mana) pool[color]++;
    }
  }
  const need = parseCost(cost);
  for (const color of COLORS) tapUntil(() => pool[color] >= need[color],source => card(source).mana.includes(color));
  const weight = source => card(source).mana[0] === 'C' ? 0 : creature(source) ? 2 : 1;
  sources.sort((a,b) => weight(a)-weight(b));
  tapUntil(() => !!payment(pool,cost),() => true);
  return payment(pool,cost) ? use.map(p => p.id) : null;
}
function pay(s,who,cost,auto,spend,excluded) {
  if (auto) {
    const plan = planPayment(s,who,cost,excluded);
    fail(plan,'Insufficient mana.');
    for (const id of plan) useSource(s,who,permanent(s,id));
  }
  const remaining = payment(s.players[who].mana,cost,spend);
  fail(remaining,'Insufficient mana.');
  s.players[who].mana = remaining;
}
export const payable = (s,p,cost) => planPayment(s,p,cost) !== null;
function queue(s,who,source,effect) {
  if (effect) s.pending.push({id:allocate(s),kind:'trigger',controller:who,card:source.card,effect});
}
function field(s,who,object,tapped = false) {
  const placed = {...object, controller:who,tapped,entered:s.turn, damage:0,counters:0,
    powerMod:0,toughnessMod:0,deathMark:false,words:[],attached:null};
  s.players[who].field.push(placed);
  log(s,card(placed).name+' arrives.',{kind:'summon',side:who,id:placed.id,card:placed.card});
  queue(s,who,placed,card(placed).enter);
  if(creature(placed)) for(const source of s.players[who].field){
    const d=card(source);
    if(d.allyArrives&&(d.allyArrivesMinPower==null||stats(s,placed)[0]>=d.allyArrivesMinPower)) queue(s,who,source,d.allyArrives);
  }
}
function remove(s,p,destination,watch = s.players[p.controller].field) {
  const who = p.controller;
  s.players[who].field = s.players[who].field.filter(entry => entry.id !== p.id);
  if(destination==='grave') queue(s,who,p,card(p).dies);
  if (destination === 'grave' && creature(p)) {
    for (const source of watch) queue(s,who,source,card(source).allyDies);
  }
  for (const player of s.players) for (const item of player.field) if (item.attached === p.id) item.attached = null;
  if (!p.card.startsWith('token-')) s.players[p.owner][destination].push(makeCard(s,p.card,p.owner));
  log(s,card(p).name+({grave:' falls.',hand:' returns to hand.',exile:' is exiled.'}[destination]),
    {kind:destination === 'grave' ? 'death' : 'leave',side:who,id:p.id,card:p.card});
}
function finish(s,winner,message) {
  s.finished = true; s.winner = winner; s.choice = null; log(s,message,{kind:'result'});
}
function settle(s) {
  const deficient = s.players.map(p => p.life <= 0 || p.emptyDraw);
  if (deficient.some(Boolean)) {
    const winner = deficient.every(Boolean) ? null : deficient[0] ? 1 : 0;
    finish(s,winner,winner === 0 ? 'Victory.' : winner === 1 ? 'Defeat.' : 'The duel ends in a draw.');
    return;
  }
  let deaths;
  do {
    const board = s.players.map(p => p.field.slice());
    deaths = board.flat().filter(p => {
      if (!creature(p)) return false;
      const [,toughness] = stats(s,p);
      // 704.5f toughness 0 or less always applies; 704.5g/h lethal and deathtouch damage destroy (702.12 indestructible).
      return toughness <= 0 || !has(p,'indestructible') && (p.damage >= toughness || p.deathMark);
    });
    for (const p of deaths) remove(s,p,'grave',board[p.controller]);
  } while (deaths.length);
  for (const who of [s.active,other(s.active)]) {
    const legends=s.players[who].field.filter(legendary);
    const duplicate=legends.find(p=>legends.some(other=>other.id!==p.id&&other.card===p.card));
    if(duplicate){
      s.decision={resume:s.priority,ids:legends.filter(p=>p.card===duplicate.card).map(p=>p.id)};
      s.choice='legend';s.priority=who;return;
    }
  }
  for (const p of [s.active,other(s.active)]) {
    const triggers = s.pending.filter(entry => entry.controller === p);
    for (const entry of triggers) log(s,card(entry).name+' triggers.');
    s.stack.push(...triggers);
  }
  s.pending = [];
}
function damage(s,target,amount,source,who,sourceColors = source ? colorsOf(card(source)) : []) {
  if (amount <= 0) return;
  const p = typeof target === 'string' ? Number(target.at(-1)) : target.controller;
  if (typeof target !== 'string' && protectedFrom(target,sourceColors)) {
    log(s,'Protection prevents damage to '+card(target).name+'.',{kind:'prevent',side:p,id:target.id});
    return;
  }
  if (typeof target === 'string') s.players[p].life -= amount;
  else {
    target.damage += amount;
    if (source && has(source,'deathtouch')) target.deathMark = true;
  }
  if (source && has(source,'lifelink')) s.players[who].life += amount;
  if (source&&typeof target==='string'&&card(source).playerHit) queue(s,who,source,{op:card(source).playerHit,amount});
  log(s,(typeof target === 'string' ? label(s,p) : card(target).name)+' takes '+amount+' damage.',
    {kind:'damage',side:p,id:target.id,amount,source:source?.id});
}
function inCombat(s,p) {
  return s.combat && (s.combat.attackers.includes(p.id) || Object.values(s.combat.blocks).some(ids => ids.includes(p.id)));
}
export function legalTargets(s,who,target,sourceColors = []) {
  if (!target || target === 'none') return [];
  if (target === 'spell' || target === 'creatureSpell') return s.stack.filter(item =>
    item.kind === 'spell' && (target !== 'creatureSpell' || card(item).type === 'Creature')).map(item => item.id);
  if (target === 'player') return [playerId(0),playerId(1)];
  if (target === 'grave') return s.players[who].grave.filter(creature).map(p => p.id);
  if (target === 'stackItem') return s.stack.map(item => item.id);
  const pool = s.players.flatMap(player => player.field).filter(p => (p.controller === who || !has(p,'hexproof')) &&
    !protectedFrom(p,sourceColors));
  const match = {
    combatant:p => creature(p) && inCombat(s,p),
    friendlyEngaged:p=>creature(p)&&p.controller===who&&(
      !!s.combat?.blocks[p.id]?.length||Object.values(s.combat?.blocks||{}).some(ids=>ids.includes(p.id))),
    sturdy:p=>creature(p)&&stats(s,p)[1]>=4,
    creature, friendly:p => creature(p) && p.controller === who,
    enemy:p => creature(p) && p.controller !== who,
    smallEnemy:p => creature(p) && p.controller !== who && stats(s,p)[0] <= 3,
    any:creature, artifact, material:p=>artifact(p)||card(p).type==='Enchantment',
    nonblack:p=>creature(p)&&!colorsOf(card(p)).includes('B'),
    nonlegendary:p=>creature(p)&&!card(p).legendary,
    artifactOrCreature:p=>creature(p)||artifact(p),
  };
  const ids = pool.filter(match[target]).map(p => p.id);
  return target === 'any' ? [...ids,playerId(0),playerId(1)] : ids;
}
const targeted = effect => effect?.target && effect.target !== 'none';
function effectResolve(s,who,spec,targetId,sourceId,sourceColors = []) {
  if (!spec || targeted(spec) && !legalTargets(s,who,spec.target,sourceColors).includes(targetId)) return false;
  const p = permanent(s,targetId);
  const amount=spec.op==='hoof'?creatures(s,who).length:spec.amount;
  const player = s.players[who];
  const rival = s.players[other(who)];
  switch (spec.op) {
    case 'damage': damage(s,p || targetId,amount,null,who,sourceColors); break;
    case 'rivalDamage': damage(s,playerId(other(who)),amount,null,who,sourceColors); break;
    case 'drainDamage': damage(s,p||targetId,amount,null,who,sourceColors);player.life+=amount;break;
    case 'sweepRival': for(const target of creatures(s,other(who))) damage(s,target,amount,null,who,sourceColors);break;
    case 'pestilence':
      for(const target of [...creatures(s,0),...creatures(s,1),playerId(0),playerId(1)]) damage(s,target,amount,null,who,sourceColors);
      break;
    case 'sweep': for (const target of s.players.flatMap(side => side.field).filter(creature)) damage(s,target,amount,null,who,sourceColors); break;
    case 'destroy':
      if (has(p,'indestructible')) log(s,card(p).name+' is indestructible.',{kind:'prevent',side:p.controller,id:p.id});
      else remove(s,p,'grave');
      break;
    case 'destroyTapped': {
      const board=s.players.map(side=>side.field.slice());
      for(const list of board) for(const target of list) if(creature(target)&&target.tapped&&!has(target,'indestructible'))
        remove(s,target,'grave',board[target.controller]);
      break;
    }
    case 'ward': {
      const item=s.stack.find(entry=>entry.id===targetId);
      if(!item) break;
      const cost=String(amount);
      if(payable(s,item.controller,cost)){
        s.decision={resume:s.priority,item:item.id,cost};
        s.choice='ward';s.priority=item.controller;
      } else counterWard(s,item.id);
      break;
    }
    case 'exile': remove(s,p,'exile'); break;
    case 'bounce': remove(s,p,'hand'); break;
    case 'counter': {
      const index = s.stack.findIndex(item => item.id === targetId);
      const [countered] = s.stack.splice(index,1);
      s.players[countered.owner].grave.push(makeCard(s,countered.card,countered.owner));
      log(s,card(countered).name+' is countered.');
      break;
    }
    case 'draw': draw(s,who,amount); log(s,label(s,who)+' · draw '+amount+'.'); break;
    case 'gain': player.life += amount; break;
    case 'revitalize': player.life+=amount;draw(s,who,1);break;
    case 'explore': player.extraLands=(player.extraLands||0)+1;draw(s,who,1);break;
    case 'growTeam': for(const target of creatures(s,who)) target.counters+=amount;break;
    case 'dive': p.toughnessMod+=amount;p.words.push('hexproof');break;
    case 'kindle': p.powerMod+=amount;p.words.push('first strike');break;
    case 'drain': rival.life -= amount; break;
    case 'steal': rival.life -= amount; player.life += amount; break;
    case 'grow': p.counters += amount; break;
    case 'guard': p.powerMod += amount; p.toughnessMod += 3; break;
    case 'fury': p.powerMod += amount; break;
    case 'wither': p.powerMod -= amount; p.toughnessMod -= amount; break;
    case 'pump': p.powerMod += amount; p.toughnessMod += amount; break;
    case 'veil': p.words.push('hexproof'); break;
    case 'team': case 'hoof': for (const target of creatures(s,who)) {
      target.powerMod += amount; target.toughnessMod += amount; target.words.push('trample');
    } break;
    case 'soldiers': case 'humanSoldier': case 'drakes': case 'zombie': case 'goblins':
    case 'menaceTokens': case 'wurmPair': {
      const spawns={
        soldiers:['soldier'],humanSoldier:['human-soldier'],drakes:['drake'],zombie:['zombie'],goblins:['goblin'],
        menaceTokens:['snake','wolf','elephant'],wurmPair:['deathtouch-wurm','lifelink-wurm'],
      }[spec.op];
      for(const id of spawns) for(let i=0;i<(amount||1);i++) field(s,who,makeCard(s,'token-'+id,who));
      break;
    }
    case 'revive': case 'recover': {
      const index = player.grave.findIndex(item => item.id === targetId);
      const [object] = player.grave.splice(index,1);
      if (spec.op === 'revive') field(s,who,object);
      else player.hand.push(object);
      break;
    }
    case 'equip': {
      const source = permanent(s,sourceId);
      if (source) source.attached = p.id;
      break;
    }
    default: throw Error('Unsupported effect.');
  }
  return true;
}
function resolve(s) {
  const item = s.stack.pop();
  const d = card(item);
  log(s,d.name+' resolves.',{kind:'resolve',side:item.controller,card:item.card});
  if (item.kind === 'spell' && !['Instant','Sorcery'].includes(d.type)) {
    field(s,item.controller,makeCard(s,item.card,item.owner));
  } else {
    const resolved = effectResolve(s,item.controller,item.effect,item.target,item.source,colorsOf(d));
    if (!resolved) log(s,d.name+' has no legal target.');
    if (item.kind === 'spell') s.players[item.owner].grave.push(makeCard(s,item.card,item.owner));
  }
}
export function attackOptions(s,who) {
  return creatures(s,who).filter(p=>!p.tapped&&!has(p,'defender')&&!summoningSick(s,p));
}
export function canBlock(s,blocker,attacker) {
  return creature(blocker) && creature(attacker) && !card(attacker).unblockable && !blocker.tapped && blocker.controller !== attacker.controller &&
    (!has(attacker,'flying') || has(blocker,'flying') || has(blocker,'reach')) &&
    !protectedFrom(attacker,colorsOf(card(blocker)));
}
function combatDamage(s,first) {
  const snapshot = s.combat.strikes;
  const hits = [];
  const eligible = p => p && (first ? snapshot.includes(p.id) : !snapshot.includes(p.id) || has(p,'double strike'));
  const emit = (source,target,amount) => { if (amount > 0) hits.push({source,target,amount}); };
  for (const id of s.combat.attackers) {
    const attacker = permanent(s,id);
    if (!attacker) continue;
    const assigned = s.combat.blocks[id] || [];
    const blockers = assigned.map(id => permanent(s,id)).filter(Boolean);
    for (const blocker of blockers) if (eligible(blocker)) emit(blocker,attacker,Math.max(0,stats(s,blocker)[0]));
    if (!eligible(attacker)) continue;
    let remaining = Math.max(0,stats(s,attacker)[0]);
    const trample = has(attacker,'trample');
    for (const [i,blocker] of blockers.entries()) {
      const lethal = Math.max(0,stats(s,blocker)[1]-blocker.damage);
      const share = !trample && i === blockers.length-1 ? remaining :
        Math.min(remaining,has(attacker,'deathtouch') && lethal > 0 ? 1 : lethal);
      emit(attacker,blocker,share);
      remaining -= share;
    }
    if (!assigned.length || trample) emit(attacker,playerId(other(s.active)),remaining);
  }
  for (const {source,target,amount} of hits) {
    log(s,card(source).name+' strikes.',{kind:'attack',side:source.controller,id:source.id});
    damage(s,target,amount,source,source.controller);
  }
}
function change(s,phase) {
  s.phase = phase; s.players.forEach(p => { p.mana = emptyMana(); });
  s.passes = 0; s.priority = s.active; s.choice = null;
}
function upkeep(s) {
  change(s,'untap');
  const p = s.players[s.active];
  p.lands = 0; p.extraLands = 0;
  for (const object of p.field) object.tapped = false;
  change(s,'upkeep');
  for (const source of p.field) queue(s,s.active,source,card(source).upkeep);
  log(s,'Turn '+s.turn+' · '+label(s,s.active),{kind:'turn',side:s.active});
}
function nextTurn(s) {
  if (s.turn >= MAX_TURNS) { finish(s,null,'The duel reached its turn limit.'); return; }
  s.turn++; s.active = other(s.active);
  upkeep(s);
}
function clean(s) {
  const eventId = s.eventId;
  for (const player of s.players) for (const p of player.field) {
    p.damage = 0; p.deathMark = false; p.powerMod = 0; p.toughnessMod = 0; p.words = [];
  }
  settle(s);
  if (!s.finished && !s.choice && !s.stack.length && eventId === s.eventId) nextTurn(s);
}
function cleanup(s) {
  change(s,'cleanup');
  if (s.players[s.active].hand.length > 7) s.choice = 'discard';
  else clean(s);
}
function nextPhase(s) {
  switch (s.phase) {
    case 'upkeep':
      change(s,'draw');
      if (s.turn > 1) draw(s,s.active,1);
      break;
    case 'draw': change(s,'main1'); break;
    case 'main1': change(s,'combat'); s.combat = {attackers:[],blocks:{},strikes:[]}; break;
    case 'combat':
      change(s,'attackers');
      if (attackOptions(s,s.active).length) s.choice = 'attack';
      break;
    case 'attackers':
      if (!s.combat.attackers.some(id => permanent(s,id))) change(s,'combatEnd');
      else {
        change(s,'blockers');
        if (creatures(s,other(s.active)).some(p => s.combat.attackers.some(id => canBlock(s,p,permanent(s,id))))) {
          s.priority = other(s.active); s.choice = 'block';
        }
      }
      break;
    case 'blockers': {
      const attackers = s.combat.attackers.filter(id => permanent(s,id));
      const participants = attackers.flatMap(id => [id,...(s.combat.blocks[id] || [])]);
      s.combat.strikes = participants.filter(id => {
        const p = permanent(s,id);
        return p && (has(p,'first strike') || has(p,'double strike'));
      });
      const first = s.combat.strikes.length > 0;
      change(s,first ? 'firstDamage' : 'damage');
      combatDamage(s,first);
      break;
    }
    case 'firstDamage': change(s,'damage'); combatDamage(s,false); break;
    case 'damage': change(s,'combatEnd'); break;
    case 'combatEnd': change(s,'main2'); s.combat = null; break;
    case 'main2': change(s,'end'); break;
    case 'end': case 'cleanup': cleanup(s); break;
    default: throw Error('Unknown phase.');
  }
}
function opening(s,who,action) {
  const player = s.players[who];
  const current = s.opening[who];
  if (s.choice === 'bottom') {
    fail(action.type === 'bottom' && Array.isArray(action.ids) && action.ids.length === current.count,'Choose cards to put on the bottom.');
    const chosen = new Set(action.ids);
    fail(chosen.size === current.count && action.ids.every(id => player.hand.some(p => p.id === id)),'Invalid cards.');
    for (const id of action.ids) player.library.push(player.hand.splice(player.hand.findIndex(p => p.id === id),1)[0]);
    if (current.count === 7) current.kept = true;
    s.bottomQueue.shift();
    if (s.bottomQueue.length) s.priority = s.bottomQueue[0];
    else startOpeningRound(s);
    return;
  }
  fail(action.type === 'keep' || action.type === 'mulligan' && current.count < 7,'Keep or take a mulligan.');
  current.decided = true;
  current.kept = action.type === 'keep';
  if (!s.opening[other(who)].decided && !s.opening[other(who)].kept) {
    s.priority = other(who);
    return;
  }
  s.bottomQueue = [s.active,other(s.active)].filter(p => !s.opening[p].kept);
  for (const p of s.bottomQueue) {
    const side = s.players[p];
    side.library.push(...side.hand); side.hand = [];
    intoLibrary(s,p,side.library); draw(s,p,7);
    s.opening[p].count++;
  }
  if (s.bottomQueue.length) { s.choice = 'bottom'; s.priority = s.bottomQueue[0]; }
  else upkeep(s);
}
function startOpeningRound(s) {
  if (s.opening.every(row => row.kept)) { upkeep(s); return; }
  for (const row of s.opening) row.decided = row.kept;
  s.choice = 'mulligan';
  s.priority = s.opening[s.active].kept ? other(s.active) : s.active;
}
export function available(s,who) {
  const result = [];
  const player = s.players[who];
  if (s.finished || s.choice || s.priority !== who) return result;
  const main = mayMain(s,who);
  for (const object of player.hand) {
    const d = card(object);
    if (d.type === 'Land') {
      if (main && player.lands < landLimit(player)) result.push({type:'land',id:object.id});
      continue;
    }
    if (!main && d.type !== 'Instant' && !d.keywords?.includes('flash') || !payable(s,who,d.cost)) continue;
    const spec = d.effect;
    const targets = targeted(spec) ? legalTargets(s,who,spec.target,colorsOf(d)) : undefined;
    if (targets && !targets.length) continue;
    const sacrifices = d.sacrifice ? creatures(s,who).map(p => p.id) : undefined;
    if (sacrifices && !sacrifices.length) continue;
    result.push({type:'cast',id:object.id,targets,sacrifices});
  }
  for (const object of player.field) {
    const d = card(object);
    if (canMana(s,object)) result.push({type:'mana',id:object.id});
    if (d.equip && main && payable(s,who,d.equip)) {
      const targets = legalTargets(s,who,'friendly');
      if (targets.length) result.push({type:'equip',id:object.id,targets});
    }
    if (d.ability&&!(d.ability.tap&&(object.tapped||summoningSick(s,object)))&&planPayment(s,who,d.ability.cost,d.ability.tap?object.id:undefined)) {
      const spec = d.ability.effect;
      const targets = targeted(spec) ? legalTargets(s,who,spec.target,colorsOf(d)) : undefined;
      if (!targets || targets.length) result.push({type:'ability',id:object.id,targets});
    }
  }
  return result;
}
function play(s,who,a) {
  const player = s.players[who];
  const legal = available(s,who).find(item => item.type === a.type && item.id === a.id);
  fail(legal,'That action is unavailable at this step.');
  s.passes = 0;
  if (a.type === 'mana') { useSource(s,who,permanent(s,a.id)); return; }
  const source = a.type === 'cast' || a.type === 'land' ? player.hand.find(p => p.id === a.id) : permanent(s,a.id);
  const d = card(source);
  if (a.type === 'land') {
    player.lands++; player.hand = player.hand.filter(p => p.id !== a.id); field(s,who,source); return;
  }
  if (legal.targets) fail(legal.targets.includes(a.target),'Choose a legal target.');
  if (legal.sacrifices) fail(legal.sacrifices.includes(a.sacrifice),'Choose a creature to sacrifice.');
  if (a.type === 'cast') {
    pay(s,who,d.cost,a.auto !== false,a.spend);
    if (d.sacrifice) remove(s,permanent(s,a.sacrifice),'grave');
    player.hand = player.hand.filter(p => p.id !== a.id);
    s.stack.push({...source,controller:who,kind:'spell',effect:d.effect,target:a.target});
    log(s,d.name+' is cast.',{kind:'casting',side:who,card:d.id});
    wardCheck(s,who,a.target,s.stack.at(-1).id);
  } else {
    const equip = a.type === 'equip';
    pay(s,who,equip?d.equip:d.ability.cost,a.auto!==false,a.spend,!equip&&d.ability.tap?source.id:undefined);
    if(!equip&&d.ability.tap) source.tapped=true;
    if(!equip&&d.ability.sacrifice) remove(s,source,'grave');
    s.stack.push({id:allocate(s),kind:'ability',card:d.id,controller:who,source:source.id,target:a.target,
      effect:equip ? {op:'equip',amount:0,target:'friendly'} : d.ability.effect});
    log(s,d.name+' is activated.',{kind:'casting',side:who,card:d.id});
    wardCheck(s,who,a.target,s.stack.at(-1).id);
  }
}
function wardCheck(s,who,targetId,stackId) {
  const target = targetId && permanent(s,targetId);
  if (!target || target.controller === who || !card(target).ward) return;
  s.stack.push({id:allocate(s),kind:'trigger',card:target.card,controller:target.controller,source:target.id,
    target:stackId,effect:{op:'ward',amount:Number(card(target).ward),target:'stackItem'}});
  log(s,card(target).name+' ward triggers.',{kind:'ward',side:target.controller});
}
function counterWard(s,id) {
  const position=s.stack.findIndex(item=>item.id===id);
  if(position<0)return;
  const [item]=s.stack.splice(position,1);
  if(item.kind==='spell') s.players[item.owner].grave.push(makeCard(s,item.card,item.owner));
  log(s,card(item).name+' is countered by ward.',{kind:'counter',side:item.controller,card:item.card});
}
function resolveDecision(s,who,a) {
  const pending=s.decision;
  if(s.choice==='ward'){
    fail(a.type==='payWard'||a.type==='declineWard','Choose whether to pay ward.');
    if(a.type==='payWard') {pay(s,who,pending.cost,true);log(s,label(s,who)+' pays ward.',{kind:'ward',side:who});}
    else counterWard(s,pending.item);
  } else {
    fail(a.type==='keepLegend'&&pending.ids.includes(a.id),'Choose a legend to keep.');
    const board=s.players[who].field.slice();
    for(const id of pending.ids) if(id!==a.id) remove(s,permanent(s,id),'grave',board);
  }
  s.choice=null;s.decision=null;s.priority=pending.resume;
}
export function act(previous,a) {
  fail(a && typeof a.type === 'string','Invalid action.');
  fail(!previous.finished && previous.actions < MAX_ACTIONS,'The match has ended.');
  const s = structuredClone(previous);
  const who = s.priority;
  fail(a.player === who,'The other side has priority.');
  s.actions++;
  if(s.choice==='ward'||s.choice==='legend') resolveDecision(s,who,a);
  else if (s.choice === 'mulligan' || s.choice === 'bottom') opening(s,who,a);
  else if (s.choice === 'discard') {
    const hand = s.players[who].hand;
    fail(a.type === 'discard' && Array.isArray(a.ids) && new Set(a.ids).size === hand.length-7 &&
      a.ids.length === hand.length-7 && a.ids.every(id => hand.some(p => p.id === id)),'Choose cards to discard down to seven.');
    for (const id of a.ids) s.players[who].grave.push(hand.splice(hand.findIndex(p => p.id === id),1)[0]);
    s.choice = null; clean(s);
  } else if (s.choice === 'attack') {
    const options = attackOptions(s,who);
    fail(a.type === 'attack' && Array.isArray(a.ids) && a.ids.length === new Set(a.ids).size &&
      a.ids.every(id => options.some(p => p.id === id)),'Illegal attackers.');
    s.combat.attackers = [...a.ids];
    for (const id of a.ids) {
      const p = permanent(s,id);
      if (!has(p,'vigilance')) p.tapped = true;
    }
    log(s,label(s,who)+' · '+a.ids.length+' attacking.',{kind:'declare',side:who});
    s.choice = null;
  } else if (s.choice === 'block') {
    fail(a.type === 'block' && Array.isArray(a.pairs) && a.pairs.length <= s.players[who].field.length,'Illegal blockers.');
    const used = new Set();
    for (const pair of a.pairs) {
      fail(Array.isArray(pair) && pair.length === 2,'Invalid block pair.');
      const [blocker,attacker] = pair;
      const p = permanent(s,blocker);
      fail(p?.controller === who && !used.has(blocker) && s.combat.attackers.includes(attacker) && canBlock(s,p,permanent(s,attacker)),'Illegal block assignment.');
      used.add(blocker); (s.combat.blocks[attacker] ||= []).push(blocker);
    }
    for (const [attacker,blockers] of Object.entries(s.combat.blocks)) fail(blockers.length > 1 || !has(permanent(s,attacker),'menace'),'Menace requires at least two blockers.');
    s.choice = null; s.priority = s.active;
    log(s,label(s,who)+' · '+used.size+' blocking.',{kind:'declare',side:who});
  } else if (a.type === 'pass') {
    if (!s.passes) { s.passes = 1; s.priority = other(who); }
    else {
      s.passes = 0; s.priority = s.active;
      if (s.stack.length) resolve(s);
      else nextPhase(s);
    }
  } else if (a.type === 'concede') finish(s,other(who),label(s,who)+' concedes.');
  else play(s,who,a);
  if (!s.finished && !s.choice) settle(s);
  if (!s.finished && s.actions === MAX_ACTIONS) finish(s,null,'The duel reached its action limit.');
  return s;
}
export function replay(setup,actions) {
  fail(Array.isArray(actions) && actions.length <= MAX_ACTIONS,'Invalid replay.');
  return actions.reduce(act,createMatch(setup));
}
