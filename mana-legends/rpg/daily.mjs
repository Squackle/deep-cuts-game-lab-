export const IDLE_CAP_MS=8*60*60*1000;
export const HOUR_MS=60*60*1000;
export const ARENA_DAILY_CAP=5;
export function utcDay(now){return new Date(now).toISOString().slice(0,10);}
export function blankQuests(){
  return [
    {id:'win',name:'Win a battle',goal:1,progress:0,claimed:false},
    {id:'react',name:'Play a reaction',goal:1,progress:0,claimed:false},
    {id:'summon',name:'Open the Planar Gate',goal:1,progress:0,claimed:false},
  ];
}
export function rollDay(save,now){
  const day=utcDay(now);
  if(save.day===day)return save;
  const next=structuredClone(save);
  const first=!save.day;
  next.day=day;
  if(!first){
    next.quests=blankQuests();
    next.arenaUses=0;
  }
  return next;
}
export function bumpQuest(save,id){
  const next=structuredClone(save);
  const quest=next.quests?.find(entry=>entry.id===id&&!entry.claimed);
  if(quest&&quest.progress<quest.goal)quest.progress++;
  return next;
}
export function idleDue(save,now){
  const elapsed=Math.max(0,Math.min(IDLE_CAP_MS,now-(save.lastIdle||now)));
  return {seals:Math.floor(elapsed/HOUR_MS),elapsed,capped:now-(save.lastIdle||now)>=IDLE_CAP_MS};
}
export function claimIdle(save,now,limit){
  const due=idleDue(save,now);
  if(due.seals<1)throw new Error('No idle rewards yet.');
  const next=structuredClone(save);
  next.seals=Math.min(limit,next.seals+due.seals);
  next.lastIdle=now;
  return {save:next,seals:due.seals,capped:due.capped};
}
export function claimQuest(save,id,limit){
  const next=structuredClone(save);
  const quest=next.quests.find(entry=>entry.id===id);
  if(!quest||quest.progress<quest.goal||quest.claimed)throw new Error('That quest is not ready.');
  quest.claimed=true;
  next.seals=Math.min(limit,next.seals+1);
  return next;
}
