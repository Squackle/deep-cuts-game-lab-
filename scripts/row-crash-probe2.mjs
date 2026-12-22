// Temporary probe: a large late-game city, then stops removed while paused.
import { readFileSync } from "node:fs";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const url = process.env.ROW_URL || "http://127.0.0.1:4183/right-of-way/";
const root = new URL("../right-of-way/", import.meta.url);
const { streets } = await import(new URL("streets.mjs", root));
const KEY = "right-of-way.tx.1";
const bytes = readFileSync(new URL("streets.bin", root));
const road = streets(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
const owned = [];
for (let x = -30; x < 10; x++) for (let y = -10; y < 30; y++) owned.push(x + "," + y);
const snap = (p) => { const n = road.snap(p, 300, owned); return n < 0 ? null : road.point(n); };
const routed = (raw, mode) => {
  const pts = [];
  for (const p of raw) { const q = snap(p); if (q && (!pts.length || Math.hypot(q[0] - pts.at(-1)[0], q[1] - pts.at(-1)[1]) > 300)) pts.push(q); }
  const legs = [], keep = [pts[0]];
  for (let k = 1; k < pts.length; k++) {
    const leg = road.route(road.snap(keep.at(-1), 0), road.snap(pts[k], 0), owned);
    if (leg) { legs.push(leg); keep.push(pts[k]); }
  }
  return { points: keep, legs, mode, fare: mode ? 2 : 1.25, method: "road", opened: 0 };
};
const lines = [];
for (let i = 0; i < 14; i++) {
  const ns = [], ew = [];
  for (let k = 0; k < 18; k++) { ns.push([-9000 + i * 1300, -9000 + k * 1000]); ew.push([-9000 + k * 1000, -9000 + i * 1300]); }
  lines.push(routed(ns, i % 5 === 0 ? 1 : 0), routed(ew, i % 4 === 0 ? 1 : 0));
}
const bendy = (pts, method, kinds, mode = 2) => ({
  points: pts, mode, fare: 3, method, kinds, opened: 0,
  legs: pts.slice(1).map((p, k) => [pts[k], [(p[0] + pts[k][0]) / 2 + 150, (p[1] + pts[k][1]) / 2 - 120], p]),
});
const trunk = [[-6000, 400], [-4500, 300], [-3000, 200], [-1500, 100], [0, 0], [1500, -100], [3000, -200]];
lines.push(bendy(trunk, "surface", ["surface", "surface", "elevated", "deep", "deep", "surface"]));
lines.push({ points: trunk.slice(2).concat([[4500, -1500], [6000, -3000]]), mode: 2, fare: 3, method: "surface", opened: 0,
  legs: trunk.slice(2).concat([[4500, -1500], [6000, -3000]]).slice(1).map((p, k, a) => [ (k ? a[k - 1] : trunk[2]), p]) });
lines.push(bendy([[0, 6000], [200, 4000], [100, 2000], [0, 0], [-100, -2000], [0, -4000], [300, -6000]], "cut"));
lines.push(bendy([[-12000, 9000], [-8000, 6000], [-4000, 3000], [0, 0], [4000, -3000], [9000, -6000]], "surface", undefined, 3));
lines.push({ points: [[0, 0], [-19200, 42500], [-36700, 62700], [-72200, 93500]], mode: 3, fare: 8, method: "surface", opened: 0,
  legs: [[[0, 0], [-19200, 42500]], [[-19200, 42500], [-36700, 62700]], [[-36700, 62700], [-72200, 93500]]] });
lines.push(bendy([[3000, -9000], [-20000, 40000], [-72000, 93000]], "elevated", undefined, 4));
lines.forEach((l, i) => { l.id = i + 1; });
// Fix the generated second rail line's legs to match its points.
const L2 = lines[lines.length - 5]; L2.legs = L2.points.slice(1).map((p, k) => [L2.points[k], p]);
const stations = [...new Map(lines.flatMap((l) => l.points).map((p) => [p.join(), { p }])).values()];
const sites = [];
for (let i = 0; i < 30; i++) {
  const [a, b] = [-4000 + (i % 6) * 1500, -3000 + Math.floor(i / 6) * 1500];
  sites.push({ p: [a, b], ring: [[a - 60, b - 60], [a + 60, b - 60], [a + 60, b + 60], [a - 60, b + 60]], phase: "open",
    plan: { use: 3, stories: 6, coverage: 55, share: 70 }, homes: 120, residents: 150, jobs: 300, built: 50, refit: 50, opened: 50, occupancy: 0.9 });
}
const state = { cash: 90000, owned, lines, sites, drawings: [], month: 131, bonus: false, stations, coached: true };
console.log("lines", lines.length, "stops", lines.reduce((a, l) => a + l.points.length, 0), "save KB", Math.round(JSON.stringify(state).length / 1024));
const browser = await chromium.launch();
const spot = (page, p) => page.evaluate(([a, b]) => {
  const c = document.getElementById("map").getBoundingClientRect();
  const z = Math.min((c.width - 340) / 8800, c.height / 8500);
  return [c.left + (c.width + 320) / 2 + a * z, c.top + c.height * 0.5 + b * z];
}, p);
const tool = async (page, id) => { if (!(await page.locator("#toolbox.open").count())) await page.click("#kit"); await page.click("#" + id); };
async function heap(cdp) {
  const { metrics } = await cdp.send("Performance.getMetrics");
  const m = Object.fromEntries(metrics.map((v) => [v.name, v.value]));
  return Math.round(m.JSHeapUsedSize / 1e6) + "MB";
}
async function watch(page, cdp, label, ms) {
  const out = []; const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const h = await Promise.race([heap(cdp), new Promise((r) => setTimeout(() => r("HUNG"), 4000))]);
    out.push(h);
    if (h === "HUNG") {
      const paused = new Promise((r) => cdp.once("Debugger.paused", r));
      await cdp.send("Debugger.pause");
      const ev = await Promise.race([paused, new Promise((r) => setTimeout(() => r(null), 5000))]);
      console.log(label, "STACK", ev ? ev.callFrames.slice(0, 14).map((f) => f.functionName + "@" + f.url.split("/").pop() + ":" + (f.location.lineNumber + 1)).join(" <- ") : "pause timed out");
      await cdp.send("Debugger.resume").catch(() => {});
      break;
    }
    await new Promise((r) => setTimeout(r, 700));
  }
  console.log(label, "heap", out.join(" "));
  return out;
}
async function scenario(name, act) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("crash", () => console.log(name, "PAGE CRASHED"));
  page.on("dialog", (d) => d.accept());
  await page.addInitScript(([key, s]) => {
    if (!sessionStorage.getItem("seeded")) { localStorage.setItem(key, s); sessionStorage.setItem("seeded", "1"); }
    HTMLCanvasElement.prototype.setPointerCapture = () => {};
  }, [KEY, JSON.stringify(state)]);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable"); await cdp.send("Debugger.enable");
  try {
    await page.goto(url);
    await page.waitForFunction(() => /\d/.test(document.querySelector("#rides")?.textContent || ""), null, { timeout: 180000 });
    console.log(name, "loaded", await heap(cdp));
    await Promise.race([act(page), new Promise((_, j) => setTimeout(() => j(Error("act timeout")), 40000))]).catch((e) => console.log(name, "act:", e.message));
    const h = await watch(page, cdp, name + " after", 12000);
    if (!h.includes("HUNG")) {
      await page.reload();
      await page.waitForFunction(() => /\d/.test(document.querySelector("#rides")?.textContent || ""), null, { timeout: 90000 }).catch(() => console.log(name, "reload not ready"));
      await watch(page, cdp, name + " reload", 8000);
    }
  } catch (e) { console.log(name, "ERR", e.message); }
  console.log(name, "errors", JSON.stringify(errors.slice(0, 5)));
  await page.close().catch(() => {});
}
const editRemove = (lineIndex, k) => async (page) => {
  await page.click("#tab1");
  await page.click("#edit" + lineIndex);
  await page.locator("#panel h2", { hasText: "Edit" }).waitFor();
  await tool(page, "center");
  const p = lines[lineIndex].points[k];
  await page.mouse.click(...(await spot(page, p)));
  await page.waitForTimeout(1500);
  console.log("  button:", await page.locator("#open").innerText().catch(() => "none"));
  for (let i = 0; i < 2 && (await page.locator("#open").count()); i++) { await page.locator("#open").click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(500); }
};
const erase = (p) => async (page) => { await tool(page, "erase").catch(() => page.click("#erase")); await page.mouse.click(...(await spot(page, p))); };
const ids = lines.map((l, i) => [i, l.mode, l.points.length]);
const pick = (mode) => ids.find(([, m, n]) => m === mode && n >= 4)?.[0];
await scenario("idle", async (page) => { await page.waitForTimeout(2000); });
for (const mode of [0, 1, 2, 3])
  { const i = pick(mode); if (i != null) await scenario("edit-mode" + mode + "-line" + i, editRemove(i, 2)); }
await scenario("edit-trunk-mid", editRemove(lines.length - 6, 3));
await scenario("erase-trunk-mid", erase(trunk[3]));
await scenario("erase-shared-station", erase(trunk[4]));
await scenario("erase-bus-stop", erase(lines[0].points[3]));
await browser.close();
