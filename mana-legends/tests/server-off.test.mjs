import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fetchLeaderboard, fetchOpponent, postSnapshot, saveDisplayName, sendBalance, serverOff, submitResult } from '../autobattler/remote.mjs';

const ID = '77777777-7777-4777-8777-777777777777';
const page = content => ({ querySelector: q => q === 'meta[name="mana-legends-server"]' ? { getAttribute: () => content } : null });

test('serverOff reads the host page meta tag', () => {
  assert.equal(serverOff(page('off')), true);
  assert.equal(serverOff(page('on')), false);
  assert.equal(serverOff({ querySelector: () => null }), false);
  assert.equal(serverOff(undefined), false);
});

test('with the server off, no call reaches the network', async () => {
  const saved = { document: globalThis.document, fetch: globalThis.fetch };
  let calls = 0;
  globalThis.document = page('off');
  globalThis.fetch = async () => { calls++; return { ok: true, json: async () => ({}) }; };
  try {
    assert.equal(await postSnapshot([], 'run', ID), null);
    assert.equal(await fetchOpponent(2, 3, 'run', ID), null);
    assert.equal(await submitResult('m', ID), null);
    assert.equal(await fetchLeaderboard(ID), null);
    assert.equal(await saveDisplayName('Ann', ID), null);
    sendBalance({ a: 1 });
    sendBalance({ a: 1 }, { beacon: true });
    await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(calls, 0);
  } finally {
    globalThis.document = saved.document;
    globalThis.fetch = saved.fetch;
  }
});

test('the Lab page keeps its server on', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /mana-legends-server/);
});
