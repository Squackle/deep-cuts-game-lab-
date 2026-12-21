// Headless check of the Right of Way money screens: ledger, borrowing, fare
// recovery, station premium and selling. Serves nothing itself; pass the game URL.
// PLAYWRIGHT_MODULE points at playwright-core's index.mjs.
import assert from "node:assert/strict";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const url = process.argv[2] || "http://127.0.0.1:4183/right-of-way/";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("dialog", (d) => d.accept());
await page.addInitScript(() => {
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  localStorage.setItem("right-of-way.tx.1.coach", "done");
  const bus = [[0, 800], [0, -300], [600, -1300], [1250, -2250], [900, -3600], [600, -5000]];
  localStorage.setItem(
    "right-of-way.tx.1",
    JSON.stringify({
      cash: 3,
      owned: ["-1,-1", "0,-1", "-1,0", "0,0", "0,-2", "1,-2", "0,-3", "1,-3", "0,-4", "1,-4", "0,-5", "1,-5", "0,-6", "1,-6", "1,-7"],
      lines: [
        { mode: 0, fare: 2.5, method: "road", points: bus, cost: 10, opened: 0 },
        { mode: 0, fare: 0, method: "road", points: [[-1250, -750], [0, 0], [4000, 2500]], cost: 6, opened: 0 },
        { mode: 3, fare: 4, method: "surface", points: [[6200, -26700], [750, -18250], [1750, -14250], [0, 0]], cost: 900, opened: 2 },
      ],
      sites: [{
        p: [300, -300], ring: [[200, -400], [400, -400], [400, -200], [200, -200]], phase: "open",
        name: "Mixed use", plan: { use: 3, stories: 6, coverage: 60, share: 70 }, rent: 0.4,
        occupancy: 0.9, term: 12, residents: 100, jobs: 100, homes: 80, spent: 100, land: 3, cost: 3.3,
      }],
      stations: [], drawings: [], month: 32, bonus: false, coached: true, seen: true,
    }),
  );
});
await page.goto(url);
await page.waitForFunction(() => /\$/.test(document.getElementById("cash")?.textContent), null, { timeout: 90000 });
// Close any first-visit guide or coach that covers the panel.
await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
await page.locator("#tab1").click();
const ledger = await page.locator("#panel").innerText();
console.log(ledger.slice(0, 900));
for (const text of ["Ride grants", "Build grants", "Debt", "Fares cover", "no grant"])
  assert.ok(ledger.includes(text), "ledger shows " + text);
assert.ok(!/Transit grants/.test(ledger));
assert.match(ledger, /Fares cover\s*\d+% · (full|partial) grant/);
const before = await page.locator("#cash").innerText();
await page.locator("#borrow").click();
const after = await page.locator("#cash").innerText();
assert.notEqual(before, after, "borrowing adds cash");
assert.match(await page.locator("#panel").innerText(), /Interest/);
await page.locator("#tab3").click();
await page.locator("#portfolio").click();
const folio = await page.locator("#panel").innerText();
console.log(folio.slice(0, 500));
assert.match(folio, /Station premium\s*\+\d+%/);
assert.match(folio, /Sell · \$/);
const cash = await page.locator("#cash").innerText();
await page.locator("#sell0").click();
assert.notEqual(await page.locator("#cash").innerText(), cash, "selling adds cash");
assert.match(await page.locator("#panel").innerText(), /Build your first development/);
assert.deepEqual(errors, []);
await browser.close();
console.log("Right of Way money screens OK");
