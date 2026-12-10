import { HEROES } from './data.mjs';
import { COLOR_OF } from './mana.mjs';

const reaction={
  aurel:{name:'Dawn Response',element:'light',target:'ally',effects:[{op:'heal',power:28}],text:'Instant. Restore health to one ally.'},
  iven:{name:'Dismiss',element:'frost',target:'enemy',effects:[{op:'counter'}],text:'Instant. Counter the action the enemy is casting.'},
  mara:{name:'Grave Answer',element:'shade',target:'enemy',effects:[{op:'damage',power:18}],text:'Instant. Deal a little damage to the attacker.'},
  rhea:{name:'Spark',element:'fire',target:'enemy',effects:[{op:'damage',power:16},{op:'status',status:'burn',turns:2,value:8}],text:'Instant. Deal damage and apply Burning.'},
  senn:{name:'Veil Fog',element:'nature',target:'allAllies',effects:[{op:'fog'}],text:'Instant. Prevent the damage this enemy action would deal.'},
  darian:{name:'Shield Block',element:'steel',target:'self',effects:[{op:'status',status:'guard',turns:1,value:.5}],text:'Instant. Guard yourself.'},
  sahir:{name:'Momentary Blink',element:'time',target:'ally',effects:[{op:'advance',power:4}],text:'Instant. Pull an ally’s next turn forward.'},
  nyxara:{name:'Reflex Venom',element:'shade',target:'enemy',effects:[{op:'status',status:'poison',turns:2,value:10}],text:'Instant. Poison the attacker.'},
};
const card=(hero,name,kind,element,target,effects,text,cost)=>({
  id:hero+'-'+name.toLowerCase().replace(/[^a-z]+/g,'-'),
  name,kind,element,target,effects,description:text,instant:kind==='instant',cost,
});
export function heroDeck(id){
  const spec=reaction[id];
  const color=COLOR_OF[spec.element];
  const pip={[color]:1};
  return [
    card(id,spec.name,'instant',spec.element,spec.target,spec.effects,spec.text,pip),
    card(id,'Heirloom','equipment',spec.element,'self',[{op:'equip',attack:6}],'Artifact. Equip. This hero gets +6 attack.',pip),
    card(id,'Vanguard Plate','equipment',spec.element,'self',[{op:'equip',attack:4}],'Artifact. Equip. This hero gets +4 attack.',pip),
    card(id,'Battle Blessing','aura',spec.element,'ally',[{op:'status',status:'power',turns:3,value:.22}],'Aura. Empower an ally.',pip),
    card(id,'Shielding Light','aura',spec.element,'ally',[{op:'status',status:'shield',turns:2,value:26}],'Aura. Shield an ally.',pip),
    card(id,'Second Wind','sorcery',spec.element,'self',[{op:'heal',power:22}],'Sorcery. Restore a little health.',pip),
  ];
}
export const DECK_SIZE=6;
export function deckNames(){
  return Object.fromEntries(Object.keys(HEROES).map(id=>[id,heroDeck(id).map(entry=>entry.name)]));
}
