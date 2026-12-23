// Headless check of fare types in the Money tab: one price, by distance, by
// zone, and the off-peak discount, on a computer and a phone. Pass the game URL.
// PLAYWRIGHT_MODULE points at playwright-core's index.mjs.
import assert from "node:assert/strict";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const url = process.argv[2] || "http://127.0.0.1:4183/right-of-way/";
const key = "right-of-way.tx.1";
const browser = await chromium.launch();
const errors = [];
// A save from before fare types: no fareKind or offPeak on its lines.
const bus = [[0, 800], [0, -300], [600, -1300], [1250, -2250], [900, -3600], [600, -5000]];
const old = JSON.stringify({
  cash: 300,
  owned: ["-1,-1", "0,-1", "-1,0", "0,0", "0,-2", "1,-2", "0,-3", "1,-3", "0,-4", "1,-4", "0,-5", "1,-5"],
  lines: [
    { mode: 0, fare: 2.5, method: "road", points: bus, cost: 10, opened: 0 },
    { mode: 3, fare: 6, method: "surface", points: [[6200, -26700], [750, -18250], [1750, -14250], [0, 0], [-12900, 30700]], cost: 900, opened: 0 },
  ],
  sites: [], stations: [], drawings: [], month: 40, bonus: false, coached: true, seen: true,
});
async function open(viewport, extra = {}) {
  const page = await browser.newPage({ viewport, ...extra });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("dialog", (d) => d.accept());
  await page.addInitScript(([k, g]) => {
    localStorage.setItem(k + ".coach", "done");
    if (!sessionStorage.getItem("seeded")) {
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem(k, g);
    }
  }, [key, old]);
  await page.goto(url + "?play");
  await page.waitForFunction(() => /\$/.test(document.getElementById("cash")?.textContent), null, { timeout: 90000 });
  await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
  return page;
}
const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 15000 });

const page = await open({ width: 1280, height: 860 });
await page.locator("#tab4").click();
await page.locator(".acct:not(.head) .fk").first().waitFor();
// Old lines load as one price, no discount.
assert.equal(await page.locator(".acct:not(.head) .fk").count(), 2);
assert.ok(await page.locator("#fkflat0.active").count(), "old line is flat");
assert.equal((await page.locator("#fo0").innerText()).trim(), "0%");
assert.equal(await page.locator("#mr0").count(), 0, "no rate on a flat fare");
// Distance fare on the regional line: half the fare to board, a rate per km.
const profit = () => page.locator(".acct:not(.head) .pf").nth(1).innerText();
const p0 = await profit();
await page.locator("#fkkm1").click();
assert.ok(await page.locator("#fkkm1.active").count());
assert.equal(await page.locator("#mf1").inputValue(), "3.00");
assert.equal((await page.locator("#mr1").innerText()).trim(), "+$0.10/km");
await until(page, (k) => JSON.parse(localStorage.getItem(k)).lines[1].fareKind === "km", key);
await until(page, (p) => document.querySelectorAll(".acct:not(.head) .pf")[1]?.textContent !== p, p0);
await page.locator("#ru1").click();
assert.equal((await page.locator("#mr1").innerText()).trim(), "+$0.11/km");
await until(page, (k) => JSON.parse(localStorage.getItem(k)).lines[1].perKm === 0.11, key);
// Off-peak discount steps through 10%, 25%, 50% and back to none.
await page.locator("#fo1").click();
assert.equal((await page.locator("#fo1").innerText()).trim(), "−10%");
await until(page, (k) => JSON.parse(localStorage.getItem(k)).lines[1].offPeak === 0.1, key);
// The fare test tries rates per km and applies the best one.
await page.locator("#ft1").click();
await page.locator(".faretest svg circle.money").waitFor({ timeout: 30000 });
const pick = await page.locator("#pickMoney").innerText();
console.log("pick", pick);
assert.match(pick, /\/km/);
// The ride grant follows fares, so free distance fares are not the money pick.
assert.ok(+pick.match(/\$(\d+\.\d\d)/)[1] > 0, "a rate above $0/km earns most");
if (await page.locator("#pickMoney").isEnabled()) {
  const rate = +pick.match(/\$(\d+\.\d\d)/)[1];
  await page.locator("#pickMoney").click();
  await until(page, ([k, r]) => JSON.parse(localStorage.getItem(k)).lines[1].perKm === r, [key, rate]);
}
// Zone fare on the bus: the zones its stops sit in show beside the rate.
await page.locator("#fkzone0").click();
assert.match(await page.locator(".acct:not(.head) .fk").first().innerText(), /\+\$0\.50\/zone[\s\S]*◎ 1/);
await until(page, (k) => JSON.parse(localStorage.getItem(k)).lines[0].fareKind === "zone", key);
// Lines tab names the boarding fare for distance and zone fares.
await page.locator("#tab1").click();
assert.match(await page.locator("#panel").innerText(), /Boarding fare/);
const s = await saved(page);
assert.equal(s.lines[1].fareKind, "km");
assert.ok(s.lines[1].offPeak === 0.1);
assert.deepEqual(errors, []);
// Max profit: one tap sets every line's fare, rate and discount, with undo.
await page.locator("#tab4").click();
const sig = (g) => JSON.stringify(g.lines.map((l) => [l.fare, l.perKm ?? null, l.perZone ?? null, l.offPeak]));
const before = sig(await saved(page));
// The game pauses while it runs and goes back to its speed after.
await page.locator("#sp2").click();
const started = Date.now();
const pausedOnTap = await page.evaluate(() => {
  document.getElementById("fallBest").click();
  return document.getElementById("sp0").classList.contains("active");
});
assert.ok(pausedOnTap, "Max profit pauses the game");
await page.locator("#fallUndo").waitFor({ timeout: 90000 });
console.log("max profit took", Date.now() - started, "ms");
await until(page, () => document.getElementById("sp2").classList.contains("active"));
await page.locator("#sp0").click();
const gain = (await page.locator(".allfares .gain").innerText()).trim();
console.log("max profit", gain);
assert.match(gain, /^\+\$[\d.,]+[kM]\/mo$/);
const sigIn = ([k, b]) =>
  JSON.stringify(
    JSON.parse(localStorage.getItem(k)).lines.map((l) => [l.fare, l.perKm ?? null, l.perZone ?? null, l.offPeak]),
  ) === b;
// Saved fares move off the old ones, then Undo puts them back.
await page.waitForFunction(
  ([k, b]) =>
    JSON.stringify(
      JSON.parse(localStorage.getItem(k)).lines.map((l) => [l.fare, l.perKm ?? null, l.perZone ?? null, l.offPeak]),
    ) !== b,
  [key, before],
  { timeout: 15000 },
);
await page.locator("#fallUndo").click();
await page.waitForFunction(sigIn, [key, before], { timeout: 15000 });
assert.equal(await page.locator("#fallUndo").count(), 0, "undo goes once used");
assert.deepEqual(errors, []);
// Phone: the fare type row fits without sideways scrolling.
const game = JSON.stringify(s);
await page.close();
const phone = await browser.newPage({ viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true });
phone.on("pageerror", (e) => errors.push(String(e)));
await phone.addInitScript(([k, g]) => {
  localStorage.setItem(k + ".coach", "done");
  if (!sessionStorage.getItem("seeded")) {
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem(k, g);
  }
}, [key, game]);
await phone.goto(url + "?play");
await phone.waitForFunction(() => /\$/.test(document.getElementById("cash")?.textContent), null, { timeout: 90000 });
await phone.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
await phone.locator("#tab4").tap();
await phone.locator(".acct:not(.head) .fk").first().waitFor();
assert.ok(await phone.locator("#fkkm1.active").count(), "saved fare type reloads");
const fit = await phone.evaluate(() => {
  const panel = document.getElementById("panel");
  return panel.scrollWidth <= panel.clientWidth + 1;
});
assert.ok(fit, "no sideways scrolling on a phone");
await phone.locator("#fkflat1").tap();
assert.equal(await phone.locator("#mr1").count(), 0);
await phone.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + "/fares.png" : "/tmp/row-fares.png" });
assert.deepEqual(errors, []);
await browser.close();
console.log("Right of Way fare types OK");
