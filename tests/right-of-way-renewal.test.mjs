import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  lineCondition,
  lineWear,
  renew,
  renewal,
  renewCost,
} from "../right-of-way/renewal.mjs";
import {
  condition,
  expired,
  market,
  rebuild,
  rebuildCost,
  refitCost,
  rentRoll,
} from "../right-of-way/market.mjs";
import { census, forecast } from "../right-of-way/engine.mjs";

const year = 12;

test("lines run like new for their life, then wear to half", () => {
  const l = { mode: 3, opened: 0 };
  assert.equal(lineCondition(l, renewal.life[3] * year), 1);
  assert.ok(Math.abs(lineCondition(l, (renewal.life[3] + 5) * year) - 0.8) < 1e-9);
  assert.equal(lineCondition(l, 200 * year), renewal.worn);
  const w = lineWear(l, 200 * year);
  assert.ok(Math.abs(w.cost - (1 + renewal.cost)) < 1e-9);
  assert.ok(Math.abs(w.slow - (1 + renewal.slow)) < 1e-9);
  // Nothing ages in the sandbox.
  assert.equal(lineWear(l, 200 * year, true).condition, 1);
  // Old lines with no opening date start their clock now.
  assert.equal(lineCondition({ mode: 0 }, 500), 1);
});

test("renewing pays for the life used, and restarts the clock", () => {
  const q = { cost: 1000, rights: 50 },
    l = { mode: 2, opened: 0 },
    full = renewal.share[2] * (1000 - 100);
  assert.equal(renewCost(l, q, 0), 0);
  assert.ok(Math.abs(renewCost(l, q, (renewal.life[2] / 2) * year) - full / 2) < 1e-9);
  assert.ok(Math.abs(renewCost(l, q, renewal.life[2] * year) - full) < 1e-9);
  // No dearer for letting it wear further.
  assert.ok(Math.abs(renewCost(l, q, 100 * year) - full) < 1e-9);
  l.worn = true;
  renew(l, 100 * year);
  assert.equal(l.renewed, 100 * year);
  assert.equal(l.worn, false);
  assert.equal(lineCondition(l, 101 * year), 1);
  assert.equal(renewCost(l, q, 100 * year), 0);
});

test("buildings last 50 years: refits stop holding, then a rebuild", () => {
  const site = { phase: "open", opens: 0, refit: 0, spent: 100, months: 20, rent: 1 };
  // A building refitted a year ago is like new while it has life left...
  site.refit = (market.life - 1) * year;
  assert.equal(condition(site, (market.life - 0.5) * year), 1);
  assert.equal(expired(site, (market.life - 0.5) * year), false);
  // ...but past its life its best condition falls each year, and a refit
  // no longer helps.
  const at = (market.life + 5) * year;
  site.refit = at;
  assert.ok(Math.abs(condition(site, at) - (1 - 5 * market.fade)) < 1e-9);
  assert.equal(refitCost(site, at), 0);
  assert.equal(condition(site, (market.life + 100) * year), market.last);
  assert.ok(
    rentRoll(site, 1, null, (market.life + 20) * year).gross <
      rentRoll({ ...site, opens: at - year }, 1, null, at).gross,
  );
  // Rebuilding: no rent while building, then a new building with a new life.
  assert.equal(rebuildCost(site), 100 * market.rebuild);
  rebuild(site, at);
  assert.equal(site.phase, "building");
  assert.equal(site.opens, at + 20);
  assert.equal(rentRoll(site, 1, null, at).gross, 0);
  Object.assign(site, { phase: "open", refit: site.opens, built: site.opens });
  assert.equal(expired(site, site.opens + 49 * year), false);
  assert.equal(condition(site, site.opens + 10 * year), 1);
});

test("worn lines cost more to run and lose riders", () => {
  const load = (n) => readFileSync(new URL("../right-of-way/" + n, import.meta.url));
  const bytes = load("commutes.bin"),
    data = census(
      JSON.parse(load("zones.json")),
      new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2),
    );
  const owned = [];
  for (let x = -3; x < 3; x++) for (let y = -3; y < 3; y++) owned.push(x + "," + y);
  const line = {
    mode: 1,
    method: "road",
    fare: 2,
    opened: 0,
    points: [
      [-2000, 8000],
      [-1000, 4000],
      [0, 0],
      [1250, -2250],
      [750, -5750],
    ],
  };
  const at = (month, extra = {}) =>
    forecast({ cash: 0, owned, sites: [], stations: [], month, lines: [line], ...extra }, data)
      .stats[0];
  const fresh = at(10 * year),
    worn = at(60 * year);
  assert.equal(fresh.condition, 1);
  assert.equal(worn.condition, renewal.worn);
  assert.ok(Math.abs(worn.expense / fresh.expense - (1 + renewal.cost)) < 1e-6);
  assert.ok(worn.times.at(-1) > fresh.times.at(-1) * 1.19);
  assert.ok(worn.rides < fresh.rides);
  assert.equal(at(60 * year, { sandbox: true }).condition, 1);
});
