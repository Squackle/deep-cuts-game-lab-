// Right of Way drawn areas in headless Chromium, PC and phone: the menu's Draw
// tile, town and region search, drawing by hand, asking for a build and
// following it, then playing the built map (?area=). A small server here
// stands in for the Lab: static files, the build queue (a fake that is ready
// on the third look) and an area's files from ROW_AREA_DIR (a real pack,
// downloaded by the workflow). Austin's own map must still open as before.
//   ROW_AREA_DIR=/tmp/pack ROW_AREA_ID=testportland2 node --test scripts/right-of-way-areas-browser.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");

const ROOT = new URL("..", import.meta.url).pathname;
const PACK = process.env.ROW_AREA_DIR;
const PACK_ID = process.env.ROW_AREA_ID || "testportland2";
const SHOTS = process.env.ROW_SHOTS;
const types = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
let looks = 0;
const asked = [];
const server = createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/api/right-of-way/areas") {
    if (req.method === "POST") {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        asked.push(JSON.parse(body));
        looks = 0;
        res.writeHead(201, { "content-type": "application/json" });
        res.end(JSON.stringify({ id: PACK_ID, state: "queued", name: "Portland", ahead: 1 }));
      });
      return;
    }
    looks++;
    const st = looks < 2 ? { state: "building", step: "buildings", done: 5, of: 9 } : { state: "ready", km2: 831 };
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ id: u.searchParams.get("id"), name: "Portland", ...st }));
  }
  // A ready-made corridor (corridors.json) that is the test pack.
  if (u.pathname === "/right-of-way/corridors.json") {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify([{ id: PACK_ID, name: "Portland–Vancouver", km2: 831, commuters: 600000, outline: [[[-122.85, 45.38], [-122.45, 45.38], [-122.45, 45.62], [-122.85, 45.62]]] }]));
  }
  const m = u.pathname.match(/^\/api\/right-of-way\/area-file\/([a-z0-9]+)\/([\w.-]+)$/);
  if (m) {
    const f = PACK && join(PACK, m[2]);
    if (!f || m[1] !== PACK_ID || !existsSync(f)) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": m[2].endsWith(".json") ? "application/json" : "application/octet-stream" });
    return res.end(readFileSync(f));
  }
  let p = normalize(decodeURIComponent(u.pathname));
  if (p.endsWith("/")) p += "index.html";
  const f = join(ROOT, p);
  if (!f.startsWith(ROOT) || !existsSync(f)) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": types[extname(f)] || "application/octet-stream" });
  res.end(readFileSync(f));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = "http://127.0.0.1:" + server.address().port + "/right-of-way/";
// CHROMIUM_PATH: a local Chromium (for running outside CI).
const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"] } : {},
);
test.after(async () => {
  await browser.close();
  server.close();
});

async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  const png = await page.screenshot({ type: "jpeg", quality: 55 });
  writeFileSync(join(SHOTS, name + ".jpg"), png);
  if (process.env.ROW_SHOTS_LOG) console.log("SHOT " + name + " " + png.toString("base64"));
}
const sizes = [
  ["pc", { width: 1280, height: 800 }],
  ["phone", { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
];

for (const [label, size] of sizes) {
  test("draw: search, build and play a drawn area (" + label + ")", async () => {
    const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, isMobile: size.isMobile, hasTouch: size.hasTouch, deviceScaleFactor: size.deviceScaleFactor || 1 });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => (errors.push(String(e)), console.log("PAGE ERROR", label, String(e))));
    page.on("console", (m) => m.type() === "error" && console.log("CONSOLE", label, m.text()));
    page.on("requestfailed", (r) => console.log("FAILED", r.url()));
    page.on("response", (r) => r.status() >= 400 && console.log("HTTP", r.status(), r.url()));
    await page.goto(base);
    await page.click("#m-draw");
    await page.waitForSelector("#d-map");
    // The US outline and towns load.
    await page.waitForFunction(() => document.querySelector("#d-q") && performance.getEntriesByType("resource").some((r) => r.name.includes("us-places.json")));
    await page.waitForTimeout(400);
    await page.fill("#d-q", "georgetown");
    await page.waitForSelector("#d-list:not([hidden]) button");
    const options = await page.$$eval("#d-list button", (bs) => bs.map((b) => b.textContent));
    assert.match(options[0], /Georgetown.*TX/);
    assert.ok(options.some((o) => /Austin–San Antonio/.test(o)), options.join(" | "));
    await shot(page, label + "-search");
    await page.fill("#d-q", "portland");
    await page.waitForFunction(() => document.querySelector("#d-list button")?.textContent.includes("OR"));
    await page.click("#d-list button");
    const km = await page.textContent("#d-size b");
    assert.ok(+km.replace(/,/g, "") > 1000 && +km.replace(/,/g, "") < 150000, km);
    assert.equal(await page.isDisabled("#d-go"), false);
    await shot(page, label + "-picked");
    // The street map under the shape (OpenFreeMap tiles): zoom in to street
    // level and the shape's corners stay on the map. The tiles come from the
    // web, so where they can't load Draw keeps its own outline map.
    {
      const corner = () => [...document.querySelectorAll("*")].find((e) => e.draw)?.draw.ring[0];
      const before = await page.evaluate(corner);
      const map = await page.locator("#d-map").boundingBox();
      await page.mouse.move(map.x + map.width / 2, map.y + map.height / 2);
      // First a little closer, where the shape's edge crosses the streets.
      for (let k = 0; k < 2; k++) await page.mouse.wheel(0, -200);
      const edge = await page
        .waitForFunction(() => document.querySelector(".streets"), null, { timeout: 15000 })
        .then(() => page.waitForTimeout(2500))
        .then(() => page.screenshot({ type: "jpeg", quality: 50 }))
        .catch(() => null);
      if (edge) console.log("EDGESHOT " + label + " " + edge.toString("base64"));
      for (let k = 0; k < 28; k++) await page.mouse.wheel(0, -200);
      await page.waitForTimeout(400);
      const streets = await page
        .waitForFunction(() => document.querySelector(".streets"), null, { timeout: 15000 })
        .then(() => true)
        .catch(() => false);
      await page.waitForTimeout(2500);
      console.log("STREETS", label, streets);
      // Zooming moves the view, never the shape.
      assert.deepEqual(await page.evaluate(corner), before);
      const jpg = await page.screenshot({ type: "jpeg", quality: 50 });
      console.log("STREETSHOT " + label + " " + jpg.toString("base64"));
      for (let k = 0; k < 30; k++) await page.mouse.wheel(0, 200);
      await page.waitForTimeout(200);
    }
    // A ready-made corridor opens with Play, no build.
    await page.fill("#d-q", "portland");
    await page.waitForSelector("#d-list button.corridor");
    await page.click("#d-list button.corridor");
    await page.waitForSelector("#d-play");
    assert.equal(await page.isDisabled("#d-go"), true);
    await shot(page, label + "-corridor");
    await page.click("#d-clear");
    assert.equal(await page.isHidden("#d-status"), true);
    // A region: a band joining two towns, under the limit.
    await page.fill("#d-q", "dallas");
    await page.waitForFunction(() => [...document.querySelectorAll("#d-list button")].some((b) => b.textContent.includes("Fort Worth")));
    await page.click("#d-list button.region");
    const band = +(await page.textContent("#d-size b")).replace(/,/g, "");
    assert.ok(band > 3000 && band <= 150000, String(band));
    // Drawing by hand with the pen.
    await page.click("#d-pen");
    const box = await page.locator("#d-map").boundingBox();
    const cx = box.x + box.width / 2,
      cy = box.y + box.height / 2,
      r = Math.min(box.width, box.height) / 5;
    await page.mouse.move(cx + r, cy);
    await page.mouse.down();
    for (let k = 1; k <= 24; k++) await page.mouse.move(cx + r * Math.cos((k / 24) * 2 * Math.PI), cy + r * Math.sin((k / 24) * 2 * Math.PI));
    await page.mouse.up();
    const drawn = +(await page.textContent("#d-size b")).replace(/,/g, "");
    assert.ok(drawn > 0 && drawn !== band, String(drawn));
    await shot(page, label + "-drawn");
    // Tap the map to drop a shape, then stretch it like a development lot.
    await page.click("#d-clear");
    assert.equal(await page.textContent("#d-size"), "Tap the map");
    await page.mouse.click(cx, cy);
    const dropped = +(await page.textContent("#d-size b")).replace(/,/g, "");
    assert.ok(dropped > 40, String(dropped));
    assert.equal(await page.isVisible("#d-size .dmeter"), true);
    const corners = () => page.evaluate(() => document.querySelector("#d-screen").draw.screen());
    let s = await corners();
    assert.equal(s.length, 8);
    const drag = async ([x0, y0], [x1, y1]) => {
      await page.mouse.move(box.x + x0, box.y + y0);
      await page.mouse.down();
      for (let k = 1; k <= 8; k++) await page.mouse.move(box.x + x0 + ((x1 - x0) * k) / 8, box.y + y0 + ((y1 - y0) * k) / 8);
      await page.mouse.up();
    };
    // A corner pulled outward makes it bigger.
    await drag(s[0], [s[0][0] + 60, s[0][1] + 40]);
    const stretched = +(await page.textContent("#d-size b")).replace(/,/g, "");
    assert.ok(stretched > dropped, stretched + " > " + dropped);
    // A + dot pulled out adds a corner.
    s = await corners();
    const mid = [(s[3][0] + s[4][0]) / 2, (s[3][1] + s[4][1]) / 2];
    await drag(mid, [mid[0] - 50, mid[1]]);
    assert.equal((await corners()).length, 9);
    assert.ok(+(await page.textContent("#d-size b")).replace(/,/g, "") > stretched);
    // Dragging inside moves it without changing its size.
    const before = await page.textContent("#d-size b");
    s = await corners();
    const c0 = [s.reduce((a, p) => a + p[0], 0) / s.length, s.reduce((a, p) => a + p[1], 0) / s.length];
    await drag(c0, [c0[0] + 30, c0[1] + 20]);
    const moved = await corners();
    assert.ok(Math.abs(moved[0][0] - s[0][0] - 30) < 3, "moved " + (moved[0][0] - s[0][0]));
    // (A shape moved north covers slightly less ground: same degrees, narrower.)
    const after = +(await page.textContent("#d-size b")).replace(/,/g, "");
    assert.ok(Math.abs(after / +before.replace(/,/g, "") - 1) < 0.02, before + " → " + after);
    await shot(page, label + "-stretched");
    // Back to Portland and build it.
    await page.fill("#d-q", "portland or");
    await page.waitForSelector("#d-list:not([hidden]) button");
    await page.click("#d-list button");
    await page.click("#d-go");
    await page.waitForSelector("#d-status:not([hidden])");
    assert.equal(asked.at(-1).name, "Portland");
    assert.ok(asked.at(-1).ring.length >= 3 && asked.at(-1).anchors.length === 1);
    await shot(page, label + "-waiting");
    // The fake queue is ready on the second look (15 s apart).
    await page.waitForSelector("#d-play", { timeout: 40000 });
    await shot(page, label + "-ready");
    await page.click("#d-play");
    await page.waitForURL(/area=/);
    await page.waitForFunction(() => document.querySelector("#where")?.textContent && document.querySelector("#source")?.textContent.includes("LODES"), null, { timeout: 60000 });
    assert.match(await page.textContent("#where"), /Portland/);
    assert.match(await page.textContent("#source"), /Portland/);
    await page.waitForTimeout(3000);
    await shot(page, label + "-playing");
    // The menu now lists the area and plays it again.
    await page.goto(base);
    await page.waitForSelector(".marea");
    await page.click(".marea");
    await page.waitForSelector("#m-area-play");
    assert.match(await page.textContent("#m-area-play"), /Continue|Play/);
    assert.equal(await page.isVisible("#m-daily"), false);
    await shot(page, label + "-menu-area");
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

test("Austin and San Antonio still open as before", async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on("pageerror", (e) => (errors.push(String(e)), console.log("PAGE ERROR austin", String(e))));
  page.on("console", (m) => m.type() === "error" && console.log("CONSOLE austin", m.text()));
  page.on("response", (r) => r.status() >= 400 && console.log("HTTP", r.status(), r.url()));
  await page.goto(base + "?play");
  await page.waitForFunction(() => document.querySelector("#source")?.textContent.includes("Austin"), null, { timeout: 60000 });
  assert.match(await page.textContent("#where"), /Texas|Austin/);
  await page.waitForTimeout(1500);
  await shot(page, "austin");
  assert.deepEqual(errors, []);
  await page.close();
});

test("a drawn area plays in watch and sandbox too", async () => {
  if (!PACK) return;
  for (const mode of ["watch", "sandbox"]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on("pageerror", (e) => (errors.push(String(e)), console.log("PAGE ERROR", mode, String(e))));
    await page.goto(base + "?area=" + PACK_ID + "&" + mode);
    await page.waitForFunction(() => document.querySelector("#source")?.textContent.includes("LODES"), null, { timeout: 60000 });
    await page.waitForTimeout(mode === "watch" ? 15000 : 3000);
    await shot(page, "area-" + mode);
    assert.deepEqual(errors, []);
    await page.close();
  }
});
