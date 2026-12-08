# Mana Legends · Alpha 0.1

Mana Legends is a solo deckbuilding RPG for Deep Cuts Game Lab. The working title, collectible cards, illustrations, and character meshes are original to this candidate. This build uses a subset of the timing and combat rules described below. The Game Lab release target is `/mana-legends/`.

## Play

Serve the Game Lab repository as static files and open `/mana-legends/`. Start with the field guide or take any of five 40-card starters into training. Campaign victories and achievements award free boosters. Basic lands are always available in the deck editor.

- **Manual** gives the player all casting and combat decisions. Tap a mana source directly, or use auto-payment. Switch auto-payment off to choose which floating mana pays generic costs when several mana types can cover them.
- **Semi-auto** delegates attacker and blocker declarations. Casting and other choices remain manual.
- **Full auto** delegates both sides to the same rules reducer. Pause automation at any point to take manual control. Cleared stages support an opt-in run of up to three total duels. Leaving the battle screen pauses the duel.
- Each five-card booster has three commons, one uncommon and a final slot that is 87.5% rare and 12.5% mythic rare. Each slot samples independently from its rarity. Copies beyond four produce 1, 2, 5 or 10 crafting shards by rarity, respectively.

## Architecture

| Module | Responsibility |
| --- | --- |
| `src/cards.mjs` | 77 collectible definitions, including six basic lands, and three token definitions. Card metadata, type lines, costs, printed power and toughness, rules summaries, data validation and starter decks. |
| `src/rules.mjs` | Deterministic state and pure action reducer. Validates deck lists, timing, mana, targets, stack entries and declarations. Seeded shuffling and replay use the same public actions as the UI. |
| `src/ai.mjs` | Heuristic opening-hand, combat, removal, protection, mana and resource decisions. Uses legal actions from the reducer. |
| `src/progression.mjs` | 20 campaign encounters across three chapters, four bosses, five achievements, booster sampling and crafting. Local save schema 2 validates persistent collection, decks, settings and progress and migrates a tested schema 1 fixture. |
| `src/arena.mjs` | Canvas 2D projection of original 3D meshes. Twenty-five reusable character configurations with shared articulated geometry for bipedal fighters, winged heroes, quadrupeds, serpents, drakes and treefolk. Idle, summon, attack, casting, block, hit and death use reducer events. The wide three-quarter camera keeps the rival and player in separate formations with up to five smaller models per side. Nameplates double as controls for combat and targeting. Extra creatures and tokens remain reachable in the battlefield rows. |
| `src/app.mjs`, `src/battle-ui.mjs`, `src/ui.mjs` | Responsive title, campaign, collection, deck editor, boosters, settings, field guide, training and battle screens. Local images and browser storage. Exported replays carry the rules version, starting decks, seed and actions. |

The game runs in a static browser without a dependency install. It uses four local cover and battlefield images, 30 painted card illustrations, and programmatic 3D geometry. Runtime requests are limited to the same-origin game files. The save key is `mana-legends-save`. Progress persists within a browser origin. Active duels remain in memory, and the UI can export replay data for the test harness.

## Rules implemented

- Two players at 20 life with exactly 40 cards, four-copy limit outside free basic lands and any future explicit exceptions, and seven-card London mulligans. The starting player skips the first draw.
- Library, hand, battlefield, graveyard, exile and stack. Untap, upkeep, draw, two main phases, all combat steps, end and cleanup, including discard to seven when required.
- One land each turn during a main phase with an empty stack. Six mana types, separate generic costs, immediate mana abilities, step boundaries, auto-payment and manual floating mana payment.
- Successive priority passes, last-in-first-out resolution, instants, activated abilities, the supported triggered abilities, target revalidation and state-based checks. Trigger placement follows active-player/nonactive-player ordering.
- Attacks and blocks, multiple blockers, simultaneous damage, separate first-strike damage, summoning sickness, flying, reach, first strike, double strike, vigilance, haste, trample, lifelink, deathtouch, menace and hexproof.
- Creature tokens, attaching equipment, damage, life changes, +1/+1 counters, temporary changes, land ramp, draw, destruction, exile, counterspells, sacrifice costs, and return from graveyard to hand or battlefield.

Rules reference: [Wizards Comprehensive Rules, effective November 6, 2026](https://media.wizards.com/2026/downloads/MagicCompRules%2020261106.txt), especially 103.5 and 103.8a (opening), 106.4 and 117 (mana and priority), 302.6 and 305 (creatures and lands), 507–514 (combat and cleanup), 601–608 (casting, abilities and resolution), 702 (keywords) and 704–705 (state and losses). For the separate first-strike step and blocker damage assignment, inspected [Forge combat source at d8eb072](https://github.com/Card-Forge/forge/blob/d8eb072d466cb3ed4651a9284e3f1f2dc3a033f9/forge-game/src/main/java/forge/game/combat/Combat.java#L739). The project implements its own reducer. No Forge gameplay reproduction was performed. Stackbreaker’s two-actor typed priority windows and Mana Heist’s colored, colorless and generic payment scenarios were inspected locally. Mana Legends runs independently in its own directory.

## Alpha boundaries

- The card pool contains original definitions. The requested licensed Magic catalog, current Oracle wording, actual card art and Magic branding require a cleared data and rights strategy. Gatherer remains the source for a future clearance-backed Oracle comparison.
- Players choose targets, attackers and blocker assignments. Multi-blocker combat damage uses deterministic legal assignment. Players cannot choose alternate damage splits or reorder simultaneous triggers they control in this build. Each original triggered effect is untargeted and the supported simultaneous triggers within a controller do not require a choice.
- General continuous-effect layers, prevention and replacement, control changes, planeswalkers, alternate costs and zones, modal spells, more than two players, sideboarding, Commander, draft and sealed are outside this subset. Combat and turn caps are operational duel limits. Training uses local AI.
- Meshes are flat-shaded with painted battlefield backdrops. Hand-painted textures on character meshes, a free-moving battle camera and custom per-creature animations are future work. The field guide is a short lesson sequence with linked training.
- Deck import validates a bounded JSON list of IDs against ownership and legality. Replay playback is available through the rules API. The current UI exports replays.

## Art, title and release review

The four shipped illustrations are original generated artwork, with the game meshes, animation and UI authored in this directory. The brief’s reference image was unavailable. The cover for the shared library is `/mana-legends/assets/firstlight-cover.webp`. Proposed library description is “Build a deck and summon 3D champions in a solo fantasy campaign.”

Wizards’ [Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy) expressly limits use of Wizards IP in other games. Free distribution by itself leaves that restriction in place. The [Scryfall API documentation](https://scryfall.com/docs/api) describes access to card data. A card data service’s access terms and permission to redistribute embedded card assets are separate determinations. The prototype bundles no third-party card data, card art, game names as in-game branding, or music. The title is a working title pending clearance. A preliminary US App Store search surfaced the similar game title [Legend of Mana](https://apps.apple.com/us/app/legend-of-mana/id1563156209). That search does not establish availability across stores, jurisdictions or registries.

The Game Lab playtest uses this original card pool and artwork with owner authorization. The root menu and legacy catalog both link to the same `/mana-legends/` route. The shared tile uses `/mana-legends/assets/firstlight-cover.webp`. [Game Lab issue #414](https://github.com/Squackle/deep-cuts-game-lab-/issues/414) and [PR #415](https://github.com/Squackle/deep-cuts-game-lab-/pull/415) record the catalog handoff, verification, and deployment. The rollback baseline is `9c311b1dc531d9319e51c4bc3b4fcf9b38483e5a`.

## Verification

```sh
node --test mana-legends/tests/rules.test.mjs
python3 -m http.server 3000
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs node --test mana-legends/tests/browser.mjs
```

The browser suite checks the actual game in Chromium, using a desktop pointer and emulated 390 px touch viewport. It covers formation selection, attacks, block assignment, spell targeting, and damage feedback. Configure `CHROMIUM_PATH`, `MANA_BROWSER_URL` or `MANA_BROWSER_SHOTS` to choose the executable, route or screenshot directory. Rules cases cover deck validation, mulligans, timing, mana, stack and targeted interaction, combat, state-based actions, tokens, progression, pack distribution, save migration and seeded parity. The simulation suite runs 60 complete AI duels across the campaign and checks exact replay reconstruction on 20 of them.

## Roadmap

First clear the playtest name and licensing route, complete catalog integration, then expand the combat choice UI and guided lessons. Grow the encounter and card pool in tested groups, add painted creature textures and polish the cinematic camera. Plan additional booster sets, worlds, advanced AI and Commander/draft/sealed after those foundations.
