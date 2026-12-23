// Headless check of rush hour in Right of Way: the day clock beside the date,
// the Lines tab's rush hour bars, lateness and breakdowns on a packed line,
// and the map still drawing while the day runs. Serves nothing itself; pass
// the game URL. PLAYWRIGHT_MODULE points at playwright-core's index.mjs;
// CHROME_PATH may point at a local Chromium.
import assert from "node:assert/strict";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const url = process.argv[2] || "http://127.0.0.1:4183/right-of-way/";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: process.env.CHROME_PATH ? ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : [],
});
// A free bus through downtown every 22.5 minutes: packed at rush hour. Worn, so it
// breaks down now and then.
const seed = () => {
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  localStorage.setItem("right-of-way.tx.1.coach", "done");
  const bus = [],
    owned = [];
  for (let y = -9000; y <= 9000; y += 1000) bus.push([0, y]);
  for (let x = -30; x < 10; x++) for (let y = -10; y < 30; y++) owned.push(x + "," + y);
  localStorage.setItem(
    "right-of-way.tx.1",
    JSON.stringify({
      cash: 500,
      owned,
      lines: [{ mode: 0, fare: 0, method: "road", points: bus, cost: 10, opened: -400, renewed: -400, every: 22.5 }],
      sites: [],
      stations: [],
      drawings: [],
      month: 200,
      bonus: true,
      coached: true,
      seen: true,
    }),
  );
};
async function open(viewport) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("dialog", (d) => d.accept());
  await page.addInitScript(seed);
  await page.goto(url);
  await page.waitForFunction(() => /\$/.test(document.getElementById("cash")?.textContent), null, {
    timeout: 90000,
  });
  await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
  return { page, errors };
}

{
  const { page, errors } = await open({ width: 1280, height: 860 });
  // Lines tab: rush hour bars with an amber busiest hour, lateness and breakdowns.
  await page.click("#tab1");
  assert.equal(await page.locator(".rush .bars i").count(), 0, "rush bars stay behind Details");
  await page.click("#details");
  await page.waitForSelector(".rush .bars i");
  const rush = await page.evaluate(() => ({
    bars: document.querySelectorAll(".rush .bars i").length,
    hot: document.querySelectorAll(".rush .bars i.hot").length,
    rows: [...document.querySelectorAll("aside .row")].map((r) => r.textContent.trim()),
  }));
  assert.equal(rush.bars, 16);
  assert.ok(rush.hot >= 2, "the rush hours run near full");
  assert.ok(rush.rows.some((t) => /^Rush hour\s*\d+%$/.test(t)), rush.rows.join(" | "));
  assert.ok(rush.rows.some((t) => /^Late\s*\+\d+\.\d min$/.test(t)), rush.rows.join(" | "));
  assert.ok(rush.rows.some((t) => /^Breakdowns/.test(t)), rush.rows.join(" | "));
  // The day clock shows a time from the start of the service day.
  await page.waitForFunction(() => /\d:\d\d/.test(document.getElementById("hour")?.textContent || ""));
  const first = await page.textContent("#hour");
  // Run the game: the time of day moves on.
  await page.click("#sp2");
  await page.waitForFunction((t) => document.getElementById("hour").textContent !== t, first, {
    timeout: 90000,
  });
  // A few months on, the packed line has run late into its timetable.
  await page.waitForFunction(
    () => JSON.parse(localStorage.getItem("right-of-way.tx.1") || "{}").lines?.[0]?.late > 0,
    null,
    { timeout: 90000 },
  );
  await page.click("#sp0");
  const shot = await page.screenshot({ clip: { x: 0, y: 0, width: 1280, height: 860 } });
  if (process.env.SHOT_LOG) console.log("SHOT rush-pc " + shot.toString("base64"));
  if (process.env.SHOTS) (await import("node:fs")).writeFileSync(process.env.SHOTS + "/rush-pc.png", shot);
  assert.deepEqual(errors, []);
  await page.close();
}
{
  // Phone: the dial fits in the header without its text.
  const { page, errors } = await open({ width: 390, height: 844 });
  await page.waitForFunction(() => document.querySelector("#hour svg"));
  const box = await page.evaluate(() => {
    const h = document.getElementById("hour").getBoundingClientRect(),
      head = document.querySelector("header").getBoundingClientRect(),
      text = getComputedStyle(document.querySelector("#hour span")).display;
    return { right: h.right, width: head.width, text };
  });
  assert.equal(box.text, "none");
  assert.ok(box.right <= box.width, JSON.stringify(box));
  const shot = await page.screenshot();
  if (process.env.SHOTS) (await import("node:fs")).writeFileSync(process.env.SHOTS + "/rush-phone.png", shot);
  assert.deepEqual(errors, []);
  await page.close();
}
await browser.close();
console.log("rush hour browser check passed");
