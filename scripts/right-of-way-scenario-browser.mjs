// Right of Way browser checks for the real networks (scenario.mjs), in headless
// Chromium against a local static server: CapMetro and VIA open from the guide
// and the address, start with their routes and money, save apart, and leave the
// career save exactly as it was. Screenshots print to the log with ROW_SHOTS_LOG=1.
//   ROW_URL=http://127.0.0.1:4187/right-of-way/ node --test scripts/right-of-way-scenario-browser.mjs
import test from "node:test";
import assert from "node:assert/strict";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const url = process.env.ROW_URL || "http://127.0.0.1:4187/right-of-way/";
const CAREER = "right-of-way.tx.1";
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
test.before(async () => (browser = await chromium.launch()));
test.after(() => browser?.close());

async function open(path, opts = {}) {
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
const shot = async (page, name) => {
  if (!process.env.ROW_SHOTS_LOG) return;
  const jpg = await page.screenshot({ type: "jpeg", quality: 55 });
  console.log("SHOT " + name + " " + jpg.toString("base64"));
};
const saved = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), key);

for (const [id, name, key] of [
  ["capmetro", "CapMetro · Austin", "right-of-way.capmetro.1"],
  ["via", "VIA · San Antonio", "right-of-way.via.1"],
])
  test(name + " starts from today's network and saves apart", async () => {
    const { page, errors } = await open("?real=" + id);
    assert.equal(await page.textContent("#where"), name);
    assert.match(await page.getAttribute("#real-go", "title"), /Back to my city/);
    await page.evaluate(() => dispatchEvent(new Event("pagehide")));
    const s = await saved(page, key);
    assert.equal(s.real, id);
    assert.ok(s.lines.length > 30, "routes " + s.lines.length);
    assert.ok(s.levy > 0);
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), CAREER), career);
    await shot(page, id);
    assert.deepEqual(errors, []);
    await page.close();
  });

test("the guide opens a real network and the header goes back", async () => {
  const { page, errors } = await open("");
  await page.click("#real-go");
  await page.click("#real-via");
  await page.waitForURL(/real=via/);
  await ready(page);
  assert.equal(await page.textContent("#where"), "VIA · San Antonio");
  await page.click("#real-go");
  await page.waitForURL((u) => !/real=/.test(u.href));
  await ready(page);
  assert.equal(await page.textContent("#where"), "Central Texas");
  assert.deepEqual(errors, []);
  await page.close();
});

test("phone view shows a real network without errors", async () => {
  const { page, errors } = await open("?real=via", {
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await shot(page, "via-phone");
  assert.deepEqual(errors, []);
  await page.close();
});
