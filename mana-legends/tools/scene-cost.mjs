// Draw calls and triangles of the 3D arena, measured headlessly in Node with
// a no-op WebGL context (tools/headless-gl.mjs). These counts do not depend on
// the GPU; frame rates do, and this tool says nothing about them.
//   node mana-legends/tools/scene-cost.mjs [--quality high|low] [--lite 0|1|2] [--wide] [--seeds 777,4242] [--round 8] [--arena dominaria]
import { created, installHeadless } from './headless-gl.mjs';

const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
const quality = arg('quality', 'high');
const lite = Number(arg('lite', 0));
const wide = process.argv.includes('--wide');
const [seedA, seedB] = arg('seeds', '777,4242').split(',').map(Number);
const round = Number(arg('round', 8));
const arenaId = arg('arena', 'dominaria');

export async function sceneCost({ quality = 'high', lite = 0, wide = false, seedA = 777, seedB = 4242, round = 8, frames = 4000, arenaId = 'dominaria' } = {}) {
  const host = installHeadless(wide ? { width: 1280, height: 800, ratio: 1 } : { width: 390, height: 844, ratio: 3 });
  const { makeArena } = await import('../arena/stage.mjs');
  const { buildOpponent } = await import('../autobattler/economy.mjs');
  const { simulate, fieldCell } = await import('../autobattler/simulate.mjs');
  const { cardById } = await import('../autobattler/roster.mjs');
  const { tokenCard } = await import('../autobattler/tokens.mjs');
  const { commanderById } = await import('../autobattler/commanders.mjs');
  const arena = makeArena(host.canvas, { quality: () => quality, autoLite: () => lite, autoQuality: () => false, motion: () => true, effects: () => 'full', arena: () => arenaId });
  const a = buildOpponent(seedA, round), b = buildOpponent(seedB, round);
  const cardFor = unit => tokenCard(unit.cardId) || cardById(unit.cardId);
  const commanderCard = id => { const c = commanderById(id); return c && { id: c.id, name: c.name, typeLine: c.typeLine, colors: c.colors, cost: 6, toughness: 6, keywords: [] }; };
  const commanders = [['A', a.commander], ['B', b.commander]].map(([side, id]) => ({ key: side + ':' + side + '-commander', card: commanderCard(id), commander: true, side, hp: 1, maxHp: 1, star: 1 })).filter(c => c.card);
  const units = [];
  for (const [side, board] of [['A', a], ['B', b]]) for (const unit of board.units) {
    const cell = fieldCell(side, unit.col, unit.row);
    units.push({ key: side + ':' + unit.instanceId, instanceId: unit.instanceId, card: cardById(unit.cardId), star: unit.star, side, x: cell.x, y: cell.y, hp: 100, maxHp: 100 });
  }
  arena.setScene({ units, commanders, shop: true, pop: false });
  for (let i = 0; i < 30; i++) host.frame();
  const shop = arena.stats();
  const result = simulate(a, b, 99);
  const canvasesBefore = created.canvas;
  let done = false;
  arena.play(result, { cardFor, commanders, speed: () => 1, onDone: () => { done = true; } });
  const calls = [], tris = [], ms = [];
  let count = 0;
  for (; count < frames && !done; count++) {
    const t0 = performance.now();
    host.frame();
    ms.push(performance.now() - t0);
    const s = arena.stats();
    calls.push(s.calls); tris.push(s.triangles);
  }
  const avg = list => Math.round(list.reduce((x, y) => x + y, 0) / Math.max(1, list.length));
  const out = {
    quality, lite, size: wide ? '1280x800@1' : '390x844@3', units: { A: a.units.length, B: b.units.length },
    shop: { calls: shop.calls, triangles: shop.triangles },
    fight: { frames: count, finished: done, avgCalls: avg(calls), maxCalls: Math.max(...calls), avgTriangles: avg(tris), maxTriangles: Math.max(...tris), spawns: result.events.filter(e => e.kind === 'spawn').length },
    // CPU time of one frame in Node with WebGL stubbed out: scene walk, effects
    // and three.js bookkeeping only. Not a frame rate; compare runs, not devices.
    cpuMs: { median: +ms.slice().sort((x, y) => x - y)[ms.length >> 1].toFixed(2), p99: +ms.slice().sort((x, y) => x - y)[Math.floor(ms.length * .99)].toFixed(2), max: +Math.max(...ms).toFixed(2) },
    pixelRatio: arena.stats().pixelRatio, canvasesInFight: created.canvas - canvasesBefore,
  };
  arena.dispose();
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) console.log(JSON.stringify(await sceneCost({ quality, lite, wide, seedA, seedB, round, arenaId })));
