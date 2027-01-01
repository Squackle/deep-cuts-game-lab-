// Gentle synthesized sounds: soft plucks and a two-note bus bell. No files to download.
// Nothing plays and no audio context exists while sound is off.
let ctx = null, master = null, enabled = true;

function audio() {
  if (!enabled) return null;
  if (!ctx) {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.32;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

// One soft bell-like note: a sine with a quiet octave partial and a smooth decay.
function note(freq, at, length = 0.5, level = 0.18, partial = 0.22) {
  const c = audio(); if (!c) return;
  const t = c.currentTime + at, g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(level, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  g.connect(master);
  for (const [mult, amt] of [[1, 1], [2.01, partial], [3.98, partial * 0.25]]) {
    const o = c.createOscillator(), og = c.createGain();
    o.type = 'sine'; o.frequency.value = freq * mult; og.gain.value = amt;
    o.connect(og).connect(g); o.start(t); o.stop(t + length + 0.05);
  }
}

const CUES = {
  tap: () => note(660, 0, 0.16, 0.08, 0.1),
  open: () => { note(587, 0, 0.22, 0.08, 0.1); note(880, 0.06, 0.28, 0.07, 0.1); },
  close: () => { note(784, 0, 0.2, 0.07, 0.1); note(523, 0.05, 0.24, 0.06, 0.1); },
  toggle: () => note(988, 0, 0.2, 0.07, 0.12),
  // The stop-request bell: two quick rings, the second a touch lower.
  bell: () => { note(1319, 0, 0.7, 0.13, 0.3); note(1175, 0.16, 0.9, 0.12, 0.3); }
};

export const soundOn = () => enabled;
export function setSound(on) {
  enabled = !!on;
  if (!enabled && ctx) { ctx.close().catch(() => {}); ctx = null; master = null; }
}
export function play(name) { if (enabled) try { CUES[name]?.(); } catch { /* audio blocked */ } }
// Call from the first tap so iOS lets later sounds play.
export function unlock() { if (enabled) audio(); }
