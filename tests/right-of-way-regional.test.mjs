import assert from "node:assert/strict";
import test from "node:test";
import {
  shareText,
  preference,
  snapshot,
  milestones,
} from "../right-of-way/region-plan.mjs";
import { choose } from "../right-of-way/watch.mjs";
test("progress never displays a pass below the cutoff", () => {
  assert.equal(shareText(0.496), "<50%");
  assert.equal(shareText(0.5), "50%");
  const complete = (served, downtown) =>
    milestones(
      { lines: [], sites: [] },
      {},
      { cities: [{ served, downtown }], hsr: [] },
    )[4][1];
  assert.equal(complete(0.5, 0.496), false);
  assert.equal(complete(0.5, 0.5), true);
});
test("route preferences only rank financially eligible options", () => {
  const v = (cost, profit, riders) => ({ cost, o: { profit, riders }, c: {} });
  const options = [v(100, 1, 8000), v(200, 2, 7000), v(1, -500, 9000)];
  assert.equal(choose(options), options[1]);
  for (const key of ["ridership", "thrift"])
    assert.equal(
      choose(options, 0, { rank: (x) => preference(x, key) }),
      options[0],
    );
});
test("atlas snapshots are independent, bounded and never duplicate a month", () => {
  const s = {
    month: 0,
    cash: 10,
    lines: [
      {
        mode: 1,
        points: [
          [0, 0],
          [550, 601],
        ],
      },
    ],
  };
  for (let i = 0; i < 90; i++) {
    s.month += 12;
    snapshot(s, { rides: 10 });
    snapshot(s, { rides: 20 });
  }
  s.lines[0].points.pop();
  assert.equal(s.atlasYears.length, 80);
  assert.equal(s.atlasYears.at(-1).rides, 10);
  assert.deepEqual(s.atlasYears.at(-1).lines[0], [1, 0, 0, 6, 6]);
});

import { treasury } from "../right-of-way/region-plan.mjs";
test("renewals repeat on the asset cycle and the downside stops at insolvency", () => {
  const s = { month: 0, cash: 100, lines: [{ mode: 0, opened: 0 }] };
  const r = {
    stats: [{ cost: 10 }],
    net: 2,
    build: 2,
    interest: 0,
    farebox: 10,
    rent: 0,
  };
  const v = treasury(s, r);
  assert.deepEqual(
    v.out.map((t) => t.capital),
    [0, 0, 17],
  );
  assert.equal(v.out[2].cash, 83);
  assert.equal(treasury(s, r, 0.25).short, 41);
});

import { phaseOf } from "../right-of-way/region-plan.mjs";
import { validSite } from "../right-of-way/land.mjs";
import { rentRoll } from "../right-of-way/market.mjs";
import { census, forecast } from "../right-of-way/engine.mjs";
test("phases share one endpoint, preserving the track and construction type", () => {
  const points = [
      [0, 0],
      [900, 0],
      [1600, 0],
    ],
    legs = [points.slice(0, 2), points.slice(1)];
  const l = { points, legs, kinds: ["cut", "elevated"] };
  const a = phaseOf(l, 1, false),
    b = phaseOf(l, 1, true);
  assert.deepEqual(a.points.at(-1), b.points[0]);
  assert.deepEqual(a.legs.concat(b.legs), legs);
  assert.deepEqual(b.kinds, ["elevated"]);
});
test("reservation blocks redevelopment until released", () => {
  const line = {
    points: [
      [10, 100],
      [900, 100],
    ],
    mode: 2,
    method: "surface",
  };
  const s = {
    owned: ["0,0"],
    stations: [],
    sites: [],
    lines: [],
    alternatives: [{ line, option: 1 }],
  };
  const site = [
    [300, 80],
    [360, 80],
    [360, 160],
    [300, 160],
  ];
  assert.match(
    validSite(site, s, () => false),
    /Reserved/,
  );
  delete s.alternatives[0].option;
  assert.equal(
    validSite(site, s, () => false),
    "",
  );
});
test("construction rent losses end at the scheduled opening", () => {
  const v = { rent: 1, phase: "open" };
  for (const t of [1, 2]) {
    const base = rentRoll(v, 1, null, t);
    assert.equal(
      rentRoll({ ...v, obstructedUntil: 2 }, 1, null, t).gross,
      base.gross * (t < 2 ? 0.9 : 1),
    );
  }
});
test("commute share excludes added trips, remains bounded and respects missing data", () => {
  const points = [
      [0, 0],
      [3000, 0],
    ],
    data = census(points, [0, 1, 100]);
  const s = { lines: [], sites: [], owned: ["0,0"], detail: true };
  assert.equal(forecast(s, data).commute.share, 0);
  s.lines.push({ points, mode: 0, fare: 1 });
  const m = forecast(s, data).commute;
  assert.ok(m.share > 0 && m.share <= 1 && m.km > 0);
  assert.equal(m.without, null);
});
