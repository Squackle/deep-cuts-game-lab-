// Gentle sounds made on the fly (no files): soft marimba-like plucks.
let ctx = null, on = true, master = null;
export function setSound(v) { on = !!v; }
export const soundOn = () => on;
function ac() {
  if (!on) return null;
  try {
    if (!ctx) { const A = globalThis.AudioContext || globalThis.webkitAudioContext; if (!A) return null; ctx = new A(); master = ctx.createGain(); master.gain.value = 0.22; master.connect(ctx.destination); }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  } catch { return null; }
}
function tone(freq, t = 0, dur = 0.35, vol = 0.5, type = "sine") {
  const c = ac(); if (!c) return;
  const at = c.currentTime + t, o = c.createOscillator(), g = c.createGain(), o2 = c.createOscillator(), g2 = c.createGain();
  o.type = type; o.frequency.value = freq; o2.type = "sine"; o2.frequency.value = freq * 4; // bright overtone that fades fast
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
  g2.gain.setValueAtTime(vol * 0.18, at); g2.gain.exponentialRampToValueAtTime(0.0005, at + dur * 0.3);
  o.connect(g).connect(master); o2.connect(g2).connect(master);
  o.start(at); o2.start(at); o.stop(at + dur + 0.05); o2.stop(at + dur + 0.05);
}
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]; // major pentatonic
const note = (i, root = 392) => root * Math.pow(2, SCALE[Math.min(SCALE.length - 1, i)] / 12);
export const sfx = {
  stop(i) { tone(note(i % SCALE.length), 0, 0.3, 0.45); },
  done() { [0, 2, 4].forEach((k, j) => tone(note(k, 330), j * 0.07, 0.6, 0.35)); },
  bus(up) { tone(up ? 660 : 494, 0, 0.16, 0.3, "triangle"); },
  gain() { tone(note(5, 330), 0, 0.5, 0.25); tone(note(7, 330), 0.09, 0.6, 0.22); },
  remove() { tone(262, 0, 0.25, 0.3, "triangle"); },
  finish(stars) { for (let k = 0; k <= stars + 1; k++) tone(note(k * 2, 294), k * 0.12, 0.9, 0.3); },
  tap() { tone(880, 0, 0.08, 0.12, "triangle"); }
};
export function unlock() { ac(); }
