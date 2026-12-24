// Right of Way watch mode in headless Chromium: the eye in the header opens a
// city the computer plays on its own (?watch), with the panels tucked away;
// it starts building and opens a line by itself, your city save is not
// touched, and the eye takes you back. ROW_URL may be the live Game Lab.
//   ROW_URL=http://127.0.0.1:4190/right-of-way/ node --test scripts/right-of-way-watch-browser.mjs
// PLAYWRIGHT_MODULE points at playwright-core's index.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const url = process.env.ROW_URL || "http://127.0.0.1:4190/right-of-way/";
const CAREER = "right-of-way.tx.1",
  WATCH = "right-of-way.watch.3";
const city = JSON.stringify({
  cash: 123,
  owned: ["-1,-1", "0,-1", "-1,0", "0,0"],
  lines: [],
  sites: [],
  drawings: [],
  month: 9,
  bonus: false,
  coached: true,
  stations: [],
});

// The live Lab sits behind Cloudflare Access: CI's service token goes only
// to the Lab's own origin.
const access =
  process.env.CF_ACCESS_CLIENT_ID && process.env.CF_ACCESS_CLIENT_SECRET
    ? {
        "CF-Access-Client-Id": process.env.CF_ACCESS_CLIENT_ID,
        "CF-Access-Client-Secret": process.env.CF_ACCESS_CLIENT_SECRET,
      }
    : null;
let browser;
test.before(async () => (browser = await chromium.launch()));
test.after(() => browser?.close());
const ready = (page) =>
  page.waitForFunction(() => /\d/.test(document.querySelector("#rides")?.textContent || ""), null, {
    timeout: 180000,
  });
const watched = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), WATCH);
const shot = async (page, name) => {
  if (!process.env.ROW_SHOTS) return;
  mkdirSync(process.env.ROW_SHOTS, { recursive: true });
  await page.screenshot({ path: process.env.ROW_SHOTS + "/" + name + ".png" });
  if (process.env.ROW_SHOTS_LOG) {
    const jpg = await page.screenshot({ type: "jpeg", quality: 55 });
    console.log("SHOT " + name + " " + jpg.toString("base64"));
  }
};

for (const [name, viewport] of [
  ["computer", { width: 1280, height: 800 }],
  ["phone", { width: 390, height: 844 }],
])
  test(name + ": watch mode plays a city of its own", { timeout: 600000 }, async () => {
    const context = await browser.newContext({ viewport });
    if (access)
      await context.route(new URL(url).origin + "/**", (route) =>
        route.continue({ headers: { ...route.request().headers(), ...access } }),
      );
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(
      ([k, v]) => {
        if (!sessionStorage.getItem("seeded"))
          localStorage.clear(), localStorage.setItem(k, v), sessionStorage.setItem("seeded", "1");
      },
      [CAREER, city],
    );
    await page.goto(url + "?play");
    await ready(page);
    // From your own city the eye asks first: take over this city, or its own.
    await page.click("#watch");
    await page.locator("#takeBox").waitFor();
    await Promise.all([page.waitForEvent("load"), page.click("#takeOwn")]);
    assert.match(page.url(), /\?watch$/);
    await ready(page);
    // Only the map and the small bar: no panel, toolbox, logo or speed.
    for (const sel of ["aside", "#toolbox", ".logo", "#sandbox"])
      assert.equal(await page.locator(sel).isVisible(), false, sel + " is tucked away");
    // The menu (guide, settings, data export) stays in every mode.
    for (const sel of ["#watch", "#ledger", "#speed", "#sound", "#help", "#cash", "#rides", "#date", "#layers"])
      assert.ok(await page.locator(sel).isVisible(), sel + " shows");
    for (const sel of ["#watch", "#ledger", "#sound", "#help"]) {
      const b = await page.locator(sel).boundingBox();
      assert.ok(b.x >= 0 && b.x + b.width <= viewport.width, sel + " on screen");
    }
    assert.equal(await page.locator("dialog[open]").count(), 0, "no guide");
    // The treasury's label carries what the computer has spent so far.
    assert.match(await page.locator("#cash").evaluate((b) => b.previousElementSibling.textContent), /spent/);
    // The computer starts building straight away and opens a line by itself.
    const why = async () => JSON.stringify([await page.evaluate(() => window.__rightOfWayWatch?.()), errors]);
    await page.waitForTimeout(8000);
    console.log("watch after 8 s: " + (await why()));
    await page.waitForFunction((k) => JSON.parse(localStorage.getItem(k) || "{}").works?.length > 0 || JSON.parse(localStorage.getItem(k) || "{}").lines?.length > 0, WATCH, { timeout: 30000 });
    await shot(page, "watch-" + name + "-building");
    await page.waitForFunction((k) => JSON.parse(localStorage.getItem(k) || "{}").lines?.length > 0, WATCH, {
      timeout: 120000,
    });
    const w = await watched(page);
    assert.ok(w.month > 0, "time runs on its own");
    assert.ok(w.cash < 850 + 500, "it spends its own money");
    await shot(page, "watch-" + name + "-open");
    // Thinking: the main goal (jobs in 45 minutes), the bars it must meet
    // and what the computer does next.
    const think = page.locator("#think");
    assert.ok(await think.isVisible(), "thinking panel shows");
    await page.waitForFunction(() => document.querySelectorAll("#think .aims li").length >= 5, null, { timeout: 60000 });
    assert.match(await think.innerText(), /Jobs in 45 min[\s\S]*\d+k[\s\S]*Region served[\s\S]*Cities[\s\S]*Austin–San Antonio[\s\S]*Net/i);
    assert.match(await think.innerText(), /Building|No line|Saving|Weighing/);
    const tb = await think.boundingBox(),
      hb = await page.locator("header").boundingBox();
    assert.ok(tb.y >= hb.y + hb.height - 1 || tb.x + tb.width <= hb.x + 1, "clear of the bar");
    // Finances: the Money tab opens to read, and closes again.
    await page.click("#ledger");
    await page.locator("aside").waitFor();
    assert.match(await page.locator("#panel").innerText(), /\$/);
    assert.equal(await page.locator("#tabs").isVisible(), false);
    await shot(page, "watch-" + name + "-money");
    await page.click("#ledger");
    await page.locator("aside").waitFor({ state: "hidden" });
    // Speed: pause holds the month, fast plays on.
    await page.click("#sp0");
    // The month from the page itself: watch saves only every few seconds.
    const month = () => page.evaluate(() => window.__rightOfWayWatch().month);
    const held = await month();
    await page.waitForTimeout(2500);
    assert.equal(await month(), held, "paused");
    await page.click("#sp2");
    // Elevation from Layers: shaded hills, and it stays smooth with it on.
    await page.click("#layers");
    await page.check("#relief");
    await page.click("#layers");
    await page.waitForTimeout(500);
    await shot(page, "watch-" + name + "-elevation");
    // Smooth (Logan: "buttery smooth, like 60 frames per second. OK, maybe
    // like 45"): frame times over 20 s at full speed while the computer
    // plans, builds and opens blocks. Long frames are stutters.
    await page.evaluate(() => {
      const f = (window.__frames = []);
      let last = performance.now();
      const tick = (now) => {
        f.push(now - last);
        last = now;
        if (f.length < 100000) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await page.waitForTimeout(20000);
    const frames = await page.evaluate(() => window.__frames.slice(1).sort((a, b) => a - b));
    const pct = (q) => Math.round(frames[Math.floor(q * (frames.length - 1))]),
      slow = frames.filter((v) => v > 50).length / frames.length;
    console.log(
      "FRAMES " + name + ": " + frames.length + " in 20 s, median " + pct(0.5) + " ms, p95 " + pct(0.95) + " ms, max " + Math.round(frames.at(-1)) + " ms, over 50 ms " + (slow * 100).toFixed(1) + "% · " + JSON.stringify(await page.evaluate(() => window.__rightOfWayWatch?.())).slice(0, 700),
    );
    assert.ok(slow < 0.05, "fewer than 5% of frames over 50 ms: " + (slow * 100).toFixed(1) + "%");
    assert.ok(frames.at(-1) < 400, "no long stall: " + Math.round(frames.at(-1)) + " ms");
    if (name === "computer") {
      // Like a developer, it builds by its busy stations, and stays solvent.
      await page.waitForFunction((k) => JSON.parse(localStorage.getItem(k) || "{}").sites?.length > 0, WATCH, {
        timeout: 180000,
      });
      const d = await watched(page);
      assert.ok(d.cash > 0, "cash stays above zero: " + d.cash);
      await shot(page, "watch-computer-develops");
      // Hyperspeed: a 10-year jump runs in well under a minute, then the
      // timelapse chart shows rides, treasury and jobs over those years.
      const from = (await page.evaluate(() => window.__rightOfWayWatch().month)) || 0;
      const t0 = Date.now();
      await page.click("#jump10");
      await page.waitForFunction((m) => window.__rightOfWayWatch().month >= m, from + 100, { timeout: 90000 });
      console.log("HYPER 100 months in " + Math.round((Date.now() - t0) / 1000) + " s");
      await page.waitForFunction(() => document.querySelectorAll("#think .lapse svg").length >= 2, null, { timeout: 20000 });
      await shot(page, "watch-computer-hyper");
    }
    // Your city was not touched.
    const mine = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), CAREER);
    assert.equal(mine.cash, 123);
    assert.equal(mine.lines.length, 0);
    // The eye goes back to your city.
    await Promise.all([page.waitForEvent("load"), page.click("#watch")]);
    assert.doesNotMatch(page.url(), /watch/);
    await ready(page);
    assert.ok(await page.locator(".logo").isVisible());
    assert.deepEqual(errors, []);
    await context.close();
  });

test("computer: the computer takes over your own city after you confirm", { timeout: 600000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  if (access)
    await context.route(new URL(url).origin + "/**", (route) =>
      route.continue({ headers: { ...route.request().headers(), ...access } }),
    );
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // A bus out in the country that nobody rides: the computer closes it.
  const mine = JSON.stringify({
    ...JSON.parse(city),
    cash: 900,
    month: 80,
    nextLine: 2,
    lines: [
      { id: 1, color: "#d1495b", mode: 0, fare: 1.25, method: "road", opened: 0, renewed: 0,
        points: [[-60000, -40000], [-55000, -40000]], legs: [[[-60000, -40000], [-55000, -40000]]] },
    ],
    stations: [{ p: [-60000, -40000] }, { p: [-55000, -40000] }],
  });
  await page.addInitScript(
    ([k, v]) => {
      if (!sessionStorage.getItem("seeded"))
        localStorage.clear(), localStorage.setItem(k, v), sessionStorage.setItem("seeded", "1");
    },
    [CAREER, mine],
  );
  await page.goto(url + "?play");
  await ready(page);
  // Cancel leaves everything as it was.
  await page.click("#watch");
  await page.locator("#takeBox").waitFor();
  assert.match(await page.locator("#takeBox").innerText(), /takes over this city/);
  await page.click("#takeNo");
  assert.equal(await page.locator("#takeBox").isVisible(), false);
  assert.doesNotMatch(page.url(), /watch/);
  // Confirm: a backup first, then the computer plays this city.
  await page.click("#watch");
  await Promise.all([page.waitForEvent("load"), page.click("#takeGo")]);
  assert.match(page.url(), /\?watch=mine$/);
  const backups = await page.evaluate(() => localStorage.getItem("right-of-way.saves.1") || "");
  assert.match(backups, /takeover/, "a backup before it took over");
  await ready(page);
  assert.ok(await page.locator("#think").isVisible(), "thinking panel shows");
  await page.waitForFunction(
    (k) => {
      const v = JSON.parse(localStorage.getItem(k) || "{}");
      return v.takeover && v.month > 80 && !v.lines.some((l) => l.id === 1);
    },
    CAREER,
    { timeout: 120000 },
  );
  assert.match(await page.locator("#think").innerText(), /closed/i, "it says what it closed");
  await shot(page, "watch-takeover");
  await Promise.all([page.waitForEvent("load"), page.click("#watch")]);
  assert.doesNotMatch(page.url(), /watch/);
  await ready(page);
  assert.ok(await page.locator(".logo").isVisible());
  assert.deepEqual(errors, []);
  await context.close();
});

test("computer: a scenario can be taken over too, and the eye goes back to it", { timeout: 600000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  if (access)
    await context.route(new URL(url).origin + "/**", (route) =>
      route.continue({ headers: { ...route.request().headers(), ...access } }),
    );
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("seeded")) localStorage.clear(), sessionStorage.setItem("seeded", "1");
  });
  await page.goto(url + "?real=capmetro");
  await ready(page);
  await page.click("#watch");
  await page.locator("#takeBox").waitFor();
  await Promise.all([page.waitForEvent("load"), page.click("#takeGo")]);
  assert.match(page.url(), /real=capmetro/);
  assert.match(page.url(), /watch=mine/);
  await ready(page);
  assert.ok(await page.locator("#think").isVisible(), "thinking panel shows");
  assert.match(await page.evaluate(() => localStorage.getItem("right-of-way.saves.1") || ""), /takeover/);
  await Promise.all([page.waitForEvent("load"), page.click("#watch")]);
  assert.match(page.url(), /real=capmetro/);
  assert.doesNotMatch(page.url(), /watch/);
  await ready(page);
  assert.deepEqual(errors, []);
  await context.close();
});

test("computer: fifty years at hyperspeed never rebuilds a line it closed", { timeout: 600000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  if (access)
    await context.route(new URL(url).origin + "/**", (route) =>
      route.continue({ headers: { ...route.request().headers(), ...access } }),
    );
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // A rich city, so it builds many lines in 30 years and has lines to judge.
  await page.addInitScript(
    ([k, v]) => {
      if (!sessionStorage.getItem("seeded"))
        localStorage.clear(), localStorage.setItem(k, v), sessionStorage.setItem("seeded", "1");
    },
    [WATCH, JSON.stringify({ ...JSON.parse(city), cash: 20000, month: 0 })],
  );
  await page.goto(url + "?watch");
  await ready(page);
  await page.waitForFunction(() => document.querySelector("#jump50"), null, { timeout: 60000 });
  await page.click("#jump50");
  await page.waitForFunction(() => window.__rightOfWayWatch().month >= 360, null, { timeout: 480000 });
  const w = await page.evaluate(() => window.__rightOfWayWatch());
  const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1500;
  for (const c of w.closed)
    for (const b of w.built)
      assert.ok(
        !(b.month > c.month && ((near(b.a, c.a) && near(b.b, c.b)) || (near(b.a, c.b) && near(b.b, c.a)))),
        "rebuilt a line it closed in month " + c.month,
      );
  console.log("LOOP closed " + w.closed.length + ", built " + w.built.length + ", fare changes " + w.fares + " by month " + w.month + ", cash " + Math.round(w.cash));
  assert.ok(w.built.length >= 5, "it keeps building with money in hand: " + w.built.length);
  // Logan, Dec 23 2026: every line kept the default fare.
  assert.ok(w.fares >= 1, "it tunes fares");
  assert.deepEqual(errors, []);
  await context.close();
});

// Logan's run, Dec 23 2026: a new city built one line in 30 years, and a city
// with $62B kept "saving up": it dropped every idea once priced, so it ran out.
test("computer: a new city keeps building for 30 years at hyperspeed", { timeout: 600000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  if (access)
    await context.route(new URL(url).origin + "/**", (route) =>
      route.continue({ headers: { ...route.request().headers(), ...access } }),
    );
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("seeded")) localStorage.clear(), sessionStorage.setItem("seeded", "1");
  });
  await page.goto(url + "?watch");
  await ready(page);
  await page.waitForFunction(() => document.querySelector("#jump50"), null, { timeout: 60000 });
  await page.click("#jump50");
  await page.waitForFunction(() => window.__rightOfWayWatch().month >= 360, null, { timeout: 480000 });
  const w = await page.evaluate(() => window.__rightOfWayWatch());
  console.log("FRESH built " + w.built.length + ", lines " + w.kinds.length + ", cash " + Math.round(w.cash) + ", debt " + Math.round(w.debt));
  assert.ok(w.built.length >= 4, "it keeps building: " + w.built.length);
  assert.deepEqual(errors, []);
  await context.close();
});

// Logan, Dec 24 2026: VIA taken over ran to −$1.66B by 2034 with buses piled
// on San Antonio. The computer keeps a real network near solvency.
test("computer: a real network it takes over stays near solvency for 10 years", { timeout: 600000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  if (access)
    await context.route(new URL(url).origin + "/**", (route) =>
      route.continue({ headers: { ...route.request().headers(), ...access } }),
    );
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("seeded")) localStorage.clear(), sessionStorage.setItem("seeded", "1");
  });
  await page.goto(url + "?real=via");
  await ready(page);
  // On a phone the eye sits in the ≡ menu: press it by script.
  await page.evaluate(() => document.querySelector("#watch").click());
  await page.locator("#takeBox").waitFor({ state: "attached" });
  await Promise.all([page.waitForEvent("load"), page.evaluate(() => document.querySelector("#takeGo").click())]);
  await ready(page);
  await page.waitForFunction(() => window.__rightOfWayWatch && document.querySelector("#jump10"), null, { timeout: 90000 });
  const start = await page.evaluate(() => window.__rightOfWayWatch());
  const line = (w) => "month " + w.month + " cash " + Math.round(w.cash) + " debt " + Math.round(w.debt) + " net " + (w.net ?? 0).toFixed(1) + " rides " + w.rides + " lines " + w.count + " fleet " + w.fleet;
  console.log("VIA " + line(start));
  await page.evaluate(() => document.querySelector("#jump10").click());
  for (let y = 1; y <= 10; y++) {
    await page.waitForFunction((m) => window.__rightOfWayWatch().month >= m, start.month + 12 * y, { timeout: 240000 });
    console.log("VIA " + line(await page.evaluate(() => window.__rightOfWayWatch())));
  }
  const w = await page.evaluate(() => window.__rightOfWayWatch());
  // Each goal city shows its two shares on the map (Logan, Dec 24 2026).
  console.log("CITIES " + w.cities.map((c) => (c.ok ? "✓ " : "") + c.name + " " + c.near + "/" + c.fast).join(", "));
  assert.ok(w.cities.length >= 5 && w.cities.every((c) => c.p && /%/.test(c.near)), "city goals on the map");
  assert.ok(w.cash - w.debt > start.cash - start.debt - 600, "net worth fell too far: " + line(w));
  assert.ok(w.fleet <= start.fleet * 1.5, "fleet ballooned: " + line(w));
  assert.deepEqual(errors, []);
  await context.close();
});

// Logan, Dec 24 2026, watching his Seattle area: light rail across Elliott
// Bay and regional rail over the Sound, 0 of 27 cities after 160 years, no
// Seattle–Portland high-speed rail. The area's map files come from its
// GitHub release (the Lab serves them the same way).
const SEATTLE = "b6a0e22fe4c5f853";
test("computer: in the Seattle area it keeps off open water and works toward its goals", { timeout: 900000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  if (access)
    await context.route(new URL(url).origin + "/**", (route) =>
      route.continue({ headers: { ...route.request().headers(), ...access } }),
    );
  await context.route("**/api/right-of-way/area-file/**", async (route) => {
    const [, id, file] = route.request().url().match(/area-file\/([a-z0-9]+)\/([\w.-]+)/);
    const r = await route.fetch({ url: "https://github.com/Squackle/deep-cuts-game-lab-/releases/download/row-area-" + id + "/" + file, headers: {} });
    await route.fulfill({ response: r });
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("seeded")) localStorage.clear(), sessionStorage.setItem("seeded", "1");
  });
  await page.goto(url + "?area=" + SEATTLE + "&watch");
  await page.waitForFunction(() => window.__rightOfWayWatch && document.querySelector("#jump50"), null, { timeout: 300000 });
  await page.evaluate(() => document.querySelector("#jump50").click());
  const line = (w) =>
    "month " + w.month + " cash " + Math.round(w.cash) + " debt " + Math.round(w.debt) + " net " + (w.net ?? 0).toFixed(1) +
    " rides " + w.rides + " lines " + w.count + " built " + w.built.length + " fares " + w.fares +
    " cities " + (w.cities || []).filter((c) => c.ok).length + "/" + (w.cities || []).length + " hsr " + JSON.stringify(w.hsr) +
    " wet " + w.wet + " wetStops " + w.wetStops + " · " + w.say;
  for (let y = 5; y <= 20; y += 5) {
    await page.waitForFunction((m) => window.__rightOfWayWatch().month >= m, 12 * y, { timeout: 300000 });
    console.log("SEA " + line(await page.evaluate(() => window.__rightOfWayWatch())));
  }
  const w = await page.evaluate(() => window.__rightOfWayWatch());
  for (const d of (w.decisions || []).slice(-40)) console.log("SEADO " + JSON.stringify(d));
  console.log("SEALOG " + JSON.stringify(w.log));
  console.log("SEACITIES " + (w.cities || []).map((c) => (c.ok ? "✓ " : "") + c.name + " " + c.near + "/" + c.fast).join(", "));
  if (w.wet != null) {
    assert.equal(w.wet, 0, "a line crosses more open water than a bridge or tunnel can");
    assert.equal(w.wetStops, 0, "a station stands in open water");
  }
  assert.ok(w.built.length >= 5, "it keeps building: " + line(w));
  assert.deepEqual(errors, []);
  await context.close();
});

// Portland area, the same way.
const PORTLAND = "212042498a335fee";
test("computer: in the Portland area its money stays real and it saves for high-speed rail", { timeout: 900000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  if (access)
    await context.route(new URL(url).origin + "/**", (route) =>
      route.continue({ headers: { ...route.request().headers(), ...access } }),
    );
  await context.route("**/api/right-of-way/area-file/**", async (route) => {
    const [, id, file] = route.request().url().match(/area-file\/([a-z0-9]+)\/([\w.-]+)/);
    const r = await route.fetch({ url: "https://github.com/Squackle/deep-cuts-game-lab-/releases/download/row-area-" + id + "/" + file, headers: {} });
    await route.fulfill({ response: r });
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("seeded")) localStorage.clear(), sessionStorage.setItem("seeded", "1");
  });
  await page.goto(url + "?area=" + PORTLAND + "&watch");
  await page.waitForFunction(() => window.__rightOfWayWatch && document.querySelector("#jump50"), null, { timeout: 300000 });
  await page.evaluate(() => document.querySelector("#jump50").click());
  const line = (w) =>
    "month " + w.month + " cash " + Math.round(w.cash) + " debt " + Math.round(w.debt) + " net " + (w.net ?? 0).toFixed(1) +
    " rides " + w.rides + " lines " + w.count + " built " + w.built.length + " fares " + w.fares +
    " cities " + (w.cities || []).filter((c) => c.ok).length + "/" + (w.cities || []).length + " hsr " + JSON.stringify(w.hsr) +
    " wet " + w.wet + " wetStops " + w.wetStops + " · " + w.say;
  for (let y = 10; y <= 40; y += 10) {
    await page.waitForFunction((m) => window.__rightOfWayWatch().month >= m, 12 * y, { timeout: 300000 });
    console.log("PDX " + line(await page.evaluate(() => window.__rightOfWayWatch())));
  }
  const w = await page.evaluate(() => window.__rightOfWayWatch());
  for (const d of (w.decisions || []).slice(-40)) console.log("PDXDO " + JSON.stringify(d));
  console.log("PDXLOG " + JSON.stringify(w.log));
  console.log("PDXCITIES " + (w.cities || []).map((c) => (c.ok ? "✓ " : "") + c.name + " " + c.near + "/" + c.fast).join(", "));
  if (w.wet != null) {
    assert.equal(w.wet, 0, "a line crosses more open water than a bridge or tunnel can");
    assert.equal(w.wetStops, 0, "a station stands in open water");
  }
  // Logan, Dec 24 2026: −$635,935,323B after 185 years of an 18% overdraft.
  assert.ok(Number.isFinite(w.cash) && w.cash > -100, "cash went below zero for good: " + line(w));
  assert.ok(w.debt < 20000, "debt ran away: " + line(w));
  console.log("PDXSAVE " + JSON.stringify(w.save));
  assert.deepEqual(errors, []);
  await context.close();
});

// Logan's Austin watch, Feb 2636: a $26,180B loan, cash pinned at −$5B, no
// new line for 400 years. Loaded in that state, the state takes over what it
// can't pay and the computer builds again.
test("computer: a city buried in debt recovers and builds again", { timeout: 600000 }, async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  if (access)
    await context.route(new URL(url).origin + "/**", (route) =>
      route.continue({ headers: { ...route.request().headers(), ...access } }),
    );
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(
    ([k, v]) => {
      if (!sessionStorage.getItem("seeded"))
        localStorage.clear(), localStorage.setItem(k, v), sessionStorage.setItem("seeded", "1");
    },
    [WATCH, JSON.stringify({ ...JSON.parse(city), cash: -5000, debt: 26180000, month: 120 })],
  );
  await page.goto(url + "?watch");
  await ready(page);
  await page.waitForFunction(() => document.querySelector("#jump10"), null, { timeout: 60000 });
  await page.evaluate(() => document.querySelector("#jump10").click());
  await page.waitForFunction(() => window.__rightOfWayWatch().month >= 240, null, { timeout: 480000 });
  const w = await page.evaluate(() => window.__rightOfWayWatch());
  console.log("DEBT month " + w.month + " cash " + Math.round(w.cash) + " debt " + Math.round(w.debt) + " net " + (w.net ?? 0).toFixed(1) + " built " + w.built.length + " · " + w.say);
  assert.ok(w.debt < 10000 && w.cash > -1000, "still buried: cash " + w.cash + " debt " + w.debt);
  assert.ok(w.built.length >= 1, "it builds again");
  assert.deepEqual(errors, []);
  await context.close();
});
