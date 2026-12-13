# Mana Legends

`/mana-legends/` is a single-player auto battler played in a small 3D arena. Each round you spend mana on a shop of real Magic creatures, place them on your half of the field, and merge three copies into the next star. Colors on the board are traits: white shields, blue ability speed, black lifesteal, red attack speed, and green health, at 2, 4, and 6 creatures. Then the creatures fight on their own: low-poly models walk across the field, trade blows, shoot spells, and fall. A loss costs life equal to the surviving enemy creatures plus the round. Clear 8 boards, or fall to 0 life.

## Commanders

A run starts by choosing a commander. The commander stands on a dais behind your half of the field. It is not a creature on the board: it has a passive and casts its own spell on a timer during every fight, and the spell gets stronger each round. Each commander rewards a different way to build a board (its plan). In the shop, a card that suits your commander's plan carries a ✦ tag saying why, and the chip beside your commander shows how well your board follows the plan.

The first three are the three most-built commanders on EDHREC of all time, as best known when this was written: The Ur-Dragon, Edgar Markov and Atraxa, Praetors' Voice. The EDHREC site could not be reached from the build environment, so that ranking was not re-checked against the live site. The other three are well-known commanders picked because their cards point at strategies the first three don't cover. Names, colors and art credits were checked against Scryfall. Opponents get a random commander.

| Commander | Plan | Passive | Spell |
| --- | --- | --- | --- |
| The Ur-Dragon (WUBRG) | Rainbow: field many colors | Every color you field counts one extra creature toward its color bonus. | **Dragon's Fire** burns the enemy with the highest attack, +30% for each color you field. |
| Edgar Markov (RWB) | Vampire swarm | One lifelink Vampire token, plus one for each Vampire you field (up to 3). Your Vampires get +20% life and attack, and lifelink. | **Sorin's Thirst** drains the weakest enemy and heals your weakest creature. |
| Atraxa, Praetors' Voice (GWUB) | Keywords | Creatures with flying, vigilance, deathtouch or lifelink get +35% attack. | **Tezzeret's Gambit** gives every creature more attack and grows shields. |
| Niv-Mizzet, Parun (UR) | Spells | Each ability your creatures use makes Niv-Mizzet hit a random enemy. Abilities recharge 35% faster. | **Ral's Outburst** blasts the enemy standing farthest back. |
| Rafiq of the Many (GWU) | Go tall | +16% life and attack for each open space under your creature limit (up to +48%). | **Unflinching Courage** gives your strongest creature more attack and lifelink. |
| Korvold, Fae-Cursed King (BRG) | Sacrifice | Each of your deaths gives your other creatures more attack. After the fight, +1 mana per creature of yours that died (up to 3). | **Fling** sacrifices your creature with the least life and hurls it at the enemy with the highest attack. |

These effects are original game mechanics inspired by the cards. They are not the cards' Oracle text and make no Magic rules claims. The numbers are in `autobattler/commanders.mjs`. In a 36,000-fight check on random AI boards each commander wins 47–55% of its fights, and a board built to its plan wins more often than an unplanned board with the same commander (Korvold's plan pays in mana instead).

## Card text

Every creature explains itself: the shop card shows its ability in a few words, the ⓘ button opens its full rules with the numbers for its star level, and the same text is read out to screen readers. `autobattler/cardtext.mjs` builds that text from the same data `simulate()` reads, so it can't drift from the rules. 2.1 also scaled ability numbers to 2.0's larger life totals (a 1-damage ping meant nothing against 60-life creatures), made Thragtusk's opening heal raise life past full, and raised the Vigilance shield to 20.

## The arena

Both boards share one 4×8 field. Your board's front row faces the enemy's front row across the middle. Every creature has a reach in cells, counted as a king moves in chess. Wizards, Shamans, Druids, Clerics, Archers and Warlocks reach 3. Dragons reach 2. Everything else reaches 1 and walks one cell at a time toward its target (haste walks faster, flying fastest). Fliers go for the back row and only block other fliers. When a creature is in reach it attacks; otherwise it steps. Creatures have more health than in 1.x, so a typical fight runs about 55 ticks, roughly 7 to 15 seconds at 1×. Speed cycles 1×, 2× and 3×, and Skip jumps to the result.

The page draws the field with three.js (`arena/stage.mjs`) and original procedural creature models (`arena/models3d.mjs`, `arena/bestiary.mjs`). Transparent buttons sit over each projected cell, so taps, drags and screen readers all use ordinary buttons. On a wide, short screen (a phone on its side) the camera looks across the field with your side on the left, which keeps the cells large enough to hit with a finger. A dragged creature floats above your finger and snaps to the nearest open tile. If WebGL cannot start, the field is a flat grid of cards and fights resolve at once. With reduced motion on, fights also resolve at once.

The economy has three choices besides buying. **Level up** spends 4 mana for 4 XP, so you can field more creatures sooner than the passive 2 XP a round. **Interest** pays 1 mana next round for every 10 you hold, up to 2. **Lock** keeps the current shop for the next round (a shop with nothing left rolls fresh). The numbers are `xpBuyCost`, `xpBuyAmount`, `interestStep` and `interestMax` in `game-data.mjs`. These change the shop phase only; `simulate()` and fight outcomes are unchanged.

During the shop you can tap an enemy creature to see its stats, and shop offers show life and attack at 1 star. Fights reveal the combat log as they play, and a damage summary follows each fight. On a keyboard: D rerolls, F levels up, L locks, E sells the selected creature, Space fights (then skips, then goes to the next round), and Esc clears the selection. Settings lists them.

Sound is off until Settings enables it. Motion follows the reduced-motion setting. The roster and the balance numbers live in `autobattler/game-data.mjs`, so a later balance pass can replace that module.

Combat is a pure function, `simulate(boardA, boardB, seed)`, in `autobattler/simulate.mjs`. It does not touch the DOM. A board is JSON: `round`, `level`, `units` (`cardId`, `star`, `col`, `row`), `traits`, and an optional `commander` id. The result lists `move`, `damage`, `heal`, `death` and `commander` events by tick, and the arena plays them back. The Pages Function imports that same module and replays a saved pair of boards, so the 2.0 movement and commander rules apply to verified online results too.

The save key remains `mana-legends-save`. The rules version is `mana-legends-2.1.0-commanders`. A pre-autobattler save is copied once to `mana-legends-save-backup` (or `mana-legends-save-legacy` if that backup key is already taken) and the run starts fresh. A `1.0.0` to `2.0.0` autobattler save is upgraded in place; one without a commander asks for one. Wins and the best round persist.

Placement treats the run as an 8-board lobby. Clearing every board is 1st. Clearing none is 8th. Placement is 9 minus the boards cleared, clamped to 1 through 8, and top 4 is placement 1 to 4. At the end of a run the client sends one anonymous summary: the final board, star levels, an empty items list, active trait breakpoints, and shop buys versus sells. It does not send a player id, a display name, or an IP address. Aggregates are at `/api/mana-legends/balance`. The page `/mana-legends/balance/` is not linked from the game.

Creatures can be dragged between the shop, bench, and field, or tapped to select and tapped again to place. Drag a creature onto the shop to sell it. Sound is procedural WebAudio and stays off until Settings enables it. The first tap unlocks the audio context.

Async multiplayer stores board snapshots in the existing `MANA_DB` D1 binding through Pages Functions under `/api/mana-legends/`. A round can face another player's recent board. The server issues the combat seed and re-runs `simulate` before a result counts on the leaderboard. If that API is missing or offline, the round uses the local AI board.

## Graphics library

`vendor/three.mjs` is a tree-shaken, minified ES module bundle of [three.js](https://github.com/mrdoob/three.js) r187 (MIT, `vendor/LICENSE-three.txt`). `vendor/three-entry.mjs` lists the exported names. To add a name, add it to the entry file and rebuild with `npm pack three@0.187.0`, then `npx esbuild three-entry.mjs --bundle --format=esm --minify --legal-comments=none --target=es2020 --outfile=three.mjs` inside a scratch install of `three` and `esbuild`, keep the license banner at the top, and replace the four `Math.random()` calls in `MathUtils.generateUUID` with `crypto.getRandomValues(new Uint32Array(4))`.

## Verification

```bash
node --test mana-legends/tests/*.test.mjs
node mana-legends/tools/verify-roster.mjs
# Browser flows, served straight from disk (no web server needed):
PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs MANA_BROWSER_ROOT=. MANA_BROWSER_URL=http://localhost:9/mana-legends/ node --test mana-legends/tests/browser.mjs
```

Card names, type lines, mana values, and power/toughness are checked against the Scryfall named-card API by the script above. The page does not call that API. Art is loaded from the Scryfall image addresses stored in the roster. Magic: The Gathering is © Wizards of the Coast. This fan game is unofficial.
