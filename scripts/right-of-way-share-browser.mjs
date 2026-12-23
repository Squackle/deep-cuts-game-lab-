// Right of Way browser checks for share links, in headless Chromium against a
// local static server: Share on the Lines tab copies a #net= link, opening it
// shows the network and its stats without reading or writing either save,
// Remix copies it into the sandbox, × goes back to the city, a broken link
// opens the city with a note, and the card fits a phone. Picture and GIF
// download a PNG and a looping GIF; on a phone a GIF too slow for the share
// sheet waits on its button for one more tap. Screenshots go to
// ROW_SHOTS when set (ROW_SHOTS_LOG=1 also prints them).
//   ROW_URL=http://127.0.0.1:4187/right-of-way/ node --test scripts/right-of-way-share-browser.mjs
// PLAYWRIGHT_MODULE points at playwright-core's index.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { encode, pack } from "../right-of-way/share.mjs";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const url = process.env.ROW_URL || "http://127.0.0.1:4187/right-of-way/";
const CAREER = "right-of-way.tx.1",
  SANDBOX = "right-of-way.sandbox.1";

const downtown = [-10, -300],
  ut = [500, -2050],
  east = [2560, 80];
const line = (id, color, points, mode = 2) => ({
  id,
  color,
  mode,
  method: "cut",
  fare: 2.5,
  points,
  legs: points.slice(1).map((p, i) => [points[i], p]),
  cost: 900,
  opened: 0,
});
// A career city with two light rail lines.
const career = JSON.stringify({
  cash: 37.5,
  owned: ["-1,-1", "0,-1", "-1,0", "0,0"],
  lines: [line(1, "#ed5027", [downtown, ut]), line(2, "#2365cf", [ut, east])],
  nextLine: 3,
  sites: [],
  drawings: [],
  month: 14,
  bonus: false,
  coached: true,
  // Already paid for the milestones it carries (errand riders included), so
  // loading it pays nothing new.
  reached: [1000, 2500, 5000],
  stations: [{ p: downtown }, { p: ut }, { p: east }],
});
// Someone else's sandbox, with one line, that a remix replaces after asking.
const sandboxSave = JSON.stringify({
  cash: 1e6,
  owned: [],
  lines: [line(1, "#008268", [downtown, east])],
  sites: [],
  drawings: [],
  month: 3,
  bonus: false,
  coached: true,
  sandbox: true,
  stations: [{ p: downtown }, { p: east }],
});
// A shared network of three lines, packed the way the game packs it.
const sharedState = {
  month: 26,
  sandbox: false,
  lines: [
    line(1, "#ed5027", [downtown, ut]),
    line(2, "#2365cf", [ut, east]),
    line(3, "#784ccc", [downtown, [-1800, 1400], [-3900, 2600]], 0),
  ],
  stations: [],
};
const code = await encode(pack(sharedState, { rides: 23456, net: 1.75 }));

let browser;
test.before(async () => (browser = await chromium.launch()));
test.after(() => browser?.close());

async function open(path = "", opts = {}, seed = [[CAREER, career]]) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, ...opts });
  const errors = [],
    dialogs = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && console.log("console: " + m.text()));
  page.on("dialog", (d) => (dialogs.push(d.message()), d.accept()));
  await page.addInitScript((seed) => {
    if (!sessionStorage.getItem("seeded")) {
      for (const [k, v] of seed) localStorage.setItem(k, v);
      sessionStorage.setItem("seeded", "1");
    }
    HTMLCanvasElement.prototype.setPointerCapture = () => {};
    // Headless has no clipboard: keep what would be copied.
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (t) => (window.__copied = t) },
    });
  }, seed);
  await page.goto(url + (path || "?play"));
  try {
    await ready(page);
  } catch (e) {
    console.log("errors: " + errors.join(" | "));
    console.log("notice: " + (await page.locator("#notice").textContent().catch(() => "")));
    throw e;
  }
  return { page, errors, dialogs };
}
const ready = (page) =>
  page.waitForFunction(() => /\d/.test(document.querySelector("#rides")?.textContent || ""), null, {
    timeout: 180000,
  });
const stored = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const shot = async (page, name) => {
  if (!process.env.ROW_SHOTS) return;
  mkdirSync(process.env.ROW_SHOTS, { recursive: true });
  await page.screenshot({ path: process.env.ROW_SHOTS + "/" + name + ".png" });
  if (process.env.ROW_SHOTS_LOG) {
    const jpg = await page.screenshot({ type: "jpeg", quality: 55 });
    console.log("SHOT " + name + " " + jpg.toString("base64"));
  }
};
const lineCount = (page) => page.locator("#panel button[id^=close]").count();

test("computer: Share on the Lines tab copies a link with the network inside", async () => {
  const { page, errors } = await open();
  await page.click("#tab1");
  await page.waitForSelector("#share");
  const before = await stored(page, CAREER);
  await page.click("#share");
  await page.waitForFunction(() => window.__copied);
  const link = await page.evaluate(() => window.__copied);
  assert.match(link, /\/right-of-way\/#net=z\.[A-Za-z0-9_-]+$/);
  assert.match(await page.locator("#notice").innerText(), /Link copied/);
  await shot(page, "share-copied");
  // Sharing changes nothing in the city.
  assert.equal(await stored(page, CAREER), before);
  // The copied link opens the same two lines in a fresh tab.
  const view = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  view.on("pageerror", (e) => errors.push(e.message));
  await view.goto(link);
  await ready(view);
  assert.equal(await view.evaluate(() => document.body.classList.contains("viewing")), true);
  await view.click("#tab1");
  assert.equal(await lineCount(view), 2);
  assert.match(await view.locator("#shared").innerText(), /2\s*lines/i);
  await view.close();
  assert.deepEqual(errors, []);
  await page.close();
});

test("computer: a shared link shows the network and stats, and Remix puts it in the sandbox", async () => {
  const { page, errors, dialogs } = await open("#net=" + code, {}, [
    [CAREER, career],
    [SANDBOX, sandboxSave],
  ]);
  assert.equal(await page.evaluate(() => document.body.classList.contains("viewing")), true);
  const badge = await page.evaluate(() => getComputedStyle(document.querySelector(".logo > div"), "::after").content);
  assert.match(badge, /Shared/);
  const card = await page.locator("#shared").innerText();
  assert.match(card, /23,456\s*rides/i);
  assert.match(card, /\+\$1\.75M/);
  assert.match(card, /3\s*lines/i);
  assert.match(card, /Mar 2028/);
  assert.equal(await page.locator("#cash").innerText(), "∞");
  assert.equal(await page.locator("dialog[open]").count(), 0, "no guide");
  await page.click("#tab1");
  assert.equal(await lineCount(page), 3);
  assert.match(await page.locator("#panel h2").innerText(), /Shared network/);
  await shot(page, "share-open");
  // Nothing is written while looking, even on the way out.
  await page.evaluate(() => {
    dispatchEvent(new Event("pagehide"));
    document.dispatchEvent(new Event("visibilitychange"));
  });
  assert.equal(await stored(page, CAREER), career);
  assert.equal(await stored(page, SANDBOX), sandboxSave);
  // Remix asks before replacing the sandbox's line, then opens the sandbox.
  await Promise.all([page.waitForURL(/\?sandbox$/), page.click("#remix")]);
  await ready(page);
  assert.equal(dialogs.length, 1);
  assert.match(dialogs[0], /Replace your sandbox \(1 line\)/);
  assert.equal(await page.evaluate(() => document.body.classList.contains("viewing")), false);
  assert.equal(await page.evaluate(() => document.body.classList.contains("sandbox")), true);
  const remixed = JSON.parse(await stored(page, SANDBOX));
  assert.equal(remixed.lines.length, 3);
  assert.equal(remixed.sandbox, true);
  assert.equal(await stored(page, CAREER), career, "city untouched");
  await page.click("#tab1");
  assert.equal(await lineCount(page), 3);
  assert.deepEqual(errors, []);
  await page.close();
});

test("phone: the shared card fits, and × goes back to the city", async () => {
  const { page, errors } = await open("#net=" + code, {
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const b = await page.locator("#shared").boundingBox();
  assert.ok(b && b.x >= 0 && b.x + b.width <= 390, "card on screen");
  for (const id of ["#remix", "#unshare"]) {
    const r = await page.locator(id).boundingBox();
    assert.ok(r && r.x + r.width <= 390 && r.width >= 28, id + " on screen");
  }
  await shot(page, "share-phone");
  await Promise.all([page.waitForURL((u) => !u.hash), page.click("#unshare")]);
  await ready(page);
  assert.equal(await page.evaluate(() => document.body.classList.contains("viewing")), false);
  assert.match(await page.locator("#cash").innerText(), /\$37\.50M/);
  assert.deepEqual(errors, []);
  await page.close();
});

test("a broken link opens the city with a note", async () => {
  const { page, errors } = await open("#net=z.AAAA");
  assert.equal(await page.evaluate(() => document.body.classList.contains("viewing")), false);
  assert.match(await page.locator("#notice").innerText(), /couldn't be opened/);
  assert.equal(await page.evaluate(() => location.hash), "");
  assert.match(await page.locator("#cash").innerText(), /\$37\.50M/);
  assert.deepEqual(errors, []);
  await page.close();
});

// Frames in a GIF, walking its blocks (a byte scan can match image data).
function gifFrames(b) {
  let i = 13,
    frames = 0;
  if (b[10] & 0x80) i += 3 * 2 ** ((b[10] & 7) + 1);
  const skip = () => {
    while (b[i]) i += b[i] + 1;
    i++;
  };
  while (i < b.length && b[i] !== 0x3b) {
    if (b[i] === 0x21) {
      if (b[i + 1] === 0xf9) frames++;
      i += 2;
      skip();
    } else if (b[i] === 0x2c) {
      const packed = b[i + 9];
      i += 10;
      if (packed & 0x80) i += 3 * 2 ** ((packed & 7) + 1);
      i++;
      skip();
    } else throw new Error("bad GIF block at " + i);
  }
  return frames;
}
test("computer: Picture and GIF save the network as files", async () => {
  const { page, errors } = await open();
  await page.click("#tab1");
  await page.waitForSelector("#png");
  const before = await stored(page, CAREER);
  const save = async (id) => {
    const [file] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), page.click(id)]);
    return { name: file.suggestedFilename(), bytes: readFileSync(await file.path()) };
  };
  const png = await save("#png");
  assert.equal(png.name, "right-of-way.png");
  assert.equal(png.bytes.subarray(1, 4).toString(), "PNG");
  // 800 points wide at 2 pixels a point.
  assert.equal(png.bytes.readUInt32BE(16), 1600);
  assert.ok(png.bytes.length > 100000, "a full map, not a blank");
  assert.match(await page.locator("#notice").innerText(), /Picture saved/);
  const gifFile = await save("#gif");
  assert.equal(gifFile.name, "right-of-way.gif");
  assert.equal(gifFile.bytes.subarray(0, 6).toString(), "GIF89a");
  assert.equal(gifFile.bytes.readUInt16LE(6), 640);
  assert.ok(gifFile.bytes.includes("NETSCAPE2.0"), "loops");
  assert.equal(gifFrames(gifFile.bytes), 36);
  assert.match(await page.locator("#notice").innerText(), /GIF saved/);
  await shot(page, "saved-picture-and-gif");
  // Saving changes nothing in the city, and the map still draws.
  assert.equal(await stored(page, CAREER), before);
  assert.deepEqual(errors, []);
  await page.close();
});

test("phone: a GIF too slow for the share sheet waits on its button", async () => {
  const { page, errors } = await open("", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await page.evaluate(() => {
    let calls = 0;
    navigator.canShare = () => true;
    navigator.share = async ({ files }) => {
      if (++calls === 1) throw new DOMException("needs a tap", "NotAllowedError");
      window.__sent = files[0].name + " " + files[0].type + " " + files[0].size;
    };
  });
  await page.click("#tab1");
  await page.click("#gif");
  await page.waitForSelector("#gif.ready", { timeout: 60000 });
  assert.match(await page.locator("#gif").innerText(), /Send/);
  for (const id of ["#png", "#gif", "#share"]) {
    const r = await page.locator(id).boundingBox();
    assert.ok(r && r.x >= 0 && r.x + r.width <= 390, id + " on screen");
  }
  await shot(page, "gif-ready-phone");
  await page.click("#gif");
  await page.waitForFunction(() => window.__sent);
  assert.match(await page.evaluate(() => window.__sent), /^right-of-way\.gif image\/gif \d{5,}$/);
  await page.waitForSelector("#gif:not(.ready)");
  assert.deepEqual(errors, []);
  await page.close();
});
