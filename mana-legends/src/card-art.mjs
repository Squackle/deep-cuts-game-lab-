import { SCRYFALL_ART } from './scryfall-art.mjs';
const tokenArt={
  'token-soldier':'elite-vanguard',
  'token-human-soldier':'white-knight',
  'token-zombie':'zombify',
  'token-goblin':'goblin-piker',
  'token-snake':'ambush-viper',
  'token-wolf':'strength-of-the-pack',
};
// Local fallback illustrations for the Alpha 0.4 expansion (shown when printed art is off or unreachable).
const expansionArt={
  'savannah-lions':'elite-vanguard','glory-seeker':'elite-vanguard','suntail-hawk':'stormfront-pegasus',
  'standing-troops':'white-knight','silvercoat-lion':'ajanis-sunstriker','isamaru-hound-of-konda':'ajanis-sunstriker',
  'wall-of-omens':'wall-of-swords','angel-of-mercy':'serra-angel','wind-drake':'talrands-invocation',
  'air-elemental':'mahamoti-djinn','horned-turtle':'rimeshield-frost-giant','coral-merfolk':'zephyr-sprite',
  'tolarian-scholar':'gryff-vanguard',cancel:'counterspell',divination:'concentrate','walking-corpse':'zombify',
  'yargle-glutton-of-urborg':'pestilence-demon','raise-dead':'disentomb','doom-blade':'murder','cast-down':'disfigure',
  'lightning-bolt':'shock','lightning-strike':'shock','volcanic-hammer':'flame-slash','hill-giant':'boggart-brute',
  'gray-ogre':'goblin-piker','brute-force':'kindled-fury','prodigal-pyromancer':'lightning-elemental',
  'kamahl-pit-fighter':'two-headed-cerberus','grizzly-bears':'runeclaw-bear','centaur-courser':'stampeding-rhino',
  'spined-wurm':'craterhoof-behemoth','craw-wurm':'craterhoof-behemoth','kalonian-tusker':'stampeding-rhino',
  'garruks-companion':'strength-of-the-pack','colossal-dreadmaw':'craterhoof-behemoth','titanic-growth':'giant-growth',
  'elvish-visionary':'llanowar-elves','elvish-mystic':'llanowar-elves','field-creeper':'darksteel-myr',
  'bronze-sable':'darksteel-myr',bonesplitter:'short-sword',watchwolf:'strength-of-the-pack',
  'lightning-helix':'essence-drain',terminate:'murder',putrefy:'naturalize','woolly-thoctar':'bestial-menace',
};
// 'scryfall' shows the printed card's art crop with its artist credit; 'lab' shows the local illustrations.
let source='scryfall';
export const setArtSource=value=>{source=value==='lab'?'lab':'scryfall';};
export function illustration(card){
  const image=tokenArt[card.id]||expansionArt[card.id]||card.id;
  return new URL('../assets/cards/'+image+'.webp',import.meta.url).href;
}
const SAFE=/^https:\/\/cards\.scryfall\.io\/art_crop\/[A-Za-z0-9/._~%?=&-]+$/;
export function cardArt(card){
  const local=illustration(card);
  const entry=source==='scryfall'&&Object.hasOwn(SCRYFALL_ART,card.id)?SCRYFALL_ART[card.id]:null;
  if(!entry||!SAFE.test(entry[0]))return {src:local,fallback:null,artist:null};
  return {src:entry[0],fallback:local,artist:entry[1]};
}
