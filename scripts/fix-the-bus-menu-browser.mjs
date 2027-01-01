// Fix the Bus menu in headless Chromium: phone, small phone, phone sideways and PC.
// Checks layout, sheets, settings, Play, reduced motion and frame rate, and logs screenshots.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";

const origin = new URL(process.env.LAB_CATALOG_URL || "http://127.0.0.1:4173").origin;
const artifactDir = process.env.LAB_SMOKE_ARTIFACT_DIR;
const DEMO = `${origin}/fix-the-bus/menu/demo.html`;
let browser;

before(async () => {
  assert.ok(process.env.PLAYWRIGHT_MODULE, "Set PLAYWRIGHT_MODULE to the Playwright entry file");
  const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE));
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true });
  if (artifactDir) await mkdir(artifactDir, { recursive: true });
});
after(async () => { await browser?.close(); });

const DEVICES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, throttle: 4, minFps: 45 },
  small: { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, throttle: 4, minFps: 45 },
  sideways: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, throttle: 4, minFps: 45 },
  pc: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false, throttle: 1, minFps: 55 }
};

async function shot(page, name) {
  if (artifactDir) await page.screenshot({ path: join(artifactDir, `${name}.png`) });
  const jpeg = await page.screenshot({ type: "jpeg", quality: 60 });
  console.log(`SHOT ${name} ${jpeg.toString("base64")}`);
}
async function open(name, query = "?history&day=12", extra = {}) {
  const { throttle, minFps, ...options } = DEVICES[name];
  const context = await browser.newContext({ ...options, ...extra });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(DEMO + query);
  await page.waitForSelector(".ftb-play");
  await page.waitForTimeout(900); // intro finishes
  return { context, page, errors, throttle, minFps };
}
const box = (page, sel) => page.locator(sel).first().boundingBox();
const inside = (b, vp, label) => {
  assert.ok(b, label + " missing");
  assert.ok(b.x >= -0.5 && b.y >= -0.5 && b.x + b.width <= vp.width + 0.5 && b.y + b.height <= vp.height + 0.5, `${label} off screen: ${JSON.stringify(b)}`);
};
async function fps(page, throttle) {
  const cdp = await page.context().newCDPSession(page);
  if (throttle > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
  const result = await page.evaluate(() => new Promise(resolve => {
    let frames = 0, long = 0, last = performance.now();
    const start = last;
    const tick = now => {
      frames++; if (now - last > 34) long++; last = now;
      if (now - start < 3000) requestAnimationFrame(tick); else resolve({ fps: frames * 1000 / (now - start), long });
    };
    requestAnimationFrame(tick);
  }));
  if (throttle > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  return result;
}

for (const name of Object.keys(DEVICES)) {
  test(`${name}: title card and menu fit the screen and hold the frame rate`, async () => {
    const { context, page, errors, throttle, minFps } = await open(name);
    const vp = DEVICES[name].viewport;
    const width = await page.evaluate(() => document.scrollingElement.scrollWidth);
    assert.ok(width <= vp.width, `no sideways scroll (${width})`);
    const play = await box(page, ".ftb-play");
    inside(play, vp, "Play");
    assert.ok(play.height >= 44, "Play is easy to tap");
    for (const act of ["past", "how", "sound", "settings"]) {
      const b = await box(page, `[data-act="${act}"]`);
      inside(b, vp, act);
      assert.ok(b.height >= 44 && b.width >= 44, act + " is easy to tap");
    }
    const logo = await box(page, ".ftb-logo"), panel = await box(page, ".ftb-panel");
    inside(logo, vp, "logo");
    const apart = logo.y + logo.height <= panel.y + 1 || logo.x + logo.width <= panel.x + 1;
    assert.ok(apart, `logo clears the menu: ${JSON.stringify({ logo, panel })}`);
    const road = await box(page, ".ftb-road"), stop = await box(page, ".ftb-stop");
    assert.ok(stop.y + stop.height > road.y && stop.y + stop.height <= road.y + 30, "the stop stands on the sidewalk");
    assert.match(await page.locator(".ftb-play").innerText(), /Portland|Day/i);
    // Bus at the stop, doors open.
    await page.waitForTimeout(Math.max(0, 4500 - 900));
    await shot(page, `ftb-menu-${name}`);
    const lane = await box(page, ".ftb-bus");
    assert.ok(lane.y + lane.height >= road.y + 40 && lane.y + lane.height <= road.y + road.height, `bus drives in the bus lane ${JSON.stringify({ lane, road })}`);
    const rate = await fps(page, throttle);
    console.log(`${name} menu: ${rate.fps.toFixed(1)} fps, ${rate.long} long frames (CPU ×${throttle})`);
    assert.ok(rate.fps >= minFps, `${name} holds ${minFps} fps (got ${rate.fps.toFixed(1)})`);
    assert.deepEqual(errors, []);
    await context.close();
  });
}

test("phone: sheets, settings, Play and back", async () => {
  const { context, page, errors } = await open("phone");
  await page.tap('[data-act="past"]');
  await page.waitForTimeout(400);
  assert.equal(await page.locator(".ftb-day").count(), 12);
  assert.equal(await page.locator(".ftb-day.today").count(), 1);
  inside(await box(page, ".ftb-sheet"), DEVICES.phone.viewport, "past-days sheet");
  await shot(page, "ftb-past-phone");
  await page.tap(".ftb-x");
  await page.waitForTimeout(400);
  assert.equal(await page.locator(".ftb-sheet").count(), 0);

  await page.tap('[data-act="how"]');
  await page.waitForTimeout(400);
  assert.equal(await page.locator(".ftb-steps li").count(), 4);
  await shot(page, "ftb-how-phone");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  assert.equal(await page.locator(".ftb-sheet").count(), 0);

  await page.tap('[data-act="settings"]');
  await page.waitForTimeout(400);
  await shot(page, "ftb-settings-phone");
  await page.tap('[data-set="sound"]');
  assert.equal(await page.locator('[data-set="sound"]').getAttribute("aria-checked"), "false");
  assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem("fix-the-bus:settings"))).sound, false);
  await page.tap(".ftb-scrim", { position: { x: 20, y: 20 } });
  await page.waitForTimeout(400);
  assert.equal(await page.locator('[data-act="sound"]').getAttribute("aria-pressed"), "false");

  await page.tap('[data-act="sound"]');
  assert.equal(await page.locator('[data-act="sound"]').getAttribute("aria-pressed"), "true");

  await page.tap(".ftb-play");
  await page.waitForTimeout(700);
  const plays = await page.evaluate(() => window.__ftb.plays);
  assert.deepEqual(plays, [{ day: 12, date: "2027-01-12", past: false }]);
  assert.equal(await page.locator(".ftb-menu").isHidden(), true);
  await page.tap("#back");
  await page.waitForTimeout(500);
  assert.equal(await page.locator(".ftb-menu").isVisible(), true);

  await page.tap('[data-act="past"]');
  await page.waitForTimeout(400);
  await page.tap('.ftb-day[data-day="3"]');
  await page.waitForTimeout(700);
  assert.deepEqual((await page.evaluate(() => window.__ftb.plays)).at(-1), { day: 3, date: "2027-01-03", past: true });
  assert.deepEqual(errors, []);
  await context.close();
});

test("slow start shows a loading bus on Play; reduced motion parks the bus", async () => {
  const { context, page, errors } = await open("phone", "?day=1&slow", { reducedMotion: "reduce" });
  assert.equal(await page.locator(".ftb-menu").getAttribute("data-motion"), "reduced");
  assert.equal(await page.locator(".ftb-lane").evaluate(el => getComputedStyle(el).animationName), "none");
  assert.equal(await page.locator(".ftb-stats").innerText(), "");
  await shot(page, "ftb-reduced-phone");
  await page.tap(".ftb-play");
  await page.waitForTimeout(150);
  assert.equal(await page.locator(".ftb-play.busy .ftb-dots").count(), 1);
  await page.waitForTimeout(1200);
  assert.equal(await page.locator(".ftb-menu").isHidden(), true);
  assert.deepEqual(errors, []);
  await context.close();
});

test("PC: keyboard reaches every control and Enter plays", async () => {
  const { context, page, errors } = await open("pc");
  await shot(page, "ftb-menu-pc-intro-done");
  assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("ftb-play")), true);
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement?.dataset.act), "past");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(400);
  await shot(page, "ftb-past-pc");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  await page.locator(".ftb-play").focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(700);
  assert.equal((await page.evaluate(() => window.__ftb.plays)).length, 1);
  assert.deepEqual(errors, []);
  await context.close();
});

for (const name of ["phone", "pc"]) {
  test(`${name}: Game Lab home shows the Fix the Bus tile with its cover`, async () => {
    const { throttle, minFps, ...options } = DEVICES[name];
    const context = await browser.newContext(options);
    await context.route(origin + "/api/lab-presence**", route => route.fulfill({ json: { online: 0, ok: true } }));
    const page = await context.newPage();
    await page.goto(origin + "/");
    const tile = page.locator('a[href="/fix-the-bus/"]');
    await tile.waitFor();
    inside(await tile.boundingBox(), DEVICES[name].viewport, "Fix the Bus tile");
    await page.waitForFunction(() => { const img = document.querySelector('a[href="/fix-the-bus/"] img'); return img?.complete && img.naturalWidth > 0; });
    await shot(page, `ftb-lab-home-${name}`);
    await context.close();
  });
}
