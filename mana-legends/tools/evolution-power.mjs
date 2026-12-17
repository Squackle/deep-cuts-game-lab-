// Evolution power check (2.13): each commander's AI boards at a round fight
// other commanders' boards with each evolution choice and with none.
// Usage: node tools/evolution-power.mjs [round=7]. Prints win rates in percent.
import { buildOpponent } from '../autobattler/economy.mjs';
import { simulate } from '../autobattler/simulate.mjs';
import { EVOLUTIONS } from '../autobattler/evolutions.mjs';
const round = +(process.argv[2] || 7);
const by = {};
const all = [];
for (let s = 1; s < 3000; s++) { const b = buildOpponent(s*7919, round); const { evolutions, ...board } = b; if (!board.commander) continue; (by[board.commander] ??= []).push(board); all.push(board); }
const N = 60, M = 10;
for (const c of Object.keys(EVOLUTIONS)) {
  const mine = (by[c]||[]).slice(0, N);
  const foes = all.filter(b=>b.commander!==c).slice(0, 200);
  const combos = [[], ...EVOLUTIONS[c][0].map(a=>[a.id]), ...EVOLUTIONS[c][0].flatMap(a=>EVOLUTIONS[c][1].map(b=>[a.id,b.id]))];
  const out = [];
  for (const evo of combos) {
    let w = 0, n = 0;
    mine.forEach((m, i) => { for (let j = 0; j < M; j++) { const f = foes[(i*M+j) % foes.length]; const A = { ...m, evolutions: evo }; const r = simulate(A, f, i*1000+j); n++; if (r.winner === 'A') w++; else if (r.winner == null || r.winner==='draw') w += .5; } });
    out.push((evo.join('+')||'none') + ' ' + (100*w/n).toFixed(1));
  }
  console.log(c, (by[c]||[]).length, '|', out.join(' | '));
}
