// Right of Way browser checks for the map toolbox, in headless Chromium against
// a local static server: the Build…Money panel folds into a bottom-left button,
// and one button holds the pencil, zoom, home and
// travel-time tools; it opens and closes smoothly, nothing overlaps, the tools
// still work, and a tap on the map folds it away. PC (mouse) and phone (touch).
//   ROW_URL=http://127.0.0.1:4183/right-of-way/ node --test scripts/right-of-way-toolbox-browser.mjs
// PLAYWRIGHT_MODULE points at playwright-core's index.mjs. Screenshots go to
// ROW_SHOTS when set (ROW_SHOTS_LOG=1 also prints them).
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const url = process.env.ROW_URL || "http://127.0.0.1:4183/right-of-way/";
const tools = ["pens", "plus", "minus", "center", "clock"];

let browser;
test.before(async () => (browser = await chromium.launch()));
test.after(() => browser?.close());

async function open(opts = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, ...opts });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.setPointerCapture = () => {};
  });
  await page.goto(url + "?play");
  await page.waitForFunction(() => document.querySelector("#notice")?.hidden, null, {
    timeout: 180000,
  });
  // The first-visit guide covers the map; close it.
  const guide = page.locator("dialog[open]");
  if (await guide.count()) await page.keyboard.press("Escape");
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
const box = (page, sel) => page.locator(sel).boundingBox();
const overlap = (a, b) =>
  a.x < b.x + b.width - 0.5 &&
  b.x < a.x + a.width - 0.5 &&
  a.y < b.y + b.height - 0.5 &&
  b.y < a.y + a.height - 0.5;
// Waits for the open or close transition to settle.
const settled = (page) =>
  page.waitForFunction(() => {
    const t = document.getElementById("tray");
    return !t.getAnimations({ subtree: true }).some((a) => a.playState === "running");
  });

const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

for (const [name, opts] of [
  ["PC", {}],
  ["phone", phone],
])
  test(name + ": one toolbox button opens and closes the map tools", async () => {
    const { page, errors } = await open(opts);
    const press = (sel) => (opts.hasTouch ? page.tap(sel) : page.click(sel));
    const kit = page.locator("#kit");

    // Closed: only the toolbox shows.
    assert.ok(await kit.isVisible());
    assert.equal(await kit.getAttribute("aria-expanded"), "false");
    for (const id of tools) assert.ok(await page.locator("#" + id).isHidden(), id + " folded");
    await shot(page, name + "-toolbox-closed");

    // Open: it animates (a transition runs), then every tool shows.
    await press("#kit");
    const moving = await page.evaluate(
      () => document.getElementById("tray").getAnimations({ subtree: true }).length,
    );
    assert.ok(moving > 0, "opening animates");
    await settled(page);
    assert.equal(await kit.getAttribute("aria-expanded"), "true");
    for (const id of tools) assert.ok(await page.locator("#" + id).isVisible(), id + " shows");
    await shot(page, name + "-toolbox-open");

    // Nothing overlaps, and it all stays on the map above the panel.
    const boxes = await Promise.all(["kit", ...tools].map((id) => box(page, "#" + id)));
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++)
        assert.ok(!overlap(boxes[i], boxes[j]), "no overlap " + i + "/" + j);
    const map = await box(page, "#map");
    const top = Math.min(...boxes.map((b) => b.y));
    const bottom = Math.max(...boxes.map((b) => b.y + b.height));
    assert.ok(top >= map.y, "fits under the header");
    assert.ok(bottom <= map.y + map.height, "fits on the map");
    if (name === "phone") {
      const panel = await box(page, "aside");
      assert.ok(bottom <= panel.y, "clear of the bottom panel");
    }
    // Touch targets stay big enough.
    for (const b of boxes) assert.ok(b.width >= 36 && b.height >= 36);

    // Zoom still works.
    const scale = () => page.locator("#scale").innerText();
    const before = await scale();
    await press("#plus");
    await page.waitForFunction((t) => document.querySelector("#scale").innerText !== t, before);
    await press("#center");
    assert.ok(await page.locator("#plus").isVisible(), "stays open for more zooming");

    // The pencil opens the colours beside the toolbox; a colour turns on.
    await press("#pens");
    await page.locator("#pen0").waitFor();
    const pens = await box(page, "#markers");
    assert.ok(pens.x >= 0, "colours fit on screen");
    assert.ok(!overlap(pens, boxes[0]), "colours clear of the toolbox");
    await press("#pen0");
    assert.match(await page.locator("#pen0").getAttribute("class"), /active/);
    await shot(page, name + "-toolbox-pens");
    // Closing the toolbox puts the marker away too.
    await press("#kit");
    await settled(page);
    for (const id of tools) assert.ok(await page.locator("#" + id).isHidden());
    assert.ok(await page.locator("#pen0").isHidden());
    assert.equal(await page.evaluate(() => document.querySelector("#pen0.active")), null);
    assert.ok(!(await kit.getAttribute("class"))?.includes("busy"));

    // Travel time folds the toolbox away and leaves a dot on it.
    await press("#kit");
    await settled(page);
    await press("#clock");
    await page.locator("#reach").getByText("Tap a spot").waitFor();
    await settled(page);
    assert.ok(await page.locator("#clock").isHidden());
    assert.match(await kit.getAttribute("class"), /busy/);
    await press("#reachOff");
    assert.ok(!(await kit.getAttribute("class"))?.includes("busy"));

    // A tap on the map folds it away.
    await press("#kit");
    await settled(page);
    const m = await box(page, "#map");
    const [x, y] = [m.x + m.width * 0.3, m.y + m.height * 0.3];
    if (opts.hasTouch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await settled(page);
    assert.equal(await kit.getAttribute("aria-expanded"), "false");
    assert.ok(await page.locator("#plus").isHidden());

    assert.deepEqual(errors, []);
    await page.close();
  });

// The Build…Money panel folds into one button at the bottom left.
for (const [name, opts] of [
  ["PC", {}],
  ["phone", phone],
])
  test(name + ": the panel folds into a bottom-left button and back", async () => {
    const { page, errors } = await open(opts);
    const press = (sel) => (opts.hasTouch ? page.tap(sel) : page.click(sel));
    const deck = page.locator("#deck");
    const aside = page.locator("aside");
    const still = () =>
      page.waitForFunction(
        () => !document.querySelector("aside").getAnimations().some((a) => a.playState === "running"),
      );
    assert.ok(await aside.isVisible());
    assert.equal(await deck.getAttribute("aria-expanded"), "true");
    // The button sits at the bottom left, clear of the panel.
    const map = await box(page, "#map");
    const b = await box(page, "#deck");
    const a = await box(page, "aside");
    assert.ok(b.x < map.x + 30 && b.y + b.height > map.y + map.height - 40, "bottom left");
    assert.ok(!overlap(a, b), "panel clear of its button");
    const kitOpen = await box(page, "#kit");

    // Fold: it animates away, and the whole map is free.
    await page.locator("#coachSkip").click();
    await press("#deck");
    assert.ok(
      (await page.evaluate(() => document.querySelector("aside").getAnimations().length)) > 0,
      "folding animates",
    );
    await still();
    assert.ok(await aside.isHidden());
    assert.equal(await deck.getAttribute("aria-expanded"), "false");
    assert.equal(await deck.getAttribute("title"), "Open Build");
    if (name === "phone") {
      // The toolbox drops to the corner once the panel is gone.
      await page.waitForFunction(
        (y) => document.querySelector("#kit").getBoundingClientRect().y > y + 100,
        kitOpen.y,
      );
      const k = await box(page, "#kit");
      assert.ok(Math.abs(k.y + k.height - (b.y + b.height)) < 4, "toolbox level with the panel button");
    }
    await shot(page, name + "-panel-folded");

    // Open again on the same tab, with its content.
    await press("#deck");
    await still();
    assert.ok(await aside.isVisible());
    assert.match(await page.locator("#tab0").getAttribute("class"), /active/);
    await page.locator("#panel h2").first().waitFor();
    // A second tap on the open tab folds it too.
    await press("#tab0");
    await still();
    assert.ok(await aside.isHidden());

    // It stays folded next visit.
    await page.reload();
    await page.waitForFunction(() => document.querySelector("#notice")?.hidden, null, {
      timeout: 180000,
    });
    await still();
    assert.ok(await aside.isHidden(), "stays folded after a reload");
    await press("#deck");
    await still();
    assert.ok(await aside.isVisible());

    assert.deepEqual(errors, []);
    await page.close();
  });
