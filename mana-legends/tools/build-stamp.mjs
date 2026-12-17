// Writes build.json: the game's version (from CHANGELOG.md) and a hash of
// every file the browser loads. A page that is already open polls build.json
// and offers a reload when the hash changes, i.e. after a new deploy.
//
//   node mana-legends/tools/build-stamp.mjs          # write build.json
//   node mana-legends/tools/build-stamp.mjs --check  # fail if it is stale
//
// Run it after changing anything the game serves. tests/updates.test.mjs
// fails while build.json is stale, so CI catches a forgotten stamp.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const GAME_ROOT = fileURLToPath(new URL('..', import.meta.url));
// What the browser loads. Docs, tests, tools and the stamp itself are not part of it.
const SERVED = ['index.html', 'styles.css', 'observatory.css', 'lobby.css', 'gate.css', 'guides.css', 'portrait.css', 'feel.css', 'features.css', 'autobattler', 'arena', 'vendor', 'assets', 'balance'];
const TEXT = /\.(html|css|mjs|js|json|txt|svg)$/;

function files(root, path) {
  const full = join(root, path);
  let entries;
  try { entries = readdirSync(full, { withFileTypes: true }); } catch { return [path]; }
  return entries.flatMap(entry => files(root, join(path, entry.name)));
}

export function servedFiles(root = GAME_ROOT) {
  return SERVED.flatMap(path => files(root, path)).map(path => relative(root, join(root, path)).split('\\').join('/')).sort();
}

export function versionOf(root = GAME_ROOT) {
  const changelog = readFileSync(join(root, 'CHANGELOG.md'), 'utf8');
  return changelog.match(/^## (\d+\.\d+\.\d+)/m)?.[1] || '0.0.0';
}

export function computeStamp(root = GAME_ROOT) {
  const hash = createHash('sha256');
  for (const path of servedFiles(root)) {
    let body = readFileSync(join(root, path));
    // Line endings must not change the stamp between checkouts.
    if (TEXT.test(path)) body = Buffer.from(body.toString('utf8').replace(/\r\n/g, '\n'));
    hash.update(path + '\0' + body.length + '\0');
    hash.update(body);
  }
  return { version: versionOf(root), build: hash.digest('hex').slice(0, 16) };
}

export const stampText = stamp => JSON.stringify(stamp, null, 2) + '\n';

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const path = join(GAME_ROOT, 'build.json');
  const text = stampText(computeStamp());
  if (process.argv.includes('--check')) {
    let current = '';
    try { current = readFileSync(path, 'utf8'); } catch {}
    if (current !== text) {
      console.error('mana-legends/build.json is stale. Run: node mana-legends/tools/build-stamp.mjs');
      process.exit(1);
    }
    console.log('build stamp is current: ' + text.trim().replace(/\s+/g, ' '));
  } else {
    writeFileSync(path, text);
    console.log('wrote build.json: ' + text.trim().replace(/\s+/g, ' '));
  }
}
