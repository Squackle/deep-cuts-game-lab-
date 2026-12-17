# Mana Legends performance notes (after 2.9.3)

The goal is no lag on phones. This round of work cut what the 3D arena asks of
the GPU and the main thread. Older measurements are in
[PERFORMANCE-2.2.md](PERFORMANCE-2.2.md).

## How it was measured, and what was not

There is no browser or GPU in the build environment. `tools/headless-gl.mjs`
runs the real arena (`arena/stage.mjs`) in Node against a fake WebGL context:
three.js walks the scene, builds programs and counts every draw call, but
nothing is drawn. So draw calls, triangles, shader programs, canvases created
and the pacing of frames are measured. **Frame rates, GPU time, fill rate and
the visual result are not.** Nothing here has been timed on a real phone yet,
and the batched figures and instanced beams need a look in a real browser.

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
- **Fewer draws in effects.** All attack beams are two instanced meshes
  instead of two meshes per beam. Projectiles and claw swipes share geometry.
- **No new canvases or shaders mid-fight.** Floating numbers reuse painted
  textures (64-entry cache). Shader variants that first appeared mid-fight
  (the plain health-bar sprite, two-sided glows, lightning's line, the beam
  shader) compile on the arena's first frame. Summoned creatures' figures are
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
  they are the next largest draw-call cost.
