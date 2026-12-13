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
