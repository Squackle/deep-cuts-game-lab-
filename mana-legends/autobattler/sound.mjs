// Sound for Mana Legends: short synthesized effects and small procedural music
// loops, all made in the browser with Web Audio (no audio files). Music and
// effects have separate volumes. Nothing plays until the player turns sound on.
const cues = {
  buy: { notes: [523, 784], wave: 'triangle', len: .14, level: .05 },
  sell: { notes: [392, 262], wave: 'triangle', len: .16, level: .05 },
  reroll: { notes: [440, 554, 659], wave: 'square', len: .08, level: .025 },
  pickup: { notes: [698], wave: 'sine', len: .08, level: .05 },
  drop: { notes: [494, 659], wave: 'sine', len: .1, level: .05 },
  merge: { notes: [523, 659, 784, 1047], wave: 'triangle', len: .22, level: .06, gap: .07 },
  upgrade: { notes: [659, 831, 988, 1319, 1568], wave: 'triangle', len: .32, level: .06, gap: .06 },
  attack: { noise: .07, notes: [180], wave: 'sawtooth', len: .07, level: .03 },
  shot: { notes: [880, 660], wave: 'sine', len: .09, level: .025, gap: .03 },
  ability: { notes: [880, 1174], wave: 'sine', len: .16, level: .04 },
  spell: { notes: [392, 523, 659, 784, 1047], wave: 'sawtooth', len: .3, level: .035, gap: .04 },
  death: { notes: [196, 147, 110], wave: 'triangle', len: .18, level: .045 },
  heal: { notes: [523, 659, 880], wave: 'sine', len: .2, level: .035 },
  shield: { notes: [740, 988], wave: 'sine', len: .2, level: .03 },
  victory: { notes: [392, 494, 587, 784, 988], wave: 'triangle', len: .45, level: .06, gap: .12 },
  defeat: { notes: [330, 262, 196, 147], wave: 'triangle', len: .45, level: .05, gap: .16 },
  click: { notes: [880], wave: 'sine', len: .04, level: .03 },
  'defeat-hit': { noise: .12, notes: [220, 147, 98], wave: 'sawtooth', len: .22, level: .05, gap: .05 },
  mana: { notes: [1175, 1568], wave: 'sine', len: .07, level: .022, gap: .03 },
  round: { notes: [262, 392, 523], wave: 'square', len: .12, level: .025, gap: .09 },
  reward: { notes: [784, 988, 1175, 1568], wave: 'triangle', len: .25, level: .05, gap: .08 },
};

// Music: a bass note, a pad chord and an arpeggio per bar, in each track's own
// key, tempo and mood. Original patterns, written for this game.
const TRACKS = {
  menu: { bpm: 84, root: 50, scale: [0, 2, 4, 7, 9], chords: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [4, 7, 11]], arp: [0, 2, 1, 2], wave: 'triangle', pad: .018, lead: .016 },
  dominaria: { bpm: 96, root: 55, scale: [0, 2, 4, 5, 7, 9, 11], chords: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]], arp: [0, 1, 2, 1, 0, 2], wave: 'triangle', pad: .016, lead: .016 },
  innistrad: { bpm: 80, root: 50, scale: [0, 2, 3, 5, 7, 8, 10], chords: [[0, 3, 7], [8, 12, 15], [5, 8, 12], [7, 10, 14]], arp: [0, 2, 1, 2, 0, 1], wave: 'sine', pad: .02, lead: .016 },
  zendikar: { bpm: 104, root: 52, scale: [0, 2, 4, 7, 9], chords: [[0, 4, 7], [2, 5, 9], [9, 12, 16], [7, 11, 14]], arp: [0, 1, 2, 3, 2, 1], wave: 'triangle', pad: .016, lead: .016 },
  boss: { bpm: 120, root: 45, scale: [0, 1, 3, 5, 7, 8, 10], chords: [[0, 3, 7], [1, 5, 8], [0, 3, 7], [10, 13, 17]], arp: [0, 1, 2, 1, 0, 2, 1, 2], wave: 'sawtooth', pad: .014, lead: .012 },
};
const hz = midi => 440 * 2 ** ((midi - 69) / 12);

export function makeSound() {
  let context = null;
  let enabled = false;
  let sfxVolume = .7;
  let musicVolume = .5;
  let sfxBus = null, musicBus = null;
  let track = null, nextBar = 0, bar = 0, timer = 0;
  let wanted = null;
  function init() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return null;
    if (!context) {
      context = new Audio();
      sfxBus = context.createGain();
      musicBus = context.createGain();
      sfxBus.gain.value = sfxVolume;
      musicBus.gain.value = musicVolume;
      sfxBus.connect(context.destination);
      musicBus.connect(context.destination);
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
    return context;
  }
  function tone(bus, freq, at, duration, level, wave = 'sine', attack = .015) {
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, at);
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(.0001, level), at + attack);
    gain.gain.exponentialRampToValueAtTime(.0001, at + duration);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(at);
    osc.stop(at + duration + .05);
  }
  function noise(at, duration, level) {
    const length = Math.max(1, Math.floor(context.sampleRate * duration));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    const gain = context.createGain();
    const filter = context.createBiquadFilter();
    filter.type = 'highpass'; filter.frequency.value = 1200;
    source.buffer = buffer;
    gain.gain.value = level;
    source.connect(filter); filter.connect(gain); gain.connect(sfxBus);
    source.start(at);
  }
  // Schedules a bar or two ahead so the loop never stutters.
  function schedule() {
    if (!track || !context || context.state !== 'running') return;
    const def = TRACKS[track];
    const beat = 60 / def.bpm;
    while (nextBar < context.currentTime + 1.2) {
      const chord = def.chords[bar % def.chords.length];
      const at = Math.max(nextBar, context.currentTime + .05);
      tone(musicBus, hz(def.root - 12 + chord[0]), at, beat * 3.6, def.pad * 1.6, 'sine', .05);
      for (const step of chord) tone(musicBus, hz(def.root + step), at, beat * 3.8, def.pad, def.wave === 'sawtooth' ? 'triangle' : 'sine', .25);
      def.arp.forEach((index, i) => {
        const step = chord[index % chord.length] + (index >= chord.length ? 12 : 0);
        tone(musicBus, hz(def.root + 12 + step), at + i * beat * 4 / def.arp.length, beat * .7, def.lead, def.wave, .01);
      });
      nextBar = at + beat * 4;
      bar += 1;
    }
  }
  function startTrack(name) {
    if (track === name) return;
    track = name;
    bar = 0;
    clearInterval(timer);
    timer = 0;
    if (!name || !enabled || !init()) return;
    nextBar = context.currentTime + .1;
    schedule();
    timer = setInterval(schedule, 400);
  }
  return {
    setEnabled(value) {
      enabled = value === true;
      if (enabled) { init(); const name = wanted; track = null; startTrack(name); }
      else { clearInterval(timer); timer = 0; track = null; if (context) context.suspend?.().catch(() => {}); }
    },
    setVolume(value) {
      sfxVolume = Math.min(1, Math.max(0, Number(value) || 0));
      if (sfxBus) sfxBus.gain.value = sfxVolume;
    },
    setMusicVolume(value) {
      musicVolume = Math.min(1, Math.max(0, Number(value) || 0));
      if (musicBus) musicBus.gain.value = musicVolume;
    },
    music(name) {
      wanted = TRACKS[name] ? name : null;
      if (enabled) startTrack(wanted);
    },
    get track() { return track; },
    unlock() { if (enabled) { init(); if (wanted && !timer) { const name = wanted; track = null; startTrack(name); } } },
    play(key) {
      const cue = cues[key];
      if (!enabled || !cue || !init() || context.state !== 'running') return;
      const at = context.currentTime + .02;
      if (cue.noise) noise(at, cue.noise, .05);
      cue.notes.forEach((freq, index) => tone(sfxBus, freq, at + index * (cue.gap ?? .05), cue.len, cue.level, cue.wave));
    },
  };
}

export const MUSIC_TRACKS = Object.keys(TRACKS);
