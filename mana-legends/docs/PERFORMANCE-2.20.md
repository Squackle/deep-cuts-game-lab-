# Mana Legends 2.20.0 measurements

Compared with Game Lab 2.19.0 at `ad177ee71309e8f4691784aea52a48b0753313b5`. All fixtures use the same CPU-only Linux environment with two virtual CPUs and Node 24.22.3. The renderer, simulator and browser probes measure different things.

## Browser frame intervals

Chromium using software WebGL (SwiftShader), Auto quality, no network, one run at each viewport. Seed 21 merges Llanowar Elves and fields the merged creature before fighting. The sample runs for 6.5 seconds from the fight click or until results appear. The test blocks remote art and the Lab API by design. Readiness means the page exposes arena statistics. The click columns time synchronous handlers, excluding presentation. Long tasks are the browser’s observed tasks over 50 ms during the fight sample.

| CSS viewport | Build | Frames | Frame p50 / p95 / p99 (ms) | Ready (ms) | Buy / Fight click (ms) | Long tasks |
|---|---|---:|---|---:|---|---:|
| 390×844 | 2.19 | 47 | 125 / 260 / 407 | 2265 | 75.7 / 20.2 | 0 |
| 390×844 | 2.20 | 47 | 139 / 213 / 223 | 5103 | 23.5 / 40.3 | 1 |
| 1280×800 | 2.19 | 15 | 445 / 765 / 765 | 1514 | 68.6 / 71.7 | 0 |
| 1280×800 | 2.20 | 22 | 304 / 406 / 501 | 5281 | 53.1 / 77.8 | 0 |

Both p95 intervals fell, but the portrait median rose and both launches took longer. One long task occurred on the new portrait run. The small samples and variable software graphics startup make these observations directional. No page exceptions or missing local assets were recorded. Physical frame rates, warm mobile startup, real touch latency, CDN delivery, GPU time and thermal stability remain unverified.

## Fixed rendering workload

Three.js traversed and submitted each scene to the headless no-op WebGL harness at a synthetic 60 Hz, 390×844 and DPR 3. The CPU columns measure JavaScript work per frame, excluding real graphics execution and browser composition. Two runs per setting use the harness’s upper median for timing percentiles. Count columns compare peaks from the representative run. The fixtures use the same seeds and event streams in both versions.

| Quality and fight | 2.19 CPU p50 / p95 / p99 (ms) | 2.20 CPU p50 / p95 / p99 (ms) | Peak draws | Peak triangles | Canvases painted mid-fight | New programs during combat |
|---|---|---|---|---|---|---|
| High reference | 1.06 / 2.16 / 3.81 | 0.85 / 1.76 / 3.70 | 153 → 140 | 83,558 → 82,198 | 3 → 3 | 0 → 0 |
| High summons | 1.49 / 3.21 / 5.07 | 1.12 / 1.85 / 2.88 | 199 → 169 | 97,008 → 92,026 | 35 → 34 | 0 → 0 |
| High deaths | 1.35 / 2.68 / 5.61 | 1.02 / 1.85 / 3.13 | 261 → 212 | 93,968 → 90,518 | 5 → 7 | 0 → 0 |
| High casts | 1.26 / 2.54 / 4.60 | 0.95 / 1.64 / 2.44 | 219 → 182 | 89,932 → 87,524 | 5 → 6 | 0 → 0 |
| High longest | 1.48 / 2.51 / 4.34 | 1.04 / 1.75 / 2.82 | 211 → 185 | 104,954 → 101,572 | 53 → 53 | 0 → 0 |
| Low reference | 0.71 / 1.48 / 2.56 | 0.52 / 1.21 / 2.07 | 122 → 109 | 49,077 → 47,717 | 3 → 3 | 0 → 0 |
| Low summons | 0.99 / 1.91 / 2.85 | 0.67 / 1.20 / 2.01 | 153 → 128 | 57,563 → 53,421 | 34 → 33 | 0 → 0 |
| Low deaths | 0.84 / 2.55 / 4.93 | 0.60 / 0.99 / 1.47 | 220 → 143 | 56,822 → 51,712 | 5 → 6 | 0 → 0 |
| Low casts | 0.84 / 1.91 / 3.12 | 0.55 / 0.97 / 1.72 | 182 → 130 | 54,244 → 50,456 | 5 → 6 | 0 → 0 |
| Low longest | 0.90 / 1.61 / 2.51 | 0.56 / 0.95 / 1.34 | 163 → 135 | 61,321 → 60,435 | 52 → 53 | 0 → 0 |

## Repeated runs and stress

With forced GC between samples, 180 expeditions produced 1,391 fights. Serializing both boards and replaying each fight reproduced every event and result. Heap after 18 runs was 8.23 MiB, reached 8.84 MiB at 108 runs and ended at 8.32 MiB. The simulator also handled six synthetic stress boards, including 23 live creatures, five deaths on one beat, six revivals in one fight and 88 events on one beat. The soak ran alongside other tests, so timing from that run is unsuitable for release thresholds.

In the ten-fight High rendering run, comparing the same scene five fights apart, heapMB 25.88 → 26.45, geometries 154 → 154, textures 16 → 16, programs 30 → 30, objects 52 → 52.

In the ten-fight Low rendering run, comparing the same scene five fights apart, heapMB 25.01 → 25.63, geometries 149 → 149, textures 14 → 14, programs 21 → 21, objects 52 → 52.

These are short checks for unbounded retention. A longer physical browser session should include repeated trips to the Gate and collection, orientation changes, context loss, backgrounding and fresh runs.

## Reproduce from the repository root

Point PLAYWRIGHT_MODULE at the installed Playwright module and CHROMIUM_PATH at Chrome or Chromium. Keep other work idle during timed samples.

~~~sh
out=$(mktemp -d)
git archive ad177ee71309e8f4691784aea52a48b0753313b5 mana-legends | tar -x -C "$out"
cp mana-legends/tools/frame-probe.mjs "$out/mana-legends/tools/"
for game in "$out/mana-legends" mana-legends
do
  node "$game/tools/frame-probe.mjs" "$out/$(basename "$(realpath "$game/..")")-shots"
  for quality in high low
  do
    node --expose-gc "$game/tools/perf-bench.mjs" --quality "$quality" --runs 2 --json
  done
done
node --expose-gc mana-legends/tools/stress.mjs 180
~~~

The [roster audit](ROSTER-AUDIT.md) gives the separate paired balance experiment. See the [tracker](OVERHAUL-TRACKER.md) for the device test plan.
