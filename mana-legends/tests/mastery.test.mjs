import assert from 'node:assert/strict';
import test from 'node:test';
import { buy, chooseCommander, fight, freshRun } from '../autobattler/economy.mjs';
import { UNITS, cardById } from '../autobattler/roster.mjs';
import { equip, freshProfile, migrateProfile, noteFight, noteRun, openProfile, pullGate, titleName, validProfile, writeProfile } from '../autobattler/profile.mjs';
import { creatureMedal, creatureRecord } from '../autobattler/mastery.mjs';

const id = 'goblin-guide';
const recruit = (number, star = 1) => ({ instanceId: 'u' + number, cardId: id, star });
function setup() {
  const run = freshRun(31);
  run.commander = 'edgar-markov';
  run.bench = [recruit(1), recruit(2), recruit(3, 2), recruit(4, 2)];
  run.nextId = 5;
  run.shop[0] = { cardId: id, sold: false };
  return run;
}
function score() {
  return {
    ...setup(),
    lastResult: {
      winner: 'A',
      opening: [
        { ...recruit(1), side: 'A' }, { ...recruit(2), side: 'A' },
        { ...recruit(1), side: 'B' }, { ...recruit(3), side: 'A', cardId: 'token-vampire', token: true },
      ],
      events: [
        { kind: 'damage', side: 'B', sourceId: 'u2', targetId: 'u1', amount: 42 },
        { kind: 'death', side: 'B', targetId: 'u1' },
        { kind: 'damage', side: 'A', sourceId: 'u1', targetId: 'u1', amount: 15 },
        { kind: 'heal', side: 'A', sourceId: 'u1', hps: { u1: 17 }, amount: 6 },
        { kind: 'damage', side: 'B', sourceId: 'u3', targetId: 'u1', amount: 32 },
        { kind: 'spawn', side: 'A', unit: { instanceId: 'u1-p', cardId: id, token: false } },
        { kind: 'damage', side: 'B', sourceId: 'u1-p', targetId: 'u1', amount: 9 },
      ],
    },
  };
}
test('one battle per fielded card combines copies and revivals, excluding opponents and tokens', () => {
  const old = freshProfile();
  const run = score();
  const first = noteFight(old, run, 1).profile;
  assert.deepEqual(creatureRecord(first, id), { battles: 1, victories: 1, kills: 1, damage: 51, healing: 6, merges: 0, bestDamage: 51, bestHealing: 6, bestKills: 1 });
  assert.equal(creatureRecord(old, id).battles, 0);
  assert.equal(creatureRecord(first, 'llanowar-elves').battles, 0);
  assert.equal(noteFight(first, run, 2).profile, first);
  run.round++;
  run.lastResult.winner = 'B';
  const next = noteFight(first, run, 3).profile;
  const record = creatureRecord(next, id);
  assert.equal(record.battles, 2);
  assert.equal(record.victories, 1);
  assert.equal(record.damage, 102);
  assert.equal(record.bestDamage, 51);
  assert.equal(record.kills, 2);
  assert.ok(validProfile(next));
});

test('merge receipts count both steps of a chain once, and ignore purchases or position changes', () => {
  const p = freshProfile();
  const run = setup();
  const result = buy(run, 0);
  assert.deepEqual(result.merges.map(m => m.star), [2, 3]);
  const profile = noteRun(p, result.state, 10, result.merges).profile;
  assert.equal(creatureRecord(profile, id).merges, 2);
  assert.equal(noteRun(profile, result.state, 11, result.merges).profile, profile);
  assert.equal(noteRun(profile, result.state, 11).profile, profile);
  assert.equal(creatureRecord(p, id).merges, 0);
  run.bench = [];
  const purchased = buy(run, 0);
  assert.equal(creatureRecord(noteRun(p, purchased.state, 10, purchased.merges).profile, id).merges, 0);
});

test('practice awards neither records nor cosmetic milestones', () => {
  const p = freshProfile();
  const run = score();
  run.mode = 'practice';
  assert.equal(noteFight(p, run, 1).profile, p);
  assert.equal(noteRun(p, run, 1, [recruit(3, 2)]).profile, p);
});

test('True colors uses tier strength including stars on a five-slot battlefield', () => {
  const run = setup();
  run.board = [recruit(1, 2), recruit(2, 2), recruit(3, 2)];
  const p = noteRun(freshProfile(), run, 2).profile;
  assert.equal(p.achievements['color-max'], 2);
  assert.equal(noteRun(p, run, 4).gained.length, 0);
});

test('old profiles still work, malformed records are rejected, and a full roster survives storage', () => {
  const legacy = freshProfile(34);
  delete legacy.creatures;
  assert.ok(validProfile(legacy));
  let profile = migrateProfile(legacy);
  for (const card of UNITS) {
    const run = chooseCommander(freshRun(1), 'edgar-markov').state;
    run.board = [{ ...recruit(1), cardId: card.id, col: 1, row: 1 }];
    profile = noteFight(profile, fight(run).state, 1).profile;
    assert.equal(creatureRecord(profile, card.id).battles, 1, card.id);
  }
  assert.equal(Object.keys(profile.creatures).length, UNITS.length);
  const map = new Map();
  const storage = { getItem: key => map.get(key), setItem: (key, value) => map.set(key, value) };
  writeProfile(storage, profile);
  assert.deepEqual(openProfile(storage), profile);
  assert.equal(validProfile({ ...profile, creatures: { wrong: profile.creatures[id] } }), false);
  assert.equal(validProfile({ ...profile, creatures: { [id]: { ...profile.creatures[id], battles: -1 } } }), false);
});

test('earned creature titles are cosmetic and do not change gate draws', () => {
  let p = freshProfile(7);
  const run = score();
  for (let i = 0; i < 25; i++) {
    run.runId = 'run' + i;
    p = noteFight(p, run, i + 1).profile;
  }
  const title = 'mastery:creature:' + id;
  const equipped = equip(p, { title });
  assert.ok(titleName(equipped).includes(cardById(id).name));
  assert.equal(equip(freshProfile(), { title }).cosmetics.title, null);
  assert.deepEqual(pullGate({ ...p, shards: 100 }).item, pullGate({ ...equipped, shards: 100 }).item);
  const tile = creatureMedal((tag, attrs, ...kids) => ({tag, attrs, kids}), p, cardById(id));
  assert.equal(tile.tag, 'details');
  assert.equal(tile.kids[0].tag, 'summary');
  assert.equal(tile.attrs['data-medal'], 'Gold');
  const panel = { open: true, childElementCount: 1, append(node) { this.childElementCount++; this.content = node; } };
  tile.attrs.onToggle({ currentTarget: panel });
  tile.attrs.onToggle({ currentTarget: panel });
  assert.equal(panel.childElementCount, 2, 'load details only on first expansion');
  assert.match(JSON.stringify(panel.content), /Equip the Goblin Guide ally title/);
});
