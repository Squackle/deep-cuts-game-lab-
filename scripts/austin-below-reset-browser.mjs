import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";

const origin = new URL(process.env.LAB_CATALOG_URL || "http://127.0.0.1:4173").origin;
const artifactDir = process.env.LAB_SMOKE_ARTIFACT_DIR;
const own = ["sandbox-v4", "sandbox-v3", "scenario-v1", "campaign", "awards", "sound", "alpha"].map(key => "game-lab:austin-below:" + key);
const others = { "game-lab:right-of-way:saves": "[1]", "deepcuts:stats:v1:arcane-cipher": "{}" };
let browser;
before(async () => {
  assert.ok(process.env.PLAYWRIGHT_MODULE, "Set PLAYWRIGHT_MODULE to the Playwright entry file");
  const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE));
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true });
  if (artifactDir) await mkdir(artifactDir, { recursive: true });
});
after(async () => { await browser?.close(); });

test("phone: menu reset clears only Austin Below storage after a confirm", { timeout: 60000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  context.setDefaultTimeout(10000);
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(origin + "/austin-below/");
    await page.evaluate(([own, others]) => {
      for (const key of own) localStorage.setItem(key, key.endsWith("campaign") ? '{"congress":3}' : key.endsWith("awards") ? '["first"]' : key.endsWith("sound") ? "off" : "{}");
      for (const [key, value] of Object.entries(others)) localStorage.setItem(key, value);
    }, [own, others]);
    await page.reload();
    const button = name => page.getByRole("button", { name, exact: true });
    await button("Menu").click();
    await page.getByText("3/30").waitFor();
    if (artifactDir) await page.screenshot({ path: join(artifactDir, "phone-austin-reset-menu.png") });

    await button("Reset").click();
    await page.getByRole("heading", { name: "Reset local save?" }).waitFor();
    await button("Keep").click();
    await page.getByText("3/30").waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem("game-lab:austin-below:campaign")), '{"congress":3}', "Keep changes nothing");

    await button("Reset").click();
    if (artifactDir) await page.screenshot({ path: join(artifactDir, "phone-austin-reset-confirm.png") });
    await Promise.all([page.waitForEvent("load"), page.getByRole("dialog").getByRole("button", { name: "Reset", exact: true }).click()]);
    await page.getByText("Choose a parcel for your first tower.").waitFor();
    assert.equal(await page.locator("#debt").textContent(), "$0k");
    // The bank offers five loan sizes; with nothing owned yet, none can be taken.
    await page.locator("#loan").click();
    await page.locator("#finance-dialog .loan").first().waitFor();
    assert.equal(await page.locator("#finance-dialog .loan").count(), 5);
    assert.equal(await page.locator("#finance-dialog .loan.unavailable").count(), 5);
    await page.locator("#finance-dialog .loan").first().click();
    assert.match(await page.locator("#finance-note").textContent(), /own/);
    if (artifactDir) await page.screenshot({ path: join(artifactDir, "phone-austin-loans.png") });
    await page.getByRole("button", { name: "Close finances" }).click();
    const left = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(key => [key, localStorage.getItem(key)])));
    for (const key of own) {
      if (key.endsWith("sandbox-v4") && left[key]) assert.equal(JSON.parse(left[key]).month, 1, "only a fresh sandbox may be saved again");
      else assert.equal(left[key], undefined, key + " cleared");
    }
    for (const [key, value] of Object.entries(others)) assert.equal(left[key], value, key + " kept");
    await button("Menu").click();
    await page.getByText("0/30").waitFor();
    assert.equal(await button("Sound").getAttribute("aria-pressed"), "true");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
