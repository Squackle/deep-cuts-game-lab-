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
  test(name + " catalog renders six covers and opens Mana Legends", { timeout: 45000 }, async () => {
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
          tileBottom: document.querySelector(".game-legends").getBoundingClientRect().bottom,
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
        // Mana Legends is landscape-only on phones: upright shows the turn-sideways screen until the phone turns.
        const gate = page.locator("#rotate-gate");
        console.log("DIAG", name, JSON.stringify(await page.evaluate(() => ({ iw: innerWidth, ih: innerHeight, sw: screen.width, sh: screen.height, ot: screen.orientation && screen.orientation.type, coarse: matchMedia("(pointer: coarse)").matches, portrait: matchMedia("(orientation: portrait)").matches, cw: document.documentElement.clientWidth, ch: document.documentElement.clientHeight, scw: document.documentElement.scrollWidth, gate: document.querySelector("#rotate-gate").hidden }))));
        await gate.waitFor({ state: "visible" });
        if (artifactDir) await page.screenshot({ path: join(artifactDir, name + "-mana-legends-upright.png") });
        await page.setViewportSize({ width: height, height: width });
        await gate.waitFor({ state: "hidden" });
      }
      await page.getByRole("button", { name: /^Buy / }).first().click();
      await page.getByRole("button", { name: /^Bench / }).first().click();
      await page.getByRole("button", { name: "Place on front, column 1" }).click();
      await page.getByRole("button", { name: "Fight", exact: true }).click();
      await page.getByRole("list", { name: "Combat log" }).getByText(/deals \d+ damage/).first().waitFor();
      await page.getByRole("button", { name: "Next round" }).click();
      await page.getByText("Round 2", { exact: true }).waitFor();
      if (artifactDir) await page.screenshot({ path: join(artifactDir, name + "-mana-legends-round-2.png") });
      await page.getByRole("button", { name: "Settings", exact: true }).click();
      assert.equal(await page.getByRole("checkbox", { name: "Sound effects" }).isChecked(), false);
      await page.getByRole("button", { name: "Close", exact: true }).click();
      assert.deepEqual(errors, [], "Catalog and game boot without runtime errors");
    } finally {
      await context.close();
    }
  });
}
