# Mana Legends performance notes

See the [2.20.0 comparison against 2.19.0](PERFORMANCE-2.20.md) for the latest browser and headless measurements.

The goal is no lag on phones. The 2.12 work (batched bases, gems and health
bars, Graphics levels, the developer overlay and repeatable stress fights) is
first; the 2.9.3 notes follow. Older measurements are in
[PERFORMANCE-2.2.md](PERFORMANCE-2.2.md).

## 2.13.1: damage numbers painted during the intro

Same harness and limits as 2.12 below: Node with the fake WebGL context, no
browser, no GPU, no phone. A floating damage or heal number is a canvas the
first time its text is shown. 2.13.1 reads the fight's events in
`arena.play()` and paints its first 40 distinct numbers during the 4 s intro,
one every 40 ms, and uploads each texture. Canvases painted after the intro,
High, one run (`--runs 1`):

| Fight | Before (2.13.0) | After (2.13.1) |
| --- | --- | --- |
| Reference | 32 | 12 |
| Most summons | 63 | 41 |
| Simultaneous deaths | 11 | 0 |
| Most casts | 21 | 6 |
| Longest fight | 65 | 54 |

The total per fight barely changes; the work moves into the intro. Ten fights
in a row stay between 16.4 and 21.5 MB of heap (the text cache is capped at
64). Whether this removes a visible hitch on a phone has not been checked.

## 2.12: what was measured, and what was not

The build environment still has no browser and no GPU (a browser download is
blocked there), so **nothing in this section is a phone, a real GPU or a real
frame rate**, and there are no screenshots. Every number comes from
`tools/perf-bench.mjs`, which runs the real arena in Node against the fake
WebGL context in `tools/headless-gl.mjs` at phone size (390×844 at 3×):
three.js walks the scene and counts every draw, nothing is drawn.

- **cpu** is main-thread JavaScript time per frame in Node, median of three
  runs. A phone runs the same code several times slower; compare runs with
  each other, never with a 16.7 ms budget.
- **upd / rnd** split that time into the stage's own update (animation, effects,
  health bars) and three.js rendering (scene walk, state changes, draw issue).
- **calls** are draw calls per frame, average/peak, shadow pass included.
- MSAA, shadow-map size and resolution (where Balanced differs from High) cost
  GPU time and fill rate, which this harness cannot see.

`node --expose-gc mana-legends/tools/perf-bench.mjs [--scenario all|reference|summons|deaths|casts|longest|marathon] [--quality high|balanced|low] [--batch 0] [--runs 3]`

### Stress fights

Fixed round 8 boards and fight seeds, so the fight and its events are the same
every run (`--find` repeats the seed search):

| Scenario | What it stresses |
| --- | --- |
| reference | the board used since 2.2 (777 v 4242, seed 99) |
| summons | the most tokens summoned in one fight (Innistrad, so dead creatures also rise again) |
| deaths | the most creatures dying within two ticks, with resurrections |
| casts | the most spells and abilities cast |
| longest | the most events, about 1,000 in one fight |
| marathon | ten fights back to back in one arena, with heap and GPU-resource counts |

### Before and after, High

Before is the same code with `--batch 0`, which draws exactly as 2.11.0 did.

| Scenario | calls avg/peak | cpu p50 | cpu p95 | cpu p99 | frames over 4 ms | rnd p50 |
| --- | --- | --- | --- | --- | --- | --- |
| reference | 170/218 → 98/131 | 1.53 → 1.29 | 2.63 → 2.24 | 3.35 → 2.85 | 13 → 5 | 1.20 → 0.97 |
| summons | 249/307 → 131/170 | 2.02 → 1.84 | 3.22 → 3.00 | 4.25 → 4.05 | 32 → 21 | 1.67 → 1.38 |
| deaths | 217/317 → 119/202 | 1.78 → 1.78 | 3.42 → 2.91 | 4.49 → 3.88 | 23 → 11 | 1.46 → 1.33 |
| casts | 226/307 → 128/191 | 1.88 → 1.60 | 2.99 → 2.77 | 3.80 → 3.77 | 15 → 17 | 1.52 → 1.20 |
| longest | 291/348 → 141/176 | 2.27 → 1.96 | 3.24 → 3.21 | 4.21 → 4.02 | 101 → 83 | 1.87 → 1.45 |

### Before and after, Low (battery saver)

| Scenario | calls avg/peak | cpu p50 | cpu p99 | rnd p50 |
| --- | --- | --- | --- | --- |
| reference | 130/178 → 67/100 | 0.86 → 0.74 | 2.00 → 2.06 | 0.63 → 0.48 |
| summons | 193/248 → 90/126 | 1.34 → 1.04 | 2.75 → 2.39 | 1.00 → 0.68 |
| deaths | 165/265 → 81/163 | 1.08 → 0.94 | 2.67 → 2.53 | 0.79 → 0.60 |
| casts | 173/255 → 88/153 | 1.20 → 1.06 | 2.86 → 2.51 | 0.88 → 0.68 |
| longest | 224/275 → 93/124 | 1.46 → 1.08 | 2.76 → 2.23 | 1.09 → 0.68 |

Balanced draws the same as High in this harness (98/131 on the reference
fight, cpu p50 1.26 ms); its savings are on the GPU side.

Every scenario on every level: 0 shader programs compiled mid-fight. Triangles
are unchanged (81k–107k High, 46k–62k Low). Max single-frame times (6–16 ms in
Node) are isolated: the frames that build summoned figures during the fight
intro, the first tick of a long fight (about 45 events at once), and garbage
collection. Timings in Node vary by roughly ±10% between runs.

### Memory over ten fights

`--scenario marathon`, High, with garbage collection forced between fights:
JS heap 19.9–22.8 MB with no upward trend; geometries rise to 155 by fight 5
(cached figure parts) and stay there; textures 2, shader programs 28 (22
before; the batches add their own), scene objects 72–84. Low and Balanced
look the same.

### What changed in 2.12

- **Instanced bases, gems and health bars** (`arena/batch.mjs`). Each
  creature's shadow disc, toon base, rim, team ring, color gems and four
  health-bar sprites used to be one draw each. They stay in the scene graph
  as invisible stand-ins (layer 31), so animation, picking and fades are
  unchanged; after the frame's matrix update each batch copies the visible
  stand-ins into one `InstancedMesh` (sprites become camera-facing quads,
  sorted back to front). The selected creature's team ring is drawn on its own
  so it can pulse. `scene.matrixWorldAutoUpdate` is off and the loop updates
  matrices once per frame. A batch that is empty at the start draws one
  zero-size instance once, so its shader compiles before the first fight.
- **Graphics levels.** Auto (default), High, Balanced, Low. Auto picks Low
  after a remembered step-down, Balanced on iPhone and iPad (Safari reports a
  capped core count there, so the count says nothing) or when the device
  reports 4 GB of memory or less, Low on four cores or fewer elsewhere,
  otherwise High. Balanced: MSAA, 512 px shadow map, pixel ratio cap 1.5
  (900k pixels on phones), idle at 24 fps. Low has no MSAA.
- **Fog follows the camera.** On a short phone screen the fitted camera stands
  about twice as far back as on a PC; fog near and far move back by the same
  distance (`fogFor` in stage.mjs), so the field is never washed out.
- **Planar Gate and menu showcases** draw near the screen's density (up to 3x
  on High, 2x on Low), outside the phone pixel budget, since they draw one figure.
- **Hysteresis.** The step-down rule is unchanged (median over 40 ms for
  2.5 s). A remembered step is given back only after about 20 s of fight
  frames with a median under 20 ms, never in a session that stepped down,
  and at most once per device (`drops` in the saved step), so a device cannot
  flip between levels. The rise takes effect on the next arena build.
- **Frame-time percentiles** (`makeSampleRing` in `arena/perf.mjs`): the
  stage keeps the last 240 frame intervals, update times and render times
  in typed arrays with no per-frame allocation; `stats()` reports p50/p95/p99.
- **Developer overlay** (`arena/perf-overlay.mjs`): `?perf=1` only. Reads
  `stats()` four times a second; adds the JS heap where Chromium reports it
  and long tasks over 50 ms where the browser supports that.
- **Determinism.** The fight is simulated before playback and the stage only
  shows events. `tests/stage.test.mjs` plays one fight on High, Balanced,
  Low and at 15 fps with the automatic step-down on, and checks that the
  applied events are identical and that simulating again gives the same result.

### Still to do

- **Check it on real devices.** Open the game with `?perf=1`, play a fight,
  then compare with `?perf=1&batch=0`. A Chrome DevTools performance trace on
  an Android phone would show GPU and fill-rate costs this harness cannot.
- A visual check of the batched bases, gems and health bars, above all fades,
  the selected-creature pulse and health bars overlapping figures.
- The intro spike: summoned figures are built one per frame during the
  intro, and a long fight's first tick applies about 45 events at once.
- Floating damage numbers paint 30–90 canvases per fight. 2.13.1 pre-paints
  a fight's first 40 distinct numbers during the intro (see below); long
  fights still paint some mid-fight.
- Adaptive resolution inside a fight (today the pixel ratio changes only by
  automatic step).
- Whether Auto's thresholds (cores, memory, 40 ms down, 20 ms up) suit real
  phones.

---

# 2.9.3 notes

This round of work cut what the 3D arena asks of the GPU and the main thread.

## How it was measured, and what was not

There is no browser or GPU in the build environment. `tools/headless-gl.mjs`
runs the real arena (`arena/stage.mjs`) in Node against a fake WebGL context:
three.js walks the scene, builds programs and counts every draw call, but
nothing is drawn. So draw calls, triangles, shader programs, canvases created
and the pacing of frames are measured. **Frame rates, GPU time, fill rate and
the visual result are not.** Nothing here has been timed on a real phone yet,
and the batched figures need a look in a real browser.

`node mana-legends/tools/scene-cost.mjs [--quality high|low] [--lite 0|1|2] [--wide] [--seeds 777,4242] [--round 8]`
prints the numbers below for one round 8 fight between two AI boards (5 v 5
plus commanders) at phone size (390×844 at 3×). Its `cpuMs` is Node-side
time per frame with WebGL stubbed out; it is noisy and only for comparing runs.

## Results, round 8, phone size

Reference board (`--seeds 777,4242`), before → after:

| | High | Low (Battery saver) |
| --- | --- | --- |
| Shop, draw calls | 338 → 162 | 211 → 121 |
| Fight, average draw calls | 422 → 203 | 281 → 157 |
| Fight, peak draw calls | ~490 → 241 | ~340 → 193 |
| Canvases painted during a fight | 171 → 50 (fewer on a repeat) | same |
| Shader programs compiled mid-fight | 2–3 → 0 | same |

The pixel ratio is unchanged (2 on High, 1.25 on Low at this size) unless
the automatic step-down below lowers it. Peak draw calls on three other boards (11/99, 5/8, 31/64), High: 580, 541, 472
before; 327, 280, 251 after. Triangles are unchanged (~85k High, ~47k Low).

Startup: the menus' module graph (`autobattler/app.mjs` and its static
imports) went from 1213 KB to 436 KB because it no longer pulls in three.js.

## What changed

- **One draw per figure** (`arena/figures.mjs`). A figure was one mesh per
  bone: about 9.7 meshes and 8 shadow casters each. Each blueprint is now baked
  once into a body and a glow geometry tagged with bone indices and drawn as a
  rigid skin through three.js's skinning path, with a small bone texture filled
  from the bones' matrices once a frame. Bones are still plain groups, so
  posing, `muzzle()` and every caller are unchanged. Painted faces keep their
  own mesh. Now 2.75 meshes and 1.9 shadow casters per figure.
  `tests/figure-batch.test.mjs` runs the skinning shader's math on the CPU and
  checks every vertex of every card, tier and artifact in four poses against
  the old per-bone figure. `?parts=1` in the URL turns batching off.
- **Frames on demand** (`arena/perf.mjs`, the stage loop). Fights, portraits,
  the gate and the relic glow render every frame; an idle shop renders at
  20–35 fps; a menu over the board, a hidden tab or a stopped arena renders
  nothing; with reduced motion the board renders only when something changes.
  Shadow maps update every other frame when idle and every frame in fights.
- **Automatic step-down.** While Graphics has never been picked in Settings,
  the stage watches frame intervals during fights. If the median frame stays
  over 40 ms for 2.5 s (after a 1 s warm-up, ignoring stalls over 250 ms) it
  steps down: step 1 drops shadows and outlines and caps the pixel ratio at
  1.25, step 2 caps it at 1. The step is saved under
  `localStorage['mana-legends-auto-graphics']` (kept out of the run save), a
  toast says so once, and picking any Graphics option in Settings clears it.
  Shadows are switched off after the fight ends, not during it.
- **Fewer draws in effects.** The attack beams and target rings are gone
  (2.9.4), so a strike adds no draws of its own. Projectiles and claw swipes
  share geometry.
- **No new canvases or shaders mid-fight.** Floating numbers reuse painted
  textures (64-entry cache). Shader variants that first appeared mid-fight
  (the plain health-bar sprite, two-sided glows, lightning's line) compile on the arena's first frame. Summoned creatures' figures are
  built during the fight intro, one per frame.
- **Less main-thread work per frame.** Pooled particles and in-place list
  compaction instead of per-frame arrays; one canvas layout read per frame
  instead of several; no DOM queries for pair rings except when the board
  changes; the mana flask reads its size once per animation instead of every
  frame (240 → 2 reads per slosh).
- **Startup.** The arena list moved to `arena/arena-list.mjs`, so the menus
  start without three.js. `index.html` modulepreloads the 16 modules the 3D
  arena needs, so they download alongside `app.mjs`; `tests/perf.test.mjs`
  keeps that list in step with `stage.mjs`'s imports.

## Kept working

Reduced motion, Low effects, Battery saver, the WebGL-lost flat board and the
`stats()` hook. `tests/stage.test.mjs` plays full fights headlessly on both
settings with draw-call budgets, checks idle pacing, pause and hidden tabs,
the step-down, the Settings override and that no shader compiles mid-fight.

## Not yet done or measured

- Real-device frame rates and GPU time; whether the 40 ms threshold is right.
- A visual check of batched figures (fades and ghosts now blend as one mesh,
  so overlapping parts of a half-faded figure may look slightly different).
- When the step-down turns shadows off after a fight, the lit shaders
  recompile once on the next frame (in the shop, not mid-fight).
- Health bars (4 sprites per creature) and base rings are still one draw each;
  they are the next largest draw-call cost. (Done in 2.12, above.)
