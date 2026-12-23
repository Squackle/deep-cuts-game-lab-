import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { reroute, section, sharedLeg, sharing, path } from "../right-of-way/reroute.mjs";
import { repairRoute, repairSave, unspike } from "../right-of-way/repair.mjs";
import { quote, distance, modes } from "../right-of-way/engine.mjs";
import { ribbons } from "../right-of-way/ribbons.mjs";
import { kindAt } from "../right-of-way/depth.mjs";

const fixture = () =>
  JSON.parse(readFileSync(new URL("./fixtures/right-of-way-crash-save.json", import.meta.url)));
const byId = (s, id) => s.lines.find((l) => l.id === id);
const same = (a, b) => distance(a, b) < 1;

// A route the game can draw and save: one sound leg per gap, each from its
// stop to the next, no point twice in a row, no spur, stops 150 m apart.
function sound(r) {
  assert.equal(r.legs.length, r.points.length - 1);
  if (r.kinds) assert.equal(r.kinds.length, r.legs.length);
  r.legs.forEach((l, i) => {
    assert.ok(l.length >= 2, "leg " + i + " has track");
    assert.ok(same(l[0], r.points[i]), "leg " + i + " starts at its stop");
    assert.ok(same(l.at(-1), r.points[i + 1]), "leg " + i + " ends at the next stop");
    for (let j = 1; j < l.length; j++)
      assert.ok(distance(l[j - 1], l[j]) > 0.5, "no repeated point in leg " + i);
    assert.equal(unspike(l), l, "no spur in leg " + i);
  });
  for (let i = 1; i < r.points.length; i++)
    assert.ok(distance(r.points[i - 1], r.points[i]) >= 150);
  const keys = r.points.map(String);
  assert.equal(new Set(keys).size, keys.length, "each stop once");
  const copy = structuredClone({ points: r.points, legs: r.legs, kinds: r.kinds, mode: r.mode });
  assert.equal(repairRoute(copy), false, "nothing for save repair to mend");
}

test("Logan's city: Light rail 15 moves onto Regional 7 and shares its stations", () => {
  const s = fixture();
  repairSave(s);
  const red = byId(s, 15),
    orange = byId(s, 7),
    split = [5079, 385],
    north = [8868, -4037];
  const r = reroute(red, orange, split, north);
  assert.equal(typeof r, "object", r);
  const out = { ...red, ...r };
  sound(out);
  // Orange's stops north of the split are now red stops too, in order.
  const at = (p) => out.points.findIndex((q) => same(q, p));
  assert.ok(at(north) >= 0 && at([8208, -983]) === at(north) + 1 && at(split) === at(north) + 2);
  // The stop it no longer needs comes off; the rest of the line stays.
  assert.equal(at([9095, -1631]), -1);
  assert.equal(r.dropped, 1);
  for (const p of [[36128, -8978], [11613, -6772], [-1439, -344]]) assert.ok(at(p) >= 0);
  // The shared stretch is orange's own track, not a new straight line.
  const o = orange.points.findIndex((q) => same(q, north));
  assert.deepEqual(out.legs[at(north)], orange.legs[o]);
  assert.deepEqual(out.legs[at(north) + 1], orange.legs[o + 1]);
  // Only the stretch joining red's own stop to orange is new.
  assert.ok(r.km > 3 && r.km < 4.5, "about 3.9 km of new track: " + r.km);
  // Swapping the taps changes nothing.
  assert.deepEqual(reroute(red, orange, north, split).points, r.points);
  // The game can price it, draw it and save it.
  const q = quote(out, s.owned);
  assert.ok(Number.isFinite(q.cost) && q.km > 30);
  s.lines[s.lines.indexOf(red)] = out;
  const stops = ribbons(s.lines).stops;
  const ringed = [...stops.values()].find((v) => same(v.p, north)) || stops.get(String(north));
  assert.ok(ringed, "the shared station is drawn once");
  assert.equal(repairSave(s), 0, "the save loads without mending");
  // Every leg has a construction; the shared stretch is built as orange's.
  out.legs.forEach((_, i) => assert.ok(kindAt(out, i)));
});

test("shared track is not paid for again", () => {
  const s = fixture();
  repairSave(s);
  const red = byId(s, 15),
    orange = byId(s, 7);
  const out = { ...red, ...reroute(red, orange, [5079, 385], [8868, -4037]) };
  const others = s.lines.filter((l) => l !== red);
  const fig = sharing(out, path(red), others);
  // Red's own track and orange's are there; only the joining stretch is new.
  assert.ok(fig.off > 3 && fig.off < 4.6, "new km " + fig.off);
  assert.ok(fig.borrowed > 5, "km on orange's track " + fig.borrowed);
  assert.ok(fig.saved > 5 * modes[2][2], "the light rail rate is saved on it: " + fig.saved);
  // The line unchanged: nothing new, nothing borrowed.
  const still = sharing(red, path(red), others);
  assert.ok(still.off < 0.05 && still.borrowed < 0.05);
  // A brand-new line drawn on orange's track pays for none of it.
  const copy = { mode: 2, method: "surface", points: orange.points.slice(5), legs: orange.legs.slice(5) };
  const fresh = sharing(copy, null, others);
  assert.ok(fresh.off < 0.1, "nothing new: " + fresh.off);
  // A bus on light rail track gets nothing for free.
  const bus = { ...copy, mode: 0 };
  assert.ok(sharing(bus, null, others).borrowed < 0.5, "at most where it crosses a bus route");
});

const straight = (points, extra) => ({
  points,
  legs: points.slice(1).map((p, i) => [points[i], p]),
  mode: 2,
  method: "surface",
  ...extra,
});

test("a line ending at another line's stop carries on along it", () => {
  const host = straight([[0, 0], [0, -1000], [0, -2000], [0, -3000]]);
  const r = straight([[3000, 0], [1500, 0], [0, -1000]]);
  const out = reroute(r, host, [0, -1000], [0, -3000]);
  assert.deepEqual(out.points, [[3000, 0], [1500, 0], [0, -1000], [0, -2000], [0, -3000]]);
  assert.equal(out.km, 0);
  assert.equal(out.dropped, 0);
  sound({ ...r, ...out });
  // From the other end too.
  const back = reroute(straight([[0, -1000], [1500, 0], [3000, 0]]), host, [0, -3000], [0, -1000]);
  assert.deepEqual(back.points, [[0, -3000], [0, -2000], [0, -1000], [1500, 0], [3000, 0]]);
});

test("a stop beside the shared station runs on into it with no spur", () => {
  const host = straight([[0, 0], [0, -1000], [0, -2000]]);
  // r's stop sits 80 m off host's first stop, its track bent on the way in.
  const r = {
    points: [[-3000, 400], [-80, 0], [3000, -1000]],
    legs: [
      [[-3000, 400], [-1500, 300], [-80, 0]],
      [[-80, 0], [1500, -500], [3000, -1000]],
    ],
    mode: 2,
    kinds: ["elevated", "surface"],
  };
  const out = reroute(r, host, [0, 0], [0, -2000]);
  assert.equal(typeof out, "object", out);
  sound({ ...r, ...out });
  assert.ok(!out.points.some((p) => same(p, [-80, 0])), "the stop beside it comes off");
  assert.deepEqual(out.points.slice(0, 4), [[-3000, 400], [0, 0], [0, -1000], [0, -2000]]);
  // Its own bent track carries on into the shared station, as it was built.
  assert.deepEqual(out.legs[0], [[-3000, 400], [-1500, 300], [-80, 0], [0, 0]]);
  assert.equal(out.kinds[0], "elevated");
});

test("taps that can't make a sound route are refused with a reason", () => {
  const host = straight([[0, 0], [0, -1000], [0, -2000]]);
  const r = straight([[3000, 0], [1500, 0], [3000, -2000]]);
  assert.match(reroute(r, host, [0, 0], [0, 0]), /two different stops/);
  assert.match(reroute(r, host, [0, 0], [9, 9]), /two different stops/);
  assert.match(reroute({ ...r, mode: 0 }, host, [0, 0], [0, -1000]), /Buses/);
  assert.match(reroute(r, { ...host, mode: 1 }, [0, 0], [0, -1000]), /Rail/);
  // A street path that can't be found is a reason, not a broken leg.
  assert.equal(typeof reroute(r, host, [0, 0], [0, -2000], () => null), "string");
});

test("section and sharedLeg read another line either way", () => {
  const host = straight([[0, 0], [0, -1000], [0, -2000]], {
    legs: [[[0, 0], [50, -500], [0, -1000]], [[0, -1000], [0, -2000]]],
    kinds: ["cut", "road"],
  });
  const back = section(host, [0, -2000], [0, 0]);
  assert.deepEqual(back.points, [[0, -2000], [0, -1000], [0, 0]]);
  assert.deepEqual(back.legs[1], [[0, -1000], [50, -500], [0, 0]]);
  assert.deepEqual(back.kinds, ["surface", "cut"], "old street kinds run as ground track");
  // The original is untouched.
  assert.deepEqual(host.legs[0], [[0, 0], [50, -500], [0, -1000]]);
  const g = sharedLeg([host], [0, -1000], [0, 0], 2);
  assert.deepEqual(g.leg, [[0, -1000], [50, -500], [0, 0]]);
  assert.equal(g.kind, "cut");
  assert.equal(sharedLeg([host], [0, 0], [0, -2000], 2), null, "only stop to next stop");
  assert.equal(sharedLeg([host], [0, 0], [0, -1000], 0), null, "buses don't run on rail");
});

test("it never loops out along the shared track and back", () => {
  // Red shares two stops with orange, then branches east; tapping downtown
  // and UT sends red on to UT and across, not out to UT and back.
  const orange = straight([[-1500, 3000], [-200, 1500], [-10, -300], [500, -2050], [300, -3800]], { mode: 3 });
  const red = straight([[-200, 1500], [-10, -300], [1500, -800], [2400, -2600], [2600, -3600]]);
  const out = reroute(red, orange, [-10, -300], [500, -2050]);
  assert.deepEqual(out.points, [[-200, 1500], [-10, -300], [500, -2050], [2400, -2600], [2600, -3600]]);
  sound({ ...red, ...out });
});

test("rail lines find their way over the track already built", async () => {
  const { networkLeg } = await import("../right-of-way/reroute.mjs");
  const A = [0, 0], B = [1000, 0], C = [1000, 1000], D = [0, 1000];
  const lines = [
    { mode: 2, points: [A, B, C], legs: [[A, [500, 50], B], [B, C]], kinds: ["deep", "elevated"] },
    { mode: 3, points: [C, D], method: "surface" },
  ];
  // Through another line's station, keeping its bends; built mostly deep.
  const r = networkLeg(lines, A, C, 2);
  assert.deepEqual(r.leg, [A, [500, 50], B, C]);
  assert.equal(r.kind, "deep");
  // A detour three times the straight line isn't taken; buses don't use it.
  assert.equal(networkLeg(lines, A, D, 2), null);
  assert.equal(networkLeg(lines, A, C, 0), null);
});
