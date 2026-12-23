// Right of Way pan benchmark: loads a saved 12-line network, drags the map for a few
// seconds at several zoom levels and reports frames per second. Headless Chromium on
// a CI runner, not a phone. Usage:
//   node scripts/right-of-way-pan-bench.mjs label=http://host/right-of-way/ [label2=url2]
// PLAYWRIGHT_MODULE points at playwright-core's index.mjs (as in lab-browser-smoke).
import { readFileSync, appendFileSync } from "node:fs";
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright-core"
);
const root = new URL("../right-of-way/", import.meta.url);
const { streets } = await import(new URL("streets.mjs", root));
const { inside } = await import(new URL("engine.mjs", root));

// A deterministic established network: 7 bus, 2 BRT and 3 rail lines across Austin.
function network() {
  const road = streets(readFileSync(new URL("streets.bin", root)).buffer);
  const owned = [];
  for (let a = -6; a <= 5; a++)
    for (let b = -8; b <= 6; b++)
      if (inside([a * 4000 + 2000, b * 4000 + 2000])) owned.push(a + "," + b);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lines = [];
  for (let i = 0; i < 12; i++) {
    const mode = i < 7 ? 0 : i < 9 ? 1 : 2,
      ang = (i / 12) * Math.PI * 2,
      r = 9000 + rnd() * 6000;
    const ends = [
      [-Math.cos(ang) * r, -Math.sin(ang) * r],
      [Math.cos(ang) * r, Math.sin(ang) * r],
    ];
    const pts = [];
    for (let k = 0; k <= 8; k++)
      pts.push(
        ends[0].map(
          (v, m) => v + ((ends[1][m] - v) * k) / 8 + (rnd() - 0.5) * 900,
        ),
      );
    let points = pts,
      legs = [];
    if (mode < 2) {
      points = [];
      let prev = -1;
      for (const id of pts.map((p) => road.snap(p)).filter((v) => v >= 0)) {
        if (prev >= 0) {
          const leg = road.route(prev, id, owned);
          if (!leg) continue;
          legs.push(leg);
        }
        points.push(road.point(id));
        prev = id;
      }
    }
    lines.push({
      points,
      legs,
      mode,
      fare: [1.25, 2, 2.5][mode],
      method: mode < 2 ? "road" : i % 2 ? "elevated" : "cut",
    });
  }
  const s = {
    cash: 5000,
    owned,
    lines,
    sites: [],
    drawings: [],
    month: 3,
    bonus: true,
  };
  s.stations = lines.flatMap((l) => l.points.map((p) => ({ p })));
  return JSON.stringify(s);
}

const profiles = {
  desktop: {
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    throttle: 1,
  },
  "phone-like (390x844, 2x pixels, 4x CPU slowdown)": {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    throttle: 4,
  },
};
const state = network();
// Two neighbouring bus stops near Austin's centre, for a Build-tab planning check.
const plan = (() => {
  const lines = JSON.parse(state).lines.filter((l) => l.mode === 0);
  let best = null;
  for (const l of lines)
    for (let k = 1; k < l.points.length; k++) {
      const [a, b] = [l.points[k - 1], l.points[k]];
      const far = Math.max(Math.hypot(...a), Math.hypot(...b));
      if (
        Math.hypot(a[0] - b[0], a[1] - b[1]) > 400 &&
        (!best || far < best.far)
      )
        best = { a, b, far };
    }
  return best;
})();
const targets = process.argv.slice(2).map((a) => a.split(/=(.*)/s).slice(0, 2));
const browser = await chromium.launch();
const rows = [],
  errors = [];
for (const [profile, opts] of Object.entries(profiles))
  for (const [label, url] of targets) {
    const { throttle, ...context } = opts;
    const page = await browser.newPage(context);
    page.on("pageerror", (e) => {
      console.log(label, "pageerror", e.message);
      errors.push(label + ": " + e.message);
    });
    await page.addInitScript((s) => {
      localStorage.setItem("right-of-way.tx.1", s);
      HTMLCanvasElement.prototype.setPointerCapture = () => {};
    }, state);
    const t0 = Date.now();
    // ?play opens the city (the plain address opens the main menu).
    await page.goto(url + "?play");
    await page.waitForFunction(
      () =>
        document.querySelector("#notice")?.hidden &&
        document.querySelector("#tab0"),
      null,
      { timeout: 180000 },
    );
    const load = Date.now() - t0;
    let planning = null;
    if (!opts.isMobile) {
      // Connect two stations in the Build tab and time the ridership preview.
      await page.waitForFunction(() =>
        /\d/.test(document.querySelector("#rides").textContent),
      );
      const box = await page.locator("#map").boundingBox();
      const W = box.width,
        H = box.height,
        z = Math.min((W - 340) / 8800, H / 8500);
      const at = ([px, py]) => [(W + 320) / 2 + px * z, box.y + H / 2 + py * z];
      await page.click("#connect");
      await page.mouse.click(...at(plan.a));
      const t = Date.now();
      await page.mouse.click(...at(plan.b));
      planning = await page
        .waitForFunction(
          () => /\d/.test(document.querySelector("#pred")?.textContent || ""),
          null,
          { timeout: 15000 },
        )
        .then(() => Date.now() - t)
        .catch(() => "failed");
      console.log(profile, label, "plan preview ms", planning);
      await page.click("#cancel").catch(() => {});
    }
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
    await page.evaluate(() => document.querySelector("#sp1")?.click());
    await page.waitForTimeout(2500);
    const requests = [];
    page.on("request", (r) => requests.push(r.url()));
    const zoomBy = async (n) => {
      await page.evaluate((n) => {
        for (let i = 0; i < Math.abs(n); i++)
          document.querySelector(n > 0 ? "#plus" : "#minus").click();
      }, n);
      await page.waitForTimeout(1500);
    };
    for (const [view, steps] of [
      ["city", 0],
      ["street", 3],
      ["metro", -6],
      ["region", -3],
    ]) {
      await zoomBy(steps);
      const r = await page.evaluate(async () => {
        const c = document.querySelector("#map"),
          rect = c.getBoundingClientRect();
        let x = rect.width / 2,
          y = rect.top + rect.height / 2;
        const ev = (type) =>
          c.dispatchEvent(
            new PointerEvent(type, {
              pointerId: 7,
              clientX: x,
              clientY: y,
              button: 0,
              buttons: 1,
              bubbles: true,
            }),
          );
        ev("pointerdown");
        const times = [],
          end = performance.now() + 4000;
        let k = 0;
        await new Promise((done) =>
          requestAnimationFrame(function f(t) {
            times.push(t);
            if (t > end) return done();
            // Sweep out over new ground for 1.5 s, then back over what was just seen.
            const dir = Math.floor(k++ / 90) % 2 ? -1 : 1;
            x += 9 * dir;
            y += 5 * dir;
            ev("pointermove");
            requestAnimationFrame(f);
          }),
        );
        ev("pointerup");
        const gaps = times
          .slice(1)
          .map((t, i) => t - times[i])
          .sort((a, b) => a - b);
        return {
          fps: (times.length - 1) / ((times.at(-1) - times[0]) / 1000),
          p95: gaps[Math.floor(gaps.length * 0.95)],
          worst: gaps.at(-1),
        };
      });
      rows.push({ profile, label, view, ...r });
      console.log(
        profile,
        label,
        view,
        "fps",
        r.fps.toFixed(1),
        "p95 frame ms",
        r.p95.toFixed(1),
        "worst",
        r.worst.toFixed(0),
      );
    }
    const data = requests.filter((u) => /\.(bin|json)(\?|$)/.test(u));
    // Map pixels per screen point at the end (slow phones step down; sharp.mjs).
    const sharp = await page.evaluate(() => {
      const c = document.querySelector("#map");
      return +(c.width / c.clientWidth).toFixed(2);
    });
    rows.push({
      profile,
      label,
      view: "load",
      load,
      downloads: data.length,
      planning,
      sharp,
    });
    console.log(
      profile,
      label,
      "load ms",
      load,
      "map data requests while playing",
      data.length,
    );
    await page.close();
  }
await browser.close();
const table = [
  "| Profile | Build | View | FPS | 95th pct frame (ms) | Worst frame (ms) |",
  "|---|---|---|---|---|---|",
  ...rows
    .filter((r) => r.view !== "load")
    .map(
      (r) =>
        `| ${r.profile} | ${r.label} | ${r.view} | ${r.fps.toFixed(1)} | ${r.p95.toFixed(1)} | ${r.worst.toFixed(0)} |`,
    ),
  "",
  "| Profile | Build | Load (ms) | Map data requests while playing | Line preview after 2nd tap (ms) | Map pixels per point at end |",
  "|---|---|---|---|---|---|",
  ...rows
    .filter((r) => r.view === "load")
    .map(
      (r) =>
        `| ${r.profile} | ${r.label} | ${r.load} | ${r.downloads} | ${r.planning ?? "n/a"} | ${r.sharp} |`,
    ),
].join("\n");
console.log(table);
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    "## Right of Way pan benchmark\n\n" + table + "\n",
  );
if (
  errors.length ||
  rows.some((r) => r.planning === "failed" && r.label !== "main")
) {
  console.error("Right of Way errors:", errors);
  process.exitCode = 1;
}
