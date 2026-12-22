import test from "node:test";
import assert from "node:assert/strict";
import { sharpness } from "../right-of-way/sharp.mjs";

// A fake browser: frames come from run(), each gap in ms, while the map is busy.
function browser({ dpr = 3, search = "", stored = null } = {}) {
  let now = 0,
    queued = [];
  const store = new Map(stored ? [["right-of-way.sharp", stored]] : []);
  globalThis.devicePixelRatio = dpr;
  globalThis.location = { search };
  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
  };
  globalThis.performance = { now: () => now };
  globalThis.requestAnimationFrame = (f) => queued.push(f);
  return {
    store,
    run(sharp, gap, frames) {
      for (let i = 0; i < frames; i++) {
        now += gap;
        sharp.busy();
        const due = queued;
        queued = [];
        for (const f of due) f(now);
      }
    },
  };
}

test("slow frames step sharpness down to 1.5, then 1, and remember it", () => {
  const b = browser();
  const changes = [];
  const sharp = sharpness((r) => changes.push(r));
  assert.equal(sharp.ratio, 2);
  b.run(sharp, 16, 200); // smooth: nothing changes
  assert.deepEqual(changes, []);
  b.run(sharp, 40, 200);
  assert.deepEqual(changes, [1.5, 1]);
  assert.equal(sharp.ratio, 1);
  assert.deepEqual(JSON.parse(b.store.get("right-of-way.sharp")), {
    r: 1,
    held: false,
  });
  b.run(sharp, 40, 200); // already at the lowest level
  assert.deepEqual(changes, [1.5, 1]);
});

test("a saved level is used at once, and tried one step sharper when smooth", () => {
  const b = browser({ stored: JSON.stringify({ r: 1, held: false }) });
  const changes = [];
  const sharp = sharpness((r) => changes.push(r));
  assert.equal(sharp.ratio, 1);
  b.run(sharp, 16, 400);
  assert.deepEqual(changes, [1.5]);
  b.run(sharp, 16, 400); // only one try a visit
  assert.deepEqual(changes, [1.5]);
  // Slow again at the sharper level: back down, and held there from now on.
  b.run(sharp, 40, 200);
  assert.deepEqual(changes, [1.5, 1]);
  assert.deepEqual(JSON.parse(b.store.get("right-of-way.sharp")), {
    r: 1,
    held: true,
  });
  const next = browser({ stored: b.store.get("right-of-way.sharp") });
  const later = [];
  const again = sharpness((r) => later.push(r));
  next.run(again, 16, 400);
  assert.deepEqual(later, []);
});

test("screens with one pixel per point and ?sharp= never change", () => {
  const b = browser({ dpr: 1 });
  const changes = [];
  const sharp = sharpness((r) => changes.push(r));
  assert.equal(sharp.ratio, 1);
  b.run(sharp, 40, 300);
  assert.deepEqual(changes, []);
  const fixed = browser({ search: "?sharp=1.5" });
  const pinned = sharpness((r) => changes.push(r));
  assert.equal(pinned.ratio, 1.5);
  fixed.run(pinned, 40, 300);
  assert.deepEqual(changes, []);
});
