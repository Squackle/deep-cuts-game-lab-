import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { census, forecast as plain, quote } from "../right-of-way/engine.mjs";
import { estimate, every, standard } from "../right-of-way/fleet.mjs";
import { forecast, horizon, outlook, years } from "../right-of-way/outlook.mjs";
import { rideGrant } from "../right-of-way/economy.mjs";

const load = (name) => readFileSync(new URL("../right-of-way/" + name, import.meta.url));
const bytes = load("commutes.bin");
const data = census(
  JSON.parse(load("zones.json")),
  new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2),
);
const owned = ["-1,-1", "0,-1", "-1,0", "0,0"];
function path(pts, gap) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]],
      n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / gap));
    for (let k = 1; k <= n; k++) out.push(a.map((v, j) => Math.round(v + ((b[j] - v) * k) / n)));
  }
  return out;
}
const regional = {
  mode: 3,
  method: "surface",
  fare: 1.5,
  points: path([[6200, -26700], [6750, -23750], [750, -18250], [1750, -14250], [0, 0]], 4000),
};
const fast = {
  mode: 4,
  method: "surface",
  fare: 25,
  points: path([[0, 0], [-36700, 62700], [-72200, 93500]], 60000),
};
const paying = { ...regional, fare: 8 };
const quiet = { mode: 0, method: "road", fare: 1.25, points: [[-30000, -30000], [-29000, -29500]] };
const state = (lines) => ({ lines, sites: [], owned });

test("a plan is forecast at the service the vehicle scaler would run", () => {
  const before = plain(state([regional]), data).stats[0],
    after = forecast(state([regional]), data).stats[0];
  assert.equal(before.every, standard[3]);
  assert.ok(after.every < standard[3], "busy line gets more trains: " + after.every);
  // More money, or (a grant topping fares up to the running costs) the same
  // money and more riders.
  const more = estimate({ ...regional, every: after.every }, after, after.every),
    was = estimate(regional, before, before.every);
  assert.ok(more.net > was.net || (more.net >= was.net - 1e-6 && more.riders > was.riders));
  // Intercity riders don't follow the wait, so the high speed line's only
  // gain is room on a full train: the second forecast keeps the pick only
  // when it earns more than the standard service.
  const std = plain(state([fast]), data).stats[0],
    hs = forecast(state([fast]), data).stats[0];
  assert.ok(std.demand > std.limit, "standard trains are full");
  assert.ok(
    estimate({ ...fast, every: hs.every }, hs, hs.every).net >=
      estimate(fast, std, std.every).net,
  );
  assert.ok(hs.rides <= std.demand * 1.05, "riders stay close to those already waiting");
});

test("profit is fares and ride grant less running costs; payback counts build time", () => {
  // Grants top fares up to the running costs and no further, so a line earns
  // only on fares above them: priced to do that here.
  const regional = paying;
  const t = forecast(state([regional]), data).stats[0],
    cost = quote(regional, owned).cost,
    a = outlook({ line: { ...regional, cost }, t, spend: cost, months: 0 }),
    b = outlook({ line: { ...regional, cost }, t, spend: cost, months: 24 });
  assert.equal(a.riders, t.rides);
  assert.ok(Math.abs(a.profit - (a.fares + a.grant - a.costs)) < 1e-9);
  assert.ok(Math.abs(a.fares - t.revenue) < 1e-9);
  assert.ok(Math.abs(a.costs - t.expense) < 1e-9);
  assert.ok(a.profit > 0 && a.payback > 0 && a.payback < horizon, String(a.payback));
  assert.ok(Math.abs(b.payback - a.payback - 2) < 0.6, a.payback + " vs " + b.payback);
  // Build grants (60% of cost at $40 a ride) shorten payback well below
  // cost ÷ profit.
  assert.ok(a.payback < cost / a.profit / 12);
  // Other lines losing riders to it count against it.
  const c = outlook({ line: { ...regional, cost }, t, spend: cost, others: -a.profit });
  assert.ok(Math.abs(c.profit) < 1e-9);
  assert.ok(c.payback === null || c.payback > a.payback);
});

test("a line that loses money never pays back", () => {
  const t = forecast(state([quiet]), data).stats[0],
    cost = quote(quiet, owned).cost,
    o = outlook({ line: { ...quiet, cost }, t, spend: cost, months: 1 });
  assert.ok(o.profit < 0);
  assert.equal(o.payback, null);
  assert.equal(years(o.payback), horizon + "+ y");
});

test("an edit counts only the change against the grown line", () => {
  const t = forecast(state([regional]), data).stats[0],
    line = { ...regional, every: t.every, cost: 1000 };
  // The same line, half grown, drawn again with nothing changed: no gain.
  const half = { ...t, rides: t.rides / 2, revenue: t.revenue / 2 };
  half.grant = rideGrant(half.rides * 22, half.revenue);
  const o = outlook({ line, t, before: half, grown: 0.5, spend: 0 });
  assert.ok(Math.abs(o.profit) < 1e-6, String(o.profit));
  assert.equal(every(line), t.every);
});

test("payback reads in months under a year, years after", () => {
  assert.equal(years(0.25), "3 mo");
  assert.equal(years(0.01), "1 mo");
  assert.equal(years(4.26), "4.3 y");
  assert.equal(years(12.6), "13 y");
  assert.equal(years(null), "100+ y");
});
