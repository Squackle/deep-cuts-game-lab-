// Right of Way browser checks for the daily map, in headless Chromium against
// a local static server: opening it from the guide, the marked header and
// card at the day's town, the end of the tenth year with the results sheet,
// the result kept once on this device, Play again as practice, yesterday's
// save giving way to today's, the phone header, and the career save left
// exactly as it was. Screenshots go to ROW_SHOTS when set (ROW_SHOTS_LOG=1
// also prints them).
//   ROW_URL=http://127.0.0.1:4188/right-of-way/ node --test scripts/right-of-way-daily-browser.mjs
// PLAYWRIGHT_MODULE points at playwright-core's index.mjs; CHROME_PATH may
// name a Chromium binary.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { dailyState, setup, today } from "../right-of-way/daily.mjs";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const url = process.env.ROW_URL || "http://127.0.0.1:4188/right-of-way/";
const CAREER = "right-of-way.tx.1",
  DAILY = "right-of-way.daily.1",
  STATS = "right-of-way.daily.stats.1";

const career = JSON.stringify({
  cash: 37.5,
  owned: ["-1,-1", "0,-1", "-1,0", "0,0"],
  lines: [],
  sites: [],
  drawings: [],
  month: 7,
  bonus: false,
  coached: true,
  stations: [],
});

let browser;
test.before(
  async () =>
    (browser = await chromium.launch({
      executablePath: process.env.CHROME_PATH || undefined,
      args: process.env.CHROME_PATH ? ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : [],
    })),
);
test.after(() => browser?.close());

async function open(path = "", opts = {}, seed = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, ...opts });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  await page.addInitScript((items) => {
    if (!sessionStorage.getItem("seeded")) {
      for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
      sessionStorage.setItem("seeded", "1");
    }
    HTMLCanvasElement.prototype.setPointerCapture = () => {};
  }, { [CAREER]: career, ...seed });
  await page.goto(url + (path || "?play"));
  await ready(page);
  return { page, errors };
}
const ready = (page) =>
  page.waitForFunction(() => /\d/.test(document.querySelector("#rides")?.textContent || ""), null, {
    timeout: 180000,
  });
const stored = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const shot = async (page, name) => {
  if (!process.env.ROW_SHOTS) return;
  mkdirSync(process.env.ROW_SHOTS, { recursive: true });
  // A slow software renderer can time out; a missing picture fails nothing.
  try {
    await page.screenshot({ path: process.env.ROW_SHOTS + "/" + name + ".png" });
    if (process.env.ROW_SHOTS_LOG) {
      const jpg = await page.screenshot({ type: "jpeg", quality: 55 });
      console.log("SHOT " + name + " " + jpg.toString("base64"));
    }
  } catch (e) {
    console.log("no screenshot " + name + ": " + e.message.split("\n")[0]);
  }
};

test("PC: the guide opens today's map at its town, career untouched", async () => {
  const { page, errors } = await open();
  const day = today(),
    m = setup(day);
  await page.click("#help");
  await page.click("#gm-guide");
  assert.equal(await page.locator("#day-go").innerText(), "Daily map");
  await Promise.all([page.waitForURL(/\?daily/), page.click("#day-go")]);
  await ready(page);
  // The city saved itself on the way out; the daily map must not touch it.
  const city = await stored(page, CAREER);
  assert.equal(JSON.parse(city).month, 7);
  const badge = await page.evaluate(() => getComputedStyle(document.querySelector(".logo > div"), "::after").content);
  assert.match(badge, /Daily/);
  assert.equal(await page.locator("#where").textContent(), "#" + m.n + " · " + m.place);
  assert.match(await page.locator("#daily-go").getAttribute("title"), /Back to my city/);
  const card = await page.locator("#daily").textContent();
  assert.match(card, new RegExp("#" + m.n));
  assert.match(card, new RegExp(m.place));
  assert.match(card, /120mo/);
  assert.match(card, new RegExp("\\$" + m.cash.toLocaleString("en-US") + "M"));
  // $1,000M and up reads in billions ($1.20B).
  const shown = await page.locator("#cash").innerText(),
    n = +shown.replace(/[^\d.]/g, "") * (/B/.test(shown) ? 1000 : 1);
  assert.ok(Math.abs(n - m.cash) < (m.cash >= 1000 ? 10 : 0.01), shown + " vs " + m.cash);
  await page.waitForTimeout(500);
  await shot(page, "daily-start");
  const saved = JSON.parse(await stored(page, DAILY));
  assert.equal(saved.daily.day, day);
  assert.deepEqual(saved.owned, m.owned);
  await page.click("#sp2");
  await page.waitForTimeout(2500);
  await page.click("#sp0");
  assert.ok(JSON.parse(await stored(page, DAILY)).month >= 1);
  assert.equal(await stored(page, CAREER), city, "career save untouched");
  // Back to the city from the card.
  await Promise.all([page.waitForURL((u) => !u.search.includes("daily")), page.click("#daily button")]);
  await ready(page);
  assert.equal(JSON.parse(await stored(page, CAREER)).month, 7);
  assert.deepEqual(errors, []);
  await page.close();
});

test("PC: the tenth year ends the map, shows results once and keeps them", async () => {
  const day = today(),
    s = dailyState(day);
  s.month = 119;
  s.coached = true;
  s.cash += 40;
  const { page, errors } = await open("?daily", {}, { [DAILY]: JSON.stringify(s) });
  assert.match(await page.locator("#daily").textContent(), /#\d+.+1mo/);
  await page.click("#sp2");
  await page.waitForSelector("dialog.daily-sheet[open]", { timeout: 15000 });
  const sheet = await page.locator("dialog.daily-sheet").textContent();
  const score = "$" + (s.daily.start + 40).toLocaleString("en-US") + "M";
  assert.ok(sheet.includes(score), sheet);
  assert.match(sheet, /\+\$40M/);
  assert.match(sheet, /Next map \d\d:\d\d:\d\d/);
  assert.match(sheet, /1played/);
  assert.match(sheet, /🔥 1streak/);
  await shot(page, "daily-results");
  const stats = JSON.parse(await stored(page, STATS));
  assert.deepEqual(stats.days[day], [s.daily.start + 40, 0, 0]);
  const saved = JSON.parse(await stored(page, DAILY));
  assert.equal(saved.month, 120);
  assert.equal(saved.daily.done.score, s.daily.start + 40);
  // Time stays stopped; play shows the results again.
  await page.click("dialog.daily-sheet .x");
  assert.match(await page.locator("#daily").textContent(), /final/);
  await page.click("#sp2");
  await page.waitForSelector("dialog.daily-sheet[open]");
  await page.waitForTimeout(1500);
  assert.equal(JSON.parse(await stored(page, DAILY)).month, 120);
  // Play again starts today's map over as practice; the kept result stays.
  await Promise.all([page.waitForEvent("load"), page.click("dialog.daily-sheet button:has-text('Play again')")]);
  await ready(page);
  const again = JSON.parse(await stored(page, DAILY));
  assert.equal(again.month, 0);
  assert.equal(again.daily.practice, true);
  assert.deepEqual(JSON.parse(await stored(page, STATS)).days[day], [s.daily.start + 40, 0, 0]);
  assert.match(await page.locator("#daily span").first().getAttribute("title"), /practice/);
  assert.equal(await stored(page, CAREER), career);
  assert.deepEqual(errors, []);
  await page.close();
});

test("yesterday's unfinished daily gives way to today's map", async () => {
  const old = dailyState("2026-12-01");
  old.month = 50;
  const { page, errors } = await open("?daily", {}, { [DAILY]: JSON.stringify(old) });
  const saved = JSON.parse(await stored(page, DAILY));
  assert.equal(saved.daily.day, today());
  assert.equal(saved.month, 0);
  assert.deepEqual(errors, []);
  await page.close();
});

test("phone: the daily header and card fit", async () => {
  const { page, errors } = await open("?daily", {
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  for (const id of ["#daily-go", "#sandbox", "#sound", "#help", "#cash", "#daily"]) {
    const b = await page.locator(id).boundingBox();
    assert.ok(b && b.x >= 0 && b.x + b.width <= 390, id + " on screen");
  }
  const header = await page.locator("header").boundingBox();
  const logo = await page.locator(".logo").boundingBox();
  assert.ok(logo.y + logo.height <= header.y + header.height, "badge inside the header");
  const stat = await page.locator(".stat").first().boundingBox();
  assert.ok(stat.y + stat.height <= header.y + header.height + 1, "stats inside the header " + JSON.stringify([stat, header, logo]));
  await page.waitForTimeout(500);
  await shot(page, "daily-phone");
  assert.deepEqual(errors, []);
  await page.close();
});

test("phone: the city header still fits with the daily button", async () => {
  const { page, errors } = await open("", {
    viewport: { width: 360, height: 780 },
    isMobile: true,
    hasTouch: true,
  });
  for (const id of ["#daily-go", "#sandbox", "#sound", "#help", "#cash", "#date"]) {
    const b = await page.locator(id).boundingBox();
    assert.ok(b && b.x >= 0 && b.x + b.width <= 360, id + " on screen");
  }
  const header = await page.locator("header").boundingBox();
  for (const stat of await page.locator(".stat").all()) {
    const b = await stat.boundingBox();
    assert.ok(b.y + b.height <= header.y + header.height + 1, "stats inside the header");
  }
  await shot(page, "city-phone");
  assert.deepEqual(errors, []);
  await page.close();
});
