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
  ["Fix the Bus", "/fix-the-bus/"],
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
  test(name + " catalog renders nine covers and plays Mana Legends and Austin Below", { timeout: 110000 }, async () => {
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
          tileBottom: Math.max(...[...document.querySelectorAll(".game-card")].map(tile => tile.getBoundingClientRect().bottom)),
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
      const button = name => page.getByRole("button", { name, exact: true });
      // The main menu comes first; a city's game opens at ?city=<id>.
      await button("Play Austin").click();
      await page.waitForURL(origin + "/austin-below/?city=austin");
      await page.getByText("1.0", { exact: true }).waitFor();
      assert.equal(await page.locator("#debt").textContent(), "$0k", "a new company starts on investors' cash");
      // A block is several parcels; this buys every one still for sale.
      const buyBlock = () => page.getByRole("button", { name: /^Buy (all \d+ parcels|the block)$/ });
      await button("Fit map").click();
      const city = page.locator("#city");
      // The map is real downtown Austin, so lots are found by name and reached with the keyboard cursor.
      const places = await page.evaluate(async () => {
        const { LOT, PARCELS } = await import("/austin-below/districts.mjs");
        const seaholm = LOT.seaholm;
        // Far enough east that riding beats walking (a metro hop of 3 blocks never does).
        const east = PARCELS.filter(lot => lot.y === seaholm.y && lot.x >= seaholm.x + 5 && lot.x <= seaholm.x + 7 && !lot.featured)
          .sort((a, b) => a.cost + (a.existing?.removal ?? 0) - b.cost - (b.existing?.removal ?? 0))[0];
        const at = lot => ({ x: lot.x, y: lot.y, name: lot.name, standing: Boolean(lot.existing) });
        return { seaholm: at(seaholm), west: at(LOT["ut-west"]), congress: at(LOT.congress), east: at(east) };
      });
      let cursor = { x: places.congress.x, y: places.congress.y };
      const pick = async ({ x, y }) => {
        await city.focus();
        while (cursor.x !== x) {
          await page.keyboard.press(cursor.x < x ? "ArrowRight" : "ArrowLeft");
          cursor.x += Math.sign(x - cursor.x);
        }
        while (cursor.y !== y) {
          await page.keyboard.press(cursor.y < y ? "ArrowDown" : "ArrowUp");
          cursor.y += Math.sign(y - cursor.y);
        }
        await page.keyboard.press("Enter");
      };
      const between = { x: Math.round((places.seaholm.x + places.east.x) / 2), y: places.seaholm.y };

      // Arrow keys follow the turned view, so turn back before steering the cursor by map direction.
      await button("Rotate right").click();
      await button("Rotate left").click();
      await pick(places.west);
      await buyBlock().waitFor();
      await button("Close selected parcel").click();
      await button("Fit map").click();
      await button("Zoom in").click();
      await button("Zoom out").click();
      await button("Fit map").click();

      await button("Stations").click();
      await page.getByText(/Metro permit · 0\/2★/).waitFor();
      await pick(places.seaholm);
      await buyBlock().click();
      await button("Compact tower · up to 12 floors").click();
      await page.getByRole("heading", { name: "Seaholm Tower", exact: true }).waitFor();

      await button("Add a floor of apartments").click();
      await button("Close tower panel").click();
      await button("Floor 1, under construction").click();
      await page.getByText(/Under construction · opens month/).waitFor();
      await button("Close tower panel").click();
      // Months of permits, building and lease-up pass outside the browser: the saved company's
      // Seaholm floors are finished and a tenant waits for each kind of floor.
      const skipMonths = async () => {
        await page.goto(origin + "/");
        await page.evaluate(() => {
          const key = "game-lab:austin-below:sandbox-v4";
          const save = JSON.parse(localStorage.getItem(key));
          const tower = save.holdings.seaholm;
          Object.assign(tower, { ready: 0, built: tower.floors.length, work: 0, permitted: true });
          tower.operations.leads = { apartments: 9, offices: 9, retail: 9, hotel: 9, condos: 9, affordable: 9 };
          save.cash = Math.max(save.cash, 2000000);
          localStorage.setItem(key, JSON.stringify(save));
        });
        await page.goto(origin + "/austin-below/?city=austin");
        await button("Fit map").click();
        cursor = { x: places.congress.x, y: places.congress.y };
        await pick(places.seaholm);
        await button("Open Seaholm tower").click();
        await page.getByRole("heading", { name: "Seaholm Tower", exact: true }).waitFor();
      };
      await skipMonths();
      await page.getByRole("button", { name: "Floor 1, Big flat, vacant", exact: true }).first().click();
      await page.getByRole("button", { name: /^Lease to / }).first().click();
      await page.getByText(/signed for floor 1$/).waitFor();
      await button("Roof, add floor").click();
      await button("Add a floor of offices").click();
      await button("Building manager").click();
      await button("Hire building manager").click();
      await button("Maintenance budget $800k").click();

      await button("Build floor").click();
      await button("Add a floor of retail").click();
      // A 2★ tower has ten floors: the roof orders five at a tap, then what is left up to its 12.
      await button("Floors per tap: 1").click();
      await button("Add 5 floors of offices").click();
      await button("Add 4 floors of apartments").click();
      await button("Tower utilities").click();
      await button("Add power").click();
      await button("Add water").click();
      await button("Add elevator").click();
      await button("Close tower panel").click();
      await skipMonths();
      await button("Tower rating").click();
      await page.getByRole("heading", { name: /★/ }).waitFor();
      await button("Fastest speed").click();
      await page.getByText("Metro permit earned. Build a station from the city map.", { exact: true }).waitFor({ timeout: 60000 });
      await button("Triple speed").click();
      await button("Close tower panel").click();
      if (artifactDir) await page.screenshot({ path: join(artifactDir, name + "-austin-tower.png") });
      await button("Back to city map").click();
      // The cash screen lists what you own, each with refinance and sell.
      await page.locator("#loan").click();
      await page.getByRole("button", { name: /^Sell Seaholm for \$/ }).waitFor();
      await page.getByRole("button", { name: /^Refinance Seaholm/ }).waitFor();
      await page.getByRole("button", { name: "Close finances" }).click();

      await pick(places.seaholm);
      await button("Open Seaholm tower").click();
      await page.getByRole("heading", { name: "Seaholm Tower", exact: true }).waitFor();
      await button("Tower metro access").click();
      await button("Open station tools at this tower").click();
      await button("Build street entrance").click();
      await pick(places.east);
      await buyBlock().click();
      if (places.east.standing) await button("Demolish existing building").click();
      await button("Build street entrance").click();
      await button("Basement 1").click();
      for (const place of [places.seaholm, places.east]) {
        await pick(place);
        await button("Build B1 concourse").click();
        await button("Build east–west platform").click();
      }
      await button("Draw tunnels").click();
      await pick(places.seaholm);
      await pick(between);
      await pick(places.east);
      await button("Mint Line, basement 1, 2 stations").waitFor();
      await page.waitForFunction(() => Number(document.querySelector("#trips").textContent) > 0, {}, { timeout: 22000 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      if (artifactDir) await page.screenshot({ path: join(artifactDir, name + "-austin-below.png") });
      await page.reload();
      await button("Mint Line, basement 1, 2 stations").waitFor();
      await button("Fit map").click();
      cursor = { x: places.congress.x, y: places.congress.y };
      await pick(places.seaholm);
      await button("Open Seaholm tower").click();
      await button("Building manager").click();
      await button("Dismiss manager").waitFor();
      await button("Menu").click();
      await button("Cities").waitFor();
      const legacy = page.getByRole("link", { name: "Play Alpha 0.1" });
      await legacy.click();
      await page.getByRole("heading", { name: "Opening day", exact: true }).waitFor();
      assert.deepEqual(errors, [], "Catalog and game boot without runtime errors");
    } finally {
      await context.close();
    }
  });
}
