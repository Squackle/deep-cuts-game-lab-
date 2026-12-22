// Share links: a network and its stats packed into the address, checked and
// capped on the way in.
import test from "node:test";
import assert from "node:assert/strict";
import {
  blurb,
  caps,
  codeFrom,
  decode,
  encode,
  fromHash,
  hasLink,
  linkFor,
  pack,
  stats,
  unpack,
  version,
} from "../right-of-way/share.mjs";
import { palette } from "../right-of-way/lines.mjs";

const rail = {
  id: 3,
  color: palette[1],
  mode: 2,
  method: "deep",
  fare: 3.25,
  every: 7.5,
  opened: 4,
  cost: 812.345,
  points: [
    [-10.4, -300.2],
    [500, -2050],
    [2400.6, -5100],
  ],
  legs: [
    [
      [-10.4, -300.2],
      [200, -1200],
      [500, -2050],
    ],
    [
      [500, -2050],
      [2400.6, -5100],
    ],
  ],
};
const bus = {
  id: 7,
  color: "hsl(120 62% 42%)",
  mode: 0,
  method: "cut",
  fare: 1.25,
  opened: 10,
  cost: 3.1,
  points: [
    [500, -2050],
    [4000, 1000],
  ],
  legs: [
    [
      [500, -2050],
      [2000, -2050],
      [2000, 1000],
      [4000, 1000],
    ],
  ],
};
const state = {
  month: 30,
  sandbox: false,
  lines: [rail, bus],
  stations: [
    { p: [-10.4, -300.2] },
    { p: [500, -2050] },
    { p: [2400.6, -5100] },
    { p: [4000, 1000] },
    { p: [9000, 9000] },
    { p: [7000, 7000], plan: true },
  ],
};
const results = { rides: 12345.6, net: -1.234 };

test("a network comes back from its link the same, to the metre", async () => {
  const code = await encode(pack(state, results));
  assert.match(code, /^z\.[A-Za-z0-9_-]+$/);
  const got = await decode(code);
  assert.equal(got.month, 30);
  assert.equal(got.lines.length, 2);
  const [a, b] = got.lines;
  assert.deepEqual(a.points, [
    [-10, -300],
    [500, -2050],
    [2401, -5100],
  ]);
  assert.deepEqual(a.legs[0], [
    [-10, -300],
    [200, -1200],
    [500, -2050],
  ]);
  assert.equal(a.mode, 2);
  assert.equal(a.method, "deep");
  assert.equal(a.fare, 3.25);
  assert.equal(a.every, 7.5);
  assert.equal(a.color, palette[1]);
  assert.equal(a.opened, 4);
  assert.equal(a.cost, 812.35);
  assert.equal(b.color, "hsl(120 62% 42%)");
  assert.equal(b.every, undefined, "no every stays standard");
  assert.equal(b.legs[0].length, 4, "street route kept");
  assert.deepEqual(
    got.lines.map((l) => l.id),
    [1, 2],
  );
  assert.equal(got.nextLine, 3);
  // Stops and the lone built station come along; planned ones don't.
  assert.equal(got.stations.length, 5);
  assert.ok(got.stations.some((t) => t.p.join() === "9000,9000"));
  assert.ok(!got.stations.some((t) => t.p.join() === "7000,7000"));
  assert.deepEqual(got.stats, {
    rides: 12346,
    net: -1.23,
    lines: 2,
    stops: 4,
    km: stats({ lines: got.lines }).km,
    month: 30,
    sandbox: false,
  });
});

test("key stats: rides, net, lines, shared stops and km", () => {
  const st = stats(state, results);
  assert.equal(st.lines, 2);
  assert.equal(st.stops, 4, "a stop two lines share counts once");
  assert.ok(st.km > 10 && st.km < 13, String(st.km));
  assert.match(blurb(st), /12,346 weekday rides · 2 lines · 4 stops · \d+\.\d km/);
});

test("links are found only in #net=", () => {
  assert.equal(codeFrom("#net=z.abc_-1"), "z.abc_-1");
  assert.equal(codeFrom("#x=1&net=z.q"), "z.q");
  assert.equal(codeFrom("#net=abc"), null);
  assert.equal(codeFrom("#net=z.<b>"), null);
  assert.equal(hasLink("#net=zzz"), true);
  assert.equal(hasLink("#network"), false);
  assert.equal(hasLink(""), false);
  assert.equal(
    linkFor("https://lab.dev/right-of-way/?sandbox#old", "z.ab"),
    "https://lab.dev/right-of-way/#net=z.ab",
  );
});

test("broken links report an error and never throw", async () => {
  assert.equal(await fromHash(""), null);
  assert.ok((await fromHash("#net=nope")).error);
  assert.ok((await fromHash("#net=z.AAAA")).error);
  assert.ok((await fromHash("#net=z." + "A".repeat(caps.code + 10))).error);
});

const good = () => pack(state, results);
const bad = (change) => {
  const o = good();
  change(o);
  return () => unpack(o);
};

test("links that are out of shape or over a cap are refused", () => {
  assert.throws(bad((o) => (o.v = version + 1)));
  assert.throws(bad((o) => (o.L[0][0] = 5)), /mode/);
  assert.throws(bad((o) => (o.L[0][0] = "2")), /mode/);
  assert.throws(bad((o) => (o.L[0][7] = [1, 2, 3])), /points/);
  assert.throws(bad((o) => (o.L[0][7] = [0.5, 1, 2, 3])), /points/);
  assert.throws(bad((o) => (o.L[0][7] = [caps.far + 1, 0, 5, 5])), /far/);
  assert.throws(bad((o) => (o.L[0][7] = [0, 0])), /stops/);
  assert.throws(bad((o) => (o.L[0][8] = [o.L[0][8][0]])), /legs/);
  assert.throws(bad((o) => o.L[0].push(1, 1, 1)), /line/);
  assert.throws(bad((o) => o.L[0].push(null, 1)), /fare type/);
  assert.throws(bad((o) => (o.L = Array(caps.lines + 1).fill(o.L[0]))), /lines/);
  assert.throws(
    bad((o) => {
      const many = [];
      for (let i = 0; i < caps.points + 1; i++) many.push(1, 1);
      o.L[0][8] = 0;
      o.L[0][7] = many;
    }),
    /too many/,
  );
  assert.throws(
    bad((o) => {
      const stops = [0, 0];
      for (let i = 0; i < 400; i++) stops.push(200, 0);
      o.L[0][8] = 0;
      o.L[0][7] = stops;
      o.L = Array(caps.lines).fill(o.L[0]);
    }),
    /stops/,
  );
});

test("only numbers in range and known colours come through", () => {
  const o = good();
  o.L[0][4] = '"><img src=x onerror=alert(1)>';
  o.L[0][1] = 9;
  o.L[0][2] = 1e9;
  o.L[0][3] = 9999;
  o.L[0][5] = 1e9;
  o.L[0][6] = -50;
  o.r = "lots";
  o.n = 1e12;
  o.m = -4;
  o.extra = { __proto__: { polluted: 1 } };
  const got = unpack(o);
  const l = got.lines[0];
  assert.equal(l.color, palette[0]);
  assert.equal(l.method, "cut");
  assert.equal(l.fare, 250);
  assert.equal(l.every, 15, "capped at the mode's slowest");
  assert.equal(l.opened, 0, "never opened after the shared month");
  assert.equal(l.cost, 0);
  assert.equal(got.stats.rides, 0);
  assert.equal(got.stats.net, 1e6);
  assert.equal(got.month, 0);
  assert.equal({}.polluted, undefined);
  assert.deepEqual(
    Object.keys(l).sort(),
    ["color", "cost", "every", "fare", "id", "legs", "method", "mode", "opened", "points"],
  );
});

test("a link that unpacks past the byte cap is stopped", async () => {
  // Highly compressible padding: a small code that would unpack to megabytes.
  const o = good();
  o.pad = "0".repeat(caps.bytes + 10);
  const code = await encode(o);
  assert.ok(code.length < caps.code);
  await assert.rejects(decode(code), /too big/);
});

test("mixed construction comes back leg by leg", async () => {
  const mixed = {
    ...rail,
    method: "cut",
    kinds: ["surface", "deep"],
  };
  const got = await decode(await encode(pack({ ...state, lines: [mixed, bus] }, results)));
  assert.deepEqual(got.lines[0].kinds, ["surface", "deep"]);
  assert.equal(got.lines[1].kinds, undefined, "buses have none");
  // A uniform list folds back into the line's method.
  const o = pack({ ...state, lines: [{ ...rail, kinds: ["deep", "deep"] }] }, results);
  const one = unpack(o).lines[0];
  assert.equal(one.method, "deep");
  assert.equal(one.kinds, undefined);
  // Wrong length or unknown kinds are refused.
  o.L[0][9] = [2];
  assert.throws(() => unpack(o), /kinds/);
  o.L[0][9] = [2, 7];
  assert.throws(() => unpack(o), /kinds/);
});

test("a big network still makes a link of reasonable length", async () => {
  // 20 bus lines, each 25 stops routed along streets every 120 m.
  const lines = [];
  for (let k = 0; k < 20; k++) {
    const points = [],
      legs = [];
    for (let i = 0; i < 25; i++) points.push([k * 1500 - 15000, i * 800 - 8000]);
    for (let i = 1; i < 25; i++) {
      const a = points[i - 1],
        leg = [a];
      for (let j = 1; j < 7; j++) leg.push([a[0] + (j % 2) * 37.3, a[1] + j * 114.3]);
      leg.push(points[i]);
      legs.push(leg);
    }
    lines.push({ mode: 0, method: "cut", fare: 1.25, color: palette[k % 12], points, legs });
  }
  const code = await encode(pack({ lines, stations: [], month: 60 }, results));
  assert.ok(code.length < 40000, String(code.length));
  assert.equal((await decode(code)).lines.length, 20);
});
