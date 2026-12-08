const tokenArt={
  'token-soldier':'elite-vanguard',
  'token-human-soldier':'white-knight',
  'token-zombie':'zombify',
  'token-goblin':'goblin-piker',
  'token-snake':'ambush-viper',
  'token-wolf':'strength-of-the-pack',
};
export function illustration(card){
  const image=tokenArt[card.id]||card.id;
  return new URL('../assets/cards/'+image+'.webp',import.meta.url).href;
}
