// Right of Way browser checks for the Stations tab and vehicles that follow
// riders, in headless Chromium against a local static server: the table on a
// computer, cards on a phone, opening a station from the list and the map,
// the Vehicles row in Lines, and lines changing their vehicles as months pass.
// Screenshots go to ROW_SHOTS when set (ROW_SHOTS_LOG=1 also prints them).
//   ROW_URL=http://127.0.0.1:4183/right-of-way/ node --test scripts/right-of-way-stations-browser.mjs
// PLAYWRIGHT_MODULE points at playwright-core's index.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const url = process.env.ROW_URL || "http://127.0.0.1:4183/right-of-way/";
const root = new URL("../right-of-way/", import.meta.url);
const { streets } = await import(new URL("streets.mjs", root));
const KEY = "right-of-way.tx.1";

const bytes = readFileSync(new URL("streets.bin", root));
const road = streets(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
const owned = ["-1,-1", "0,-1", "-1,0", "0,0"];
const stop = (p) => road.point(road.snap(p, 180, owned));
const leg = (a, b) => road.route(road.snap(a, 0), road.snap(b, 0), owned);
const [south, downtown, ut, east, west] = [
  [-850, 2410],
  [-10, -300],
  [500, -2050],
  [2560, 80],
  [-1550, -900],
].map(stop);
const bus = (points, extra = {}) => ({
  points,
  legs: points.slice(1).map((p, k) => leg(points[k], p)),
  mode: 0,
  fare: 1.25,
  method: "road",
  opened: -40,
  ...extra,
});
// Two buses crossing downtown, and a regional train ending there.
const lines = [
  bus([south, downtown, ut], { id: 1, color: "#ed5027" }),
  bus([west, downtown, east], { id: 2, color: "#2365cf" }),
  {
    id: 3,
    color: "#008268",
    mode: 3,
    fare: 1.5,
    method: "surface",
    opened: -40,
    points: [[6200, -26700], [750, -18250], [1750, -14250], downtown],
  },
];
const save = JSON.stringify({
  cash: 2000,
  owned,
  lines,
  nextLine: 4,
  sites: [],
  drawings: [],
  month: 1,
  bonus: false,
  coached: true,
  seen: true,
  stations: [south, downtown, ut, east, west].map((p) => ({ p })),
});

let browser;
test.before(async () => (browser = await chromium.launch()));
test.after(() => browser?.close());

async function open(opts = {}, seed = save) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, ...opts });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  await page.addInitScript(
    ([key, s]) => {
      if (!sessionStorage.getItem("seeded")) {
        localStorage.setItem(key, s);
        localStorage.setItem(key + ".coach", "done");
        sessionStorage.setItem("seeded", "1");
      }
      HTMLCanvasElement.prototype.setPointerCapture = () => {};
    },
    [KEY, seed],
  );
  await page.goto(url + "?play");
  await page.waitForFunction(() => /\d/.test(document.querySelector("#rides")?.textContent || ""), null, {
    timeout: 180000,
  });
  await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
  return { page, errors };
}
const saved = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), KEY);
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

test("computer: the Stations tab is a table, sorts, and opens a station from the list and the map", async () => {
  const { page, errors } = await open();
  const ids = await page.locator("#tabs button").evaluateAll((b) => b.map((x) => x.id));
  assert.deepEqual(ids, ["tab0", "tab1", "tab5", "tab2", "tab3", "tab4"], "Stations sits after Lines");
  await page.click("#tab5");
  await page.waitForSelector("button.stn");
  const panel = await page.locator("#panel").innerText();
  assert.match(panel, /Stations/);
  // Tile labels may be drawn in capitals.
  for (const t of ["stations", "get on", "change", "crowded"])
    assert.ok(panel.toLowerCase().includes(t), "tile " + t);
  assert.ok(await page.locator(".stn.head").isVisible(), "table headings on computers");
  assert.ok((await page.locator("aside").boundingBox()).width > 500, "wide panel");
  assert.equal(await page.locator("button.stn").count(), 8, "one row per station");
  // Downtown is shared by all three lines and is where riders change.
  const hub = page.locator("button.stn", { hasText: "Downtown" });
  assert.equal(await hub.count(), 1);
  assert.equal(await hub.locator(".nm i").count(), 3);
  assert.match(await hub.locator('.m[data-k="Change"]').innerText(), /[1-9]/);
  await page.click("#ssfull");
  assert.match(await page.locator("#ssfull").getAttribute("class"), /active/);
  await page.click("#sspeople");
  await page.locator("button.stn").nth(1).click();
  await page.waitForSelector(".stnmore");
  assert.match(await page.locator(".stnmore").innerText(), /vehicles · every/);
  await shot(page, "stations-pc");
  // A tap on the map near a station opens it.
  await page.locator("button.stn.open").click();
  assert.equal(await page.locator(".stn.open").count(), 0);
  await page.mouse.click(...(await at(page, ut)));
  await page.waitForSelector(".stn.open");
  assert.match(await page.locator(".stn.open").innerText(), /UT Austin/);
  // Lines shows each line's vehicles, minutes between them and running cost.
  await page.click("#tab1");
  const linesTab = await page.locator("#panel").innerText();
  assert.match(linesTab, /Vehicles\s*\d+[^\n]*· [\d.]+ min · \$[\d.]+[kM]\/mo/);
  // How full each line runs at its busiest rush hour (rush.mjs).
  assert.match(linesTab, /Rush hour\s*\d+%/);
  assert.deepEqual(errors, []);
  await page.close();
});

test("months pass: lines change their vehicles and running costs with riders", async () => {
  // Grants top fares up to a line's running costs (economy.mjs), so the buses
  // run free here: no grant, and running near empty loses money.
  const free = JSON.parse(save);
  for (const l of free.lines) if (l.mode === 0) l.fare = 0;
  const { page, errors } = await open({}, JSON.stringify(free));
  await page.click("#tab1");
  const before = await page.locator("#panel").innerText();
  await page.click("#sp2");
  await page.waitForFunction(
    (key) => JSON.parse(localStorage.getItem(key)).month >= 5,
    KEY,
    { timeout: 60000 },
  );
  await page.click("#sp0");
  const s = await saved(page);
  const moved = s.lines.filter((l) => Number.isFinite(l.every));
  assert.ok(moved.length > 0, "at least one line changed its service");
  // The two quiet downtown buses lose money at a bus every 15 minutes: they
  // run fewer, and their running costs fall.
  for (const l of s.lines.filter((v) => v.mode === 0)) assert.ok(l.every > 15, "bus every " + l.every);
  await page.click("#tab5");
  await page.click("#tab1");
  const after = await page.locator("#panel").innerText();
  assert.notEqual(after, before);
  assert.match(after, /▼/, "fewer vehicles shown in Lines");
  await page.click("#tab5");
  await page.waitForSelector("button.stn");
  await shot(page, "stations-after-months");
  assert.deepEqual(errors, []);
  await page.close();
});

test("phone: station cards with labels, and every tab fits the bar", async () => {
  const { page, errors } = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  for (const b of await page.locator("#tabs button").all()) {
    const box = await b.boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 391, "tab inside the screen");
  }
  await page.locator("#tab5").tap();
  await page.waitForSelector("button.stn");
  assert.ok(!(await page.locator(".stn.head").isVisible()), "no table headings on phones");
  const card = page.locator("button.stn").first();
  const k = await card.locator(".m").first().evaluate((el) => getComputedStyle(el, "::before").content);
  assert.match(k, /On/);
  await card.tap();
  await page.waitForSelector(".stnmore");
  await shot(page, "stations-phone");
  assert.deepEqual(errors, []);
  await page.close();
});
