// Right of Way browser check for moving a line onto another line's track:
// Lines → Edit, the share-track button, a tap on a stop where the line
// joins and one where it leaves, then the draft runs on the other line's
// track and stations, the shared stretch isn't charged, and the edit builds.
// On a computer with a mouse and on a phone with taps, in headless Chromium
// against a local static server. Screenshots go to ROW_SHOTS when set
// (ROW_SHOTS_LOG=1 also prints them).
//   ROW_URL=http://127.0.0.1:4193/right-of-way/ node --test scripts/right-of-way-reroute-browser.mjs
// PLAYWRIGHT_MODULE points at playwright-core's index.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const url = process.env.ROW_URL || "http://127.0.0.1:4193/right-of-way/";
const KEY = "right-of-way.tx.1";

const owned = ["-1,-1", "0,-1", "-1,0", "0,0"];
// An orange regional line runs north through downtown and UT; a red light
// rail line shares its stops up to downtown, then branches east. The two
// stops tapped (downtown, UT) are on land other browser checks tap too.
const [south, shared, split, n1, n2, e1, e2, e3] = [
  [-1500, 3000],
  [-200, 1500],
  [-10, -300],
  [500, -2050],
  [300, -3800],
  [1500, -800],
  [2400, -2600],
  [2600, -3600],
];
const line = (points, extra) => ({
  points,
  legs: points.slice(1).map((p, k) => [points[k], p]),
  fare: 2,
  method: "surface",
  opened: -40,
  ...extra,
});
const ORANGE = "#d28700",
  RED = "#c8283f";
const save = JSON.stringify({
  cash: 5000,
  owned,
  lines: [
    line([south, shared, split, n1, n2], { id: 1, mode: 3, color: ORANGE }),
    line([shared, split, e1, e2, e3], { id: 2, mode: 2, color: RED }),
  ],
  nextLine: 3,
  sites: [],
  drawings: [],
  month: 1,
  bonus: false,
  coached: true,
  seen: true,
  stations: [south, shared, split, n1, n2, e1, e2, e3].map((p) => ({ p })),
});

let browser;
test.before(async () => (browser = await chromium.launch()));
test.after(() => browser?.close());

async function open(opts = {}) {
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
    [KEY, save],
  );
  await page.goto(url + "?play");
  await page.waitForFunction(
    () =>
      document.querySelector("#notice")?.hidden &&
      /\d/.test(document.querySelector("#rides")?.textContent || ""),
    null,
    { timeout: 180000 },
  );
  await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
  return { page, errors };
}
const shot = async (page, name) => {
  if (!process.env.ROW_SHOTS) return;
  mkdirSync(process.env.ROW_SHOTS, { recursive: true });
  await page.screenshot({ path: process.env.ROW_SHOTS + "/" + name + ".png" });
  if (process.env.ROW_SHOTS_LOG) {
    const jpg = await page.screenshot({ type: "jpeg", quality: 55 });
    console.log("SHOT " + name + " " + jpg.toString("base64"));
  }
};
// World metres to page pixels for the opening Austin view (map.go(0)),
// on a computer or a phone.
const spot = (page, p) =>
  page.evaluate(([a, b]) => {
    const c = document.getElementById("map").getBoundingClientRect();
    const phone = c.width <= 760;
    const z = Math.min((phone ? c.width * 0.94 : c.width - 340) / 8800, c.height / 8500);
    const cx = phone ? c.width / 2 : (c.width + 320) / 2,
      cy = c.height * (phone ? 0.37 : 0.5);
    return [c.left + cx + a * z, c.top + cy + b * z];
  }, p);
const tool = async (page, id) => {
  if (!(await page.locator("#toolbox.open").count())) await page.click("#kit");
  await page.click("#" + id);
};
const stored = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1;
const has = (points, p) => points.some((q) => same(q, p));

async function reroute(page, tap) {
  await page.click("#tab1");
  // Red is the second line in the Lines list.
  await page.click("#edit1");
  await page.locator("#panel h2", { hasText: "Edit Light rail 2" }).waitFor();
  await tool(page, "center");
  await page.waitForTimeout(400);
  await page.click("#follow");
  await page.locator("#panel .hint", { hasText: "Tap a stop on another line" }).waitFor();
  await tap(await spot(page, split));
  await page.locator("#panel .hint", { hasText: "Regional 1" }).waitFor();
  await shot(page, "reroute-first-stop");
  await tap(await spot(page, n1));
  await page.locator("#panel", { hasText: "On other lines' track" }).waitFor();
  const d = (await stored(page)).draft;
  assert.equal(d.editing, 2);
  for (const p of [shared, split, n1]) assert.ok(has(d.points, p), "shares " + p);
  assert.ok(!has(d.points, e1), "the stop it no longer needs comes off");
  assert.equal(d.legs.length, d.points.length - 1);
  d.legs.forEach((l, i) => {
    assert.ok(same(l[0], d.points[i]) && same(l.at(-1), d.points[i + 1]), "leg " + i + " joins its stops");
  });
  await shot(page, "reroute-draft");
  return d;
}

test("computer: a line moves onto another line's track, pays only for new track, and builds", async () => {
  const { page, errors } = await open();
  const cash = (await stored(page)).cash;
  await reroute(page, (xy) => page.mouse.click(...xy));
  // Undo puts the line back as it was.
  await page.click("#undoStop");
  assert.ok(has((await stored(page)).draft.points, e1), "undo restores the old route");
  await page.click("#follow");
  await page.mouse.click(...(await spot(page, split)));
  await page.mouse.click(...(await spot(page, n1)));
  // "Build changes", or "Clear & build" where the new stretch buys out buildings.
  await page.locator("#open", { hasText: /build/i }).click();
  await page.locator("#confirmBox", { hasText: /\d (mo|yr)/ }).waitFor();
  await page.click("#open");
  const s = await stored(page);
  assert.equal(s.works.length, 1);
  assert.equal(s.works[0].line, 2);
  // About 2 km of new light rail joins it to its own track; orange's track
  // and stations to UT are reused, so only that stretch is built and paid.
  assert.ok(s.works[0].km < 3, "new km " + s.works[0].km);
  assert.ok(s.cash < cash, "the new stretch was paid for");
  assert.deepEqual(errors, []);
  await page.close();
});

test("phone: the same reroute with taps", async () => {
  const { page, errors } = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await reroute(page, (xy) => page.touchscreen.tap(...xy));
  assert.deepEqual(errors, []);
  await page.close();
});
