import assert from 'node:assert/strict';
import test from 'node:test';
import { applySchema } from '../../functions/api/mana-legends/schema.mjs';
import { payloadFromRun } from '../autobattler/balance.mjs';
import { validateBalance } from '../autobattler/balance.mjs';
import { dropAction } from '../autobattler/drag.mjs';
import { buy, equip, fight, freshRun, looseGear, nextRound, pickArtifact, place, reroll, sell } from '../autobattler/economy.mjs';
import { capFor } from '../autobattler/roster.mjs';
import { validSave } from '../autobattler/save.mjs';

function idsOf(state) {
  return [...state.bench, ...state.board].map(unit => unit.instanceId);
}

function play(seed) {
  let state = freshRun(seed);
  const seen = [];
  for (let guard = 0; guard < 40 && state.phase !== 'victory' && state.phase !== 'defeat'; guard++) {
    assert.equal(validSave(state), true, 'save at ' + state.phase + ' seed ' + seed);
    assert.ok(state.health >= 0 && state.health <= 40);
    assert.equal(state.shop.length, 5);
    assert.ok(state.board.length <= capFor(state.level));
    assert.equal(new Set(idsOf(state)).size, idsOf(state).length, 'duplicate ids');
    if (state.phase === 'shop' && state.cache) {
      // Take an artifact from the Cache (a different slot each run) and wear any loose equipment.
      const picked = pickArtifact(state, state.cache.offer[seed % state.cache.offer.length]);
      assert.equal(picked.ok, true, picked.error);
      state = picked.state;
      assert.equal(validSave(state), true, 'save after the Cache, seed ' + seed);
    }
    if (state.phase === 'shop' && looseGear(state).length && state.board.length) {
      const wearer = state.board.find(unit => !unit.gear);
      if (wearer) state = equip(state, looseGear(state)[0], wearer.instanceId).state;
    }
    if (state.phase === 'shop') {
      const affordable = state.shop.findIndex(offer => offer.cardId && !offer.sold);
      if (affordable >= 0 && state.mana >= 1) {
        const bought = buy(state, affordable);
        if (bought.ok) state = bought.state;
      }
      const benched = state.bench[0];
      if (benched && state.board.length < capFor(state.level)) {
        const placed = place(state, benched.instanceId, state.board.length % 4, Math.floor(state.board.length / 4));
        if (placed.ok) state = placed.state;
      }
      if (state.board.length) {
        const fought = fight(state);
        assert.equal(fought.ok, true);
        state = fought.state;
        assert.ok(state.health >= 0);
        seen.push(state.lastResult.winner);
      } else {
        const rolled = reroll(state);
        if (rolled.ok) state = rolled.state;
        else break;
      }
    } else if (state.phase === 'resolve') {
      const advanced = nextRound(state);
      assert.equal(advanced.ok, true, advanced.error);
      state = advanced.state;
    } else break;
  }
  if (state.bench[0]) {
    const sold = sell(state, state.bench[0].instanceId);
    if (sold.ok) state = sold.state;
  }
  const payload = payloadFromRun(state);
  assert.equal(validateBalance(payload).ok, true, validateBalance(payload).error);
  assert.ok(payload.board.items.length <= 3);
  return { phase: state.phase, round: state.round, health: state.health, fights: seen.length, artifacts: state.artifacts.length };
}

test('full runs keep a legal save, health, and a balance summary', () => {
  const finished = [];
  for (let seed = 1; seed <= 12; seed++) finished.push(play(seed));
  assert.ok(finished.some(run => run.phase === 'victory' || run.phase === 'defeat' || run.fights > 0));
  assert.ok(finished.every(run => run.health >= 0 && run.round >= 1));
  assert.ok(finished.some(run => run.artifacts > 0), 'some run reaches an Artifact Cache');
});

test('drag drops buy, place, and sell without a scroll gesture', () => {
  assert.equal(dropAction({ kind: 'shop' }, { kind: 'cell' }), 'buy-place');
  assert.equal(dropAction({ kind: 'shop' }, { kind: 'bench' }), 'buy');
  assert.equal(dropAction({ kind: 'shop' }, { kind: 'shop' }), null);
  assert.equal(dropAction({ kind: 'unit', onBoard: true }, { kind: 'shop' }), 'sell');
  assert.equal(dropAction({ kind: 'unit', onBoard: false }, { kind: 'cell' }), 'place');
  assert.equal(dropAction({ kind: 'unit', onBoard: true }, { kind: 'bench' }), 'recall');
  assert.equal(dropAction({ kind: 'unit', onBoard: false }, { kind: 'bench' }), null);
});

test('schema creation retries a locked first attempt', async () => {
  let calls = 0;
  const db = {
    exec() { throw new Error('database is locked'); },
    prepare() {
      return { async run() { calls += 1; if (calls < 3) throw new Error('database is locked'); } };
    },
  };
  const attempt = await applySchema(db);
  assert.ok(attempt >= 1);
  assert.ok(calls >= 3);
});
