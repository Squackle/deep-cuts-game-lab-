// Pure helpers for what the page shows. Nothing here changes a run or a fight.
import { ECONOMY, TRAIT_TABLE, capFor } from './roster.mjs';

// Enemy rows to draw, front row last. Empty back rows are hidden so the
// opposing board takes only the space it uses. The front row always shows.
export function enemyRows(units) {
  const deepest = units.reduce((most, unit) => Math.max(most, unit.row), 0);
  const rows = [];
  for (let row = deepest; row >= 0; row--) rows.push(row);
  return rows;
}

// How many copies of a creature, at each star, the player already owns.
export function copiesOwned(state, cardId) {
  const owned = [...state.bench, ...state.board].filter(unit => unit.cardId === cardId);
  return {
    one: owned.filter(unit => unit.star === 1).length,
    two: owned.filter(unit => unit.star === 2).length,
    any: owned.length,
  };
}

// What buying one more copy would do: nothing, add a pair, or finish a merge.
export function mergeHint(state, cardId) {
  const owned = copiesOwned(state, cardId);
  if (!owned.any) return null;
  if (owned.one >= 2) {
    const toThree = owned.two >= 2;
    return { kind: 'merge', text: toThree ? '★★★' : '★★', label: toThree ? 'completes a merge into 3 stars' : 'completes a merge into 2 stars' };
  }
  if (owned.one === 1) return { kind: 'pair', text: '2/3', label: 'you own 1 copy' };
  return { kind: 'owned', text: 'owned', label: 'you own a higher star copy' };
}

export function boardCount(state) {
  return { used: state.board.length, cap: capFor(state.level) };
}

// The next breakpoint for a trait, or null when it is maxed or unused.
export function traitGoal(trait) {
  if (!trait.count) return null;
  const table = TRAIT_TABLE[trait.color];
  const next = table.thresholds.find(row => row.count > trait.count);
  return next ? { count: next.count, label: next.label } : null;
}

// Both boards can use the same instance ids (a saved player board may also
// have a "u3"), so units on screen are keyed by side and id.
export function unitKey(side, id) {
  return side + ':' + id;
}

const other = side => (side === 'A' ? 'B' : 'A');

// Which side the source and the target of a fight event belong to.
export function eventKeys(event) {
  const side = event.side;
  if (!side) return { source: null, target: null };
  if (event.kind === 'damage') return { source: event.sourceId ? unitKey(other(side), event.sourceId) : null, target: unitKey(side, event.targetId) };
  if (event.kind === 'ability' && event.targetId) return { source: unitKey(side, event.sourceId), target: unitKey(other(side), event.targetId) };
  return {
    source: event.sourceId ? unitKey(side, event.sourceId) : null,
    target: event.targetId ? unitKey(side, event.targetId) : null,
  };
}

// Follows life and shields through a fight from its event log.
export function makeLifeTracker(opening) {
  const units = new Map();
  for (const unit of opening || []) units.set(unitKey(unit.side, unit.instanceId), { hp: unit.hp, max: unit.hp, shield: unit.shield || 0 });
  return {
    get(key) { return units.get(key) || null; },
    apply(event) {
      const changed = [];
      const touch = (key, patch) => {
        const entry = key && units.get(key);
        if (!entry) return;
        Object.assign(entry, patch);
        changed.push(key);
      };
      const { target } = eventKeys(event);
      if (event.kind === 'damage' && Number.isFinite(event.hp)) touch(target, { hp: event.hp, ...(Number.isFinite(event.shield) ? { shield: event.shield } : {}) });
      else if (event.kind === 'heal' && event.hps) for (const [id, hp] of Object.entries(event.hps)) touch(unitKey(event.side, id), { hp });
      else if (event.kind === 'shield' && Number.isFinite(event.shield)) touch(target, { shield: event.shield });
      else if (event.kind === 'ability' && Number.isFinite(event.shield)) touch(target, { shield: event.shield });
      else if (event.kind === 'death') touch(target, { hp: 0, shield: 0 });
      return changed;
    },
  };
}

export const BENCH_SIZE = ECONOMY.benchSize;

// Phones held upright get the turn-sideways screen; tablets and desktops never do.
// Goes by how the device is held (screen orientation), not by page layout, so a page
// that briefly lays out wider than the screen still gets the screen.
export function needsTurn({ coarse, orientationType, portraitMedia, shortSide }) {
  if (!coarse || !(shortSide > 0) || shortSide >= 600) return false;
  if (typeof orientationType === 'string' && orientationType) return orientationType.startsWith('portrait');
  return Boolean(portraitMedia);
}
