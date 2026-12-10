// Short synthesized cues. Nothing plays until Settings turns sound on.
const cues = {
  steel: [145, 75],
  heal: [456, 570, 750],
  victory: [392, 494, 587, 784],
  defeat: [330, 261, 196],
};
const note = frequency => frequency;

export function makeSound() {
  let context = null;
  let enabled = false;
  function init() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return null;
    context ||= new Audio();
    if (context.state === 'suspended') context.resume().catch(() => {});
    return context;
  }
  function tone(freq, at, duration, volume) {
    if (!context || context.state !== 'running') return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.frequency.setValueAtTime(note(freq), at);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(at);
    osc.stop(at + duration + 0.03);
  }
  return {
    setEnabled(value) {
      enabled = value === true;
      if (!enabled && context) context.suspend?.().catch(() => {});
    },
    unlock() {
      if (enabled) init();
    },
    play(key) {
      if (!enabled || !init() || !cues[key]) return;
      const at = context.currentTime + 0.02;
      cues[key].forEach((freq, index) => tone(freq, at + index * 0.05, key === 'victory' ? 0.4 : 0.18, 0.04));
    },
  };
}
