// Temporary probe: open the crashing save and catch where it runs away.
import { readFileSync } from "node:fs";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const url = process.env.ROW_URL || "http://127.0.0.1:4183/right-of-way/";
const save = readFileSync(new URL("../tests/fixtures/right-of-way-crash-save.json", import.meta.url), "utf8");
const browser = await chromium.launch({ args: ["--js-flags=--max-old-space-size=1500"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on("pageerror", (e) => console.log("pageerror", e.message));
page.on("console", (m) => console.log("console", m.type(), m.text().slice(0, 300)));
page.on("crash", () => console.log("PAGE CRASHED"));
await page.addInitScript((s) => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("right-of-way.tx.1", s); sessionStorage.setItem("seeded", "1"); } }, save);
const cdp = await page.context().newCDPSession(page);
await cdp.send("Performance.enable"); await cdp.send("Debugger.enable");
const heap = async () => { const { metrics } = await cdp.send("Performance.getMetrics"); return Math.round(Object.fromEntries(metrics.map((v) => [v.name, v.value])).JSHeapUsedSize / 1e6) + "MB"; };
page.goto(url).catch((e) => console.log("goto", e.message));
const t0 = Date.now();
const stacks = async (label) => {
  const paused = new Promise((r) => cdp.once("Debugger.paused", r));
  await cdp.send("Debugger.pause").catch(() => {});
  const ev = await Promise.race([paused, new Promise((r) => setTimeout(() => r(null), 5000))]);
  console.log(label, ev ? ev.callFrames.slice(0, 18).map((f) => f.functionName + "@" + f.url.split("/").pop() + ":" + (f.location.lineNumber + 1)).join(" <- ") : "pause timed out");
  await cdp.send("Debugger.resume").catch(() => {});
};
let n = 0;
while (Date.now() - t0 < 120000) {
  const h = await Promise.race([heap(), new Promise((r) => setTimeout(() => r("HUNG"), 3000))]).catch((e) => "ERR " + e.message);
  console.log(((Date.now() - t0) / 1000).toFixed(1) + "s", h, await page.evaluate(() => document.querySelector("#notice")?.textContent?.slice(0, 60) + " | rides " + document.querySelector("#rides")?.textContent).catch(() => "-"));
  if (h === "HUNG" || /^\d+MB$/.test(h) && parseInt(h) > 400) { await stacks("STACK" + n); if (++n > 4) break; }
  if (String(h).startsWith("ERR")) break;
  await new Promise((r) => setTimeout(r, 1000));
}
await browser.close();
