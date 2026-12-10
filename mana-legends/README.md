# Mana Legends · RPG Alpha 0.5

`/mana-legends/` is a party RPG. Heroes have Magic color identities, a commander limits the party, and battles spend mana instead of cooldowns. Instants answer the enemy turn. Each hero draws a small deck of equipment, auras and instants. Seals are earned, duplicates awaken a hero, and the campaign crosses Dominaria, Innistrad and Kamigawa. The arena fights seeded ghost defenses. Sound is off until Settings enables it, and motion follows the reduced-motion setting.

The previous Alpha 0.4 deckbuilding engine remains in `mana-legends/src/` and is still covered by its own tests. A browser save under `mana-legends-save` migrates earned boosters and shards into seals and echoes. The original JSON is kept in `mana-legends-save-legacy`, and `mana-legends-save-backup` restores the last readable save. Rules version: `mana-legends-rpg-2`.

# Mana Legends · Alpha 0.4 deckbuilding engine

The `src/` roster uses 84 published Magic: The Gathering cards with original illustrations, rules summaries and character designs. That rules engine implements the timing, combat and card abilities needed for the solo deckbuilding campaign. It is no longer the page loaded by `/mana-legends/`.

## Deckbuilding engine

The notes below describe `mana-legends/src/`, which the unit tests still exercise directly. The live page at `/mana-legends/` loads the party RPG in `mana-legends/rpg/`. Start the deckbuilding engine from a test harness, or take any of five 40-card starters into training. Campaign victories and achievements award free boosters. Basic lands are always available in the deck editor.

- **Manual** gives the player all casting and combat decisions. Tap a mana source directly, or use auto-payment. Switch auto-payment off to choose which floating mana pays generic costs when several mana types can cover them.
- **Semi-auto** delegates attacker and blocker declarations. Casting and other choices remain manual.
- **Full auto** delegates both sides to the same rules reducer. Pause automation at any point to take manual control. Cleared stages support an opt-in run of up to three total duels. Leaving the battle screen pauses the duel.
- Each five-card booster has three commons, one uncommon and a final slot that is 87.5% rare and 12.5% mythic rare. Each slot samples independently from its rarity. Copies beyond four produce 1, 2, 5 or 10 crafting shards by rarity, respectively.

## Architecture

| Module | Responsibility |
| --- | --- |
| `src/prints.mjs`, `src/cards.mjs` | 84 collectible print records, including six basic lands, and ten token definitions. Card names, type lines, costs, rarity, power and toughness are tied to specific printings. Each card has a gameplay definition and a link to its print record. |
| `src/rules.mjs` | Deterministic state and pure action reducer. Validates deck lists, timing, mana, targets, stack entries and declarations. Seeded shuffling and replay use the same public actions as the UI. |
| `src/ai.mjs` | Heuristic opening-hand, combat, removal, protection, mana and resource decisions. Uses legal actions from the reducer. |
| `src/progression.mjs` | 20 campaign encounters across three chapters, four bosses, five achievements, booster sampling and crafting. Save schema 3 validates and migrates both earlier save formats, including collections, decks, settings and campaign progress. |
| `src/stage3d.mjs` | WebGL battlefield built on bundled three.js (`vendor/three.mjs`, MIT). A wider, higher camera and smaller creatures keep both teams in view. The stage reads match state and the event log for particles, spell sigils, ranged bolts, damage numbers and block lines. It uses Canvas 2D when WebGL cannot start and resumes WebGL after context restoration. |
| `src/models3d.mjs`, `src/bestiary.mjs` | Original creature rigs for 34 collectible creatures and ten tokens. Twelve body plans combine with card-specific gear, colors and anatomy, including the eight-legged Giant Spider, Two-Headed Cerberus and articulated Wurmcoil Engine. Shared poses animate movement, combat, casting and status changes. `tests/gallery.html` previews the models. |
| `src/arena.mjs` | Formation layout, shared with the Canvas 2D fallback. Each side has five front slots and six rear slots. Creatures in combat move to the front. Battlefield rows keep additional units within reach. |
| `src/app.mjs`, `src/battle-ui.mjs`, `src/ui.mjs` | Responsive title, campaign, collection, deck editor, boosters, settings, field guide, training and battle screens. Local images and browser storage. Exported replays carry the rules version, starting decks, seed and actions. |

The game runs in a static browser without a dependency install. It uses four local cover and battlefield images, local fallback illustrations for all 130 collectibles, four additional token illustrations and programmatic 3D geometry. By default each card shows its printed art crop from `cards.scryfall.io` with the artist credit; Settings → Card art switches to the local lab illustrations, and any image that fails to load falls back to the local one. All other runtime requests are limited to the same-origin game files. The save key is `mana-legends-save`. Progress persists within a browser origin. Collections and deck slots migrate to corresponding cards by ID. Deck names, quantities and campaign progress are preserved. The new cards can change how a migrated deck plays. Active duels remain in memory. Replay exports require their matching rules build, and Alpha 0.4 exports use `mana-legends-0.4.0`.

## Rules implemented

- Two players at 20 life with exactly 40 cards, four-copy limit outside free basic lands and any future explicit exceptions, and seven-card London mulligans. The starting player skips the first draw.
- Library, hand, battlefield, graveyard, exile and stack. Untap, upkeep, draw, two main phases, all combat steps, end and cleanup, including discard to seven when required.
- One land play by default each turn during a main phase with an empty stack. Explore grants an additional land play that turn. Six mana types, separate generic costs, immediate mana abilities, step boundaries, auto-payment and manual floating mana payment.
- Successive priority passes, last-in-first-out resolution, instants, activated abilities, the supported triggered abilities, target revalidation and state-based checks. Trigger placement follows active-player/nonactive-player ordering.
- Attacks and blocks, multiple blockers, simultaneous damage, separate first-strike damage, summoning sickness, flying, reach, first strike, double strike, vigilance, haste, trample, lifelink, deathtouch, menace and hexproof.
- Defender, flash, indestructible, protection from a color, ward and the legend rule. The player gets a choice to pay or decline ward and to select which legendary permanent to keep.
- Creature tokens, attaching equipment, damage, life changes, +1/+1 counters, temporary changes, land ramp, draw, destruction, exile, counterspells, sacrifice costs, and return from graveyard to hand or battlefield.

The implementation uses Wizards’ November 6, 2026 rules, especially 103.5 and 103.8a for opening hands, 106.4 and 117 for mana and priority, 302.6 and 305 for creatures and lands, 507–514 for combat and cleanup, 601–608 for spells and abilities, 702 for keywords, and 704–705 for state-based actions and losses. Forge’s combat source at `d8eb072` provides an additional comparison for the first-strike step and blocker damage assignment. [Wizards Comprehensive Rules](https://media.wizards.com/2026/downloads/MagicCompRules%2020261106.txt) · [Forge combat source](https://github.com/Card-Forge/forge/blob/d8eb072d466cb3ed4651a9284e3f1f2dc3a033f9/forge-game/src/main/java/forge/game/combat/Combat.java#L739)

## Alpha boundaries

- Players choose targets, attackers and blocker assignments. Multi-blocker combat damage uses deterministic legal assignment. Players cannot choose alternate damage splits or reorder simultaneous triggers they control in this build. Triggered effects that fire together follow a deterministic order within each player’s batch.
- General continuous-effect layers, prevention and replacement, control changes, planeswalkers, alternate costs and zones, modal spells, more than two players, sideboarding, Commander, draft and sealed are outside this subset. Combat and turn caps are operational duel limits. Training uses local AI.
- Creature models are procedural and original, flat-shaded with painted vertex colors over the painted chapter backdrops. Equipment, counters and active effects are represented in the battlefield UI. The field guide is a short lesson sequence with linked training.
- Deck import validates a bounded JSON list of IDs against ownership and legality. Replay playback is available through the rules API. The current UI exports replays.

## Card sources and artwork

The Game Lab owner authorized the roster update. Scryfall’s print records supplied the printed names, costs, type lines, rarity and stats in `src/prints.mjs`. Each collectible links to its corresponding record from the in-game inspector. Alpha 0.4 adds 46 more printings (130 collectibles, 76 creatures) and gives each of the 20 campaign opponents an authored 40-card list, including two-color factions in later chapters.

`node mana-legends/tools/scryfall-art.mjs` re-checks every row of `src/prints.mjs` (name, cost, type line, rarity, power/toughness at the exact set and collector number) against the Scryfall collection API and fails on any mismatch. `--write` regenerates `src/scryfall-art.mjs` (art crop URL and artist per card). The `Mana Legends card check` workflow runs it on pull requests that touch the card files. Card images and artist names are from Scryfall; Magic: The Gathering is © Wizards of the Coast, and this free fan game is unofficial. Gatherer returned HTTP 403 during verification. The game ships original rules summaries, illustrations and model designs inspired by the cards’ subjects. [Scryfall API documentation](https://scryfall.com/docs/api)

The Game Lab main menu and legacy catalog both open `/mana-legends/`. The shared tile uses the original cover at `/mana-legends/assets/firstlight-cover.webp`. [Game Lab issue #414](https://github.com/Squackle/deep-cuts-game-lab-/issues/414)

## Graphics library

`vendor/three.mjs` is a tree-shaken, minified ES module bundle of [three.js](https://github.com/mrdoob/three.js) r187 (MIT, `vendor/LICENSE-three.txt`). `vendor/three-entry.mjs` lists the exported names. To add a name, add it to the entry file and rebuild with `npm pack three@0.187.0`, then `npx esbuild three-entry.mjs --bundle --format=esm --minify --legal-comments=none --target=es2020 --outfile=three.mjs` inside a scratch install of `three` and `esbuild`, keep the license banner at the top, and replace the four `Math.random()` calls in `MathUtils.generateUUID` with `crypto.getRandomValues(new Uint32Array(4))` (object IDs only; CodeQL flags the original as insecure randomness).

## Verification

```sh
node --test mana-legends/tests/*.test.mjs
python3 -m http.server 3000
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs node --test mana-legends/tests/browser.mjs
```

The browser suite checks the actual game in Chromium, using a desktop pointer and emulated 390 px touch viewport. It covers formation selection, attacks, block assignment, spell targeting, and damage feedback. Configure `CHROMIUM_PATH`, `MANA_BROWSER_URL` or `MANA_BROWSER_SHOTS` to choose the executable, route or screenshot directory. Rules cases cover deck validation, mulligans, timing, mana, stack and targeted interaction, combat, state-based actions, tokens, progression, pack distribution, save migration and seeded parity. The simulation suite runs 60 complete AI duels across the campaign and checks exact replay reconstruction on 20 of them.

## Roadmap

Expand the combat choice UI and guided lessons. Grow the encounter and card pool in tested groups and continue polishing the battlefield presentation.
