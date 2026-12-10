// Short synthesized cues. Nothing plays until Settings turns sound on.
const cues = {
  buy: [523, 784],
  sell: [311, 196],
  reroll: [440, 554, 659],
  pickup: [698],
  drop: [494, 659],
  merge: [523, 659, 880],
  attack: [156, 98],
  steel: [145, 75],
  ability: [880, 1174],
  death: [130, 82],
  heal: [456, 570, 750],
  victory: [392, 494, 587, 784],
  defeat: [330, 261, 196],
};
const note = frequency => frequency;

export function makeSound() {
  let context = null;
  let enabled = false;
  let volume = 0.7;
  function init() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return null;
    context ||= new Audio();
    if (context.state === 'suspended') context.resume().catch(() => {});
    return context;
  }
  function tone(freq, at, duration, level) {
    if (!context || context.state !== 'running') return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.frequency.setValueAtTime(note(freq), at);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, level * volume), at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(at);
    osc.stop(at + duration + 0.03);
  }
  return {
    setEnabled(value) {
      enabled = value === true;
      if (enabled) init();
      else if (context) context.suspend?.().catch(() => {});
    },
    setVolume(value) {
      volume = Math.min(1, Math.max(0, Number(value) || 0));
    },
    unlock() { init(); },
    play(key) {
      if (!enabled || !init() || !cues[key]) return;
      const at = context.currentTime + 0.02;
      cues[key].forEach((freq, index) => tone(freq, at + index * 0.05, key === 'victory' ? 0.4 : 0.18, 0.04));
    },
  };
}
