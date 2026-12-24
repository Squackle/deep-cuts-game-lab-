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
