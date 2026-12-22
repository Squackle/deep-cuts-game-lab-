// Temporary probe: open the crashing save and sample where the main thread is.
import { readFileSync } from "node:fs";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const url = process.env.ROW_URL || "http://127.0.0.1:4183/right-of-way/";
const save = readFileSync(new URL("../tests/fixtures/right-of-way-crash-save.json", import.meta.url), "utf8");
const T = (p, ms, v) => Promise.race([p, new Promise((r) => setTimeout(() => r(v), ms))]);
async function run(label, noWorker) {
  const browser = await chromium.launch({ args: ["--js-flags=--max-old-space-size=1200"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on("pageerror", (e) => console.log(label, "pageerror", e.message.slice(0, 300)));
  page.on("crash", () => console.log(label, "PAGE CRASHED"));
  page.on("worker", (w) => console.log(label, "worker started"));
  await page.addInitScript(([s, nw]) => {
    if (nw) window.Worker = function () { throw Error("no worker"); };
    if (!sessionStorage.getItem("seeded")) { localStorage.setItem("right-of-way.tx.1", s); sessionStorage.setItem("seeded", "1"); }
  }, [save, noWorker]);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable"); await cdp.send("Debugger.enable");
  page.goto(url).catch((e) => console.log(label, "goto", e.message.slice(0, 200)));
  const t0 = Date.now();
  for (let i = 0; i < 25 && Date.now() - t0 < 100000; i++) {
    await new Promise((r) => setTimeout(r, 2500));
    const h = await T(cdp.send("Performance.getMetrics").then(({ metrics }) => Math.round(Object.fromEntries(metrics.map((v) => [v.name, v.value])).JSHeapUsedSize / 1e6) + "MB"), 2000, "busy").catch((e) => "ERR " + e.message.slice(0, 80));
    const paused = new Promise((r) => cdp.once("Debugger.paused", r));
    await T(cdp.send("Debugger.pause"), 2000).catch(() => {});
    const ev = await T(paused, 3000, null);
    const where = ev ? ev.callFrames.slice(0, 12).map((f) => f.functionName + "@" + f.url.split("/").pop() + ":" + (f.location.lineNumber + 1)).join(" <- ") : "idle";
    await T(cdp.send("Debugger.resume"), 2000).catch(() => {});
    console.log(label, ((Date.now() - t0) / 1000).toFixed(0) + "s", h, where);
    if (String(h).startsWith("ERR")) break;
  }
  await T(browser.close(), 5000);
}
await run("noworker", true);
await run("normal", false);
process.exit(0);
