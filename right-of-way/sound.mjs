// Gentle sounds, made with Web Audio at play time (no audio files).
// Soft sine and triangle bells on a major pentatonic scale, slow attack,
// long fade, low volume and a little echo. Nothing is created until the first
// sound after a tap, and the audio clock sleeps again after a quiet moment, so
// muted or idle play costs nothing.

// Notes in Hz (C major pentatonic, a calm scale with no clashing steps).
const N = {
  G4: 392,
  A4: 440,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  G5: 783.99,
  A5: 880,
  C6: 1046.5,
};
const ticks = [N.C5, N.D5, N.E5, N.G5, N.A5];

// Each sound: notes as [frequency, start (s), length (s), loudness 0–1,
// optional frequency it lifts to], plus the shortest gap before the same
// sound may play again.
export const recipes = {
  // Placing a station or adding a stop: a short, soft wooden tap.
  place: { gap: 0.09, tone: "tap" },
  // A new line opens: two rising notes.
  open: {
    gap: 0.6,
    notes: [
      [N.E5, 0, 1.4, 0.9],
      [N.A5, 0.14, 1.8, 0.8],
    ],
  },
  // A line was changed and saved.
  update: { gap: 0.4, notes: [[N.G5, 0, 1.1, 0.6]] },
  // A development opens.
  built: {
    gap: 0.6,
    notes: [
      [N.G4, 0, 1.6, 0.7],
      [N.D5, 0.1, 1.6, 0.5],
    ],
  },
  // Construction starts: two low, soft notes.
  dig: {
    gap: 0.6,
    notes: [
      [N.G4, 0, 1.2, 0.55],
      [N.C5, 0.18, 1.3, 0.45],
    ],
  },
  // Track and stations finished: a calm three-note chime.
  ready: {
    gap: 0.8,
    notes: [
      [N.G5, 0, 1.6, 0.6],
      [N.E5, 0.18, 1.8, 0.5],
      [N.C6, 0.4, 2.2, 0.45],
    ],
  },
  // An employer starts looking for land: a soft "hmm?", a low note and a
  // higher one that lifts a little at the end, like a calm question.
  ask: {
    gap: 2,
    notes: [
      [N.D5, 0, 1.1, 0.5],
      [N.G5, 0.22, 1.7, 0.45, N.A5],
    ],
  },
  // A ride milestone, grant or finished challenge: a slow rising arpeggio.
  goal: {
    gap: 1.2,
    notes: [
      [N.C5, 0, 2, 0.7],
      [N.E5, 0.12, 2, 0.65],
      [N.G5, 0.24, 2.2, 0.6],
      [N.C6, 0.38, 2.6, 0.5],
    ],
  },
};

// Allows a sound only when its own gap has passed and too many are not
// already ringing. Times are in seconds.
export function limiter(max = 6) {
  const last = {};
  let ringing = [];
  return (name, gap, at, length) => {
    ringing = ringing.filter((end) => end > at);
    if (at - (last[name] ?? -Infinity) < gap || ringing.length >= max)
      return false;
    last[name] = at;
    ringing.push(at + length);
    return true;
  };
}

const storeKey = "right-of-way.sound";

export function createSound({
  storage = globalThis.localStorage,
  Context = globalThis.AudioContext || globalThis.webkitAudioContext,
  clock = () => performance.now() / 1000,
} = {}) {
  let muted = false;
  try {
    muted = storage?.getItem(storeKey) === "off";
  } catch {}
  let ctx = null,
    out = null,
    sleep = 0;
  const allow = limiter();
  const listeners = new Set();

  function wake() {
    if (!Context || muted) return null;
    if (!ctx) {
      try {
        ctx = new Context();
      } catch {
        return null;
      }
      // Master: quiet, warm (high tones rolled off) with a soft echo.
      const master = ctx.createGain();
      master.gain.value = 0.16;
      const warm = ctx.createBiquadFilter();
      warm.type = "lowpass";
      warm.frequency.value = 2600;
      const echo = ctx.createDelay(1);
      echo.delayTime.value = 0.23;
      const back = ctx.createGain();
      back.gain.value = 0.22;
      const dull = ctx.createBiquadFilter();
      dull.type = "lowpass";
      dull.frequency.value = 1400;
      out = ctx.createGain();
      out.connect(warm).connect(master).connect(ctx.destination);
      warm.connect(echo).connect(dull).connect(back).connect(echo);
      back.connect(master);
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    clearTimeout(sleep);
    // Let the clock sleep once the last sound and its echo have faded.
    sleep = setTimeout(() => ctx?.state === "running" && ctx.suspend(), 4000);
    sleep?.unref?.();
    return ctx;
  }

  function bell(at, f, length, level, to) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    g.connect(out);
    // A sine body with a quiet triangle an octave up for a soft shimmer.
    for (const [type, mult, amount] of [
      ["sine", 1, 1],
      ["triangle", 2, 0.12],
    ]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * mult;
      // A question's lift: hold the note, then glide up near its start.
      if (to) {
        o.frequency.setValueAtTime(f * mult, at + 0.12);
        o.frequency.exponentialRampToValueAtTime(to * mult, at + 0.42);
      }
      let src = o;
      if (amount < 1) {
        const a = ctx.createGain();
        a.gain.value = amount;
        src = o.connect(a);
      }
      src.connect(g);
      o.start(at);
      o.stop(at + length + 0.05);
    }
  }

  function tap(at) {
    const f = ticks[Math.floor(Math.random() * ticks.length)];
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.35, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
    g.connect(out);
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(f, at);
    o.frequency.exponentialRampToValueAtTime(f * 0.8, at + 0.15);
    o.connect(g);
    o.start(at);
    o.stop(at + 0.2);
  }

  function play(name) {
    const r = recipes[name];
    if (!r || muted || !Context) return false;
    const length = r.notes
      ? Math.max(...r.notes.map(([, t, l]) => t + l))
      : 0.2;
    if (!allow(name, r.gap, clock(), length)) return false;
    if (!wake()) return false;
    const at = ctx.currentTime + 0.03;
    if (r.tone === "tap") tap(at);
    else for (const [f, t, l, v, to] of r.notes) bell(at + t, f, l, v, to);
    return true;
  }

  function set(off) {
    muted = off;
    try {
      storage?.setItem(storeKey, off ? "off" : "on");
    } catch {}
    if (off && ctx?.state === "running") ctx.suspend();
    for (const f of listeners) f(muted);
  }

  return {
    play,
    get muted() {
      return muted;
    },
    toggle: () => set(!muted),
    set,
    onChange: (f) => listeners.add(f),
    // Browsers only start audio after a tap; prime it on the first one.
    prime: () => !muted && wake(),
  };
}
