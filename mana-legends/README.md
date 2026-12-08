# Mana Legends · Alpha 0.2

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
| `src/cards.mjs` | 84 collectible definitions, including six basic lands, and three token definitions. Card metadata, type lines, costs, printed power and toughness, rules summaries, data validation and starter decks. |
| `src/rules.mjs` | Deterministic state and pure action reducer. Validates deck lists, timing, mana, targets, stack entries and declarations. Seeded shuffling and replay use the same public actions as the UI. |
| `src/ai.mjs` | Heuristic opening-hand, combat, removal, protection, mana and resource decisions. Uses legal actions from the reducer. |
| `src/progression.mjs` | 20 campaign encounters across three chapters, four bosses, five achievements, booster sampling and crafting. Local save schema 2 validates persistent collection, decks, settings and progress and migrates a tested schema 1 fixture. |
| `src/stage3d.mjs` | WebGL battlefield built on a bundled three.js subset (`vendor/three.mjs`, MIT). Lit, shadowed low-poly arenas per chapter (castle grounds, drowned archive, caldera, plus forest and fen themes), additive particle effects, spell sigils, ranged bolts, floating damage numbers, ground arcs for block assignments, a gentle cinematic push-in for noncreature spells, and quality/reduced-motion settings. It reads match state and the event log only, and it falls back to the Canvas 2D renderer when WebGL is unavailable or the context is lost. |
| `src/models3d.mjs`, `src/bestiary.mjs` | Original low-poly creature models. `bestiary.mjs` reads printed creature types, colors, keywords, mana value and toughness to choose one of nine body plans (humanoid, demon, beast, drake, serpent, bird, treefolk, golem, spirit) with race, gear and palette, so a new card gets a fitting model with no per-card entry. `models3d.mjs` builds rigged, vertex-painted meshes merged per bone and cached per card; idle, walk, melee and ranged attack, casting, block, hit, tap/rest, summon, death, exile and bounce poses run on the shared rigs. `tests/gallery.html` shows every model on one stage. |
| `src/arena.mjs` | Formation layout (five front slots and six back-row slots per side, with creatures in combat promoted to the front) and the Canvas 2D fallback projection of the original meshes. Twenty-five reusable character configurations with shared articulated geometry for bipedal fighters, winged heroes, quadrupeds, serpents, drakes and treefolk. Idle, summon, attack, casting, block, hit and death use reducer events. The wide three-quarter camera keeps the rival and player in separate formations with up to five smaller models per side. Nameplates double as controls for combat and targeting. Extra creatures and tokens remain reachable in the battlefield rows. |
| `src/app.mjs`, `src/battle-ui.mjs`, `src/ui.mjs` | Responsive title, campaign, collection, deck editor, boosters, settings, field guide, training and battle screens. Local images and browser storage. Exported replays carry the rules version, starting decks, seed and actions. |

The game runs in a static browser without a dependency install. It uses four local cover and battlefield images, 30 painted card illustrations, and programmatic 3D geometry. Runtime requests are limited to the same-origin game files. The save key is `mana-legends-save`. Progress persists within a browser origin. Active duels remain in memory, and the UI can export replay data for the test harness.

## Rules implemented

- Two players at 20 life with exactly 40 cards, four-copy limit outside free basic lands and any future explicit exceptions, and seven-card London mulligans. The starting player skips the first draw.
- Library, hand, battlefield, graveyard, exile and stack. Untap, upkeep, draw, two main phases, all combat steps, end and cleanup, including discard to seven when required.
- One land each turn during a main phase with an empty stack. Six mana types, separate generic costs, immediate mana abilities, step boundaries, auto-payment and manual floating mana payment.
- Successive priority passes, last-in-first-out resolution, instants, activated abilities, the supported triggered abilities, target revalidation and state-based checks. Trigger placement follows active-player/nonactive-player ordering.
- Attacks and blocks, multiple blockers, simultaneous damage, separate first-strike damage, summoning sickness, flying, reach, first strike, double strike, vigilance, haste, trample, lifelink, deathtouch, menace and hexproof.
- Rules 0.2 adds defender (702.3), flash (702.8), indestructible (702.12, while 704.5f still applies), protection from a color (702.16: no targeting, blocking or damage from that color), ward (702.21) and the legend rule (704.5j). Partial: ward is paid automatically when the caster can pay and counters the spell or ability otherwise, and the legend rule keeps the newest copy instead of offering a choice.
- Creature tokens, attaching equipment, damage, life changes, +1/+1 counters, temporary changes, land ramp, draw, destruction, exile, counterspells, sacrifice costs, and return from graveyard to hand or battlefield.

Rules reference: [Wizards Comprehensive Rules, effective November 6, 2026](https://media.wizards.com/2026/downloads/MagicCompRules%2020261106.txt), especially 103.5 and 103.8a (opening), 106.4 and 117 (mana and priority), 302.6 and 305 (creatures and lands), 507–514 (combat and cleanup), 601–608 (casting, abilities and resolution), 702 (keywords) and 704–705 (state and losses). For the separate first-strike step and blocker damage assignment, inspected [Forge combat source at d8eb072](https://github.com/Card-Forge/forge/blob/d8eb072d466cb3ed4651a9284e3f1f2dc3a033f9/forge-game/src/main/java/forge/game/combat/Combat.java#L739). The project implements its own reducer. No Forge gameplay reproduction was performed. Stackbreaker’s two-actor typed priority windows and Mana Heist’s colored, colorless and generic payment scenarios were inspected locally. Mana Legends runs independently in its own directory.

## Alpha boundaries

- The card pool contains original definitions. The requested licensed Magic catalog, current Oracle wording, actual card art and Magic branding require a cleared data and rights strategy. Gatherer remains the source for a future clearance-backed Oracle comparison.
- Players choose targets, attackers and blocker assignments. Multi-blocker combat damage uses deterministic legal assignment. Players cannot choose alternate damage splits or reorder simultaneous triggers they control in this build. Each original triggered effect is untargeted and the supported simultaneous triggers within a controller do not require a choice.
- General continuous-effect layers, prevention and replacement, control changes, planeswalkers, alternate costs and zones, modal spells, more than two players, sideboarding, Commander, draft and sealed are outside this subset. Combat and turn caps are operational duel limits. Training uses local AI.
- Creature models are procedural and original, flat-shaded with painted vertex colors over the painted chapter backdrops. Equipment is not yet drawn on the bearer, and counters and auras are shown on nameplates rather than on the models. The field guide is a short lesson sequence with linked training.
- Deck import validates a bounded JSON list of IDs against ownership and legality. Replay playback is available through the rules API. The current UI exports replays.

## Art, title and release review

The four shipped illustrations are original generated artwork, with the game meshes, animation and UI authored in this directory. The brief’s reference image was unavailable. The cover for the shared library is `/mana-legends/assets/firstlight-cover.webp`. Proposed library description is “Build a deck and summon 3D champions in a solo fantasy campaign.”

Wizards’ [Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy) expressly limits use of Wizards IP in other games. Free distribution by itself leaves that restriction in place. The [Scryfall API documentation](https://scryfall.com/docs/api) describes access to card data. A card data service’s access terms and permission to redistribute embedded card assets are separate determinations. The prototype bundles no third-party card data, card art, game names as in-game branding, or music. The title is a working title pending clearance. A preliminary US App Store search surfaced the similar game title [Legend of Mana](https://apps.apple.com/us/app/legend-of-mana/id1563156209). That search does not establish availability across stores, jurisdictions or registries.

The Game Lab playtest uses this original card pool and artwork with owner authorization. The root menu and legacy catalog both link to the same `/mana-legends/` route. The shared tile uses `/mana-legends/assets/firstlight-cover.webp`. [Game Lab issue #414](https://github.com/Squackle/deep-cuts-game-lab-/issues/414) and [PR #415](https://github.com/Squackle/deep-cuts-game-lab-/pull/415) record the catalog handoff, verification, and deployment. The rollback baseline is `9c311b1dc531d9319e51c4bc3b4fcf9b38483e5a`.

## Graphics library

`vendor/three.mjs` is a tree-shaken, minified ES module bundle of [three.js](https://github.com/mrdoob/three.js) r187 (MIT, `vendor/LICENSE-three.txt`). `vendor/three-entry.mjs` lists the exported names. To add a name, add it to the entry file and rebuild with `npm pack three@0.187.0`, then `npx esbuild three-entry.mjs --bundle --format=esm --minify --legal-comments=none --target=es2020 --outfile=three.mjs` inside a scratch install of `three` and `esbuild`, keep the license banner at the top, and replace the four `Math.random()` calls in `MathUtils.generateUUID` with `crypto.getRandomValues(new Uint32Array(4))` (object IDs only; CodeQL flags the original as insecure randomness).

## Verification

```sh
node --test mana-legends/tests/rules.test.mjs
python3 -m http.server 3000
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs node --test mana-legends/tests/browser.mjs
```

The browser suite checks the actual game in Chromium, using a desktop pointer and emulated 390 px touch viewport. It covers formation selection, attacks, block assignment, spell targeting, and damage feedback. Configure `CHROMIUM_PATH`, `MANA_BROWSER_URL` or `MANA_BROWSER_SHOTS` to choose the executable, route or screenshot directory. Rules cases cover deck validation, mulligans, timing, mana, stack and targeted interaction, combat, state-based actions, tokens, progression, pack distribution, save migration and seeded parity. The simulation suite runs 60 complete AI duels across the campaign and checks exact replay reconstruction on 20 of them.

## Roadmap

First clear the playtest name and licensing route, complete catalog integration, then expand the combat choice UI and guided lessons. Grow the encounter and card pool in tested groups, add painted creature textures and polish the cinematic camera. Plan additional booster sets, worlds, advanced AI and Commander/draft/sealed after those foundations.
