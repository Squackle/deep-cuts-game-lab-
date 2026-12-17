# Mana Legends 2.13: combo engines and commander evolution

Rules version `mana-legends-2.13.0-combos`. This note covers phases 2 and 3 of the overhaul: how combos resolve, what each creature is for, how commanders evolve, the switched-off spell timing prototype, and the simulations behind the numbers. Everything here is measured with the scripts named below; nothing was checked in a browser.

## Three ways to win

- **Raw power:** big creatures, stars and gear. The 14 creatures with no combo (listed under the audit) belong here, along with every creature's stats.
- **Formations:** bonds, positions and the commander plan, as before.
- **Combo engines:** 37 creatures now carry a combo, a rule of the form "whenever X happens, do Y". Combos are grouped into nine archetypes, shown on the card as a Combo line and a Connects line that names the creatures it works with.

| Archetype | What it does |
|---|---|
| ⚱ Sacrifice | Profits when your own creatures die |
| ↺ Resurrection | Comes back, or rewards a return |
| ✦ Token swarm | Makes tokens, or pays off a wide board |
| ☄ Spell chain | Answers other abilities and your commander's spells |
| ♥ Lifegain | Turns life gained into damage and growth |
| ⚙ Equipment | Gets more from the gear it wears |
| ⛨ Shield wall | Shields that grow, return, or pay off when they break |
| ◆ Treasure | Treasure made in a fight fuels damage and speed |
| ✈ Assassins | Evasive creatures that land critical hits on the back row |

## How combos resolve

- **One queue, first in, first out.** Every event a combo can listen for (17 kinds: deaths, returns, tokens, casts, life gained, overheal, shields breaking, Treasure, attacks, kills and more) goes into one queue. Deaths go through the same queue, so a death that sets off another death resolves in a fixed order. The same boards and seed always give the same fight.
- **A combo never answers its own effect**, so a creature can't trigger itself forever.
- **Bounds:** a chain may be at most 12 links deep, at most 120 triggers resolve in one beat and 2,400 in a fight. When a bound is hit, the rest of that chain fizzles and the fight log shows a ∞ line that says so. In tests no AI board ever hits a bound (`tests/combos.test.mjs`).
- **Per-creature limits, not low caps.** Each combo can fire a set number of times a fight, scaled by stars, sized so a well-built combo fires through most of a fight. Treasure combos keep firing after the mana bank is full: the bank caps mana, not the combo.
- **After the fight**, the result screen lists which combos fired and what they did (damage, healing, shields, growth, tokens).

## Creature audit

Every creature, with its role, archetypes, combo at 2 stars, how many other creatures it connects with, and which commanders it feeds. Generated from the game data.

| Cost | Creature | Role | Archetypes | Combo (at 2 stars) | Partners | Commanders it feeds |
|---|---|---|---|---|---|---|
| 1 | Goblin Guide | Fighter | Assassins | Its first attack is critical: double damage. | 6 | Korvold |
| 1 | Healer's Hawk | Flier | Lifegain, Assassins | Whenever your side gains life, gets +2 attack and +8 life. Up to 5 times a fight. | 14 | Atraxa, Korvold |
| 1 | Llanowar Elves | Support | Treasure | Whenever you make a Treasure, your creatures attack 2 beat sooner. Up to 3 times a fight. | 3 | Niv-Mizzet, Korvold |
| 1 | Ornithopter | Support | Equipment, Shield wall | An artifact that shields your strongest creature. | 9 | Atraxa, Niv-Mizzet, Korvold |
| 1 | Siren Stormtamer | Support | Shield wall, Spell chain | Whenever one of your shields breaks, gives that creature a new shield of 16. Up to 3 times a fight. | 9 | Atraxa, Niv-Mizzet, Korvold |
| 1 | Soul Warden | Healer | Token swarm, Lifegain | Whenever another creature joins your side, heals your weakest creature for 8. Up to 6 times a fight. | 12 | Niv-Mizzet, Korvold |
| 1 | Stromkirk Noble | Fighter | — | — | 0 | Edgar Markov, Korvold |
| 1 | Typhoid Rats | Assassin | Sacrifice | When it dies, the creature that killed it is stunned for 6 beats. Up to 1 time a fight. | 5 | Atraxa, Korvold |
| 1 | Walking Ballista | Shooter | Spell chain, Equipment | Pings again and again: every ping counts as an ability for spell combos. | 9 | Niv-Mizzet, Korvold |
| 2 | Adanto Vanguard | Tank | Resurrection | When it survives a deadly blow, gets +16 attack. Up to 1 time a fight. | 5 | Edgar Markov, Korvold |
| 2 | Bloodghast | Fighter | Sacrifice, Resurrection | Whenever another of your creatures dies, gets +6 attack. Up to 4 times a fight. | 9 | Edgar Markov, Korvold |
| 2 | Child of Night | Fighter | Lifegain | Whenever your side gains life past full, drains 8 life from the weakest enemy. Up to 4 times a fight. | 9 | Edgar Markov, Atraxa, Korvold |
| 2 | Ice-Fang Coatl | Flier | Assassins | Its attacks on enemies placed behind their front row are critical: double damage. | 6 | The Ur-Dragon, Atraxa, Niv-Mizzet, Korvold |
| 2 | Qasali Pridemage | Support | — | — | 0 | The Ur-Dragon, Niv-Mizzet, Korvold |
| 2 | Runeclaw Bear | Fighter | Equipment | Equipment on it gives 50% more attack and life. | 5 | Korvold |
| 2 | Sakura-Tribe Elder | Support | Sacrifice, Treasure | Leaves a Treasure when it dies: fodder that feeds Treasure and sacrifice combos. | 6 | Korvold |
| 2 | Spellstutter Sprite | Disruptor | — | — | 0 | Atraxa, Korvold |
| 2 | Steel Overseer | Support | Equipment | Grows your artifact and equipped creatures again and again. | 5 | Niv-Mizzet, Korvold |
| 2 | Stoneforge Mystic | Support | Equipment, Shield wall | Whenever one of your equipped creatures destroys a creature, it gets +8 attack. Up to 3 times a fight. | 9 | Niv-Mizzet, Korvold |
| 2 | Thalia, Guardian of Thraben | Disruptor | — | — | 0 | Niv-Mizzet, Korvold |
| 2 | Viashino Pyromancer | Mage | Spell chain | Whenever your commander casts a spell, deals 12 damage to a random enemy. Up to 3 times a fight. | 4 | Niv-Mizzet, Korvold |
| 2 | Young Pyromancer | Mage | Spell chain, Token swarm | Also makes an Elemental whenever another of your creatures uses its ability. Up to 2 times a fight. | 10 | Korvold |
| 3 | Aether Adept | Disruptor | — | — | 0 | Niv-Mizzet |
| 3 | Banisher Priest | Disruptor | — | — | 0 | Niv-Mizzet |
| 3 | Centaur Courser | Fighter | Equipment | Equipment on it gives 50% more attack and life. | 5 | — |
| 3 | Eternal Witness | Support | Resurrection | Returns the first of your creatures to die (the first two at 3 stars). | 5 | Korvold |
| 3 | Guttersnipe | Mage | Spell chain | Whenever another of your creatures uses its ability, deals 8 damage to a random enemy. Up to 4 times a fight. | 4 | Niv-Mizzet |
| 3 | Kitchen Finks | Healer | Resurrection, Lifegain | Persists once, and gives life again when it returns. | 14 | The Ur-Dragon, Niv-Mizzet, Korvold |
| 3 | Man-o'-War | Disruptor | — | — | 0 | Niv-Mizzet |
| 3 | Mayhem Devil | Fighter | Sacrifice, Treasure | Whenever you make a Treasure, deals 12 damage to a random enemy. Up to 5 times a fight. | 6 | The Ur-Dragon, Korvold |
| 3 | Phantom Warrior | Assassin | Assassins | Its attacks on enemies placed behind their front row are critical: double damage. | 6 | Rafiq of the Many |
| 3 | Reflector Mage | Disruptor | — | — | 0 | The Ur-Dragon, Niv-Mizzet |
| 3 | Vampire Nighthawk | Flier | Assassins, Lifegain | Whenever it destroys a creature, it attacks again 8 beats sooner. Up to 3 times a fight. | 14 | Edgar Markov, Atraxa |
| 4 | Bloodbraid Elf | Fighter | — | — | 0 | The Ur-Dragon, Niv-Mizzet, Rafiq of the Many |
| 4 | Hellrider | Fighter | Token swarm | Each of your attacks deals extra damage, so a wide board of tokens hits hardest. | 6 | Rafiq of the Many |
| 4 | Kalitas, Traitor of Ghet | Fighter | Token swarm, Lifegain | Turns fallen enemies into Zombie tokens. | 12 | Edgar Markov, Atraxa, Rafiq of the Many |
| 4 | Murderous Redcap | Assassin | Sacrifice, Resurrection | Whenever one of your creatures returns to the fight, deals 16 damage to a random enemy. Up to 3 times a fight. | 9 | The Ur-Dragon, Niv-Mizzet, Rafiq of the Many, Korvold |
| 4 | Ravenous Chupacabra | Assassin | — | — | 0 | Niv-Mizzet, Rafiq of the Many |
| 4 | Restoration Angel | Flier | Resurrection, Shield wall | Whenever one of your creatures returns to the fight, gives it a shield of 24. Up to 3 times a fight. | 10 | Atraxa, Niv-Mizzet, Rafiq of the Many |
| 4 | Rumbling Baloth | Tank | — | — | 0 | Rafiq of the Many |
| 4 | Sheoldred, the Apocalypse | Fighter | Lifegain | Whenever your side gains life, deals 8 damage to a random enemy. Up to 6 times a fight. | 9 | Atraxa, Niv-Mizzet, Rafiq of the Many |
| 4 | Solemn Simulacrum | Tank | Treasure, Sacrifice | Leaves Treasure when it dies. | 6 | Rafiq of the Many, Korvold |
| 5 | Baneslayer Angel | Flier | Shield wall, Lifegain | Shields itself, and its lifelink feeds lifegain combos. | 14 | Atraxa, Niv-Mizzet, Rafiq of the Many |
| 5 | Consecrated Sphinx | Flier | — | — | 0 | Atraxa, Rafiq of the Many |
| 5 | Craterhoof Behemoth | Support | Token swarm | Whenever you make a token, it gets +8 attack. Up to 6 times a fight. | 6 | Niv-Mizzet, Rafiq of the Many |
| 5 | Gray Merchant of Asphodel | Mage | — | — | 0 | Niv-Mizzet, Rafiq of the Many |
| 5 | Mulldrifter | Support | — | — | 0 | Atraxa, Niv-Mizzet, Rafiq of the Many |
| 5 | Serra Angel | Flier | Shield wall, Assassins | Whenever one of your shields breaks, gets +6 attack. Up to 4 times a fight. | 11 | Atraxa, Rafiq of the Many |
| 5 | Thragtusk | Healer | Token swarm, Lifegain | When it dies, leaves a 3/3 Beast token. Up to 1 time a fight. | 12 | Niv-Mizzet, Rafiq of the Many, Korvold |
| 5 | Thundermaw Hellkite | Disruptor | Assassins | Grounds enemy fliers when it enters. | 6 | Atraxa, Niv-Mizzet, Rafiq of the Many |
| 5 | Wurmcoil Engine | Tank | Token swarm, Lifegain | Splits into two Wurm tokens when it dies. | 12 | Atraxa, Rafiq of the Many, Korvold |

**No combo (14):** Stromkirk Noble, Qasali Pridemage, Spellstutter Sprite, Thalia, Aether Adept, Banisher Priest, Man-o'-War, Reflector Mage, Bloodbraid Elf, Ravenous Chupacabra, Rumbling Baloth, Consecrated Sphinx, Gray Merchant of Asphodel and Mulldrifter. These are raw-power or answer creatures; each still has a role, a bond and (from 2.11) a commander it suits.

## Commander evolution

When round 4 and round 7 start (after fights 3 and 6), the commander evolves. The player picks one of two upgrades, like the Artifact Cache, and the fight waits until they choose. AI rivals evolve on the same schedule from their own seed. Each upgrade changes how the commander plays; none is a flat percentage.

| Commander | After fight 3 | After fight 6 |
|---|---|---|
| The Ur-Dragon | 🔥 Rising Fire: Dragon's Fire comes 8 beats sooner and each one burns hotter (+50%, +100%, ...) · 🐉 Brood of Colors: a Dragon whelp at 3 or 4 colors, two at 5, two-star from round 6 | 🌪 Elemental Storm: Fire burns every other enemy for 80% · ◈ Prismatic Scales: shields of 4 per color per round |
| Edgar Markov | 🦇 Bloodline: a fallen Vampire rises as a Vampire token, twice a fight · 🍷 Crimson Feast: Sorin's Thirst hits 50% harder and drains two | 👑 Eternal Court: Vampire tokens fly with +50% attack and life · 🩸 Endless Hunger: overheal drains the weakest enemy |
| Atraxa | ⛨ Phyrexian Ward: a broken shield grows the others · ✧ Four Virtues: keyword creatures start shielded | 🌿 Compleat Growth: Gambit also gives life · ✶ Praetor's Legacy: each death grows the rest |
| Niv-Mizzet | ⚡ Chain Lightning: Sparks arc for 80% · 💥 Overload: Outburst counts 6 Sparks and splashes | 🌀 Mind Flow: each Spark grows the creature that set it off · 🎇 Crescendo: each Spark hits 4 harder than the last |
| Rafiq | ⚔ Avenger: the champion grows when allies die · 🛡 Armory: equipment gives twice as much | ✸ Flurry: Courage grants two more critical strikes · ↺ Undying Knight: the champion survives one death |
| Korvold | ⚱ Sacrificial Altar: a creature below half life is sacrificed to hit the strongest enemy for 4x its attack and leave a Treasure · ◆ Dragon's Hoard: each Treasure gives +4 attack per round | ☄ Gleeful Fling: Fling 14 beats sooner, hurls at 2 allies for 4x · 🍖 Gorge: each death feeds your strongest creature |

Evolutions are saved with the run, recorded on online boards, checked by the server-side validator (`online.mjs`, a board can't carry an upgrade its round couldn't have earned) and shown on the commander chip and card. A 2.11.0 save carries over; if it is already past round 4 or 7 it is offered the evolution it missed.

### Evolution power (isolated)

Each commander's AI boards at round 7 (about 500 per commander) fight 200 boards of other commanders, 10 fights each, with each evolution choice and with none. Win rate in percent; draws count half. Script: `node tools/evolution-power.mjs 7`.

```
the-ur-dragon 524 | none 45.0 | ur-rising 55.8 | ur-brood 64.5 | ur-rising+ur-storm 75.2 | ur-rising+ur-scales 76.7 | ur-brood+ur-storm 74.8 | ur-brood+ur-scales 82.2
edgar-markov 465 | none 45.3 | edgar-bloodline 56.5 | edgar-feast 54.0 | edgar-bloodline+edgar-court 66.0 | edgar-bloodline+edgar-hunger 65.0 | edgar-feast+edgar-court 63.2 | edgar-feast+edgar-hunger 60.7
atraxa 529 | none 58.8 | atraxa-ward 65.5 | atraxa-virtue 64.0 | atraxa-ward+atraxa-growth 73.8 | atraxa-ward+atraxa-legacy 74.0 | atraxa-virtue+atraxa-growth 73.8 | atraxa-virtue+atraxa-legacy 73.8
niv-mizzet 496 | none 44.3 | niv-chain 51.2 | niv-overload 54.3 | niv-chain+niv-flow 62.2 | niv-chain+niv-crescendo 60.8 | niv-overload+niv-flow 64.2 | niv-overload+niv-crescendo 59.3
rafiq 502 | none 69.8 | rafiq-avenger 76.3 | rafiq-armory 74.2 | rafiq-avenger+rafiq-flurry 83.5 | rafiq-avenger+rafiq-undying 85.3 | rafiq-armory+rafiq-flurry 83.2 | rafiq-armory+rafiq-undying 83.0
korvold 483 | none 35.5 | korvold-altar 40.0 | korvold-hoard 42.3 | korvold-altar+korvold-fling 44.5 | korvold-altar+korvold-gorge 52.5 | korvold-hoard+korvold-fling 47.2 | korvold-hoard+korvold-gorge 57.0
```

Each first pick adds 4 to 20 points over no evolution, and both picks together add 9 to 37. The two choices at each step stay within about 13 points of each other in this test, and within about 6 points in the expedition simulations below, where economy and the shop also count.

## Spell timing prototype (off)

`autobattler/timing.mjs` holds three timings for the commander spell: automatic (as now), early (first cast 8 beats sooner, then 4 beats slower each time) and late (8 beats later, 20% stronger). `SPELL_TIMING_LIVE` is `false`: boards ignore any timing field, online boards drop it, and simulate() only reads it when a test passes `{ spellTiming: true }`. Auto casting and replays are unchanged. It stays off until fairness in async play is shown.

## Expedition simulations

Seeded runs through the real shop and fight code (`/home/user/bal/scripts`, 300 runs per commander per style; styles planner, careful, aggro, econ, stacker, tall and novice; evolutions picked at random). Percent of expeditions won, novice excluded from the commander rows.

| Commander | 2.11.0 (main) | Combos only | 2.13.0 |
|---|---|---|---|
| Atraxa | 36.5 | 38.1 | 37.1 |
| Edgar Markov | 31.3 | 32.3 | 30.4 |
| Korvold | 33.2 | 35.8 | 33.3 |
| Niv-Mizzet | 32.5 | 32.0 | 31.3 |
| Rafiq | 37.3 | 39.6 | 39.2 |
| The Ur-Dragon | 23.2 | 24.2 | 31.2 |
| Spread | 14.1 | 15.4 | 8.8 |

By archetype (combos-only build, 200 runs per commander, a bot that buys toward one archetype): every archetype wins 24.8% to 29.5% of runs, with tokens and assassins on top and sacrifice and equipment at the bottom.

## Speed

`simulate()` on 4,000 AI-vs-AI fights on this sandbox: about 0.5 ms per fight on 2.11.0 and about 0.7 ms on 2.13.0 (three runs each, noisy), with about 115 events per fight instead of 105. One fight runs per round, so this does not touch frame rate. Arena drawing was not changed here.

## Not checked

- No browser check: the evolution panel, the Evolve button and the new card lines were checked by tests and `node --check` only.
- Recorded rivals from 2.11.0 boards are not used in 2.13.0, as with every rules change.
