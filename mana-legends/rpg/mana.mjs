const ORDER='WUBRG';
export const MANA_CAP=4;
export const COLOR_OF={light:'W',steel:'W',frost:'U',time:'U',shade:'B',fire:'R',storm:'R',nature:'G'};
export const emptyPool=()=>Object.fromEntries([...ORDER].map(color=>[color,0]));
export function costLabel(cost={}){
  const parts=Object.entries(cost).filter(([,count])=>count>0).map(([color,count])=>count+(color==='C'?' generic':color));
  return parts.length?parts.join(' + '):'No mana';
}
export function canPay(pool,cost={}){
  const sim={...pool};
  let generic=cost.C||0;
  for(const [color,count] of Object.entries(cost)){
    if(color==='C')continue;
    if((sim[color]||0)<count)return false;
    sim[color]-=count;
  }
  return Object.values(sim).reduce((sum,count)=>sum+count,0)>=generic;
}
export function pay(pool,cost={}){
  const next={...pool};
  for(const [color,count] of Object.entries(cost))if(color!=='C')next[color]-=count;
  let generic=cost.C||0;
  for(const color of ORDER){
    if(!generic)break;
    const spent=Math.min(next[color]||0,generic);
    next[color]-=spent;
    generic-=spent;
  }
  return next;
}
export function discounted(cost,amount){
  if(!amount)return cost;
  const next={...cost};
  const color=Object.keys(next).find(key=>key!=='C'&&next[key]>0)||'C';
  if(!next[color])return next;
  next[color]=Math.max(1,next[color]-amount);
  if(!next[color])delete next[color];
  return next;
}
