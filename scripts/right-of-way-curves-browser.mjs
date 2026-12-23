// Right of Way curves in headless Chromium against a local static server, at
// PC and phone sizes: a rail line opened for editing shows its slow curve,
// a bend drags to a new spot, dragging the track makes a new bend, tapping a
// bend removes it and Undo brings it back. Screenshots go to ROW_SHOTS when set.
//   ROW_URL=http://127.0.0.1:4187/right-of-way/ node --test scripts/right-of-way-curves-browser.mjs
// PLAYWRIGHT_MODULE points at playwright-core's index.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright-core"
);
const url = process.env.ROW_URL || "http://127.0.0.1:4187/right-of-way/";
const root = new URL("../right-of-way/", import.meta.url);
const { streets } = await import(new URL("streets.mjs", root));
const KEY = "right-of-way.tx.1";

const bytes = readFileSync(new URL("streets.bin", root));
const road = streets(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
);
const owned = ["-1,-1", "0,-1", "-1,0", "0,0"];
const stop = (p) => road.point(road.snap(p, 180, owned));
// South Congress and UT Austin, as the other browser checks use.
const [south, ut] = [
  [-850, 2410],
  [500, -2050],
].map(stop);
const via = [2600, 0];
// Planned stations off the line: one to drop the bend on, one to drag the
// line's end onto (Logan, Dec 23 2026).
const extra = [
  [2100, 1300],
  [1400, -3600],
];
const save = () =>
  JSON.stringify({
    cash: 9000,
    owned,
    lines: [
      {
        points: [south, ut],
        legs: [[south, via, ut]],
        mode: 2,
        fare: 2.5,
        method: "elevated",
      },
    ],
    sites: [],
    drawings: [],
    month: 1,
    bonus: false,
    stations: [south, ut].map((p) => ({ p })).concat(extra.map((p) => ({ p, plan: true }))),
  });

// Map tools sit behind the toolbox button; open it before tapping one.
const tool = async (page, id) => {
  if (!(await page.locator("#toolbox.open").count())) await page.click("#kit");
  await page.click("#" + id);
};
let browser;
test.before(async () => (browser = await chromium.launch()));
test.after(() => browser?.close());

async function open(opts) {
  const page = await browser.newPage(opts);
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
    [KEY, save()],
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
// World metres to page pixels at PC and phone sizes, as map.mjs go(0) frames Austin.
const spot = (page, p) =>
  page.evaluate(([a, b]) => {
    const c = document.getElementById("map").getBoundingClientRect();
    const phone = c.width <= 760;
    const z = Math.min(
      (phone ? c.width * 0.94 : c.width - 340) / 8800,
      c.height / 8500,
    );
    const cx = phone ? c.width / 2 : (c.width + 320) / 2,
      cy = c.height * (phone ? 0.37 : 0.5);
    return [c.left + cx + a * z, c.top + cy + b * z];
  }, p);
const saved = (page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)), KEY);
const shot = async (page, name) => {
  if (!process.env.ROW_SHOTS) return;
  mkdirSync(process.env.ROW_SHOTS, { recursive: true });
  await page.screenshot({ path: process.env.ROW_SHOTS + "/" + name + ".png" });
  if (process.env.ROW_SHOTS_LOG) {
    const jpg = await page.screenshot({ type: "jpeg", quality: 55 });
    console.log("SHOT " + name + " " + jpg.toString("base64"));
  }
};
async function drag(page, from, to) {
  const [a, b] = await spot(page, from),
    [x, y] = await spot(page, to);
  await page.mouse.move(a, b);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++)
    await page.mouse.move(a + ((x - a) * i) / 8, b + ((y - b) * i) / 8);
  await page.mouse.up();
}
const gap = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

for (const [name, opts, near] of [
  ["PC", { viewport: { width: 1280, height: 800 } }, 40],
  [
    "phone",
    {
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    },
    80,
  ],
])
  test(name + ": rail bends are curves you drag, add and remove", async () => {
    const { page, errors } = await open(opts);
    await page.click("#tab1");
    await page.click("#edit0");
    await page.locator("#panel h2", { hasText: "Edit" }).waitFor();
    await tool(page, "center");
    // The sharp bend slows trains; the panel says by how much.
    await page.locator("#panel .row", { hasText: "Curves" }).waitFor();
    await shot(page, "curves-" + name + "-before");
    // Drag the bend east.
    const target = [1700, 300];
    await drag(page, via, target);
    let s = await saved(page);
    assert.equal(s.draft.legs[0].length, 3);
    assert.ok(gap(s.draft.legs[0][1], target) < near, String(s.draft.legs[0][1]));
    await page.locator("#open", { hasText: /Build changes|Clear & build/ }).waitFor();
    // Drag the track between South Congress and the bend: a new bend.
    const mid = [(south[0] + target[0]) / 2, (south[1] + target[1]) / 2],
      out = [mid[0] + 500, mid[1] + 300];
    await drag(page, mid, out);
    s = await saved(page);
    assert.equal(s.draft.legs[0].length, 4);
    assert.ok(gap(s.draft.legs[0][1], out) < near, String(s.draft.legs[0][1]));
    await shot(page, "curves-" + name + "-dragged");
    // Tap the new bend: it goes. Undo brings it back.
    await page.mouse.click(...(await spot(page, s.draft.legs[0][1])));
    s = await saved(page);
    assert.equal(s.draft.legs[0].length, 3);
    await page.locator("#undoStop").click();
    s = await saved(page);
    assert.equal(s.draft.legs[0].length, 4);
    // The built line still has its old bend until the change is built.
    assert.deepEqual(s.lines[0].legs[0][1], via);
    assert.deepEqual(errors, []);
    await page.close();
  });

test("PC: a bend dropped on a station joins it; an end dragged onto one reaches it", async () => {
  const { page, errors } = await open({ viewport: { width: 1280, height: 800 } });
  await page.click("#tab1");
  await page.click("#edit0");
  await page.locator("#panel h2", { hasText: "Edit" }).waitFor();
  await tool(page, "center");
  await drag(page, via, extra[0]);
  let s = await saved(page);
  assert.equal(s.draft.points.length, 3, "station joined the route");
  assert.ok(gap(s.draft.points[1], extra[0]) < 1, String(s.draft.points[1]));
  assert.equal(s.draft.legs.length, 2);
  await drag(page, ut, extra[1]);
  s = await saved(page);
  assert.equal(s.draft.points.length, 4, "line reaches the station");
  assert.ok(gap(s.draft.points.at(-1), extra[1]) < 1, String(s.draft.points.at(-1)));
  await shot(page, "curves-drop-on-station");
  assert.deepEqual(errors, []);
  await page.close();
});
