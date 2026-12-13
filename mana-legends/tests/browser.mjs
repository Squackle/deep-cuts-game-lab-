import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { freshRun } from '../autobattler/economy.mjs';
import { SAVE_KEY } from '../autobattler/save.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.MANA_BROWSER_URL || 'http://127.0.0.1:4173/mana-legends/';
const shots = process.env.MANA_BROWSER_SHOTS;

function preparedSave() {
  const save = freshRun(21);
  save.coachSeen = true;
  save.mana = 12;
  save.nextId = 3;
  save.bench = [
    { instanceId: 'u1', cardId: 'llanowar-elves', star: 1 },
    { instanceId: 'u2', cardId: 'llanowar-elves', star: 1 },
  ];
  save.shop[0] = { cardId: 'llanowar-elves', sold: false };
  return save;
}

async function play(viewport, reduced, touch = false) {
    const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    const page = await browser.newPage({
      viewport,
      hasTouch: touch,
      isMobile: touch,
      reducedMotion: reduced ? 'reduce' : 'no-preference',
    });
    const errors = [];
    const assetErrors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.status() >= 400 && response.url().includes('/mana-legends/') && !response.url().includes('/api/mana-legends/')) assetErrors.push(response.url());
    });
    await page.addInitScript(({ key, save }) => {
      localStorage.setItem(key, JSON.stringify(save));
    }, { key: SAVE_KEY, save: preparedSave() });
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Mana Legends', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Buy Llanowar Elves for 1 mana, shop 1' }).click();
    const merged = page.getByRole('button', { name: /Llanowar Elves, 2 stars/ });
    await merged.waitFor();
    await merged.click();
    await page.getByRole('button', { name: 'Place on front, column 1' }).click();
    await page.getByRole('button', { name: 'Fight', exact: true }).click();
    await page.getByRole('list', { name: 'Combat log' }).getByText(/deals \d+ damage/).first().waitFor();
    await page.getByRole('button', { name: 'Next round' }).click();
    await page.getByText('Round 2', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Leaderboard', exact: true }).click();
    await page.getByText(/No verified runs yet\.|Leaderboard unavailable\./).waitFor();
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await page.getByRole('button', { name: 'Settings' }).click();
    assert.equal(await page.getByRole('checkbox', { name: 'Sound effects' }).isChecked(), false);
    await page.getByRole('button', { name: 'Close' }).click();
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(width <= viewport.width, 'horizontal overflow ' + width + ' > ' + viewport.width);
    if (shots) {
      await mkdir(shots, { recursive: true });
      await page.screenshot({ path: join(shots, 'mana-legends-' + viewport.width + '.png'), fullPage: true });
    }
    assert.deepEqual(assetErrors, []);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

test('desktop shop, merge, fight, and next round', { timeout: 60000 }, async () => {
  await play({ width: 1280, height: 800 }, true);
});

test('phone landscape shop, merge, fight, and next round', { timeout: 60000 }, async () => {
  await play({ width: 844, height: 390 }, true, true);
});

test('phone held upright asks the player to turn it sideways', { timeout: 60000 }, async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(({ key, save }) => {
      localStorage.setItem(key, JSON.stringify(save));
    }, { key: SAVE_KEY, save: preparedSave() });
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Turn your phone sideways' }).waitFor();
    assert.equal(await page.locator('#main').evaluate(node => node.inert), true);
    await page.setViewportSize({ width: 844, height: 390 });
    await page.getByRole('heading', { name: 'Turn your phone sideways' }).waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: 'Buy Llanowar Elves for 1 mana, shop 1' }).waitFor();
    if (shots) {
      await mkdir(shots, { recursive: true });
      await page.screenshot({ path: join(shots, 'mana-legends-landscape-844.png') });
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('desktop motion still reaches the next round', { timeout: 60000 }, async () => {
  await play({ width: 1280, height: 800 }, false);
});

test('touch drag moves a bench creature onto the board', { timeout: 60000 }, async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    await page.addInitScript(({ key, save }) => {
      localStorage.setItem(key, JSON.stringify(save));
    }, { key: SAVE_KEY, save: preparedSave() });
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    const unit = page.getByRole('button', { name: /Bench 1: Llanowar Elves/ });
    const cell = page.getByRole('button', { name: 'Empty front, column 1' });
    await unit.dragTo(cell);
    await page.getByRole('button', { name: /Llanowar Elves, 1 star, front column 1/ }).waitFor();
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(width <= 844, 'drag overflow ' + width);
  } finally {
    await browser.close();
  }
});

test('balance page is unlinked and renders at desktop and phone widths', { timeout: 60000 }, async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    const origin = new URL(base).origin;
    for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
      const page = await browser.newPage({ viewport });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(origin + '/mana-legends/', { waitUntil: 'domcontentloaded' });
      assert.equal(await page.locator('a[href="/mana-legends/balance/"]').count(), 0);
      await page.goto(origin + '/mana-legends/balance/', { waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: 'Balance', exact: true }).waitFor();
      await page.getByText(/No runs recorded yet|Balance stats are unavailable/).waitFor();
      const width = await page.evaluate(() => document.documentElement.scrollWidth);
      assert.ok(width <= viewport.width, 'balance overflow ' + width);
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally {
    await browser.close();
  }
});
