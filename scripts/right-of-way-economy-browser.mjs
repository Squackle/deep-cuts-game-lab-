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
        { mode: 0, fare: 0, method: "road", points: [[-1250, -750], [0, 0], [4000, 2500]], cost: 6, opened: 0, renewed: -200 },
        { mode: 3, fare: 4, method: "surface", points: [[6200, -26700], [750, -18250], [1750, -14250], [0, 0]], cost: 900, opened: 2 },
      ],
      // A current save: its sites aren't redrawn at the streets on load.
      streetSplit: 1,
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
// Lines tab: each line's fare cover and the ride grant it earns per ride.
await page.locator("#tab1").click();
await page.locator("#details").click();
const linesTab = await page.locator("#panel").innerText();
assert.match(linesTab, /Fares cover\s*\d+% · grant \$\d+\.\d\d\/ride/);
assert.ok(linesTab.includes("grant $0.00/ride"), "the free bus earns no grant");
// Money tab: monthly picture, in and out, debt and an account per line.
await page.locator("#tab4").click();
if (!(await page.locator("#borrow").count())) await page.locator("#details").click();
const ledger = await page.locator("#panel").innerText();
console.log(ledger.slice(0, 900));
for (const text of ["Ride grants", "Build grants", "Fares", "Running lines", "per month", "fares cover", "Borrow"])
  assert.ok(ledger.toLowerCase().includes(text.toLowerCase()), "money tab shows " + text);
assert.equal(await page.locator(".acct:not(.head)").count(), 3, "one account per line");
const aside = await page.locator("aside").boundingBox();
assert.ok(aside.width > 500, "money tab widens the panel on computers");
assert.ok(await page.locator(".acct.head").isVisible(), "table headings on computers");
const before = await page.locator("#cash").innerText();
await page.locator("#borrow").click();
const after = await page.locator("#cash").innerText();
assert.notEqual(before, after, "borrowing adds cash");
assert.match(await page.locator("#panel").innerText(), /Interest/);
// Lines tab again, with borrowed cash: a bus line 19 years old is worn: its condition shows, and renewing it pays
// and restarts its clock.
await page.locator("#tab1").click();
assert.match(await page.locator("#panel").innerText(), /Condition\s*7\d%/);
assert.equal(await page.locator("#renew1").count(), 1, "the worn line can be renewed");
assert.equal(await page.locator("#renew0").count(), 0, "a line like new has nothing to renew");
const cash0 = await page.locator("#cash").innerText();
await page.locator("#renew1").click();
await page.waitForFunction(() => JSON.parse(localStorage.getItem("right-of-way.tx.1")).lines[1].renewed >= 32, null, { timeout: 10000 });
assert.notEqual(await page.locator("#cash").innerText(), cash0, "renewing costs money");
assert.equal(await page.locator("#renew1").count(), 0, "a renewed line is like new");
await page.locator("#tab4").click();
// Per-line fare: + raises it by one step and the forecast follows.
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("right-of-way.tx.1")));
assert.equal(await page.locator("#mf0").inputValue(), "2.50");
const profit0 = await page.locator(".acct:not(.head) .pf").first().innerText();
await page.locator("#fu0").click();
await page.locator("#fu0").click();
assert.equal(await page.locator("#mf0").inputValue(), "3.00");
await page.waitForFunction(() => JSON.parse(localStorage.getItem("right-of-way.tx.1")).lines[0].fare === 3, null, { timeout: 10000 });
await page.waitForFunction((p) => document.querySelector(".acct:not(.head) .pf")?.textContent !== p, profit0, { timeout: 10000 });
assert.equal((await saved()).lines[1].fare, 0, "other lines keep their fare");
// Typed fare.
await page.locator("#mf1").fill("1.75");
await page.locator("#mf1").press("Enter");
await page.locator("#mf1").blur();
await page.waitForFunction(() => JSON.parse(localStorage.getItem("right-of-way.tx.1")).lines[1].fare === 1.75, null, { timeout: 10000 });
// Fare test: forecasts each fare, marks the best and applies it.
await page.locator("#ft0").click();
await page.locator(".faretest svg circle.money").waitFor({ timeout: 30000 });
await page.locator("#pickMoney").waitFor();
if (await page.locator("#pickMoney").isEnabled()) {
  const pick = (await page.locator("#pickMoney").innerText()).match(/\$(\d+\.\d\d)/)[1];
  await page.locator("#pickMoney").click();
  await page.waitForFunction((f) => JSON.parse(localStorage.getItem("right-of-way.tx.1")).lines[0].fare === f, +pick, { timeout: 10000 });
}
// History: months pass and the chart appears.
await page.locator("#sp2").click();
await page.waitForFunction(() => JSON.parse(localStorage.getItem("right-of-way.tx.1")).ledger?.length >= 2, null, { timeout: 20000 });
await page.locator("#sp0").click();
await page.locator("#panel svg.chart polyline").first().waitFor({ timeout: 10000 });
await page.locator("#mvcash").click();
await page.locator("#panel svg.chart polyline.cash").waitFor();
await page.locator("#mvrides").click();
await page.locator("#panel svg.chart polyline.rides").waitFor();
const book = (await saved()).ledger.at(-1);
assert.ok(Number.isFinite(book.net) && Number.isFinite(book.cash), "ledger entries are numbers");
// The monthly net in the header opens Money from any tab.
await page.locator("#tab0").click();
await page.locator("#net").click();
assert.ok(await page.locator("#tab4.active").count(), "header net opens Money");
await page.locator("#tab3").click();
// Develop tab: open developments by kind with what each nets a month.
const glance = await page.locator("#glance").innerText();
assert.match(glance, /1\s*Mixed use\s*[+−]\$/i);
assert.match(await page.locator("#panel").innerText(), /Net \/ month/);
await page.locator("#portfolio").click();
const folio = await page.locator("#panel").innerText();
console.log(folio.slice(0, 500));
assert.match(folio, /Station premium\s*\+\d+%/);
for (const text of ["Upkeep", "Property tax", "Rent market", "Station area"])
  assert.ok(folio.includes(text), "portfolio shows " + text);
assert.match(folio, /Station area\s*\d+%/);
assert.ok(await page.locator("#panel .afill i").count(), "station area bar");
assert.match(folio, /Sell · \$/);
const cash = await page.locator("#cash").innerText();
await page.locator("#sell0").click();
assert.notEqual(await page.locator("#cash").innerText(), cash, "selling adds cash");
assert.match(await page.locator("#panel").innerText(), /Build your first development/);
assert.deepEqual(errors, []);
// Phone: five tabs fit, and the Money tab has no sideways scrolling.
let phone = await browser.newPage({ viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true });
phone.on("pageerror", (e) => errors.push(String(e)));
const game = await page.evaluate(() => localStorage.getItem("right-of-way.tx.1"));
await phone.addInitScript((g) => {
  localStorage.setItem("right-of-way.tx.1.coach", "done");
  if (!localStorage.getItem("right-of-way.tx.1")) localStorage.setItem("right-of-way.tx.1", g);
}, game);
await phone.goto(url);
await phone.waitForFunction(() => /\$/.test(document.getElementById("cash")?.textContent), null, { timeout: 90000 });
await phone.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
await phone.locator("#tab4").tap();
await phone.locator(".acct:not(.head)").first().waitFor();
const fit = await phone.evaluate(() => {
  const nav = document.getElementById("tabs"),
    panel = document.getElementById("panel");
  return {
    nav: nav.scrollWidth <= nav.clientWidth + 1,
    panel: panel.scrollWidth <= panel.clientWidth + 1,
    head: getComputedStyle(document.querySelector(".acct.head")).display,
  };
});
assert.deepEqual(fit, { nav: true, panel: true, head: "none" });
await phone.locator("#fu0").tap();
assert.notEqual(await phone.locator("#mf0").inputValue(), "", "fare stepper works by tap");
assert.deepEqual(errors, []);
// Next grant at 10k with fares under 17% of running costs: a padlock shows
// fares now against the 17% needed, in the header and on the ladder.
// A fresh phone, since the open page saves its own game when it unloads.
const held = JSON.parse(await phone.evaluate(() => localStorage.getItem("right-of-way.tx.1")));
held.reached = [1000, 2500, 5000];
for (const l of held.lines) l.fare = 0;
await phone.close();
phone = await browser.newPage({ viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true });
phone.on("pageerror", (e) => errors.push(String(e)));
await phone.addInitScript((g) => {
  localStorage.setItem("right-of-way.tx.1.coach", "done");
  if (!sessionStorage.getItem("held")) {
    sessionStorage.setItem("held", "1");
    localStorage.setItem("right-of-way.tx.1", g);
  }
}, JSON.stringify(held));
await phone.goto(url);
await phone.waitForFunction(() => document.querySelector(".stat .gate"), null, { timeout: 90000 });
assert.match(await phone.locator(".stat .gate").innerText(), /^\s*0\/17%\s*$/);
assert.ok(await phone.locator("#goalbar.held").count(), "held grant colours the bar");
const title = await phone.locator("#rides").evaluate((e) => e.parentNode.title);
assert.match(title, /fares covering 17% of running costs, now 0%/);
await phone.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
await phone.locator("#tab1").tap();
await phone.locator("#details").tap();
assert.match(await phone.locator(".ladder .next").innerText(), /17% fares/i);
await phone.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + "/gate.png" : "/tmp/row-gate.png" });
assert.deepEqual(errors, []);
await browser.close();
console.log("Right of Way money screens OK");
