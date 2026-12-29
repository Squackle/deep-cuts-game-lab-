# Mana Legends overhaul tracker

Progress on the master development and performance overhaul, one section per
workstream. Each section is kept by the work that owns it; add a section for
new work rather than editing another one.

## 2.20.0 release candidate

Integrated on Game Lab 2.19.0 (`ad177ee71309e8f4691784aea52a48b0753313b5`). The first pass used 2.13.3. The comparisons linked here use the newer base. The combat version remains `mana-legends-2.13.0-combos`. No new service, public score or production profile writes.

| Phase | Delivered or retained | Remaining verification |
|---|---|---|
| 0 | Retained fixed combat ticks, Auto and manual quality, instanced bases and developer overlay. Added uncapped frame intervals, measured simulation time, pooled effects and labels, bounded prewarming, cheaper adaptive settings and removal of fully faded actors from draws. | See [measurements](PERFORMANCE-2.20.md). CPU p95 and peak draws fell across ten cases. Software browser startup regressed. Some text canvases still paint mid-fight. |
| 1 | Added six commander poses and distinct family movement, hit and recovery timing, ordered impacts and death effects, separate sound levels and boss sound hooks. Kept upstream entrances, shield wear, boss marks and revivals. | Inspect dense fights with audio and reduced effects on physical phones. |
| 2–3 | Kept the event queue, 37 combo recruits, six commander engines, two tiers of two evolution choices and gated timing prototype. [Audited all 51 recruits](ROSTER-AUDIT.md). | Manual timing stays disabled in competition. Check Edgar versus The Ur-Dragon, Zendikar and formation play on held-out seeds. |
| 4–5 | Retained six plane scenes and scores, two optional elites, two bargains, round-seven rematch and six boss moves. Added a seeded route forecast with boss move, lineup, upgrades and counterplay. | Tune only with playtest evidence. No second encounter system or combat rebalance. |
| 6 | Added merge receipts, creature battle records, medals, titles and cosmetic rim effects. Gate odds, old profile fields and practice isolation are preserved. | New skins and broader Gate catalogs need cleared assets. |
| 7 | Added version checks, distinct-player draws, local replay history, beat review, formation sharing and two-leg exhibitions. Tested elite, rematch and legacy boss replays. Kept the offline daily and server-off modes. | Records are local. Cross-device defense, ranked and live seasons need a trusted server. |
| 8 | Tested touch layout with synthetic phone, tablet and desktop viewports. Repaired portrait action rows, equipment access, shop readability and WebKit reduced-motion resize. | Physical Safari, Android touch, safe areas and thermal endurance are outstanding. |
| 9–10 | [Staging plan, competition design, integration and licensing](FUTURE.md). | Expansion waits for performance validation. Public integration and licensing review remain separate. |

The paired audit reproduced all 2,592 expedition summaries per build across 144 seeds, six planes, six commanders and three pilots. The 180-run soak checked 1,391 complete replay results. See the README for reproducible test commands. Local browser tests block remote art and API requests and exercise the fallback presentation.

**Next implementation step.** Record the same seed-21 opening on a lower-end Android phone and an iPhone with Safari, starting from a warm cache. Capture navigation to first usable shop, input to next paint, long tasks and `?perf=1` frame distributions during merge and fight. Repeat five times per device. Trace initial model and program preparation separately from network and GPU waits, then move the largest measured blocking startup work to idle time and compare the same samples. Keep simulation inputs unchanged. Verify the 3 s warm-load, 100 ms input, 50 ms long-task and 16.7/33.3 ms frame targets before adding more assets.

## Performance (priority zero)

Status: first pass live in 2.12.0 (approved by Logan on Dec 17 2026). Second
pass in 2.13.1 (pull request open, not live yet).

Done:

- Repeatable stress fights and before/after numbers: `tools/perf-bench.mjs`
  (most summons, simultaneous deaths with resurrections, most spell casts,
  the longest fight, ten fights back to back). Results in
  [PERFORMANCE.md](PERFORMANCE.md).
- Profiled the fight frame: three.js rendering is about 90% of the arena's
  main-thread time and the simulation is precomputed, so draw calls were the
  bottleneck. Creature bases, team rings, gems and health bars are now
  instanced: about 42–52% fewer draw calls on High, 45–55% on Low.
- Graphics: Auto, High, Balanced, Low. Auto picks by device and steps down
  when fights are slow; it gives a step back once if fights turn fast
  (hysteresis, at most once per device).
- Developer overlay at `?perf=1`: FPS, frame-time p50/p95/p99, update and
  render time, draw calls, triangles, creatures, particles, effects, scene
  objects, GPU resources, JS heap and long tasks.
- Combat never depends on graphics: a test plays one fight on every level and
  at 15 fps and checks that every event is identical.
- 2.13.1: a fight's damage and heal numbers are painted during the intro;
  canvases painted mid-fight in the stress fights drop from 11–65 to 0–54.
- Already in place before 2.12 and still covered by tests: one draw per
  figure, frames on demand (idle 20–35 fps, nothing behind menus or in hidden
  tabs), pooled particles, cached text textures, shaders compiled before the
  first fight, no memory growth over ten fights, menus that load without
  three.js, WebGL-lost fallback to the flat board.

Not measured yet (no browser or GPU in the build environment):

- Real frame rates, GPU time and input latency on phones or desktops.
- Screenshots and a visual check of the batched parts.

Next:

1. Open the live game on a phone with `?perf=1`, play a round 8 fight and
   compare with `?perf=1&batch=0`.
2. Spread the rest of the fight-intro work (summoned figure builds, a long
   fight's first tick). With a warm JIT in Node no single intro frame stood
   out, so this waits for a real-device trace.
3. Adaptive resolution within a fight, tuned from real-device numbers.

## Combos and commanders (phases 2 and 3)

Status: 2.13.0, approved by Logan on Dec 17 2026 to go live. Rules `mana-legends-2.13.0-combos`.

Done:

- Phase 2, combo engines: 37 creatures with a combo in nine archetypes
  (`autobattler/combos.mjs`), card text with Combo and Connects lines, a
  post-fight combo report, critical hits, gear boosts, Beast and Dragon
  tokens. One first-in, first-out trigger queue in `simulate()` with a loop
  guard (12 links, 120 triggers a beat, 2,400 a fight) and a ∞ log line when
  it stops a chain. Treasure combos fire past the mana cap. Creature audit in
  [COMBOS-2.13.md](COMBOS-2.13.md).
- Phase 3, commander evolution: two choices after fights 3 and 6 for every
  commander (24 upgrades, `autobattler/evolutions.mjs`), AI rivals evolve
  too, saved with the run, carried on online boards and checked by the
  validator, 2.11.0 saves migrate and are offered a missed evolution.
- Spell timing prototype (`autobattler/timing.mjs`): switched off, boards
  ignore it, auto casting and replays unchanged.
- Seeded simulations: commanders win 30% to 39% of expeditions (2.11.0: 23%
  to 37%), Ur-Dragon 31% (was 23%); both choices at each evolution step
  within about 6 points. Tools: `tools/evolution-power.mjs`, and the
  expedition harness described in COMBOS-2.13.md.
- Tests: `tests/combos.test.mjs`, `tests/evolutions.test.mjs`, replay test
  extended to pick evolutions.

Not checked yet:

- The evolution panel, Evolve button, chip icons and new card lines in a
  browser (no browser in the build environment).
- Real players: whether the choices read clearly and feel different.

Next:

1. Play a run in a browser on phone and desktop and look at the evolution
   panel and combo report.
2. Open from the 2.11.0 notes, not rechecked or changed here: Blue was the
   strongest bond and Black the weakest, and cost 4 and 5 creatures could
   not reach 3 stars in a run.
3. Decide on spell timing only after a fairness test for async play.

## Text trim

2.13.2, from Logan's note that the game was too wordy next to Clash. Rule:
an icon and a number first; names and explanations go to the accessible
name, a tooltip, or a tap. No rules, balance or save changes.

Done: home, commander select, Planar Gate, collection, progression and
leaderboard, shop and fight HUD, artifact cache, evolution panel, results,
tutorial step, footer notice (one line, opens on tap), dev gallery hidden
outside localhost or `?dev`.

Left as written on purpose: How to play, the color guide body, settings
labels, card info sheets (they are the tap-for-detail layer).

Not checked yet: phone and PC layouts in a real browser; CI screenshots
only. tests/browser.mjs was updated for the new names but is not run in CI.

2.13.4, from Logan on PC: the trim went too far where there is room. At
`(min-width: 1000px) and (min-height: 600px)` (features.css, "Room for
words") short labels come back: `.wide` elements show, `.sr-only.wide-show`
text becomes visible, `.narrow` short forms hide. Phones are unchanged.
Not checked in a real browser yet.

## Polish 2.14

- Dec 18 2026: research on Merge Tactics, TFT, Battlegrounds, Super Auto Pets, Underlords, Backpack Battles, Mechabellum and game-feel writing in `docs/POLISH-RESEARCH-2.14.md`, gaps ranked by player impact.
- 2.14.0 takes gaps 1 to 4: sound on by default with a HUD/home mute button, kill-chain callouts with rising cues, combo pitch steps and crit cue, vibration (Settings switch), results count-up and an end-of-expedition run recap. Playback and screens only; rules unchanged.
- Still open: a real phone check (`?perf=1`). The balance notes (Blue strongest, Black weakest; cost 4/5 rarely reach 3★) were taken up in 2.21.0, below.

## Combat presentation 2.15 (phase 1, rest of it)

- Dec 18 2026: what 2.14 and earlier left out of phase 1, built in 2.15.0 (playback only, rules unchanged): a distinct entrance and winning flourish for every commander (`arena/flourish.mjs`, styles prism, blood, ward, storm, champion, hoard), shields that crack in three stages and shatter, creatures that return climbing out of the ground, a ground ring under commander spell targets, and a draw-back before melee lunges. New cues: shield-break, revive, entrance, commander-win.
- Tests: `tests/presentation.test.mjs` (seed 20 fight: entrances, 11 shield breaks, one return and a bow, with full, Low effects and reduced motion; Skip plays none). Shader warm-up gained the crack-textured bubble, so no program compiles mid-fight.
- `tools/perf-bench.mjs` (headless, CPU only) before vs after: frame CPU p95 1.99 to 1.98 ms (reference), 2.91 to 2.88 (summons), 2.80 to 2.91 (deaths), 2.66 to 2.95 (casts), 2.61 to 2.73 (longest); peak draw calls 143 to 147, 207 to 211, 260 to 270, 244 to 234, 192 to 199; 0 shader programs compiled mid-fight. Not measured on a GPU or phone.
- Known gap: a creature returned during the opening casts (tick 0) is already on the board at the start, so it shows no climb.
- Phase 1 items already covered before 2.15 (feel.mjs, 2.14): hit-stop, shake, knockback, hit flash and lean, death squash and shards, merge beam, finishing-blow slow motion and camera focus, victory confetti, sound with volume and mute, reduced motion and Low effects.
- Next: phase 4 planes (plane scenery, ambient sound, lighting, modifiers), then phase 5 expedition rounds and bosses.

## Planar battlefields 2.16.0 (phase 4)

- Three new battlefields (Ravnica rooftops, Kamigawa neon streets, Theros marble temple), so all six planes have one. Each has its own palette, lighting, ambient life (drizzle, petals, glints), music track and a looping air bed (filtered noise on the music bus).
- Runs fight on their plane's battlefield (Settings > Plane battlefields, on by default; stored only when off). Menus keep the picked battlefield. Only the one battlefield on screen is built.
- Unlocks at player level 7 / 9 / 12, or from the Planar Gate (three new rare rewards with their own Gate islands).
- Tests: tests/planar-fields.test.mjs (plane → battlefield, music, unlock, gate reward; air beds; ambient motion bounds; setting carries over), arena test updated to six. 283 pass.
- Headless counts, `tools/scene-cost.mjs --arena <id>` (390x844@3, round 8, shop calls/tris, fight max calls/tris):

  | arena | high | low |
  | --- | --- | --- |
  | dominaria | 101 / 75.9k, 147 / 83.7k | 70 / 41.3k, 116 / 49.2k |
  | innistrad | 101 / 76.0k, 147 / 83.9k | 72 / 41.6k, 118 / 49.5k |
  | zendikar | 109 / 82.1k, 155 / 89.9k | 74 / 44.5k, 120 / 52.4k |
  | ravnica | 102 / 57.6k, 148 / 65.5k | 71 / 32.5k, 117 / 40.4k |
  | kamigawa | 102 / 69.5k, 148 / 77.4k | 73 / 38.5k, 119 / 46.4k |
  | theros | 101 / 64.5k, 147 / 72.3k | 72 / 35.8k, 118 / 43.7k |

- perf-bench (Dominaria, headless CPU) before → after p95 ms: reference 2.07→2.14, summons 2.99→3.13, deaths 2.84→2.86, casts 2.85→2.88, longest 2.78→2.84; same draw calls and triangles, 0 programs mid-fight. Within run-to-run noise.
- Not seen rendered: no GPU or browser in this sandbox, so the new scenery's look is unchecked by eye. Not checked on a real phone.
- Next: phase 5 expedition depth (round structure, risk-reward encounters, telegraphed bosses).

## Expedition map 2.17.0 (phase 5, first part)

- Rounds now: 1–3 rising rivals, Cache entering 3/5/7, evolution entering 4/7, elite on offer at 4 and 6, rematch at 7, boss at 8. The roadmap's sketch put the Cache on 2/4/6 and the rival showdown on 7; the Cache and evolution schedule stayed where it was, since moving it shifts every balance number measured so far.
- Elite: same rival, same curve, one more 2★ (`ELITE_STARS`), +3 mana if beaten (`ELITE_REWARD`). Optional (flame button under Fight), toggled back freely before the fight. Chosen elites never get replaced by a saved board.
- Rematch: round 7's rival takes the commander of the first rival that beat you (unbeaten: round 6's). Same curve, only the commander changes. Each fight's foe is stored in the save as `foes` (optional; older saves recompute the AI's draw).
- No rules version bump: `simulate` is unchanged, saves load as they are.
- Balance sim, 200 runs per commander, planner:

  | | R4 win | R6 win | R7 win | victory (avg of 6) |
  | --- | --- | --- | --- | --- |
  | usual rivals | 93% | 78% | 70% | 28.4% |
  | every elite taken | 71% | 59% | 70% | 28.2% |

  Taking elites trades life for mana: runs ended by life go up (planner 3.3% → 10.0% on average) while victories hold. Novice: elites are mostly losses (R4 31%, R6 10%), so they're a choice for a strong board.
- Tests: tests/expedition.test.mjs (7). Full suite 290 pass; repo tests 342 pass.
- UI (flame toggle, Elite/Rematch tags, map colors on pips and the home path) is not seen rendered and not browser-tested here: no browser in this sandbox. Not checked on a real phone.
- Next: boss telegraphs (phase 5, second part).

## Boss moves 2.18.0 (phase 5, second part)

- `autobattler/bosses.mjs`: one move per commander (shape, power as a share of each struck creature's full life, icon, color). `BOSS_TIMING` first mark at tick 8, lands 5 ticks later (about 1.15 s at 1×), then every 14 ticks. Round 8 fights last about 37 ticks, so a boss gets about 2 blows, hitting about 2 creatures each.
- Aim: the zone in the enemy's half that covers the most living enemies when marked; ties go to the middle. Damage goes through `dealDamage` as the commander (shields, protection and death triggers apply).
- Only `board.boss === true` with a known `board.bossMove` fights with it. buildOpponent sets it for round 8 from now on, so old replays and the recorded-board pool are untouched: no rules version bump.
- Tuning (planner, round 8 win): 2.17 boss 28%; move added at 4 upgraded creatures 24–25% whatever the move's power; at 3 upgraded creatures 33–35% with weak moves, 30% with the final powers (.33/.24/.36/.27/.48/.24). Upgraded-creature count dominates; the move adds about 14% of the boss side's damage.
- Final sim, 300 runs per commander: planner R8 30%, victories 24.7–34.3% (avg 30.1%); novice R8 2%.
- Stage: marked cells glow and pulse faster until the blow, then flash with rings and a heavy shake; the boss's nameplate shows the move. Counters `data-boss-marks` and `data-boss-blows` on the canvas. Shop: the move chip beside the enemy commander.
- Tests: tests/bosses.test.mjs (6). Not seen rendered and not browser-tested (no browser here). Not checked on a real phone.
- Next: risk-reward encounters, then phase 6 (collection and progression).

## Bargains 2.19.0 (phase 5, last part)

- `autobattler/bargains.mjs`: `BARGAIN_ROUNDS` [2, 5]; the run's seed picks one of four deals per round (`bargainFor`). `state.bargain` = `{ round, id }` while taken, `lost` added when All in loses; cleared by `nextRound`. Saves check the deal matches seed and round.
- Deals: Blood price (−6 life, +3 mana), Forbidden study (−7 life, +4 XP), All in (win +2 mana next round, loss −8 more life), Borrowed mana (+6 mana now, −6 next round). Taking it back refunds while the mana is unspent (and, for XP, while the field still fits the lower level).
- No combat change, no rules bump: server fight checks and recorded boards are untouched.
- Tuning, 200 runs per commander, planner: baseline victory 29.2% avg, out of life 3.2%. Forcing one deal on both rounds: Blood price 33.4% / 10.9% out of life; Forbidden study 33.7% / 12.8%; All in 30.1% / 6.7%; Borrowed mana (6/6, measured at 150 runs) about 28% / 2%. First tries (4 life → 4 mana, 3 life → 4 XP, All in +5/−4) gave +4 to +5 points with almost no extra life outs, so life costs went up and rewards down.
- Random deals, every bargain taken: planner 31.2% victory (R8 32%), out of life 8.2%; novice 1.9% victory (2.0%), out of life 72% (60%).
- Not seen rendered; not checked on a real phone.
- Next: phase 6 (collection and progression).


## Balance 2.21.0

- Dec 29 2026: rules `mana-legends-2.21.0-balance`. Numbers in CHANGELOG 2.21.0. `save.mjs upgradeFrom213` keeps 2.13 runs (pool +4 cost 4, +5 cost 5; resolve settled once; shop rival rebuilt, elite kept).
- Method: `tools/balance-sim.mjs 400` (commanders) and `--planner --color=<c>` per color, 400 runs per commander, same seeds before and after. Tuning went through a wrapper that patched data in memory; final numbers are from the real code.
- Before → after, planner victory: Ur-Dragon 27.5 → 29.7, Edgar 29.0 → 28.5, Atraxa 31.3 → 29.7, Niv-Mizzet 29.5 → 29.7, Rafiq 33.0 → 28.2, Korvold 28.5 → 28.2. R8 30% → 29%. Novice victory about 2% both.
- Color chase before → after: W 25.4 → 27.1, U 31.0 → 28.8, B 26.8 → 27.1, R 28.2 → 27.8, G 27.1 → 25.0. Green trait numbers barely move Green's result (3 variants within 0.2 points), so Green's drop likely comes from stronger rivals (AI boards get the same White and Black buffs). Next: look at Green's cards rather than its trait.
- 3-stars: `CHASE_ROUND` 5, `CHASE_CHANCE` .5 (economy.mjs). With `--chase` (planner keeps and buys 2-star copies): per 1,000 runs cost 1: 93, 2: 91, 3: 27, 4: 2.8, 5: 0 (old rules 88/28/13/0/0). A cost 5 3-star is possible now but was not seen in 1,800 runs: an 8-round run rarely reaches 2-star cost 5. Hunting 3-stars costs the planner about 3 points of victory.
- Tests: tests/chase.test.mjs (3); bonds/artifacts/anticheat/roster updated for the new numbers.
- Not checked on a real phone; numbers are scripted players against the offline AI.
