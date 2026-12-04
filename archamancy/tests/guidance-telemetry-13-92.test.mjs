// 13.92: early flyer warnings, anti-air badges, gentler Easy wave 4, and Balance Center telemetry groups.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createEngine, EASY_FIRST_FLYERS } from "../engine.mjs";
import { firstFlyerWarning, firstFlyingWave } from "../wave-guidance.mjs";
import { validateReport } from "../telemetry/schema.mjs";
import { createFrameStats } from "../frame-stats.mjs";

const wing = (g, n) => g.waveSpec(n).find(x => x.startsWith("wing:"));

test("Easy sends 4 crows in wave 4; Normal and Hard keep 7; missions keep their own lists", () => {
 for (const [level, want] of [["easy", "wing:" + EASY_FIRST_FLYERS], ["normal", "wing:7"], ["hard", "wing:7"]]) {
  const g = createEngine(1, "campaign", "hollow"); g.command({ type: "difficulty", level });
  assert.equal(wing(g, 4), want, level);
 }
 const g = createEngine(1, "campaign", "hollow"); g.command({ type: "difficulty", level: "easy" });
 for (let w = 1; w <= 4; w++) { g.command({ type: "wave" }); for (let i = 0; i < 4000 && g.state.queue.length; i++) g.step(); }
 assert.equal(g.state.enemies.filter(e => e.kind === "wing").length + g.state.queue.filter(e => e.kind === "wing").length <= EASY_FIRST_FLYERS, true);
});

test("the flyer warning arrives one wave early when nothing can hit flyers, and goes quiet once something can", () => {
 const g = createEngine(1, "campaign", "confluence");
 assert.equal(firstFlyingWave(g), 4);
 assert.match(firstFlyerWarning(g, g.state, 3), /arrive in wave 4.*None of your towers/);
 g.command({ type: "build", pad: 0, kind: "arcanum" });
 assert.equal(firstFlyerWarning(g, g.state, 3), "");
 assert.match(firstFlyerWarning(g, g.state, 4), /1 tower can hit flyers/);
});

test("the build menu badges anti-air towers and the warning pops a notice", () => {
 const js = readFileSync(new URL("../main.mjs", import.meta.url), "utf8"), css = readFileSync(new URL("../guidance.css", import.meta.url), "utf8"), html = readFileSync(new URL("../../archemancy/index.html", import.meta.url), "utf8");
 assert.match(html, /href="\/archamancy\/guidance.css"/);
 assert.match(js, /FLIGHT_CAPABLE\.includes\(def\.kind\).*air-badge.*Anti-air: can hit flying enemies/);
 assert.match(js, /airNotice!==game\)\{airNotice=game;notice\(fly\)/);
 assert.match(css, /\.tower-choice \.air-badge\{/);
});

function played() {
 const g = createEngine(3, "campaign", "hollow");
 g.command({ type: "difficulty", level: "easy" }); g.command({ type: "commander", id: "omnath" });
 g.command({ type: "build", pad: 0, kind: "hex" }); g.command({ type: "build", pad: 4, kind: "grove" }); g.command({ type: "build", pad: 5, kind: "arcanum" });
 for (let w = 1; w <= 6 && g.state.phase !== "lost"; w++) {
  if (w === 3) { g.command({ type: "upgrade", pad: 0 }); g.command({ type: "build", pad: 6, kind: "pyre" }); }
  g.command({ type: "wave" });
  for (let i = 0; i < 6000 && g.state.phase === "active"; i++) { g.step(); if (i === 30 && g.state.enemies.length) { g.state.hand = ["deathmark"]; g.state.mana += 40; g.command({ type: "cast", index: 0, ...g.pointAt(g.state.enemies[0].progress) }); } }
 }
 return g;
}

test("reports carry tier damage, debuff damage, overkill, crowd control, boss abilities, farm payback and an action log, and validate", () => {
 const g = played(), r = g.playtestReport(), m = r.telemetry;
 assert.ok(m.tierDamage["hex-2"] > 0 && m.tierDamage["hex-1"] > 0, JSON.stringify(m.tierDamage));
 assert.ok(m.debuffDamage.mark > 0, "Deathmark's extra damage is credited");
 assert.ok(Object.values(m.overkill).reduce((a, b) => a + b, 0) > 0);
 assert.ok(m.crowdControl.slowTicks > 0);
 assert.ok(m.bossAbilities["grimgut-warcry"] > 0, JSON.stringify(m.bossAbilities));
 assert.ok(r.towers.find(t => t.kind === "Mana Grove").paybackSeconds > 0);
 assert.equal(m.waveBasis.waves, "enemy-origin wave");
 assert.ok(m.actionLog.some(a => a.type === "build" && a.kind === "hex" && Number.isInteger(a.t)));
 assert.doesNotThrow(() => validateReport(JSON.parse(JSON.stringify(r))));
 const back = createEngine(1, "campaign", "hollow");
 assert.equal(g.state.phase, "ready");
 assert.ok(back.restore(JSON.parse(JSON.stringify(g.snapshot()))), "saves with the new metric groups restore");
 assert.deepEqual(back.state.balanceMetrics.tierDamage, g.state.balanceMetrics.tierDamage);
});

test("frame percentiles come from 1 ms buckets", () => {
 const f = createFrameStats();
 for (let i = 0; i < 90; i++) f.sample(16.4);
 for (let i = 0; i < 9; i++) f.sample(40);
 f.sample(120); f.sample(900); f.sample(0);
 assert.deepEqual(f.summary(), { frames: 100, p50: 16, p95: 40, p99: 40 });
});
