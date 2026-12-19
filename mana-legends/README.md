# Mana Legends

[Mana Legends](https://deep-cuts-game-lab.pages.dev/mana-legends/) is an eight-fight browser auto battler. Pick a commander, recruit creatures with mana, arrange them on the board and watch the fight. Three identical creatures at the same rank merge into one at the next star. Win the eighth fight to win the run. Running out of life ends the expedition early.

## 2.20.0 · Expedition guide

Tap **Round** from the first shop to see your eight fights, the final commander's threat and how to respond. Expand **Scout the formation** to see the boss's actual lineup and upgrades. You get a Cache after fights 2, 4 and 6. Your commander evolves after fights 3 and 6. At the last shared milestone pick the artifact first.

Rounds 2 and 5 offer a bargain. Weigh the immediate gain against the cost in life or future income. Rounds 4 and 6 let you take an elite fight for extra mana. Round 7 brings a rematch. Before round 8, check the boss’s marked attack pattern and spread out to limit how many creatures it can hit.

Each plane has its own scenery, lighting and music. Turn off planar fields in Settings to use your equipped arena. Equipped rims add matching commander effects. Open **Collection → Creatures** to see individual totals and personal bests. One, five and fifteen fights earn Bronze, Silver and Gold. Ten victories with a creature unlock its ally title in **Progression**. Only fielded creatures earn combat credit, and records combine copies and revivals. Practice and local challenges pay no rewards.

Use **Replays & sharing** after a fight or **Leaderboard → Replays**. Scrub through a local battle, copy your formation or paste a friend's code at the same round. Each team takes both sides once. The record on this device covers local exhibitions only. Changing the rules version retires previous history. See [the trust and integration notes](docs/FUTURE.md).

[Progress tracker](docs/OVERHAUL-TRACKER.md) · [Performance evidence](docs/PERFORMANCE-2.20.md) · [All 51 recruits and six commanders](docs/ROSTER-AUDIT.md)

## Planes, streaks and the Daily expedition

Every expedition visits one of six planes, rolled from the run's seed: Ravnica (rerolls cost 1), Innistrad (the first creature to die on each side returns at half life), Zendikar (+1 mana a round, tougher rivals from round 7), Kamigawa (Level up costs 3), Theros (+10% attack for creatures sharing their commander's colors, rivals too) and Dominaria (+15% life against the boss). The plane shows at the start of the run and beside the round; tap it for the list. Two or more wins or losses in a row pay +1 mana next round, and four or more pay +2. **Daily** on the home screen plays today's seed, the same for everyone, offline. The rules are in `autobattler/planes.mjs` and `autobattler/economy.mjs`; styles in `features.css`.

## 2.9.1 · Six by six

The 6×6 field holds three recruits at level 2 and one more per level up to five at level 4. The bench holds five. Summons can join the battle temporarily. Extra recruits in older runs return to the bench as slots open. Tap the gray star to inspect the color bonus circling either commander.

## 2.9 · Reading the field

Open How to play for the diamond rank key and shop odds. Tap a shop card’s info button to preview bond changes on a full field. The level button highlights when one purchase opens space for a benched recruit. Spell meters follow actual cast attempts, including counters and delays. See the [release notes](CHANGELOG.md) for balance changes.

## 2.8 · Planar Gate, commander unlocks, Walking Ballista and a leaderboard

Three commanders are open from the start. Niv-Mizzet unlocks at player level 4, Rafiq after 10 fights won and Korvold for beating a round 8 boss. A legendary Planar Gate pull unlocks any commander you don't have. Locked commanders can still lead practice runs. The Planar Gate has its own 3D screen: the portal rolls through the rarities, bursts with beams of the rarity it lands on and brings the reward out as a model. How to play, the Color guide and Progression are now mostly pictures. After a run your XP and shards fly into the level bar and the gate. Board colors are a new gate cosmetic for your half of the field, and they show in your recordings. The Collection is a locker of cosmetics, commanders and creatures. Walking Ballista, a colorless shooter, joins Ornithopter. Bonds use Magic's names (Gruul, Esper and so on). A Leaderboard tab shows the lab podium and your rank, and a profile button opens your Deep Cuts EDH profile. [Release notes](docs/RELEASE-2.8.md).

### Escort

Ornithopter starts with zero attack. Its Escort ability shields your highest-attack ally at the start of combat and every 12 beats after that. When alone, it shields itself. Niv-Mizzet reduces the interval to 8 beats and triggers Spark on every cast.

## 2.7 · Artifacts and 50 creatures

After fights 2, 4 and 6 the **Artifact Cache** opens: pick one of three artifacts for free. You hold three at most, and the shop never sells them. **Equipment** goes on one creature: drag it from the rack under your commander onto a creature, or tap it and then a creature. It follows merges and comes back to the rack when its creature is sold. **Relics** work from the rack for the whole run: Sol Ring adds mana, Mind Stone adds XP, Arcane Signet and Jeweled Lotus speed up your commander's spells. AI opponents open each Cache a round after you, and the boss carries three.

The roster grows from 30 to 50 creatures, including four colorless artifact creatures that add no color pips. New creatures persist, make tokens mid-fight, leave Treasure for next round (up to 4 mana), counter or delay the enemy commander's spells and bring a fallen ally back. The shop leans toward creatures you already hold, so merges stay about as common as before. Every figure is now a low-poly model in a late-1990s console style, and so is every artifact: yours and the enemy's float over stone plinths in front of each commander's dais and glow for a second when they are used. [Release notes](docs/RELEASE-2.7.md) cover the rules, balance and multiplayer checks.

## 2.4 · Color bonds

Two stars on the field activate a **bond**. Two one-star creatures or a single two-star creature both qualify. The exact combination of colors on the field picks one of 31 bonuses. Bonds are named for Magic's color groups: the guilds (Gruul, Azorius…), shards (Esper, Jund…), wedges (Abzan, Temur…), the four-color Nephilim and Five-Color. For example, a green team gains extra life as Mono-Green. Adding red makes it Gruul, which raises attack and rewards each creature’s first strike. Tap the bond to try other colors in the guide.

Each star also adds a pip to each color in that creature’s roster identity. At 2, 4 and 6 pips, the highest unlocked tier for that color applies to your team. White grants shields, blue quickens abilities, black drains life, red speeds attacks and green adds life. Bench creatures, tokens and commanders add no colors. The Ur-Dragon adds one tier pip for each color already in play.

The opening shop offers a pair. Keep a pair for a chance to complete the first merge in round two. **Fill board** places your highest ranks first and puts melee ahead of ranged creatures. **Undo** reverses placement. Purchases and sales are final. [Release notes](docs/RELEASE-2.4.md) cover balance, rules and deployment. [CHANGELOG.md](CHANGELOG.md) lists earlier releases.

## Playing in Game Lab

- **Screens.** A lobby-style home screen (`lobby.css`): the featured commander posing live in 3D on a pedestal (browse with the arrows, tap it to cheer), a top bar with level, XP, shards, wins, your Deep Cuts profile and Settings, one big Play or Continue button (with the run's path) and Practice, cards for mastery, the next arena, the Planar Gate and the next achievement, and a dock for Commanders, Collection, Leaderboard, Progression, Color guide and How to play; a commander select that previews the commander's figure with its difficulty, strengths, weaknesses, recommended creatures and an example team, the game, and a results screen. A first visit goes straight to commander select.
- **Look.** One fixed, raised three-quarter camera over a tabletop diorama. Every creature and commander is an original low-poly figurine on a painted base, in the style of a late-1990s console game: straight-edged shapes, flat shading, soft color gradients and a painted-on face, a few hundred to about 1,200 triangles each (`arena/figures.mjs`, `arena/recipes.mjs`), with idle, walk, attack, cast, hit, death, victory and star-upgrade animation. An equipped creature shows its equipment's icon on its base. Menus light the commander like a studio. Three cosmetic planar arenas (`arena/environments.mjs`) change the scenery only.
- **Shop.** Cards show the creature's portrait, cost, role icon, color, how many you own and one line of ability text, plus one hint: *Completes upgrade*, *Makes a pair*, *Commander synergy*, *Activates color bonus*, *Adds frontline* or *Adds ranged* (`autobattler/roles.mjs`).
- **Updates.** When a new version is deployed while the game is open, a banner offers to reload it (`autobattler/updates.mjs`, `build.json`).
- **HUD.** Mana fills a sloshing glass flask (`autobattler/flask.mjs`), and blue blips fly into it from wherever the mana came from. At the end of a round, the winning commander's spell strikes the loser and shows the life lost.
- **Fights.** Commander charge meters over each dais, a spell banner, floating numbers, speed and skip. There is no combat log on screen; each fight still records one for results, replays and balance. Results name an MVP and give insights computed from that fight's events (`autobattler/insights.mjs`).
- **Progression** (`autobattler/profile.mjs`, key `mana-legends-profile`): player level, per-commander mastery with rewards, titles, achievements, and cosmetics. Nothing in the profile reaches `simulate()`.
- **Planar Gate** (`arena/gate.mjs`, `gate.css`). Spend shards earned by playing to open the gate for a random cosmetic or, on a legendary pull, a commander you don't have yet. The odds and the pity rule are printed under Odds & cosmetics. There is no real money anywhere, no purchase, and nothing it gives changes a fight.
- **Commander unlocks.** Three starters. The rest unlock on the Legend road (level), by a Quest (fights won), as a Boss bounty or from the gate (`COMMANDER_UNLOCKS` in `autobattler/profile.mjs`). Locked commanders can lead practice runs.
- **Practice** runs eight rounds against an easier AI curve. It is labelled on screen, never contacts the server, and grants no rewards.
- **Mobile.** Plays upright (the field runs top to bottom behind your commander, with bigger figures) or sideways, with safe-area insets, larger touch targets, finger drag with a floating ghost, and a save that survives backgrounding, refresh and rotation.
- **Guides** (`autobattler/art.mjs`, `guides.css`). How to play is six picture cards. The Color guide is a color wheel with each bond's effects as icons and each color's tiers as pip meters. Progression shows the level road, stat tiles and mastery rings.
- **Tutorial.** Six short interactive steps (buy, place, fight, watch, results, merge) that reach the first fight in about half a minute. Skip it at any step or replay it from Settings or How to play.
- **Settings.** Separate music and effects volumes, battle motion, low effects (fewer particles, no flashes), a battery-saver graphics mode, and fight speed. The battlefield arena is picked on commander select once unlocked.

## Commanders

Your commander stands on a dais and contributes a passive ability and an automatic spell. Spells grow stronger each round. Selecting a commander shows the timing, recommended recruits, strengths and weaknesses. The shop marks creatures that fit the plan.

| Commander | Passive | Signature spell |
| --- | --- | --- |
| The Ur-Dragon | Prismatic crown advances every fielded color one pip. | Dragon's Fire grows by 30% per color and splashes nearby enemies at three or more colors. |
| Edgar Markov | Blood court adds up to three lifelink tokens and strengthens recruited Vampires. | Sorin's Thirst drains the weakest enemy and heals a wounded ally. A kill gives Vampires +2 attack. |
| Atraxa | Praetors’ Voice boosts attack for flying, vigilance, deathtouch or lifelink. | Tezzeret's Gambit grows attack and shields and renews lost protection on keyword allies. |
| Niv-Mizzet | Parun speeds ability recharge and sparks a random enemy on allied casts. | Ral's Outburst targets the back line. Each spark since the last blast adds 12% damage up to 36%. |
| Rafiq | Exalted rewards leaving creature slots open with up to +48% life and attack. | Unflinching Courage gives the strongest ally attack and lifelink. Its next attack hits twice. |
| Korvold | Fae-Cursed turns losses into allied attack and up to two extra mana next round. | Fling hits and stuns the strongest foe for three beats. With four or more allies it also hurls the lowest-life ally for extra damage. |

These original game effects use the values in `autobattler/commanders.mjs`. The guide and simulator share the bond definitions in `autobattler/bonds.mjs`.

### Commander evolution

When round 4 and round 7 start (after fights 3 and 6), your commander evolves: pick one of two upgrades, each a different way to play that commander, and keep it for the run. The fight waits until you choose (the ✦ Evolve button reopens the choice). AI rivals evolve on the same schedule. The 24 upgrades live in `autobattler/evolutions.mjs` and `simulate()` reads them; the commander chip and card show which ones a board carries. `node tools/evolution-power.mjs` measures each choice. `autobattler/timing.mjs` holds a commander spell timing prototype that is switched off: boards ignore it and spells stay automatic.

## Combos

37 creatures have a combo: "whenever X happens, do Y" (a death, a return, a token, a cast, life gained, a shield breaking, a Treasure, a kill, and more). Cards show the combo, its archetype (Sacrifice, Resurrection, Token swarm, Spell chain, Lifegain, Equipment, Shield wall, Treasure, Assassins) and which creatures it connects with; the result screen lists what each combo did. Every trigger goes through one first-in, first-out queue in `simulate()`, so a fight always resolves in the same order, and a chain stops (with a ∞ line in the log) past 12 links, 120 triggers a beat or 2,400 a fight. [docs/COMBOS-2.13.md](docs/COMBOS-2.13.md) has the rules, a creature audit and the simulation results.

## Card text

Every creature explains itself: the shop card shows its ability in a few words, the ⓘ button opens its full rules with the numbers for its star level, and the same text is read out to screen readers. `autobattler/cardtext.mjs` builds that text from the same data `simulate()` reads, so it can't drift from the rules. 2.1 also scaled ability numbers to 2.0's larger life totals (a 1-damage ping meant nothing against 60-life creatures), made Thragtusk's opening heal raise life past full, and raised the Vigilance shield to 20.

## The arena

Both boards share one 6×6 field: six columns, three rows per side. Your board's front row faces the enemy's front row across the middle. Every creature has a reach in cells, counted as a king moves in chess. Wizards, Shamans, Druids, Clerics, Archers and Warlocks reach 3. Dragons reach 2. Everything else reaches 1 and walks one cell at a time toward its target (haste walks faster, flying fastest). Fliers go for the back row and only block other fliers. When a creature is in reach it attacks; otherwise it steps. Creatures have more health than in 1.x, so a typical fight runs about 55 ticks, roughly 7 to 15 seconds at 1×. Speed cycles 1×, 2× and 3×, and Skip jumps to the result.

The page draws the field with three.js (`arena/stage.mjs`) and original procedural figurines (`arena/figures.mjs` builds them from the per-card recipes in `arena/recipes.mjs`). The camera is fixed and frames the field between the HUD and the shop tray on any screen; on short screens it tilts higher and closer so cells stay big enough for a finger. Transparent buttons sit over each projected cell, so taps, drags and screen readers all use ordinary buttons. A dragged creature floats above your finger and snaps to the nearest open tile. Rendering only plays back the events `simulate()` already produced; it never decides an outcome. If WebGL cannot start, or the browser loses the WebGL context, the field falls back to a flat grid of cards and fights resolve at once. With reduced motion on, fights also resolve at once.

The economy has three choices besides buying. **Level up** spends 4 mana for 4 XP, so you can field more creatures sooner than the passive 2 XP a round. **Interest** pays 1 mana next round for every 10 you hold, up to 2. **Lock** keeps the current shop for the next round (a shop with nothing left rolls fresh). The numbers are `xpBuyCost`, `xpBuyAmount`, `interestStep` and `interestMax` in `game-data.mjs`. These change the shop phase only; `simulate()` and fight outcomes are unchanged.

During the shop you can tap an enemy creature to see its stats, and shop offers show life and attack at 1 star. A damage summary follows each fight. On a keyboard: D rerolls, F levels up, L locks, E sells the selected creature, Space fights (then skips, then goes to the next round), and Esc clears the selection. Settings lists them.

Sound starts after the first interaction unless muted. Settings has separate sliders for music and effects. Motion follows the reduced-motion setting. The roster and the balance numbers live in `autobattler/game-data.mjs`, so a later balance pass can replace that module.

Combat is a pure function, `simulate(boardA, boardB, seed)`, in `autobattler/simulate.mjs`. It does not touch the DOM. A board is JSON: `round`, `level`, `units` (`cardId`, `star`, `col`, `row`), `traits`, and an optional `commander` id. The result lists `move`, `damage`, `heal`, `death` and `commander` events by tick, and the arena plays them back. The Pages Function imports that same module and replays a saved pair of boards, so the same movement, bond and commander rules apply to unranked Lab replays.

The save key remains `mana-legends-save`. The rules version is `mana-legends-2.13.0-combos`. Existing runs keep their choices, opponents and settled results. A 2.11.0 run keeps its lineup and team, and is offered any commander evolution it has already passed. A 2.10.0 run keeps its lineup and team. A 2.9.1 to 2.9.4 run keeps its team and plays on with the full roster; new runs draw a 24-creature lineup (`autobattler/lineup.mjs`). Runs from 2.7.0 retain their gear and artifact offers. Runs from 2.2 to 2.6 migrate in place, holding no artifacts. A settled fight advances once. Long results can be rebuilt from both boards and their seed. Blocked storage switches to temporary play with a warning. A 2.1 save is upgraded in place; one already past round 8 (which 2.1 allowed) is closed out as a finished run. A pre-autobattler save is copied once to `mana-legends-save-backup` (or `mana-legends-save-legacy` if that backup key is already taken) and the run starts fresh. A `1.0.0` to `2.0.0` autobattler save is upgraded in place; one without a commander asks for one. Wins and the best round persist.

Placement treats the run as an 8-board lobby. Clearing every board is 1st. Clearing none is 8th. Placement is 9 minus the boards cleared, clamped to 1 through 8, and top 4 is placement 1 to 4. At the end of a run the client sends one anonymous summary: the final board, star levels, each creature's equipment and the run's relics as items, active trait breakpoints, and shop buys versus sells. It does not send a player id, a display name, or an IP address. Aggregates are at `/api/mana-legends/balance`. The page `/mana-legends/balance/` is not linked from the game.

Creatures can be dragged between the shop, bench, and field, or tapped to select and tapped again to place. Drag a creature onto the shop to sell it. Sound is procedural WebAudio and stays off until Settings enables it. The first tap unlocks the audio context.

Async multiplayer stores board snapshots in the Lab's existing `MANA_DB` D1 binding through Pages Functions under `/api/mana-legends/`. A normal expedition can face another player's recorded board outside rounds 5 and 8. Each player has a single entry among current-version, same-round candidates at the nearest level within one. The game labels it as recorded, never as live play. The server issues the combat seed and re-runs `simulate` before a result counts on the Lab leaderboard, which is labelled unranked. If that API is missing or offline, the round uses the local AI board. [docs/MULTIPLAYER-TRUST.md](docs/MULTIPLAYER-TRUST.md) records what the server can and cannot verify.

The AI opponent follows an explicit curve (`OPPONENT_CURVE` in `autobattler/economy.mjs`): level, mana budget and free 2★ upgrades per round. It draws a commander, weights its picks toward that commander's colors and plan, only picks costs its level's shop could roll, and stands melee in front of ranged. From round 4 it carries artifacts (`opponentArtifacts` in `autobattler/artifacts.mjs`): one more every second round, three for the boss, equipment on its strongest creatures.

## Graphics library

`vendor/three.mjs` is a tree-shaken, minified ES module bundle of [three.js](https://github.com/mrdoob/three.js) r187 (MIT, `vendor/LICENSE-three.txt`). `vendor/three-entry.mjs` lists the exported names. To add a name, add it to the entry file and rebuild with `npm pack three@0.187.0`, then `npx esbuild three-entry.mjs --bundle --format=esm --minify --legal-comments=none --target=es2020 --outfile=three.mjs` inside a scratch install of `three` and `esbuild`, keep the license banner at the top, and replace the four `Math.random()` calls in `MathUtils.generateUUID` with `crypto.getRandomValues(new Uint32Array(4))`.

## Performance

Settings → Graphics has Auto (the default), High, Balanced and Low. Low (battery saver) lowers resolution and disables field shadows and outlines; Balanced retains smoothing and uses a smaller shadow map and a lower resolution cap. Auto starts on Balanced on iOS where core counts are clamped. Auto picks Low on devices reporting four or fewer logical cores, Balanced on devices reporting 4 GB of memory or less, and High otherwise. On Auto the arena also steps its own graphics down (no shadows, then lower resolution) when fights run slower than about 25 fps and remembers that on the device; if later fights run fast for about 20 seconds it gives one step back, at most once per device. Graphics never changes what happens in a fight. The arena renders every frame only during fights and effects; an idle shop renders at 20–35 fps and a menu over the board or a hidden tab renders nothing. Each figure draws in one call, and creature bases, gems and health bars are drawn in shared batches. Add `?perf=1` to the address for a developer performance panel (frame-time percentiles, draw calls, memory), and `?batch=0` to turn batching off for comparison. [docs/PERFORMANCE.md](docs/PERFORMANCE.md) has the current measurements, how they were taken and what has not been measured on real phones; [docs/PERFORMANCE-2.2.md](docs/PERFORMANCE-2.2.md) has the older ones.

## Assets and rights

[docs/ASSETS.md](docs/ASSETS.md) explains what the game loads and on what terms. `tools/asset-manifest.mjs` writes [docs/asset-manifest.json](docs/asset-manifest.json): one entry per creature, commander and artifact image with its printing, artist (checked against the Scryfall snapshot in `docs/scryfall-printings.json`), the figurine recipe that represents it, and its rights status. The figurines, environments, sounds and interface are original to this project. Card art stays on Scryfall's servers and is © Wizards of the Coast and the credited artists; it is used under the Fan Content Policy as understood, which this project has not confirmed with Wizards.

## Verification

```bash
node --test mana-legends/tests/*.test.mjs
node mana-legends/tools/verify-roster.mjs
node mana-legends/tools/asset-manifest.mjs --check
node mana-legends/tools/build-stamp.mjs --check   # after changing served files, run it without --check
node mana-legends/tools/balance-sim.mjs 200
node mana-legends/tools/balance-sim.mjs 200 --practice
node mana-legends/tools/expedition-audit.mjs 24 > /tmp/ml-audit.json
node --expose-gc mana-legends/tools/stress.mjs 180
PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node mana-legends/tools/mobile-check.mjs
# Add MANA_BROWSER_ENGINE=webkit to use Playwright WebKit.
# Browser flows, served straight from disk (no web server needed):
PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs MANA_BROWSER_ROOT=. MANA_BROWSER_URL=http://localhost:9/mana-legends/ node --test mana-legends/tests/browser.mjs
# Add MANA_BROWSER_UPRIGHT=1 to run every flow on an upright phone (390×844, touch).
```

**Deploy stamp.** `build.json` holds the version (the top CHANGELOG heading) and a hash of every file the browser loads. An open game polls it (at load, every 5 minutes, and on return to the tab) and shows a "Reload" banner when a new build is live. The banner waits until a fight has finished, and the run is saved first. `tests/updates.test.mjs` fails while the stamp is stale, so regenerate it with `node mana-legends/tools/build-stamp.mjs` whenever you change the game's files.

Card names, type lines, mana values, and power/toughness are checked against the Scryfall collection API by the script above. The page does not call that API. Art is loaded from the Scryfall image addresses stored in the roster. Magic: The Gathering is © Wizards of the Coast. This fan game is unofficial.
