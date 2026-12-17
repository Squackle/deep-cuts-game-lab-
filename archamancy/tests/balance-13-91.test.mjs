// 13.91 balance pass: evidence in BALANCE-13.91.md; numbers from tools/parity-bench.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { createEngine, INFERNO_BURN, TOWER_BURN, SMASH } from "../engine.mjs";
import { towerBench, spellBench } from "../tools/parity-bench.mjs";

test("Fireball costs 55 and Make a Stand describes its growth", () => {
 const g = createEngine(1, "campaign", "hollow");
 assert.equal(g.cards.meteor.cost, 55);
 assert.match(g.cards.ward.desc, /grow in later waves/);
});

test("Inferno Cannon burn ticks are 88%; Siege Artillery burn is unchanged", () => {
 assert.equal(INFERNO_BURN, .88);
 const burn = branch => { const g = createEngine(1, "sandbox", "hollow"); g.command({ type: "sandboxMana", amount: 100000 }); g.command({ type: "build", pad: 0, kind: "pyre" }); g.command({ type: "upgrade", pad: 0 }); g.command({ type: "upgrade", pad: 0, branch });
  g.command({ type: "sandboxEnemy", enemy: "raider", count: 1 }); const e = g.state.enemies[0]; e.hp = e.maxHp = 1e6; e.speed = 0;
  g.state.towers[0].next = 1e9; e.burnUntil = g.state.tick + 50; e.burnSource = g.state.towers[0].uid; e.armor = 0; e.resist = 0; const before = e.hp; for (let i = 0; i < 10; i++) g.step(); return before - e.hp; };
 assert.equal(burn("B"), 2 * TOWER_BURN);
 assert.equal(burn("A"), 2 * Math.round(TOWER_BURN * INFERNO_BURN));
});

test("Endless Reflections reflects the copied attack, not the Mirrorworks' own weaker shot", () => {
 const alone = towerBench("mirror", 3, "A", "raider", 6, { seconds: 20 }).dps;
 const copying = towerBench("mirror", 3, "A", "raider", 6, { seconds: 20, neighbor: "judgment" }).dps;
 assert.ok(copying > alone * 2.4, `copying ${copying} vs alone ${alone}`);
});

test("Doom Sigil is the Hex Sanctum anti-boss branch", () => {
 const doom = towerBench("hex", 4, "B", "titan", 1, { seconds: 30 }).per1000, spread = towerBench("hex", 4, "A", "titan", 1, { seconds: 30 }).per1000;
 assert.ok(doom > spread * 3, `doom ${doom} spread ${spread}`);
});

test("Fireball now returns at least 75% of Pyroclasm's damage per mana", () => {
 const fire = spellBench("meteor", "raider", 6).perMana, pyro = spellBench("flame", "raider", 6).perMana;
 assert.ok(fire >= pyro * .75 && fire < pyro, `fireball ${fire} pyroclasm ${pyro}`);
});

test("Make a Stand heals and wards more in late waves", () => {
 const cast = wave => { const g = createEngine(1, "sandbox", "hollow"); g.command({ type: "sandboxMana", amount: 100000 }); g.command({ type: "build", pad: 4, kind: "legion" });
  for (let i = 0; i < 40; i++) g.step(); g.state.wave = wave; const u = g.state.troops.find(x => x.source === 4); u.maxHp = 5000; u.hp = 1; u.ward = 0;
  g.state.hand = ["ward"]; assert.ok(g.command({ type: "cast", index: 0, pad: 4 })); return { heal: u.hp - 1, ward: u.ward }; };
 const early = cast(1), late = cast(20);
 assert.deepEqual(early, { heal: 40, ward: 30 });
 assert.ok(late.heal > 120 && late.ward > 90, JSON.stringify(late));
});

test("a commander steps back before a boss smash that would finish it", () => {
 const g = createEngine(1, "campaign", "hollow"); g.command({ type: "commander", id: "talrand" }); g.command({ type: "wave" });
 for (let i = 0; i < 5; i++) g.step();
 const cm = g.state.commander; g.state.queue = []; g.state.enemies = [];
 const boss = createEngine(1, "sandbox", "hollow"); assert.ok(boss.command({ type: "sandboxEnemy", enemy: "grimgut", count: 1 }));
 const b = boss.state.enemies[0]; b.progress = cm.progress + 10; b.speed = 0; b.hp = b.maxHp = 1e6;
 g.state.enemies.push(b); cm.hp = Math.max(1, b.attack * SMASH - 1);
 for (let i = 0; i < 3; i++) g.step();
 assert.ok(cm.retreat > 0, "retreat chosen");
 assert.ok(g.state.stats.commanderRetreats >= 1);
});

test("a victory where the final boss escaped tops out at 2 stars", () => {
 const g = createEngine(1, "campaign", "hollow");
 g.state.wave = 25; g.state.phase = "active"; g.state.pendingWaves = [25]; g.state.queue = []; g.state.health = 20;
 const boss = createEngine(1, "sandbox", "hollow"); boss.command({ type: "sandboxEnemy", enemy: "tyrant", count: 1 });
 const e = boss.state.enemies[0]; e.wave = 25; e.hp = e.maxHp; e.progress = g.map.distance - 1; e.speed = 50; e.attack = 0;
 g.state.enemies = [e];
 for (let i = 0; i < 30 && g.state.phase === "active"; i++) g.step();
 assert.equal(g.state.phase, "won");
 assert.equal(g.state.finalBossLeaked, true);
 assert.ok(g.state.health >= 17);
 assert.equal(g.state.stars, 2);
});
