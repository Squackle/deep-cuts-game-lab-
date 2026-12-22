// Saving the network: the GIF writer (read back with a small decoder here),
// the framing of the picture and the numbers on its strip.
import test from "node:test";
import assert from "node:assert/strict";
import { gif, histogram, palette } from "../right-of-way/gif.mjs";
import { caption, frameOf, sizeFor } from "../right-of-way/picture.mjs";

// A plain GIF reader: frames composed onto a canvas of palette colours.
function read(bytes) {
  let at = 0;
  const u8 = () => bytes[at++],
    u16 = () => bytes[at++] | (bytes[at++] << 8);
  const head = String.fromCharCode(...bytes.slice(0, 6));
  at = 6;
  const width = u16(),
    height = u16(),
    flags = u8();
  at += 2;
  const table = bytes.slice(at, at + 3 * (2 << (flags & 7)));
  at += table.length;
  const screen = new Int16Array(width * height).fill(-1),
    frames = [];
  let loop = false,
    transparent = -1,
    delay = 0;
  for (;;) {
    const kind = u8();
    if (kind === 0x3b) break;
    if (kind === 0x21) {
      const label = u8();
      const blocks = [];
      for (let n = u8(); n; n = u8()) {
        blocks.push(bytes.slice(at, at + n));
        at += n;
      }
      if (label === 0xf9) {
        const b = blocks[0];
        transparent = b[0] & 1 ? b[3] : -1;
        delay = b[1] | (b[2] << 8);
      }
      if (label === 0xff && String.fromCharCode(...blocks[0]) === "NETSCAPE2.0")
        loop = true;
      continue;
    }
    assert.equal(kind, 0x2c);
    const x = u16(),
      y = u16(),
      w = u16(),
      h = u16();
    u8();
    const min = u8(),
      data = [];
    for (let n = u8(); n; n = u8()) {
      data.push(...bytes.slice(at, at + n));
      at += n;
    }
    // LZW
    const clear = 1 << min,
      end = clear + 1,
      out = [];
    let size = min + 1,
      dict = [],
      prev = null,
      bit = 0;
    const reset = () => {
      dict = [];
      for (let i = 0; i < clear; i++) dict[i] = [i];
      dict[clear] = dict[end] = null;
      size = min + 1;
      prev = null;
    };
    reset();
    for (;;) {
      let code = 0;
      for (let i = 0; i < size; i++, bit++)
        code |= ((data[bit >> 3] >> (bit & 7)) & 1) << i;
      if (code === clear) {
        reset();
        continue;
      }
      if (code === end) break;
      let entry;
      if (code < dict.length && dict[code]) entry = dict[code];
      else entry = [...prev, prev[0]];
      out.push(...entry);
      if (prev) dict.push([...prev, entry[0]]);
      prev = entry;
      if (dict.length === 1 << size && size < 12) size++;
    }
    assert.equal(out.length, w * h);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const v = out[j * w + i];
        if (v !== transparent) screen[(y + j) * width + x + i] = v;
      }
    frames.push({ box: [x, y, w, h], delay, pixels: screen.slice() });
  }
  return { head, width, height, table, frames, loop };
}

// A striped map with one red square moving right.
function scene(W, H, f) {
  const px = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4,
        dot = Math.abs(x - 10 - f * 6) < 3 && Math.abs(y - 20) < 3;
      px[i] = dot ? 230 : x % 16 < 8 ? 231 : 40;
      px[i + 1] = dot ? 20 : x % 16 < 8 ? 229 : 120;
      px[i + 2] = dot ? 20 : x % 16 < 8 ? 220 : 200;
      px[i + 3] = 255;
    }
  return px;
}

test("a clip reads back frame by frame, only changed pixels after the first", () => {
  const W = 90,
    H = 40,
    shots = [0, 1, 2, 3, 4].map((f) => scene(W, H, f));
  const colors = palette(histogram(shots));
  assert.ok(colors.used >= 3 && colors.used <= 255);
  const out = gif(W, H, colors, 8);
  shots.forEach((p) => out.add(p));
  const file = read(out.done());
  assert.equal(file.head, "GIF89a");
  assert.equal(file.width, W);
  assert.equal(file.height, H);
  assert.ok(file.loop, "loops forever");
  assert.equal(file.frames.length, 5);
  assert.deepEqual(file.frames[0].box, [0, 0, W, H]);
  file.frames.forEach((fr, f) => {
    assert.equal(fr.delay, 8);
    // Later frames cover only the moving square's old and new place.
    if (f) assert.ok(fr.box[2] * fr.box[3] < 30 * 10, "small box " + fr.box);
    for (let i = 0; i < W * H; i++) {
      const k = fr.pixels[i];
      assert.ok(k >= 0 && k < 255, "every pixel painted");
      const c = [0, 1, 2].map((n) => file.table[k * 3 + n]),
        want = shots[f].slice(i * 4, i * 4 + 3);
      for (let n = 0; n < 3; n++) assert.ok(Math.abs(c[n] - want[n]) <= 8);
    }
  });
});

test("large busy frames survive table resets", () => {
  const W = 300,
    H = 200,
    px = new Uint8ClampedArray(W * H * 4);
  let seed = 7;
  for (let i = 0; i < px.length; i += 4) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    px[i] = seed & 255;
    px[i + 1] = (seed >> 8) & 255;
    px[i + 2] = (seed >> 16) & 255;
    px[i + 3] = 255;
  }
  const colors = palette(histogram([px]));
  assert.equal(colors.used, 255);
  const out = gif(W, H, colors);
  out.add(px);
  const file = read(out.done());
  const fr = file.frames[0].pixels;
  let off = 0;
  for (let i = 0; i < W * H; i++) {
    const k = fr[i];
    for (let n = 0; n < 3; n++)
      off += Math.abs(file.table[k * 3 + n] - px[i * 4 + n]);
  }
  assert.ok(off / (W * H * 3) < 24, "close colours " + off / (W * H * 3));
});

test("the picture frames every line with a margin and a sensible shape", () => {
  assert.equal(frameOf({ lines: [], works: [] }), null);
  const s = {
    lines: [
      { mode: 0, points: [[0, 0], [8000, 0]], legs: [[[0, 0], [8000, 0]]] },
    ],
    works: [{ legs: [[[8000, 0], [8000, 2000]]] }],
  };
  const box = frameOf(s);
  assert.ok(box[0] < 0 && box[2] > 8000 && box[1] < 0 && box[3] > 2000);
  const [w, h] = sizeFor(box, 800);
  assert.equal(w, 800);
  assert.equal(h, Math.round(800 / (16 / 9)), "very wide networks stop at 16:9");
  const [tw, th] = sizeFor([0, 0, 100, 1000], 800);
  assert.equal(th, 800);
  assert.equal(tw, 640, "very tall networks stop at 4:5");
});

test("the strip gives rides and lines, and more when there is room", () => {
  const st = { rides: 12345.4, lines: 1, stops: 9, km: 14.26 };
  assert.equal(caption(st, true), "12,345 rides/day · 1 line");
  assert.equal(
    caption({ ...st, lines: 3 }, false),
    "12,345 rides/day · 3 lines · 9 stops · 14.3 km",
  );
});
