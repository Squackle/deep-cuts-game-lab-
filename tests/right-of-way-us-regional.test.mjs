// US regional rail track is the average of the US multiples and the Travis
// County passenger rail memo (costs.md); other modes keep the multiples.
import test from "node:test";
import assert from "node:assert/strict";
import { memo, modes, guideway, usToday, usTrackOf } from "../right-of-way/engine.mjs";

const perKm = (mode, k) => (modes[mode][2] + guideway[k]) * usTrackOf(mode, k);

test("US regional track sits halfway between the multiples and the memo", () => {
  for (const k of ["surface", "elevated"]) {
    const old = (modes[3][2] + guideway[k]) * usToday[k];
    assert.ok(Math.abs(perKm(3, k) - (old + memo[k]) / 2) < 1e-9, k);
  }
  assert.equal(Math.round(perKm(3, "surface")), 56);
  assert.equal(Math.round(perKm(3, "elevated")), 145);
});

test("other levels and modes keep the US multiples", () => {
  assert.equal(usTrackOf(3, "deep"), usToday.deep);
  assert.equal(usTrackOf(3, "cut"), usToday.cut);
  assert.equal(usTrackOf(2, "elevated"), usToday.elevated);
  assert.equal(usTrackOf(4, "surface"), usToday.surface);
  assert.equal(usTrackOf(1, "road"), usToday.road[1]);
});
