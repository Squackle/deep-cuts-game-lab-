// A small animated GIF writer for map clips. One palette for the whole clip
// (median cut over a 15-bit colour count), no dithering so lines stay crisp,
// and each frame after the first keeps only the pixels that changed, the rest
// left see-through so the earlier frame shows. Pure: works on RGBA arrays.

const CLEAR = 256,
  END = 257,
  NONE = 255; // palette slot kept for see-through pixels

const key = (r, g, b) => ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);

// Counts of 15-bit colours in RGBA pixel arrays (every `step`th pixel).
export function histogram(images, step = 1) {
  const counts = new Uint32Array(32768);
  for (const px of images)
    for (let i = 0; i < px.length; i += 4 * step)
      counts[key(px[i], px[i + 1], px[i + 2])]++;
  return counts;
}

// Up to `size` colours (flat RGB bytes) splitting the busiest, widest boxes.
export function palette(counts, size = 255) {
  const keys = [];
  for (let k = 0; k < 32768; k++) if (counts[k]) keys.push(k);
  const ch = (k, c) => (k >> (10 - 5 * c)) & 31;
  const box = (list) => {
    let n = 0,
      wide = 0,
      axis = 0;
    for (let c = 0; c < 3; c++) {
      let lo = 31,
        hi = 0;
      for (const k of list) {
        const v = ch(k, c);
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      if (hi - lo > wide) {
        wide = hi - lo;
        axis = c;
      }
    }
    for (const k of list) n += counts[k];
    return { list, n, wide, axis };
  };
  const boxes = [box(keys)];
  while (boxes.length < size) {
    let best = -1,
      score = 0;
    boxes.forEach((b, i) => {
      const s = b.list.length > 1 ? (b.wide + 1) * Math.sqrt(b.n) : 0;
      if (s > score) {
        score = s;
        best = i;
      }
    });
    if (best < 0) break;
    const b = boxes[best];
    b.list.sort((p, q) => ch(p, b.axis) - ch(q, b.axis));
    let half = b.n / 2,
      cut = 1;
    for (let i = 0, run = 0; i < b.list.length - 1; i++) {
      run += counts[b.list[i]];
      cut = i + 1;
      if (run >= half) break;
    }
    boxes.splice(best, 1, box(b.list.slice(0, cut)), box(b.list.slice(cut)));
  }
  const out = new Uint8Array(size * 3);
  boxes.forEach((b, i) => {
    const sum = [0, 0, 0];
    let n = 0;
    for (const k of b.list) {
      const w = counts[k] || 1;
      for (let c = 0; c < 3; c++) {
        const v = ch(k, c);
        sum[c] += ((v << 3) | (v >> 2)) * w;
      }
      n += w;
    }
    for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round(sum[c] / (n || 1));
  });
  return { colors: out, used: boxes.length };
}

// Nearest palette slot for each 15-bit colour, found when first asked for.
function nearest({ colors, used }) {
  const lut = new Int16Array(32768).fill(-1);
  return (k) => {
    let v = lut[k];
    if (v >= 0) return v;
    const r = (((k >> 10) & 31) << 3) | 4,
      g = (((k >> 5) & 31) << 3) | 4,
      b = ((k & 31) << 3) | 4;
    let best = Infinity;
    for (let i = 0; i < used; i++) {
      const dr = colors[i * 3] - r,
        dg = colors[i * 3 + 1] - g,
        db = colors[i * 3 + 2] - b,
        d = dr * dr * 2 + dg * dg * 4 + db * db * 3;
      if (d < best) {
        best = d;
        v = i;
      }
    }
    return (lut[k] = v);
  };
}

// Growing byte buffer.
function bytes() {
  let buf = new Uint8Array(1 << 16),
    n = 0;
  const room = (k) => {
    if (n + k <= buf.length) return;
    const next = new Uint8Array(Math.max(buf.length * 2, n + k));
    next.set(buf.subarray(0, n));
    buf = next;
  };
  return {
    byte(v) {
      room(1);
      buf[n++] = v;
    },
    word(v) {
      room(2);
      buf[n++] = v & 255;
      buf[n++] = (v >> 8) & 255;
    },
    all(list) {
      room(list.length);
      buf.set(list, n);
      n += list.length;
    },
    done: () => buf.slice(0, n),
  };
}

// LZW for one frame's palette indices, written as GIF sub-blocks.
let stamp, codes, era = 0;
function lzw(out, indices) {
  stamp ||= new Int32Array(4096 * 256);
  codes ||= new Int16Array(4096 * 256);
  out.byte(8); // minimum code size
  const block = new Uint8Array(255);
  let fill = 0,
    bits = 0,
    acc = 0,
    size = 9,
    next = END + 1;
  const flush = () => {
    out.byte(fill);
    out.all(block.subarray(0, fill));
    fill = 0;
  };
  const emit = (code) => {
    acc |= code << bits;
    bits += size;
    while (bits >= 8) {
      block[fill++] = acc & 255;
      if (fill === 255) flush();
      acc >>>= 8;
      bits -= 8;
    }
  };
  const reset = () => {
    era++;
    size = 9;
    next = END + 1;
  };
  reset();
  emit(CLEAR);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i],
      slot = (prefix << 8) | k;
    if (stamp[slot] === era) {
      prefix = codes[slot];
      continue;
    }
    emit(prefix);
    if (next < 4096) {
      stamp[slot] = era;
      codes[slot] = next;
      // The decoder grows its code size one code later than the table.
      if (next++ === 1 << size && size < 12) size++;
    } else {
      emit(CLEAR);
      reset();
    }
    prefix = k;
  }
  emit(prefix);
  emit(END);
  if (bits > 0) {
    block[fill++] = acc & 255;
    if (fill === 255) flush();
  }
  if (fill) flush();
  out.byte(0);
}

// An animated GIF: add(rgba) per frame, then done() for the file bytes.
// `colors` from palette(); `delay` in hundredths of a second.
export function gif(width, height, colors, delay = 8) {
  const out = bytes(),
    find = nearest(colors);
  const pix = width * height;
  let last = null;
  out.all([71, 73, 70, 56, 57, 97]); // GIF89a
  out.word(width);
  out.word(height);
  out.byte(0xf7); // global table of 256 colours
  out.byte(0);
  out.byte(0);
  const table = new Uint8Array(768);
  table.set(colors.colors.subarray(0, 255 * 3));
  out.all(table);
  // Loop forever.
  out.all([0x21, 0xff, 11, ...[..."NETSCAPE2.0"].map((ch) => ch.charCodeAt(0)), 3, 1, 0, 0, 0]);
  return {
    add(rgba) {
      const now = new Uint8Array(pix);
      for (let i = 0, j = 0; i < pix; i++, j += 4)
        now[i] = find(key(rgba[j], rgba[j + 1], rgba[j + 2]));
      let x0 = 0,
        y0 = 0,
        x1 = width - 1,
        y1 = height - 1,
        frame = now;
      if (last) {
        // Only the box around changed pixels; unchanged ones see-through.
        x0 = width;
        y0 = height;
        x1 = -1;
        y1 = -1;
        for (let y = 0, i = 0; y < height; y++)
          for (let x = 0; x < width; x++, i++)
            if (now[i] !== last[i]) {
              if (x < x0) x0 = x;
              if (x > x1) x1 = x;
              if (y < y0) y0 = y;
              if (y > y1) y1 = y;
            }
        if (x1 < 0) x0 = y0 = x1 = y1 = 0;
        const w = x1 - x0 + 1,
          h = y1 - y0 + 1;
        frame = new Uint8Array(w * h);
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const i = (y + y0) * width + x + x0;
            frame[y * w + x] = now[i] === last[i] ? NONE : now[i];
          }
      }
      out.all([0x21, 0xf9, 4, (1 << 2) | 1, delay & 255, delay >> 8, NONE, 0]);
      out.byte(0x2c);
      out.word(x0);
      out.word(y0);
      out.word(x1 - x0 + 1);
      out.word(y1 - y0 + 1);
      out.byte(0);
      lzw(out, frame);
      last = now;
    },
    done() {
      out.byte(0x3b);
      return out.done();
    },
  };
}
