// Save the network as a picture (PNG) or a short moving clip (GIF), framed on
// every line, with a strip along the bottom for the name and key numbers.
import { track } from "./lines.mjs";
import { gif, histogram, palette } from "./gif.mjs";

const RATIO = 2, // pixels per point in the saved files
  STRIP = 40; // points of bottom strip

// The area to show: every line's track and any work under way, padded.
export function frameOf(s) {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  const take = (p) => {
    box[0] = Math.min(box[0], p[0]);
    box[1] = Math.min(box[1], p[1]);
    box[2] = Math.max(box[2], p[0]);
    box[3] = Math.max(box[3], p[1]);
  };
  for (const l of s.lines || []) for (const p of track(l)) take(p);
  for (const w of s.works || []) for (const leg of w.legs || []) leg.forEach(take);
  if (!Number.isFinite(box[0])) return null;
  // At least 3 km across, plus a margin so end stations and labels fit.
  const cx = (box[0] + box[2]) / 2,
    cy = (box[1] + box[3]) / 2,
    half = (v) => Math.max(1500, v / 2) * 1.12 + 300;
  const hw = half(box[2] - box[0]),
    hh = half(box[3] - box[1]);
  return [cx - hw, cy - hh, cx + hw, cy + hh];
}

// Map size in points for a box: the long side `long`, between 4:5 tall and
// 16:9 wide.
export function sizeFor(box, long) {
  const a = Math.min(16 / 9, Math.max(4 / 5, (box[2] - box[0]) / (box[3] - box[1])));
  return a >= 1
    ? [long, Math.round(long / a)]
    : [Math.round(long * a), long];
}

// The orange badge from the page header.
function badge(c, x, y, size) {
  const k = size / 40;
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  c.fillStyle = "#ff693d";
  c.beginPath();
  if (c.roundRect) c.roundRect(0, 0, 40, 40, 10);
  else c.rect(0, 0, 40, 40);
  c.fill();
  c.strokeStyle = "white";
  c.lineWidth = 5;
  c.stroke(new Path2D("M9 36V22Q9 18 13 15L26 4M20 36V27Q20 24 23 21L36 10"));
  c.beginPath();
  c.arc(20, 29, 5, 0, Math.PI * 2);
  c.fillStyle = "#ff693d";
  c.fill();
  c.lineWidth = 3;
  c.stroke();
  c.restore();
}

const n = (v) => Math.round(v).toLocaleString("en-US");
// The numbers on the strip, short enough for a small clip.
export function caption(st, narrow) {
  const parts = [
    n(st.rides) + " rides/day",
    st.lines + (st.lines === 1 ? " line" : " lines"),
  ];
  if (!narrow) parts.push(st.stops + " stops", st.km.toFixed(1) + " km");
  return parts.join(" · ");
}

function strip(c, W, H, st) {
  c.fillStyle = "#132d38";
  c.fillRect(0, H, W, STRIP);
  badge(c, 10, H + 8, 24);
  c.textBaseline = "middle";
  c.fillStyle = "white";
  c.font = "bold 14px system-ui, sans-serif";
  c.textAlign = "left";
  c.fillText("Right of Way", 42, H + STRIP / 2);
  c.font = "12px system-ui, sans-serif";
  c.fillStyle = "#cfe3ea";
  c.textAlign = "right";
  c.fillText(caption(st, W < 420), W - 12, H + STRIP / 2);
  c.textBaseline = "alphabetic";
}

function sheet(W, H) {
  const canvas = document.createElement("canvas");
  canvas.width = W * RATIO;
  canvas.height = (H + STRIP) * RATIO;
  const c = canvas.getContext("2d", { willReadFrequently: false });
  return { canvas, c };
}

// Vehicles and works on top of the map, kept inside the map area.
function traffic(c, move, W, H, cam, time, t = 0) {
  c.save();
  c.setTransform(RATIO, 0, 0, RATIO, 0, 0);
  c.beginPath();
  c.rect(0, 0, W, H);
  c.clip();
  move.snapshot(c, W, H, RATIO, cam, time, t);
  c.restore();
  c.setTransform(RATIO, 0, 0, RATIO, 0, 0);
}

// A still picture, as a PNG blob.
export async function still(map, move, s, st, long = 800) {
  const box = frameOf(s);
  if (!box) return null;
  const [W, H] = sizeFor(box, long),
    { canvas, c } = sheet(W, H);
  const cam = map.snapshot(c, W, H, box);
  traffic(c, move, W, H, cam, move.clock());
  strip(c, W, H, st);
  return new Promise((done) => canvas.toBlob(done, "image/png"));
}

const pause = () => new Promise((r) => setTimeout(r, 0));

// A short looping clip of the trains running, as a GIF blob. `progress`
// hears 0..1 as frames are written.
export async function clip(map, move, s, st, progress = () => {}, opts = {}) {
  const { long = 320, frames = 36, delay = 8, pace = 3 } = opts,
    box = frameOf(s);
  if (!box) return null;
  const [W, H] = sizeFor(box, long),
    base = sheet(W, H),
    cam = map.snapshot(base.c, W, H, box);
  strip(base.c, W, H, st);
  const { canvas, c } = sheet(W, H),
    px = canvas.width,
    py = canvas.height,
    start = move.clock(),
    step = (pace * delay) / 100;
  const draw = (i) => {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(base.canvas, 0, 0);
    traffic(c, move, W, H, cam, start + i * step, i * delay * 10);
    return c.getImageData(0, 0, px, py).data;
  };
  // One palette for the clip: the map plus trains part way through.
  const colors = palette(
    histogram([draw(0), draw(Math.floor(frames / 2))], 2),
  );
  const out = gif(px, py, colors, delay);
  for (let i = 0; i < frames; i++) {
    out.add(draw(i));
    progress((i + 1) / frames);
    await pause();
  }
  return new Blob([out.done()], { type: "image/gif" });
}

// Hand a file to the phone's share sheet, or download it.
export async function deliver(blob, name, title = "Right of Way") {
  const file = new File([blob], name, { type: blob.type });
  if (
    matchMedia("(pointer: coarse)").matches &&
    navigator.canShare?.({ files: [file] })
  )
    try {
      await navigator.share({ files: [file], title });
      return "shared";
    } catch (e) {
      if (e?.name === "AbortError") return "cancelled";
      // The share sheet wants a fresh tap once a clip took a while to make.
      if (e?.name === "NotAllowedError") return "tap";
    }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return "saved";
}
