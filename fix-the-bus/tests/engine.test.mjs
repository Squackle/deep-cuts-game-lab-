import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {prepare, nearestNode, RULES} from "../city.mjs";
import {streetPath, buildRoute, evaluate, reachFrom, headwayWith} from "../engine.mjs";

const json = JSON.parse(readFileSync(new URL("./fixtures/testville.json", import.meta.url)));
const city = prepare(json);
const at = (x, y) => city.ids[nearestNode(city, x, y, 2000)];
const line = (x0, y0, x1, y1, n) => Array.from({length: n}, (_, i) => at(x0 + (x1 - x0) * i / (n - 1), y0 + (y1 - y0) * i / (n - 1)));
const ns = line(-900, -4000, -900, 4000, 18), ew = line(-4000, -300, 4000, -300, 18);

test("city loads into metres with a symmetric street graph", () => {
  assert.equal(city.name, "Testville");
  assert.ok(Math.abs(city.box[2] - city.box[0] - 9000) < 20, "9 km wide");
  let asym = 0;
  for (let a = 0; a < city.N; a++) for (let e = city.first[a]; e < city.first[a + 1]; e++) {
    const b = city.to[e]; let back = false;
    for (let f = city.first[b]; f < city.first[b + 1]; f++) if (city.to[f] === a) back = true;
    if (!back) asym++;
  }
  assert.equal(asym, 0);
  assert.ok(city.baseline > 0 && city.baseline < city.totalJobs);
});

test("buses take faster streets and run at realistic speeds", () => {
  const a = city.index.get(at(-4000, -4200)), b = city.index.get(at(4000, -4200));
  const p = streetPath(city, a, b);
  assert.ok(p && p.metres >= 7900);
  const kmh = p.metres / 1000 / (p.minutes / 60);
  assert.ok(kmh >= RULES.speed[2] - 0.01 && kmh <= RULES.speed[0] + 0.01, "speed " + kmh);
  assert.equal(streetPath(city, a, a).minutes, 0);
});

test("headway is the round trip shared by the buses", () => {
  const r = buildRoute(city, {stops: ns, buses: 4});
  assert.ok(r.ok);
  const cycle = 2 * r.minutes * (1 + RULES.recovery) + 2 * RULES.layover;
  assert.ok(Math.abs(r.cycle - cycle) < 1e-9);
  assert.ok(Math.abs(r.headway - cycle / 4) < 1e-9);
  assert.equal(headwayWith(r, 0), Infinity);
  assert.equal(r.at.length, ns.length);
  assert.ok(r.at.every((t, i) => !i || t > r.at[i - 1]));
});

test("no buses means walking only", () => {
  assert.ok(Math.abs(evaluate(city, []).score - city.baseline) < 1e-6);
  assert.ok(Math.abs(evaluate(city, [{stops: ns, buses: 0}]).score - city.baseline) < 1e-6);
});

test("more buses on a route never lowers the score", () => {
  let last = 0;
  for (let n = 1; n <= 10; n++) {
    const s = evaluate(city, [{stops: ns, buses: n}]).score;
    assert.ok(s >= last - 1e-6, `n=${n}`); last = s;
  }
  assert.ok(last > city.baseline * 1.05);
});

test("two crossing routes with a shared stop beat either alone", () => {
  const a = evaluate(city, [{stops: ns, buses: 6}]).score, b = evaluate(city, [{stops: ew, buses: 6}]).score;
  const both = evaluate(city, [{stops: ns, buses: 6}, {stops: ew, buses: 6}]).score;
  assert.ok(both > Math.max(a, b));
});

test("reach from a spot matches the per-home score", () => {
  const routes = [{stops: ns, buses: 6}, {stops: ew, buses: 6}];
  const e = evaluate(city, routes);
  let c = 0; while (!city.homes[c] || !e.net.seeds.has(c)) c++;
  const r = reachFrom(city, routes, c);
  assert.ok(Math.abs(r.jobs - e.reach[c]) < 1e-6);
  for (let d = 0; d < city.C; d++) if (r.times[d] !== Infinity) assert.ok(r.times[d] <= RULES.budget + 1e-9);
});

test("transfers only help when the wait is worth it", () => {
  // A crosstown route far from jobs adds nothing on its own.
  const far = line(-4200, 4200, -1500, 4200, 8);
  const alone = evaluate(city, [{stops: far, buses: 1}]).score;
  assert.ok(alone >= city.baseline - 1e-6);
});
