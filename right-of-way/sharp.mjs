// Drawing sharpness. The map draws up to 2 pixels per screen point; a phone whose
// frames run slow while the map moves steps down to 1.5, then 1, and remembers it.
// ?sharp=1 (or 1.5, 2) fixes the level, for testing.
const KEY = "right-of-way.sharp";
const CAPS = [2, 1.5, 1];
const SLOW = 24; // median ms between frames, below about 42 FPS
const SMOOTH = 17.5; // every display frame drawn at 60 Hz or better
export function sharpness(onChange) {
  const top = () => Math.max(1, Math.min(2, globalThis.devicePixelRatio || 1));
  const fixed = +new URLSearchParams(location.search).get("sharp");
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {}
  const pick = (r) =>
    Math.max(
      0,
      CAPS.findIndex((v) => v <= r),
    );
  let level = fixed ? pick(fixed) : saved.r ? pick(saved.r) : 0;
  const ratio = () => Math.min(CAPS[level], top());
  // Frame gaps are sampled only while something on the map moves.
  let busyUntil = 0,
    sampling = false,
    last = 0,
    gaps = [],
    wait = performance.now() + 3000, // let the first tiles finish
    raised = false,
    dropped = false,
    held = !!saved.held;
  function sample(t) {
    if (t > busyUntil) {
      sampling = false;
      last = 0;
      return;
    }
    if (last && t > wait) gaps.push(t - last);
    last = t;
    if (gaps.length >= 45) judge(t);
    requestAnimationFrame(sample);
  }
  function judge(t) {
    gaps.sort((a, b) => a - b);
    const now = ratio(),
      median = gaps[gaps.length >> 1],
      p90 = gaps[Math.floor(gaps.length * 0.9)],
      enough = gaps.length >= 120;
    const lower = CAPS.findIndex((v) => v < now),
      higher = level > 0 && CAPS[level - 1] <= top() ? level - 1 : -1;
    if (median > SLOW && lower >= 0) {
      level = lower;
      // Too slow again after trying sharper: stay at this level from now on.
      if (raised) held = true;
      dropped = true;
    } else if (
      enough &&
      median < SMOOTH &&
      p90 < 20 &&
      higher >= 0 &&
      !held &&
      !raised &&
      !dropped
    ) {
      // Smooth at a level saved on a busier day: try one step sharper, once.
      level = higher;
      raised = true;
    } else {
      if (enough || median > SLOW) gaps = [];
      return;
    }
    gaps = [];
    last = 0;
    wait = t + 1500;
    try {
      localStorage.setItem(KEY, JSON.stringify({ r: CAPS[level], held }));
    } catch {}
    onChange(ratio());
  }
  return {
    get ratio() {
      return ratio();
    },
    // Called whenever the map repaints because something moved.
    busy() {
      if (fixed) return;
      busyUntil = performance.now() + 300;
      if (!sampling) {
        sampling = true;
        requestAnimationFrame(sample);
      }
    },
  };
}
