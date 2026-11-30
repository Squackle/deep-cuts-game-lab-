import test from 'node:test';
import assert from 'node:assert/strict';
import {brushPlan, gradeStops, paintify} from '../paint-filter.mjs';

test('painted finish caps brush work so large and phone canvases repaint quickly', () => {
 for (const [w, h, unit] of [[1000, 600, 1], [3000, 1800, 3], [2574, 1020, 1.7], [6000, 3600, 4]]) {
  const {coarse, fine} = brushPlan(w, h, unit);
  assert.ok(w * h / coarse ** 2 <= 35001, `broad dabs capped for ${w}x${h}`);
  assert.ok(w * h / fine ** 2 <= 110001, `fine dabs capped for ${w}x${h}`);
  assert.ok(fine < coarse);
 }
});

test('brush plan is deterministic', () => {
 const a = brushPlan(1000, 600, 1), b = brushPlan(1000, 600, 1);
 assert.deepEqual([a.random(), a.random()], [b.random(), b.random()]);
});

test('every palette has a grade, and the painted finish is a no-op without pixel access', () => {
 for (const season of ['summer', 'autumn', 'winter', 'ember', 'unknown']) {
  const g = gradeStops(season);
  for (const k of ['light', 'shade', 'haze']) assert.match(g[k], /^rgba\(/);
 }
 assert.equal(paintify({canvas: {width: 10, height: 10}}), false);
 assert.equal(paintify({canvas: {width: 0, height: 0}, getImageData() {}}), false);
});
