// Right of Way browser checks in headless Chromium against a local static server:
// first-visit guide, update popup, a half-built route surviving reload, stable line
// numbers and colours, editing an open line, the heatmap readout by tap, the
// sound button, deleting stations, drawing track by hand through waypoints
// (deep, elevated, surface), bus waypoints, editing a bent line, and planning,
// building and assigning new stations and track (PC and phone), and picking
// districts by tap and drag for one checkout (PC and phone), and runways that
// only tunnels may cross, airplane badges on stations that serve an airport and
// the planner's green airport zone, real rail lines that rail bends follow,
// and the Layers toggles that hide lines, stations, vehicles and developments.
// Screenshots go
// to ROW_SHOTS when set.
//   ROW_URL=http://127.0.0.1:4183/right-of-way/ node --test scripts/right-of-way-browser.mjs
// PLAYWRIGHT_MODULE points at playwright-core's index.mjs (as in lab-browser-smoke).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright-core"
);
const url = process.env.ROW_URL || "http://127.0.0.1:4183/right-of-way/";
const root = new URL("../right-of-way/", import.meta.url);
const { streets } = await import(new URL("streets.mjs", root));
const { splitLeg } = await import(new URL("lines.mjs", root));
const KEY = "right-of-way.tx.1";

const bytes = readFileSync(new URL("streets.bin", root));
const road = streets(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
);
const owned = ["-1,-1", "0,-1", "-1,0", "0,0"];
const stop = (p) => road.point(road.snap(p, 180, owned));
const leg = (a, b) => road.route(road.snap(a, 0), road.snap(b, 0), owned);
// South Congress, Downtown and UT Austin, snapped to roads like the game does.
const [south, downtown, ut] = [
  [-850, 2410],
  [-10, -300],
  [500, -2050],
].map(stop);
const bus = (points, extra = {}) => ({
  points,
  legs: points.slice(1).map((p, k) => leg(points[k], p)),
  mode: 0,
  fare: 1.25,
  method: "road",
  ...extra,
});
const save = (lines, more = {}) =>
  JSON.stringify({
    cash: 900,
    owned,
    lines,
    sites: [],
    drawings: [],
    month: 1,
    bonus: false,
    stations: [south, downtown, ut].map((p) => ({ p })),
    ...more,
  });

// Map tools sit behind the toolbox button; open it before tapping one.
const tool = async (page, id) => {
  if (!(await page.locator("#toolbox.open").count())) await page.click("#kit");
  await page.click("#" + id);
};
let browser;
test.before(async () => (browser = await chromium.launch()));
test.after(() => browser?.close());

async function open(state, { init, ...opts } = {}) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    ...opts,
  });
  if (init) await page.addInitScript(init);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  await page.addInitScript(
    ([key, s]) => {
      if (s !== null && !sessionStorage.getItem("seeded")) {
        localStorage.setItem(key, s);
        sessionStorage.setItem("seeded", "1");
      }
      HTMLCanvasElement.prototype.setPointerCapture = () => {};
    },
    [KEY, state],
  );
  await page.goto(url + "?play");
  await ready(page);
  return { page, errors };
}
const ready = (page) =>
  page.waitForFunction(
    () =>
      document.querySelector("#notice")?.hidden &&
      /\d/.test(document.querySelector("#rides")?.textContent || ""),
    null,
    { timeout: 180000 },
  );
// World metres to page pixels for the opening Austin view (map.go(0)).
async function at(page, [px, py]) {
  const box = await page.locator("#map").boundingBox();
  const z = Math.min((box.width - 340) / 8800, box.height / 8500);
  return [(box.width + 320) / 2 + px * z, box.y + box.height / 2 + py * z];
}
const saved = (page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)), KEY);

test("a new player starts with the guide open; a returning one does not", async () => {
  const first = await open(null);
  assert.ok(await first.page.locator("dialog.guide").evaluate((d) => d.open));
  await first.page.click("#close");
  assert.deepEqual(first.errors, []);
  await first.page.close();
  const back = await open(save([]));
  assert.equal(
    await back.page.locator("dialog.guide").evaluate((d) => d.open),
    false,
  );
  await back.page.close();
});

test("the plain address opens the menu: town, settings, then a new city there", async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  await page.goto(url);
  await page.waitForSelector("#m-new");
  assert.equal(await page.locator("header").isVisible(), false);
  await page.click('.mtowns button[data-town="Kyle"]');
  await page.click("#m-gear");
  await page.click('[data-preset="easy"]');
  assert.match(await page.locator('output[data-k="cash"]').textContent(), /1\.2B/);
  await page.click("#m-set-x");
  await Promise.all([page.waitForURL(/\?play$/), page.click("#m-new")]);
  await ready(page);
  assert.match(await page.textContent("#cash"), /1,?200|1\.20B/);
  assert.equal(await page.getAttribute("#center", "title"), "Return to Kyle");
  // Back on the menu, Continue names the town.
  await page.goto(url);
  await page.waitForSelector("#m-continue");
  assert.match(await page.textContent("#m-continue"), /Kyle/);
  assert.deepEqual(errors, []);
  await page.close();
});

test("menu: Simple is picked for a first city and hides Expand; Realistic keeps it", async () => {
  for (const mode of ["simple", "real"]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => d.accept());
    await page.goto(url);
    await page.waitForSelector("#m-new");
    assert.equal(await page.getAttribute('.mkind [data-mode="simple"]', "aria-checked"), "true");
    await page.click('.mkind [data-mode="' + mode + '"]');
    await Promise.all([page.waitForURL(/\?play$/), page.click("#m-new")]);
    await ready(page);
    const simple = mode === "simple";
    assert.equal(await page.evaluate(() => document.body.classList.contains("simple")), simple);
    assert.equal(await page.locator("#tab2").isVisible(), !simple, "Expand");
    assert.equal(await page.locator("#tab5").isVisible(), !simple, "Stations");
    assert.equal(await page.locator("#tab4").isVisible(), true, "Money stays");
    // Settings stay in both modes.
    await page.goto(url);
    await page.waitForSelector("#m-continue");
    await page.click("#m-gear");
    assert.equal(await page.locator('[data-preset="hard"]').isEnabled(), true);
    assert.deepEqual(errors, []);
    await page.close();
  }
});

test("Realistic: a line's timetable steps and Auto hands it back; Simple has none", async () => {
  const line = { id: 1, color: 0, ...bus([south, downtown]) };
  const { page, errors } = await open(save([line], { coached: true }));
  await page.click("#tab1");
  const before = await page.textContent(".row.tt em");
  await page.click("#ttFast0");
  await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key)).lines[0].kept === true, KEY);
  assert.notEqual(await page.textContent(".row.tt em"), before);
  await page.click("#ttAuto0");
  await page.waitForFunction((key) => !JSON.parse(localStorage.getItem(key)).lines[0].kept, KEY);
  assert.equal(await page.getAttribute("#gm-plan", "hidden"), null, "Regional planning stays");
  assert.deepEqual(errors, []);
  await page.close();
  const simple = await open(save([line], { coached: true, mode: "simple" }));
  await simple.page.click("#tab1");
  assert.equal(await simple.page.locator(".row.tt").count(), 0);
  assert.notEqual(await simple.page.getAttribute("#gm-plan", "hidden"), null, "no Regional planning");
  assert.deepEqual(simple.errors, []);
  await simple.page.close();
});

test("Realistic: Layers > Riders draws riders on each stretch; Simple has no Riders", async () => {
  const line = { id: 1, color: 0, ...bus([south, downtown, ut]) };
  const { page, errors } = await open(save([line], { coached: true }));
  await page.click("#layers");
  assert.equal(await page.locator("#ridersRow").isVisible(), true);
  await page.check("#riders");
  await page.waitForTimeout(500);
  const loads = await page.evaluate(() => document.querySelector("#riders").checked);
  assert.ok(loads);
  // Money: land against the lines' losses (a bus line with no developments).
  await page.click("#layers");
  await page.click("#tab4");
  assert.ok((await page.locator(".landpays").count()) <= 1);
  assert.deepEqual(errors, []);
  await page.close();
  const simple = await open(save([line], { coached: true, mode: "simple" }));
  await simple.page.click("#layers");
  assert.equal(await simple.page.locator("#ridersRow").isVisible(), false);
  await simple.page.click("#layers");
  await simple.page.click("#tab4");
  assert.equal(await simple.page.locator(".landpays").count(), 0);
  assert.deepEqual(simple.errors, []);
  await simple.page.close();
});

test("Simple: finished construction opens as a line by itself", async () => {
  const work = {
    id: 1,
    line: null,
    ...bus([south, downtown]),
    cost: 1,
    km: 3,
    start: 0,
    months: 1,
    done: 1,
  };
  const { page, errors } = await open(save([], { month: 0, mode: "simple", coached: true, works: [work], nextWork: 2 }));
  assert.equal(await page.locator("#tab2").isVisible(), false);
  await page.click("#sp2");
  await page.waitForFunction(
    (key) => JSON.parse(localStorage.getItem(key) || "{}").lines?.length === 1,
    KEY,
    { timeout: 30000 },
  );
  await page.click("#sp0");
  const s = await saved(page);
  assert.equal(s.works.length, 0);
  assert.equal(s.lines[0].points.length, 2);
  assert.equal(s.mode, "simple");
  assert.ok(s.owned.length > 100, "every district is open");
  assert.deepEqual(errors, []);
  await page.close();
});

test("Simple: light rail, regional and high speed can be drawn, undone and built", async () => {
  // Simple has no stretch buttons, and wiring them anyway broke the whole panel.
  const { page, errors } = await open(save([], { cash: 90000, mode: "simple", coached: true }));
  await page.click("#connect");
  for (const m of [4, 3, 2]) {
    await page.click("#mode" + m);
    assert.match(await page.getAttribute("#mode" + m, "class"), /active/);
    assert.equal(await page.locator("#autoWay").count(), 0);
  }
  await page.mouse.click(...(await at(page, south)));
  await page.mouse.click(...(await at(page, downtown)));
  await page.locator("#open").waitFor();
  await page.click("#undoStop");
  await page.locator("#open").waitFor({ state: "detached" });
  await page.mouse.click(...(await at(page, downtown)));
  await page.click("#open");
  await page.click("#open");
  await page.waitForFunction(
    (key) => {
      const s = JSON.parse(localStorage.getItem(key) || "{}");
      return (s.works?.length || 0) + (s.lines?.length || 0) === 1;
    },
    KEY,
    { timeout: 30000 },
  );
  const s = await saved(page);
  assert.equal([...s.works, ...s.lines][0].mode, 2);
  assert.deepEqual(errors, []);
  // A stretch method picked by hand before (its slider sits by those buttons).
  const draft = { points: [], legs: [], kinds: [], via: [], mode: 2, fare: 2, method: "elevated", auto: false };
  const hand = await open(save([], { mode: "simple", coached: true, draft }));
  assert.equal(await hand.page.locator("#elevation").count(), 0);
  await hand.page.click("#mode0");
  assert.match(await hand.page.getAttribute("#mode0", "class"), /active/);
  assert.deepEqual(hand.errors, []);
  await hand.page.close();
  await page.close();
});

test("a grown city's new line is forecast with the city's growth", async () => {
  // Without it the plan was compared with a smaller city: this short bus line
  // showed thousands of riders lost across the network.
  const city = JSON.parse(
    readFileSync(new URL("../tests/fixtures/right-of-way-crash-save.json", import.meta.url), "utf8"),
  );
  const { points, legs, mode, fare, method } = bus([south, downtown]);
  city.draft = { points, legs, kinds: ["road"], via: [], mode, fare, method };
  const { page, errors } = await open(JSON.stringify(city));
  // This save's road traffic settles over its first months, which alone moves
  // riders by a thousand or so; the preview is judged after that.
  await page.click("#sp2");
  await page.waitForFunction(
    ([key, m]) => JSON.parse(localStorage.getItem(key)).month >= m,
    [KEY, city.month + 3],
    { timeout: 60000 },
  );
  await page.click("#sp0");
  await page.waitForTimeout(3000);
  await page.waitForFunction(() => /\d/.test(document.querySelector("#gainRow")?.textContent || ""), null, {
    timeout: 60000,
  });
  const text = await page.locator("#gainRow").innerText();
  const gain = Number(text.replace(/[^\d.-]/g, ""));
  assert.ok(gain > -500, "riders across the network: " + text);
  assert.deepEqual(errors, []);
  await page.close();
});

test("menu: the x deletes a drawn map and its saves; Reset clears everything after a yes", async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const id = "abc123x";
  const ring = [[-97.9, 30.1], [-97.5, 30.1], [-97.5, 30.5], [-97.9, 30.5]];
  await page.addInitScript(
    ([key, s, id, ring]) => {
      if (sessionStorage.getItem("seeded")) return;
      localStorage.setItem("right-of-way.areas.1", JSON.stringify([
        { id, name: "Austin area", km2: 1700, ring, ready: true },
        { id: "keep999", name: "Kept area", km2: 900, ring, ready: true },
      ]));
      localStorage.setItem(key, s);
      localStorage.setItem(key + ".area." + id, s);
      localStorage.setItem(key + ".area.keep999", s);
      localStorage.setItem("right-of-way.settings.1", JSON.stringify({ cost: 2 }));
      localStorage.setItem("other-game.save", "1");
      sessionStorage.setItem("seeded", "1");
    },
    [KEY, save([]), id, ring],
  );
  await page.goto(url);
  await page.waitForSelector('[data-forget="' + id + '"]');
  await shot(page, "menu-delete-x");
  // Cancel keeps it.
  await page.click('[data-forget="' + id + '"]');
  await page.click('#m-ask button[data-v=""]');
  assert.equal(await page.locator('.marea[data-area="' + id + '"]').count(), 1);
  await page.click('[data-forget="' + id + '"]');
  await shot(page, "menu-delete-ask");
  await page.click("#m-ask .mdanger");
  await page.waitForFunction((id) => !document.querySelector('.marea[data-area="' + id + '"]'), id);
  const keys = () => page.evaluate(() => Object.keys(localStorage).sort());
  let left = await keys();
  assert.ok(!left.some((k) => k.includes(id)), left.join(" "));
  assert.ok(left.includes(KEY) && left.includes(KEY + ".area.keep999"), left.join(" "));
  assert.equal(await page.locator(".marea").count(), 1);
  // Reset: Cancel changes nothing, Reset clears every Right of Way key.
  await page.click("#m-reset");
  await page.click('#m-ask button[data-v=""]');
  assert.deepEqual(await keys(), left);
  await page.click("#m-reset");
  await shot(page, "menu-reset-ask");
  await Promise.all([page.waitForNavigation(), page.click("#m-ask .mdanger")]);
  await page.waitForSelector("#m-new");
  left = await keys();
  assert.deepEqual(left.filter((k) => k.startsWith("right-of-way.")), []);
  assert.ok(left.includes("other-game.save"), "other Game Lab games keep theirs");
  assert.equal(await page.locator(".marea").count(), 0);
  assert.equal(await page.locator("#m-continue").count(), 0);
  await shot(page, "menu-after-reset");
  assert.deepEqual(errors, []);
  await page.close();
});

test("a new deploy shows the reload popup, and Reload keeps the save", async () => {
  const { page, errors } = await open(save([bus([south, downtown])]));
  // Watcher requests for style.css carry ?v=; serve the real file, plus a
  // comment once the "deploy" happens. The local server sends no ETag, so the
  // watcher hashes the body.
  let version = "";
  await page.route(/style\.css\?v=/, async (route) => {
    if (route.request().method() === "HEAD")
      return route.fulfill({ status: 200, contentType: "text/css", body: "" });
    // Reload can cancel a watcher request mid-fetch; its response is then gone.
    try {
      const real = await (await route.fetch()).text();
      await route.fulfill({
        status: 200,
        contentType: "text/css",
        body: real + (version ? "/*" + version + "*/" : ""),
      });
    } catch {}
  });
  await page.evaluate(() => window.__rightOfWay.checkForUpdate());
  await page.evaluate(() => window.__rightOfWay.checkForUpdate());
  assert.ok(
    await page.locator("#update").isHidden(),
    "no popup without a change",
  );
  version = "b";
  await page.evaluate(() => window.__rightOfWay.checkForUpdate());
  await page.locator("#update").waitFor({ state: "visible" });
  await page.click("#later");
  assert.ok(await page.locator("#update").isHidden());
  version = "c";
  await page.evaluate(() => window.__rightOfWay.checkForUpdate());
  await page.locator("#update").waitFor({ state: "visible" });
  await Promise.all([page.waitForEvent("load"), page.click("#reload")]);
  await ready(page);
  assert.equal((await saved(page)).lines.length, 1);
  assert.deepEqual(errors, []);
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.close();
});

test("a half-built route survives a reload", async () => {
  const { page, errors } = await open(save([]));
  await page.click("#connect");
  await page.mouse.click(...(await at(page, south)));
  await page.mouse.click(...(await at(page, downtown)));
  await page.locator("#open").waitFor();
  await page.reload();
  await ready(page);
  await page.locator("#open").waitFor();
  assert.equal((await saved(page)).draft.points.length, 2);
  assert.deepEqual(errors, []);
  await page.close();
});

test("after a crash, the next visit sets aside the open line edit and keeps the city", async () => {
  const line = { ...bus([south, downtown, ut]), id: 1 };
  const draft = {
    points: [south, ut],
    legs: [leg(south, ut)],
    kinds: ["road", "road"],
    via: [],
    mode: 0,
    fare: 1.25,
    method: "road",
    editing: 1,
  };
  const { page, errors } = await open(save([line], { draft }), {
    // The last visit never left the page: its boot mark is still there.
    init: () => {
      if (!sessionStorage.getItem("marked")) {
        localStorage.setItem("right-of-way.boot", "right-of-way.tx.1");
        localStorage.setItem("right-of-way.boot.v1", "1");
        sessionStorage.setItem("marked", "1");
      }
    },
  });
  let s = await saved(page);
  assert.equal(s.lines.length, 1);
  assert.equal(s.lines[0].points.length, 3, "the line runs as it was");
  assert.ok(!s.draft?.points?.length, "the edit is set aside");
  assert.ok(
    await page.evaluate((k) => JSON.parse(localStorage.getItem(k + ".setaside")).editing, KEY),
  );
  // A normal reload leaves the page first, so it is not taken for a crash.
  await page.evaluate(() => localStorage.removeItem("right-of-way.tx.1.setaside"));
  await page.reload();
  await ready(page);
  assert.equal(
    await page.evaluate(() => localStorage.getItem("right-of-way.tx.1.setaside")),
    null,
  );
  assert.equal((await saved(page)).lines[0].points.length, 3);
  // A save from before the mark existed, with a line edit open, is mended once.
  const old = await open(save([line], { draft }));
  s = await saved(old.page);
  assert.ok(!s.draft?.points?.length);
  assert.equal(s.lines[0].points.length, 3);
  assert.deepEqual(errors, []);
  assert.deepEqual(old.errors, []);
  await page.close();
  await old.page.close();
});

test("the city that ran out of memory after a stop came off a line opens again", async () => {
  // Logan's save from Dec 22 2026 (tests/fixtures): Light rail 15 kept a 2 m
  // spur where a stop was removed, and every visit ran out of memory.
  const fixture = readFileSync(
    new URL("../tests/fixtures/right-of-way-crash-save.json", import.meta.url),
    "utf8",
  );
  const { page, errors } = await open(fixture);
  const s = await saved(page);
  const was = JSON.parse(fixture);
  assert.equal(s.lines.length, was.lines.length, "every line kept");
  assert.equal(s.stations.length, was.stations.length, "every station kept");
  assert.equal(s.sites.length, was.sites.length);
  assert.equal(s.month, was.month);
  const l = s.lines.find((v) => v.id === 15);
  assert.deepEqual(l.points, was.lines.find((v) => v.id === 15).points);
  assert.ok(!JSON.stringify(l.legs).includes("[9348,-3638]"), "the spur is gone");
  await page.waitForTimeout(3000);
  await page.click("#tab1");
  await shot(page, "crashed-city-opens");
  assert.deepEqual(errors, []);
  await page.close();
});

test("lines keep their number and colour when another retires; colours don't repeat", async () => {
  const lines = Array.from({ length: 8 }, () => bus([south, downtown]));
  const { page, errors } = await open(save(lines));
  await page.click("#tab1");
  const names = () =>
    page.$$eval("#panel h3", (hs) =>
      hs.map((h) => [
        h.textContent.split(" · ")[0].slice(2),
        h.querySelector("span").style.color,
      ]),
    );
  const before = await names();
  assert.equal(new Set(before.map(([, c]) => c)).size, 8, "8 lines, 8 colours");
  await page.click("#close1");
  const after = await names();
  assert.deepEqual(
    after,
    before.filter((_, i) => i !== 1),
  );
  assert.ok(after.some(([n]) => n === "Bus 8"));
  assert.deepEqual(errors, []);
  await page.close();
});

test("an open line can be extended and shortened", async () => {
  const { page, errors } = await open(
    save([bus([south, downtown])], { cash: 900 }),
  );
  await page.click("#tab1");
  await page.click("#edit0");
  await page.locator("#panel h2", { hasText: "Edit Bus 1" }).waitFor();
  await tool(page, "center");
  assert.equal(
    await page.locator("#mode0").count(),
    0,
    "service is fixed while editing",
  );
  await page.mouse.click(...(await at(page, ut)));
  await page.locator("#open", { hasText: /Build changes|Clear & build/ }).waitFor();
  const cash = (await saved(page)).cash;
  // Build, confirm, then the new stop and track are built before use.
  await page.click("#open");
  await page.locator("#confirmBox", { hasText: /\d (mo|yr)/ }).waitFor();
  await page.click("#open");
  let s = await saved(page);
  assert.equal(s.works.length, 1);
  assert.equal(s.works[0].line, 1);
  assert.equal(s.lines[0].points.length, 2, "runs as before while building");
  assert.ok(s.cash < cash, "the extension was paid for");
  assert.ok(await page.locator("#edit0[disabled]").count(), "no edits meanwhile");
  await page.click("#sp2");
  await page.locator("#use", { hasText: "Add to" }).click({ timeout: 15000 });
  await page.click("#sp0");
  s = await saved(page);
  assert.equal(s.works.length, 0);
  assert.equal(s.lines[0].points.length, 3);
  assert.equal(s.lines[0].legs.length, 2);
  assert.equal(s.lines[0].id, 1);
  // Remove the middle stop again: at once, no refund.
  await page.click("#edit0");
  await tool(page, "center");
  await page.mouse.click(...(await at(page, downtown)));
  await page.locator("#open", { hasText: "Save changes" }).click();
  s = await saved(page);
  assert.equal(s.lines[0].points.length, 2);
  assert.equal(s.lines[0].legs.length, 1);
  assert.ok(s.cash <= cash);
  assert.deepEqual(errors, []);
  await page.close();
});

test("the heatmap readout works by tap on a phone", async () => {
  const { page, errors } = await open(save([]), {
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await page.click("#layers");
  await page.selectOption("#heat", "home");
  await page.click("#layers");
  const box = await page.locator("#map").boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 3);
  await page.waitForFunction(() =>
    /resident workers/.test(document.querySelector("#inspect").textContent),
  );
  assert.ok(await page.locator("#inspect").isVisible());
  assert.deepEqual(errors, []);
  await page.close();
});

test("heat maps fade the map and paint every step, quiet to busy", async () => {
  const { page, errors } = await open(save([]));
  // Share of map pixels in a colour family, and mean brightness.
  const read = () =>
    page.evaluate(() => {
      const c = document.querySelector("#map"),
        img = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      let teal = 0,
        rust = 0,
        light = 0;
      const n = img.length / 4;
      for (let i = 0; i < img.length; i += 4) {
        const [r, g, b] = [img[i], img[i + 1], img[i + 2]];
        if (g > r + 25 && b > r + 15) teal++;
        if (r > b + 60 && r > g + 25) rust++;
        light += (r + g + b) / 3;
      }
      return { teal: teal / n, rust: rust / n, light: light / n };
    });
  await page.waitForTimeout(600);
  const plain = await read();
  await page.click("#layers");
  await page.selectOption("#heat", "home");
  await page.click("#layers");
  await page.waitForTimeout(1200);
  const homes = await read();
  console.log("heat homes", JSON.stringify(homes), "plain", JSON.stringify(plain));
  assert.ok(homes.teal > plain.teal + 0.2, "homes shade much of Austin: " + homes.teal);
  await shot(page, "heat-homes");
  await page.click("#layers");
  await page.selectOption("#heat", "work");
  await page.click("#layers");
  await page.waitForTimeout(1200);
  const jobs = await read();
  assert.ok(jobs.rust > plain.rust + 0.05, "workplaces shade Austin: " + jobs.rust + " " + errors.join(" | "));
  await shot(page, "heat-jobs");
  // Panning stays smooth with the layer on.
  const fps = await page.evaluate(
    () =>
      new Promise((done) => {
        let n = 0;
        const c = document.getElementById("map"),
          end = performance.now() + 1500;
        const step = () => {
          c.dispatchEvent(new WheelEvent("wheel", { deltaY: n % 2 ? 2 : -2, clientX: 700, clientY: 400 }));
          n++;
          if (performance.now() < end) requestAnimationFrame(step);
          else done(n / 1.5);
        };
        requestAnimationFrame(step);
      }),
  );
  console.log("heat map frames per second while zooming: " + Math.round(fps));
  assert.ok(fps > 20, "fps " + fps);
  // Off again: the map comes back to full strength.
  await page.click("#layers");
  await page.selectOption("#heat", "");
  await page.click("#layers");
  await page.waitForTimeout(400);
  const back = await read();
  assert.ok(Math.abs(back.light - plain.light) < 4, "map back to normal: " + back.light);
  assert.deepEqual(errors, []);
  await page.close();
});

test("building plays soft sounds, and the sound button mutes and is remembered", async () => {
  const { page, errors } = await open(
    save([bus([south, downtown])], { cash: 900 }),
    {
      // Count the tones the game makes without needing speakers.
      init: () => {
        window.__tones = 0;
        const make = AudioContext.prototype.createOscillator;
        AudioContext.prototype.createOscillator = function () {
          window.__tones++;
          return make.call(this);
        };
      },
    },
  );
  const tones = () => page.evaluate(() => window.__tones);
  const sound = page.locator("#sound");
  assert.equal(await sound.getAttribute("aria-pressed"), "true");
  await page.click("#tab1");
  await page.click("#edit0");
  await tool(page, "center");
  await page.mouse.click(...(await at(page, ut)));
  await page.locator("#open", { hasText: /Build changes|Clear & build/ }).waitFor();
  const placed = await tones();
  assert.ok(placed >= 1, "adding a stop taps softly");
  await page.click("#open");
  await page.locator("#confirmBox").waitFor();
  const asked = await tones();
  await page.click("#open");
  assert.ok((await tones()) > asked, "starting construction rings");
  // Finishing it chimes.
  const dug = await tones();
  await page.click("#sp2");
  await page.locator("#use").waitFor({ timeout: 15000 });
  await page.click("#sp0");
  assert.ok((await tones()) > dug, "finished construction chimes");
  await sound.click();
  assert.equal(await sound.getAttribute("aria-pressed"), "false");
  const quiet = await tones();
  await page.click("#use");
  await page.click("#tab0");
  await page.click("#place");
  await page.mouse.click(...(await at(page, [300, 900])));
  assert.equal(await tones(), quiet, "no sound while muted");
  await page.reload();
  await ready(page);
  assert.equal(await sound.getAttribute("aria-pressed"), "false");
  assert.deepEqual(errors, []);
  await page.close();
});

test("bus waypoints steer the route along the streets through them", async () => {
  const { page, errors } = await open(save([], { cash: 9000 }));
  const tap = async (p) => page.mouse.click(...(await spot(page, p)));
  await page.click("#connect");
  await page.locator(".hint", { hasText: "steer the route" }).waitFor();
  await page.selectOption("#busPolicy", "manual");
  const bend = stop([900, 900]);
  await tap(south);
  await tap([900, 900]);
  let s = await saved(page);
  assert.deepEqual(s.draft.via, [bend], "the bend snaps to a street");
  await tap(downtown);
  await page.locator("#open").waitFor();
  s = await saved(page);
  const pieces = [leg(south, bend), leg(bend, downtown)];
  assert.deepEqual(
    s.draft.legs[0],
    pieces.reduce((a, b) => a.concat(b.slice(1)), [south]),
  );
  assert.deepEqual(s.draft.via, []);
  await shot(page, "bus-waypoint");
  assert.deepEqual(errors, []);
  await page.close();
});

test("editing a bent rail line keeps its bends", async () => {
  const via = [1200, 800];
  const rail = {
    points: [south, ut],
    legs: [[south, via, ut]],
    mode: 2,
    fare: 2.5,
    method: "elevated",
  };
  const { page, errors } = await open(save([rail], { cash: 9000 }));
  await page.click("#tab1");
  await page.click("#edit0");
  await page.locator("#panel h2", { hasText: "Edit" }).waitFor();
  await tool(page, "center");
  await page.mouse.click(...(await at(page, downtown)));
  await page.locator("#open", { hasText: /Build changes|Clear & build/ }).waitFor();
  let s = await saved(page);
  assert.deepEqual(s.draft.points, [south, downtown, ut]);
  assert.deepEqual(
    s.draft.legs,
    splitLeg([south, via, ut], downtown),
    "the new stop splits the bent leg and the bend stays",
  );
  // A bend tapped while editing leads an extension on from the last stop.
  await page.mouse.click(...(await at(page, [2400, -1500])));
  s = await saved(page);
  assert.equal(s.draft.via.length, 1);
  await page.locator("#undoStop", { hasText: "Undo bend" }).click();
  assert.equal((await saved(page)).draft.via.length, 0);
  await shot(page, "edit-bent-line");
  assert.deepEqual(errors, []);
  await page.close();
});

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
const shot = async (page, name) => {
  if (!process.env.ROW_SHOTS) return;
  mkdirSync(process.env.ROW_SHOTS, { recursive: true });
  await page.screenshot({ path: process.env.ROW_SHOTS + "/" + name + ".png" });
  // Logs carry a small copy for readers who can't download artifacts.
  if (process.env.ROW_SHOTS_LOG) {
    const jpg = await page.screenshot({ type: "jpeg", quality: 55 });
    console.log("SHOT " + name + " " + jpg.toString("base64"));
  }
};

test("deleting a station: lines skip it, a one-stop line retires, no refund", async () => {
  const { page, errors } = await open(
    save([bus([south, downtown, ut]), bus([downtown, ut])], { cash: 900 }),
  );
  const before = await saved(page);
  await page.click("#erase");
  assert.match(await page.locator("#erase").getAttribute("class"), /active/);
  await shot(page, "erase-mode");
  await page.mouse.click(...(await at(page, ut)));
  await page.waitForFunction(
    (key) => JSON.parse(localStorage.getItem(key)).stations.length === 2,
    KEY,
  );
  const s = await saved(page);
  assert.equal(s.lines.length, 1, "the line left with one stop retired");
  assert.deepEqual(s.lines[0].points, [south, downtown]);
  assert.equal(s.lines[0].legs.length, 1);
  assert.deepEqual(s.lines[0].legs[0], before.lines[0].legs[0]);
  assert.equal(s.lines[0].id, 1, "the line keeps its number");
  assert.equal(s.cash, before.cash, "no refund, no charge");
  // A middle stop: its two legs join along the same streets.
  await page.mouse.click(...(await at(page, downtown)));
  await page.waitForFunction(
    (key) => JSON.parse(localStorage.getItem(key)).stations.length === 1,
    KEY,
  );
  assert.equal((await saved(page)).lines.length, 0);
  // Connect leaves delete mode.
  await page.click("#connect");
  assert.doesNotMatch(
    (await page.locator("#erase").getAttribute("class")) || "",
    /active/,
  );
  assert.deepEqual(errors, []);
  await page.close();
});

const phone = {
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
};
for (const [name, opts, method] of [
  ["PC", {}, "deep"],
  ["PC", {}, "elevated"],
  ["phone", phone, "deep"],
  ["phone", phone, "surface"],
])
  test(name + ": " + method + " track is drawn station, bends, station", async () => {
    const { page, errors } = await open(save([], { cash: 9000 }), opts);
    const tap = async (p) => {
      const [x, y] = await spot(page, p);
      if (opts.hasTouch) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
    };
    await page.click("#connect");
    await page.click("#mode2");
    await page.click("#" + method);
    await page.locator(".hint", { hasText: "bend the track" }).waitFor();
    await tap(south);
    await tap([900, 1500]);
    await tap([1100, 400]);
    let s = await saved(page);
    assert.equal(s.draft.via.length, 2, "two bends");
    if (!opts.hasTouch) {
      // On PC the tunnel follows the pointer until the next tap.
      const [x, y] = await spot(page, [400, -200]);
      await page.mouse.move(x, y);
    }
    await shot(page, name + "-" + method + "-bending");
    await page.locator("#undoStop", { hasText: "Undo bend" }).click();
    assert.equal((await saved(page)).draft.via.length, 1);
    await tap(downtown);
    await page.locator("#open").waitFor();
    s = await saved(page);
    assert.deepEqual(s.draft.legs[0], [south, [900, 1500], downtown]);
    assert.deepEqual(s.draft.via, []);
    const km = Number(
      (
        await page.locator("#panel .row", { hasText: "Connected" }).innerText()
      ).match(/([\d.]+) km/)[1],
    );
    const straight = Math.hypot(south[0] - downtown[0], south[1] - downtown[1]);
    assert.ok(km * 1000 > straight + 100, "length follows the drawn path");
    await shot(page, name + "-" + method + "-drawn");
    await page.click("#open");
    await page.click("#open");
    s = await saved(page);
    assert.equal(s.works.length, 1, "the tunnel is under construction");
    assert.equal(s.works[0].method, method);
    assert.deepEqual(s.works[0].legs[0], [south, [900, 1500], downtown]);
    await shot(page, name + "-" + method + "-building");
    assert.deepEqual(errors, []);
    await page.close();
  });

for (const [name, opts] of [
  ["PC", {}],
  [
    "phone",
    { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  ],
])
  test(name + ": rail stations are planned anywhere, built over months, then put on lines", async () => {
    const { page, errors } = await open(
      save([], { cash: 9000, stations: [] }),
      opts,
    );
    const tap = async (p) => {
      const [x, y] = await spot(page, p);
      if (opts.hasTouch) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
    };
    // Downtown, a spot between it and UT, and UT: light rail, cut & cover.
    const rail = [
      [-10, -300],
      [260, -1150],
      [500, -2050],
    ];
    await page.click("#mode2");
    for (const p of rail) await tap(p);
    let s = await saved(page);
    assert.equal(s.stations.length, 3);
    assert.ok(s.stations.every((v) => v.plan), "planned, not built");
    s.stations.forEach((v, i) =>
      assert.ok(
        Math.hypot(v.p[0] - rail[i][0], v.p[1] - rail[i][1]) < 60,
        "a rail station stays where it was tapped, off the road grid too",
      ),
    );
    await page.click("#connect");
    for (const v of s.stations) await tap(v.p);
    const build = page.locator("#open", { hasText: "Build" });
    await build.waitFor();
    await build.click();
    const box = page.locator("#confirmBox");
    await box.waitFor();
    // Build time in months, or years past two (rail takes years).
    assert.match(await box.innerText(), /\d+(\.\d)? (mo|yr)/);
    await shot(page, name + "-build-confirm");
    // Back leaves the plan as it was; Build again, then Confirm.
    await page.click("#back");
    await build.click();
    const cash = (await saved(page)).cash;
    await page.click("#open");
    s = await saved(page);
    assert.equal(s.works.length, 1);
    assert.ok(s.cash < cash, "paid on confirm");
    assert.equal(s.lines.length, 0, "no line until it is built and assigned");
    assert.ok(s.stations.every((v) => v.plan), "stations wait for the crew");
    assert.ok(await page.locator(".work .meter").count(), "progress shows");
    // A station under construction can't be deleted.
    await page.click("#tab0");
    await page.click("#erase");
    await tap(s.stations[1].p);
    await page.locator("#notice", { hasText: "Under construction" }).waitFor();
    assert.equal((await saved(page)).stations.length, 3);
    await page.click("#connect");
    await page.click("#tab1");
    await page.click("#sp1");
    await page.waitForTimeout(2500);
    await shot(page, name + "-under-construction");
    await page.click("#sp2");
    const use = page.locator("#use", { hasText: "New line" });
    // A few years of construction at one second a month.
    await use.waitFor({ timeout: 100000 });
    await page.click("#sp0");
    s = await saved(page);
    assert.ok(s.works[0].ready);
    assert.ok(s.stations.every((v) => !v.plan), "stations are built");
    assert.match(
      (await page.locator("#tab1").getAttribute("class")) || "",
      /badge/,
    );
    await shot(page, name + "-built");
    await use.click();
    s = await saved(page);
    assert.equal(s.works.length, 0);
    assert.equal(s.lines.length, 1);
    assert.equal(s.lines[0].mode, 2);
    assert.equal(s.lines[0].points.length, 3);
    assert.equal(s.lines[0].opened, s.month);
    // Extend it: plan one more station past UT, build, then extend the line.
    await page.click("#tab0");
    await page.click("#place");
    await tap([700, -3000]);
    await page.click("#connect");
    await tap(s.lines[0].points[2]);
    await tap((await saved(page)).stations[3].p);
    await build.click();
    await page.click("#open");
    await page.click("#sp2");
    const extend = page.locator(".work button", { hasText: "Extend" });
    await extend.waitFor({ timeout: 100000 });
    await page.click("#sp0");
    await extend.click();
    s = await saved(page);
    assert.equal(s.lines.length, 1);
    assert.equal(s.lines[0].points.length, 4);
    assert.equal(s.lines[0].legs.length, 3);
    await shot(page, name + "-extended");
    assert.deepEqual(errors, []);
    await page.close();
  });

test("riders walk between two lines' stations a few hundred metres apart", async () => {
  // A north-south line through Downtown and an east-west line whose nearest
  // stop is about 460 m away: no shared station, so changing means a walk.
  const ns = [
    [-600, 3600],
    [-850, 2410],
    [-400, 1000],
    [-10, -300],
    [500, -2050],
    [700, -3500],
  ].map(stop);
  const ew = [
    [-3700, -150],
    [-2400, -100],
    [-1100, 0],
    [250, 50],
    [1600, 150],
    [3000, 250],
    [3800, 300],
  ].map(stop);
  const a = ns[3],
    b = ew[3];
  const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
  assert.ok(d > 300 && d < 800, "stops " + d + " m apart");
  const { page, errors } = await open(save([bus(ns), bus(ew)]));
  // Zoom in on the walk so riders are drawn, then let time run.
  const mid = await spot(page, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
  await page.mouse.move(...mid);
  for (let i = 0; i < 3; i++) {
    await page.mouse.wheel(0, -100);
    await page.waitForTimeout(150);
  }
  await page.locator("#sp1").click();
  const [pa, pb] = [await spot(page, a), await spot(page, b)];
  // Opening-view pixels around mid scale by the zoom: 1.2214^3.
  const k = Math.exp(0.6);
  const ends = [pa, pb].map(([x, y]) => [
    mid[0] + (x - mid[0]) * k,
    mid[1] + (y - mid[1]) * k,
  ]);
  // Riders are drawn by the graphics card, so read them from screenshots:
  // dark rider pixels that are not there with the moving layer hidden.
  const layer = (shown) =>
    page.evaluate((shown) => {
      for (const c of document.querySelectorAll("#map ~ canvas"))
        c.style.visibility = shown ? "" : "hidden";
    }, shown);
  const pixels = async () =>
    "data:image/png;base64," + (await page.screenshot()).toString("base64");
  await layer(false);
  const bare = await pixels();
  await layer(true);
  let hits = 0;
  for (let i = 0; i < 16; i++) {
    await page.waitForTimeout(200);
    hits += await page.evaluate(
      async ([ends, bare, now]) => {
        const read = async (src) => {
          const img = new Image();
          img.src = src;
          await img.decode();
          const c = document.createElement("canvas");
          c.width = img.width;
          c.height = img.height;
          const g = c.getContext("2d");
          g.drawImage(img, 0, 0);
          return g;
        };
        const [a, b] = [await read(bare), await read(now)],
          k = a.canvas.width / innerWidth,
          [[x0, y0], [x1, y1]] = ends;
        const dark = (d, j) => d[j] < 40 && d[j + 2] < 80;
        let n = 0;
        // Dark rider pixels in a thin band along the middle 60% of the walk.
        for (let t = 0.2; t <= 0.8; t += 0.02) {
          const px = Math.round((x0 + (x1 - x0) * t) * k),
            py = Math.round((y0 + (y1 - y0) * t) * k);
          const was = a.getImageData(px - 4, py - 4, 9, 9).data,
            is = b.getImageData(px - 4, py - 4, 9, 9).data;
          for (let j = 0; j < is.length; j += 4)
            if (dark(is, j) && !dark(was, j)) n++;
        }
        return n;
      },
      [ends, bare, await pixels()],
    );
  }
  await shot(page, "walking-transfer");
  assert.ok(hits > 0, "riders seen walking between the stations");
  assert.deepEqual(errors, []);
  await page.close();
});

for (const [name, opts] of [
  ["PC", {}],
  [
    "phone",
    { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  ],
])
  test(name + ": districts are picked by tap and drag, then bought in one checkout", async () => {
    const { page, errors } = await open(save([]), opts);
    const tap = async (p) => {
      const [x, y] = await spot(page, p);
      if (opts.hasTouch) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
    };
    // One finger (or the mouse) from a to b, as pointer events.
    const drag = async (a, b, shiftKey = false) => {
      const [p, q] = [await spot(page, a), await spot(page, b)];
      await page.evaluate(
        ([p, q, touch, shiftKey]) => {
          const c = document.querySelector("#map");
          const ev = (type, [x, y]) =>
            c.dispatchEvent(
              new PointerEvent(type, {
                pointerId: 9,
                pointerType: touch ? "touch" : "mouse",
                clientX: x,
                clientY: y,
                button: 0,
                buttons: type === "pointerup" ? 0 : 1,
                shiftKey,
                bubbles: true,
              }),
            );
          ev("pointerdown", p);
          for (let i = 1; i <= 12; i++)
            ev("pointermove", [p[0] + ((q[0] - p[0]) * i) / 12, p[1] + ((q[1] - p[1]) * i) / 12]);
          ev("pointerup", q);
        },
        [p, q, !!opts.hasTouch, shiftKey],
      );
    };
    const buy = page.locator("#buy");
    await page.click("#tab2");
    // Tiles beside the four starting districts. A phone shows only the west
    // column clear of the map buttons.
    const [east, northEast, west, northWest] = [
      [4200, 1500],
      [4200, -1500],
      [-4200, 1500],
      [-4200, -1500],
    ];
    const [one, two] = opts.hasTouch ? [west, northWest] : [east, northEast];
    await tap(one);
    await tap(two);
    assert.match(await buy.innerText(), /Buy 2 · \$94\.00M/);
    await tap(two);
    assert.match(await buy.innerText(), /Buy 1 · \$47\.00M/, "a second tap drops the tile");
    let bought;
    if (!opts.hasTouch) {
      // Without drag to pick, a one-finger drag only moves the map.
      await drag([0, 3000], [-2000, 3000]);
      assert.match(await buy.innerText(), /Buy 1 /);
      await page.click("#unpick");
      assert.equal(await buy.count(), 0);
      await page.reload();
      await ready(page);
      await page.click("#tab2");
      await tap(east);
      // Shift-drag on a PC picks a rectangle without the button. It covers
      // 8 tiles; the 4 starting ones are already owned.
      await drag(northWest, east, true);
      assert.match(await buy.innerText(), /Buy 4 · \$188\.00M/);
      bought = ["-2,-1", "-2,0", "1,-1", "1,0"];
    } else {
      // The rectangle starts on an unpicked tile, so it adds: 4 tiles, 2 owned.
      await page.click("#lasso");
      await drag(northWest, [-200, 1500]);
      assert.match(await buy.innerText(), /Buy 2 · \$94\.00M/);
      bought = ["-2,-1", "-2,0"];
    }
    await shot(page, name + "-districts-picked");
    const before = (await saved(page)).cash;
    await buy.click();
    const s = await saved(page);
    for (const k of bought) assert.ok(s.owned.includes(k), k + " bought");
    assert.equal(s.owned.length, 4 + bought.length);
    assert.ok(
      Math.abs(before - 47 * bought.length - s.cash) < 0.01,
      "paid once for all of them",
    );
    assert.equal(await buy.count(), 0, "the basket empties");
    await shot(page, name + "-districts-bought");
    assert.deepEqual(errors, []);
    await page.close();
  });

test("a checkout the cash can't cover buys nothing", async () => {
  const { page, errors } = await open(save([], { cash: 60 }));
  await page.click("#tab2");
  for (const p of [
    [4200, 1500],
    [4200, -1500],
  ]) {
    const [x, y] = await spot(page, p);
    await page.mouse.click(x, y);
  }
  await page.click("#buy");
  assert.match(await page.locator("#notice").innerText(), /Insufficient funds/);
  const s = await saved(page);
  assert.equal(s.owned.length, 4);
  assert.equal(s.cash, 60);
  assert.deepEqual(errors, []);
  await page.close();
});

test("runways are black and only tunnels go under them", async () => {
  // Two stations either side of Austin-Bergstrom's two runways.
  const west = [4800, 7600],
    east = [9500, 7600];
  const { page, errors } = await open(
    save([], {
      cash: 9000,
      owned: [...owned, "1,1", "2,1", "1,2", "2,2"],
      stations: [{ p: west }, { p: east }],
    }),
  );
  // Pan the opening view about 7.2 km east and 7.6 km south, in three drags.
  const z = await page.evaluate(() => {
    const c = document.getElementById("map").getBoundingClientRect();
    return Math.min((c.width - 340) / 8800, c.height / 8500);
  });
  const step = [Math.round((7200 * z) / 3), Math.round((7600 * z) / 3)];
  for (let k = 0; k < 3; k++) {
    await page.mouse.move(1000, 640);
    await page.mouse.down();
    await page.mouse.move(1000 - step[0], 640 - step[1]);
    await page.mouse.up();
  }
  const moved = [(3 * step[0]) / z, (3 * step[1]) / z];
  const tap = async (p) =>
    page.mouse.click(...(await spot(page, [p[0] - moved[0], p[1] - moved[1]])));
  await shot(page, "runways");
  await page.click("#connect");
  await page.click("#mode2");
  for (const method of ["surface", "elevated"]) {
    await page.click("#" + method);
    await tap(west);
    await tap(east);
    await page.locator("#notice", { hasText: "runway" }).waitFor();
    assert.match(await page.locator("#notice").innerText(), /Deep tunnel/);
    assert.equal((await saved(page)).draft.points.length, 1, method);
  }
  await shot(page, "runway-refused");
  for (const method of ["cut", "deep"]) {
    await page.click("#" + method);
    await tap(west);
    await tap(east);
    await page.waitForFunction(
      (key) => JSON.parse(localStorage.getItem(key)).draft.points.length === 2,
      KEY,
    );
  }
  await shot(page, "runway-tunnel");
  // No station on a runway.
  await page.click("#place");
  await tap([6180, 7500]);
  await page.locator("#notice", { hasText: "AUS runway" }).waitFor();
  assert.equal((await saved(page)).stations.length, 2);
  // Every airfield is named, near and far.
  await page.selectOption("#city", "San Antonio");
  await shot(page, "airfields-san-antonio");
  await page.selectOption("#city", "Whole map");
  await shot(page, "airfields-corridor");
  assert.deepEqual(errors, []);
  await page.close();
});

// Logan: an airplane badge shows on a station that serves an airport, also
// while planning, and the station planner shades light green where one must go.
test("stations that serve an airport get a plane badge; the planner shades the zone", async () => {
  // AUS terminal is [7300, 7050]. One planned station 300 m north (at the
  // terminal doors), one 2,250 m north: no service there, whatever the mode
  // (Logan, Dec 23 2026: a station a walk away doesn't serve the airport).
  const near = [7300, 6750],
    far = [7300, 4800],
    zone = [7300, 7250];
  const { page, errors } = await open(
    save([], { cash: 9000, stations: [{ p: near, plan: true }, { p: far, plan: true }] }),
  );
  const z = await page.evaluate(() => {
    const c = document.getElementById("map").getBoundingClientRect();
    return Math.min((c.width - 340) / 8800, c.height / 8500);
  });
  const step = [Math.round((7200 * z) / 3), Math.round((6600 * z) / 3)];
  for (let k = 0; k < 3; k++) {
    await page.mouse.move(1000, 640);
    await page.mouse.down();
    await page.mouse.move(1000 - step[0], 640 - step[1]);
    await page.mouse.up();
  }
  const moved = [(3 * step[0]) / z, (3 * step[1]) / z];
  const where = (p) => spot(page, [p[0] - moved[0], p[1] - moved[1]]);
  // Blue badge pixels up and right of a station dot.
  const badge = async (p) => {
    const [x, y] = await where(p);
    return page.evaluate(
      ([x, y]) => {
        const c = document.getElementById("map"),
          r = c.getBoundingClientRect(),
          k = c.width / r.width,
          img = c
            .getContext("2d")
            .getImageData((x - r.left + 3) * k, (y - r.top - 17) * k, 14 * k, 14 * k).data;
        let n = 0;
        for (let i = 0; i < img.length; i += 4)
          if (img[i + 2] > 140 && img[i + 2] - img[i] > 80) n++;
        return n;
      },
      [x, y],
    );
  };
  // How green the map is at a point: green minus red.
  const green = async (p) => {
    const [x, y] = await where(p);
    return page.evaluate(
      ([x, y]) => {
        const c = document.getElementById("map"),
          r = c.getBoundingClientRect(),
          k = c.width / r.width,
          d = c.getContext("2d").getImageData((x - r.left) * k, (y - r.top) * k, 1, 1).data;
        return d[1] - d[0];
      },
      [x, y],
    );
  };
  const settle = () => page.waitForTimeout(600);
  await page.click("#connect");
  await page.click("#mode0");
  await settle();
  const plain = await green(zone);
  assert.ok((await badge(near)) > 20, "near station has a badge");
  assert.ok((await badge(far)) < 5, "far station has none for a bus");
  await page.click("#place");
  await settle();
  assert.ok((await green(zone)) > plain + 8, "planner shades the airport zone");
  await shot(page, "airport-planner-bus");
  await page.click("#mode4");
  await settle();
  assert.ok((await badge(near)) > 20, "high speed badge at the terminal");
  assert.ok((await badge(far)) < 5, "high speed doesn't reach from the far station");
  await shot(page, "airport-planner-high-speed");
  await page.click("#connect");
  await settle();
  assert.ok((await green(zone)) < plain + 4, "zone only while planning");
  assert.deepEqual(errors, []);
  await page.close();
});

test("real rail lines show from Layers, and rail bends on them follow the track", async () => {
  // Two stations beside the Union Pacific line west of downtown Austin.
  const a = [-1700, 1450],
    b = [-1380, -260];
  const { page, errors } = await open(
    save([], { cash: 9000, stations: [{ p: a }, { p: b }] }),
  );
  const tap = async (p) => page.mouse.click(...(await spot(page, p)));
  await page.click("#layers");
  // rails.json loads with the game (it also prices old rail corridors).
  await page.check("#rails");
  await page.click("#layers");
  await page.waitForTimeout(500);
  await shot(page, "real-rail");
  await page.click("#connect");
  await page.click("#mode2");
  await page.click("#elevated");
  await tap(a);
  await tap([-1170, 370]);
  let s = await saved(page);
  const via = s.draft.via;
  assert.ok(via.length > 2, "the bend follows the track from the station");
  assert.equal(via.at(-1).length, 2, "the tapped bend");
  assert.ok(via.slice(0, -1).every((v) => v.length === 3));
  assert.deepEqual(via[0], [-1737, 1431, 1], "joins the track beside the station");
  await page.locator("#undoStop", { hasText: "Undo bend" }).click();
  assert.deepEqual((await saved(page)).draft.via, [], "Undo takes the whole bend off");
  await tap([-1170, 370]);
  await tap(b);
  await page.locator("#open").waitFor();
  s = await saved(page);
  const track = s.draft.legs[0];
  for (const p of [[-1372, 728], [-1008, 18], [-1357, -310]])
    assert.ok(
      track.some((v) => v[0] === p[0] && v[1] === p[1]),
      "follows the rail through " + p,
    );
  assert.ok(track.every((v) => v.length === 2));
  assert.deepEqual(track[0], a);
  assert.deepEqual(track.at(-1), b);
  await shot(page, "real-rail-traced");
  // The layer stays on after a reload.
  await page.reload();
  await ready(page);
  assert.equal(await page.isChecked("#rails"), true);
  assert.deepEqual(errors, []);
  await page.close();
});

test("old rail sections are bought separately in Expand, then track on them is cheaper and carries freight", async () => {
  // A regional draft along the old line through Round Rock: every rails.json
  // vertex between the two stations.
  const rr = [
    [9231, -28026], [9200, -28349], [9205, -28447], [9242, -28617],
    [9569, -29473], [9679, -29777],
  ];
  const draft = {
    mode: 3,
    method: "surface",
    kinds: ["surface"],
    fare: 4,
    points: [rr[0], rr.at(-1)],
    legs: [rr],
    via: [],
  };
  const { page, errors } = await open(save([], { cash: 9000, draft }));
  // Not yours yet: the row points to Expand.
  const old = page.locator("#panel .row", { hasText: "Old rail" });
  await old.waitFor();
  let text = await old.innerText();
  const km = Number(text.match(/([\d.]+) km/)[1]);
  assert.ok(km > 1.5 && km < 2.2, text);
  assert.match(text, /Expand/);
  // Expand: tap the brown dashed line to pick the local section.
  await page.click("#tab2");
  await page.selectOption("#city", "Round Rock");
  await page.waitForTimeout(600);
  const view = (p) => [p[0] - 6200, p[1] + 26700];
  await page.mouse.click(...(await spot(page, view([9205, -28447]))));
  const pick = page.locator("#basket .row", { hasText: "Round Rock" });
  await pick.waitFor();
  assert.match(await pick.innerText(), /km · \$\d+/);
  await shot(page, "old-rail-picked");
  await page.click("#buy");
  let s = await saved(page);
  assert.equal(s.rails.length, 1);
  assert.ok(s.cash < 9000);
  // Yours now: no rights, cheaper track, and freight pays to use it.
  await page.click("#tab0");
  await page.locator("#panel .row", { hasText: "Old rail" }).filter({ hasText: "−$" }).waitFor();
  text = await page.locator("#panel .row", { hasText: "Freight" }).innerText();
  assert.match(text, /\+\$/);
  await shot(page, "old-rail-owned");
  await page.close();
  // A line on it: the Lines tab shows the freight fee and its hour, and
  // freight can be turned off.
  const line = { ...draft, id: 1, color: "#ed5027", opened: -12, cost: 200 };
  delete line.via;
  const next = await open(save([line], { cash: 9000, rails: s.rails }));
  await next.page.click("#tab1");
  const row = next.page.locator("#panel .row", { hasText: "Freight" });
  await row.waitFor();
  assert.match(await row.innerText(), /last train/);
  assert.equal(await next.page.locator(".rush .bars i.night").count(), 1);
  await shot(next.page, "old-rail-freight");
  await row.locator("button").click();
  s = await saved(next.page);
  assert.equal(s.lines[0].nofreight, true);
  await next.page.locator("#panel .row", { hasText: "Freight" }).filter({ hasText: "Off" }).waitFor();
  assert.deepEqual([...errors, ...next.errors], []);
  await next.page.close();
});

test("one rail line mixes ground level and tunnel, pays for a portal, and shows depth on hover", async () => {
  const { page, errors } = await open(save([], { cash: 9000 }));
  await page.click("#connect");
  await page.click("#mode2");
  await page.click("#surface");
  await page.mouse.click(...(await spot(page, south)));
  await page.mouse.click(...(await spot(page, downtown)));
  // Construction changes for the next stretch; the route stays.
  await page.click("#deep");
  let s = await saved(page);
  assert.equal(s.draft.points.length, 2, "switching construction keeps the route");
  await page.mouse.click(...(await spot(page, ut)));
  await page.locator("#panel .row", { hasText: "Portals · 1" }).waitFor();
  s = await saved(page);
  assert.deepEqual(s.draft.kinds, ["surface", "deep"]);
  await shot(page, "mixed-draft");
  await page.click("#open");
  await page.click("#open");
  s = await saved(page);
  assert.deepEqual(s.works[0].kinds, ["surface", "deep"]);
  assert.deepEqual(errors, []);
  await page.close();
});

const mixed = () => ({
  points: [south, downtown, ut],
  legs: [
    [south, downtown],
    [downtown, ut],
  ],
  mode: 2,
  fare: 2.5,
  method: "surface",
  kinds: ["surface", "deep"],
  id: 1,
  color: "#ed5027",
});
const middle = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

test("PC: hovering track shows how deep it runs, and Lines names the portal", async () => {
  const { page, errors } = await open(save([mixed()], { cash: 9000 }));
  const tag = page.locator("#depth");
  await page.mouse.move(...(await spot(page, middle(downtown, ut))));
  await tag.waitFor({ state: "visible" });
  assert.match(await tag.innerText(), /Deep tunnel\s+−28 m/);
  await shot(page, "depth-hover-deep");
  await page.mouse.move(...(await spot(page, middle(south, downtown))));
  await page.waitForFunction(() =>
    /Ground level\s+0 m/.test(document.getElementById("depth").innerText),
  );
  await page.mouse.move(...(await spot(page, [-3500, 3500])));
  await tag.waitFor({ state: "hidden" });
  await page.click("#tab1");
  await page
    .locator("#panel .row", { hasText: /Alignment.*1 portal/ })
    .waitFor();
  // Close in on the portal at downtown with trains running: the portal dome
  // and dark trains with lit windows in the tunnel.
  await page.click("#sp1");
  await page.mouse.move(...(await spot(page, downtown)));
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -200);
  await page.waitForTimeout(2500);
  await shot(page, "portal-and-tunnel-trains");
  await page.waitForTimeout(2500);
  await shot(page, "portal-and-tunnel-trains-2");
  assert.deepEqual(errors, []);
  await page.close();
});

test("phone: tapping track in Lines shows its depth for a moment", async () => {
  const { page, errors } = await open(save([mixed()], { cash: 9000 }), {
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await page.click("#tab1");
  await page.touchscreen.tap(...(await spot(page, middle(downtown, ut))));
  const tag = page.locator("#depth");
  await tag.waitFor({ state: "visible" });
  assert.match(await tag.innerText(), /Deep tunnel\s+−28 m/);
  await shot(page, "depth-tap-phone");
  await tag.waitFor({ state: "hidden", timeout: 5000 });
  assert.deepEqual(errors, []);
  await page.close();
});

test("each mode draws its own vehicle, on the surface and underground", async () => {
  // Five east-west lines, one per mode, 300 m apart through Downtown; then the
  // three rail modes again in deep tunnel.
  const row = (y, mode, method) => {
    const points = [-3000, -1500, 0, 1500, 3000].map((x) => [x, y]);
    return mode < 2
      ? bus(points.map(stop), { mode, fare: 2 })
      : { points, legs: points.slice(1).map((p, k) => [points[k], p]), mode, fare: 3, method };
  };
  const views = [
    ["vehicle-models", [0, 1, 2, 3, 4].map((m, i) => row(-900 + i * 450, m, "surface"))],
    ["vehicle-models-underground", [2, 3, 4].map((m, i) => row(-450 + i * 450, m, "deep"))],
  ];
  for (const [name, lines] of views) {
    const { page, errors } = await open(save(lines, { cash: 90000, stations: [] }));
    const mid = await spot(page, [0, 0]);
    await page.mouse.move(...mid);
    for (let i = 0; i < 3; i++) {
      await page.mouse.wheel(0, -100);
      await page.waitForTimeout(150);
    }
    await page.waitForTimeout(2500);
    await shot(page, name);
    assert.deepEqual(errors, []);
    await page.close();
  }
});

test("Layers hides lines, stations, vehicles and developments without touching the game", async () => {
  const line = bus([south, downtown, ut]);
  for (const phone of [false, true]) {
    const { page, errors } = await open(
      save([line], { cash: 9000 }),
      phone
        ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
        : {},
    );
    await page.click("#layers");
    await page.waitForTimeout(300);
    await shot(page, phone ? "layers-phone" : "layers-pc");
    // Real transit's switch and its strength share one row.
    const [check, range] = await Promise.all(
      ["#actual", "#opacity"].map((s) => page.locator(s).boundingBox()),
    );
    assert.ok(Math.abs(check.y + check.height / 2 - (range.y + range.height / 2)) < 6);
    assert.ok(range.x > check.x);
    assert.equal(await page.locator("#legend a").count(), 0, "credit sits on the map");
    assert.ok(await page.locator("#credit").isVisible());
    if (!phone) {
      const before = await page.locator("#map").screenshot();
      await page.uncheck("#showLines");
      await page.uncheck("#showStations");
      await page.waitForTimeout(300);
      const after = await page.locator("#map").screenshot();
      assert.notDeepEqual(before, after, "lines and stations leave the map");
      await page.uncheck("#showVehicles");
      await page.uncheck("#showSites");
      await page.click("#layers");
      await page.waitForTimeout(500);
      await shot(page, "layers-hidden");
      const s = await saved(page);
      assert.equal(s.lines.length, 1, "the line still runs");
      assert.equal(s.stations.length, 3);
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
});

test("regional planning inspects demand, saves an alternative and upgrades an active line", async () => {
  const { page, errors } = await open(save([{ ...bus([south, downtown, ut]), id: 1 }]));
  await page.click("#sp0");
  await page.click("#connect");
  await page.mouse.click(...(await at(page, south)));
  await page.mouse.click(...(await at(page, downtown)));
  await page.click("#saveStudy");
  await page.click("[data-load]");
  await page.click("#help");
  await page.click("#gm-plan");
  await page.locator(".od-tabs").waitFor();
  await page.locator("#planning nav").getByText("Budget").click();
  await page.locator("#planBody select").selectOption({ label: "Down 10%" });
  assert.doesNotMatch(await page.innerText("#planBody"), /NaN/);
  await page.locator("#planning nav").getByText("Service").click();
  await page.locator(".service-desk select").nth(1).selectOption("monthly");
  await page.locator(".service-desk button", { hasText: "Bike hub" }).click();
  await page.locator(".service-desk button", { hasText: "Launch express" }).click();
  await page.click("#planClose");
  const s = await saved(page);
  assert.equal(s.alternatives.length, 1);
  assert.equal(s.lines[0].pass, "monthly");
  assert.ok(s.lines[0].platforms[south.join(",")].bike);
  assert.equal(s.lines[1].expressOf, 1);
  assert.deepEqual(errors, []);
  await page.close();
});

test("live rail buyout matches the blueprint and a profile drag reprices it", async () => {
  const points = [
    [-1300, 1400],
    [1550, -1650],
  ];
  const { page, errors } = await open(
    save([], {
      cash: 20000,
      coached: true,
      stations: points.map((p) => ({ p, plan: true })),
    }),
  );
  try {
    await page.click("#mode2");
    await page.click("#connect");
    await page.click("#elevated");
    for (const v of [points[0], [-200, -1400]]) await page.mouse.click(...(await spot(page, v)));
    const end = await spot(page, points[1]);
    await page.mouse.move(...end);
    await page.locator("#surveyCurve", { hasText: /R \d+ m/ }).waitFor();
    const impact = await page.innerText("#surveyImpact");
    const total = await page.innerText("#surveyTotal");
    assert.match(impact, /^[1-9]\d* demolition/);
    await page.mouse.click(...end);
    await page.locator("#surveyLabel", { hasText: "Blueprint" }).waitFor();
    assert.equal(await page.innerText("#surveyImpact"), impact);
    assert.equal(await page.innerText("#surveyTotal"), total);
    await page.click("#profileSwitch");
    const handle = await page.locator("#sectionGraph [data-leg]").boundingBox();
    const x = handle.x + handle.width / 2,
      y = handle.y + handle.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - 20, { steps: 4 });
    await page.mouse.up();
    await page.waitForFunction(
      (old) => document.querySelector("#surveyTotal").textContent !== old,
      total,
    );
    const state = await saved(page);
    assert.ok(Object.values(state.draft.design)[0].height > 8);
    assert.equal(state.cash, 20000);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

test("Space toggles pause and resumes the last speed without stealing form input", async () => {
  const { page, errors } = await open(save([], {coached:true}));
  try {
    const speed = () => page.locator("#speed .active").getAttribute("id");
    await page.keyboard.press("Space");
    assert.equal(await speed(),"sp1");
    await page.click("#sp2");
    await page.keyboard.down("Space");
    await page.keyboard.down("Space");
    await page.keyboard.up("Space");
    assert.equal(await speed(),"sp0");
    await page.keyboard.press("Space");
    assert.equal(await speed(),"sp2");
    await page.locator("#busPolicy").focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("Escape");
    assert.equal(await speed(),"sp2");
    assert.deepEqual(errors,[]);
  } finally {
    await page.close();
  }
});
