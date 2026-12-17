import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bindFullscreen, canFullscreen } from '../fullscreen.js';

const button = () => ({ hidden: true, attrs: {}, handlers: [], setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, f) { this.handlers.push(f); }, click(detail = 1) { this.handlers.forEach(f => f({ detail })); }, blur() { this.blurred = true; } });

test('full screen button sits in the top buttons and loads outside the hashed bundle', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<div class="topbtns">[\s\S]*id="btn-fullscreen" class="ibtn" aria-label="Full screen" hidden[\s\S]*id="btn-menu"/);
  assert.match(html, /<script type="module" src="\.\/fullscreen\.js"><\/script>/);
});

test('hidden where the browser cannot go full screen (iPhone Safari)', () => {
  const doc = { documentElement: {}, addEventListener() {} };
  const b = button();
  assert.equal(canFullscreen(doc), false);
  assert.equal(bindFullscreen([b], doc), false);
  assert.equal(b.hidden, true);
});

test('toggles full screen and drops focus after a tap so Space still ends the turn', () => {
  const on = {}, listeners = [];
  const doc = { documentElement: { requestFullscreen() { doc.fullscreenElement = on; listeners.forEach(f => f()); } }, fullscreenEnabled: true, fullscreenElement: null,
    exitFullscreen() { doc.fullscreenElement = null; listeners.forEach(f => f()); }, addEventListener(t, f) { if (t === 'fullscreenchange') listeners.push(f); } };
  const b = button();
  assert.equal(bindFullscreen([b], doc), true);
  assert.equal(b.hidden, false);
  b.click();
  assert.equal(doc.fullscreenElement, on);
  assert.equal(b.attrs['aria-label'], 'Exit full screen');
  assert.equal(b.blurred, true);
  b.click(0);
  assert.equal(doc.fullscreenElement, null);
  assert.equal(b.attrs['aria-label'], 'Full screen');
});
