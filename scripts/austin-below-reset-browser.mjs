import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";

const origin = new URL(process.env.LAB_CATALOG_URL || "http://127.0.0.1:4173").origin;
const artifactDir = process.env.LAB_SMOKE_ARTIFACT_DIR;
// Every key Austin Below has kept, old ones included: Reset clears whatever starts with the prefix.
const own = ["sandbox-v4", "sandbox-v3", "scenario-v1", "campaign", "awards", "sound", "alpha", "settings", "city", "houston:sandbox-v4"].map(key => "game-lab:austin-below:" + key);
const seed = key => key.endsWith(":sandbox-v4") ? JSON.stringify({ version: 10, month: 7, cash: 250000, debt: 0, holdings: {} }) :
  key.endsWith("campaign") ? '{"congress":3}' : key.endsWith("awards") ? '["first-lease"]' : key.endsWith("sound") ? "off" :
  key.endsWith("settings") ? '{"equity":400000}' : key.endsWith("city") ? "austin" : "{}";
const others = { "game-lab:right-of-way:saves": "[1]", "deepcuts:stats:v1:arcane-cipher": "{}" };
let browser;
before(async () => {
  assert.ok(process.env.PLAYWRIGHT_MODULE, "Set PLAYWRIGHT_MODULE to the Playwright entry file");
  const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE));
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true });
  if (artifactDir) await mkdir(artifactDir, { recursive: true });
});
after(async () => { await browser?.close(); });

test("phone: main menu, a city that fails to load, and settings reset that clears only Austin Below storage", { timeout: 60000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  context.setDefaultTimeout(10000);
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(origin + "/austin-below/");
    await page.evaluate(([own, others, seeds]) => {
      own.forEach((key, i) => localStorage.setItem(key, seeds[i]));
      for (const [key, value] of Object.entries(others)) localStorage.setItem(key, value);
    }, [own, others, own.map(seed)]);
    await page.reload();
    const button = name => page.getByRole("button", { name, exact: true });
    // The last city's save, on the Continue button and on its card.
    await page.getByRole("button", { name: /^Continue Austin, month 7, 0 towers/ }).first().waitFor();
    await page.getByRole("button", { name: /^Continue Houston, month 7/ }).waitFor();
    await button("Play Dallas").waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (artifactDir) await page.screenshot({ path: join(artifactDir, "phone-austin-menu.png") });

    // Replacing a save takes two taps.
    await button("New Houston game").click();
    await button("Tap again to replace your Houston save").waitFor();

    // A city whose map does not load sends you back to the menu with a note.
    await page.route("**/maps/dallas.mjs", route => route.abort());
    await button("Play Dallas").click();
    await page.getByText("Dallas didn't load").waitFor();
    assert.equal(new URL(page.url()).search, "", "the menu's own address");
    await page.unroute("**/maps/dallas.mjs");

    await button("Settings").click();
    assert.equal(await button("$400M").getAttribute("aria-pressed"), "true", "new-game settings are kept");
    await button("Reset").click();
    await page.getByRole("heading", { name: "Reset local save?" }).waitFor();
    await button("Keep").click();
    await button("Sound").waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem("game-lab:austin-below:campaign")), '{"congress":3}', "Keep changes nothing");

    await button("Reset").click();
    if (artifactDir) await page.screenshot({ path: join(artifactDir, "phone-austin-reset-confirm.png") });
    await Promise.all([page.waitForEvent("load"), page.getByRole("dialog").getByRole("button", { name: "Reset", exact: true }).click()]);
    await button("Play Austin").waitFor();
    const left = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(key => [key, localStorage.getItem(key)])));
    for (const key of own) assert.equal(left[key], undefined, key + " cleared");
    for (const [key, value] of Object.entries(others)) assert.equal(left[key], value, key + " kept");

    await button("Play Austin").click();
    // The page says the game is ready once its modules have loaded (boot.mjs).
    await page.waitForFunction(() => document.body.dataset.view === "game" && !("loading" in document.body.dataset));
    await page.getByText("Choose a parcel for your first tower.").waitFor();
    assert.equal(new URL(page.url()).search, "?city=austin");
    assert.equal(await page.locator("#debt").textContent(), "$0k");
    // Five loan sizes and a partner; with nothing owned yet, none can be taken.
    await page.locator("#loan").click();
    await page.locator("#finance-dialog .loan").first().waitFor();
    assert.equal(await page.locator("#finance-dialog .loan").count(), 6);
    assert.equal(await page.locator("#finance-dialog .loan.unavailable").count(), 6);
    await page.locator("#finance-dialog .loan").first().click();
    assert.match(await page.locator("#finance-note").textContent(), /own/);
    if (artifactDir) await page.screenshot({ path: join(artifactDir, "phone-austin-loans.png") });
    await page.getByRole("button", { name: "Close finances" }).click();
    await button("Menu").click();
    await page.getByText("0/12").waitFor();
    assert.equal(await button("Sound").getAttribute("aria-pressed"), "true");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    // Back to the main menu: Austin now continues from its fresh save.
    await button("Cities").click();
    await page.getByRole("button", { name: /^Continue Austin, month 1/ }).first().waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
