# Low-poly figures, 50 creatures and artifacts · Game Lab release notes

2.7 changes the rules: twenty new creatures, artifacts and a shop that leans toward the creatures you hold. The rules version is `mana-legends-2.7.0-artifacts`. A run saved by 2.4 to 2.6 (`mana-legends-2.4.0-bonds`) upgrades in place: its shared pool gains the new creatures, it holds no artifacts, and a run saved between a fight and the next round is settled first. The release PR records the exact source revision.

## What changed

- **Low-poly figures.** `arena/figures.mjs` builds every figure from a few dozen plain low-poly shapes with flat shading (Lambert, `flatShading`), per-vertex color gradients and faces painted onto the head as a small canvas texture (decals). `arena/sculpt.mjs` keeps only the signed-distance descriptions of the shapes: `Kit({ figure: true })` uses them to delete triangles buried inside another part of the same bone, so a figure carries no hidden geometry. A creature is 266 to 1,181 triangles (about 710 on average) and a commander 867 to 1,225. The background sculpting worker (`arena/sculpt-worker.mjs`) and the `hero` detail level are removed, and the menus use the battle models. Scenery uses the same kit with smooth shapes and an ink outline.
- **Twenty new creatures** in `autobattler/game-data.mjs` (50 in all), each with a recipe in `arena/recipes.mjs`, an artist in `autobattler/artists.mjs`, a role in `autobattler/roles.mjs` and a printing in `docs/scryfall-printings.json`. Colorless artifact creatures have `colors: []` and add no pips. A new `jelly` body plan draws Man-o'-War, and the serpent plan takes `girth` and `plating` for Wurmcoil Engine.
- **New abilities** in `autobattler/simulate.mjs`, with text from `autobattler/cardtext.mjs`: `grow`, `enter_heal` for the whole team, `spawn_on_cast`, `tax`, `artifact_buff`, `gear_shield`, `counter`, `treasure_death`, `enter_slay`, `regrowth`, `foe_death_token`, `death_split`, `enter_buff` for the whole team, and `persist` on enter abilities. Tokens made during a fight (`autobattler/tokens.mjs`) are capped at 12 per side and arrive as `spawn` events, which the stage, life trackers and fight stats all read. Treasure is reported per side in `result.treasure` and pays at most `TREASURE_CAP` (4) mana next round.
- **Artifacts** (`autobattler/artifacts.mjs`). The Cache opens at the start of rounds 3, 5 and 7 (`CACHE_ROUNDS`) with three seeded offers, never one already held. A run holds at most `MAX_ARTIFACTS` (3). `fight()` refuses while a pick is waiting. Equipment is `unit.gear` on one creature: `equip` and `unequip` in `autobattler/economy.mjs` move it, merges carry it to the merged creature (preferring a fielded copy's), and selling returns it to the rack. Relics stay in `state.artifacts` and reach a fight as `board.relics`. Sol Ring adds 1 mana a round and Mind Stone 1 XP; Arcane Signet and Jeweled Lotus speed up the commander's spells. Lightning Greaves' shroud stops enemy abilities and commander spells from choosing the creature, and Sword of Fire and Ice halves red and blue damage.
- **Interface** (`autobattler/app.mjs`, `lobby.css`). The Cache opens as a dialog the first time a round with one is shown (after a phone is turned sideways), and the Fight button becomes "Cache ✧" until a pick is made. The rack sits under your commander: equipment chips drag onto a creature on the field or bench (`dropAction` in `autobattler/drag.mjs` has a `gear` source and an `equip` action), or tap a chip and then a creature. Loose equipment pulses. The enemy's artifacts show under its commander and open an info card. An equipped figure shows the equipment's icon beside its stars on its base (`rankLabel` in `arena/stage.mjs`), and bench slots show it as a badge. How to play and the Collection cover artifacts.
- **Artifact models** (`arena/artifact-models.mjs`). Nine low-poly models built with the figures' kit (`propBlueprint` in `arena/figures.mjs`), 140 to 346 triangles each, flat-shaded with the same color gradient, metal sheen and full-bright gems. The stage shows each side's artifacts over up to three stone plinths in front of its dais (`setArtifacts`), turning slowly, and lights one for about a second when it is used (`glowRelic`): an emissive wash in the artifact's color, a halo, a twirl, sparks, and a spark streaking to the creature or commander it powered. Uses are read from the fight's events, so the rules are untouched: a wearer's melee or ranged `damage` (at most once every 1.6 seconds per artifact), Skullclamp's `treasure`, the Sword's protection `ability`, each `commander` cast for Arcane Signet and the first for Jeweled Lotus, and Lightning Greaves at the start. The app lights Sol Ring and Mind Stone when a round begins and splits Sol Ring's mana into its own blip from the ring (`artifactPoint`), and lights equipment as it is equipped (`pulseArtifact`). Transparent tap targets over the plinths open the artifact's card; the rack chips stay the keyboard and screen reader route. `buildArena` takes `clear` spots, and scenery skips them. Reduced motion keeps the glow but drops the motion and sparks; low effects drop the sparks.
- **AI opponents** (`opponentArtifacts`) take only artifacts that change a fight, open each Cache a round after the player (`opponentArtifactCount`: none until round 4, two from round 6) and carry three at the boss. Equipment goes on their strongest creatures.
- **Shop lean.** `offerFrom` weights a creature the player holds below 3★ by `FAMILIAR_WEIGHT` (3) within its cost. It still takes one random number per offer, so a shop with nothing held rolls exactly as before, and copies still come from the shared pool.
- **Fixes.** During a replay the life pill showed life plus the loss, which overshot when life hit 0; it now shows the life you had going in. Buttons in the info card wrap instead of squeezing.

## Balance

Run `node tools/balance-sim.mjs 200` and repeat with `--practice` from the game folder. The scripted novice takes the first card in each Cache, and the planner takes the Sword, then the Warhammer, then Bonesplitter, then the spell relics; both put equipment on their strongest fielded creature. `--no-artifacts` skips the player's Caches. Victory rate over 200 seeded runs per commander:

| Commander | 2.6 planner | 2.7 planner | 2.6 practice novice | 2.7 practice novice |
| --- | ---: | ---: | ---: | ---: |
| The Ur-Dragon | 39.5% | 34.5% | 45% | 34% |
| Edgar Markov | 35.5% | 33% | 49% | 40.5% |
| Atraxa | 38% | 41% | 42.5% | 46% |
| Niv-Mizzet | 44.5% | 32.5% | 52.5% | 38% |
| Rafiq | 31% | 30.5% | 38.5% | 34.5% |
| Korvold | 48% | 44% | 41.5% | 30.5% |

The expedition novice wins 0–0.5% of runs in both versions, and the practice planner 97.5–100%.

What moved the numbers, planner victory range across the six commanders at 100 runs each:

| Setup | Planner |
| --- | ---: |
| 2.7 creatures, no artifacts on either side, no shop lean | 22–33% |
| Same, but the AI drafts only the 2.6 creatures | 14–25% |
| Player artifacts only | 41–52% |
| Artifacts on both sides, same schedule, no shop lean | 21–35% |
| Plus the shop lean (weight 3) | 27–44% |
| Plus the AI opening each Cache a round later (shipped) | 29–45% |

- **Fifty creatures dilute merges.** Without artifacts the planner lost about 12 points against 2.6. Limiting the AI to the old creatures made it worse, so the new creatures are not overtuned: the planner found fewer copies. The shop lean recovers most of the loss.
- **Artifacts roughly cancel out.** The player's picks are worth about 18 points and the AI's cost about 20. The AI takes only fight artifacts and equips its best creatures, while players also take economy relics. The one-round delay is worth about 3 points; its main effect is that the fight right after the first Cache is the easiest of the run (round 3: 80% at 200 runs).
- **Niv-Mizzet moved most** (44.5% to 32.5% for the planner, 52.5% to 38% for the practice novice). These runs don't show why. The spread across commanders is narrower than in 2.6 (30.5–44% against 31–48%).

These scripts measure buying habits, not human play. Watch first-time players at round 3, and whether Wurmcoil Engine with a Sword feels unbeatable at round 7.

## Multiplayer and data

- `validateBoard` (`autobattler/online.mjs`, used by the snapshot function) accepts `unit.gear` (known equipment, each piece once) and `relics` (known relics, each once), and rejects a board whose worn equipment and relics exceed `artifactAllowance(round)`, one per Cache opened. Stored snapshots keep them, and `verifyFight` replays fights with them.
- Balance reports put each creature's equipment in its existing `items` list and the run's relics in the board's `items` (`autobattler/balance.mjs`), so the `items_json` column already in `mana_balance_runs` holds them. No migration.
- No new tables, bindings, routes or Cloudflare infrastructure.

## Verification

- `node --test tests/*.test.mjs` from this folder. `tests/artifacts.test.mjs` (new, 19 tests) covers every new ability, tokens, persist, the Treasure cap, the Cache, equip, merge and sell, relic income and XP, save validation and upgrade, server validation, the AI's artifacts, the gear drag and the shop lean.
- `tests/browser.mjs`, with a new flow: a run played to round 3 opens the Cache by itself, Fight waits for a pick, the pick appears on its plinth and lights up, equipment goes on by tap, comes off from the info card, goes on again by drag onto the bench and then by tapping it on its plinth, and the fight goes ahead. `tests/arena.test.mjs` checks every artifact's model (built, cached, within its triangle budget) and that no arena's scenery stands on a plinth.
- `tools/verify-roster.mjs` checks all 50 creatures and now all 9 artifacts (name, type, printing's art, artist) against Scryfall. `tools/asset-manifest.mjs --check`, `tools/build-stamp.mjs --check`, the Lab suite, `scripts/lab-browser-smoke.mjs`, `scripts/lab-catalog-browser.mjs` and `scripts/lab-security-scan.mjs`.
- Checked by screenshot at 1280×800, 844×390 touch and 390×844 touch: the Cache dialog, the rack, tap and drag equipping, the info cards, the enemy's artifacts and a fight with equipment and relics on both sides. The artifact display was checked at 1280×800 and 844×390 in all three arenas, including glows during a fight, on equipping, and Sol Ring's mana at the start of a round. The card art could not be loaded in the build sandbox, so the models follow what each card's art depicts rather than a side-by-side comparison. Real iOS Safari and Android devices still need testing.

## Release boundary

Lab only. No new Cloudflare infrastructure, tables or bindings, and no network requests beyond the game's own files and the Scryfall art it already loads. Artifacts are free picks from a seeded Cache: there is nothing to buy and no randomized purchase. Public promotion still needs separate approval. To roll back, revert the release PR. A 2.7 save does not load in 2.6, which would start a fresh run.
