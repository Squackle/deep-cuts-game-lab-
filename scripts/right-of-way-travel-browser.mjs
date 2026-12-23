// Right of Way browser checks for the travel-time view, in headless Chromium
// against a local static server: the clock button, a tap that picks the spot,
// the shaded area and jobs count, the before and after count while a line is
// drawn, changing the minutes, closing it, and the map still painting quickly
// with the area open. PC and phone. Screenshots go to ROW_SHOTS when set
// (ROW_SHOTS_LOG=1 also prints them).
//   ROW_URL=http://127.0.0.1:4183/right-of-way/ node --test scripts/right-of-way-travel-browser.mjs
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
const [south, downtown, ut] = [
  [-850, 2410],
  [-10, -300],
  [500, -2050],
].map(stop);
// An old save: no line ids, no `every`, no opening month.
const save = JSON.stringify({
  cash: 9000,
  owned,
  lines: [
    {
      points: [south, downtown],
      legs: [leg(south, downtown)],
      mode: 0,
      fare: 1.25,
      method: "road",
    },
  ],
  sites: [],
  drawings: [],
  month: 1,
  bonus: false,
  stations: [south, downtown, ut].map((p) => ({ p })),
});

// Map tools sit behind the toolbox button; open it before tapping one.
const tool = async (page, id) => {
  if (!(await page.locator("#toolbox.open").count())) await page.click("#kit");
  await page.click("#" + id);
};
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
  return { page, errors };
}
const spot = (page, p) =>
  page.evaluate(([a, b]) => {
    const c = document.getElementById("map").getBoundingClientRect();
    const phone = c.width <= 760;
    const z = Math.min((phone ? c.width * 0.94 : c.width - 340) / 8800, c.height / 8500);
    const cx = phone ? c.width / 2 : (c.width + 320) / 2,
      cy = c.height * (phone ? 0.37 : 0.5);
    return [c.left + cx + a * z, c.top + cy + b * z];
  }, p);
const shot = async (page, name) => {
  if (!process.env.ROW_SHOTS) return;
  mkdirSync(process.env.ROW_SHOTS, { recursive: true });
  await page.screenshot({ path: process.env.ROW_SHOTS + "/" + name + ".png" });
  if (process.env.ROW_SHOTS_LOG) {
    const jpg = await page.screenshot({ type: "jpeg", quality: 55 });
    console.log("SHOT " + name + " " + jpg.toString("base64"));
  }
};
// "152k" → 152000
const count = (t) => {
  const m = t.match(/^([\d.]+)([kM]?)$/);
  return +m[1] * ({ k: 1e3, M: 1e6 }[m[2]] || 1);
};
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

for (const [name, opts] of [
  ["PC", {}],
  ["phone", phone],
])
  test(name + ": tap a spot to see jobs within 30 minutes, now and with a new line", async () => {
    const { page, errors } = await open(opts);
    const tap = async (p) => {
      const [x, y] = await spot(page, p);
      if (opts.hasTouch) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
    };
    const chip = page.locator("#reach");
    assert.ok(await chip.isHidden());
    await tool(page, "clock");
    await chip.getByText("Tap a spot").waitFor();
    await tap(south);
    await chip.locator("b").first().waitFor();
    const before = count(await chip.locator("b").first().innerText());
    assert.ok(before > 1000, "jobs within reach: " + before);
    assert.match(await chip.innerText(), /30 min/);
    // Residents sit beside jobs.
    const homes = count(await chip.locator(".rk").nth(1).locator("b").first().innerText());
    assert.ok(homes > 1000, "residents within reach: " + homes);
    await shot(page, name + "-travel-now");

    // Drawing a deep light rail line from the spot to UT shows the gain.
    await page.click("#connect");
    await page.click("#mode2");
    await page.click("#deep");
    await tap(south);
    await tap(ut);
    await chip.locator("em").first().waitFor();
    const [a, b, c, d] = (await chip.locator("b").allInnerTexts()).map(count);
    assert.equal(a, before);
    assert.ok(b > a, "with the line: " + b + " vs " + a);
    assert.match(await chip.locator("em").first().innerText(), /^\+/);
    assert.equal(c, homes);
    assert.ok(d > c, "residents with the line: " + d + " vs " + c);
    await shot(page, name + "-travel-with-line");

    // Minutes step through 15, 30, 45, 60.
    await page.click("#reachMinutes");
    await chip.getByText("45 min").waitFor();
    await chip.locator("em").first().waitFor();
    const wider = count(await chip.locator("b").first().innerText());
    assert.ok(wider > before, "45 minutes reach further: " + wider);

    // Painting keeps up with the area open: zoom in and out for a second.
    const frames = () =>
      page.evaluate(
        () =>
          new Promise((done) => {
            let n = 0;
            const end = performance.now() + 1000;
            const c = document.getElementById("map");
            const step = () => {
              c.dispatchEvent(
                new WheelEvent("wheel", { deltaY: n % 2 ? 1 : -1, clientX: 200, clientY: 300 }),
              );
              n++;
              if (performance.now() < end) requestAnimationFrame(step);
              else done(n);
            };
            requestAnimationFrame(step);
          }),
      );
    const fps = await frames();
    console.log(name + " frames in 1 s zooming with the area open: " + fps);
    assert.ok(fps > 8, "frames " + fps);
    await page.click("#reachOff");
    assert.ok(await chip.isHidden());
    assert.ok(!(await page.locator("#clock").getAttribute("class"))?.includes("active"));
    // Taps build again once the view is closed.
    assert.deepEqual(errors, []);
    await page.close();
  });

test("the view survives a reload without breaking the save", async () => {
  const { page, errors } = await open();
  await tool(page, "clock");
  const [x, y] = await spot(page, downtown);
  await page.mouse.click(x, y);
  await page.locator("#reach b").first().waitFor();
  await page.reload();
  await page.waitForFunction(() => document.querySelector("#notice")?.hidden, null, {
    timeout: 180000,
  });
  assert.ok(await page.locator("#reach").isHidden());
  const s = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), KEY);
  assert.equal(s.lines.length, 1);
  assert.equal(s.reach, undefined);
  assert.deepEqual(errors, []);
  await page.close();
});
