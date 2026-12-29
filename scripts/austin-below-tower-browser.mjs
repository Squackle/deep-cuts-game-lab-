import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { LOT, coord } from "../austin-below/districts.mjs";
import { buildOnLot, connectTrack, newSandbox, platformFor, platformKey, railPath } from "../austin-below/sandbox.mjs";
import { operateTower } from "../austin-below/tower-ops.mjs";
import { eachUnit } from "../austin-below/units.mjs";

const origin = new URL(process.env.LAB_CATALOG_URL || "http://127.0.0.1:4173").origin;
const artifactDir = process.env.LAB_SMOKE_ARTIFACT_DIR;
const SAVE_KEY = "game-lab:austin-below:sandbox-v4";
let browser;

before(async () => {
  assert.ok(process.env.PLAYWRIGHT_MODULE, "Set PLAYWRIGHT_MODULE to the Playwright entry file");
  const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE));
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true });
  if (artifactDir) await mkdir(artifactDir, { recursive: true });
});
after(async () => { await browser?.close(); });

function build(state, id, what, option = null) {
  const result = buildOnLot(state, id, what, option);
  assert.equal(result.ok, true, `${id} ${what}: ${result.reason}`);
  if (what === "parcel") state.holdings[id].cleared = true;
}

// A standard tower with a mixed first floor, full floors above, two garage levels and a metro
// station whose B2 platform is on a line, so trains, riders and cars all show.
function busyTower() {
  const state = newSandbox();
  // Land and towers cost real Austin money now.
  state.cash = 999999;
  state.progress.metro = true;
  state.progress.portfolio = true;
  for (const id of ["seaholm", "congress"]) {
    build(state, id, "parcel");
    build(state, id, "entrance");
    build(state, id, "concourse", { depth: 1 });
    build(state, id, "concourse", { depth: 2 });
    build(state, id, "platform", { depth: 2, axis: "x" });
  }
  const a = platformKey("seaholm", 2);
  const b = platformKey("congress", 2);
  assert.equal(connectTrack(state, a, b, railPath([coord(LOT.seaholm)], coord(LOT.congress), platformFor(state, a).axis, platformFor(state, b).axis)).ok, true);
  build(state, "seaholm", "tower", "standard");
  build(state, "seaholm", "floor", null);
  build(state, "seaholm", "unit", { floor: 0, type: "retail", w: 2 });
  build(state, "seaholm", "unit", { floor: 0, type: "retail", w: 3 });
  build(state, "seaholm", "unit", { floor: 0, type: "offices", w: 4 });
  for (const kind of ["offices", "apartments", "hotel", "apartments", "offices"]) build(state, "seaholm", "floor", kind);
  for (const item of ["power", "water", "lift", "power", "water"]) build(state, "seaholm", item);
  build(state, "seaholm", "garage");
  build(state, "seaholm", "garage");
  // Skip the months of construction and lease-up.
  const tower = state.holdings.seaholm;
  Object.assign(tower, { ready: 0, built: tower.floors.length, work: 0, permitted: true });
  tower.operations.leads = { apartments: 9, offices: 9, retail: 9, hotel: 9, condos: 9, affordable: 9 };
  for (const { floor, unit, item } of eachUnit(state.holdings.seaholm)) if (!item.tenant) operateTower(state, "seaholm", "lease", { floor, unit });
  assert.ok(eachUnit(tower).filter(({ item }) => item.tenant).length >= 12);
  return JSON.stringify(state);
}

// A 1.0 save with one-use floors, a parking floor and a leased office floor.
function oneUseSave() {
  const state = newSandbox();
  state.version = 7;
  state.progress.lead = "seaholm";
  state.holdings.seaholm = { footprint: "compact", floors: ["parking", "offices", "apartments"], power: 3, water: 3, lift: 1, cleared: true,
    operations: { leases: [null, { type: "startup", mood: .7, months: 2, low: 0 }, null], manager: null, condition: 90,
      queue: 0, wait: 0, visitors: 0, elevator: 0, clock: 0, stars: 1, fails: 0 } };
  return JSON.stringify(state);
}

// Screenshots go to the artifact folder and, small, into the log, so they can be read from the job log too.
async function shot(page, name) {
  if (artifactDir) await page.screenshot({ path: join(artifactDir, `${name}.png`) });
  const jpeg = await page.screenshot({ type: "jpeg", quality: 55 });
  console.log(`SHOT ${name} ${jpeg.toString("base64")}`);
}

async function openTower(page, save) {
  // Seed the save from another page of the Lab: the game saves on its way out, over a seed.
  await page.goto(origin + "/");
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [SAVE_KEY, save]);
  await page.goto(origin + "/austin-below/?tower=seaholm");
  await page.locator("#tower-view").waitFor({ state: "visible" });
  await page.locator(".tower-target.unit").first().waitFor({ state: "attached" });
}

for (const [name, viewport, mobile] of [["phone", { width: 390, height: 844 }, true], ["desktop", { width: 1280, height: 800 }, false]]) {
  test(`${name}: tower floors hold mixed units people walk to, with a garage ramp and a metro station below`, { timeout: 90000 }, async () => {
    const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile });
    context.setDefaultTimeout(15000);
    try {
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await openTower(page, busyTower());
      await page.waitForTimeout(6000);
      await shot(page, `${name}-austin-tower`);

      const units = await page.locator(".tower-target.unit").count();
      assert.ok(units >= 12, `${units} unit targets`);
      const firstFloor = page.getByRole("button", { name: /^Floor 1, Kiosk/ });
      await firstFloor.click();
      await page.locator("#tower-panel h3").waitFor();
      assert.match(await page.locator("#tower-panel h3").textContent(), /floor 1/);

      const roof = page.getByRole("button", { name: "Roof, add floor" });
      if (!(await roof.isVisible())) {
        const box = await page.locator("#tower-stage").boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.wheel(0, -1500);
        await page.waitForTimeout(300);
      }
      await roof.click();
      await page.getByRole("button", { name: "Add an empty floor" }).waitFor();
      await page.getByRole("button", { name: "Dig a garage level" }).waitFor();

      // Drag up to look down into the garage and the station.
      const stage = await page.locator("#tower-stage").boundingBox();
      const x = stage.x + stage.width * .5;
      const y = stage.y + stage.height * .7;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y - 120, { steps: 6 });
      await page.mouse.move(x, y - 260, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(2500);
      await shot(page, `${name}-austin-tower-below`);
      assert.ok(await page.getByRole("button", { name: "Garage level P2" }).isVisible(), "the second garage level scrolls into view");
      await page.getByRole("button", { name: "Garage level P1" }).click();
      assert.match(await page.locator("#tower-panel h3").textContent(), /Garage/);

      const fps = await page.evaluate(() => new Promise(resolve => {
        let frames = 0;
        const start = performance.now();
        const count = () => {
          frames++;
          if (performance.now() - start < 2000) requestAnimationFrame(count);
          else resolve(frames / ((performance.now() - start) / 1000));
        };
        requestAnimationFrame(count);
      }));
      console.log(`${name} tower view: ${fps.toFixed(1)} fps headless`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(errors, []);
    } finally {
      await context.close();
    }
  });
}

test("phone: a 1.0 save's one-use floors open as rows of units and its parking floor as a garage", { timeout: 60000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  context.setDefaultTimeout(15000);
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await openTower(page, oneUseSave());
    await page.waitForTimeout(3000);
    await shot(page, "phone-austin-tower-old-save");
    assert.equal(await page.getByRole("button", { name: /^Floor 1, .*Startup/ }).count(), 2, "the office floor's tenant moves into both its units");
    assert.equal(await page.getByRole("button", { name: "Garage level P1" }).count(), 1);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
});
