// Right of Way first visit in a real browser, at PC and phone sizes: the coach
// walks a new player to an open line, then goals, the ride counter and the
// phone layout are checked. Screenshots go to RIGHT_OF_WAY_SHOTS when set.
// Local static server only; never contacts the live site.
import assert from "node:assert/strict";
import { test, before, after } from "node:test";
import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { readdir, mkdir } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright-core"
);
const root = fileURLToPath(new URL("../", import.meta.url));
const shots = process.env.RIGHT_OF_WAY_SHOTS;
const types = {
  ".html": "text/html",
  ".mjs": "text/javascript",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
};
let server, base, browser;
before(async () => {
  // Serve a fixed list of files so no request path reaches the file system.
  const files = new Map();
  for (const name of await readdir(join(root, "right-of-way")))
    files.set("/right-of-way/" + name, join(root, "right-of-way", name));
  files.set("/right-of-way/", join(root, "right-of-way", "index.html"));
  files.set("/lab/favicon.svg", join(root, "lab", "favicon.svg"));
  server = createServer((req, res) => {
    const path = files.get(req.url.split("?")[0]);
    if (!path) return res.writeHead(404).end();
    res.writeHead(200, {
      "content-type": types[extname(path)] || "application/octet-stream",
    });
    createReadStream(path).pipe(res);
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  base = "http://127.0.0.1:" + server.address().port;
  browser = await chromium.launch();
  if (shots) await mkdir(shots, { recursive: true });
});
after(async () => {
  await browser?.close();
  server?.close();
});

// Road-snapped stations at South Congress and Downtown (world metres).
const stops = [
  [-856, 2404],
  [-58, -311],
];
const sizes = {
  pc: { viewport: { width: 1366, height: 800 } },
  phone: {
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  },
};
for (const [name, options] of Object.entries(sizes))
  test(name + ": coach to first line, goals and layout", async () => {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    // Screenshots: files for the artifact, and a small JPEG in the log when
    // RIGHT_OF_WAY_SHOTS_LOG is set, for reviewers who can't fetch artifacts.
    const shot = async (label) => {
      if (shots)
        await page.screenshot({
          path: join(shots, name + "-" + label + ".png"),
        });
      if (process.env.RIGHT_OF_WAY_SHOTS_LOG) {
        const jpg = await page.screenshot({
          type: "jpeg",
          quality: 45,
          scale: "css",
        });
        console.log(
          "SHOT " + name + "-" + label + " " + jpg.toString("base64"),
        );
      }
    };
    await page.goto(base + "/right-of-way/?play");
    await page.waitForFunction(
      () => document.getElementById("rides").textContent !== "—",
      null,
      { timeout: 30000 },
    );
    // The guide may open for new players; close it to reach the coach.
    if (await page.locator("dialog[open]").count())
      await page.locator("#close").click();
    const coach = page.locator("#coach");
    // One-time hints show once the player hesitates (8 s without input).
    await coach.filter({ hasText: "Expand" }).waitFor();
    assert.doesNotMatch(await coach.innerText(), /\d\/5/);
    assert.match(await page.locator("#rides").innerText(), /0\s*\/\s*1k/);
    await shot("1-coach");

    // Same camera maths as map.mjs go(0): Austin centred at world (0, 0).
    const toScreen = await page.evaluate((stops) => {
      const c = document.getElementById("map").getBoundingClientRect();
      const phone = c.width <= 760;
      const z = Math.min(
        (phone ? c.width * 0.94 : c.width - 340) / 8800,
        c.height / 8500,
      );
      const cx = phone ? c.width / 2 : (c.width + 320) / 2,
        cy = c.height * (phone ? 0.37 : 0.5);
      return stops.map(([a, b]) => [c.left + cx + a * z, c.top + cy + b * z]);
    }, stops);
    const tap = ([x, y]) =>
      options.hasTouch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
    // A new city has no land: pick the four tiles around downtown in
    // Expand, free (the first 5 are).
    assert.ok(await page.locator("#tab2.glow").count(), "Expand is highlighted");
    await page.locator("#tab2").click();
    const tiles = await page.evaluate((pts) => {
      const c = document.getElementById("map").getBoundingClientRect();
      const phone = c.width <= 760;
      const z = Math.min((phone ? c.width * 0.94 : c.width - 340) / 8800, c.height / 8500);
      const cx = phone ? c.width / 2 : (c.width + 320) / 2,
        cy = c.height * (phone ? 0.37 : 0.5);
      return pts.map(([a, b]) => [c.left + cx + a * z, c.top + cy + b * z]);
    }, [[-600, -600], [600, -600], [-600, 600], [600, 600]]);
    for (const p of tiles) await tap(p);
    const buy = page.locator("#buy");
    await buy.filter({ hasText: "Free" }).waitFor();
    await buy.click();
    const land = await page.evaluate(() => JSON.parse(localStorage.getItem("right-of-way.tx.1") || "{}"));
    assert.deepEqual([land.owned?.length, land.free, land.cash], [4, 1, 850], "four free tiles");
    await page.locator("#tab0").click();
    await coach.filter({ hasText: "plan 2 stations" }).waitFor();
    for (const p of toScreen) await tap(p);
    await coach.filter({ hasText: "Tap Connect" }).waitFor();
    assert.ok(
      await page.locator("#connect.glow").count(),
      "Connect is highlighted",
    );
    await page.locator("#connect").click();
    await tap(toScreen[0]);
    // PC: hovering the next station shows riders gained, profit a month
    // and payback beside the pointer, before the tap.
    if (!options.hasTouch) {
      await page.mouse.move(toScreen[1][0] + 20, toScreen[1][1] + 20);
      await page.mouse.move(...toScreen[1], { steps: 4 });
      await page
        .locator("#gain")
        .filter({ hasText: /^\+[\d,]+ · [+−]\$[\d.,]+[kM]\/mo · (\d|–)/ })
        .waitFor({ timeout: 20000 });
      await shot("2a-hover");
    }
    await tap(toScreen[1]);
    const open = page.locator("#open");
    await open.waitFor();
    await coach.filter({ hasText: "Tap Build" }).waitFor();
    // The estimate arrives from the background forecast worker.
    await page
      .locator("#openRides")
      .filter({ hasText: /\d.*rides/ })
      .waitFor();
    // Riders, profit a month and payback fill in from the same forecast,
    // in one row that fits the panel at both sizes.
    await page
      .locator("#payback")
      .filter({ hasText: /\d|–/ })
      .waitFor({ timeout: 20000 });
    assert.match(await page.locator("#pred").innerText(), /^[\d,]+$/);
    assert.match(
      await page.locator("#profit").innerText(),
      /^[+−]\$[\d.,]+[kM]$/,
    );
    assert.match(
      await page.locator("#payback").innerText(),
      /^(\d[\d.]* (y|mo)|100\+ y)$/,
    );
    assert.match(await page.locator("#split").innerText(), /vehicles/);
    const row = await page.locator(".outlook").boundingBox(),
      side = await page.locator("aside").boundingBox();
    assert.ok(row.x + row.width <= side.x + side.width + 1, "outlook fits");
    console.log(
      name,
      "outlook",
      await page.locator(".outlook").innerText(),
      "|",
      await page.locator("#split").innerText(),
    );
    await open.scrollIntoViewIfNeeded();
    await shot("2-ready");
    // The estimate rides inside the sticky Open button, so it stays visible.
    const box = await open.boundingBox(),
      aside = await page.locator("aside").boundingBox();
    assert.ok(box.y + box.height <= aside.y + aside.height + 1);

    // Build, then confirm: the line is built before it carries riders.
    await open.click();
    await page.locator("#confirmBox").waitFor();
    await shot("2b-confirm");
    await open.click();
    await page.locator("#sp2").click();
    await coach.filter({ hasText: /Built|Building/ }).waitFor();
    // Once built, put it on a new line from the Lines tab.
    const use = page.locator("#use");
    await use.waitFor({ timeout: 20000 });
    await page.locator("#sp0").click();
    await shot("2c-built");
    await use.click();
    await page.locator("#sp2").click();
    await coach.waitFor({ state: "hidden" });
    // Each hint is remembered on the device, so it never shows again.
    assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem("right-of-way.hints"))).length, 5);
    const goal = page.locator("#goal");
    await goal.waitFor({ timeout: 10000 });
    // No deadline: the chip shows the reward, with ⚡ while a speed bonus is left.
    assert.match(await goal.innerText(), /\+\$/);
    assert.doesNotMatch(await goal.innerText(), /\d mo\b/);
    await page.waitForTimeout(2500);
    await page.locator("#sp0").click();
    await shot("3-playing");
    // Opening a line switches to the Lines tab; a second tap would fold it.
    if (!(await page.locator("#tab1.active").count()))
      await page.locator("#tab1").click();
    await page.locator(".ladder .next").waitFor();
    // Seven grant steps, then stars at 150k, 250k and 400k.
    assert.equal(await page.locator(".ladder span").count(), 10);
    await shot("4-lines");

    // Pens wait behind the toolbox, then the pencil.
    const pen = page.locator("#pen0");
    assert.ok(await pen.isHidden(), "pens fold into the toolbox");
    await page.locator("#kit").click();
    await page.locator("#pens").click();
    await pen.waitFor();
    if (name === "phone") await shot("5-pens");

    const saved = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("right-of-way.tx.1")),
    );
    assert.equal(saved.coached, true);
    assert.ok(saved.lines[0].opened >= 1, "opens once built");
    assert.ok(saved.goal);
    // First challenge shows its progress next to the reward.
    assert.match(await goal.innerText(), /\d\/1\.5k/);

    // Place goals: a real place, how far off it is, and a tap shows it.
    await page.addInitScript(() => {
      const seed = sessionStorage.getItem("seed");
      if (seed) {
        localStorage.setItem("right-of-way.tx.1", seed);
        sessionStorage.removeItem("seed");
      }
    });
    const placed = async (g, text, prog) => {
      await page.evaluate((v) => {
        const s = JSON.parse(localStorage.getItem("right-of-way.tx.1"));
        s.goal = {
          ...v,
          start: s.month,
          reward: 20,
          base: { owned: s.owned.length, lines: s.lines.length, sites: 0 },
        };
        // The page saves on the way out, so the seeded save is written by the
        // init script below once the next page starts.
        sessionStorage.setItem("seed", JSON.stringify(s));
      }, g);
      await page.reload();
      await page.waitForFunction(
        () => document.getElementById("rides").textContent !== "—",
        null,
        { timeout: 30000 },
      );
      if (await page.locator("dialog[open]").count())
        await page.locator("#close").click();
      await goal.filter({ hasText: text }).waitFor({ timeout: 10000 });
      await goal.filter({ hasText: prog }).waitFor({ timeout: 10000 });
      assert.equal(await goal.evaluate((el) => el.style.cursor), "pointer");
      await goal.click();
    };
    await placed(
      { n: 1, id: "town", place: { name: "Mueller", p: [3950, -3450] } },
      "Reach Mueller",
      /\d(\.\d)? km/,
    );
    await shot("6-place-goal");
    // Jobs in 30 minutes are counted in the page from the line just built.
    await placed(
      {
        n: 7,
        id: "jobs",
        place: { name: "Downtown", p: [-10, -300] },
        target: 5e6,
      },
      "jobs in 30 min",
      /\d+(\.\d)?k\/5M/,
    );
    await shot("7-jobs-goal");
    assert.deepEqual(errors, []);
    await context.close();
  });
