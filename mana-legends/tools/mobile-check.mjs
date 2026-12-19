// Local, network-isolated layout smoke. Playwright Chromium by default.
// Set MANA_BROWSER_ENGINE=webkit for an installed Playwright WebKit.
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { freshRun } from '../autobattler/economy.mjs';
import { freshProfile, PROFILE_KEY } from '../autobattler/profile.mjs';
import { SAVE_KEY } from '../autobattler/save.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const shots = process.env.MANA_BROWSER_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const types = { '.html': 'text/html', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2' };
const engine = process.env.MANA_BROWSER_ENGINE || 'chromium';
const drivers = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await drivers[engine].launch(engine === 'chromium' ? {
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
} : {});

const sizes = [[320,568], [390,844], [844,390], [667,375], [768,1024], [1024,768], [1280,800]];
const errors = [];
try {
  const page = await browser.newPage({ isMobile: true, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost' || !url.pathname.startsWith('/mana-legends/')) return route.fulfill({ status: 503, body: '' });
    const file = resolve(root, decodeURIComponent(url.pathname.slice('/mana-legends/'.length)) || 'index.html');
    if (!file.startsWith(root)) return route.abort();
    try { return await route.fulfill({ contentType: types[extname(file)], body: await readFile(file) }); }
    catch { errors.push(file); return route.fulfill({ status: 404, body: '' }); }
  });
  const save = Object.assign(freshRun(21), { commander: 'edgar-markov', mana: 12, nextId: 3,
    bench: [1, 2].map(i => ({ instanceId: 'u' + i, cardId: 'llanowar-elves', star: 1 })) });
  save.shop[0] = { cardId: 'llanowar-elves', sold: false };
  await page.addInitScript(entries => {
    for (const [key, value] of entries) localStorage.setItem(key, JSON.stringify(value));
  }, [[SAVE_KEY, save], [PROFILE_KEY, { ...freshProfile(5), tutorial: 'skipped' }]]);
  await page.setViewportSize({ width: sizes[0][0], height: sizes[0][1] });
  await page.goto('http://localhost/mana-legends/');
  await page.locator('#arena[data-renderer]').waitFor();
  const measure = async selector => page.locator(selector).evaluateAll(nodes => nodes.map(n => {
    const r = n.getBoundingClientRect();
    const center = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return { name: n.getAttribute('aria-label') || n.id || n.className,
      hit: n.contains(center) ? true : center?.className || false,
      width: r.width, height: r.height, fits: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 };
  }));
  const check = (rows, prefix) => {
    for (const r of rows) if (!r.fits || r.hit !== true) errors.push(prefix + ' ' + JSON.stringify(r));
  };
  for (const [width, height] of sizes) {
    const label = width + 'x' + height;
    await page.setViewportSize({ width, height });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    });
    if (width <= 600 && height > width) {
      const clashes = await page.evaluate(() => {
        const controls = [...document.querySelectorAll('.hud .hud-button, .side .commander-chip')]
          .map(el => el.getBoundingClientRect()).filter(r => r.width && r.height);
        return controls.some((a, i) => controls.slice(i + 1).some(b =>
          a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom));
      });
      if (clashes) errors.push(label + ' commander card and HUD controls overlap');
    }
    if (shots) await page.waitForTimeout(350); // Let the compositor present the resized WebGL surface.
    if (shots) await page.screenshot({ path: resolve(shots, label + '.png') });
    const info = await measure('.offer-about');
    const offers = await measure('#shop .offer');
    const reserves = await measure('.bench-slot');
    assert.deepEqual([info.length, offers.length, reserves.length], [5, 5, 5], label);
    check([...info, ...offers, ...reserves.slice(0, 2), ...await measure('#open-home,#open-settings,#toggle-fullscreen:not([hidden]),#toggle-sound,.hud-round,.plane-chip,.shop-tools button,#fight-box button,.side .bond-open')], label);
    const art = await page.locator('#shop img').evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().height));
    if (!art.length || Math.min(...art) < 38) errors.push(label + ' art height ' + art.join(','));
    if (Math.min(...info.map(b => Math.min(b.width, b.height))) < 26) errors.push(label + ' small detail target');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, label);
    console.log(label, await page.locator('#arena').getAttribute('data-renderer'), 'art heights', art.map(Math.round));
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.offer-about').first().tap();
  await page.locator('.info-sheet').waitFor();
  await page.getByRole('button', { name: 'Done', exact: true }).tap();
  await page.locator('#shop .offer').first().tap();
  await page.getByRole('button', { name: /^Bench 1: Llanowar Elves/ }).tap();
  const cells = await measure('#cells [data-cell]');
  assert.equal(cells.length, 18);
  check(cells, 'placement');
  await page.getByRole('button', { name: 'Place on front, column 6' }).tap();
  await page.getByRole('button', { name: /^Llanowar Elves, 2 stars, front column 6/ }).waitFor();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
