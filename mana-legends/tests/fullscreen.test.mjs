import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canFullscreen, wireFullscreen } from '../autobattler/fullscreen.mjs';
import { ICONS } from '../autobattler/icons.mjs';

// icon() builds SVG nodes; a tiny stand-in is enough to read which icon was used.
const node = () => ({ attrs: {}, kids: [], setAttribute(k, v) { this.attrs[k] = v; }, append(...k) { this.kids.push(...k); } });
globalThis.document ??= { createElementNS: () => node() };

function fakeButton() {
  return { hidden: true, attrs: {}, handlers: [], kids: [], dataset: {}, setAttribute(k, v) { this.attrs[k] = v; },
    replaceChildren(...k) { this.kids = k; }, addEventListener(t, f) { this.handlers.push(f); },
    click(detail = 1) { this.handlers.forEach(f => f({ detail })); }, blur() { this.blurred = true; } };
}
function fakeDoc(buttons) {
  const listeners = {};
  const doc = { fullscreenEnabled: true, fullscreenElement: null,
    addEventListener(t, f) { (listeners[t] ||= []).push(f); },
    querySelectorAll: () => buttons,
    exitFullscreen() { doc.fullscreenElement = null; listeners.fullscreenchange.forEach(f => f()); return Promise.resolve(); } };
  doc.documentElement = { requestFullscreen() { doc.fullscreenElement = doc.documentElement; listeners.fullscreenchange.forEach(f => f()); return Promise.resolve(); } };
  return doc;
}

test('the HUD has a full screen button beside Settings, and the home bar makes one too', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="toggle-fullscreen" class="hud-button" data-fullscreen aria-label="Full screen" hidden><\/button>\s*<button type="button" id="open-settings"/);
  const app = readFileSync(new URL('../autobattler/app.mjs', import.meta.url), 'utf8');
  assert.match(app, /wireFullscreen\(\$\('#toggle-fullscreen'\)\)/);
  assert.match(app, /homeFullscreen\(\),\s*el\('button', \{ type: 'button', class: 'round-button', 'aria-label': 'Settings'/);
  assert.ok(ICONS.expand && ICONS.collapse);
});

test('no button where the page cannot go full screen (iPhone Safari, the Deep Cuts EDH frame)', () => {
  const doc = { documentElement: {}, addEventListener() {} };
  const b = fakeButton();
  assert.equal(canFullscreen(doc), false);
  assert.equal(wireFullscreen(b, doc), false);
  assert.equal(b.hidden, true);
  assert.equal(wireFullscreen(null, doc), false);
});

test('every full screen button follows the page in and out, and a tap drops focus', () => {
  const hud = fakeButton(), home = fakeButton();
  const doc = fakeDoc([hud, home]);
  assert.equal(wireFullscreen(hud, doc), true);
  assert.equal(wireFullscreen(home, doc), true);
  assert.equal(hud.hidden, false);
  assert.equal(hud.attrs['aria-label'], 'Full screen');
  hud.click();
  assert.equal(doc.fullscreenElement, doc.documentElement);
  assert.equal(home.attrs['aria-label'], 'Exit full screen');
  assert.equal(hud.blurred, true);
  home.click(0);
  assert.equal(doc.fullscreenElement, null);
  assert.equal(hud.attrs['aria-label'], 'Full screen');
  assert.equal(home.blurred, undefined, 'a keyboard press keeps focus');
});
