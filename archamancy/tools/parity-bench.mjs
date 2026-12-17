// Placement-neutral tower and spell parity bench (13.91 balance pass). Each tower is built on the same Confluence pad and fires
// for 60 seconds at stationary, unkillable targets with the enemy-health scale of a chosen wave, so placement, combat time,
// enemy composition and overkill drop out. Output is damage per second per 1000 mana invested.
// Usage: node archamancy/tools/parity-bench.mjs [--wave 20]
import { createEngine } from "../engine.mjs";

export const SPECS = [["arcanum","A"],["arcanum","B"],["judgment","A"],["judgment","B"],["mirror","A"],["mirror","B"],["hex","A"],["hex","B"],["pyre","A"],["pyre","B"],["storm","A"],["storm","B"],["thorn","A"],["thorn","B"]];
export const TARGETS = [["raider",6],["armored",6],["titan",1],["wing",6]];

function freeze(g, at) { g.state.enemies.forEach((e, i) => { e.progress = at - 30 + i * 12; e.hp = e.maxHp = 1e9; e.speed = 0; e.attack = 0; e.revealed = true; e.regen = 0; }); }

export function towerBench(kind, tier, branch, enemy, count, { wave = 20, neighbor = null, seconds = 60 } = {}) {
 const g = createEngine(1, "sandbox", "confluence");
 g.command({ type: "sandboxMana", amount: 1000000 });
 const make = (pad, k) => { g.command({ type: "build", pad, kind: k }); for (let i = 1; i < tier; i++) g.command({ type: "upgrade", pad, ...(i === 2 ? { branch: k === kind ? branch : "A" } : {}) }); };
 if (neighbor) make(3, neighbor);
 make(4, kind);
 g.command({ type: "sandboxEnemy", enemy, count });
 g.state.wave = wave;
 const pad = g.map.pads[4]; freeze(g, g.nearestPath(pad.x, pad.y));
 for (let i = 0; i < seconds * 10; i++) g.step();
 const t = g.state.towers[4];
 return { dps: t.damage / seconds, paid: t.paid, per1000: 1000 * t.damage / seconds / t.paid };
}

export function spellBench(id, enemy, count, { wave = 20 } = {}) {
 const g = createEngine(1, "sandbox", "confluence");
 g.command({ type: "sandboxEnemy", enemy, count });
 g.state.wave = wave; freeze(g, 1530);
 g.state.hand = [id]; g.state.mana = 10000;
 const before = g.state.stats.damage, cost = g.castCost(id);
 if (!g.command({ type: "cast", index: 0, ...g.pointAt(1550) })) return null;
 for (let i = 0; i < 80; i++) g.step();
 return { damage: g.state.stats.damage - before, cost, perMana: (g.state.stats.damage - before) / cost };
}

if (import.meta.url === "file://" + process.argv[1]) {
 const at = process.argv.indexOf("--wave"), wave = at > 0 ? Number(process.argv[at + 1]) : 20;
 console.log(`Wave ${wave}. DPS per 1000 mana: 6 raiders / 6 armored / 1 titan / 6 flyers, Tier III | Tier IV`);
 for (const [k, b] of SPECS) console.log((k + ":" + b).padEnd(12), [3, 4].map(tier => TARGETS.map(([e, n]) => towerBench(k, tier, b, e, n, { wave }).per1000.toFixed(0).padStart(6)).join("")).join("  |"));
 console.log("Spells, damage per mana against 6 raiders:", ["flame", "meteor", "lightning", "cascade"].map(id => id + " " + spellBench(id, "raider", 6, { wave }).perMana.toFixed(0)).join(", "));
}
