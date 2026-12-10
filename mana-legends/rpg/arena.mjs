import { HEROES } from './data.mjs';
import { simulate } from './ai.mjs';

const NAMES=['Lantern Company','Tideglass Watch','Cinder Patrol','Rootcircle','Veil Court'];
const step=n=>(Math.imul(n,1664525)+1013904223)>>>0;
export function ghostTeams(seed=1){
  const ids=Object.keys(HEROES);
  let n=(seed>>>0)||1;
  return NAMES.map((name,index)=>{
    const party=[];
    while(party.length<4){
      n=step(n);
      const id=ids[n%ids.length];
      if(!party.includes(id))party.push(id);
    }
    return {id:'ghost-'+index,name,commander:'gate',source:'ghost',
      party:party.map(id=>({id,level:1+index%4,upgrade:0,awaken:0}))};
  });
}
export function createDefenseBook(adapter=null){
  return {
    mode:adapter?'remote':'ghost',
    needs:'A Cloudflare KV namespace bound as MANA_ARENA, plus a Pages Function that validates defense snapshots. Lab presence expires in 180 seconds and the retired leaderboard database is not a defense store.',
    async list(seed){
      if(adapter){
        const remote=await adapter.list();
        if(Array.isArray(remote)&&remote.length)return remote.map(team=>({...team,source:'player'}));
      }
      return ghostTeams(seed);
    },
    async publish(team){
      if(!adapter)return {stored:'local',team};
      return adapter.publish(team);
    },
  };
}
export function arenaFight(party,ghost,seed,commander='gate'){
  return simulate({stageId:'arena',seed,party,rival:ghost.party,commander,training:true});
}
