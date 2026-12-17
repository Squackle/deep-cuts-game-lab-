// Builds docs/asset-manifest.json: every image and model the game shows, with
// its printing, artist, where the 3D figure came from, and its rights status.
//
//   node mana-legends/tools/asset-manifest.mjs          # write the manifest
//   node mana-legends/tools/asset-manifest.mjs --check  # fail if it is stale
//
// Printings come from docs/scryfall-printings.json, a snapshot of Scryfall's
// card objects (re-fetch it when card art changes).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ARTISTS } from '../autobattler/artists.mjs';
import { COMMANDERS } from '../autobattler/commanders.mjs';
import { UNITS } from '../autobattler/roster.mjs';
import { RECIPE_IDS } from '../arena/recipes.mjs';
import { ARTIFACT_MODEL_IDS } from '../arena/artifact-models.mjs';
import { ARTIFACTS } from '../autobattler/artifacts.mjs';
import { SPAWN_TOKENS } from '../autobattler/tokens.mjs';

const here = path => fileURLToPath(new URL(path, import.meta.url));
const snapshot = JSON.parse(readFileSync(here('../docs/scryfall-printings.json'), 'utf8'));
const idOf = url => url.match(/front\/.\/.\/([0-9a-f-]{36})/)?.[1] || null;

const ART_RIGHTS = 'Card art is © Wizards of the Coast and its artist. The game hotlinks Scryfall\'s image CDN and does not copy the image into this repository. Shown as unofficial fan content; this is not a licence. Distribution beyond the Game Lab needs owner review.';
const MODEL = 'Original low-poly procedural figure built at runtime from arena/recipes.mjs and arena/figures.mjs (shape fields in arena/sculpt.mjs), with its face painted in code, for this project. No meshes, textures or rigs from any other game or source.';
const ARTIFACT_MODEL = 'Original low-poly procedural model built at runtime from arena/artifact-models.mjs with the figures\' kit (arena/figures.mjs), for this project. It follows the object the card art shows; no card art is traced or used as a texture, and no meshes or textures come from any other game or source.';

function printing(scryfallId) {
  const entry = snapshot.printings[scryfallId];
  return entry ? { scryfallId, set: entry.set, setName: entry.setName, collectorNumber: entry.collectorNumber, scryfallUri: entry.scryfallUri } : { scryfallId, missing: true };
}

const entries = [];
for (const card of UNITS) {
  const print = printing(card.scryfallId);
  entries.push({
    id: card.id, kind: 'creature', name: card.name, image: card.art, printing: print,
    artist: ARTISTS[card.id] || null, artistPerScryfall: snapshot.printings[card.scryfallId]?.artist || null,
    model: RECIPE_IDS.includes(card.id) ? MODEL : 'none', rights: ART_RIGHTS,
  });
}
for (const commander of COMMANDERS) {
  const id = idOf(commander.art);
  entries.push({
    id: commander.id, kind: 'commander', name: commander.name, image: commander.art, printing: printing(id),
    artist: commander.artist, artistPerScryfall: snapshot.printings[id]?.artist || null,
    model: RECIPE_IDS.includes(commander.id) ? MODEL : 'none', rights: ART_RIGHTS,
  });
  const spellId = idOf(commander.spell.art);
  entries.push({
    id: commander.id + ':spell', kind: 'spell art', name: commander.spell.name, image: commander.spell.art, printing: printing(spellId),
    artist: snapshot.printings[spellId]?.artist || null, artistPerScryfall: snapshot.printings[spellId]?.artist || null,
    model: 'none', rights: ART_RIGHTS,
  });
}
for (const artifact of ARTIFACTS) {
  entries.push({
    id: artifact.id, kind: 'artifact', name: artifact.name, image: artifact.art, printing: printing(artifact.scryfallId),
    artist: artifact.artist, artistPerScryfall: snapshot.printings[artifact.scryfallId]?.artist || null,
    model: ARTIFACT_MODEL_IDS.includes(artifact.id) ? ARTIFACT_MODEL : 'none', rights: ART_RIGHTS,
  });
}
// Tokens have figures but no card art.
const tokens = Object.values(SPAWN_TOKENS).map(token => ({ id: token.id, name: token.name, model: RECIPE_IDS.includes(token.id) ? MODEL : 'none' }));
const manifest = {
  generatedFrom: 'mana-legends/tools/asset-manifest.mjs',
  printingsChecked: snapshot.checked,
  local: [
    { path: 'mana-legends/assets/firstlight-cover.webp', use: 'Game Lab catalog cover', rights: 'Existing Game Lab asset from before 2.2; its provenance is recorded with the catalog, not here.' },
    { path: 'arena/**, procedural', use: 'Battlefields, figures, effects', rights: 'Original, generated in code at runtime.' },
    { path: 'autobattler/sound.mjs, procedural', use: 'Sound effects and music', rights: 'Original, synthesized with the Web Audio API at runtime. No recorded samples.' },
    { path: 'vendor/three.mjs', use: '3D renderer', rights: 'three.js r187 subset, MIT licence: vendor/LICENSE-three.txt.' },
    { path: 'mana-legends/assets/fonts/lilita-one-latin.woff2', use: 'Display font for menus, buttons and headings', rights: 'Lilita One by Juan Montoreano, unmodified Latin subset as served by Google Fonts. SIL Open Font License 1.1: assets/fonts/LilitaOne-OFL.txt.' },
    { path: 'autobattler/icons.mjs, procedural', use: 'Menu icons', rights: 'Original inline SVG drawn for this project.' },
  ],
  entries,
  tokens,
};
const text = JSON.stringify(manifest, null, 2) + '\n';
const target = here('../docs/asset-manifest.json');
if (process.argv.includes('--check')) {
  const current = readFileSync(target, 'utf8');
  if (current !== text) { console.error('docs/asset-manifest.json is stale: run node mana-legends/tools/asset-manifest.mjs'); process.exit(1); }
  console.log('asset manifest is current: ' + entries.length + ' entries');
} else {
  writeFileSync(target, text);
  console.log('wrote ' + entries.length + ' entries');
}
