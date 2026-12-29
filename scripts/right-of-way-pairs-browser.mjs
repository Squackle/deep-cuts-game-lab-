// Right of Way's forecast helpers in headless Chromium, on a server that sends
// the same cross-origin isolation headers as _headers: the page is isolated,
// the game still loads, and a forecast with real helper workers gives exactly
// the numbers of one thread.
//   python3 scripts/serve-isolated.py 4184 &
//   ROW_ROOT=http://127.0.0.1:4184/ node --test scripts/right-of-way-pairs-browser.mjs
import test from "node:test";
import assert from "node:assert/strict";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const root = process.env.ROW_ROOT || "http://127.0.0.1:4184/";

test("isolated page, game loads, helper forecasts match one thread", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto(root + "right-of-way/?play", { waitUntil: "load" });
    assert.equal(await page.evaluate(() => self.crossOriginIsolated), true);
    await page.waitForTimeout(4000);
    assert.equal(await page.locator("canvas").count() > 0, true);
    assert.deepEqual(errors.filter((e) => /blocked|Cross-Origin|COEP|CORP/i.test(e)), []);
    // Time the forecast on a quiet isolated page, away from the running game.
    await page.goto(root + "scripts/", { waitUntil: "load" });
    const r = await page.evaluate(
      (probe) =>
        new Promise((ok, fail) => {
          const w = new Worker(probe, { type: "module" });
          w.onmessage = (e) => ok(e.data);
          w.onerror = (e) => fail(new Error(e.message || "probe failed"));
        }),
      root + "scripts/right-of-way-pairs-probe.mjs",
    );
    console.log(JSON.stringify(r));
    assert.equal(r.isolated, true);
    assert.equal(r.helpers, 2, "both helpers answered");
    assert.equal(r.same, true, "same forecast with helpers");
  } finally {
    await browser.close();
  }
});
