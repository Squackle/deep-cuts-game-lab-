# Mana Legends 2.2 balance report

Every number here comes from running the game's own code, not from estimates. Re-run the full-run numbers with:

```
node mana-legends/tools/balance-sim.mjs 200            # the 2.2 AI
node mana-legends/tools/balance-sim.mjs 200 --ai=legacy  # the 2.1 AI, same players
node mana-legends/tools/balance-sim.mjs 1 --trace       # round-by-round boards for six sample runs
```

The tool plays whole expeditions through `economy.mjs` (buy, reroll, level up, sell, place, fight, next round) and `simulate.mjs`. It uses fixed seeds, so a run repeats exactly. Two scripted players stand in for people:

- **Novice**: buys the first creature it can afford, keeps whatever is fielded and fills empty places from the bench in order. It never levels up, rerolls or sells. This is a deliberately weak floor, not a model of a typical player.
- **Planner**: buys toward merges and its commander's plan, keeps 10 mana for interest once its board is full, levels on a schedule (level 2 + round/2, one more from round 6), rerolls when it holds 14 or more, sells lone 1★ creatures when the bench passes 4, and stands melee in front of ranged.

Neither player rearranges for the enemy board, plays Rafiq's "go tall" plan on purpose, or reads the opponent. Real players will do better than the planner in some ways and worse in others.

## What changed and why

1. **The AI no longer outlevels the player.** In 2.1 the AI fielded `1 + round` levels' worth of creatures: 5 creatures at round 3 and 8 at round 6, when an on-schedule player has 4 and 6. Its creatures were random, stood in shop order, and only one became 2★ (from round 6). 2.2 replaces that with an explicit curve (`OPPONENT_CURVE` in `economy.mjs`): level, mana budget and free 2★ upgrades per round, ending in a stronger round 8 boss.
2. **The AI builds coherent boards.** It draws its commander first, then weights its picks toward that commander's colors and plan and avoids duplicates. It stands melee in front, ordered by toughness, with ranged creatures behind.
3. **The AI only picks costs its level's shop can roll.** Without this, a round 1 AI with 5 mana could field a single Baneslayer Angel (300 life, 54 attack). Found by tracing round 1 fights.
4. **Korvold was too strong when played to plan.** With the 2.2 AI, Korvold planners won 75% of expeditions against 21–37% for the other commanders. Zeroing his death bonus dropped him to 19%, so the bonus was the driver. Two changes:
   - The bonus each death gives the rest of his board drops from `4 + round` to `1 + floor(round / 2)`.
   - The mana his passive pays after a fight is capped at 2 instead of 3.
   
   Fling is unchanged: dropping the doubling of the thrown creature's attack moved his rate by only 2 points, so it stayed as it was.
5. **An expedition is exactly 8 fights.** In 2.1 a run could lose round 8 and keep going. Now round 8 is the boss: winning it is a victory, and losing it ends the run. A 2.1 save already past round 8 is closed as a finished run.

No creature stats, trait thresholds or shop odds changed.

## Results: full expeditions (200 runs per commander, seeds 1000 + 7919·i)

### 2.2 AI

| Planner | Victory | Avg. fights won | Avg. fights | Ran out of life |
| --- | --- | --- | --- | --- |
| The Ur-Dragon | 35.5% | 4.13 | 7.78 | 36.0% |
| Edgar Markov | 34.0% | 4.71 | 7.96 | 24.0% |
| Atraxa | 31.5% | 3.81 | 7.72 | 43.5% |
| Niv-Mizzet | 37.0% | 4.46 | 7.83 | 29.5% |
| Rafiq of the Many | 23.0% | 3.89 | 7.75 | 46.5% |
| Korvold | 40.5% | 3.31 | 7.72 | 38.5% |

Planner fight win rate by round: R1 63%, R2 67%, R3 64%, R4 48%, R5 41%, R6 54%, R7 37%, R8 (boss) 41%.

The novice never completes an expedition (0.0% for every commander). It averages 1.0–2.1 fights won, and its win rate falls from 44–55% in rounds 1–3 to 11% at round 4.

### 2.1 AI, same players and rules

| Planner | Victory | Avg. fights won | Ran out of life |
| --- | --- | --- | --- |
| The Ur-Dragon | 30.5% | 3.13 | 63.5% |
| Edgar Markov | 31.5% | 3.58 | 58.5% |
| Atraxa | 27.0% | 2.96 | 67.0% |
| Niv-Mizzet | 37.5% | 3.51 | 54.0% |
| Rafiq of the Many | 20.0% | 3.10 | 73.0% |
| Korvold | 30.5% | 2.36 | 66.5% |

Planner fight win rate by round: R1 62%, R2 77%, R3 30%, R4 51%, R5 23%, R6 23%, R7 19%, R8 58%.

**Reading it.** The 2.1 AI had a cliff at round 3, where its level jumped ahead of the player's, and an easy round 8. The 2.2 curve is smoother: a careful player wins about two fights in three early and a little under half late, and the boss is the hardest fight but not the easiest. Victory rates moved only a few points, but fewer runs die early: "ran out of life" fell from 54–73% to 24–47%.

## Results: single fights (commanders on the same random boards)

Same random AI boards with each pair of commanders swapped in, 300 seeds × rounds 1, 3, 5 and 8 × all 30 ordered commander pairs (36,000 fights). This isolates the commander from the board-building.

| Commander | Win rate |
| --- | --- |
| The Ur-Dragon | 50.4% |
| Edgar Markov | 60.0% |
| Atraxa | 47.6% |
| Niv-Mizzet | 51.3% |
| Rafiq of the Many | 59.4% |
| Korvold | 31.4% |

Fight length (ticks): p10 27, median 44, p90 74. At 230 ms per tick that is roughly 6 to 17 seconds at 1×.

Korvold is weak on a board that was not built for him and strong on one that was, which is what his "Hard" rating and sacrifice plan describe. Edgar and Rafiq gain from boards the AI built for other commanders: Edgar always gets one token, and Rafiq gains from any open space. The 2.1 README's "47–55%" was measured against the 2.1 AI's boards and no longer applies.

## Known limits and follow-ups

- The scripted planner does not play Rafiq's plan (fielding fewer, stronger creatures). Rafiq's 23% is the floor of the commander range for that reason. A human following the plan should do better.
- No measurements come from human play. The Lab's balance page (`/mana-legends/balance/`) collects real runs once players use 2.2. Its numbers should replace these.
- New tribal rules and further trait changes were deliberately deferred, so the balance changes stay small enough to measure.
