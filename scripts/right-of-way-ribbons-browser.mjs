// Right of Way browser check for lines that share track: each line on its own
// ribbon beside the others, and stations ringed in every serving line's
// colour, in headless Chromium against a local static server.
// Screenshots go to ROW_SHOTS when set (ROW_SHOTS_LOG=1 also prints them).
//   ROW_URL=http://127.0.0.1:4188/right-of-way/ node --test scripts/right-of-way-ribbons-browser.mjs
// PLAYWRIGHT_MODULE points at playwright-core's index.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const url = process.env.ROW_URL || "http://127.0.0.1:4188/right-of-way/";
const KEY = "right-of-way.tx.1";

const owned = ["-1,-1", "0,-1", "-1,0", "0,0"];
// Green and red trains share three stations through downtown, then branch.
const [north, a, b, c, east, west] = [
  [300, -3800],
  [200, -2400],
  [-10, -300],
  [-200, 1500],
  [1500, 3000],
  [-1500, 3000],
];
const train = (points, extra) => ({
  points,
  legs: points.slice(1).map((p, k) => [points[k], p]),
  mode: 2,
  fare: 1.5,
  method: "surface",
  opened: -40,
  ...extra,
});
const GREEN = "#008268",
  RED = "#ed5027";
const lines = [
  train([north, a, b, c, east], { id: 1, color: GREEN }),
  train([a, b, c, west], { id: 2, color: RED }),
];
const save = JSON.stringify({
  cash: 2000,
  owned,
  lines,
  nextLine: 3,
  sites: [],
  drawings: [],
  month: 1,
  bonus: false,
  coached: true,
  seen: true,
  stations: [north, a, b, c, east, west].map((p) => ({ p })),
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
  await page.waitForFunction(() => /\d/.test(document.querySelector("#rides")?.textContent || ""), null, {
    timeout: 180000,
  });
  await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
  // Lines tab: no numbered build-station dots over the stops.
  await page.click("#tab1");
  await page.waitForTimeout(1500);
  return { page, errors };
}
const shot = async (page, name) => {
  if (!process.env.ROW_SHOTS) return;
  mkdirSync(process.env.ROW_SHOTS, { recursive: true });
  await page.screenshot({ path: process.env.ROW_SHOTS + "/" + name + ".png" });
  if (process.env.ROW_SHOTS_LOG) {
    const jpg = await page.screenshot({ type: "jpeg", quality: 60 });
    console.log("SHOT " + name + " " + jpg.toString("base64"));
  }
};
// World metres to page pixels for the opening Austin view on a computer (map.go(0)).
async function at(page, [px, py]) {
  const box = await page.locator("#map").boundingBox();
  const z = Math.min((box.width - 340) / 8800, box.height / 8500);
  return [(box.width + 320) / 2 + px * z, box.y + box.height / 2 + py * z];
}
// Map canvas colours along a short line of page pixels.
const along = (page, [x, y], [dx, dy], n) =>
  page.evaluate(
    ([x, y, dx, dy, n]) => {
      const map = document.querySelector("#map"),
        r = map.getBoundingClientRect(),
        k = map.width / r.width,
        g = map.getContext("2d"),
        out = [];
      for (let i = -n; i <= n; i++) {
        const d = g.getImageData(Math.round((x - r.left + dx * i) * k), Math.round((y - r.top + dy * i) * k), 1, 1).data;
        out.push([d[0], d[1], d[2]]);
      }
      return out;
    },
    [x, y, dx, dy, n],
  );
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const has = (pixels, color) => pixels.some((p) => p.every((v, i) => Math.abs(v - hex(color)[i]) < 40));

test("computer: shared track shows both colours side by side, stations ringed in both", async () => {
  const { page, errors } = await open();
  // Across the shared stretch between downtown and the next station south.
  const mid = await at(page, [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2]);
  const across = await along(page, mid, [1, 0], 10);
  assert.ok(has(across, GREEN), "green ribbon on shared track");
  assert.ok(has(across, RED), "red ribbon on shared track");
  // Where only green runs, there is no red.
  const solo = await along(page, await at(page, [(north[0] + a[0]) / 2, (north[1] + a[1]) / 2]), [1, 0], 10);
  assert.ok(has(solo, GREEN) && !has(solo, RED), "green alone north of red");
  // Downtown's ring carries both colours: round it, both show.
  const hub = await at(page, b),
    ring = [];
  for (let i = 0; i < 24; i++) {
    const t = (i / 24) * Math.PI * 2;
    ring.push(...(await along(page, [hub[0] + Math.cos(t) * 8, hub[1] + Math.sin(t) * 8], [Math.cos(t), Math.sin(t)], 1)));
  }
  assert.ok(has(ring, GREEN) && has(ring, RED), "downtown ringed in green and red");
  await shot(page, "ribbons-pc");
  // Zoomed in, the ribbons stay the same few pixels apart.
  for (let i = 0; i < 6; i++) {
    await page.mouse.move(...hub);
    await page.mouse.wheel(0, -400);
    await page.waitForTimeout(150);
  }
  await page.mouse.move(1270, 790);
  await page.waitForTimeout(1500);
  await shot(page, "ribbons-pc-zoomed");
  // The station ring itself, with vehicles hidden.
  await page.evaluate(() => document.querySelectorAll("#map ~ canvas").forEach((c) => (c.style.visibility = "hidden")));
  await shot(page, "ribbons-station");
  assert.deepEqual(errors, []);
  await page.close();
});

test("phone: shared track draws without errors", async () => {
  const { page, errors } = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await shot(page, "ribbons-phone");
  assert.deepEqual(errors, []);
  await page.close();
});
