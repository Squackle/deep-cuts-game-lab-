# Mana Legends overhaul tracker

Progress on the master development and performance overhaul, one section per
workstream. Each section is kept by the work that owns it; add a section for
new work rather than editing another one.

## Performance (priority zero)

Status: first pass in 2.12.0 (pull request open, not live yet).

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
2. Spread the fight-intro work (summoned figure builds, a long fight's first
   tick) and pre-paint common damage numbers.
3. Adaptive resolution within a fight, tuned from real-device numbers.
