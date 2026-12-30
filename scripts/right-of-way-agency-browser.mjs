// Right of Way watch mode as a regional transit agency (Logan, Dec 29 2026:
// "The ai needs to know it's a regional transit agency that uses development
// revenue to expand coverage and reduce travel times"). Long hyperspeed runs
// on Austin, printed every 10 years, then checked:
// - it spends: cash beyond a working reserve doesn't pile up while goals wait;
// - Austin–San Antonio high-speed rail gets built once money allows;
// - it doesn't build lines and then close them (churn);
// - stops sit where people are, not at even gaps.
//   ROW_URL=http://127.0.0.1:4190/right-of-way/ node --test scripts/right-of-way-agency-browser.mjs
// ROW_YEARS sets the long run's length (default 50).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright-core");
const url = process.env.ROW_URL || "http://127.0.0.1:4190/right-of-way/";
const WATCH = "right-of-way.watch.3";
const YEARS = +(process.env.ROW_YEARS || 50);
const STRICT = !process.env.ROW_REPORT_ONLY;

let browser;
test.before(async () => (browser = await chromium.launch()));
test.after(() => browser?.close());

const ready = (page) =>
  page.waitForFunction(() => /\d/.test(document.querySelector("#rides")?.textContent || ""), null, { timeout: 180000 });
const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// How evenly a line's stops are spaced: the spread of its gaps over their
// mean. Fixed spacing on a straight line is 0.
function spread(points) {
  if (!points || points.length < 4) return null;
  const g = points.slice(1).map((p, i) => near(points[i], p)),
    m = g.reduce((a, v) => a + v, 0) / g.length,
    sd = Math.sqrt(g.reduce((a, v) => a + (v - m) ** 2, 0) / g.length);
  return m ? sd / m : null;
}

async function run(page, label, years) {
  const watch = () => page.evaluate(() => window.__rightOfWayWatch());
  const saved = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), WATCH);
  await page.waitForFunction(() => window.__rightOfWayWatch && document.querySelector("#jump50"), null, { timeout: 120000 });
  const start = await watch();
  const seen = new Map(),
    rows = [];
  const collect = (w) => {
    for (const d of w.decisions || []) seen.set(d.m + "|" + d.act + "|" + d.line + "|" + (d.cost || 0), d);
  };
  const line = (w) =>
    [
      "month " + w.month,
      "cash " + Math.round(w.cash),
      "debt " + Math.round(w.debt),
      "net " + (w.net ?? 0).toFixed(2),
      "rides " + w.rides,
      "jobs45 " + (w.access ?? "?"),
      "map " + (w.map == null ? "?" : Math.round(100 * w.map) + "%"),
      "cities " + (w.cities || []).filter((c) => c.ok).length + "/" + (w.cities || []).length,
      "hsr " + JSON.stringify(w.hsr),
      "lines " + w.count,
      "built " + w.built.length,
      "closed " + w.closed.length,
      "blocks$ " + Math.round(w.spentBlocks),
      "lines$ " + Math.round(w.spentLines),
      "say " + JSON.stringify(w.say || ""),
    ].join(" · ");
  console.log(label + " start " + line(start));
  const target = start.month + 12 * years;
  const jump = () => page.evaluate((y) => document.querySelector(y > 10 ? "#jump50" : "#jump10")?.click(), years);
  await jump();
  let next = start.month + 120,
    last = start.month;
  while (true) {
    const w = await watch();
    collect(w);
    if (w.month >= next || w.month >= target) {
      rows.push(w);
      console.log(label + " " + line(w));
      console.log(label + " weighed " + JSON.stringify(w.log || []).slice(0, 600));
      next += 120;
    }
    if (w.month >= target) break;
    // A jump ends at its month or when cash dips below zero: start another.
    if (w.month - last < 2) await jump();
    last = w.month;
    await page.waitForTimeout(3000);
  }
  const w = await watch(),
    save = await saved();
  const decisions = [...seen.values()].sort((a, b) => a.m - b.m);
  const acts = {};
  for (const d of decisions) acts[d.act] = (acts[d.act] || 0) + 1;
  console.log(label + " decisions " + JSON.stringify(acts));
  for (const d of decisions.filter((d) => d.act !== "skip").slice(-40)) console.log(label + " · " + JSON.stringify(d));
  const spreads = (save?.lines || []).map((l) => spread(l.points)).filter((v) => v != null);
  const even = spreads.filter((v) => v < 0.08).length;
  console.log(label + " stop spacing: " + spreads.length + " lines with 4+ stops, " + even + " evenly spaced (gap spread under 8%), median spread " + (spreads.sort((a, b) => a - b)[Math.floor(spreads.length / 2)] ?? 0).toFixed(2));
  // Lines it built and closed again within the run.
  const churn = w.closed.filter((c) => c.month >= start.month).length;
  console.log(label + " churn: closed " + churn + " of " + w.built.filter((b) => b.month >= start.month).length + " built");
  return { start, w, rows, decisions, spreads, even, churn };
}

const open = async (seed) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(
    ([k, v]) => {
      if (!sessionStorage.getItem("seeded")) {
        localStorage.clear();
        if (v) localStorage.setItem(k, v);
        sessionStorage.setItem("seeded", "1");
      }
    },
    [WATCH, seed],
  );
  await page.goto(url + "?watch");
  await ready(page);
  return { context, page, errors };
};

test("Austin, a new agency: " + YEARS + " years at hyperspeed", { timeout: 3600000 }, async () => {
  const { context, page, errors } = await open(null);
  const r = await run(page, "FRESH", YEARS);
  if (STRICT) {
    const end = r.w;
    // A rich agency spends: past 20 years, cash never sits above $3B with
    // goals still unmet and no debt (Logan's $7.22B with HSR unbuilt).
    for (const row of r.rows.filter((v) => v.month >= 240))
      assert.ok(!(row.cash > 3000 && !row.debt && row.need > 0 && row.hsr.some((v) => !v)), "hoarding at month " + row.month + ": $" + Math.round(row.cash) + "M with HSR unbuilt");
    assert.ok(r.churn <= Math.max(2, 0.1 * end.built.length), "closed " + r.churn + " of " + end.built.length + " lines it built");
    assert.ok(r.even <= 0.25 * r.spreads.length, r.even + " of " + r.spreads.length + " lines have evenly spaced stops");
    // It keeps building through the decades rather than waiting on one line.
    // (Twenty years at most, counting from the last line to the end: early
    // on it may save while its blocks grow.)
    const gaps = [r.start.month, ...r.decisions.filter((d) => d.act === "build").map((d) => d.m), end.month],
      longest = gaps.slice(1).reduce((a, m, i) => Math.max(a, m - gaps[i]), 0);
    assert.ok(longest <= 240, "a " + longest + "-month stretch with no new line");
    // It grows: more riders and more of the region in reach of a stop.
    assert.ok(end.map >= 0.08, "region served " + Math.round(100 * end.map) + "%");
  }
  assert.deepEqual(errors, []);
  await context.close();
});

test("Logan's crash save, taken on by the agency: 10 years", { timeout: 1800000 }, async () => {
  const fixture = readFileSync(new URL("../tests/fixtures/right-of-way-crash-save.json", import.meta.url), "utf8");
  const { context, page, errors } = await open(fixture);
  const r = await run(page, "CRASH", 10);
  assert.ok(r.w.month >= r.start.month + 120);
  if (STRICT) {
    // A network earning $40M a month builds: coverage, and high-speed rail
    // once it can borrow for it (it built nothing in 10 years before).
    const built = r.decisions.filter((d) => d.act === "build");
    assert.ok(built.length >= 3, "built " + built.length + " lines");
    assert.ok(built.some((d) => d.mode >= 4), "started Austin–San Antonio high-speed rail");
  }
  assert.deepEqual(errors, []);
  await context.close();
});
