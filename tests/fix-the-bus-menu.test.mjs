import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { EPOCH, compact, dateOfDay, dayOf, pastDays, playedCount, readSettings, streak, writeSettings, SETTINGS_KEY } from "../fix-the-bus/menu/core.mjs";
import { GLYPHS, ledDots, ledWidth, pixelPath } from "../fix-the-bus/menu/led.mjs";
import { ICONS, busSvg, icon, logoSvg, skySvg, stopSvg } from "../fix-the-bus/menu/art.mjs";

const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };

test("day numbers count from January 1, 2027 and round-trip", () => {
  assert.equal(EPOCH, "2027-01-01");
  assert.equal(dayOf("2027-01-01"), 1);
  assert.equal(dayOf("2027-03-01"), 60);
  assert.equal(dayOf("2028-03-01"), 426); // leap year
  for (const day of [1, 2, 31, 60, 365, 366, 1000]) assert.equal(dayOf(dateOfDay(day)), day);
});

test("settings keep defaults, saved choices win, and junk is ignored", () => {
  const store = memory();
  assert.deepEqual(readSettings(store), { sound: true, haptics: true, motion: "full" });
  assert.equal(readSettings(store, { motion: "reduced" }).motion, "reduced");
  writeSettings(store, { sound: false, haptics: true, motion: "reduced", extra: 1 });
  assert.deepEqual(JSON.parse(store.getItem(SETTINGS_KEY)), { sound: false, haptics: true, motion: "reduced" });
  assert.equal(readSettings(store).sound, false);
  store.setItem(SETTINGS_KEY, "{not json");
  assert.equal(readSettings(store).sound, true);
  store.setItem(SETTINGS_KEY, JSON.stringify({ sound: "yes", motion: "wild" }));
  assert.deepEqual(readSettings(store), { sound: true, haptics: true, motion: "full" });
  assert.doesNotThrow(() => writeSettings({ setItem() { throw new Error("private mode"); } }, { sound: true }));
});

test("streak counts days in a row ending today or yesterday", () => {
  const h = {};
  for (const d of [3, 4, 5]) h[dateOfDay(d)] = { score: 1 };
  assert.equal(streak(h, 5), 3);
  assert.equal(streak(h, 6), 3, "still alive until today ends");
  assert.equal(streak(h, 7), 0);
  assert.equal(playedCount(h), 3);
  assert.equal(streak({}, 1), 0);
});

test("past days run newest first with cities and results", () => {
  const h = { [dateOfDay(2)]: { score: 5400 } };
  const list = pastDays({ today: 3, cityFor: d => "City" + d, history: h });
  assert.deepEqual(list.map(d => d.day), [3, 2, 1]);
  assert.equal(list[0].today, true);
  assert.equal(list[1].city, "City2");
  assert.equal(list[1].result.score, 5400);
});

test("compact numbers fit a small tile", () => {
  assert.deepEqual([950, 1200, 12400, 999999, 1400000, 25e6].map(compact), ["950", "1.2k", "12k", "1M", "1.4M", "25M"]);
  assert.equal(compact(NaN), "");
});

test("LED font covers letters, digits and the logo, in a 5x7 grid", () => {
  for (const ch of "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 -.'>#") {
    const g = GLYPHS[ch];
    assert.ok(g, ch);
    assert.equal(g.length, 7, ch);
    for (const row of g) assert.match(row, /^[.#]{5}$/, ch);
  }
  assert.equal(ledWidth("BUS", 3), 51);
  assert.equal(ledDots("I", 2).length, 4 * GLYPHS.I.join("").split("#").length - 4);
  assert.equal(pixelPath("I", 1, 0, 0, 1).split("M").length - 1, GLYPHS.I.join("").split("#").length - 1);
});

test("title card art is small, self-contained SVG", () => {
  const logo = logoSvg(), sky = skySvg(), bus = busSvg("austin"), stop = stopSvg();
  assert.match(logo, /aria-label="Fix the Bus"/);
  assert.ok(logo.length < 12000, "logo stays light: " + logo.length);
  assert.ok(sky.length < 20000, "sky stays light: " + sky.length);
  assert.match(bus, /class="ftb-wheel"/);
  assert.match(bus, /ftb-door-a/);
  assert.match(stop, /class="ftb-rider"/);
  for (const svg of [logo, sky, bus, stop]) assert.doesNotMatch(svg, /https?:|<script|<image/);
  assert.equal(busSvg("A VERY LONG CITY NAME").includes("ftb-wheel"), true);
  for (const name of ICONS) assert.match(icon(name), /<svg class="ftb-ic"/);
  // Two menus on a page never share ids.
  const ids = s => [...s.matchAll(/id="([^"]+)"/g)].map(m => m[1]);
  const a = ids(logoSvg()), b = ids(logoSvg());
  assert.equal(a.filter(x => b.includes(x)).length, 0);
});

test("menu files: own stylesheet, safe areas, reduced motion, demo page", () => {
  const css = fs.readFileSync("fix-the-bus/menu/menu.css", "utf8");
  const js = fs.readFileSync("fix-the-bus/menu/menu.mjs", "utf8");
  const demo = fs.readFileSync("fix-the-bus/menu/demo.html", "utf8");
  assert.match(css, /env\(safe-area-inset-bottom\)/);
  assert.match(css, /env\(safe-area-inset-top\)/);
  assert.match(css, /data-motion="reduced"/);
  assert.match(css, /focus-visible/);
  assert.doesNotMatch(css, /url\(http/);
  assert.match(js, /export function startMenu\(root, opts = \{\}\)/);
  assert.match(js, /prefers-reduced-motion/);
  assert.doesNotMatch(js, /fetch\(|https?:\/\//);
  assert.match(demo, /viewport-fit=cover/);
  assert.match(demo, /noindex, nofollow/);
  // Only transform and opacity animate (no layout-changing keyframes).
  for (const [, body] of css.matchAll(/@keyframes [\w-]+\{([\s\S]*?\})\}/g))
    for (const [, prop] of body.matchAll(/([a-z-]+):/g)) assert.ok(["transform", "opacity", "clip-path", "animation-timing-function"].includes(prop), prop);
});
