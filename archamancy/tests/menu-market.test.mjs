import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const entry = readFileSync(new URL('../../archemancy/index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../menu-market.css', import.meta.url), 'utf8');
const emblem = readFileSync(new URL('../assets/market-stall.svg', import.meta.url), 'utf8');

test('menu alignment overrides load after the original and sound-control styles', () => {
  const polish = entry.indexOf('href="/archamancy/menu-market.css"');
  for (const path of ['styles.css', 'sound-controls.css', 'achievements.css', 'guidance.css']) {
    const previous = entry.indexOf('href="/archamancy/' + path + '"');
    assert.ok(previous >= 0 && polish > previous, path + ' must load before menu polish');
  }
  assert.match(css, /\.title-brand\s*>\s*:is\(\.player-level, \.title-actions, \.title-icons, \.lab-balance-link\)\s*\{\s*width:\s*100%/);
  assert.match(css, /\.title-actions:has\(> #playDaily\[hidden\]\)\s*> #playGauntlet/);
});

test('the market stall keeps its native accessible dialog and existing render targets', () => {
  const shop = entry.match(/<dialog\b[^>]*id="campShopDialog"[^>]*>[\s\S]*?<\/dialog>/)?.[0];
  assert.ok(shop);
  assert.match(shop, /aria-labelledby="campShopTitle"/);
  assert.match(shop, /<h2 id="campShopTitle">Market Stall<\/h2>/);
  assert.match(shop, /<button data-close>Close<\/button>/);
  for (const id of ['campShopTitle', 'campShopStatus', 'campShopList', 'campReroll']) {
    assert.equal((entry.match(new RegExp('id="' + id + '"', 'g')) || []).length, 1, id);
    assert.ok(shop.includes('id="' + id + '"'));
  }
  assert.match(shop, /src="\/archamancy\/assets\/market-stall.svg"[^>]*alt=""/);
  assert.match(emblem, /<svg\b[^>]*viewBox="0 0 100 86"/);
  assert.match(css, /url\("\.\/assets\/market-stall\.svg"\)/);
  assert.doesNotMatch(emblem, /<script\b|<foreignObject\b|\bon\w+\s*=/i);
});
