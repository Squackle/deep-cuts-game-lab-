// Confirms every roster name against Scryfall's named-card endpoint.
// The page does not call Scryfall; this script is the committed check.
import game from '../autobattler/game.json' with { type: 'json' };

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const headers = { 'User-Agent': 'DeepCutsGameLab/1.0', Accept: 'application/json' };
let failed = 0;

async function namedCard(name) {
  const url = 'https://api.scryfall.com/cards/named?exact=' + encodeURIComponent(name);
  for (let attempt = 0; attempt < 5; attempt++) {
    const response = await fetch(url, { headers });
    if (response.status !== 429) return response;
    await wait(800 * (attempt + 1));
  }
  return fetch(url, { headers });
}

if (game.units.length < 20 || game.units.length > 30) {
  console.error('Roster should hold about 20 to 30 creatures, found ' + game.units.length);
  failed += 1;
}

for (const unit of game.units) {
  const response = await namedCard(unit.name);
  if (!response.ok) {
    console.error(unit.name + ' returned HTTP ' + response.status);
    failed += 1;
    await wait(150);
    continue;
  }
  const card = await response.json();
  const problems = [];
  if (card.name !== unit.name) problems.push('name ' + card.name);
  if (!String(card.type_line).includes('Creature')) problems.push('not a creature: ' + card.type_line);
  if (card.type_line !== unit.typeLine) problems.push('type line ' + card.type_line);
  if (card.id !== unit.scryfallId) problems.push('scryfall id ' + card.id);
  if (card.cmc !== unit.manaValue) problems.push('mana value ' + card.cmc);
  if (String(card.power) !== String(unit.power) || String(card.toughness) !== String(unit.toughness)) problems.push('power/toughness');
  if (JSON.stringify(card.color_identity) !== JSON.stringify(unit.colors)) problems.push('colors ' + card.color_identity.join(''));
  const tier = Math.min(5, Math.max(1, Math.round(card.cmc)));
  if (unit.cost !== tier) problems.push('cost tier ' + tier);
  if (problems.length) {
    console.error(unit.name + ': ' + problems.join('; '));
    failed += 1;
  } else console.log('ok ' + unit.name + ' · ' + card.type_line + ' · ' + card.color_identity.join('') + ' · mv ' + card.cmc);
  await wait(220);
}

if (failed) {
  console.error(failed + ' roster check(s) failed');
  process.exit(1);
}
console.log('Verified ' + game.units.length + ' creatures against Scryfall.');
