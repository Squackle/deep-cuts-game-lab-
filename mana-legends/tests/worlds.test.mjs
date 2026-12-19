import assert from 'node:assert/strict';
import test from 'node:test';
import { PLANES } from '../autobattler/planes.mjs';
import { makeSound } from '../autobattler/sound.mjs';

test('changing planes and suspending a tab disconnect every scheduled music voice', () => {
  const prev = globalThis.window;
  let active = 0;
  function node() {
    const param = { setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} };
    return {
      gain: param, frequency: param, connect() {}, disconnect() {},
      start() { active++; }, stop() { if (!arguments.length || this.loop) active--; },
    };
  }
  class AudioContext {
    currentTime = 0;
    state = 'running';
    createOscillator = node;
    createGain = node;
    createBufferSource = node;
    createBiquadFilter = node;
    createBuffer() { return { getChannelData: () => new Float32Array(32) }; }
    async suspend() { this.state = 'suspended'; }
  }
  globalThis.window = { AudioContext };
  const sound = makeSound();
  try {
    sound.setEnabled(true);
    for (const { id } of PLANES) {
      sound.music(id);
      assert.equal(sound.track, id);
      assert.ok(active > 0 && active <= 13);
    }
    sound.music(null);
    assert.equal(active, 0);
    sound.play('click');
    assert.equal(active, 1);
    sound.setEnabled(false);
    assert.equal(active, 0);
  } finally {
    sound.setEnabled(false);
    if (prev === undefined) delete globalThis.window;
    else globalThis.window = prev;
  }
});
