import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isHubFallback } from '../functions/lib/soft-404.js';

test('unknown hub-fallback documents are distinguishable from the real homepage', () => {
  const home = '<!doctype html><title>Game Lab</title>';
  assert.equal(isHubFallback('/', home, home), false);
  assert.equal(isHubFallback('/index.html', home, home), false);
  assert.equal(isHubFallback('/does-not-exist', home, home), true);
  assert.equal(isHubFallback('/graftbound/', '<!doctype html><title>GRAFTBOUND</title>', home), false);
  assert.equal(isHubFallback('/robots.txt', '', home), false);
});

test('the lab publishes a real robots file, a 404 page, and a noindex header', () => {
  const robots = readFileSync('robots.txt', 'utf8');
  assert.match(robots, /^User-agent: \*/m);
  assert.match(robots, /^Disallow: \/$/m);
  const missing = readFileSync('404.html', 'utf8');
  assert.match(missing, /That page <em>isn't here\.<\/em>/);
  assert.match(missing, /noindex, nofollow/);
  assert.match(missing, /href="\/"/);
  const headers = readFileSync('_headers', 'utf8');
  assert.match(headers, /X-Robots-Tag: noindex, nofollow/);
  assert.match(headers, /\/graftbound\/client\/\*[\s\S]*max-age=31536000, immutable/);
  const routes = JSON.parse(readFileSync('_routes.json', 'utf8'));
  assert.equal(routes.version, 1);
  assert.ok(routes.include.includes('/*'));
  assert.ok(routes.include.length + routes.exclude.length <= 100);
  const covered = path => routes.exclude.some(rule => rule.endsWith('/*') ? path.startsWith(rule.slice(0, -1)) : path === rule);
  for (const open of ['/api/lab-presence', '/archemancy/balance/', '/archemancy/api/telemetry', '/demos/retired', '/does-not-exist']) {
    assert.equal(covered(open), false, open);
  }
  for (const stat of ['/graftbound/src/main.js', '/graftbound/', '/archamancy/main.mjs', '/stackbreaker/', '/hive-run/', '/robots.txt']) {
    assert.equal(covered(stat), true, stat);
  }
  const handler = readFileSync('functions/[[path]].js', 'utf8');
  assert.match(handler, /status: 404/);
  assert.match(handler, /isHubFallback/);
});
