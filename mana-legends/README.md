# Mana Legends

`/mana-legends/` is a single-player auto battler played on a small 3D diorama. Each round you spend mana on a shop of real Magic creatures, place them on your half of the field, and merge three copies into the next star. Colors on the board are traits: white shields, blue ability speed, black lifesteal, red attack speed, and green health, at 2, 4, and 6 creatures. Then the creatures fight on their own: painted figurines walk across the field, trade blows, shoot spells, and fall. A loss costs life equal to the surviving enemy creatures plus the round. An expedition is exactly 8 fights: round 8 is a boss board, and winning it wins the run. Fall to 0 life first and the run ends early.

## 2.2: the diorama overhaul

2.2 keeps the rules loop (no lands, stack or hands; recruitment mana is separate from the commander's spell) and rebuilds the presentation and the run around it. The full list is in [CHANGELOG.md](CHANGELOG.md).

- **Screens.** A home menu (Expedition, Practice, Commanders, Collection, Planar Gate, Progression, Achievements, How to play), a commander select that previews the commander's figure with its difficulty, strengths, weaknesses, recommended creatures and an example team, the game, and a results screen. A first visit goes straight to commander select.
- **Look.** One fixed, raised three-quarter camera over a tabletop diorama. Every creature and commander is an original procedural figurine on a painted base, sculpted from blended shapes into one smooth surface per moving part with crisp details, toon shading, a rim light and ink outlines (`arena/figures.mjs`, `arena/recipes.mjs`, `arena/sculpt.mjs`), with idle, walk, attack, cast, hit, death, victory and star-upgrade animation. Three cosmetic planar arenas (`arena/environments.mjs`) change the scenery only.
- **Shop.** Cards show the creature's portrait, cost, role icon, color, how many you own and one line of ability text, plus one hint: *Completes upgrade*, *Makes a pair*, *Commander synergy*, *Activates color bonus*, *Adds frontline* or *Adds ranged* (`autobattler/roles.mjs`).
- **Fights.** Commander charge meters over each dais, a spell banner, floating numbers, a live combat log (a one-line ticker on phones), speed and skip. Results name an MVP and give insights computed from that fight's events (`autobattler/insights.mjs`).
- **Progression** (`autobattler/profile.mjs`, key `mana-legends-profile`): player level, per-commander mastery with rewards, titles, achievements, and cosmetics. Nothing in the profile reaches `simulate()`.
- **Planar Gate.** Spend shards earned by playing on a random cosmetic. The odds and the pity rule are printed on the Gate. There is no real money anywhere, no purchase, and nothing it gives changes a fight.
- **Practice** runs a full expedition against the AI only. It is labelled on screen, never contacts the server, and grants no rewards.
- **Mobile.** Landscape play with safe-area insets, a rotate prompt in portrait (menus work in portrait), larger touch targets, finger drag with a floating ghost, and a save that survives backgrounding, refresh and rotation.
- **Tutorial.** Six short interactive steps (buy, place, fight, watch, results, merge) that reach the first fight in about half a minute. Skip it at any step; replay it from Settings or How to play.
- **Settings.** Separate music and effects volumes, battle motion, low effects (fewer particles, no flashes), a battery-saver graphics mode, and fight speed. The battlefield arena is picked on commander select once unlocked.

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
| Korvold, Fae-Cursed King (BRG) | Sacrifice | Each of your deaths gives your other creatures more attack. After the fight, +1 mana per creature of yours that died (up to 2). | **Fling** sacrifices your creature with the least life and hurls it at the enemy with the highest attack. |

These effects are original game mechanics inspired by the cards. They are not the cards' Oracle text and make no Magic rules claims. The numbers are in `autobattler/commanders.mjs`. Commander select ranks each one's difficulty and lists what it is good and bad at (`autobattler/guide.mjs`). [docs/BALANCE-2.2.md](docs/BALANCE-2.2.md) has the measured results: over 200 simulated expeditions each, a scripted planner wins 23–41% of expeditions depending on the commander, after 2.2 cut Korvold's death bonus and mana cap (he won 75% before).

## Card text

Every creature explains itself: the shop card shows its ability in a few words, the ⓘ button opens its full rules with the numbers for its star level, and the same text is read out to screen readers. `autobattler/cardtext.mjs` builds that text from the same data `simulate()` reads, so it can't drift from the rules. 2.1 also scaled ability numbers to 2.0's larger life totals (a 1-damage ping meant nothing against 60-life creatures), made Thragtusk's opening heal raise life past full, and raised the Vigilance shield to 20.

## The arena

Both boards share one 4×8 field. Your board's front row faces the enemy's front row across the middle. Every creature has a reach in cells, counted as a king moves in chess. Wizards, Shamans, Druids, Clerics, Archers and Warlocks reach 3. Dragons reach 2. Everything else reaches 1 and walks one cell at a time toward its target (haste walks faster, flying fastest). Fliers go for the back row and only block other fliers. When a creature is in reach it attacks; otherwise it steps. Creatures have more health than in 1.x, so a typical fight runs about 55 ticks, roughly 7 to 15 seconds at 1×. Speed cycles 1×, 2× and 3×, and Skip jumps to the result.

The page draws the field with three.js (`arena/stage.mjs`) and original procedural figurines (`arena/figures.mjs` builds them from the per-card recipes in `arena/recipes.mjs`). The camera is fixed and frames the field between the HUD and the shop tray on any screen; on short screens it tilts higher and closer so cells stay big enough for a finger. Transparent buttons sit over each projected cell, so taps, drags and screen readers all use ordinary buttons. A dragged creature floats above your finger and snaps to the nearest open tile. Rendering only plays back the events `simulate()` already produced; it never decides an outcome. If WebGL cannot start, or the browser loses the WebGL context, the field falls back to a flat grid of cards and fights resolve at once. With reduced motion on, fights also resolve at once.

The economy has three choices besides buying. **Level up** spends 4 mana for 4 XP, so you can field more creatures sooner than the passive 2 XP a round. **Interest** pays 1 mana next round for every 10 you hold, up to 2. **Lock** keeps the current shop for the next round (a shop with nothing left rolls fresh). The numbers are `xpBuyCost`, `xpBuyAmount`, `interestStep` and `interestMax` in `game-data.mjs`. These change the shop phase only; `simulate()` and fight outcomes are unchanged.

During the shop you can tap an enemy creature to see its stats, and shop offers show life and attack at 1 star. Fights reveal the combat log as they play, and a damage summary follows each fight. On a keyboard: D rerolls, F levels up, L locks, E sells the selected creature, Space fights (then skips, then goes to the next round), and Esc clears the selection. Settings lists them.

Sound is off until Settings enables it. Motion follows the reduced-motion setting. The roster and the balance numbers live in `autobattler/game-data.mjs`, so a later balance pass can replace that module.

Combat is a pure function, `simulate(boardA, boardB, seed)`, in `autobattler/simulate.mjs`. It does not touch the DOM. A board is JSON: `round`, `level`, `units` (`cardId`, `star`, `col`, `row`), `traits`, and an optional `commander` id. The result lists `move`, `damage`, `heal`, `death` and `commander` events by tick, and the arena plays them back. The Pages Function imports that same module and replays a saved pair of boards, so the 2.0 movement and commander rules apply to verified online results too.

The save key remains `mana-legends-save`. The rules version is `mana-legends-2.2.0-diorama`. A 2.1 save is upgraded in place; one already past round 8 (which 2.1 allowed) is closed out as a finished run. A pre-autobattler save is copied once to `mana-legends-save-backup` (or `mana-legends-save-legacy` if that backup key is already taken) and the run starts fresh. A `1.0.0` to `2.0.0` autobattler save is upgraded in place; one without a commander asks for one. Wins and the best round persist.

Placement treats the run as an 8-board lobby. Clearing every board is 1st. Clearing none is 8th. Placement is 9 minus the boards cleared, clamped to 1 through 8, and top 4 is placement 1 to 4. At the end of a run the client sends one anonymous summary: the final board, star levels, an empty items list, active trait breakpoints, and shop buys versus sells. It does not send a player id, a display name, or an IP address. Aggregates are at `/api/mana-legends/balance`. The page `/mana-legends/balance/` is not linked from the game.

Creatures can be dragged between the shop, bench, and field, or tapped to select and tapped again to place. Drag a creature onto the shop to sell it. Sound is procedural WebAudio and stays off until Settings enables it. The first tap unlocks the audio context.

Async multiplayer stores board snapshots in the Lab's existing `MANA_DB` D1 binding through Pages Functions under `/api/mana-legends/`. A round can face another player's recorded board; the game labels it as recorded, never as live play. The server issues the combat seed and re-runs `simulate` before a result counts on the Lab leaderboard, which is labelled unranked. If that API is missing or offline, the round uses the local AI board. [docs/MULTIPLAYER-TRUST.md](docs/MULTIPLAYER-TRUST.md) records what the server can and cannot verify.

The AI opponent follows an explicit curve (`OPPONENT_CURVE` in `autobattler/economy.mjs`): level, mana budget and free 2★ upgrades per round. It draws a commander, weights its picks toward that commander's colors and plan, only picks costs its level's shop could roll, and stands melee in front of ranged.

## Graphics library

`vendor/three.mjs` is a tree-shaken, minified ES module bundle of [three.js](https://github.com/mrdoob/three.js) r187 (MIT, `vendor/LICENSE-three.txt`). `vendor/three-entry.mjs` lists the exported names. To add a name, add it to the entry file and rebuild with `npm pack three@0.187.0`, then `npx esbuild three-entry.mjs --bundle --format=esm --minify --legal-comments=none --target=es2020 --outfile=three.mjs` inside a scratch install of `three` and `esbuild`, keep the license banner at the top, and replace the four `Math.random()` calls in `MathUtils.generateUUID` with `crypto.getRandomValues(new Uint32Array(4))`.

## Performance

Battery saver (Settings) turns off shadows and outlines and lowers resolution. [docs/PERFORMANCE-2.2.md](docs/PERFORMANCE-2.2.md) lists measured draw calls and triangles and what has not yet been measured on real phones.

## Assets and rights

[docs/ASSETS.md](docs/ASSETS.md) explains what the game loads and on what terms. `tools/asset-manifest.mjs` writes [docs/asset-manifest.json](docs/asset-manifest.json): one entry per creature and commander image with its printing, artist (checked against the Scryfall snapshot in `docs/scryfall-printings.json`), the figurine recipe that represents it, and its rights status. The figurines, environments, sounds and interface are original to this project. Card art stays on Scryfall's servers and is © Wizards of the Coast and the credited artists; it is used under the Fan Content Policy as understood, which this project has not confirmed with Wizards.

## Verification

```bash
node --test mana-legends/tests/*.test.mjs
node mana-legends/tools/verify-roster.mjs
node mana-legends/tools/asset-manifest.mjs --check
node mana-legends/tools/balance-sim.mjs 200
# Browser flows, served straight from disk (no web server needed):
PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs MANA_BROWSER_ROOT=. MANA_BROWSER_URL=http://localhost:9/mana-legends/ node --test mana-legends/tests/browser.mjs
```

Card names, type lines, mana values, and power/toughness are checked against the Scryfall named-card API by the script above. The page does not call that API. Art is loaded from the Scryfall image addresses stored in the roster. Magic: The Gathering is © Wizards of the Coast. This fan game is unofficial.
