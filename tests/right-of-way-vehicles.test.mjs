import { test } from "node:test";
import assert from "node:assert/strict";
import { vehicle } from "../right-of-way/vehicles.mjs";

const span = (shape) => [
  Math.min(...shape.map((q) => q[0])),
  Math.max(...shape.map((q) => q[0] + q[2])),
];

test("bus and regional keep today's boxes", () => {
  assert.deepEqual(span(vehicle(0, false, false, "#d8343b")), [-9, 9]);
  assert.deepEqual(span(vehicle(3, false, false, "#d8343b")), [-14, 14]);
  assert.equal(vehicle(0, false, false, "#d8343b").length, 4);
  assert.equal(vehicle(3, false, false, "#d8343b").length, 5);
});

test("BRT, light rail and high speed have their own shapes", () => {
  assert.deepEqual(span(vehicle(1, false, false, "#d8343b")), [-12, 12]);
  assert.deepEqual(span(vehicle(2, false, false, "#d8343b")), [-16, 16]);
  assert.deepEqual(span(vehicle(4, false, false, "#d8343b")), [-22, 24]);
});

test("every mode has an underground and a packed look in the line colour", () => {
  for (const mode of [0, 1, 2, 3, 4]) {
    for (const dark of [false, true]) {
      const plain = vehicle(mode, dark, false, "#123456"),
        packed = vehicle(mode, dark, true, "#123456");
      assert.ok(plain.some((q) => q[4] === "#123456"), `mode ${mode} colour`);
      assert.ok(packed.length > plain.length, `mode ${mode} packed`);
      if (dark) assert.ok(plain.some((q) => q[4] === "#ffd66b"), `mode ${mode} lit windows`);
      // Stay inside the culling margin and the breakdown light's reach.
      const [a, b] = span(packed);
      assert.ok(a >= -30 && b <= 30);
      for (const q of packed) assert.ok(q[1] >= -5 && q[1] + q[3] <= 6);
    }
  }
});

test("shapes are built once per mode, look and colour", () => {
  assert.equal(vehicle(4, true, true, "#abc"), vehicle(4, true, true, "#abc"));
});
