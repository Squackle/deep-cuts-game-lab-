// Exhaustive decision-graph measurement for the unranked Commitment Vaults.
// Issue #130 Phase B: measure the reasoning a vault asks for (which choices
// keep a win possible, which commit to a loss, which trade life for speed)
// instead of counting steps. Equivalent states are merged with the engine's
// own canonical key. If the state budget runs out the result says so and
// reports no outcome claims; nothing is invented for an incomplete graph.
// These are solver facts, not human solve rates (that is Phase D).
import {actions, completed, initial, key, reduce} from './engine.js';

export const VAULT_GRAPH_VERSION = 'mh-vault-graph-1';

const outcomeKey = o => o.turn + ':' + o.life;
// An outcome is better when it opens the vault no later and with no less life.
const dominates = (a, b) => a.turn <= b.turn && a.life >= b.life && (a.turn < b.turn || a.life > b.life);
function front(outcomes) {
  const unique = [...new Map(outcomes.map(o => [outcomeKey(o), o])).values()];
  return unique.filter(o => !unique.some(other => dominates(other, o)))
    .sort((a, b) => a.turn - b.turn || b.life - a.life);
}

export function exploreVault(level, {reverse = false, maxStates = 20000} = {}) {
  const memo = new Map();
  let edges = 0, exhausted = false;
  const order = list => reverse ? [...list].reverse() : list;
  // Returns every (turn, life) result still reachable from this state, and
  // the fewest further actions needed to open the vault.
  function solve(state) {
    const k = key(state);
    if (memo.has(k)) return memo.get(k);
    if (memo.size >= maxStates) { exhausted = true; return {outcomes: [], distance: Infinity, branches: []}; }
    const node = {outcomes: [], distance: Infinity, branches: []};
    memo.set(k, node);
    if (completed(level, state)) {
      node.outcomes = [{turn: state.turn, life: state.life}];
      node.distance = 0;
      return node;
    }
    for (const action of order(actions(level, state))) {
      const out = reduce(level, state, action);
      if (!out.ok) continue;
      edges++;
      const child = solve(out.state);
      node.branches.push({action, wins: child.outcomes.length > 0, front: child.outcomes});
      node.outcomes.push(...child.outcomes);
      node.distance = Math.min(node.distance, child.distance + 1);
    }
    node.outcomes = front(node.outcomes);
    return node;
  }
  const root = solve(initial(level));
  if (exhausted) {
    return {version: VAULT_GRAPH_VERSION, id: level.id, complete: false, states: memo.size, edges,
      note: 'State budget exhausted; no outcome, trap or minimum claims are made.'};
  }
  // A commitment point is a reachable state that can still be won but offers
  // at least one legal action after which no win is possible.
  let commitmentPoints = 0, losingChoices = 0, deadStates = 0;
  for (const node of memo.values()) {
    if (!node.outcomes.length) { deadStates++; continue; }
    const losing = node.branches.filter(b => !b.wins).length;
    if (losing) { commitmentPoints++; losingChoices += losing; }
  }
  return {
    version: VAULT_GRAPH_VERSION, id: level.id, complete: true,
    states: memo.size, edges, deadStates,
    shortestWin: root.distance,
    outcomes: root.outcomes,
    commitmentPoints, losingChoices,
    firstMoves: root.branches.map(b => ({action: b.action, wins: b.wins, front: b.front})),
  };
}

// The same measurement, keyed so tests can compare two enumeration orders.
export function graphSignature(report) {
  if (!report.complete) return {complete: false};
  const first = report.firstMoves.map(m => JSON.stringify(m.action) + '=' + m.front.map(outcomeKey).join(','))
    .sort();
  return {
    complete: true, states: report.states, edges: report.edges, deadStates: report.deadStates,
    shortestWin: report.shortestWin, outcomes: report.outcomes.map(outcomeKey),
    commitmentPoints: report.commitmentPoints, losingChoices: report.losingChoices, first,
  };
}
