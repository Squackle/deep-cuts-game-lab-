import { title } from './data.mjs';

const name=id=>id?title(id):'A permanent';
export function prose(events,units){
  const byId=new Map(units.map(unit=>[unit.id,unit]));
  const who=id=>{
    const unit=byId.get(id);
    return unit?title(unit.kind):'A permanent';
  };
  const lines=[];
  for(const event of events){
    if(event.kind==='action')lines.push(who(event.who)+' casts '+event.ability+'.');
    else if(event.kind==='charge')lines.push(who(event.who)+' casts '+event.ability+'. It can be countered.');
    else if(event.kind==='hit')lines.push((event.spell||'Damage')+' deals '+event.amount+' damage to '+who(event.who)+(event.tag?' ('+event.tag+')':'')+'.');
    else if(event.kind==='heal'||event.kind==='revive')lines.push(who(event.who)+' gains '+event.amount+' life.');
    else if(event.kind==='absorb')lines.push(who(event.who)+' prevents '+event.amount+' damage.');
    else if(event.kind==='interrupt')lines.push(who(event.who)+'’s charged spell is countered.');
    else if(event.kind==='countered'||event.kind==='fizzle')lines.push((event.ability||'The spell')+' is countered.');
    else if(event.kind==='fog')lines.push('Fog prevents the damage this action would deal.');
    else if(event.kind==='status')lines.push(who(event.who)+' gains '+event.status+'.');
    else if(event.kind==='phase')lines.push(event.ability+'.');
    else if(event.kind==='loyalty')lines.push(who(event.who)+' is now loyalty '+event.loyalty+' ('+event.phase+').');
    else if(event.kind==='equip')lines.push(who(event.who)+' equips '+event.ability+'.');
  }
  return lines;
}
