# Mana Legends

`/mana-legends/` is a single-player auto battler. Each round you spend mana on a shop of real Magic creatures, place them on a 4×4 board, and merge three copies into the next star. Colors on the board are traits: white shields, blue ability speed, black lifesteal, red attack speed, and green health, at 2, 4, and 6 creatures. The boards then fight on their own. A loss costs life equal to the surviving enemy creatures plus the round. Clear 8 boards, or fall to 0 life.

Sound is off until Settings enables it. Motion follows the reduced-motion setting. The roster and the balance numbers live in `autobattler/game-data.mjs`, so a later balance pass can replace that module.

Combat is a pure function, `simulate(boardA, boardB, seed)`, in `autobattler/simulate.mjs`. It does not touch the DOM. A board is JSON: `round`, `level`, `units` (`cardId`, `star`, `col`, `row`), and `traits`. A later server can import the same module and replay a saved pair of boards. This version does not create multiplayer, D1, or any other Cloudflare resource.

The save key remains `mana-legends-save`. The rules version is `mana-legends-1.1.0-multiplayer`. A pre-autobattler save is copied once to `mana-legends-save-backup` (or `mana-legends-save-legacy` if that backup key is already taken) and the run starts fresh. A `1.0.0` autobattler save is upgraded in place. Wins and the best round persist.

Async multiplayer stores board snapshots in the existing `MANA_DB` D1 binding through Pages Functions under `/api/mana-legends/`. A round can face another player's recent board. The server issues the combat seed and re-runs `simulate` before a result counts on the leaderboard. If that API is missing or offline, the round uses the local AI board.

```bash
node --test mana-legends/tests/autobattler.test.mjs
node mana-legends/tools/verify-roster.mjs
```

Card names, type lines, mana values, and power/toughness are checked against the Scryfall named-card API by the script above. The page does not call that API. Art is loaded from the Scryfall image addresses stored in the roster. Magic: The Gathering is © Wizards of the Coast. This fan game is unofficial.
