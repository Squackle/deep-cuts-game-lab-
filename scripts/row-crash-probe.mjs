// Temporary probe: removing stops from running lines while paused.
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const url = process.env.ROW_URL || "http://127.0.0.1:4183/right-of-way/";
const KEY = "right-of-way.tx.1";
const owned = ["-1,-1", "0,-1", "-1,0", "0,0"];
const xs = [-3000, -1500, 0, 1500, 3000];
const railRow = (y, mode, method, extra = {}) => {
  const points = xs.map((x) => [x, y]);
  return { points, legs: points.slice(1).map((p, k) => [points[k], p]), mode, fare: 3, method, ...extra };
};
const bent = (y, mode, method) => {
  const points = xs.map((x) => [x, y]);
  return { points, legs: points.slice(1).map((p, k) => [points[k], [(p[0] + points[k][0]) / 2, y + 200], p]), mode, fare: 3, method };
};
const save = (lines, more = {}) => JSON.stringify({
  cash: 90000, owned, lines, sites: [], drawings: [], month: 14, bonus: false,
  stations: [...new Map(lines.flatMap((l) => l.points).map((p) => [p.join(), { p }])).values()],
  coached: true, ...more,
});
const browser = await chromium.launch();
const spot = (page, p) => page.evaluate(([a, b]) => {
  const c = document.getElementById("map").getBoundingClientRect();
  const phone = c.width <= 760;
  const z = Math.min((phone ? c.width * 0.94 : c.width - 340) / 8800, c.height / 8500);
  const cx = phone ? c.width / 2 : (c.width + 320) / 2, cy = c.height * (phone ? 0.37 : 0.5);
  return [c.left + cx + a * z, c.top + cy + b * z];
}, p);
const tool = async (page, id) => {
  if (!(await page.locator("#toolbox.open").count())) await page.click("#kit");
  await page.click("#" + id);
};
async function heap(cdp) {
  const { metrics } = await cdp.send("Performance.getMetrics");
  const m = Object.fromEntries(metrics.map((v) => [v.name, v.value]));
  return Math.round(m.JSHeapUsedSize / 1e6) + "MB";
}
async function watch(page, cdp, label, ms = 5000) {
  const out = [];
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const h = await Promise.race([heap(cdp), new Promise((r) => setTimeout(() => r("HUNG"), 3000))]);
    out.push(h);
    if (h === "HUNG") {
      const paused = new Promise((r) => cdp.once("Debugger.paused", r));
      await cdp.send("Debugger.pause");
      const ev = await Promise.race([paused, new Promise((r) => setTimeout(() => r(null), 5000))]);
      if (ev) console.log(label, "STACK", ev.callFrames.slice(0, 12).map((f) => f.functionName + "@" + f.url.split("/").pop() + ":" + (f.location.lineNumber + 1)).join(" <- "));
      else console.log(label, "pause timed out");
      await cdp.send("Debugger.resume").catch(() => {});
      return out;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  console.log(label, "heap", out.join(" "));
  return out;
}
async function scenario(name, lines, act, more) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("crash", () => console.log(name, "PAGE CRASHED"));
  page.on("dialog", (d) => d.accept());
  await page.addInitScript(([key, s]) => {
    if (!sessionStorage.getItem("seeded")) { localStorage.setItem(key, s); sessionStorage.setItem("seeded", "1"); }
    HTMLCanvasElement.prototype.setPointerCapture = () => {};
  }, [KEY, save(lines, more)]);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  await cdp.send("Debugger.enable");
  try {
    await page.goto(url);
    await page.waitForFunction(() => document.querySelector("#notice")?.hidden && /\d/.test(document.querySelector("#rides")?.textContent || ""), null, { timeout: 120000 });
    console.log(name, "loaded", await heap(cdp));
    await Promise.race([act(page), new Promise((_, j) => setTimeout(() => j(Error("act timeout")), 30000))]).catch((e) => console.log(name, "act:", e.message));
    const h = await watch(page, cdp, name + " after");
    if (!h.includes("HUNG")) {
      const s = await page.evaluate((k) => localStorage.getItem(k), KEY);
      const st = JSON.parse(s);
      console.log(name, "lines", JSON.stringify(st.lines.map((l) => [l.points.length, l.legs?.length, l.kinds?.length])), "draft", st.draft?.points?.length, st.draft?.legs?.length, "editing", st.draft?.editing);
      await page.reload();
      await page.waitForFunction(() => document.querySelector("#notice")?.hidden && /\d/.test(document.querySelector("#rides")?.textContent || ""), null, { timeout: 60000 }).catch(() => console.log(name, "reload not ready"));
      await watch(page, cdp, name + " reload", 4000);
    }
  } catch (e) { console.log(name, "ERR", e.message); }
  console.log(name, "errors", JSON.stringify(errors));
  await page.close().catch(() => {});
}
const editRemove = (p) => async (page) => {
  await page.click("#tab1");
  await page.click("#edit0");
  await page.locator("#panel h2", { hasText: "Edit" }).waitFor();
  await tool(page, "center");
  await page.mouse.click(...(await spot(page, p)));
  await page.waitForTimeout(800);
  console.log("  button:", await page.locator("#open").innerText().catch(() => "none"), "| notice:", await page.locator("#notice").innerText().catch(() => ""));
  await page.locator("#open").click({ timeout: 5000 });
  await page.waitForTimeout(300);
  if (await page.locator("#open").count()) { console.log("  second button:", await page.locator("#open").innerText()); }
};
const editOnly = (p) => async (page) => {
  await page.click("#tab1");
  await page.click("#edit0");
  await page.locator("#panel h2", { hasText: "Edit" }).waitFor();
  await tool(page, "center");
  await page.mouse.click(...(await spot(page, p)));
};
const erase = (p) => async (page) => {
  await page.click("#erase").catch(async () => { await tool(page, "erase"); });
  await page.mouse.click(...(await spot(page, p)));
};
const y = -300;
for (const [name, lines, act] of [
  ["rail-surface-edit-mid", [railRow(y, 2, "surface")], editRemove([0, y])],
  ["rail-surface-edit-only", [railRow(y, 2, "surface")], editOnly([0, y])],
  ["rail-bent-edit-mid", [bent(y, 2, "surface")], editRemove([0, y])],
  ["rail-deep-edit-mid", [railRow(y, 2, "deep")], editRemove([0, y])],
  ["rail-shared-edit-mid", [railRow(y, 2, "surface"), railRow(y, 3, "surface")], editRemove([0, y])],
  ["regional-edit-mid", [railRow(y, 3, "surface")], editRemove([0, y])],
  ["hsr-edit-mid", [railRow(y, 4, "elevated")], editRemove([0, y])],
  ["rail-edit-end", [railRow(y, 2, "surface")], editRemove([3000, y])],
  ["rail-erase-mid", [railRow(y, 2, "surface")], erase([0, y])],
  ["rail-shared-erase-mid", [railRow(y, 2, "surface"), railRow(y, 3, "surface")], erase([0, y])],
  ["rail-erase-end", [railRow(y, 2, "surface")], erase([3000, y])],
  ["two-stop-erase", [{ ...railRow(y, 2, "surface"), points: [[-1500, y], [0, y]], legs: [[[-1500, y], [0, y]]] }], erase([0, y])],
]) await scenario(name, lines, act);
await browser.close();
