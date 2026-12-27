// Right of Way browser checks for save slots and automatic backups, in
// headless Chromium against a local static server: the header button, saving
// an older city into slot 1 without changing it, loading another slot (the
// game before it kept as a backup), the crash check offering backups before
// the save is read, a full store, and the phone header. Screenshots go to
// ROW_SHOTS when set (ROW_SHOTS_LOG=1 also prints them).
//   ROW_URL=http://127.0.0.1:4186/right-of-way/ node --test scripts/right-of-way-saves-browser.mjs
// PLAYWRIGHT_MODULE points at playwright-core's index.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { backup, blobKey, bootKey, indexKey } from "../right-of-way/saves.mjs";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const url = process.env.ROW_URL || "http://127.0.0.1:4186/right-of-way/";
const CAREER = "right-of-way.tx.1";

// An older city save (no ids, no aged buildings) that must keep loading.
const city = (month, cash = 37.5) =>
  JSON.stringify({
    cash,
    owned: ["-1,-1", "0,-1", "-1,0", "0,0"],
    lines: [],
    sites: [],
    drawings: [],
    month,
    bonus: false,
    coached: true,
    stations: [],
  });

let browser;
test.before(async () => (browser = await chromium.launch()));
test.after(() => browser?.close());

// Seeds storage once per page (not on reloads), then opens the game.
async function open(seed, opts = {}, wait = true) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, ...opts });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  await page.addInitScript((items) => {
    if (!sessionStorage.getItem("seeded")) {
      for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
      sessionStorage.setItem("seeded", "1");
    }
  }, seed);
  await page.goto(url + "?play");
  if (wait) await ready(page);
  return { page, errors };
}
const ready = (page) =>
  page.waitForFunction(() => /\d/.test(document.querySelector("#rides")?.textContent || ""), null, {
    timeout: 180000,
  });
const stored = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const index = async (page) => JSON.parse((await stored(page, indexKey)) || "{}");
const shot = async (page, name) => {
  if (!process.env.ROW_SHOTS) return;
  mkdirSync(process.env.ROW_SHOTS, { recursive: true });
  await page.screenshot({ path: process.env.ROW_SHOTS + "/" + name + ".png" });
  if (process.env.ROW_SHOTS_LOG) {
    const jpg = await page.screenshot({ type: "jpeg", quality: 55 });
    console.log("SHOT " + name + " " + jpg.toString("base64"));
  }
};

test("computer: save into a slot, load another, and the game before is backed up", async () => {
  const { page, errors } = await open({ [CAREER]: city(7) });
  await page.click("#saves-go");
  const rows = page.locator("#saves .save-row");
  assert.equal(await rows.count(), 3, "three empty slots");
  await shot(page, "saves-empty");
  await page.click('#saves [data-act="save"][data-id="s1"]');
  await page.waitForFunction(() => document.querySelector("#saves .save-row .meta b"));
  const slot = (await index(page)).city.slots[0];
  assert.ok(slot.month >= 7 && slot.month < 40, "slot 1 holds the city: " + slot.month);
  assert.equal(JSON.parse(await stored(page, CAREER)).month >= 7, true, "the old save still loads");
  assert.ok((await stored(page, blobKey("city", "s1"))).startsWith("z."), "slot is deflated");

  // A second slot from another game, then load it.
  await page.evaluate(async (json) => {
    const m = await import(new URL("saves.mjs", location.href).href);
    await m.saveSlot(localStorage, "city", 2, json);
  }, city(30, 999));
  await page.click('#saves [data-act="close"]');
  await page.click("#saves-go");
  await shot(page, "saves-two");
  await Promise.all([
    page.waitForEvent("load"),
    page.click('#saves [data-act="load"][data-id="s2"]'),
  ]);
  await ready(page);
  const live = JSON.parse(await stored(page, CAREER));
  assert.ok(live.month >= 30, "slot 2 loaded: month " + live.month);
  const backups = (await index(page)).city.backups;
  assert.equal(backups[0].why, "load");
  assert.ok(backups[0].month < 30, "the game before the load is a backup");
  assert.deepEqual(errors, []);
  await page.close();
});

test("computer: after a crash the backups come up before the save is read", async () => {
  // Built in node the same way the page builds them.
  const fake = new Map();
  const store = {
    getItem: (k) => (fake.has(k) ? fake.get(k) : null),
    setItem: (k, v) => fake.set(k, v),
    removeItem: (k) => fake.delete(k),
  };
  await backup(store, "city", city(12, 444), "edit", Date.now() - 120000);
  const seed = Object.fromEntries(fake);
  seed[CAREER] = city(50);
  // The last visit never hid the page: it crashed.
  seed[bootKey] = CAREER;
  const { page, errors } = await open(seed, {}, false);
  await page.waitForSelector("#saves[open] .saves-lead");
  assert.equal(await page.locator("#rides").textContent(), "—", "game not started yet");
  await shot(page, "saves-crash");
  await page.click('#saves [data-act="load"][data-id^="b"]');
  await ready(page);
  const live = JSON.parse(await stored(page, CAREER));
  assert.ok(live.month >= 12 && live.month < 50, "rolled back: month " + live.month);
  assert.equal(await stored(page, bootKey), CAREER, "marked open again");
  assert.deepEqual(errors, []);
  await page.close();
});

test("computer: keep going after a crash, and a pre-edit copy is folded in", async () => {
  const seed = {
    [CAREER]: city(9),
    [bootKey]: CAREER,
    "right-of-way.before.city": city(8),
  };
  const { page, errors } = await open(seed, {}, false);
  await page.waitForSelector("#saves[open] .saves-lead");
  assert.match(await page.locator("#saves").textContent(), /before an edit/);
  await page.click(".saves-go");
  await ready(page);
  assert.ok(JSON.parse(await stored(page, CAREER)).month >= 9, "kept the save");
  assert.equal(await stored(page, "right-of-way.before.city"), null);
  assert.deepEqual(errors, []);
  await page.close();
});

test("computer: a store full of other things still saves: the city comes as a file", async () => {
  const { page, errors } = await open({ [CAREER]: city(3) });
  // Fill what is left of storage.
  await page.evaluate(() => {
    let i = 0;
    for (let size = 1 << 20; size >= 1; size >>= 1)
      for (;;)
        try {
          localStorage.setItem("filler." + i++, "x".repeat(size));
        } catch {
          break;
        }
  });
  await page.click("#saves-go");
  // Logan, Dec 24 2026: "You have to be able to save the city no matter
  // what." With no room anywhere it comes as a file.
  const [file] = await Promise.all([page.waitForEvent("download"), page.click('#saves [data-act="save"][data-id="s3"]')]);
  assert.match(file.suggestedFilename(), /right-of-way-slot-3\.json/);
  await page.waitForFunction(() => /saved as a file/.test(document.querySelector("#notice")?.textContent || ""));
  assert.deepEqual(errors, []);
  await page.close();
});

test("computer: storage full of other long games still saves to a slot", async () => {
  const { page, errors } = await open({ [CAREER]: city(3) });
  // Other games' saves fill storage, as on Logan's phone (iOS gives ~5 MB).
  // Filled to the last byte: big saves first, then smaller ones.
  await page.evaluate(() => {
    const game = (n) => JSON.stringify({ month: 2200, lines: Array.from({ length: n }, (_, i) => ({ id: i, route: "Line " + i, points: [[i, i], [i * 2, i * 3]] })) });
    let i = 0;
    for (let n = 4000; n >= 1; n >>= 1) {
      const v = game(n);
      for (;;)
        try {
          localStorage.setItem("right-of-way.area.game" + i++, v);
        } catch {
          break;
        }
    }
  });
  await page.click("#saves-go");
  await page.click('#saves [data-act="save"][data-id="s1"]');
  await page.waitForFunction(() => /Saved to slot 1/.test(document.querySelector("#notice")?.textContent || ""), null, { timeout: 60000 });
  // The other games are still there, deflated.
  assert.match(await stored(page, "right-of-way.area.game0"), /^z\./);
  assert.deepEqual(errors, []);
  await page.close();
});

test("phone: the saves button fits in the header and the panel opens", async () => {
  const { page, errors } = await open(
    { [CAREER]: city(4) },
    { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  );
  for (const id of ["#saves-go", "#daily-go", "#sandbox", "#sound", "#help", "#cash"]) {
    const b = await page.locator(id).boundingBox();
    assert.ok(b && b.x >= 0 && b.x + b.width <= 390, id + " on screen");
  }
  const header = await page.locator("header").boundingBox();
  const logo = await page.locator(".logo").boundingBox();
  assert.ok(logo.y + logo.height <= header.y + header.height, "name inside the header");
  await page.tap("#saves-go");
  const panel = await page.locator("#saves").boundingBox();
  assert.ok(panel.x >= 0 && panel.x + panel.width <= 390, "panel on screen");
  await shot(page, "saves-phone");
  assert.deepEqual(errors, []);
  await page.close();
});

test("phone: each auto backup has its own delete", async () => {
  const fake = new Map();
  const mem = {
    getItem: (k) => (fake.has(k) ? fake.get(k) : null),
    setItem: (k, v) => fake.set(k, String(v)),
    removeItem: (k) => fake.delete(k),
  };
  await backup(mem, "city", city(2), "auto", Date.now() - 600000);
  await backup(mem, "city", city(3), "auto", Date.now() - 300000);
  const { page, errors } = await open(
    { [CAREER]: city(4), ...Object.fromEntries(fake) },
    { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  );
  await page.tap("#saves-go");
  const bins = page.locator('#saves [data-act="delete"]');
  const n = await bins.count(),
    had = (await index(page)).city.backups.length;
  assert.ok(n >= 2 && n === had, "one per backup (slots are empty): " + n);
  await shot(page, "saves-backup-delete");
  await bins.first().tap();
  await page.waitForFunction((n) => document.querySelectorAll('#saves [data-act="delete"]').length === n - 1, n);
  assert.equal((await index(page)).city.backups.length, had - 1);
  assert.deepEqual(errors, []);
  await page.close();
});
