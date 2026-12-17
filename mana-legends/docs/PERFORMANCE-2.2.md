# Mana Legends 2.2 performance notes

## What was measured, and what was not

All numbers come from `window.__manaLegends.stats()` in headless Chromium using **SwiftShader**, a software WebGL renderer that runs on the CPU. SwiftShader frame rates (10–24 fps here) say nothing about a real phone or GPU. They are left out on purpose. Draw calls and triangles do not depend on the renderer, so they are the comparable numbers. **2.2 has not been timed on real phones.** That needs a person with devices before any public promotion.

Targets from the brief: 60 fps on capable devices, 30 fps on low-end phones. Not yet verified.

## Scene cost (per rendered frame, during a fight)

| Scene | Graphics | Draw calls | Triangles |
| --- | --- | --- | --- |
| Home / empty field | High | 47 | 61k |
| Round 1 fight, 2–4 creatures and tokens a side plus commanders | High | 318–457 | 191k–264k |
| Round 1 fight, 2–4 creatures and tokens a side plus commanders | Battery saver | 178–218 | 80k–107k |
| Round 8 boss, 7 v 7 plus commanders (worst case) | High | 736–756 | 386k–394k |
| Round 8 boss, 7 v 7 plus commanders (worst case) | Battery saver | 463–495 | 197k |

Measured at 1280×800 and 844×390; the ranges cover both sizes and different seeds. The worst-case fight was seeded from AI boards at round 8 (`buildOpponent(777, 8)` against `buildOpponent(4242, 8)`).

## 2.3: sculpted figures

2.3 replaced the primitive-built figures with sculpted ones (`arena/sculpt.mjs`). Triangles per figure went up and draw calls went down. A fix to a double draw (see below) accounts for most of the drop in draw calls. Same method and seeds as above.

| Scene | Graphics | Draw calls | Triangles |
| --- | --- | --- | --- |
| Round 1 fight, 3–4 a side plus commanders | High | 295–301 | 509k–520k |
| Round 8 boss, 7 v 7 plus commanders (worst case) | High | 609–629 | 750k |
| Round 8 boss, 7 v 7 plus commanders (worst case) | Battery saver | 308–327 | 265k |

The round 1 rows are 1280×800 only; the round 8 rows cover both sizes.

- **Per figure** (average over all 36): about 12k triangles for the surface on High, 6.6k for the ink shell, and 7.4k on Battery saver. A unit test keeps the High average under 15k and every figure under 36k.
- **Double draw fixed.** The figure material is transparent (for fades and the ghost) and double-sided (for wings and capes). three.js draws such materials twice, back faces first. It now draws them in one pass (`forceSinglePass`). 2.2 had the same double draw.
- **Cheaper outlines and shadows.** The ink outline is a coarse sculpt of the same shape grown by the outline width, at about half the triangles of the surface. With outlines on, that shell casts the shadow, so the shadow pass draws the coarse shape too.
- **Battery saver detail.** Battery saver sculpts on a coarser grid (0.042 instead of 0.03) and builds no outlines, since it doesn't draw them.
- **Sculpting cost.** All 36 figures sculpt in about 2 s of CPU in Node. That work runs in a background worker, which starts with the commander, the board and the shop. A figure the worker hasn't reached yet is sculpted on the main thread when first shown.
- **Triangles still need a device test.** High has about 1.9× 2.2's triangles in the worst case. That should be fine on current phone GPUs, but it is unmeasured on real devices.

## What keeps it in budget

- Each figure merges its parts into one indexed geometry per moving bone, with vertex colors and one shared toon material. 2.2 also folded each bone's "thin" parts into the same mesh (they shared the material), saving one draw call per such bone.
- Battery saver turns off shadow maps (the shadow pass roughly doubles figure draw calls) and ink outlines, and caps the pixel ratio at 1.25 instead of 2.
- Low effects removes flashes and most particles.
- Floating damage numbers are capped: at most three small numbers per creature and fourteen on the field at once. This was a readability fix (late fights stacked numbers into an unreadable pile) that also limits text sprites.
- Reduced motion resolves fights at once and renders only the settled board.
- Losing the WebGL context switches to the flat board instead of a black canvas.

## Known costs not addressed

- A full round 8 fight is about 750 draw calls on High. A mid-range phone may fall below 60 fps there. Options for later: instancing the shared bases and HP bars, merging figure bones that never move, or an automatic switch to Battery saver when frame times stay high.
- The canvas re-renders every frame while the page is visible, including in the shop. Idle throttling would save battery.
