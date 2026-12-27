import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";

const origin = new URL(process.env.LAB_CATALOG_URL || "http://127.0.0.1:4173").origin;
const artifactDir = process.env.LAB_SMOKE_ARTIFACT_DIR;
const games = new Map([
  ["Hive Run", "/hive-run/"],
  ["Stackbreaker", "/stackbreaker/"],
  ["Mana Heist", "/mana-heist/"],
  ["GRAFTBOUND", "/graftbound/"],
  ["ARCHEMANCY", "/archemancy/"],
  ["Mana Legends", "/mana-legends/"],
  ["Right of Way", "/right-of-way/"],
  ["Austin Below", "/austin-below/"],
]);
let browser;
before(async () => {
  assert.ok(process.env.PLAYWRIGHT_MODULE, "Set PLAYWRIGHT_MODULE to the Playwright entry file");
  const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE));
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true });
  if (artifactDir) await mkdir(artifactDir, { recursive: true });
});
after(async () => { await browser?.close(); });

for (const [name, width, height, mobile] of [
  ["desktop", 1280, 800, false],
  ["mobile", 390, 844, true],
  ["short-phone", 360, 540, true],
]) {
  test(name + " catalog renders eight covers and plays Mana Legends and Austin Below", { timeout: 85000 }, async () => {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, reducedMotion: "reduce" });
    context.setDefaultTimeout(10000);
    try {
      await context.addInitScript(() => {
        Object.defineProperty(Crypto.prototype, "getRandomValues", { value(array) { array.fill(10); return array; } });
      });
      await context.route(origin + "/api/lab-presence**", route => route.fulfill({ json: { online: 0, ok: true } }));
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      for (const [path, catalog] of [["/", "root"], ["/lab/", "legacy"]]) {
        const response = await page.goto(origin + path, { waitUntil: "load" });
        assert.equal(response?.status(), 200, path);
        assert.equal(await page.title(), "Game Lab | Deep Cuts EDH");
        const grid = page.getByRole("navigation", { name: "Playtest games" });
        assert.equal(await grid.getByRole("link").count(), games.size);
        for (const [game, route] of games) {
          const tile = grid.getByRole("link", { name: "Playtest " + game, exact: true });
          assert.equal(await tile.getAttribute("href"), route);
          assert.ok(await tile.isVisible(), game + " tile visible");
        }
        await page.waitForFunction(count => {
          const covers = Array.from(document.querySelectorAll(".game-cover"));
          return covers.length === count && covers.every(cover => cover.complete && cover.naturalWidth > 0 && cover.alt);
        }, games.size);
        const bounds = await page.evaluate(() => ({
          width: document.documentElement.scrollWidth,
          tileBottom: document.querySelector(".game-austin").getBoundingClientRect().bottom,
          footerTop: document.querySelector(".lab-footer").getBoundingClientRect().top,
        }));
        assert.ok(bounds.width <= width, "No catalog horizontal overflow");
        assert.ok(bounds.tileBottom <= bounds.footerTop, "Last tile stays above the footer");
        if (height >= 800) assert.ok(bounds.tileBottom <= height, "The full menu fits within this viewport");
        if (artifactDir) await page.screenshot({ path: join(artifactDir, name + "-catalog-" + catalog + ".png"), fullPage: true });
        await page.keyboard.press("Tab");
        assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), "Skip to games");
        await grid.getByRole("link", { name: "Playtest Mana Legends", exact: true }).click();
        await page.waitForURL(origin + "/mana-legends/");
        await page.getByRole("heading", { name: "Mana Legends", exact: true }).waitFor();
        assert.equal(await page.title(), "Mana Legends · Deep Cuts Game Lab");
      }
      await page.getByRole("button", { name: "Start the run" }).click();
      if (mobile) {
        // Mana Legends plays upright on phones: the field runs top to bottom, with no turn-sideways screen.
        assert.equal(await page.locator("#rotate-gate").count(), 0);
        if (artifactDir) await page.screenshot({ path: join(artifactDir, name + "-mana-legends-upright.png") });
      }
      await page.getByRole("button", { name: /^Buy / }).first().click();
      await page.getByRole("button", { name: /^Bench / }).first().click();
      await page.getByRole("button", { name: "Place on front, column 1" }).click();
      await page.getByRole("button", { name: "Fight", exact: true }).click();
      // The fight plays out on the field; the result card follows (there is no on-screen combat log).
      await page.getByText("MVP", { exact: true }).waitFor({ timeout: 60000 });
      await page.getByRole("button", { name: "Next round" }).click();
      await page.getByText("Round 2", { exact: true }).waitFor();
      if (artifactDir) await page.screenshot({ path: join(artifactDir, name + "-mana-legends-round-2.png") });
      await page.getByRole("button", { name: "Settings", exact: true }).click();
      assert.equal(await page.getByRole("checkbox", { name: "Sound effects" }).isChecked(), true, "New players start with sound on (2.14.0)");
      await page.getByRole("button", { name: "Close", exact: true }).click();
      await page.goto(origin + "/");
      await page.getByRole("link", { name: "Playtest Austin Below", exact: true }).click();
      await page.waitForURL(origin + "/austin-below/");
      assert.equal(await page.title(), "Austin Below · Game Lab");
      const tools = page.getByRole("navigation", { name: "Map construction tools" });
      const seaholm = page.getByRole("button", { name: "Select Seaholm" });
      const congress = page.getByRole("button", { name: "Select Congress" });
      await tools.getByRole("button", { name: /Station/ }).click();
      await seaholm.click();
      await congress.click();
      await page.getByRole("button", { name: /Vendor floor/ }).click();
      await tools.getByRole("button", { name: /Tunnel/ }).click();
      if (mobile) {
        await seaholm.tap();
        await congress.tap();
      } else {
        await seaholm.dragTo(congress);
      }
      await page.getByText("Mint Line is open.", { exact: false }).waitFor();
      await page.getByRole("button", { name: "Triple speed" }).click();
      await page.getByText("Complete", { exact: true }).waitFor({ timeout: 21000 });
      assert.ok(Number(await page.locator("#trips").textContent()) >= 40);
      assert.ok(Number.parseInt(await page.locator("#vendor-count").textContent(), 10) >= 12);
      await page.getByRole("button", { name: "Surface", exact: true }).click();
      await page.getByRole("button", { name: "Cutaway", exact: true }).click();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (artifactDir) await page.screenshot({ path: join(artifactDir, name + "-austin-below.png"), fullPage: true });
      await page.reload();
      await page.getByText("Complete", { exact: true }).waitFor();
      assert.deepEqual(errors, [], "Catalog and game boot without runtime errors");
    } finally {
      await context.close();
    }
  });
}
