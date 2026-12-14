# Color bonds · Game Lab release notes

The release uses `mana-legends-2.4.0-bonds`. The release PR records the exact source revision. Play from either [the Game Lab menu](https://deep-cuts-game-lab.pages.dev/) or [Mana Legends](https://deep-cuts-game-lab.pages.dev/mana-legends/).

## Design

The opening shop offers a pair. Keep a matching one-star pair and the second shop offers a third copy when the pool allows it and the shop is unlocked. Inspect an offer to see its expected effect. Fill board uses empty slots and leaves the existing formation in place. Undo reverses placement without refunding purchases, restoring sold creatures or changing shop rolls.

Three matching creatures of a single rank merge. Two fielded stars activate one combination bonus. A two-star creature keeps its bond even if it stands alone. Each star adds one pip to **each** roster color for the separate 2/4/6 tiers. Two different colors on one one-star creature still count as one star for the bond. Commanders, summoned tokens and the bench never change that combination. The Ur-Dragon adds one tier pip per fielded color.

The five single-color plans emphasize protection, timing, drain, immediate pressure and growth. All ten pairs, ten trios, five four-color groups and the five-color team have distinct rules. For example, blue-red rewards casts with extra bolts and black-green heals survivors when an ally falls. The guide and fight use the same [definitions](../autobattler/bonds.mjs). The [commander table](../README.md#commanders) explains all six strategies.

## Design references

- [Merge Tactics introduction](https://supercell.com/en/games/clashroyale/blog/release-notes/june-update-2025/) and [Season 12](https://supercell.com/en/games/clashroyale/blog/release-notes/merge-tactics-season-12/) informed the short planning phase, readable team triggers and distinct leader strategies.
- [Triple Town](https://store.steampowered.com/app/209950/Triple_Town/) informed the visual progression from a pair to a three-copy merge. [Super Auto Pets](https://store.steampowered.com/app/1714040/Super_Auto_Pets/) informed the focus on shopping, positioning and watching a fight.
- Wizards’ [Mechanical Color Pie](https://magic.wizards.com/en/news/making-magic/mechanical-color-pie-2021) informed the themes. The [Comprehensive Rules](https://media.wizards.com/2026/downloads/MagicCompRules%2020261106.txt) effective November 6, 2026 distinguish one color from multiple colors in 105.2a–b and define Commander color identity for deck construction in 903.4. The roster uses Scryfall’s `color_identity` field. Any commander can recruit any creature here. The effects, names of bonuses, timing, thresholds and percentages are original auto battler rules. This release changes no card data and makes no Oracle interaction claims. No Gatherer or Forge interaction comparison was performed.

## Reproducible balance check

Run `node tools/balance-sim.mjs 200` and repeat with `--practice` from the game folder. Each cell is the victory rate over 200 seeded runs against local AI, for 4,800 runs in total. The novice buys in shop order without leveling or rerolling. The planner manages interest, levels, merges and positioning.

| Commander | Expedition novice | Expedition planner | Practice novice | Practice planner |
| --- | ---: | ---: | ---: | ---: |
| The Ur-Dragon | 0.5% | 39.5% | 45% | 100% |
| Edgar Markov | 1% | 35.5% | 49% | 100% |
| Atraxa | 0% | 38% | 42.5% | 100% |
| Niv-Mizzet | 0.5% | 44.5% | 52.5% | 100% |
| Rafiq | 0.5% | 31% | 38.5% | 100% |
| Korvold | 0% | 48% | 41.5% | 99.5% |

These scripts measure specific buying habits. They cannot predict human win rates. Test the round-four difficulty jump with first-time players and watch the gap between Rafiq and Korvold. Practice deliberately leaves time to experiment and awards nothing.

## Verification and release boundary

- Follow the [verification commands](../README.md#verification). Tests cover all color combinations, tiers, signature abilities, deterministic server replay, duplicate identifiers, movement, opening offers, migration and large results. The browser suite covers desktop, emulated touch, rotation, reduced motion, WebGL, unavailable remote artwork, the flat field, shop previews, merges, placement, undo and reload.
- Exercise both local catalog paths with `scripts/lab-catalog-browser.mjs`. Verify desktop, mobile and short landscape layouts through round two. Real iOS Safari and Android GPU performance still need device testing.
- Saves using 2.2 and 2.3 rules migrate in place. An old settled fight advances once. Oversized results reconstruct from the boards and the seed. Explicitly incompatible board versions are rejected. Legacy boards without a version are accepted for unranked Lab play. The simulator derives bonuses itself.
- Keep the existing unranked Lab service isolated. See [multiplayer trust](MULTIPLAYER-TRUST.md) for the limits of board verification. Public promotion requires separate approval and website integration review, the exact tested Lab SHA, verification of the [art permissions](ASSETS.md) and a decision on storage and score validation. No website deployment or ranked integration is part of this release.
- Prefer a forward fix for a save issue. For an emergency rollback, preserve 2.4 saves and revert this release through a Lab PR. The baseline is `32b1b2746ede131408da8d3093956d26ea99076a`. The 2.3 client cannot resume 2.4 saves.
