# ARCHEMANCY 13.91 — Balance audit and parity pass

Requested by Logan on December 3, 2026 from an outside balance review of a v13.89 Hard Onslaught Confluence run (Autumn, seed 1, Green/Red/Blue towers, Omnath; victory at wave 25 with 5/20 health, 15 leaks). The review's numbers were treated as hypotheses. Each change below has a same-seed or isolated measurement behind it; suggestions without supporting evidence were not shipped.

## Method
- **Isolated bench** (`tools/parity-bench.mjs`): each specialization on the same Confluence pad fires for 60 s at stationary, unkillable targets with the wave-20 enemy scale. This removes placement, combat time, composition and overkill, and reports DPS per 1000 mana invested.
- **Full runs**: a scripted bot plays Hard Confluence, Autumn, seeds 1–4, Omnath, in Regular and Onslaught. A fixed mixed board (Arcanum, Legion Hall, Hex Sanctum, Judgment Spire, two Groves) plus two copies of each of 22 tower specializations: 88 runs per mode per engine, 176 per engine.
- **Late-build window**: the same base, plus one Tier III pair built at wave 18 (Logan built the two Inferno Cannons on wave 20), to compare value per mana at the same upgrade timing.
- **Commander runs**: the same mixed board with Omnath, Krenko, Talrand and Edgar, seeds 1–4, Onslaught.

## Audit findings (no change needed)
- **Burn does not stack.** Each enemy has one burn timer; a new blast only takes over when it would last longer. Two Inferno Cannons on one group do not double the burn.
- **Poison stacks are capped**: 3 stacks (Venom Thicket 6), refreshed, with spread targets only reaching 1 stack.
- **Chronomancer**: each Library pulse takes 0.5 s (Tier IV 0.8 s) off nearby towers' cooldowns, about once every 6–7 s. Two overlapping Chronomancers add up to roughly a 15–25% speedup. That is bounded, so no change.
- **Library draws** only happen while the hand has room. 48 draws from two late Libraries is the expected pace over the last five or six waves.
- **Culling the Weak (Offering)** costs 0 and pays a flat 28 mana per sacrifice. Repeats are limited by troop respawns and by drawing the card again (Grim Discovery costs 35; Infinite Archives recycles one discard per pulse only once the library is empty). There is no infinite loop.
- **DoT scaling is the main late-game outlier.** Burn and poison ticks grow with the wave's enemy health, but direct tower hits do not. In the late window, Tier III Inferno earned 240 damage per mana against 196 for Siege Artillery and 40–55 for direct towers. This is why one Inferno pair could post 307k damage.
- **Three stars did not require killing the final boss.** A leak costs 1–3 health, so a run could leak the final boss and still finish at 18+ health. Fixed below.
- **Commander max health uses one curve.** Health is reset each wave to base × enemy scale^0.48 (`late(.6)`). The older `late(.4)` step in `scaleCommander` is overwritten in the same call, so it has no effect. Left as is; noted for cleanup.

## Changes
| Change | Evidence (before → after) |
| --- | --- |
| **Inferno Cannon** burn ticks deal 88% (`INFERNO_BURN`). | Isolated, wave 20, Tier III vs 6 raiders: 1566 → 1422 DPS/1000 mana. Still the best crowd option, ahead of Siege Artillery at 1235. In full runs Inferno boards hold 92 vs 96 damage per mana. |
| **Endless Reflections** now reflects the *copied* attack (it used to reflect the Mirrorworks' own weaker shot, contradicting the card text). Reflection 55% → 66%, plus 20% damage. | Isolated Tier IV beside a Judgment Spire: 358 → 668 DPS. Alone, Tier III: 80 → 101 per 1000 mana. Full runs: Endless Reflections boards average wave 19.5 → 21 and 7 → 16 damage per mana. Still the weakest tower when alone, so place it beside an attacker. |
| **Doom Sigil** (Hex Sanctum B): +50% damage (was +30%), +80% vs bosses (was +35%). | Single Titan, Tier IV: 151 → 268 per 1000 mana, matching Titan Slayer (268). Crowds stay far behind Spreading Curse (157 vs 521). Full runs: 26 → 39 damage per mana, average wave 21.5 → 22.75. |
| **Fireball** costs 55 mana (was 70). | 6 raiders, wave 20: 108 → 137 damage per mana, against Pyroclasm's 173. It is still the burst option (instant, no delay before damage). |
| **Make a Stand** heals 40 and wards 30, scaled by the same curve as troop health. | It used flat values while troops scale. At wave 20 a troop now gets about 4× the heal and ward. |
| **Commanders step back** when the next boss smash would finish them. If no troop line stands behind, they fall back 120 along the road. This ends the hold, so it never creates permanent blocking. | Commander deaths over 16 runs: 74 → 49 (Talrand 56 → 6). Fortress health across those runs: 123 → 141. |
| **Final boss must die for three stars.** If the last wave's named boss (not a Primeval Titan) escapes, the victory tops out at 2 stars. The end screen says why. | Rule check against Logan's request. |

## Tested and not shipped
- **+20% commander health, +15% commander attack, 15% boss-damage reduction** (each tested separately). None of them changed commander deaths (each commander still died about once per boss) or outcomes. The deaths came from repeated smashes while the commander held its ground, so a numbers buff only delays them. The retreat rule addressed the cause.
- **Venom Thicket**: kept. In the bench it is the strongest single-target ground option (568 per 1000 mana vs a Titan at Tier III) and weaker in crowds. That is a clear role.
- **Absolute Winter**: kept. Its slow already applies to magic-immune enemies (the slow lands even when the hit is fully resisted). Bosses ignore roots by design, and a stronger boss slow is limited by whole-number boss speeds (4–6). Changing that needs fractional movement, which would break replays.
- **Mana Nexus**: kept; farms are capped per wave. Primal Stampede and Aether Archon: kept as benchmarks.

## Overall difficulty (same seeds, Hard Confluence, 88 runs per mode)
| Mode | 13.90 wins / total health | 13.91 wins / total health |
| --- | --- | --- |
| Onslaught | 31 / 328 | 29 / 315 |
| Regular | 64 / 860 | 64 / 815 |

Hard got about 4–5% tighter for the bot, mostly from the Inferno change. Starting resources, Tier IV costs, kill income, boss health, wave lists and Onslaught timing are unchanged.

## Limits
- The bot plays fixed build orders and casts spells crudely. It measures relative value between options, not human win rates.
- Only Confluence was used for the full runs. The isolated bench does not depend on the map.
- Troop towers are not compared in the isolated bench (troops have to walk to and block the road). Compare them in full runs.
- SAVE_FORMAT stays 1. Old saves load. A replay recorded on 13.90 or earlier plays out differently under 13.91 (as with every rules version).
