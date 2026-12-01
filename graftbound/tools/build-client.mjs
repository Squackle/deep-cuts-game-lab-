// Bundle the browser entry so the playtest does not download every module before the title button.
// Source stays editable: open /graftbound/?dev to load src/main.js without rebuilding.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const srcDir = join(root, 'src');
const outDir = join(root, 'client');
const indexPath = join(root, 'index.html');

function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

export function sourceHash() {
  const files = walk(srcDir).filter(path => path.endsWith('.js')).sort();
  const hash = createHash('sha256');
  for (const path of files) {
    hash.update(relative(root, path).replaceAll('\\', '/'));
    hash.update('\0');
    hash.update(readFileSync(path));
    hash.update('\0');
  }
  return hash.digest('hex');
}

function build() {
  const hash = sourceHash();
  const short = hash.slice(0, 12);
  mkdirSync(outDir, { recursive: true });
  for (const name of readdirSync(outDir)) {
    if (/^game\.[0-9a-f]+\.js$/.test(name)) rmSync(join(outDir, name));
  }
  const outfile = join(outDir, `game.${short}.js`);
  const esbuild = spawnSync('npx', ['--yes', 'esbuild', join(srcDir, 'main.js'),
    '--bundle', '--format=esm', '--platform=browser', '--target=es2022',
    '--minify', '--legal-comments=none',
    `--banner:js=/* graftbound-sources:${hash} */`,
    `--outfile=${outfile}`], { cwd: root, stdio: 'inherit' });
  if (esbuild.status !== 0) process.exit(esbuild.status || 1);
  const html = readFileSync(indexPath, 'utf8');
  const next = html.replace(/\.\/client\/game(?:\.[0-9a-f]+)?\.js/g, `./client/game.${short}.js`);
  if (next === html || !next.includes(`./client/game.${short}.js`)) {
    throw new Error('index.html is missing the client bundle import');
  }
  writeFileSync(indexPath, next);
  const bundled = readFileSync(outfile, 'utf8');
  if (!bundled.includes(`graftbound-sources:${hash}`)) throw new Error('bundle banner missing source hash');
  console.log(`client/game.${short}.js`, bundled.length, 'bytes');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) build();
