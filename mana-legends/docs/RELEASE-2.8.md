# Planar Gate, commander unlocks and picture guides · Game Lab release notes

2.8 changes no fight, shop or economy rule. The rules version stays `mana-legends-2.7.0-artifacts`, so runs and recorded boards are unchanged. The profile on this device moves to version 2 to record which commanders are unlocked.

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
  - **Progression.** A level road showing the arenas and Niv-Mizzet at their levels, four stat tiles, mastery rings (unlock progress for locked commanders), titles, and the leaderboard folded into a details element.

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
  - a version 1 profile revealing Niv-Mizzet through the gate, keeping Rafiq and leaving Korvold locked.
- Screenshots were checked at 1280×800 and 844×390 for:
  - the gate at rest, rolling and bursting;
  - commander, battlefield, title and rim rewards;
  - the three guides;
  - commander select with a locked commander;
  - the home screen.
- The card art cannot be fetched from this sandbox. Portraits fall back to the figures there, as they would for a player whose network blocks the art.
