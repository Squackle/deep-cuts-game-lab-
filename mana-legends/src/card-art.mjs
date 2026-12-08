const landArt={W:'sunfield',U:'mistwater',B:'hollow',R:'cinderpeak',G:'greenreach',C:'pale-verge'};
const creatureArt={W:'hearthguard',U:'tide-wizard',B:'stalker',R:'cinderjaw',G:'rootcrown',C:'sentinel'};
const spellArt={W:'rally',U:'tide-spell',B:'umbra',R:'spark',G:'verdant',C:'compass'};
const individual={
  'hearthguard-recruit':'hearthguard',
  'lantern-aerie':'lantern-aerie',
  'seraph-of-first-light':'lantern-aerie',
  'cinderjaw-fox':'cinderjaw',
  'kiln-raider':'raider',
  'coalroad-courier':'courier',
  'pilgrim-of-the-rill':'pilgrim',
  'bridgeway-marshal':'marshal',
  'siltglass-sprite':'sprite',
  'token-wisp':'sprite',
  'canopy-bowyer':'bowyer',
  'archive-gate':'archive',
  'flood-archive':'archive',
  'citadel-furnace-drake':'drake',
  'stormglass-leviathan':'leviathan',
  'sanctuary-lantern':'sanctuary',
  'stand-the-line':'rally',
};
export function illustration(card) {
  const title=individual[card.id] || (
    card.type==='Land' ? landArt[card.color] :
    card.type==='Creature' ? creatureArt[card.color] :
    card.type==='Artifact' ? 'compass' :
    card.type==='Enchantment' ? 'reliquary' :
    spellArt[card.color]
  );
  return new URL('../assets/cards/'+title+'.webp',import.meta.url).href;
}
