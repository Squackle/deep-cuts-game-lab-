// Confirms the committed roster against Scryfall.
// Each scryfallId was pinned from https://api.scryfall.com/cards/named?exact=<name>.
// CI looks the ids up in one collection request so a per-card rate limit does not fail the check.
// The page does not call Scryfall.
import game from '../autobattler/game-data.mjs';
import { ARTIFACTS } from '../autobattler/artifacts.mjs';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const headers = {
  'User-Agent': 'DeepCutsGameLab/1.0',
  Accept: 'application/json',
  'Content-Type': 'application/json',
};

async function collection(identifiers) {
  let delay = 4000;
  let response;
  for (let attempt = 0; attempt < 6; attempt++) {
    response = await fetch('https://api.scryfall.com/cards/collection', {
      method: 'POST',
      headers,
      body: JSON.stringify({ identifiers }),
    });
    if (response.status !== 429 && response.status !== 503) return response;
    const retryAfter = Number(response.headers.get('retry-after'));
    const pause = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : delay;
    console.log('Scryfall rate limit, waiting ' + Math.round(pause / 1000) + 's');
    await wait(pause);
    delay = Math.min(delay * 2, 30000);
  }
  return response;
}

if (game.units.length < 40 || game.units.length > 60) {
  console.error('Roster should hold about 40 to 60 creatures, found ' + game.units.length);
  process.exit(1);
}

// One request holds up to 75 identifiers: the creatures and the artifacts.
const response = await collection([...game.units, ...ARTIFACTS].map(entry => ({ id: entry.scryfallId })));
if (!response.ok) {
  console.error('Scryfall collection returned HTTP ' + response.status);
  process.exit(1);
}
const body = await response.json();
const byId = new Map((body.data || []).map(card => [card.id, card]));
const missing = body.not_found || [];
if (missing.length) console.error('Scryfall did not find ' + JSON.stringify(missing));
let failed = missing.length;

for (const unit of game.units) {
  const card = byId.get(unit.scryfallId);
  if (!card) {
    console.error(unit.name + ' id ' + unit.scryfallId + ' was not returned');
    failed += 1;
    continue;
  }
  const problems = [];
  if (card.name !== unit.name) problems.push('name ' + card.name);
  if (!String(card.type_line).includes('Creature')) problems.push('not a creature: ' + card.type_line);
  if (card.type_line !== unit.typeLine) problems.push('type line ' + card.type_line);
  if (card.cmc !== unit.manaValue) problems.push('mana value ' + card.cmc);
  if (String(card.power) !== String(unit.power) || String(card.toughness) !== String(unit.toughness)) problems.push('power/toughness');
  if (JSON.stringify(card.color_identity) !== JSON.stringify(unit.colors)) problems.push('colors ' + card.color_identity.join(''));
  const tier = Math.min(5, Math.max(1, Math.round(card.cmc)));
  if (unit.cost !== tier) problems.push('cost tier ' + tier);
  if (problems.length) {
    console.error(unit.name + ': ' + problems.join('; '));
    failed += 1;
  } else console.log('ok ' + unit.name + ' · ' + card.type_line + ' · ' + card.color_identity.join('') + ' · mv ' + card.cmc);
}

// Artifacts come from the Cache, not the shop: check the name, that the card
// is an artifact, and that the art is this printing's.
for (const artifact of ARTIFACTS) {
  const card = byId.get(artifact.scryfallId);
  if (!card) {
    console.error(artifact.name + ' id ' + artifact.scryfallId + ' was not returned');
    failed += 1;
    continue;
  }
  const problems = [];
  if (card.name !== artifact.name) problems.push('name ' + card.name);
  if (!String(card.type_line).includes('Artifact')) problems.push('not an artifact: ' + card.type_line);
  if (String(card.type_line).includes('Creature')) problems.push('an artifact creature belongs in the roster');
  if (!artifact.art.includes(artifact.scryfallId)) problems.push('art is not from this printing');
  if (card.artist !== artifact.artist) problems.push('artist ' + card.artist);
  if (problems.length) {
    console.error(artifact.name + ': ' + problems.join('; '));
    failed += 1;
  } else console.log('ok ' + artifact.name + ' · ' + card.type_line + ' · art ' + card.artist);
}

if (failed) {
  console.error(failed + ' roster check(s) failed');
  process.exit(1);
}
console.log('Verified ' + game.units.length + ' creatures and ' + ARTIFACTS.length + ' artifacts against Scryfall.');
