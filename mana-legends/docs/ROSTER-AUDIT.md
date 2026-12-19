# Expedition and creature balance audit

## Reproduce

Run these commands at the repository root with Node 24. Only the temporary results directory receives output. A comparison fails if a seed, plane, commander or pilot does not match.

~~~sh
results=$(mktemp -d)
git archive ad177ee71309e8f4691784aea52a48b0753313b5 mana-legends/autobattler | tar -x -C "$results"
mkdir "$results/mana-legends/tools"
cp mana-legends/tools/expedition-audit.mjs "$results/mana-legends/tools/"
node "$results/mana-legends/tools/expedition-audit.mjs" 24 > "$results/before.json"
node mana-legends/tools/expedition-audit.mjs 24 "$results/before.json" > "$results/after.json"
~~~

## Expedition victories

The audit takes the first 24 natural seeds per plane in the sequence 1000 + 7919 × i, starting at i = 0. Each of 144 seeds runs once per commander and pilot. The bots use the real lineup, offers, reserves, merges, levels, AI, placement, artifacts and income. They take the first cache option, put ranged units in back and invest in merges. Both builds rotate a policy every four seeds on each plane. They accept neither optional offer, take affordable bargains, take elite battles, or take both. Power favors higher-cost recruits. Formation favors additional pips in colors already present. Engine follows the commander’s shop hints. These are automated strategies, with no manual counters or special Rafiq strategy.

In 2.19.0, 760 of 2592 expeditions ended in victory across 20697 fights. The average run won 6.26 fights. In 2.20.0, 760 of 2592 expeditions ended in victory across 20697 fights, averaging 6.26 wins. All paired expedition summaries were identical. The observed change was 0.00 percentage points (approximate 95% interval 0.00 to 0.00).

Each group of four seeds on a plane cycles through the four evolution paths, holding the choice fixed across commanders and pilots. The overall interval uses a normal approximation for paired differences, aggregating all pilots and commanders on one seed before calculating sample variance within each plane. Plane strata receive equal weight. Treat the subgroup rows as descriptive. Only 24 seeds contribute to each plane, and reusing a seed does not create independent evidence.

| Group | Runs | 2.19.0 | Current | Change (pp) |
|---|---:|---:|---:|---:|
| All | 2592 | 29.32% | 29.32% | 0.00 |
| Power | 864 | 28.82% | 28.82% | 0.00 |
| Formation | 864 | 26.97% | 26.97% | 0.00 |
| Engine | 864 | 32.18% | 32.18% | 0.00 |
| The Ur-Dragon | 432 | 22.92% | 22.92% | 0.00 |
| Edgar Markov | 432 | 32.41% | 32.41% | 0.00 |
| Atraxa, Praetors' Voice | 432 | 29.63% | 29.63% | 0.00 |
| Niv-Mizzet, Parun | 432 | 31.25% | 31.25% | 0.00 |
| Rafiq of the Many | 432 | 32.18% | 32.18% | 0.00 |
| Korvold, Fae-Cursed King | 432 | 27.55% | 27.55% | 0.00 |
| Ravnica | 432 | 36.34% | 36.34% | 0.00 |
| Innistrad | 432 | 33.80% | 33.80% | 0.00 |
| Zendikar | 432 | 21.30% | 21.30% | 0.00 |
| Kamigawa | 432 | 28.47% | 28.47% | 0.00 |
| Theros | 432 | 29.63% | 29.63% | 0.00 |
| Dominaria | 432 | 26.39% | 26.39% | 0.00 |

## Same-cost substitutions

A second experiment tests every recruit with every commander on the first eight seeds per plane. It replaces one slot on a synthetic round-six AI team against a fixed AI rival. Within each fixture every replacement inherits the same position, star rank, equipment and combat seed. Bonds and color tiers recalculate normally. These probes bypass the shop and player choices, so they measure immediate combat contribution only. Treasure payouts, merge availability, intentional positioning and long-term growth require separate playtests.

Each card appears in 288 probes across all commanders, totaling 14,688 extra fights per version. The table compares the recruit’s win rate to the average of all *other* recruits at its mana cost, in percentage points. The last column suggests two commanders to playtest based on the largest differences versus same-cost alternatives under each commander. These are exploratory leads from 48 paired fixtures per commander, without correction for multiple comparisons. They do not establish mechanical synergy or justify a stat change by themselves. The JSON includes exact named synergies and individual win rates.

| Recruit | Mana | Role | 2.19.0 (pp) | Current (pp) | Try with |
|---|---:|---|---:|---:|---|
| Goblin Guide | 1 | Fighter | +0.91 | +0.91 | Dragon, Korvold |
| Healer's Hawk | 1 | Flier | +1.69 | +1.69 | Atraxa, Korvold |
| Llanowar Elves | 1 | Support | +3.65 | +3.65 | Korvold, Rafiq |
| Ornithopter | 1 | Support | -1.82 | -1.82 | Niv, Atraxa |
| Siren Stormtamer | 1 | Support | -4.56 | -4.56 | Niv, Rafiq |
| Soul Warden | 1 | Healer | +1.30 | +1.30 | Atraxa, Edgar |
| Stromkirk Noble | 1 | Fighter | -1.04 | -1.04 | Edgar, Dragon |
| Typhoid Rats | 1 | Assassin | +4.43 | +4.43 | Rafiq, Atraxa |
| Walking Ballista | 1 | Shooter | -4.56 | -4.56 | Niv, Dragon |
| Adanto Vanguard | 2 | Tank | -2.00 | -2.00 | Edgar, Atraxa |
| Bloodghast | 2 | Fighter | +0.64 | +0.64 | Edgar, Rafiq |
| Child of Night | 2 | Fighter | +2.89 | +2.89 | Edgar, Atraxa |
| Ice-Fang Coatl | 2 | Flier | +2.89 | +2.89 | Rafiq, Korvold |
| Qasali Pridemage | 2 | Support | +1.01 | +1.01 | Korvold, Niv |
| Runeclaw Bear | 2 | Fighter | -3.88 | -3.88 | Atraxa, Dragon |
| Sakura-Tribe Elder | 2 | Support | -5.01 | -5.01 | Atraxa, Dragon |
| Spellstutter Sprite | 2 | Disruptor | +1.01 | +1.01 | Niv, Rafiq |
| Steel Overseer | 2 | Support | -2.00 | -2.00 | Niv, Korvold |
| Stoneforge Mystic | 2 | Support | +0.64 | +0.64 | Atraxa, Dragon |
| Thalia, Guardian of Thraben | 2 | Disruptor | +1.01 | +1.01 | Niv, Atraxa |
| Viashino Pyromancer | 2 | Mage | -6.89 | -6.89 | Niv, Korvold |
| Young Pyromancer | 2 | Mage | +9.66 | +9.66 | Korvold, Dragon |
| Aether Adept | 3 | Disruptor | -2.71 | -2.71 | Niv, Dragon |
| Banisher Priest | 3 | Disruptor | -4.24 | -4.24 | Niv, Atraxa |
| Centaur Courser | 3 | Fighter | +1.87 | +1.87 | Rafiq, Edgar |
| Eternal Witness | 3 | Support | -1.94 | -1.94 | Edgar, Atraxa |
| Guttersnipe | 3 | Mage | -4.62 | -4.62 | Dragon, Niv |
| Kitchen Finks | 3 | Healer | +5.31 | +5.31 | Atraxa, Rafiq |
| Man-o'-War | 3 | Disruptor | -3.47 | -3.47 | Rafiq, Atraxa |
| Mayhem Devil | 3 | Fighter | -3.09 | -3.09 | Dragon, Korvold |
| Phantom Warrior | 3 | Assassin | +4.93 | +4.93 | Dragon, Rafiq |
| Reflector Mage | 3 | Disruptor | +3.02 | +3.02 | Niv, Korvold |
| Vampire Nighthawk | 3 | Flier | +4.93 | +4.93 | Edgar, Atraxa |
| Bloodbraid Elf | 4 | Fighter | -3.65 | -3.65 | Dragon, Niv |
| Hellrider | 4 | Fighter | +3.39 | +3.39 | Dragon, Korvold |
| Kalitas, Traitor of Ghet | 4 | Fighter | +2.99 | +2.99 | Edgar, Atraxa |
| Murderous Redcap | 4 | Assassin | -3.65 | -3.65 | Dragon, Korvold |
| Ravenous Chupacabra | 4 | Assassin | -2.86 | -2.86 | Korvold, Niv |
| Restoration Angel | 4 | Flier | +1.04 | +1.04 | Atraxa, Niv |
| Rumbling Baloth | 4 | Tank | -1.30 | -1.30 | Rafiq, Dragon |
| Sheoldred, the Apocalypse | 4 | Fighter | +7.29 | +7.29 | Atraxa, Edgar |
| Solemn Simulacrum | 4 | Tank | -3.26 | -3.26 | Rafiq, Dragon |
| Baneslayer Angel | 5 | Flier | -3.30 | -3.30 | Niv, Atraxa |
| Consecrated Sphinx | 5 | Flier | -5.64 | -5.64 | Atraxa, Niv |
| Craterhoof Behemoth | 5 | Support | +3.34 | +3.34 | Edgar, Dragon |
| Gray Merchant of Asphodel | 5 | Mage | -0.17 | -0.17 | Rafiq, Korvold |
| Mulldrifter | 5 | Support | -7.99 | -7.99 | Edgar, Niv |
| Serra Angel | 5 | Flier | +6.86 | +6.86 | Niv, Edgar |
| Thragtusk | 5 | Healer | +4.90 | +4.90 | Dragon, Edgar |
| Thundermaw Hellkite | 5 | Disruptor | +0.22 | +0.22 | Rafiq, Edgar |
| Wurmcoil Engine | 5 | Tank | +1.78 | +1.78 | Korvold, Atraxa |

## Next balance checks

- Replay the widest commander gap with manual positioning and rerolls. Compare a multicolor rush under The Ur-Dragon against an Edgar drain opening on the same seeds. Measure how often each reaches the boss and how often the boss is beaten.
- In the 2.19.0 probes Young Pyromancer beat cost peers by 9.66 points. Test token and casting counters before tuning. Mulldrifter trailed peers by 7.99 points. Repeat with protected rear placements and a deliberately chosen team before changing support numbers.
- Centaur Courser has no named synergy in 2.19.0. Its immediate baseline difference of +1.87 points makes it a useful comparison for vanilla power. Test an early green tier under The Ur-Dragon and an equipped Rafiq formation.
- Validate commander and plane changes on held-out seeds. Bots can overuse inexpensive Ravnica rerolls and miss Zendikar’s late rival upgrades. Review actual positioning and purchase decisions with players before setting target clear rates.
