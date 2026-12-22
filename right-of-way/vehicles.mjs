// Top-down vehicle shapes, one list of rectangles per mode. Each rectangle is
// [x, y, w, h, colour] in game units about the vehicle's centre, x along the
// direction of travel (the cab is at +x). Modes: 0 bus, 1 BRT, 2 light rail,
// 3 regional, 4 high speed. Lists are built once per mode, colour and look.

const INK = "#102a39",
  GLASS = "#153446",
  RIDER = "#142b37",
  // Underground
  SHELL = "#050c12",
  INSIDE = "#1a262e",
  LAMP = "#ffd66b",
  SHADOW = "#3a2c08";

// Bus and regional: today's look, a single box with its cab at the front.
function box(size, rail, dark, packed, color) {
  const out = [];
  if (dark) {
    out.push([-size, -5, size * 2, 11, SHELL], [1 - size, -4, size * 2 - 2, 8, INSIDE], [1 - size, -4, size * 2 - 2, 2, color]);
    for (let wx = 3 - size; wx < size - 4; wx += 4) {
      out.push([wx, -1, 2, 3, LAMP]);
      if (packed) out.push([wx, 0, 2, 2, SHADOW]);
    }
    return out;
  }
  out.push([-size, -5, size * 2, 11, INK], [1 - size, -4, size * 2 - 2, 8, "#fff"], [2 - size, -3, size * 2 - 7, 6, color], [size - 4, -3, 2, 6, GLASS]);
  if (rail) out.push([-1, -4, 2, 8, GLASS]);
  if (packed) for (let wx = 4 - size; wx < size - 6; wx += 3) out.push([wx, -1, 2, 2, RIDER]);
  return out;
}

// Lit windows along one underground car, from x0 up to x1.
function lamps(out, x0, x1, y, packed) {
  for (let wx = x0; wx + 2 <= x1; wx += 4) {
    out.push([wx, y, 2, 3, LAMP]);
    if (packed) out.push([wx, y + 1, 2, 2, SHADOW]);
  }
}

// BRT: two bus bodies joined by a striped bellows.
function brt(dark, packed, color) {
  const out = [];
  if (dark) {
    for (const x of [-12, 1]) {
      out.push([x, -5, 11, 11, SHELL], [x + 1, -4, 9, 8, INSIDE], [x + 1, -4, 9, 2, color]);
      lamps(out, x + 2, x + 10, -1, packed);
    }
    out.push([-1, -4, 1, 8, "#0b141a"], [0, -4, 1, 8, "#26323a"]);
    return out;
  }
  out.push([-12, -5, 11, 11, INK], [-11, -4, 9, 8, "#fff"], [-10, -3, 8, 6, color]);
  out.push([1, -5, 11, 11, INK], [2, -4, 9, 8, "#fff"], [3, -3, 5, 6, color], [9, -3, 2, 6, GLASS]);
  out.push([-1, -4, 1, 8, "#2a3b46"], [0, -4, 1, 8, "#8996a0"]);
  if (packed) for (const wx of [-10, -7, -4, 3, 6]) out.push([wx, -1, 2, 2, RIDER]);
  return out;
}

// Light rail: a slim three-section tram in the line colour, a cream stripe
// down the middle, a pantograph on the middle section and tapered cab ends.
const TRAM = [
  [-15, 9],
  [-5, 10],
  [6, 9],
];
function tram(dark, packed, color) {
  const out = [];
  if (dark) {
    for (const [x, w] of TRAM) {
      out.push([x, -4, w, 9, SHELL], [x + 1, -3, w - 2, 7, INSIDE], [x + 1, -3, w - 2, 2, color]);
      lamps(out, x + 2, x + w - 1, 0, packed);
    }
    out.push([-16, -3, 1, 7, SHELL], [15, -3, 1, 7, SHELL]);
    for (const x of [-6, 5]) out.push([x, -3, 1, 7, "#0b141a"]);
    return out;
  }
  for (const [x, w] of TRAM) out.push([x, -4, w, 9, INK], [x + 1, -3, w - 2, 7, color], [x + 1, -1, w - 2, 3, "#f2efe6"]);
  out.push([-16, -3, 1, 7, INK], [-15, -2, 1, 5, GLASS], [15, -3, 1, 7, INK], [14, -2, 1, 5, GLASS]);
  for (const x of [-6, 5]) out.push([x, -3, 1, 7, "#2a3b46"]);
  if (packed) for (const wx of [-13, -10, -4, 2, 8, 11]) out.push([wx, -1, 2, 2, RIDER]);
  // Pantograph
  out.push([-2, -2, 4, 1, INK], [-1, -2, 2, 5, INK], [-2, 2, 4, 1, INK]);
  return out;
}

// High speed: a long white train with a pointed nose and one stripe in the
// line colour down the middle.
function bullet(dark, packed, color) {
  const out = [],
    body = dark ? SHELL : INK,
    skin = dark ? INSIDE : "#f6f7f8";
  out.push([-22, -5, 38, 11, body]);
  for (let i = 0; i < 4; i++) out.push([16 + 2 * i, -5 + i, 2, 11 - 2 * i, body]);
  out.push([-21, -4, 37, 9, skin]);
  for (let i = 0; i < 3; i++) out.push([16 + 2 * i, -4 + i, 2, 9 - 2 * i, skin]);
  if (dark) {
    out.push([-21, -4, 37, 2, color]);
    lamps(out, -19, 14, -1, packed);
    out.push([15, -3, 2, 2, LAMP], [15, 2, 2, 2, LAMP]);
    return out;
  }
  if (packed)
    for (let wx = -20; wx < 13; wx += 3) out.push([wx, -3, 2, 2, RIDER], [wx, 2, 2, 2, RIDER]);
  out.push([-21, -1, 41, 2, color], [15, -3, 2, 2, GLASS], [15, 2, 2, 2, GLASS]);
  for (const x of [-9, 3]) out.push([x, -4, 1, 9, "#b8c0c6"]);
  return out;
}

const cache = new Map();
export function vehicle(mode, dark, packed, color) {
  const key = `${mode}|${dark ? 1 : 0}|${packed ? 1 : 0}|${color}`;
  let shape = cache.get(key);
  if (!shape) {
    shape =
      mode === 1
        ? brt(dark, packed, color)
        : mode === 2
          ? tram(dark, packed, color)
          : mode === 4
            ? bullet(dark, packed, color)
            : box(mode >= 2 ? 14 : 9, mode >= 2, dark, packed, color);
    if (cache.size > 400) cache.clear();
    cache.set(key, shape);
  }
  return shape;
}
