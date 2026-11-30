import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { sourceHash } from '../tools/build-client.mjs';

test('the shipped browser bundle matches the current source and the title does not wait on creature sheets', () => {
  const hash = sourceHash();
  const names = readdirSync(new URL('../client/', import.meta.url)).filter(name => /^game\.[0-9a-f]+\.js$/.test(name));
  assert.equal(names.length, 1);
  const bundle = readFileSync(new URL('../client/' + names[0], import.meta.url), 'utf8');
  assert.match(bundle, new RegExp('graftbound-sources:' + hash));
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('./client/' + names[0]));
  assert.match(html, /URLSearchParams\(location\.search\)\.has\("dev"\)/);
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /loadCoreAssets/);
  assert.match(main, /beginExtendedArt/);
  assert.match(main, /ensureExtendedArt/);
  const sprites = readFileSync(new URL('../src/rendering/sprites.js', import.meta.url), 'utf8');
  assert.ok(sprites.indexOf('installRasterBenchmarks') < sprites.indexOf('export async function installExtendedArt'));
  assert.match(sprites, /new URL\('\.\.\/\.\.\/assets\/', import\.meta\.url\)/);
});
