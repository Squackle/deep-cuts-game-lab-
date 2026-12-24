// Right of Way area benchmark: how a drawn area or corridor pack plays next to
// Austin. For each target it opens watch mode (the planner builds lines by
// itself), lets it run, then measures load time, JS memory and frames per second
// while the map sits still and while it is dragged, on a phone-like budget
// (390x844, 2x pixels, CPU slowed 4x) and on a PC. Headless Chromium, not a phone.
//   node scripts/right-of-way-area-bench.mjs austin <packdir>[=id] ...
// A pack directory holds the files of a release row-area-<id> (manifest.json, area.json, …).
import { createServer } from "node:http";
import { readFileSync, existsSync, appendFileSync } from "node:fs";
import { extname, join, normalize, basename } from "node:path";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");

const ROOT = new URL("..", import.meta.url).pathname;
const packs = new Map();
const targets = process.argv.slice(2).map((a) => {
  if (a === "austin") return { label: "Austin–San Antonio", query: "?" + (process.env.ROW_MODE || "watch") };
  const [dir, id0] = a.split("=");
  const id = id0 || JSON.parse(readFileSync(join(dir, "area.json"))).id;
  packs.set(id, dir);
  const meta = JSON.parse(readFileSync(join(dir, "area.json")));
  return { label: meta.name + " (" + basename(dir) + ")", query: "?area=" + id + "&" + (process.env.ROW_MODE || "watch") };
});
const types = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
const server = createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  const m = u.pathname.match(/^\/api\/right-of-way\/area-file\/([a-z0-9]+)\/([\w.-]+)$/);
  if (m) {
    const f = packs.has(m[1]) && join(packs.get(m[1]), m[2]);
    if (!f || !existsSync(f)) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": m[2].endsWith(".json") ? "application/json" : "application/octet-stream" });
    return res.end(readFileSync(f));
  }
  let p = normalize(decodeURIComponent(u.pathname));
  if (p.endsWith("/")) p += "index.html";
  const f = join(ROOT, p);
  if (!f.startsWith(ROOT) || !existsSync(f)) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": types[extname(f)] || "application/octet-stream" });
  res.end(readFileSync(f));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = "http://127.0.0.1:" + server.address().port + "/right-of-way/";
const browser = await chromium.launch(
  process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--enable-precise-memory-info"] }
    : { args: ["--enable-precise-memory-info"] },
);
const profiles = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, throttle: 4 },
  pc: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, throttle: 1 },
};
const only = process.env.ROW_PROFILES ? process.env.ROW_PROFILES.split(",") : Object.keys(profiles);
const settle = +(process.env.ROW_SETTLE || 40000);

async function frames(page, drag) {
  return page.evaluate(async (drag) => {
    const c = document.querySelector("#map"),
      rect = c.getBoundingClientRect();
    let x = rect.width / 2,
      y = rect.top + rect.height / 2;
    const ev = (type) => c.dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: x, clientY: y, button: 0, buttons: 1, bubbles: true }));
    if (drag) ev("pointerdown");
    const times = [],
      end = performance.now() + 6000;
    let k = 0;
    await new Promise((done) =>
      requestAnimationFrame(function f(t) {
        times.push(t);
        if (t > end) return done();
        if (drag) {
          const dir = Math.floor(k++ / 90) % 2 ? -1 : 1;
          x += 9 * dir;
          y += 5 * dir;
          ev("pointermove");
        }
        requestAnimationFrame(f);
      }),
    );
    if (drag) ev("pointerup");
    const gaps = times.slice(1).map((t, i) => t - times[i]).sort((a, b) => a - b);
    return { fps: Math.round((times.length - 1) / ((times.at(-1) - times[0]) / 1000)), p95: Math.round(gaps[Math.floor(gaps.length * 0.95)]) };
  }, drag);
}

const rows = [];
for (const name of only)
  for (const t of targets) {
    const { throttle, ...context } = profiles[name];
    const page = await browser.newPage(context);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.setPointerCapture = () => {};
    });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
    const t0 = Date.now();
    await page.goto(base + t.query);
    let load = null;
    try {
      await page.waitForFunction(() => document.querySelector("#notice")?.hidden && document.querySelector("#tab0"), null, { timeout: 600000 });
      load = Math.round((Date.now() - t0) / 100) / 10;
    } catch {
      load = "timeout";
    }
    await page.waitForTimeout(settle);
    const still = await frames(page, false);
    const pan = await frames(page, true);
    await page.evaluate(() => {
      for (let i = 0; i < 4; i++) document.querySelector("#minus")?.click();
    });
    await page.waitForTimeout(1500);
    const wide = await frames(page, true);
    // Live memory, after a garbage collection: what the map keeps, not what it threw away.
    await cdp.send("HeapProfiler.collectGarbage").catch(() => {});
    const mem = Math.round((await cdp.send("Runtime.getHeapUsage")).usedSize / 1e6);
    const lines = await page.evaluate(() => document.querySelectorAll("#lineList .line, #lines .row").length);
    const row = { profile: name, target: t.label, load_s: load, heap_mb: mem, still: still.fps, pan: pan.fps, pan_p95_ms: pan.p95, wide: wide.fps, wide_p95_ms: wide.p95, lines, errors: errors.length };
    console.log(JSON.stringify(row));
    for (const e of errors.slice(0, 3)) console.log("  pageerror", e);
    rows.push(row);
    await page.close();
  }
await browser.close();
server.close();
const md = ["| Profile | Area | Load s | Heap MB | Still fps | Pan fps (p95 ms) | Zoomed out fps (p95 ms) |", "|---|---|---|---|---|---|---|"]
  .concat(rows.map((r) => `| ${r.profile} | ${r.target} | ${r.load_s} | ${r.heap_mb} | ${r.still} | ${r.pan} (${r.pan_p95_ms}) | ${r.wide} (${r.wide_p95_ms}) |`))
  .join("\n");
console.log(md);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + "\n");
