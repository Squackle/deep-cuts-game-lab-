import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import test from 'node:test';
import { freshRun } from '../autobattler/economy.mjs';
import { SAVE_KEY } from '../autobattler/save.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.MANA_BROWSER_URL || 'http://127.0.0.1:4173/mana-legends/';
const shots = process.env.MANA_BROWSER_SHOTS;
// MANA_BROWSER_ROOT=<repo root> serves the files straight from disk, so the
// test runs without a local web server. The API answers 503, as when offline.
const diskRoot = process.env.MANA_BROWSER_ROOT ? resolve(process.env.MANA_BROWSER_ROOT) : '';
const TYPES = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };

async function newPage(browser, options) {
  const page = await browser.newPage(options);
  if (!diskRoot) return page;
  const origin = new URL(base).origin;
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.fulfill({ status: 404, body: '' });
    if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, body: '' });
    let file = join(diskRoot, decodeURIComponent(url.pathname));
    if (!file.startsWith(diskRoot)) return route.fulfill({ status: 403, body: '' });
    if (file.endsWith('/')) file += 'index.html';
    try {
      await route.fulfill({ status: 200, body: await readFile(file), contentType: TYPES[extname(file)] || 'application/octet-stream' });
    } catch {
      await route.fulfill({ status: 404, body: '' });
    }
  });
  return page;
}

function preparedSave() {
  const save = freshRun(21);
  save.coachSeen = true;
  save.commander = 'edgar-markov';
  save.mana = 12;
  save.nextId = 3;
  save.bench = [
    { instanceId: 'u1', cardId: 'llanowar-elves', star: 1 },
    { instanceId: 'u2', cardId: 'llanowar-elves', star: 1 },
  ];
  save.shop[0] = { cardId: 'llanowar-elves', sold: false };
  return save;
}

// SwiftShader gives headless Chromium a software WebGL, so the 3D arena runs.
const GL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

async function play(viewport, reduced, touch = false) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', ...(reduced ? [] : GL_ARGS)],
  });
  try {
    const page = await newPage(browser, {
      viewport,
      hasTouch: touch,
      isMobile: touch,
      reducedMotion: reduced ? 'reduce' : 'no-preference',
    });
    const errors = [];
    const assetErrors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.status() >= 400 && response.url().includes('/mana-legends/') && !response.url().includes('/api/')) assetErrors.push(response.url());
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
    if (!reduced) {
      // The fight plays out in the arena; the log fills while it runs.
      assert.equal(await page.locator('#arena').getAttribute('data-renderer'), 'webgl');
      await page.getByRole('button', { name: 'Skip to result' }).click();
    }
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
    const page = await newPage(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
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
    const page = await newPage(browser, { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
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
      const page = await newPage(browser, { viewport });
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

test('level up, shop lock, enemy inspection, shortcuts, and the damage summary', { timeout: 60000 }, async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    const page = await newPage(browser, { viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(({ key, save }) => {
      localStorage.setItem(key, JSON.stringify(save));
    }, { key: SAVE_KEY, save: preparedSave() });
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /^Level up for 4 mana, 0 of 2 XP/ }).click();
    await page.getByText('Level 3 · 2/4 XP', { exact: true }).waitFor();
    await page.getByText('8 mana', { exact: true }).waitFor();
    const lock = page.getByRole('button', { name: 'Lock shop for next round' });
    await lock.click();
    assert.equal(await lock.getAttribute('aria-pressed'), 'true');
    await page.locator('body').click({ position: { x: 4, y: 4 } });
    await page.keyboard.press('l');
    assert.equal(await page.getByRole('button', { name: 'Lock shop for next round' }).getAttribute('aria-pressed'), 'false');
    await page.keyboard.press('d');
    await page.getByText('6 mana', { exact: true }).waitFor();
    const enemy = page.getByRole('button', { name: /^Enemy / }).first();
    await enemy.click();
    await page.getByText(/^Enemy .+ ★/).waitFor();
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await page.getByRole('button', { name: /^Bench 1: Llanowar Elves/ }).click();
    await page.getByRole('button', { name: 'Place on front, column 1' }).click();
    await page.locator('body').click({ position: { x: 4, y: 4 } });
    await page.keyboard.press('Space');
    await page.getByRole('region', { name: 'Damage dealt' }).waitFor();
    await page.keyboard.press('Space');
    await page.getByText('Round 2', { exact: true }).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('a finger drag from the bench lands on the 3D field on a phone', { timeout: 60000 }, async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', ...GL_ARGS],
  });
  try {
    const page = await newPage(browser, { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(({ key, save }) => {
      localStorage.setItem(key, JSON.stringify(save));
    }, { key: SAVE_KEY, save: preparedSave() });
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.locator('#arena[data-renderer="webgl"]').waitFor();
    // A wide, short arena turns the field sideways so the cells stay big enough to hit.
    await page.locator('#arena-wrap.side-view').waitFor();
    const cell = await page.getByRole('button', { name: 'Empty front, column 2' }).boundingBox();
    assert.ok(cell.width >= 44 && cell.height >= 38, 'cell too small: ' + cell.width + 'x' + cell.height);
    const unit = await page.getByRole('button', { name: /Bench 1: Llanowar Elves/ }).boundingBox();
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const from = { x: unit.x + unit.width / 2, y: unit.y + unit.height / 2 };
    // The dragged creature floats above the finger, so the finger ends below the cell.
    const to = { x: cell.x + cell.width / 2, y: cell.y + cell.height / 2 + 46 };
    await touch('touchStart', from.x, from.y);
    for (let i = 1; i <= 12; i++) await touch('touchMove', from.x + (to.x - from.x) * i / 12, from.y + (to.y - from.y) * i / 12);
    await touch('touchEnd');
    await page.getByRole('button', { name: /Llanowar Elves, 1 star, front column 2/ }).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('a new run asks for a commander first', { timeout: 60000 }, async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    const page = await newPage(browser, { viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Choose your commander' }).waitFor();
    await page.getByRole('radio', { name: /Atraxa/ }).check();
    await page.getByRole('button', { name: 'Start the run' }).click();
    await page.getByRole('button', { name: /^Your commander: Atraxa, Praetors' Voice/ }).waitFor();
    assert.equal(await page.locator('body').evaluate(() => document.body.textContent.includes('null')), false);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('shop cards explain themselves and can be bought from their info card', { timeout: 60000 }, async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    for (const [viewport, touch] of [[{ width: 1280, height: 800 }, false], [{ width: 844, height: 390 }, true]]) {
      const page = await newPage(browser, { viewport, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(({ key, save }) => {
        localStorage.setItem(key, JSON.stringify(save));
      }, { key: SAVE_KEY, save: preparedSave() });
      await page.goto(base, { waitUntil: 'domcontentloaded' });
      const offer = page.getByRole('button', { name: 'Buy Llanowar Elves for 1 mana, shop 1' });
      assert.match(await offer.getAttribute('aria-description'), /each of your creatures attacks 1 beat faster/);
      await page.getByRole('button', { name: 'What does Llanowar Elves do?' }).first().click();
      await page.getByText(/At the start of the fight: each of your creatures attacks 1 beat faster/).waitFor();
      await page.getByRole('button', { name: 'Buy for 1 mana' }).click();
      await page.getByRole('button', { name: /Llanowar Elves, 2 stars/ }).waitFor();
      // Edgar's chip reports his plan.
      assert.match(await page.getByRole('button', { name: /^Your commander: Edgar Markov/ }).getAttribute('aria-label'), /Plan: Vampire swarm/);
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally {
    await browser.close();
  }
});
