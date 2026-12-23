// Right of Way browser checks for sandbox mode, in headless Chromium against
// a local static server: opening it from the guide, the marked header, every
// district open, a rail line built and opened at once with money never
// running out, Real build time asking to confirm, the phone header, and the
// career save left exactly as it was. Screenshots go to ROW_SHOTS when set
// (ROW_SHOTS_LOG=1 also prints them).
//   ROW_URL=http://127.0.0.1:4186/right-of-way/ node --test scripts/right-of-way-sandbox-browser.mjs
// PLAYWRIGHT_MODULE points at playwright-core's index.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const url = process.env.ROW_URL || "http://127.0.0.1:4186/right-of-way/";
const CAREER = "right-of-way.tx.1",
  SANDBOX = "right-of-way.sandbox.1";

// A small career save that must come through untouched.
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
// Two built rail stations downtown and at UT, far apart enough for a line.
const downtown = [-10, -300],
  ut = [500, -2050];

let browser;
test.before(async () => (browser = await chromium.launch()));
test.after(() => browser?.close());

async function open(path = "", opts = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, ...opts });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  await page.addInitScript(
    ([key, s]) => {
      if (!sessionStorage.getItem("seeded")) {
        localStorage.setItem(key, s);
        sessionStorage.setItem("seeded", "1");
      }
      HTMLCanvasElement.prototype.setPointerCapture = () => {};
    },
    [CAREER, career],
  );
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
  await page.screenshot({ path: process.env.ROW_SHOTS + "/" + name + ".png" });
  if (process.env.ROW_SHOTS_LOG) {
    const jpg = await page.screenshot({ type: "jpeg", quality: 55 });
    console.log("SHOT " + name + " " + jpg.toString("base64"));
  }
};
// World metres to page pixels for the opening Austin view on a computer (map.go(0)).
async function at(page, [px, py]) {
  const box = await page.locator("#map").boundingBox();
  const z = Math.min((box.width - 340) / 8800, box.height / 8500);
  return [(box.width + 320) / 2 + px * z, box.y + box.height / 2 + py * z];
}
// Plans a station on land and returns where it landed.
async function plan(page, p) {
  await page.click("#place");
  await page.mouse.click(...(await at(page, p)));
}

test("computer: sandbox opens from the guide, builds a line at once and leaves the city alone", async () => {
  const { page, errors } = await open();
  assert.equal(await page.evaluate(() => document.body.classList.contains("sandbox")), false);
  assert.match(await page.locator("#cash").innerText(), /\$37\.50M/);
  // Open the sandbox from the guide.
  await page.click("#help");
  await page.click("#gm-guide");
  assert.equal(await page.locator("#mode").innerText(), "Open sandbox");
  await Promise.all([page.waitForURL(/\?sandbox/), page.click("#mode")]);
  await ready(page);
  // The city as the career game left it (loading it migrates the save once).
  const city = await stored(page, CAREER);
  assert.equal(JSON.parse(city).cash, 37.5);
  assert.equal(await page.evaluate(() => document.body.classList.contains("sandbox")), true);
  assert.equal(await page.locator("#cash").innerText(), "∞");
  assert.equal(await page.locator("dialog[open]").count(), 0, "no guide on a new sandbox");
  assert.equal(await page.locator("#goal").isHidden(), true, "no challenge");
  assert.equal(await page.locator("#coach").isHidden(), true, "no tips");
  assert.match(await page.locator("#sandbox").getAttribute("title"), /Back to my city/);
  // Every district is open.
  await page.click("#tab2");
  const owned = Number((await page.locator("#panel .row b").first().innerText()).replace(/,/g, ""));
  assert.ok(owned > 400, "owned " + owned);
  await page.click("#tab0");
  // Light rail, downtown to UT: plan both, connect, build. No confirm step.
  await page.click("#mode2");
  await plan(page, downtown);
  await plan(page, ut);
  await page.click("#connect");
  await page.mouse.click(...(await at(page, downtown)));
  await page.mouse.click(...(await at(page, ut)));
  await page.waitForSelector("#open");
  assert.equal(await page.locator("#instant").innerText(), "Instant");
  await shot(page, "sandbox-before-build");
  await page.click("#open");
  await page.waitForFunction(
    (k) => (JSON.parse(localStorage.getItem(k))?.lines || []).length === 1,
    SANDBOX,
  );
  const s = JSON.parse(await stored(page, SANDBOX));
  assert.equal(s.lines.length, 1);
  assert.equal(s.works.length, 0, "built at once");
  assert.equal(s.stations.filter((v) => v.plan).length, 0, "stations built");
  assert.equal(s.cash, 1e6, "money never runs out");
  assert.equal(await page.locator("#confirmBox").count(), 0);
  assert.equal(await page.locator("#cash").innerText(), "∞");
  await shot(page, "sandbox-line-open");
  // Real build time: the confirm step comes back with its months.
  await page.click("#instant");
  assert.equal(await page.locator("#instant").innerText(), "Real");
  await plan(page, [2560, 80]);
  await page.click("#connect");
  await page.mouse.click(...(await at(page, ut)));
  await page.mouse.click(...(await at(page, [2560, 80])));
  await page.click("#open");
  await page.waitForSelector("#confirmBox");
  assert.match(await page.locator("#confirmBox").innerText(), /\d+(\.\d)? (mo|yr)/);
  await page.click("#back");
  // The Money tab has no debt or borrowing in the sandbox.
  await page.click("#tab4");
  const money = await page.locator("#panel").innerText();
  assert.doesNotMatch(money, /Borrow|Repay|months of cash/i);
  assert.equal(await page.locator("#mvcash").count(), 0);
  // Back to the city: the career save is exactly as it was.
  assert.equal(await stored(page, CAREER), city);
  await Promise.all([page.waitForURL((u) => !u.search.includes("sandbox")), page.click("#sandbox")]);
  await ready(page);
  assert.equal(await page.evaluate(() => document.body.classList.contains("sandbox")), false);
  assert.match(await page.locator("#cash").innerText(), /\$37\.50M/);
  const back = JSON.parse(await stored(page, CAREER));
  assert.equal(back.lines.length, 0);
  assert.equal(back.cash, 37.5);
  assert.equal(back.owned.length, 4);
  // And the sandbox kept its line.
  await Promise.all([page.waitForURL(/\?sandbox/), page.click("#sandbox")]);
  await ready(page);
  assert.equal(JSON.parse(await stored(page, SANDBOX)).lines.length, 1);
  assert.deepEqual(errors, []);
  await page.close();
});

test("phone: the sandbox header is marked and fits", async () => {
  const { page, errors } = await open("?sandbox", {
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const badge = await page.evaluate(() => getComputedStyle(document.querySelector(".logo > div"), "::after").content);
  assert.match(badge, /Sandbox/);
  for (const id of ["#sandbox", "#sound", "#help", "#cash"]) {
    const b = await page.locator(id).boundingBox();
    assert.ok(b && b.x >= 0 && b.x + b.width <= 390, id + " on screen");
  }
  const header = await page.locator("header").boundingBox();
  const logo = await page.locator(".logo").boundingBox();
  assert.ok(logo.y + logo.height <= header.y + header.height, "badge inside the header");
  await shot(page, "sandbox-phone");
  assert.deepEqual(errors, []);
  await page.close();
});
