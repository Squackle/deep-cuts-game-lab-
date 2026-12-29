import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import test from 'node:test';
import { buy, chooseCommander, fight, fillBoard, freshRun, nextRound } from '../autobattler/economy.mjs';
import { PROFILE_KEY, freshProfile } from '../autobattler/profile.mjs';
import { SAVE_KEY } from '../autobattler/save.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.MANA_BROWSER_URL || 'http://127.0.0.1:4173/mana-legends/';
const shots = process.env.MANA_BROWSER_SHOTS;
// MANA_BROWSER_ROOT=<repo root> serves the files straight from disk, so the
// test runs without a local web server. The API answers 503, as when offline.
const diskRoot = process.env.MANA_BROWSER_ROOT ? resolve(process.env.MANA_BROWSER_ROOT) : '';
const TYPES = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };

// MANA_BROWSER_UPRIGHT=1 runs every test on a phone held upright (390×844,
// touch), so each flow is checked in the portrait layout too.
const upright = !!process.env.MANA_BROWSER_UPRIGHT;
async function newPage(browser, options) {
  if (upright) options = { ...options, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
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

// A returning player who has finished or skipped the tutorial.
function preparedProfile(tutorial = 'skipped') {
  return { ...freshProfile(5), tutorial };
}

async function seed(page, save = preparedSave(), profile = preparedProfile()) {
  await page.addInitScript(({ saveKey, profileKey, save, profile }) => {
    // Seed once: a reload keeps whatever the page saved since.
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    if (save) localStorage.setItem(saveKey, JSON.stringify(save));
    if (profile) localStorage.setItem(profileKey, JSON.stringify(profile));
  }, { saveKey: SAVE_KEY, profileKey: PROFILE_KEY, save, profile });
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
    await seed(page);
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Mana Legends', exact: true }).waitFor();
    // A run in progress opens straight onto the field.
    await page.getByRole('button', { name: /^Buy Llanowar Elves for 1 mana, shop 1/ }).click();
    const merged = page.getByRole('button', { name: /Llanowar Elves, 2 stars/ });
    await merged.waitFor();
    await merged.click();
    await page.getByRole('button', { name: 'Place on front, column 1' }).click();
    // Two stars of green light up Mono-Green: its colors swirl around your
    // commander with no words on screen; screen readers hear the bond's name.
    await page.waitForFunction(() => document.querySelector('#sr-status').textContent === 'Mono-Green bond active.');
    assert.doesNotMatch(await page.locator('#toast').textContent(), /active/);
    await page.getByRole('button', { name: 'Fight', exact: true }).click();
    if (!reduced) {
      // The fight plays out in the arena, with no combat log on screen.
      assert.equal(await page.locator('#arena').getAttribute('data-renderer'), 'webgl');
      await page.getByRole('button', { name: 'Skip to result' }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Log', exact: true }).count(), 0);
      await page.getByRole('button', { name: 'Skip to result' }).click();
    }
    // The result comes from the fight's own events; the log is opt-in after the fight.
    await page.getByText('MVP', { exact: true }).waitFor();
    assert.equal(await page.locator('.combat-log.is-open').count(), 0);
    assert.ok(await page.evaluate(() => window.__manaLegends.state.lastResult.log.length > 0), 'the fight still records its log');
    const replayIcon = await page.locator('#results .replay-link .icon').boundingBox();
    assert.ok(replayIcon && replayIcon.width <= 32 && replayIcon.height <= 32, 'the results replay icon stays a small glyph');
    await page.getByRole('button', { name: 'Next round' }).click();
    await page.getByText('Round 2', { exact: true }).waitFor();
    // Back on the menu the fight's XP flies into the bar (taps pass through it).
    // The lab leaderboard is its own dock tab, unranked, and works offline.
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    if (!reduced) await page.locator('.tally-banner').waitFor({ state: 'attached' });
    await page.getByRole('navigation', { name: 'Menu' }).getByRole('button', { name: /^Leaderboard/ }).click();
    await page.getByRole('heading', { name: 'Leaderboard' }).waitFor();
    await page.getByText(/unranked/).first().waitFor();
    await page.getByText(/The leaderboard is unavailable right now\.|No one is on the board yet\.|Not on the board yet/).first().waitFor();
    await page.getByRole('button', { name: 'My records' }).click();
    await page.getByText('Your commanders by mastery').waitFor();
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await page.waitForFunction(() => !document.querySelector('.tally-layer'));
    // Your Deep Cuts profile is one tap away, opening the main site in a new tab.
    assert.equal(await page.getByRole('link', { name: /My Deep Cuts EDH profile/ }).first().getAttribute('href'), 'https://deep-cuts-edh.pages.dev/profile');
    await page.getByRole('button', { name: /^Continue · Round 2/ }).click();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const sound = page.getByRole('checkbox', { name: 'Sound effects' });
    assert.equal(await sound.isChecked(), preparedSave().settings.sound);
    await sound.uncheck();
    assert.equal(await page.evaluate(() => window.__manaLegends.state.settings.sound), false);
    await page.getByRole('slider', { name: 'Music volume' }).fill('25');
    assert.equal(await page.evaluate(() => window.__manaLegends.state.settings.music), 25);
    await page.getByRole('button', { name: 'Close', exact: true }).click();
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

test('a phone held upright plays the field top to bottom, and turning it re-frames the field', { timeout: 60000 }, async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', ...GL_ARGS],
  });
  try {
    const page = await newPage(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await seed(page);
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    // No turn-sideways screen: the run plays upright.
    await page.getByRole('button', { name: /^Buy Llanowar Elves for 1 mana, shop 1/ }).click();
    await page.waitForFunction(() => document.querySelector('#arena-wrap').dataset.view === 'behind');
    const box = name => page.getByRole('button', { name }).boundingBox();
    // Tapping a recruit opens its card over the shop; the field stays free to place it.
    await page.getByRole('button', { name: /^Bench 1: Llanowar Elves/ }).click();
    await page.getByRole('button', { name: /^Sell Llanowar Elves/ }).waitFor();
    // Your half is at the bottom, the enemy's at the top, six tiles across.
    const front = await box('Place on front, column 1'), back = await box('Place on back, column 1'), right = await box('Place on front, column 6');
    // Your back row is nearest your commander at the bottom; the front row faces the enemy above it.
    assert.ok(front.y < back.y, 'front row above the back row');
    assert.ok(back.y + back.height < 844 - 200, 'the back row clears the tray');
    assert.ok(right.x > front.x + front.width, 'columns run left to right');
    assert.ok(front.width >= 32, 'front tiles are big enough to tap: ' + front.width);
    assert.ok(front.x >= -1 && right.x + right.width <= 391, 'both outside files fit');
    assert.equal(await page.locator('#bench .bench-slot').count(), 5);
    // The HUD, bench and all five shop cards fit the width with nothing cut off.
    for (const name of ['Menu', 'Settings']) {
      const b = await box(name);
      assert.ok(b.x >= 0 && b.x + b.width <= 390, name + ' fits');
    }
    await page.getByRole('button', { name: 'Place on front, column 2' }).click();
    await page.getByRole('button', { name: /^Llanowar Elves, 2 stars, front column 2/ }).waitFor();
    const cards = await page.locator('#shop .offer').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect()).map(r => [r.left, r.right, r.width]));
    assert.equal(cards.length, 5);
    for (const [left, rightEdge, width] of cards) assert.ok(left >= 0 && rightEdge <= 390 && width >= 60, 'shop card ' + left + '–' + rightEdge);
    assert.ok(await page.locator('#shop .offer .cell-name').first().evaluate(node => node.scrollWidth <= node.clientWidth + 1), 'shop card names are not cut off sideways');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    if (shots) {
      await mkdir(shots, { recursive: true });
      await page.screenshot({ path: join(shots, 'mana-legends-upright-390.png') });
    }
    // Turned sideways, the same run re-frames as the side-on diorama.
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForFunction(() => document.querySelector('#arena-wrap').dataset.view === 'diorama');
    await page.getByRole('button', { name: /^Llanowar Elves, 2 stars, front column 2/ }).waitFor();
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
    await seed(page);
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
    await seed(page);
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
    await seed(page);
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.locator('#arena[data-renderer="webgl"]').waitFor();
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

test('practice runs are labelled and the Planar Gate shows its odds', { timeout: 60000 }, async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    const page = await newPage(browser, { viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const finished = freshRun(8);
    finished.commander = 'atraxa';
    finished.phase = 'defeat';
    finished.endReason = 'life';
    await seed(page, finished, { ...preparedProfile(), shards: 130, stats: { runs: 1, victories: 0, fights: 3, wins: 1, bestRecord: 1 } });
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    // A finished run returns to the home screen.
    await page.getByRole('button', { name: 'Play expedition' }).waitFor();
    // The Planar Gate is its own screen: a 3D gate, odds one tap away.
    await page.getByRole('button', { name: /^Planar Gate/ }).click();
    await page.getByRole('heading', { name: 'Planar Gate' }).waitFor();
    await page.getByRole('button', { name: 'Odds', exact: true }).click();
    await page.getByText(/Shards are earned only by playing\. There is nothing to buy\./).waitFor();
    for (const odds of ['64%', '26%', '7%', '3%']) await page.getByRole('cell', { name: odds, exact: true }).waitFor();
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await page.getByRole('button', { name: /^Open the gate/ }).click();
    // Reduced motion: the reward shows at once, with what to do next.
    await page.locator('.reward-card').waitFor();
    await page.locator('.reward-card').getByRole('button', { name: 'Done' }).waitFor();
    assert.equal(await page.locator('#gate-shards b').innerText(), '30');
    // A reload cannot redo or change the pull.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /^Planar Gate ?30/ }).waitFor();
    await page.getByRole('button', { name: /^Planar Gate/ }).click();
    assert.equal(await page.getByRole('button', { name: /^Open the gate/ }).isDisabled(), true);
    await page.getByRole('button', { name: '‹ Back' }).click();
    // The Collection is a locker: cosmetics by kind, then commanders and creatures.
    await page.getByRole('navigation', { name: 'Menu' }).getByRole('button', { name: /^Collection/ }).click();
    for (const group of ['Board colors', 'Figure rims', 'Titles', 'Battlefields']) await page.getByRole('heading', { name: group, exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Cosmetics', exact: true }).getAttribute('aria-pressed'), 'true');
    await page.getByRole('button', { name: 'Commanders', exact: true }).click();
    await page.getByRole('button', { name: 'Try in practice' }).first().waitFor();
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    // Three commanders start unlocked; a locked one can only lead practice.
    await page.getByRole('navigation', { name: 'Menu' }).getByRole('button', { name: /^Commanders/ }).click();
    await page.getByText('Commanders · 3 of 6 unlocked').waitFor();
    await page.getByRole('radio', { name: /Korvold/ }).check({ force: true });
    await page.locator('#pick').getByText(/Boss bounty: defeat a round 8 boss/).waitFor();
    assert.match(await page.locator('#start-run').getAttribute('aria-label'), /Try in practice/);
    await page.getByRole('button', { name: '‹ Back' }).click();
    await page.getByRole('button', { name: /^Practice/ }).click();
    await page.getByRole('button', { name: /^Start the run as/ }).click();
    await page.getByText('Practice', { exact: true }).first().waitFor();
    assert.equal(await page.locator('#hud-mode').textContent(), 'Practice');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('a commander earned in play is revealed through the Planar Gate', { timeout: 60000 }, async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    const page = await newPage(browser, { viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    // A 2.7 profile (version 1) at level 4 who has played Rafiq: Rafiq stays
    // open, and Niv-Mizzet's level 4 unlock is revealed on the home screen.
    const old = { ...preparedProfile(), version: 1, xp: 900, mastery: { ...freshProfile(5).mastery, rafiq: 30 }, stats: { runs: 1, victories: 0, fights: 4, wins: 2, bestRecord: 2 } };
    delete old.heroes;
    await seed(page, null, old);
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.locator('.reward-card').getByText('New commander').waitFor();
    await page.locator('.reward-card').getByRole('heading', { name: 'Niv-Mizzet, Parun' }).waitFor();
    await page.getByText(/Legend road: reach player level 4 complete\./).waitFor();
    const stored = await page.evaluate(() => window.__manaLegends.profile.heroes);
    assert.deepEqual(stored.fresh, []);
    assert.ok(stored.owned.includes('niv-mizzet') && stored.owned.includes('rafiq') && !stored.owned.includes('korvold'));
    await page.locator('.reward-card').getByRole('button', { name: 'Lead with Niv-Mizzet' }).click();
    await page.getByRole('heading', { name: 'Choose your commander' }).waitFor();
    assert.match(await page.locator('#start-run').getAttribute('aria-label'), /Start the run/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('a first visit goes straight to commander select and into a run', { timeout: 60000 }, async () => {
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
    // The pick screen explains each commander before the run starts.
    await page.getByRole('radio', { name: /Atraxa/ }).check();
    await page.locator('#pick details.more > summary').click();
    await page.getByRole('heading', { name: 'Strengths' }).waitFor();
    await page.getByRole('heading', { name: 'Example team' }).waitFor();
    await page.getByRole('button', { name: /^Start the run as Atraxa/ }).click();
    await page.getByRole('button', { name: /^Your commander: Atraxa, Praetors' Voice/ }).waitFor();
    // The tutorial starts on a first run, can be skipped, and stays skipped after a reload.
    await page.getByText('1/6', { exact: true }).waitFor();
    await page.getByRole('button', { name: /^Buy .* shop 1/ }).click();
    await page.getByText('2/6', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Skip tutorial' }).click();
    await page.getByRole('dialog', { name: 'Place it on the field' }).waitFor({ state: 'hidden' });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /^Your commander: Atraxa/ }).waitFor();
    assert.equal(await page.locator('#tutorial').isHidden(), true);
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
      await seed(page);
      await page.goto(base, { waitUntil: 'domcontentloaded' });
      const offer = page.getByRole('button', { name: /^Buy Llanowar Elves for 1 mana, shop 1/ });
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

test('color preview, a real shop merge, fill, undo and persistence work with 3D and remote art unavailable', { timeout: 60000 }, async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-webgl'],
  });
  try {
    for (const viewport of [{ width: 1280, height: 800 }, { width: 844, height: 390 }, { width: 540, height: 360 }]) {
      const page = await newPage(browser, { viewport, reducedMotion: 'reduce', hasTouch: true, isMobile: true });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const run = preparedSave();
      run.mode = 'practice';
      run.shop[1] = { cardId: 'goblin-guide', sold: false };
      await seed(page, run);
      await page.goto(base);
      await page.locator('#arena[data-renderer="flat"]').waitFor();
      const button = name => page.getByRole('button', { name, exact: true });
      await page.locator('#shop .offer').first().click();
      await button('Fill board').click();
      const bond = page.locator('#side-a .bond-open');
      // The neutral star opens a short summary before the full guide.
      assert.match(await bond.getAttribute('aria-label'), /Mono-Green/);
      assert.doesNotMatch(await bond.innerText(), /Mono-Green/);
      assert.equal(await bond.locator('.tier-pips, .pip').count(), 0);
      await bond.click();
      assert.match(await page.locator('.bond-brief').innerText(), /more life/);
      assert.ok((await page.locator('#panel-dialog').boundingBox()).height <= 420);
      await page.locator('.bond-brief button').click();
      await button('Red').click();
      assert.match(await page.locator('.bond-preview').innerText(), /Gruul/);
      await button('Clear').click();
      await button('Blue').click();
      assert.match(await page.locator('.bond-preview').innerText(), /Mono-Blue/);
      await button('Close').click();
      assert.match(await bond.getAttribute('aria-label'), /Mono-Green/);
      await button('Undo placement').click();
      assert.match(await bond.getAttribute('aria-label'), /Color guide/);
      await button('Fill board').click();
      await page.locator('#shop .offer-about').first().click();
      assert.match(await page.locator('#info').innerText(), /Mono-Green → Gruul/);
      await button('Buy for 1 mana').click();
      assert.equal(await button('Undo placement').isDisabled(), true);
      await button('Fill board').click();
      assert.match(await bond.getAttribute('aria-label'), /Gruul/);
      await page.reload();
      await bond.waitFor();
      assert.match(await bond.getAttribute('aria-label'), /Gruul/);
      await button('Fight').click();
      await page.getByRole('button', { name: 'Next round' }).waitFor();
      assert.equal(await page.evaluate(() => window.__manaLegends.state.lastResult.bonds.A), 'RG');
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); }
});

test('home features a live commander, mana flies into the flask, and the loser is struck for the life lost', { timeout: 120000 }, async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', ...GL_ARGS],
  });
  try {
    const page = await newPage(browser, { viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const save = preparedSave();
    save.settings.speed = 3;
    // A one-star elf falls before the first spell on this seed.
    save.bench[1].star = 2;
    await seed(page, save);
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    // The mana pill holds the flask.
    await page.getByText('12 mana', { exact: true }).waitFor();
    assert.equal(await page.locator('#mana-box #mana-flask').count(), 1);
    // Selling refunds mana: blue blips fly from the sold creature into the flask
    // and the count catches up with the save.
    await page.getByRole('button', { name: /^Bench 1: Llanowar Elves/ }).click();
    await page.getByRole('button', { name: /^Sell Llanowar Elves for \d+ mana/ }).click();
    await page.waitForFunction(() => document.querySelectorAll('.mana-blip').length > 0);
    await page.waitForFunction(() => !document.querySelector('.mana-blip') && document.querySelector('#hud-mana').textContent === window.__manaLegends.state.mana + ' mana');
    assert.ok(await page.evaluate(() => window.__manaLegends.state.mana) > 12);
    // The home screen: the run's card, and a featured commander posing in 3D.
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page.getByRole('button', { name: /^Continue · Round 1/ }).waitFor();
    assert.equal(await page.locator('#home-stage strong').textContent(), 'Edgar Markov');
    assert.equal(await page.locator('#arena').evaluate(node => getComputedStyle(node).visibility), 'visible');
    // The lobby: the run's path, the dock of destinations and the display face.
    await page.getByRole('list', { name: /^Expedition path, round 1 of 8/ }).waitFor();
    for (const name of ['Commanders', 'Collection', 'Leaderboard', 'Progression', 'Color guide', 'How to play']) {
      await page.getByRole('navigation', { name: 'Menu' }).getByRole('button', { name: new RegExp('^' + name) }).waitFor();
    }
    await page.waitForFunction(() => document.fonts.check('20px "Lilita One"'));
    // The figure stands in the stage's box, and a tap on it cheers.
    await page.locator('#home-stage [data-showcase]').click();
    await page.getByRole('button', { name: 'Next commander' }).click();
    assert.equal(await page.locator('#home-stage strong').textContent(), 'Atraxa');
    await page.getByRole('button', { name: 'Previous commander' }).click();
    await page.getByRole('button', { name: /^Continue · Round 1/ }).click();
    // Fight with what is left. Whoever loses life is struck by the other commander's spell.
    if (diskRoot) await page.evaluate(() => {
      const banner = document.querySelector('#spell-banner');
      window.localSpellCues = [];
      new MutationObserver(() => {
        if (banner.childElementCount) window.localSpellCues.push(!!banner.querySelector('svg.spell-glyph') && !banner.querySelector('img'));
      }).observe(banner, { childList: true });
    });
    await page.getByRole('button', { name: /^Bench 1: Llanowar Elves/ }).click();
    await page.getByRole('button', { name: 'Place on front, column 1' }).click();
    await page.getByRole('button', { name: 'Fight', exact: true }).click();
    await page.getByText('MVP', { exact: true }).waitFor({ timeout: 90000 });
    const loss = await page.evaluate(() => window.__manaLegends.state.lastResult.healthLoss);
    const struck = Number(await page.locator('#arena').getAttribute('data-strikes') || 0);
    assert.equal(struck, (loss.A > 0 ? 1 : 0) + (loss.B > 0 ? 1 : 0));
    if (diskRoot) {
      const cues = await page.evaluate(() => window.localSpellCues);
      assert.ok(cues.length && cues.every(Boolean), 'offline spells use local symbols');
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('a new deploy shows a reload banner that waits for the player', { timeout: 60000 }, async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    const page = await newPage(browser, { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    // The first stamp is the one the page loaded with; later ones are a new deploy.
    let build = 'loaded-build';
    let loads = 0;
    await page.route('**/mana-legends/build.json*', route => { loads += 1; return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version: '9.9.9', build }) }); });
    await seed(page);
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /^Buy Llanowar Elves for 1 mana, shop 1/ }).waitFor();
    await page.waitForFunction(() => !!window.__manaLegends);
    await page.evaluate(() => window.__manaLegends.checkForUpdate());
    assert.ok(loads >= 1);
    assert.equal(await page.locator('#update-banner').isHidden(), true, 'same build: no banner');
    build = 'deployed-build';
    await page.evaluate(() => window.__manaLegends.checkForUpdate());
    const banner = page.getByRole('region', { name: 'Update available' });
    await banner.getByText('Update 9.9.9').waitFor();
    // Later hides it until another deploy.
    await banner.getByRole('button', { name: 'Later' }).click();
    await banner.waitFor({ state: 'hidden' });
    await page.evaluate(() => window.__manaLegends.checkForUpdate());
    assert.equal(await page.locator('#update-banner').isHidden(), true);
    build = 'another-build';
    await page.evaluate(() => window.__manaLegends.checkForUpdate());
    await banner.waitFor();
    // The banner fits a short phone screen.
    const box = await page.locator('#update-banner').boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 844 && box.y >= 0, JSON.stringify(box));
    // Reload keeps the run: the page comes back on the same save with no banner.
    await page.getByRole('button', { name: /^Buy Llanowar Elves for 1 mana, shop 1/ }).click();
    const mana = await page.evaluate(() => window.__manaLegends.state.mana);
    await Promise.all([page.waitForEvent('load'), banner.getByRole('button', { name: 'Reload' }).click()]);
    await page.waitForFunction(() => !!window.__manaLegends);
    assert.equal(await page.evaluate(() => window.__manaLegends.state.mana), mana);
    assert.equal(await page.locator('#update-banner').isHidden(), true);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

// Plays a real run to the start of round 3, where the Artifact Cache opens.
function cacheSave() {
  let save = chooseCommander(freshRun(7), 'edgar-markov').state;
  save.coachSeen = true;
  while (!(save.phase === 'shop' && save.cache)) {
    if (save.phase === 'resolve') { save = nextRound(save).state; continue; }
    for (let index = 0; index < 5; index++) { const bought = buy(save, index); if (bought.ok) save = bought.state; }
    save = fillBoard(save).state;
    save = fight(save).state;
  }
  return save;
}

test('the Artifact Cache opens after fight 2, and equipment goes on by tap and by drag', { timeout: 60000 }, async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  try {
    const page = await newPage(browser, { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const save = cacheSave();
    assert.equal(save.round, 3);
    assert.deepEqual(save.cache.offer, ['mind-stone', 'loxodon-warhammer', 'skullclamp']);
    await seed(page, save);
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    // It opens by itself, and fighting waits for a pick.
    const cache = page.getByRole('dialog', { name: 'Artifact Cache' });
    await cache.waitFor();
    await cache.getByRole('button', { name: 'Close' }).click();
    await cache.waitFor({ state: 'hidden' });
    assert.equal(await page.getByRole('button', { name: 'Fight', exact: true }).count(), 0);
    await page.getByRole('button', { name: 'Open the Artifact Cache before you fight' }).click();
    await cache.getByRole('button', { name: /^Take Loxodon Warhammer\. Equipment\./ }).click();
    await cache.waitFor({ state: 'hidden' });
    assert.deepEqual(await page.evaluate(() => window.__manaLegends.state.artifacts), ['loxodon-warhammer']);
    // It also stands on a plinth beside your dais, and lights up as it arrives.
    assert.match(await page.locator('#arena').getAttribute('data-artifacts'), /(^|,)A:loxodon-warhammer(,|$)/);
    assert.equal(await page.locator('.relic-spot[data-relic="A:loxodon-warhammer"]').count(), 1);
    const glows = async () => Number(await page.locator('#arena').getAttribute('data-artifact-glows') || 0);
    assert.equal(await glows(), 1);
    // A new piece is handed straight over: the next creature tapped wears it.
    const target = page.locator('#cells button[aria-label^="Equip Loxodon Warhammer to "]').first();
    const wearer = await target.getAttribute('data-unit');
    await target.click();
    await page.getByRole('button', { name: /^Loxodon Warhammer, on / }).waitFor();
    assert.equal(await page.evaluate(id => window.__manaLegends.state.board.find(unit => unit.instanceId === id)?.gear, wearer), 'loxodon-warhammer');
    // Unequip from the creature's info card, then drag it onto the first bench creature.
    await page.locator('#cells [data-unit="' + wearer + '"]').click();
    await page.locator('#info').getByRole('button', { name: 'Unequip' }).click();
    await page.getByRole('button', { name: /^Loxodon Warhammer, not equipped/ }).waitFor();
    const benched = await page.evaluate(() => window.__manaLegends.state.bench[0].instanceId);
    await page.getByRole('button', { name: /^Loxodon Warhammer, not equipped/ }).dragTo(page.locator('#bench [data-unit="' + benched + '"]'));
    await page.getByRole('button', { name: /^Loxodon Warhammer, on / }).waitFor();
    assert.equal(await page.evaluate(() => window.__manaLegends.state.bench[0].gear), 'loxodon-warhammer');
    // Or tap it on its plinth, then tap a creature on the field: it lights up as it goes on.
    await page.locator('.relic-spot[data-relic="A:loxodon-warhammer"]').click();
    const next = page.locator('#cells button[aria-label^="Equip Loxodon Warhammer to "]').first();
    const holder = await next.getAttribute('data-unit');
    await next.click();
    await page.waitForFunction(id => window.__manaLegends.state.board.find(unit => unit.instanceId === id)?.gear === 'loxodon-warhammer', holder);
    assert.ok(await glows() >= 3, 'glows ' + await glows());
    // The Cache stays shut once it is used, and the fight goes ahead.
    await page.getByRole('button', { name: 'Fight', exact: true }).click();
    await page.waitForFunction(() => window.__manaLegends.state.phase !== 'shop');
    assert.equal(await cache.isHidden(), true);
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(width <= 844, 'overflow ' + width);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('follow the route from the first Cache to the seeded boss, then scrub and challenge offline', { timeout: 100000 }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--disable-webgl'] });
  try {
    const page = await newPage(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const save = cacheSave();
    const { bossPreview } = await import('../autobattler/encounters.mjs');
    const boss = bossPreview(save);
    await seed(page, save);
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    page.setDefaultTimeout(8000);
    const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), SAVE_KEY);
    const press = name => page.getByRole('button', { name, exact: typeof name === 'string' }).click();
    const shot = async name => {
      if (!shots) return;
      await mkdir(shots, { recursive: true });
      await page.screenshot({ path: join(shots, name + '.png') });
    };
    for (let round = 3; round <= 8; round++) {
      if ([3, 5, 7].includes(round)) {
        await page.getByRole('dialog', { name: 'Artifact Cache' }).getByRole('button', { name: /^Take / }).first().click();
      }
      if ([4, 7].includes(round)) {
        await page.getByRole('dialog', { name: /evolves/ }).getByRole('button', { name: /^Choose / }).first().click();
        assert.equal((await read()).evolutions.length, round === 4 ? 1 : 2);
      }
      if (round === 3) {
        await page.locator('.hud-round').tap();
        await page.getByText('Scout the formation').click();
        await page.getByText(boss.lineup, { exact: true }).waitFor();
        await shot('route');
        await press('Close');
      }
      if (round === 5) await shot('bargain');
      assert.equal((await read()).round, round);
      if (await page.locator('.info-sheet:visible').count()) await press('Done');
      if (round === 7) {
        // Both racks and every route control must stay tappable in late play.
        for (const width of [320, 390]) {
          await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
          await shot("late-" + width);
          const covered = await page.locator('.rack-chip,.hud-round,.plane-chip,.bond-open').evaluateAll(nodes =>
            nodes.filter(n => {
              const rect = n.getBoundingClientRect();
              return !n.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
            }).map(n => { const r = n.getBoundingClientRect(); return [n.getAttribute('aria-label'), document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.outerHTML.slice(0,130)]; }));
          assert.deepEqual(covered, [], 'Round seven controls at ' + width);
        }
      }
      if ([4, 7, 8].includes(round)) await shot('round-' + round);
      if (round === 8) assert.equal((await read()).opponent.commander, boss.commander);
      await press('Fight');
      if (round < 8) await press('Next round');
    }
    await press('Replays & sharing');
    await page.getByRole('slider', { name: 'Replay beat' }).press('End');
    const result = (await read()).lastResult;
    await page.getByText('Beat ' + result.ticks + ' of ' + result.ticks).waitFor();
    assert.equal(await page.locator('select[aria-label="Recorded fight"] option').count(), 6);
    await page.getByText('Share or challenge a friend').click();
    const profileBefore = await page.evaluate(key => localStorage.getItem(key), PROFILE_KEY);
    await press('Copy mine');
    assert.match(await page.getByLabel('Formation code').inputValue(), /^ML1\./);
    await press('Challenge');
    await page.getByText(/Recent local defenses/).waitFor();
    await shot('review');
    assert.equal(await page.evaluate(key => localStorage.getItem(key), PROFILE_KEY), profileBefore);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
