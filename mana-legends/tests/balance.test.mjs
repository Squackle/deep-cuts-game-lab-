import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getBalance, postBalance } from '../../functions/api/mana-legends/service.mjs';
import { SCHEMA } from '../../functions/api/mana-legends/schema.mjs';
import { aggregateBalance, flagOutliers, hasPersonalData, judgeVerified, payloadFromRun, placementFor, validateBalance } from '../autobattler/balance.mjs';
import { buy, freshRun } from '../autobattler/economy.mjs';
import { SAVE_KEY, openSave } from '../autobattler/save.mjs';
import { RULES_VERSION } from '../autobattler/roster.mjs';

const RUN = '55555555-5555-4555-8555-555555555555';

function summary(cardId = 'llanowar-elves', extra = {}) {
  return {
    runId: RUN,
    phase: 'defeat',
    round: 1,
    board: { units: [{ cardId, star: 1, items: [] }], items: [] },
    traits: [],
    shop: [{ cardId, buys: 1, sells: 0, onBoard: 1, star2: 0, star3: 0 }],
    ...extra,
  };
}

function memoryStore() {
  const runs = [];
  return {
    runs,
    async findBalanceRun(runId) { return runs.find(run => run.runId === runId) || null; },
    async verifiedMatches() { return []; },
    async insertBalance(run) {
      const saved = JSON.parse(JSON.stringify(run));
      runs.push(saved);
    },
    async pruneBalance() {},
    async recentBalance() { return runs; },
  };
}

function request(body) {
  return new Request('https://lab.test/api/mana-legends/balance', {
    method: 'POST',
    headers: { Origin: 'https://lab.test', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('placement is 1st after eight boards and 8th after losing the first', () => {
  assert.deepEqual(placementFor(8, 'victory'), { placement: 1, roundReached: 8, boardsCleared: 8 });
  assert.deepEqual(placementFor(1, 'defeat'), { placement: 8, roundReached: 1, boardsCleared: 0 });
  assert.equal(placementFor(5, 'abandon').placement, 5);
});

test('balance payloads reject unknown cards, items, and personal data', () => {
  assert.equal(validateBalance(summary('not-a-card')).ok, false);
  assert.equal(validateBalance(summary('llanowar-elves', { board: { units: [{ cardId: 'llanowar-elves', star: 9, items: [] }], items: [] } })).ok, false);
  assert.equal(validateBalance(summary('llanowar-elves', { board: { units: [{ cardId: 'llanowar-elves', star: 1, items: ['sword'] }], items: [] } })).ok, false);
  const personal = summary();
  personal.playerId = '11111111-1111-4111-8111-111111111111';
  assert.equal(hasPersonalData(personal), true);
  assert.equal(validateBalance(personal).ok, false);
  const clean = validateBalance(summary());
  assert.equal(clean.ok, true);
  assert.equal(clean.run.placement, 8);
  assert.deepEqual(clean.run.items, []);
  assert.equal(JSON.stringify(clean.run).includes('playerId'), false);
});

test('aggregates and outlier flags use sample counts', () => {
  const elf = (placement) => ({
    placement,
    verified: 1,
    units: [{ cardId: 'llanowar-elves', star: 1, items: [] }],
    traits: [{ color: 'G', count: 2, breakpoint: 2 }],
    shop: [{ cardId: 'llanowar-elves', buys: 2, sells: 1, onBoard: 1, star2: 1, star3: 0 }],
  });
  const rat = (placement) => ({
    placement,
    verified: 0,
    units: [{ cardId: 'typhoid-rats', star: 1, items: [] }],
    traits: [],
    shop: [{ cardId: 'typhoid-rats', buys: 1, sells: 0, onBoard: 0, star2: 0, star3: 0 }],
  });
  const runs = [...Array.from({ length: 8 }, () => elf(1)), ...Array.from({ length: 8 }, () => rat(8))];
  const stats = aggregateBalance(runs);
  assert.equal(stats.runs.total, 16);
  assert.equal(stats.runs.verified, 8);
  assert.deepEqual(stats.items, []);
  const elves = stats.units.find(unit => unit.id === 'llanowar-elves');
  const rats = stats.units.find(unit => unit.id === 'typhoid-rats');
  assert.equal(elves.samples, 8);
  assert.equal(elves.pickRate, 0.5);
  assert.equal(elves.avgPlacement, 1);
  assert.equal(elves.top4Rate, 1);
  assert.equal(rats.avgPlacement, 8);
  assert.equal(rats.top4Rate, 0);
  const shop = stats.shop.find(row => row.id === 'llanowar-elves');
  assert.equal(shop.buys, 16);
  assert.equal(shop.sells, 8);
  assert.equal(shop.boardRate, 1);
  assert.equal(shop.star2Rate, 1);
  const green = stats.traits.find(trait => trait.color === 'G' && trait.breakpoint === 2);
  assert.equal(green.samples, 8);
  const flags = flagOutliers(stats.units);
  assert.equal(flags.minSamples, 8);
  assert.ok(flags.over.some(flag => flag.id === 'llanowar-elves' && flag.metric === 'placement'));
  assert.ok(flags.under.some(flag => flag.id === 'typhoid-rats' && flag.metric === 'placement'));
  assert.deepEqual(flagOutliers([{ id: 'lone', samples: 3, avgPlacement: 1, top4Rate: 1 }]), {
    minSamples: 8, placementDelta: 1, top4Delta: 0.15, over: [], under: [],
  });
});

test('a stored run summary has no personal data and links verified matches', async () => {
  const store = memoryStore();
  const rejected = await postBalance(store, request(summary('llanowar-elves', { playerId: '11111111-1111-4111-8111-111111111111' })), 10_000);
  assert.equal(rejected.status, 400);
  assert.equal(store.runs.length, 0);
  const posted = await postBalance(store, request(summary()), 70_000);
  assert.equal(posted.status, 200);
  const saved = store.runs[0];
  assert.equal(saved.verified, 0);
  assert.equal(Object.hasOwn(saved, 'playerId'), false);
  assert.equal(JSON.stringify(saved).toLowerCase().includes('display'), false);
  const judged = judgeVerified(saved, [{ round: 1, winner: 'A' }]);
  assert.equal(judged.verified, 1);
  assert.equal(judgeVerified({ ...saved, roundReached: 8, boardsCleared: 7 }, [{ round: 1, winner: 'A' }]).verified, 0);
  const body = await (await getBalance(store, 80_000)).json();
  assert.equal(body.runs.total, 1);
  assert.equal(body.items.length, 0);
  assert.equal(body.units.find(unit => unit.id === 'llanowar-elves').samples, 1);
  const sql = readFileSync(new URL('../../db/mana-legends.sql', import.meta.url), 'utf8');
  for (const statement of SCHEMA) assert.ok(sql.includes(statement), statement.slice(0, 40));
});

test('the client summary counts a purchase and omits identity', () => {
  let state = freshRun(4);
  state = buy(state, state.shop.findIndex(offer => offer.cardId)).state;
  const payload = payloadFromRun({ ...state, phase: 'defeat' });
  assert.equal(payload.shop[0].buys, 1);
  assert.equal(hasPersonalData(payload), false);
  assert.deepEqual(payload.board.items, []);
});

test('a 1.1 save gains a ledger without discarding the run', () => {
  const old = freshRun(6);
  const seed = old.seed;
  old.version = 'mana-legends-1.1.0-multiplayer';
  delete old.ledger;
  const storage = { map: new Map([[SAVE_KEY, JSON.stringify(old)]]), getItem(key) { return this.map.get(key) ?? null; }, setItem(key, value) { this.map.set(key, String(value)); } };
  const loaded = openSave(storage, () => 1);
  assert.equal(loaded.version, RULES_VERSION);
  assert.equal(loaded.seed, seed);
  assert.equal(loaded.ledger.reported, false);
});
