# Mana Legends changelog

## 2.2.0: diorama overhaul (rules version `mana-legends-2.2.0-diorama`)

### Gameplay and balance
- An expedition is exactly 8 fights. Round 8 is a boss board: winning it wins the run, losing it ends the run. 2.1 let a run that lost round 8 continue. A 2.1 save already past round 8 is closed out as a finished run.
- The AI opponent follows an explicit per-round curve (`OPPONENT_CURVE`): level, mana budget and free 2★ upgrades. It no longer fields more creatures than an on-schedule player can, picks a commander first, builds toward that commander's colors and plan, only picks costs its level's shop could roll (a round 1 AI could previously field Baneslayer Angel), and stands melee in front of ranged.
- Korvold: each death gives his other creatures `1 + floor(round / 2)` attack instead of `4 + round`, and his passive pays at most 2 mana after a fight instead of 3. Played to plan he won 75% of simulated expeditions; he now wins 40.5%.
- No creature stats, trait thresholds or shop odds changed. `simulate()` is unchanged except for Korvold's numbers.
- Practice mode: a full expedition against the AI only. It never contacts the server and grants no rewards.

### Presentation
- A fixed, raised three-quarter diorama camera on every screen size, with tighter framing on short phone screens.
- Original procedural figurines for all 30 creatures and 6 commanders (`arena/figures.mjs`, `arena/recipes.mjs`), with idle, walk, attack, cast, hit, death, victory and star-upgrade animation. 2★ and 3★ figures gain detail and a gold rim. These replace the 2.0 low-poly models (`arena/models3d.mjs`, `arena/bestiary.mjs`, removed).
- Three cosmetic planar arenas (`arena/environments.mjs`). Arenas change scenery only.
- The three.js bundle was rebuilt from r187 with only the names the new renderer uses.
- Commander charge meters, spell banners, floating damage and heal numbers, and merge celebrations.
- Floating numbers are capped per creature and per field so crowded late fights stay readable. The desktop combat log sits at the side instead of over the field, and commander meters stay clear of the side panels.
- Figures draw each moving part as one mesh. Measured scene costs are in `docs/PERFORMANCE-2.2.md`.
- Reduced motion resolves fights at once; low effects removes flashes and most particles; battery-saver graphics lowers resolution and shadows. A lost WebGL context falls back to the flat board.

### Screens and interface
- Home menu, commander select with figure preview, difficulty, strengths, weaknesses, recommended creatures and an example team; arena choice once unlocked.
- Shop cards: portrait, cost, role icon, color, owned count, one-line ability, and one hint (Completes upgrade, Makes a pair, Commander synergy, Activates color bonus, Adds frontline, Adds ranged).
- Info sheet with full rules for the card's star level, Sell, Move to bench, Buy.
- Results screen: outcome, MVP, insights computed from the fight's own events, damage summary, rewards, combat log, Watch again.
- Round pips in the HUD show the expedition's win/loss path.
- Interactive six-step tutorial, skippable at every step and replayable from Settings or How to play.
- Separate music and effects volumes; procedural music for the menu and each arena.

### Progression (`autobattler/profile.mjs`, key `mana-legends-profile`)
- Player level, per-commander mastery (10 levels; rewards at levels 3 and 5), titles, achievements, a collection, and cosmetics (figure rims, titles, arenas).
- Planar Gate: spend shards earned by playing on a random cosmetic. Odds and the pity rule are shown on the Gate. No real money, no purchases, no gameplay effect. Pulls and rewards are idempotent across refreshes.
- The profile is versioned, keeps a backup, and falls back to it if the main copy is corrupt (keeping the damaged copy under `-damaged`).

### Mobile
- Bigger cells and bench slots on phones, a bottom-sheet info panel, a one-line battle ticker, sticky results actions, safe-area insets, and a rotate prompt only on the game screen.
- Restored `touch-action: none` on draggable elements, which the 2.1 layout had lost on some targets.

### Online (unchanged server)
- Recorded opponents and the leaderboard are labelled as recorded and unranked. Practice never posts. See `docs/MULTIPLAYER-TRUST.md`. No server code, tables or Cloudflare infrastructure changed.

### Tooling and docs
- `tools/balance-sim.mjs` plays whole expeditions with scripted players; results in `docs/BALANCE-2.2.md`.
- `tools/asset-manifest.mjs` writes `docs/asset-manifest.json`; `--check` fails if it is stale. Rights notes in `docs/ASSETS.md`.
- New tests: `tests/progression.test.mjs`, more arena tests, a rewritten browser suite.
