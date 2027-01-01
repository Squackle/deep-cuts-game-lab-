// Headless browser checks for Fix the Bus on a phone-size and a PC-size screen.
// CI: PLAYWRIGHT_MODULE points at playwright-core, a static server serves the
// repo root on FTB_PORT (default 4173). Locally, CHROME_PATH can point at any
// Chromium. Run: node --test --test-concurrency=1 fix-the-bus/tests/browser.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {mkdirSync, writeFileSync} from "node:fs";

const {chromium} = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const URL0 = `http://127.0.0.1:${process.env.FTB_PORT || 4173}/fix-the-bus/`;
const SHOTS = process.env.FTB_SHOTS || "";
if (SHOTS) mkdirSync(SHOTS, {recursive: true});
const browser = await chromium.launch({executablePath: process.env.CHROME_PATH || undefined, args: (process.env.CHROME_ARGS || "").split(" ").filter(Boolean)});
test.after(() => browser.close());

const screens = [
  ["phone", {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true, deviceScaleFactor: 3}],
  ["pc", {viewport: {width: 1366, height: 820}}]
];

async function open(opts, query = "?fixture") {
  const ctx = await browser.newContext({...opts, permissions: ["clipboard-read", "clipboard-write"]});
  await ctx.addInitScript(() => { if (!sessionStorage.getItem("ftb-test")) { sessionStorage.setItem("ftb-test", 1); localStorage.setItem("fix-the-bus:seenHow", "1"); } });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(URL0 + query);
  return {ctx, page, errors};
}
async function shot(page, name) {
  if (!SHOTS) return;
  const buf = await page.screenshot();
  writeFileSync(`${SHOTS}/${name}.png`, buf);
  console.log("SHOT", name, buf.length);
}
const closeSheet = page => page.evaluate(() => { const d = document.getElementById("sheet"); if (d.open) d.close(); });
const screenOf = (page, x, y) => page.evaluate(([x, y]) => { const F = globalThis.__fixTheBus; return F.screenOf(F.nodeNear(x, y)); }, [x, y]);
async function tapAt(page, mobile, x, y) { if (mobile) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); }

for (const [name, opts] of screens) {
  const mobile = !!opts.hasTouch;

  test(`${name}: menu opens the day's puzzle`, async () => {
    const {ctx, page, errors} = await open(opts);
    await page.waitForSelector("#menu:not([hidden])", {state: "attached"});
    await page.waitForTimeout(400);
    await shot(page, name + "-menu");
    await closeSheet(page);
    const play = await page.waitForSelector(".ftb-play, #m-play");
    await play.click();
    await page.waitForFunction(() => globalThis.__fixTheBus && !document.getElementById("game").hidden);
    await page.waitForFunction(() => globalThis.__fixTheBus.S.target > 0, null, {timeout: 20000});
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  test(`${name}: draw a route by tapping, change buses, score goes up`, async () => {
    const {ctx, page, errors} = await open(opts, "?fixture&play");
    await page.waitForFunction(() => globalThis.__fixTheBus);
    await closeSheet(page);
    const base = await page.evaluate(() => globalThis.__fixTheBus.S.score);
    await page.click("#new");
    for (let y = -3600; y <= 3600; y += 600) { const [x, yy] = await screenOf(page, -900, y); await tapAt(page, mobile, x, yy); }
    const stops = await page.evaluate(() => globalThis.__fixTheBus.S.draft.stops.length);
    assert.ok(stops >= 8, "stops placed by tapping: " + stops);
    await page.click("#ok");
    await page.waitForFunction(b => globalThis.__fixTheBus.S.score > b + 100, base);
    const before = await page.evaluate(() => ({s: globalThis.__fixTheBus.S.score, n: globalThis.__fixTheBus.S.routes[0].buses, left: globalThis.__fixTheBus.left()}));
    assert.equal(before.n + before.left, await page.evaluate(() => globalThis.__fixTheBus.buses));
    await page.click("#plus");
    await page.waitForFunction(s => globalThis.__fixTheBus.S.score > s, before.s);
    await page.click("#minus"); await page.click("#minus");
    await page.waitForFunction(n => globalThis.__fixTheBus.S.routes[0].buses === n - 1, before.n);
    await shot(page, name + "-route");
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  test(`${name}: drag draws stops along the way and the route survives a reload`, async () => {
    const {ctx, page, errors} = await open(opts, "?fixture&play&day=2");
    await page.waitForFunction(() => globalThis.__fixTheBus);
    await closeSheet(page);
    await page.click("#new");
    const [x0, y0] = await screenOf(page, -4000, -300), [x1, y1] = await screenOf(page, 4000, -300);
    if (mobile) {
      const cdp = await ctx.newCDPSession(page);
      const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", {type, touchPoints: type === "touchEnd" ? [] : [{x, y}]});
      await touch("touchStart", x0, y0);
      for (let i = 1; i <= 30; i++) await touch("touchMove", x0 + (x1 - x0) * i / 30, y0 + (y1 - y0) * i / 30);
      await touch("touchEnd");
    } else {
      await page.mouse.move(x0, y0); await page.mouse.down();
      await page.mouse.move(x1, y1, {steps: 30}); await page.mouse.up();
    }
    const n = await page.evaluate(() => globalThis.__fixTheBus.S.draft.stops.length);
    assert.ok(n >= 12 && n <= 30, "dragged stops: " + n);
    await page.click("#ok");
    await page.waitForTimeout(300);
    await page.reload();
    await page.waitForFunction(() => globalThis.__fixTheBus);
    assert.equal(await page.evaluate(() => globalThis.__fixTheBus.S.routes.length), 1);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  test(`${name}: results sheet, share text and planner map`, async () => {
    const {ctx, page, errors} = await open(opts, "?fixture&play&day=3");
    await page.waitForFunction(() => globalThis.__fixTheBus);
    await closeSheet(page);
    await page.evaluate(() => {
      const F = globalThis.__fixTheBus; F.startDraft();
      for (let x = -4000; x <= 4000; x += 500) { const [sx, sy] = F.screenOf(F.nodeNear(x, -300)); F.addStopAt(sx, sy); }
      F.finishDraft();
    });
    await page.click("#finish");
    await page.waitForSelector("#r-share", {timeout: 20000});
    await shot(page, name + "-results");
    const stats = await page.evaluate(() => JSON.parse(localStorage.getItem("fix-the-bus:stats")));
    assert.ok(stats.days[3].score > 0);
    await page.click("#r-share");
    if (!mobile) assert.match(await page.evaluate(() => navigator.clipboard.readText()), /Fix the Bus #3 · Testville/);
    await page.click("#r-ghost");
    assert.ok(await page.evaluate(() => globalThis.__fixTheBus.S.ghost.length > 0));
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  test(`${name}: tap the map for a travel-time view, pinch or wheel to zoom`, async () => {
    const {ctx, page, errors} = await open(opts, "?fixture&play&day=4");
    await page.waitForFunction(() => globalThis.__fixTheBus);
    await closeSheet(page);
    const [x, y] = await screenOf(page, 0, 0);
    await tapAt(page, mobile, x, y);
    await page.waitForFunction(() => globalThis.__fixTheBus.S.reachView);
    await shot(page, name + "-reach");
    const s0 = await page.evaluate(() => globalThis.__fixTheBus.view.cam.s);
    if (mobile) {
      const cdp = await ctx.newCDPSession(page);
      const t = (type, d) => cdp.send("Input.dispatchTouchEvent", {type, touchPoints: type === "touchEnd" ? [] : [{x: x - d, y, id: 1}, {x: x + d, y, id: 2}]});
      await t("touchStart", 40);
      for (let d = 40; d <= 140; d += 10) await t("touchMove", d);
      await t("touchEnd");
    } else { await page.mouse.move(x, y); await page.mouse.wheel(0, -600); }
    const s1 = await page.evaluate(() => globalThis.__fixTheBus.view.cam.s);
    assert.ok(s1 > s0 * 1.3, `zoomed ${s0} → ${s1}`);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  test(`${name}: a real city loads with its map credit`, async () => {
    const {ctx, page, errors} = await open(opts, "?play&city=austin");
    await page.waitForFunction(() => globalThis.__fixTheBus && globalThis.__fixTheBus.city.name === "Austin");
    await closeSheet(page);
    assert.match(await page.textContent("#credit"), /OpenStreetMap/);
    await page.waitForFunction(() => globalThis.__fixTheBus.S.target > globalThis.__fixTheBus.city.baseline, null, {timeout: 20000});
    await page.click("#new");
    const box = await page.evaluate(() => globalThis.__fixTheBus.city.box);
    for (let i = 0; i <= 10; i++) { const [x, y] = await screenOf(page, box[0] + 1500 + i * 900, (box[1] + box[3]) / 2); await tapAt(page, mobile, x, y); }
    await page.click("#ok");
    await page.waitForFunction(() => globalThis.__fixTheBus.S.score > globalThis.__fixTheBus.city.baseline);
    await shot(page, name + "-austin");
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  test(`${name}: frame rate while buses run`, async () => {
    const {ctx, page} = await open(opts, "?play&city=austin");
    await page.waitForFunction(() => globalThis.__fixTheBus?.city.name === "Austin");
    await closeSheet(page);
    const fps = await page.evaluate(async () => {
      const F = globalThis.__fixTheBus;
      for (const [x0, y0, x1, y1] of [[-900, -5000, -900, 5000], [-5000, -300, 5000, -300], [-5000, 4000, 4000, -4000]]) {
        F.startDraft();
        for (let i = 0; i <= 14; i++) { const [sx, sy] = F.screenOf(F.nodeNear(x0 + (x1 - x0) * i / 14, y0 + (y1 - y0) * i / 14)); F.addStopAt(sx, sy); }
        F.finishDraft();
      }
      while (!F.S.target) await new Promise(r => setTimeout(r, 100));
      await new Promise(r => setTimeout(r, 1500)); // let the scorer finish
      let n = 0; const t0 = performance.now();
      await new Promise(r => { const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); });
      return n / ((performance.now() - t0) / 1000);
    });
    console.log(name, "fps", fps.toFixed(1));
    assert.ok(fps > 30, "fps " + fps);
    await ctx.close();
  });
}
