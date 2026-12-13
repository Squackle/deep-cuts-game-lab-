# Mana Legends

`/mana-legends/` is a single-player auto battler. Each round you spend mana on a shop of real Magic creatures, place them on a 4×4 board, and merge three copies into the next star. Colors on the board are traits: white shields, blue ability speed, black lifesteal, red attack speed, and green health, at 2, 4, and 6 creatures. The boards then fight on their own. A loss costs life equal to the surviving enemy creatures plus the round. Clear 8 boards, or fall to 0 life.

The economy has three choices besides buying. **Level up** spends 4 mana for 4 XP, so you can field more creatures sooner than the passive 2 XP a round. **Interest** pays 1 mana next round for every 10 you hold, up to 2. **Lock** keeps the current shop for the next round (a shop with nothing left rolls fresh). The numbers are `xpBuyCost`, `xpBuyAmount`, `interestStep` and `interestMax` in `game-data.mjs`. These change the shop phase only; `simulate()` and fight outcomes are unchanged.

During the shop you can tap an enemy creature to see its stats, and shop offers show life and attack at 1 star. Fights reveal the combat log as they play, and a damage summary follows each fight. On a keyboard: D rerolls, F levels up, L locks, E sells the selected creature, Space fights (then skips, then goes to the next round), and Esc clears the selection. Settings lists them.

Sound is off until Settings enables it. Motion follows the reduced-motion setting. The roster and the balance numbers live in `autobattler/game-data.mjs`, so a later balance pass can replace that module.

Combat is a pure function, `simulate(boardA, boardB, seed)`, in `autobattler/simulate.mjs`. It does not touch the DOM. A board is JSON: `round`, `level`, `units` (`cardId`, `star`, `col`, `row`), and `traits`. The Pages Function imports that same module and replays a saved pair of boards.

The save key remains `mana-legends-save`. The rules version is `mana-legends-1.3.0-economy`. A pre-autobattler save is copied once to `mana-legends-save-backup` (or `mana-legends-save-legacy` if that backup key is already taken) and the run starts fresh. A `1.0.0`, `1.1.0` or `1.2.0` autobattler save is upgraded in place. Wins and the best round persist.

Placement treats the run as an 8-board lobby. Clearing every board is 1st. Clearing none is 8th. Placement is 9 minus the boards cleared, clamped to 1 through 8, and top 4 is placement 1 to 4. At the end of a run the client sends one anonymous summary: the final board, star levels, an empty items list, active trait breakpoints, and shop buys versus sells. It does not send a player id, a display name, or an IP address. Aggregates are at `/api/mana-legends/balance`. The page `/mana-legends/balance/` is not linked from the game.

Creatures can be dragged between the shop, bench, and board, or tapped to select and tapped again to place. Drag a creature onto the shop to sell it. Combat plays back from the deterministic event log. Sound is procedural WebAudio and stays off until Settings enables it. The first tap unlocks the audio context.

Async multiplayer stores board snapshots in the existing `MANA_DB` D1 binding through Pages Functions under `/api/mana-legends/`. A round can face another player's recent board. The server issues the combat seed and re-runs `simulate` before a result counts on the leaderboard. If that API is missing or offline, the round uses the local AI board.

```bash
node --test mana-legends/tests/*.test.mjs
node mana-legends/tools/verify-roster.mjs
# Browser flows, served straight from disk (no web server needed):
PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs MANA_BROWSER_ROOT=. node --test mana-legends/tests/browser.mjs
```

Card names, type lines, mana values, and power/toughness are checked against the Scryfall named-card API by the script above. The page does not call that API. Art is loaded from the Scryfall image addresses stored in the roster. Magic: The Gathering is © Wizards of the Coast. This fan game is unofficial.
