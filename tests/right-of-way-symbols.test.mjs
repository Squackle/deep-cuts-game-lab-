import test from "node:test";
import assert from "node:assert/strict";
import { kindSymbol, symbols, symbolSvg, useSymbol } from "../right-of-way/symbols.mjs";
import { employers } from "../right-of-way/growth.mjs";
import { uses } from "../right-of-way/land.mjs";

test("every employer kind has its own symbol, a cross for the hospital", () => {
  const names = employers.kinds.map(kindSymbol);
  assert.equal(new Set(names).size, employers.kinds.length);
  assert.ok(!names.includes("campus"));
  assert.equal(kindSymbol("Hospital"), "hospital");
  assert.equal(symbols.hospital.d, "M12 5v14M5 12h14");
  assert.equal(kindSymbol("Something new"), "campus");
});

test("every development use has its own symbol", () => {
  const names = uses.map((_, i) => useSymbol(i));
  assert.equal(new Set(names).size, uses.length);
  for (const n of names) assert.ok(symbols[n]);
});

test("symbols render as inline SVG in the text colour", () => {
  const svg = symbolSvg("chip", 14);
  assert.match(svg, /^<svg class="sym" aria-hidden="true" width="14" height="14"/);
  assert.match(svg, /stroke="currentColor"/);
  assert.match(svg, new RegExp('d="' + symbols.chip.d.replace(/[.]/g, "\\.") + '"'));
});
