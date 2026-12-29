// Main menu settings: defaults leave the game as it was; each setting moves
// what it says. Menu address rules: plain address opens the menu, every mode
// and old link goes straight in.
import test from "node:test";
import assert from "node:assert/strict";
import { clean, defaults, isDefault, presetOf, presets, readSettings, setTune, steps, tune, writeSettings } from "../right-of-way/settings.mjs";
import { quote } from "../right-of-way/engine.mjs";
import { buildMonths } from "../right-of-way/works.mjs";
import { grants, grantShare, rideGrant } from "../right-of-way/economy.mjs";
import { modeUrl, settle, wantsMenu } from "../right-of-way/days.mjs";
import { careerKey } from "../right-of-way/sandbox.mjs";
import { careerKey as menuCareer, regions, short, starts, summary } from "../right-of-way/menu.mjs";

const line = {
  mode: 2,
  method: "surface",
  points: [
    [0, 0],
    [3000, 0],
    [6000, 0],
  ],
};
const store = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
};

test("defaults are the game as it always played", () => {
  setTune({});
  assert.deepEqual({ ...tune }, { ...defaults });
  assert.equal(presetOf(defaults), "real");
  assert.ok(isDefault({}));
  // Unknown values fall back to the default.
  assert.deepEqual(clean({ cost: 7, prices: "mars", cash: 850 }), { ...defaults });
  for (const [k, list] of Object.entries(steps)) assert.ok(list.includes(defaults[k]), k);
  for (const p of Object.values(presets)) assert.deepEqual(clean(p), p);
});

test("build cost, price basis, build time and grants follow the settings", () => {
  setTune({});
  const base = quote(line, []);
  assert.equal(base.cost, base.eu);
  const m = buildMonths(2, "surface", 6);
  const g = rideGrant(1e6, 2);
  setTune({ cost: 2 });
  assert.ok(Math.abs(quote(line, []).cost - base.cost * 2) < 1e-9);
  setTune({ prices: "us" });
  const us = quote(line, []);
  assert.ok(Math.abs(us.cost - base.us) < 1e-9 && us.cost > base.cost);
  setTune({ time: 0.5 });
  assert.equal(buildMonths(2, "surface", 6), Math.round(m * 0.5));
  setTune({ grants: 0 });
  assert.equal(rideGrant(1e6, 2), 0);
  assert.equal(grantShare(1e6, 2), 0);
  assert.equal(grants([{ cost: 100 }], [{ rides: 1000, revenue: 1 }]).build, 0);
  setTune({ grants: 2 });
  assert.ok(Math.abs(rideGrant(1e6, 2) - g * 2) < 1e-9);
  setTune({});
  assert.equal(quote(line, []).cost, base.cost);
});

test("settings save only when they differ from the defaults", () => {
  const s = store();
  writeSettings({ ...presets.hard }, s);
  assert.equal(readSettings(s).prices, "us");
  writeSettings({}, s);
  assert.equal(s.m.size, 0);
  s.setItem("right-of-way.settings.1", "not json");
  assert.deepEqual(readSettings(s), { ...defaults });
});

test("the plain address opens the menu; modes and old links go straight in", () => {
  assert.ok(wantsMenu("", ""));
  assert.ok(wantsMenu("?perf=1", ""));
  for (const q of ["?play", "?sandbox", "?daily", "?watch", "?watch=mine", "?real=via", "?saves"]) assert.ok(!wantsMenu(q, ""), q);
  assert.ok(!wantsMenu("", "#net=z.abc"));
  assert.equal(modeUrl("https://x.dev/right-of-way/?sandbox", ""), "/right-of-way/?play");
  assert.equal(modeUrl("https://x.dev/right-of-way/?play", "daily"), "/right-of-way/?daily");
  assert.equal(settle(new URL("https://x.dev/r/?real=via&play&watch=mine")), "/r/?real=via&watch=mine");
});

test("the menu lists the region's towns and reads the saved city", () => {
  assert.equal(menuCareer, careerKey);
  const towns = starts(regions[0]);
  assert.equal(towns[0].name, "San Antonio");
  assert.ok(towns.some((t) => t.name === "Austin"));
  assert.ok(towns.every((t) => t.people >= 10000));
  assert.equal(short(1526656), "1.5M");
  assert.equal(short(135359), "135k");
  const info = summary(JSON.stringify({ month: 13, lines: [{}, {}], home: { name: "Kyle" } }));
  assert.deepEqual(info, { date: "Feb 2027", lines: 2, home: "Kyle", mode: "real" });
  assert.equal(summary("nope"), null);
});
