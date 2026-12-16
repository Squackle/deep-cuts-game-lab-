# Planar Gate, commander unlocks, Walking Ballista and a leaderboard · Game Lab release notes

2.8's one rules change is Walking Ballista replacing Ornithopter, so the rules version moves to `mana-legends-2.8.0-ballista`. Saved 2.7 runs carry forward (see *Walking Ballista* below). Recorded boards from 2.7 stop being matched, because the server only pairs boards of the current version. The profile on this device moves to version 2 to record which commanders are unlocked.

## What changed

- **Commander unlocks** (`autobattler/profile.mjs`). `STARTERS` are The Ur-Dragon, Edgar Markov and Atraxa. `COMMANDER_UNLOCKS` gives the rest one method each:

  | Commander | Method | Condition |
  | --- | --- | --- |
  | Niv-Mizzet | Legend road | Player level 4 |
  | Rafiq | Quest | 10 fights won in expeditions (`stats.wins`) |
  | Korvold | Boss bounty | The `boss` achievement (win a round 8 fight) |

  A legendary gate pull also unlocks one at random from those you lack. `grantUnlocks` runs after every fight and run settlement. A newly earned commander waits in `heroes.fresh` until the app has revealed it. `unlockProgress` drives the progress bars. Practice records no wins or XP, so it can't unlock anything. A locked commander leads practice only: `startRun` turns an expedition with one into practice.
- **Profile version 2.** It adds `heroes: { owned, fresh }`. A version 1 profile keeps the starters, any commander with mastery above 0 and any commander it has won with. It then opens the commanders whose unlock it has already earned, as fresh reveals. Any other version still starts fresh, and a damaged profile still falls back to its backup.
- **Gate odds.** `GATE.odds` is common 64, rare 26, mythic 7, legendary 3. The pity rule is unchanged: the 10th pull in a row without a rare or better is a rare. A legendary pull with nothing locked becomes a mythic cosmetic, and `pullGate` reports what was rolled as `rolled`. Pulls stay seeded by the profile's gate seed and pull count. The random-number draws come in the same order as before, so a common, rare or mythic pull from a given state picks the same item as 2.7 did.
- **Gate screen** (`arena/gate.mjs`, the stage's `setGate`, `openGate`, `skipGate` and `resetGate`, `gate.css`):
  - **Model and portal.** The gate is a stepped hexagonal platform, two pillars with rune slots, an arch of eleven wedge stones with a keystone gem, and six orbiting crystal shards, about 1,000 triangles. The portal is a dark well under two counter-turning additive swirls, with a core glow and an aura.
  - **Opening.** The roll is a schedule of ticks: about 20, each gap 17% longer than the last, ending on the rarity that was hit. Each tick recolors the portal, the gate's runes and the shards and plays a click. Then the portal swells for 0.55 s and bursts: a flash, sparks, and 6, 10, 14 or 20 beams by rarity, turning slowly. The rim and back lights take the rarity's color. The reward rises from the portal over 0.8 s, and the card appears 0.9 s after the burst.
  - **Reward models.** A rim is a figure base with that rim's color. A title is a swallowtail banner in its rarity's cloth. An arena is a floating island (Dominaria's tree and ruin, Innistrad's graves and lantern, Zendikar's hedrons). A commander is its own figure, cheering.
  - **Skip and motion.** Skip jumps to the burst. Reduced motion shows the reward with steady beams and no roll. Without WebGL the screen shows a CSS gate and the reward card.
- **Unlock reveal.** On the home screen, the first fresh commander opens the gate screen and plays a legendary reveal with its figure. The card names the method it was earned by and offers *Lead with* that commander.
- **Locks in the menus.** On commander select, locked commanders are greyed with a lock. The detail panel shows the method, a progress bar and the gate alternative, and the start button reads *Try in practice*. On the home screen a locked featured commander shows a lock plate with its progress, and the play button becomes *Try … in practice*. The Commanders tab counts unlocked commanders.
- **Guides:**
  - **How to play.** Six SVG pictures (`autobattler/art.mjs`, built with `createElementNS`, no markup strings), each with one line (`HOW_TO` in `autobattler/guide.mjs`). Roles appear as icon chips with a few words (`ROLE_SHORT`), and colors as orbs (`COLOR_SHORT`).
  - **Color guide.** A wheel of the five colors on a pentagon (`WHEEL`, `wheelLines`). The bond's effects are icon chips (`EFFECT_LOOK`); the full sentence from `bonds.mjs` is under *In words*. The tiers are six-pip meters with the steps marked.
  - **Progression.** A level road showing the arenas and Niv-Mizzet at their levels, four stat tiles, mastery rings (unlock progress for locked commanders), and titles. The leaderboard moved to its own tab (below).

- **Reward flight** (`autobattler/tally.mjs`, `flyRewards` in `app.mjs`). The menu remembers the XP and shards it last showed. When the profile holds more, the next home render plays the flight: a banner with an XP chip and a shard chip, orbs arcing (`element.animate`) into the level bar and then the gate card, and the numbers tweening between landings. A level crossed on the way pops the level shield with a toast and a sound. A tap or key skips (capture-phase listener; the layer takes no pointer events, so the tap still lands). Leaving the home screen finishes it. Reduced motion shows the totals at once. An unlock reveal waits until the flight ends.
- **Board colors** (`autobattler/boards.mjs`; `setBoardSkins` in `arena/stage.mjs`). Five skins are gate cosmetics of the new `board` kind. The stage builds each half of the field separately, so a skin repaints only rows 0–3 (yours), with accent lozenges set into the tiles. When you post a recording the equipped skin rides along as `board.skin`. The server's `validateBoard` keeps a known skin id and silently drops anything else, and the simulator never reads it. A player whose recording you meet shows their skin on their half. The gate's reward model for a board is a tilted 3×3 slab of its tiles.
- **Collection locker** (`openCollection`). Three tabs: *Cosmetics* (board colors, figure rims, titles, battlefields, each with *Use*, *Equipped* or a lock), *Commanders* (*Lead*, or the unlock with a progress gauge and *Try in practice*) and *Creatures* (the card list). The gate screen's odds sheet now links here instead of listing cosmetics itself. Clash Royale's Merge Tactics has a collection of the same shape, which is why it stayed.
- **Walking Ballista** (`game-data.mjs`, `roster.mjs`, `simulate.mjs`, `save.mjs`). It takes Ornithopter's slot: colorless, cost 1, printed 0/0 with `counters: 1`, which `baseStats` adds to power and toughness. `range: 3` overrides the reach the simulator would give it, and its `enter_ping` deals 6 to the weakest enemy at the start of the fight and every 12 beats. It is the first **Shooter** (a new role). The figure is a slim plated construct with a crossbow, and it fires a new `bolt` projectile. Its art and printing come from Double Masters #306 (Daniel Ljunggren). `carryForward` lifts a `mana-legends-2.7.0-artifacts` save: Ornithopter becomes Walking Ballista everywhere in it, and a run caught waiting on a recorded opponent goes back to the AI, since 2.7 recordings are no longer served.
- **Balance.** The first tuning (two counters, every 10 beats) lifted planner win rates by 2 to 7 points. The shipped tuning keeps every commander within 4.5 points of 2.7 (`tools/balance-sim.mjs 200`, planner victory %):

  | | Ur-Dragon | Edgar | Atraxa | Niv-Mizzet | Rafiq | Korvold |
  | --- | --- | --- | --- | --- | --- | --- |
  | 2.7 | 34.5 | 33 | 41 | 32.5 | 30.5 | 44 |
  | 2.8 | 35.5 | 37 | 45.5 | 34.5 | 32 | 44 |
- **Bond names** (`bonds.mjs`). Bonds take Magic's names: mono-color, the ten guilds, the five shards and five wedges, the four-color Nephilim names and Five-Color. Effects and tiers are unchanged.
- **Leaderboard tab** (`openLeaderboard`; `getLeaderboard` in `functions/api/mana-legends/service.mjs`). *Lab players* draws a podium for the top three, a list below, and a pinned row with your own place. `GET /api/mana-legends/leaderboard?playerId=` now also returns `me` (name, best round, wins, position) and marks your row `you: true`. No player id is ever sent back, and there is no schema change: the position is a count of players ahead on best round, then wins, then who got there first. Results are cached for 30 seconds. *My records* shows stat tiles and commanders by mastery from this device. It is unranked and never writes to the main site.
- **Profile link.** A profile button in the home top bar and a link in Settings open `https://deep-cuts-edh.pages.dev/profile` in a new tab (`noopener noreferrer`). Nothing about the player is sent there. The matching *Mana Legends* panel on the main site's My Profile is a separate deep-cuts-edh change.
- **Upright phones** (`portrait.css`, loaded last; `uprightQuery` and `placeCells` in `app.mjs`; the stage's `behind` layout). The rotate gate (`needsTurn`, `#rotate-gate`) is removed. Under `(orientation: portrait) and (max-width: 600px)` the HUD is two rows, the bench an eight-column row, and the shop row a grid of five offers over Level, Reroll, Lock and Fight. `--tray-h` is set from the tray's measured height so toasts and the flat board clear it. The 3D stage already switched to `behind` below aspect 1.05. The camera looks down from high above (elevation 0.9). In that layout the daises move off the board's corners (`UPRIGHT_DAIS`, at 0.8 scale; `daisSpot` is used for commanders, spells, meters and framing), your plinths line the right edge of your half and the enemy's stand by its dais (`relicAt`). Scenery keeps clear of both layouts' spots, so turning the phone needs no rebuild. The fit uses the board's corners and both daises, and figures are scaled up (`ZOOM`: creatures 1.45, commanders 1.15, applied to each actor's holder; aim points follow the scale). Upright, `frameBand` ends at the shop cards rather than the bench, because the bench sits on the scene beside your dais. The HUD becomes a strip: each commander's card (portrait and name) with your life as a bar (`--life`), the round with its phase (`data-phase`) under the strip, bond pips as side columns with the next step (`.tier-goal`), a level badge with an XP bar (`--xp`) above your dais, the mana flask beside Fight, and the fielded count shown large and faint on your half. Shop cards, bench slots and commander portraits keep the original card art; figure portraits only stand in when the art can't load. The flat fallback lays the field out as four columns by eight rows. A 600px-or-narrower short phone (height up to 740px) gets a tighter tray. Home (sticky 3×2 dock), commander select, the gate screen (width-sized 4:5 stage), dialogs, the Collection, Settings and the tutorial coach have upright rules. Orientation changes and resizes re-measure the band and re-place the tap targets.
- **Bond swirl** (`bondSwirl` and `setBondAura` in `arena/stage.mjs`). When a bond turns on, `commit()` calls `bondSwirl('A', colors)`: one strand of motes per color spirals up the commander over 1.9 s, with a ring per color and a puff. `syncArena` calls `setBondAura` for both sides with the active bond's colors, and a few motes keep orbiting each commander. They hide during a gate or showcase and when the commander falls, and hold still with reduced motion. The bond toast is gone: `#sr-status` (a polite live region) announces "<bond> bond active." Without the 3D stage, `flashBond` spins a ring of the colors around the chip. The chip itself shows ✦ and pips only. Its accessible name still carries the bond's name and text.
- **Combat log removed from the interface.** The results' log section, the battle bar's Log button and panel, and the live log are gone, with their CSS. `simulate` still returns `log` and `events`, `state.lastLog` and `state.lastResult.log` are still saved, and results, MVP, insights and replays read the events as before.

## Verification

- Unit tests (`node --test tests/*.test.mjs`) cover:
  - the published gate table, including legendary and pity;
  - frequencies within 3% over 4,000 profiles;
  - a legendary pull unlocking a commander, and turning into a mythic once every commander is owned;
  - each unlock method, including Korvold through a real `noteFight` on a round 8 win;
  - version 1 migration;
  - gate and reward model budgets: the gate at 1,400 triangles or fewer, every cosmetic's model at 40 to 500.
- Browser tests (`tests/browser.mjs`) cover:
  - the gate screen: the odds sheet, an opened pull that a reload can't redo, a disabled button without shards;
  - a locked commander offering practice only;
  - a version 1 profile revealing Niv-Mizzet through the gate, keeping Rafiq and leaving Korvold locked;
  - the Collection locker's groups and tabs;
  - the reward flight after a fight, the Leaderboard tab offline and *My records*, and the profile link.
- Unit tests also cover board colors (gate kind, equip, profile validation, the server keeping a known skin and dropping others), the leaderboard's rank and `you` row with no ids, Walking Ballista's stats and range, the 2.7 carry-forward, and the new bond names.
- Screenshots were checked at 1280×800 and 844×390 for:
  - the gate at rest, rolling and bursting;
  - commander, battlefield, title and rim rewards;
  - the three guides;
  - commander select with a locked commander;
  - the home screen, with the reward flight and a level-up;
  - a Starfield board against a recorded Ember board;
  - the Ballista in the shop and in a fight;
  - the Collection, the Leaderboard and My records.
- Upright: `MANA_BROWSER_UPRIGHT=1` runs the whole browser suite at 390×844 with touch. A new test checks the upright field (front row above back row, columns left to right, tiles at least 56px, the back row clear of the tray, five shop cards with whole names, no sideways scroll) and that turning the phone re-frames it. The play test checks that the bond is announced without a toast, and that a fight shows no log while the result still holds one. Screenshots were checked at 390×844, 375×667 and 768×1024 for the shop, a placed board, a fight, results, every home tab, the gate and its reward, Settings, the Artifact Cache and all five tutorial steps.
- The card art cannot be fetched from this sandbox. Portraits fall back to the figures there, as they would for a player whose network blocks the art.
