import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VERSION } from '../engine.mjs';

const html = readFileSync(new URL('../../archemancy/index.html', import.meta.url), 'utf8');
const title = html.slice(html.indexOf('id="titleScreen"'), html.indexOf('id="branchDialog"'));

test('the title screen is already in its illustrated layout before JavaScript runs', () => {
  assert.match(title, /id="titleScreen" class="title-screen illustrated-title first-steps"/);
  assert.match(title, /class="field-orders"/);
  assert.match(title, /id="field-orders-title">The Hollow Road</);
  assert.match(title, /class="field-conditions">Normal · Summer</);
  assert.match(title, /id="campaignMapButton"/);
  assert.match(title, /class="icon-tile legend-tile"/);
  assert.match(title, /id="battlefieldDialog"/);
  assert.ok(title.indexOf('id="battlefieldDialog"') > title.indexOf('id="titleScreen"'));
  assert.doesNotMatch(title.slice(0, title.indexOf('id="battlefieldDialog"')), /class="title-maps"/);
  for (const id of ['playDaily', 'playEndless', 'openPerks', 'openTrials', 'openCodex', 'resetGameProgress']) {
    assert.match(title, new RegExp('id="' + id + '"[^>]*hidden'));
  }
  // The pre-painted label must match the engine version so a release bump never shows a stale number.
  const label = 'Beta ' + String(VERSION).replace(/^0\.1\.0-beta\./, '');
  assert.ok(title.includes('id="titleVersion">' + label + '<'), 'title version label should read ' + label);
});
