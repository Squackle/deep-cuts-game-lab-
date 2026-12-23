// Right of Way browser check for lots in Develop: a tap drops a square lot by
// the nearest street, then corners drag, + dots and edges add corners, the
// middle moves it, long-press-and-lift or right-click removes a corner, and a zoom
// bubble follows a finger, on a computer and a phone, in headless Chromium
// against a local static server.
// Screenshots go to ROW_SHOTS when set (ROW_SHOTS_LOG=1 also prints them).
//   ROW_URL=http://127.0.0.1:4192/right-of-way/ node --test scripts/right-of-way-lots-browser.mjs
// PLAYWRIGHT_MODULE points at playwright-core's index.mjs; CHROME_PATH may
// point at a local Chromium.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const url = process.env.ROW_URL || "http://127.0.0.1:4192/right-of-way/";
const KEY = "right-of-way.tx.1";

const owned = ["-1,-1", "0,-1", "-1,0", "0,0"];
const stops = [
  [200, -2400],
  [-10, -300],
  [-200, 1500],
];
const save = JSON.stringify({
  cash: 2000,
  owned,
  lines: [
    {
      id: 1,
      color: "#008268",
      points: stops,
      legs: stops.slice(1).map((p, k) => [stops[k], p]),
      mode: 2,
      fare: 1.5,
      method: "surface",
      opened: -40,
    },
  ],
  nextLine: 2,
  sites: [],
  drawings: [],
  month: 1,
  bonus: false,
  coached: true,
  seen: true,
  stations: stops.map((p) => ({ p })),
});

let browser;
test.before(
  async () =>
    (browser = await chromium.launch({
      executablePath: process.env.CHROME_PATH || undefined,
      args: process.env.CHROME_PATH
        ? ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
        : [],
    })),
);
test.after(() => browser?.close());

async function open(opts = {}, seed = save) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, ...opts });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  await page.addInitScript(
    ([key, s]) => {
      if (!sessionStorage.getItem("seeded")) {
        localStorage.setItem(key, s);
        localStorage.setItem(key + ".coach", "done");
        sessionStorage.setItem("seeded", "1");
      }
    },
    [KEY, seed],
  );
  await page.goto(url + "?play");
  await page.waitForFunction(() => /\d/.test(document.querySelector("#rides")?.textContent || ""), null, {
    timeout: 180000,
  });
  await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
  await page.click("#tab3");
  await page.waitForTimeout(500);
  return { page, errors };
}
const shot = async (page, name) => {
  if (!process.env.ROW_SHOTS) return;
  mkdirSync(process.env.ROW_SHOTS, { recursive: true });
  await page.screenshot({ path: process.env.ROW_SHOTS + "/" + name + ".png" });
  if (process.env.ROW_SHOTS_LOG) {
    const jpg = await page.screenshot({ type: "jpeg", quality: 60 });
    console.log("SHOT " + name + " " + jpg.toString("base64"));
  }
};
const lot = (page) => page.evaluate(() => window.__rightOfWayLot.state());
const at = (page, p) => page.evaluate((p) => window.__rightOfWayLot.at(p), p);
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
// The lot's longest edge on screen: [i, a, b].
const longest = (r) =>
  r
    .map((p, i) => [i, p, r[(i + 1) % r.length]])
    .reduce((x, y) => (Math.hypot(y[2][0] - y[1][0], y[2][1] - y[1][1]) > Math.hypot(x[2][0] - x[1][0], x[2][1] - x[1][1]) ? y : x));
const middleOf = (r) => r.reduce((a, p) => [a[0] + p[0] / r.length, a[1] + p[1] / r.length], [0, 0]);
const acres = (t) => Number(t.match(/([\d.]+) ac/)[1]);
const settle = (page) => page.waitForTimeout(450);
// After a drop the map glides in until the lot is big enough to shape.
const span = (r) => Math.max(...r.map((p) => p[0])) - Math.min(...r.map((p) => p[0]));
const zoomed = (page) =>
  page.waitForFunction(
    () => {
      const r = window.__rightOfWayLot.state().ring;
      return r.length && Math.max(...r.map((p) => p[0])) - Math.min(...r.map((p) => p[0])) > 100;
    },
    null,
    { timeout: 60000 },
  );
async function drag(page, from, to, steps = 12) {
  await page.mouse.move(...from);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++)
    await page.mouse.move(from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps);
  await page.mouse.up();
  await settle(page);
}
// Real touch input through the DevTools protocol (Playwright only taps).
async function touch(page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, p) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: p ? [{ x: p[0], y: p[1], radiusX: 6, radiusY: 6, id: 1 }] : [],
    });
  return {
    async drag(from, to, steps = 12, check) {
      await send("touchStart", from);
      for (let i = 1; i <= steps; i++) {
        await send("touchMove", [
          from[0] + ((to[0] - from[0]) * i) / steps,
          from[1] + ((to[1] - from[1]) * i) / steps,
        ]);
        await page.waitForTimeout(16);
      }
      if (check) await check();
      await send("touchEnd");
      await settle(page);
    },
    async hold(p, ms = 800) {
      await send("touchStart", p);
      await page.waitForTimeout(ms);
      await send("touchEnd");
      await settle(page);
    },
    async tap(p) {
      await send("touchStart", p);
      await page.waitForTimeout(40);
      await send("touchEnd");
      await settle(page);
    },
  };
}

test("computer: a click drops a lot that fits its city block, then corners, edges and the middle reshape it", async () => {
  const { page, errors } = await open();
  assert.match(await page.locator("#panel").innerText(), /Tap land near a station to drop a lot/);
  // Zoomed out: the lot is tiny, so the map comes in until it can be shaped.
  await page.mouse.click(...(await at(page, [150, -700])));
  await zoomed(page);
  await settle(page);
  let s = await lot(page);
  assert.equal(s.drawing, true);
  const n0 = s.ring.length;
  assert.ok(n0 >= 3);
  const side = span(s.ring);
  assert.ok(side > 100 && side < 220, "zoomed in to shape it: " + side);
  // Inside its block, off the streets: no street to close, at most about a
  // block piece of 50 m by 50 m (2.2 times that when the block is small).
  assert.match(s.text, /^\d\.\d\d ac · \$[\d.]+[KMB]? · \d+%$/);
  assert.ok(acres(s.text) > 0.1 && acres(s.text) < 1.4, s.text);
  assert.equal(s.issue, "");
  const live = await page.locator("#lotLive").innerText();
  assert.match(live, /Acres\s*\d\.\d\d/);
  assert.doesNotMatch(live, /Street closed/);
  assert.match(live, /Station area/);
  assert.ok(await page.locator("#review").isEnabled());
  // The lot's front is parallel to a street: not square to the map unless
  // the street is.
  await shot(page, "lot-dropped-pc");

  // Drag a corner outward: bigger lot, new numbers.
  const before = acres(s.text),
    centre = middleOf(s.ring),
    out = [s.ring[0][0] - centre[0], s.ring[0][1] - centre[1]].map((v) => v * 0.6);
  await drag(page, s.ring[0], [s.ring[0][0] + out[0], s.ring[0][1] + out[1]]);
  s = await lot(page);
  assert.ok(acres(s.text) > before, "a corner drag grows it");
  assert.equal(s.back, 1, "the drag sits in Undo");

  // Click a + dot: a corner at that edge's middle.
  let [, a1, b1] = longest(s.ring);
  await page.mouse.click(...mid(a1, b1));
  await settle(page);
  s = await lot(page);
  assert.equal(s.ring.length, n0 + 1);
  // Click elsewhere on an edge (a computer may): a corner where it lands.
  const [, e, f] = longest(s.ring);
  await page.mouse.click(e[0] + (f[0] - e[0]) * 0.25, e[1] + (f[1] - e[1]) * 0.25);
  await settle(page);
  s = await lot(page);
  assert.equal(s.ring.length, n0 + 2);
  // Drag a + dot: a new corner follows the pointer.
  [, a1, b1] = longest(s.ring);
  const dot = mid(a1, b1);
  await drag(page, dot, [dot[0], dot[1] - 30]);
  s = await lot(page);
  assert.equal(s.ring.length, n0 + 3);

  // Drag the middle: every corner moves together.
  const w0 = s.world;
  const middle = s.ring.reduce((a, p) => [a[0] + p[0] / s.ring.length, a[1] + p[1] / s.ring.length], [0, 0]);
  await drag(page, middle, [middle[0] + 40, middle[1] + 25]);
  s = await lot(page);
  const dx = s.world.map((p, i) => p[0] - w0[i][0]);
  assert.ok(dx.every((v) => Math.abs(v - dx[0]) <= 1) && dx[0] > 10, "the whole lot moved");

  // Right-click a corner: gone. Undo brings it back.
  await page.mouse.click(...s.ring[2], { button: "right" });
  await settle(page);
  assert.equal((await lot(page)).ring.length, n0 + 2);
  await page.click("#back");
  await settle(page);
  assert.equal((await lot(page)).ring.length, n0 + 3);
  await shot(page, "lot-shaped-pc");

  // Review, then buy as before.
  await page.click("#review");
  await settle(page);
  assert.equal((await lot(page)).site, "listed");
  await page.click("#buy");
  await settle(page);
  assert.match(await page.locator("#panel").innerText(), /Prepare land|Demolish/);
  assert.deepEqual(errors, []);
  await page.close();
});

test("computer: Fill splits a zone into lots, picks a building for each, then builds them all", async () => {
  const { page, errors } = await open();
  await page.mouse.click(...(await at(page, [150, -700])));
  await zoomed(page);
  await settle(page);
  // Stretch the lot into a zone: every corner pulled out from the middle,
  // across the streets around its block.
  let s = await lot(page);
  for (let i = 0; i < s.ring.length; i++) {
    const r = (await lot(page)).ring,
      m = middleOf(r),
      p = r[i];
    await drag(page, p, [m[0] + (p[0] - m[0]) * 2.4, m[1] + (p[1] - m[1]) * 2.4]);
  }
  s = await lot(page);
  assert.ok(acres(s.text) > 2, "a zone: " + s.text);
  assert.match(await page.locator("#fill").getAttribute("class"), /primary/, "Fill leads for a big zone");
  await page.click("#fill");
  await page.waitForFunction(() => window.__rightOfWayLot.state().fill?.busy === false, null, { timeout: 60000 });
  s = await lot(page);
  assert.ok(s.fill.n >= 4, "split into lots: " + s.fill.n);
  assert.ok(s.fill.built >= 1, "at least one lot gets a building: " + JSON.stringify(s.fill));
  // Shops only pay where shoppers are: a big zone mixes uses.
  const mix = new Set(s.fill.lots.filter((l) => l.use >= 0).map((l) => l.use));
  if (s.fill.built >= 6) assert.ok(mix.size >= 2, "more than one use: " + [...mix]);
  const panelText = await page.locator("#panel").innerText();
  assert.match(panelText, /Cost/);
  assert.match(panelText, /Net \/ month/);
  assert.match(panelText, /Return\s*[\d.]+% \/ yr/);
  assert.match(await page.locator("#fillGo").innerText(), /Build · \$/);
  await shot(page, "fill-zone-pc");
  // A tap on a lot changes its use.
  const first = s.fill.lots.find((l) => l.use >= 0);
  await page.mouse.click(...first.p);
  await settle(page);
  const after = (await lot(page)).fill.lots.find((l) => l.p[0] === first.p[0] && l.p[1] === first.p[1]);
  assert.notEqual(after.use, first.use, "the tapped lot changed use");
  s = await lot(page);
  const built = s.fill.built,
    before = s.sites.length;
  await page.click("#fillGo");
  await settle(page);
  s = await lot(page);
  assert.equal(s.fill, null);
  assert.equal(s.drawing, false);
  assert.equal(s.sites.length, before + built, "every picked lot is under construction");
  assert.ok(s.sites.every(([phase]) => phase === "building"));
  await shot(page, "fill-built-pc");
  assert.deepEqual(errors, []);
  await page.close();
});

test("computer: a lot across a street becomes one building each side with a sky bridge", async () => {
  const { page, errors } = await open();
  await page.mouse.click(...(await at(page, [150, -700])));
  await zoomed(page);
  await settle(page);
  for (let i = 0; i < (await lot(page)).ring.length; i++) {
    const r = (await lot(page)).ring,
      m = middleOf(r),
      p = r[i];
    await drag(page, p, [m[0] + (p[0] - m[0]) * 2.4, m[1] + (p[1] - m[1]) * 2.4]);
  }
  await settle(page);
  let s = await lot(page);
  assert.ok(s.cut && s.cut[0] >= 2 && s.cut[1] >= 1, "split at the street: " + JSON.stringify(s.cut) + " " + s.issue);
  assert.equal(s.issue, "", "no street closing needed");
  await shot(page, "street-split-pc");
  await page.click("#review");
  await settle(page);
  s = await lot(page);
  assert.equal(s.site, "listed");
  assert.ok(s.pieces >= 2, "pieces listed: " + s.pieces);
  await page.click("#buy");
  await settle(page);
  s = await lot(page);
  const groups = s.sites.filter(([, , g]) => g);
  assert.ok(groups.length >= 2 && groups.every(([phase, , g]) => phase === "owned" && g === groups[0][2]), JSON.stringify(s.sites));
  assert.deepEqual(errors, []);
  await page.close();
});

test("computer: a lot far from a station turns red and Review waits", async () => {
  const { page, errors } = await open();
  // Owned land, but 3 km from the nearest station.
  await page.mouse.click(...(await at(page, [-3000, -2000])));
  await zoomed(page);
  await settle(page);
  let s = await lot(page);
  assert.match(s.issue, /900 m of a station/);
  await shot(page, "lot-too-far-pc");
  s = await lot(page);
  assert.ok(s.issue, "an issue shows while shaping");
  assert.ok(await page.locator("#review").isDisabled());
  assert.ok((await page.locator("#lotLive").innerText()).length > 10);
  await page.click("#draw");
  await settle(page);
  assert.equal((await lot(page)).drawing, false, "Cancel drops the lot");
  assert.deepEqual(errors, []);
  await page.close();
});

test("phone: tap drops a lot; a finger drags corners with a zoom bubble, taps + and long-presses", async () => {
  const { page, errors } = await open({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const fingers = await touch(page);
  const target = await at(page, [150, -700]);
  assert.ok(target[1] > 60 && target[1] < 500, "the drop spot is above the panel: " + target);
  await fingers.tap(target);
  await zoomed(page);
  await settle(page);
  let s = await lot(page);
  const n0 = s.ring.length;
  assert.ok(n0 >= 3);
  const side = span(s.ring);
  assert.ok(side > 100, "big enough for fingers: " + side);
  // Corner handles are finger-sized: a press 14 px off still takes the corner.
  const c0 = s.ring[0],
    start = [c0[0] + 10, c0[1] + 10],
    to = [start[0] - 40, start[1] - 30];
  let bubble = null;
  await fingers.drag(start, to, 12, async () => {
    bubble = await page.evaluate(() => {
      const l = document.querySelector("#loupe");
      if (!l || l.hidden) return null;
      const r = l.getBoundingClientRect();
      return [r.left, r.top, r.width];
    });
    await shot(page, "lot-bubble-phone");
  });
  assert.ok(bubble, "the zoom bubble shows while a finger drags a corner: " + JSON.stringify(await lot(page)));
  assert.ok(bubble[1] + bubble[2] < to[1] + 10, "it sits above the finger");
  assert.equal(await page.evaluate(() => document.querySelector("#loupe").hidden), true, "and hides after");
  s = await lot(page);
  assert.ok(
    Math.abs(s.ring[0][0] - (c0[0] - 40)) < 4 && Math.abs(s.ring[0][1] - (c0[1] - 30)) < 4,
    "the corner kept its offset from the finger: " + JSON.stringify([c0, s.ring[0]]),
  );
  // Tap a + dot: one more corner.
  const [, a1, b1] = longest(s.ring);
  await fingers.tap(mid(a1, b1));
  s = await lot(page);
  assert.equal(s.ring.length, n0 + 1);
  // Long-press a corner, then lift: one fewer again.
  await fingers.hold(s.ring[2]);
  s = await lot(page);
  assert.equal(s.ring.length, n0);
  // A finger on the middle moves the lot, not the map.
  const w0 = s.world,
    m = middleOf(s.ring);
  await fingers.drag(m, [m[0] + 30, m[1] + 20]);
  s = await lot(page);
  assert.ok(s.world[0][0] - w0[0][0] > 10, "the lot moved");
  assert.match(await page.locator("#lotLive").innerText(), /Acres/);
  await shot(page, "lot-shaped-phone");
  assert.deepEqual(errors, []);
  await page.close();
});

// Regional growth (growth.mjs): the Develop tab shows the region's yearly
// growth and an employer looking for a site, and a cleared lot by a fitting
// station can be offered to it.
test("an employer looking for a site buys a cleared lot near a strong station", async () => {
  const ring = [
    [40, -350],
    [140, -350],
    [140, -250],
    [40, -250],
  ];
  const seeded = JSON.parse(save);
  // A second lot, bought but not cleared, far from any fitting station and
  // too small: its box stays empty.
  const far = [
    [6000, 6000],
    [6040, 6000],
    [6040, 6040],
    [6000, 6040],
  ];
  seeded.sites = [
    { p: [90, -300], ring, phase: "ready", cost: 20, clear: 1, land: 18, occupied: false },
    { p: [6020, 6020], ring: far, phase: "owned", cost: 5, clear: 1, land: 4, occupied: false },
  ];
  seeded.month = 13;
  // A current save: its lots aren't redrawn at the streets on load.
  seeded.streetSplit = 1;
  seeded.growth = {
    people: 5.4e6,
    jobs: 2.65e6,
    won: [[-10, -300, 900, 120, 80000]],
    homes: 0,
    units: 155000,
    share: 0.02,
    pace: 0.92,
    year: 1,
    next: 4,
    search: { kind: "Tech campus", jobs: 3000, need: 1.75, acres: 1, from: 12, ends: 24, best: 2.2, fits: [[-10, -300, 2.2]] },
    campuses: [],
    wins: 0,
  };
  const { page, errors } = await open({}, JSON.stringify(seeded));
  const panel = page.locator("#panel");
  assert.match(await panel.innerText(), /Region \/ yr/);
  // Each station area shows its stars on the map; the fitting one at 2.2.
  const stars = (await lot(page)).stars;
  assert.ok(stars.some(([t, ok]) => t === "2.2★" && ok), JSON.stringify(stars));
  assert.ok(stars.length >= 2, "every station area gets stars: " + JSON.stringify(stars));
  assert.match(await page.locator("#campus").innerText(), /Tech campus\s*⇄ busy stations · 3,000 jobs · 11 mo/);
  // Its pull shows as a short line with the full reason on hover.
  assert.equal(await page.locator("#campus .like").getAttribute("title"), "Wants stations with lots of riders");
  // The card leads with the kind's own symbol (a screen for a tech campus).
  assert.equal(await page.locator("#campus svg.sym path").getAttribute("d"), "M4 5h16v11H4zM9 20h6M12 16v4");
  // A red count on Develop while they look.
  const badge = () =>
    page.evaluate(() => {
      const b = document.querySelector("#tab3"),
        a = getComputedStyle(b, "::after");
      return b.classList.contains("badge") ? a.content + " " + a.backgroundColor : "";
    });
  assert.equal(await badge(), '"1" rgb(217, 48, 37)');
  // A filled green check: some of your land meets what it wants.
  assert.equal(await page.locator("#campus .meet.ok").count(), 1);
  assert.equal(await page.locator("#campus .meet").innerText(), "✓");
  await shot(page, "employer-search");
  // In the portfolio each unbuilt lot has its box: the far, small one empty.
  await page.click("#portfolio");
  await page.waitForSelector("#returnLand");
  assert.equal(await page.locator("#panel h3 .meet").count(), 2);
  assert.equal(await page.locator("#panel h3 .meet.ok").count(), 1);
  await page.click("#returnLand");
  await page.waitForSelector("#campusFind");
  // The pin goes to your cleared lot that fits first and opens it, then to the
  // fitting station areas.
  await page.click("#campusFind");
  await page.waitForSelector("#offer");
  // The open lot's own box is checked, with nothing in red.
  assert.equal(await page.locator("#panel .note.need .meet.ok").count(), 1);
  assert.equal(await page.locator("#panel .note.need .neg").count(), 0);
  await page.click("#campusFind");
  await page.waitForTimeout(300);
  assert.ok(await page.locator("#offer").count(), "the lot stays open");
  assert.match(await page.locator("#offer").innerText(), /Offer to Tech campus · \+\$31\.5/);
  await shot(page, "employer-offer");
  await page.click("#offer");
  await page.waitForFunction(() => !document.querySelector("#campus"));
  assert.equal(await badge(), "");
  const kept = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  assert.equal(kept.sites.length, 1);
  assert.equal(kept.growth.campuses.length, 1);
  assert.equal(kept.growth.campuses[0].jobs, 3000);
  // The month's net lands on top of the $31.5M sale.
  assert.ok(kept.cash >= 2031.49, "paid for the land: " + kept.cash);
  await shot(page, "employer-campus");
  assert.deepEqual(errors, []);
  await page.close();
});

// A campus covers the whole lot it was built on (not a small square at its
// middle), and a new lot can't be dropped over it.
test("a campus fills the lot it was built on and keeps that land", async () => {
  const ring = [
    [20, -380],
    [180, -380],
    [180, -220],
    [20, -220],
  ];
  const c = [100, -300];
  const seeded = JSON.parse(save);
  seeded.month = 40;
  seeded.growth = {
    people: 5.4e6,
    jobs: 2.65e6,
    won: [[-10, -300, 900, 120, 80000]],
    homes: 0,
    units: 155000,
    share: 0.02,
    pace: 0.92,
    year: 3,
    next: 9,
    search: null,
    campuses: [{ p: c, ring, jobs: 3000, kind: "Hospital", opens: 30 }],
    wins: 1,
  };
  const { page, errors } = await open({}, JSON.stringify(seeded));
  const span = async () => {
    const [a, b] = [await at(page, ring[0]), await at(page, ring[2])];
    return Math.hypot(b[0] - a[0], b[1] - a[1]);
  };
  for (let i = 0; i < 30 && (await span()) < 260; i++) {
    await page.mouse.move(...(await at(page, c)));
    await page.mouse.wheel(0, -120);
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(1200);
  assert.ok((await span()) >= 260, "zoomed in on the campus: " + (await span()));
  // Brightness at points a share of the way from the middle to each corner.
  const light = async (k) => {
    const pts = [];
    for (const q of ring) pts.push(await at(page, [c[0] + (q[0] - c[0]) * k, c[1] + (q[1] - c[1]) * k]));
    return page.evaluate((pts) => {
      const m = document.getElementById("map"),
        r = m.getBoundingClientRect(),
        f = m.width / r.width,
        g = m.getContext("2d");
      return (
        pts.reduce((a, [x, y]) => {
          const d = g.getImageData((x - r.left) * f, (y - r.top) * f, 1, 1).data;
          return a + (d[0] + d[1] + d[2]) / 3;
        }, 0) / pts.length
      );
    }, pts);
  };
  const inside = await light(0.6),
    outside = await light(1.7);
  await shot(page, "campus-fills-lot");
  // Its badge shows the hospital's cross: white at the middle, the dark
  // badge between the cross's arms.
  const [bx, by] = await at(page, c);
  const glow = await page.evaluate(
    ([x, y]) => {
      const m = document.getElementById("map"),
        r = m.getBoundingClientRect(),
        f = m.width / r.width,
        g = m.getContext("2d"),
        px = (u, v) => {
          const d = g.getImageData((u - r.left) * f, (v - r.top) * f, 1, 1).data;
          return (d[0] + d[1] + d[2]) / 3;
        };
      return [px(x, y), px(x + 4.5, y + 4.5)];
    },
    [bx, by],
  );
  assert.ok(glow[0] > 200 && glow[1] < 110, "a cross on the hospital's badge: " + glow);
  assert.ok(inside < outside - 60, "the lot is dark with the campus: " + inside + " vs " + outside);
  // Tapping the campus starts a lot that can't go there.
  await page.mouse.click(...(await at(page, [c[0] + 40, c[1] + 40])));
  await settle(page);
  const s = await lot(page);
  assert.equal(s.drawing, true);
  assert.match(s.issue, /campus/);
  assert.ok(await page.locator("#review").isDisabled());
  assert.deepEqual(errors, []);
  await page.close();
});
