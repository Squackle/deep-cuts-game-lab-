// Gentle sounds, made with Web Audio at play time (no audio files). Each kind
// of moment has its own voice so they are easy to tell apart: bells for lines,
// wood for buildings, a vibraphone for employers, a coin for land, a low hum
// for warnings, and a soft, far-off jackhammer while anything is under
// construction.
// Soft sine and triangle bells on a major pentatonic scale, slow attack,
// long fade, low volume and a little echo. Nothing is created until the first
// sound after a tap, and the audio clock sleeps again after a quiet moment, so
// muted or idle play costs nothing.

// Notes in Hz (C major pentatonic, a calm scale with no clashing steps).
const N = {
  E4: 329.63,
  G4: 392,
  B4: 493.88,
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
  // A line was changed and saved: two quick soft taps.
  update: { gap: 0.4, tone: "taps" },
  // A development opens: a warm wooden (marimba) chord.
  built: { gap: 0.6, tone: "wood" },
  // Land or an old rail corridor bought: a small, light coin.
  coin: { gap: 0.4, tone: "coin" },
  // Something needs a look (no cash, a packed or worn line): a low, soft
  // falling hum, never a buzzer.
  warn: {
    gap: 1.5,
    notes: [
      [N.A4, 0, 1.2, 0.35],
      [N.E4, 0.2, 1.6, 0.3],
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
  // An employer starts looking for land: a vibraphone "ding-dong", like a
  // visitor at the door, with the slow shimmer of a vibraphone's motor.
  ask: {
    gap: 2,
    vibe: true,
    notes: [
      [N.E5, 0, 1.8, 0.45],
      [N.C5, 0.32, 2.4, 0.42],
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

  function bell(at, f, length, level, to, vibe) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    if (vibe) {
      // Vibraphone motor: the loudness swells about five times a second.
      const trem = ctx.createGain(),
        lfo = ctx.createOscillator(),
        depth = ctx.createGain();
      trem.gain.value = 0.75;
      depth.gain.value = 0.25;
      lfo.frequency.value = 5.2;
      lfo.connect(depth).connect(trem.gain);
      g.connect(trem).connect(out);
      lfo.start(at);
      lfo.stop(at + length + 0.05);
    } else g.connect(out);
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

  // A short struck note: quick attack, fast fade (wood, coin).
  function strike(at, f, length, level, type = "sine") {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    g.connect(out);
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.connect(g);
    o.start(at);
    o.stop(at + length + 0.05);
  }
  const tones = {
    tap,
    taps: (at) => (tap(at), tap(at + 0.09)),
    // Marimba: a soft triangle with a sine body, a rolled G major chord.
    wood: (at) =>
      [N.G4, N.B4, N.D5].forEach((f, i) => {
        strike(at + i * 0.05, f, 0.9, 0.45, "triangle");
        strike(at + i * 0.05, f, 0.6, 0.3);
      }),
    // A small coin: two light, quick high notes.
    coin: (at) => (strike(at, N.A5, 0.35, 0.22), strike(at + 0.07, N.E5 * 2, 0.5, 0.18)),
  };

  function play(name) {
    const r = recipes[name];
    if (!r || muted || !Context) return false;
    const length = r.notes
      ? Math.max(...r.notes.map(([, t, l]) => t + l))
      : 1;
    if (!allow(name, r.gap, clock(), length)) return false;
    if (!wake()) return false;
    const at = ctx.currentTime + 0.03;
    if (r.tone) tones[r.tone](at);
    else for (const [f, t, l, v, to] of r.notes) bell(at + t, f, l, v, to, r.vibe);
    return true;
  }

  // Construction: while anything is being built and time runs, a soft
  // jackhammer far off: bursts of 1–2 s of quick, muffled knocks, then a
  // few quiet seconds. Filtered noise, well below the other sounds.
  let drilling = false,
    drillTimer = 0,
    grit = null;
  function burst() {
    if (!drilling || muted || !wake() || !ctx.createBufferSource) return;
    if (!grit) {
      grit = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.05), ctx.sampleRate);
      const d = grit.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const at = ctx.currentTime + 0.05,
      length = 1 + Math.random() * 1.2,
      rate = 15 + Math.random() * 4,
      band = ctx.createBiquadFilter(),
      env = ctx.createGain();
    band.type = "bandpass";
    band.frequency.value = 650 + Math.random() * 250;
    band.Q.value = 1.2;
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(0.3, at + 0.3);
    env.gain.setValueAtTime(0.3, at + length - 0.35);
    env.gain.linearRampToValueAtTime(0, at + length);
    band.connect(env).connect(out);
    for (let t = 0; t < length; t += 1 / rate) {
      const src = ctx.createBufferSource(),
        g = ctx.createGain();
      src.buffer = grit;
      g.gain.setValueAtTime(0.8, at + t);
      g.gain.exponentialRampToValueAtTime(0.001, at + t + 0.03);
      src.connect(g).connect(band);
      src.start(at + t);
      src.stop(at + t + 0.05);
    }
    drillTimer = setTimeout(burst, (length + 3 + Math.random() * 5) * 1000);
    drillTimer?.unref?.();
  }
  function drill(on) {
    on = !!on;
    if (on === drilling) return;
    drilling = on;
    clearTimeout(drillTimer);
    if (on) drillTimer = setTimeout(burst, 900);
    drillTimer?.unref?.();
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
    // On while anything is under construction and time runs.
    drill,
    get drilling() {
      return drilling;
    },
    set,
    onChange: (f) => listeners.add(f),
    // Browsers only start audio after a tap; prime it on the first one.
    prime: () => !muted && wake(),
  };
}
