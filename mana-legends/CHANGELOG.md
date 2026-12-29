# Mana Legends changelog

## 2.21.1 · Results replay icon

The Replays & sharing button on the fight results card keeps its play icon at button size. The unsized SVG had grown to hundreds of pixels and covered the result, worst on a phone held sideways. Combat rules stay `mana-legends-2.21.0-balance`.

## 2.21.0 · Balance: colors, commanders and 3-stars

Combat rules move to `mana-legends-2.21.0-balance`. Saves from 2.13–2.20 carry over (a fight already played is settled, never refought), fight history from older rules drops off, and recorded rivals come from 2.21 boards only.

- **Colors:** Blue's ability speed is 10/22/34% (was 15/30/45%). Black lifesteals 25/40/45% (was 15/30/30%) and executes from 4 pips (below 10%, below 20% at 6). White shields 38/85/150 (was 36/80/140). Green adds 14/30/50% life (was 12/28/50%).
- **Commanders:** The Ur-Dragon's fire adds 40% per color (was 30%) and starts at 18 (was 14). Rafiq's Exalted is +15% per open space (was +16%) and Unflinching Courage comes every 44 beats (was 38). Niv-Mizzet's abilities recharge 42% faster (was 35%). Atraxa's keyword bonus is +30% (was +32%). Korvold's Fling starts at 24 (was 18).
- **3-stars at cost 4 and 5:** pools hold 10 and 9 copies (were 6 and 4, fewer than the 9 a 3-star needs). From round 5, each shop roll has a 50% chance to show a copy of your costliest 2-star creature in the last slot, or a pair for cost 4 and 5.
- **Balance sim (planner, 400 runs per commander):** commanders now win 28.2–29.7% of expeditions (was 27.5–33.0%). Chasing one color: White 27.1%, Blue 28.8%, Black 27.1%, Red 27.8%, Green 25.0% (was 25.4, 31.0, 26.8, 28.2, 27.1). A player hunting 3-stars makes a cost 4 one in about 3 runs per 1,000 (none before).
- `tools/balance-sim.mjs` gains `--planner`, `--commanders=`, `--color=` and `--chase`, and prints 3-stars by cost.

## 2.20.0 · Scouting, mastery and replays

- Tap Round to scout the final formation, boss move, evolutions and counterplay.
- Replay fights by beat, share a formation and play a same-round friend challenge from both sides. Local history holds up to 16 fights and eight recent challenge results.
- Track individual creature records, mastery medals and ally titles. Equipped commander rims color the entrance and victory effects.
- Pooled effects, shorter prewarming batches and fewer updates to the page during combat. The developer overlay now reports actual simulation time.
- Revised attack timing and impacts, offline spell symbols, separate sound and music volume, and more room for touch controls.
- Recorded rivals must match the rules and round and be within one level. Combat rules stay `mana-legends-2.13.0-combos` and saves carry over.

## 2.19.0 · Bargains

Rules stay `mana-legends-2.13.0-combos`: bargains change only your mana, life and XP, never a fight, so saved fights and recorded boards replay as they were. Saves carry over.

- **A bargain on rounds 2 and 5:** a dashed button sits under Fight with the deal as icons and numbers. Press to take it, press again to give it back while what it paid is still unspent. The run's seed picks the deal, so a daily expedition offers everyone the same one.
- **The four deals:** 🩸 **Blood price** pays 6 life for 3 mana now. 📜 **Forbidden study** pays 7 life for 4 XP now. 🎲 **All in** pays 2 more mana if you win this fight and costs 8 more life if you lose it. ⏳ **Borrowed mana** gives 6 mana now and next round pays 6 less.
- **Round map:** bargain rounds are marked gold on the round pips and the home screen's path.
- **Balance:** in the balance sim a careful player who takes every bargain wins the expedition about 31% of the time (29% without) but runs out of life about 8% of the time (3%). A careless player gains nothing and runs out of life more often (72%, was 60%).
- `tools/balance-sim.mjs --bargain` takes every bargain, for comparison.

## 2.18.0 · Boss moves

Rules stay `mana-legends-2.13.0-combos`: only round 8 boss boards built from now on carry a move, so saved fights and recorded boards replay as they were. A run already in round 8's shop meets its boss without a move.

- **Each boss has a move:** the Ur-Dragon's **Cataclysm** burns two lanes, Edgar Markov's **Blood Moon** and Korvold's **Gorge** hit a 3×3 patch, Atraxa's **Final Verdict** a whole line, Niv-Mizzet's **Storm Grid** a lane and a line, Rafiq's **Duelist's End** one heavy lane.
- **It warns first:** the boss names its move and your cells glow, pulsing faster, for about a second before the blow lands. It aims where your creatures stand thickest at that moment; creatures that walk out are spared. The first mark comes early in the fight and then every few seconds.
- **See it coming:** in round 8's shop the boss's move sits beside its commander (icon; name on wide screens; hover for what it does). Spreading out takes fewer hits.
- **Balance:** the boss fields one fewer upgraded creature (3, was 4) to make room for its move. In the balance sim a careful player beats the boss about 30% of the time (28% before); the move deals about 14% of the boss side's damage.
- New sounds for the mark and the blow; the blow vibrates like a critical hit.

## 2.17.0 · Expedition map: elites and the rematch

Rules stay `mana-legends-2.13.0-combos` (fights are unchanged) and saves carry over; who you meet on rounds 4, 6 and 7 is new.

- **Elites, your choice:** on rounds 4 and 6 a flame button sits under Fight. Press it to face that round's rival with one more upgraded creature; beat it for **+3 mana** next round. Press again to go back to the usual rival. In the balance sim a careful player wins round 4 about 71% of the time against the elite (93% against the usual rival) and round 6 about 59% (78%); taking both leaves the overall win rate about where it was, with more runs lost to life.
- **Round 7 rematch:** the commander who beat you first comes back for round 7 at full round 7 strength. Unbeaten, you meet your round 6 rival again. Its side reads **Rematch**.
- **Round map:** the round pips and the home screen's path mark the elite rounds (orange) and the rematch (violet) ahead of the boss. Elite and rematch rivals are always this run's own AI, never a saved board.
- `tools/balance-sim.mjs --elite` plays every elite, for comparison.

## 2.16.0 · Planar battlefields

Scenery and sound only. Rules stay `mana-legends-2.13.0-combos`, fights and rewards are unchanged, and saves carry over.

- **Every plane has a battlefield:** three new dioramas join Dominaria, Innistrad and Zendikar. Ravnica is slate rooftops, lit windows, a spire and guild banners in a light drizzle. Kamigawa is neon towers, a red street gate, paper lanterns and falling cherry petals at night. Theros is a marble temple with golden braziers, olive trees and twinkling light over a bright sky.
- **Runs fight on their plane:** an expedition now plays on the battlefield of the plane it rolled, with that plane's lighting and music. Your picked battlefield still shows in the menus. Settings > **Plane battlefields** turns this off.
- **Music and air:** each new plane has its own track, and under it a quiet bed of air: rain hiss on Ravnica, street hum on Kamigawa, sea wind on Theros. Both follow the music volume.
- **Unlocks:** Ravnica opens at player level 7, Kamigawa at 9, Theros at 12, or earlier from the Planar Gate, which can now show all three.
- Each new battlefield draws no more than Zendikar already did (headless counts in `docs/OVERHAUL-TRACKER.md`). Low effects hides the falling petals and rain like the other ambient life.

## 2.15.0 · Combat presentation: commanders, shields, returns

Playback only. Rules stay `mana-legends-2.13.0-combos`, fights and rewards are unchanged, and saves carry over.

- **Commander entrances:** each commander enters the fight its own way while the round banner reads: the Ur-Dragon climbs five color rings, Edgar Markov draws in blood mist, Atraxa closes a pale ward, Niv-Mizzet calls blue and red lightning, Rafiq stands in a gold beam and Korvold throws up treasure in a ring of fire. Yours first, then the rival.
- **Winning bow:** the winning side's commander repeats its flourish, larger, after the round's life strike lands.
- **Shields:** a shield cracks as it soaks damage (whole, cracked, about to break, warming in color), then shatters into glass shards with its own sound.
- **Returns:** a creature brought back to the fight (not a token) climbs out of the ground in pale light, with its own sound.
- **Spell targets:** a ring closes in on the ground under a commander spell's target before it lands (red on an enemy, gold on an ally).
- **Strikes:** melee creatures draw back a little before they lunge.
- Reduced motion shows only a ring for each of these; Low effects thins the particles. Skip plays none of them.

## 2.14.0 · Polish push: sound, kill chains, vibration, run recap

Feel and screens only. Rules stay `mana-legends-2.13.0-combos`, fights and rewards are unchanged, and saves carry over. Research behind it: `docs/POLISH-RESEARCH-2.14.md`.

- **Sound:** a speaker button sits in the fight HUD and on the home bar, so sound is one tap on or off. New players start with sound on (the browser still waits for the first tap before playing anything). Saves that already have sound off keep it off.
- **Kill chains:** enemies that fall close together build a chain, with a **Double**, **Triple** or **Rampage** callout over the arena and a cue that climbs in pitch.
- **Combos and crits:** back-to-back combo triggers from your side play a rising note, and your critical hits get their own sharp cue.
- **Vibration:** on phones that support it, buying, selling, merging, levelling up, kill chains, crits, lost life and fight results give a short buzz. Settings > Sound has a Vibration switch. Skipping a fight stays silent.
- **Results:** rows slide in one after another, damage bars grow and numbers count up. When an expedition ends, the card adds a run recap: every fight as a ✓ or ✕ (bosses larger) and your final board with stars.
- Low effects and reduced motion tone all of this down or turn it off.

## 2.13.7 · Full screen button

Screen controls only. Rules stay `mana-legends-2.13.0-combos`, fights and rewards are unchanged, and saves carry over.

- **Full screen:** a ⛶ button beside Settings in the fight HUD and on the home bar takes the whole page full screen; tap it again (or press Esc) to leave. It hides itself where the browser can't go full screen, such as iPhone Safari, or inside a frame that doesn't allow it.

## 2.13.6 · Server-off mode for Deep Cuts EDH

Nothing changes in Game Lab. Rules stay `mana-legends-2.13.0-combos` and saves carry over.

- A page that adds `<meta name="mana-legends-server" content="off">` runs the game with no server: every fight is against the AI, nothing is sent (recordings, results, balance reports, names), the Leaderboard opens straight to My records, and the display name field is hidden. The Deep Cuts EDH copy uses it.

## 2.13.5 · At most 2 of a creature per shop

Rules stay `mana-legends-2.13.0-combos`; fights play out exactly as before and saves carry over.

- **Shop:** a roll never shows a creature more than twice. A slot that would have been the third copy takes another creature of that cost from the run's lineup and the shared pool. Pairs still appear (about 46% of rolls), so one roll can still make a 2★. Seeded rolls stay the same unless a third copy would have shown.
- **Measured** with `tools/balance-sim.mjs 2000` (now picks commander evolutions and reports stars): planner win rates move 0.3 to 1.5 points (Rafiq 32.5% to 31.0%), 2★ creatures per run rise slightly (4.8 to 4.9), and runs with any 3★ fall from 1 to 5% to 0 to 2%. Before, about 4% of rolls showed three or more of one creature.

## 2.13.4 · Labels back on PC

Screen text only. Rules stay `mana-legends-2.13.0-combos`, fights and rewards are unchanged, and saves carry over.

On a wide screen (at least 1000 by 600, such as a PC or a tablet on its side) short labels come back where 2.13.2 left only an icon and a number. Phones keep the 2.13.2 layout.

- **Home:** the dock shows each tab's name; the level shows over the XP bar; the cards read Mastery, Next arena (with arena names), Planar Gate and Achievements, with the next reward, shards still needed and the next achievement under each bar; Play, Practice, Daily and New get a short second line; the commander's plan shows on the nameplate, and a locked one shows how to unlock it.
- **Commander select and Planar Gate:** headings are back, the mode reads in full, each commander shows its plan, the selected one shows its plan, difficulty, style, mastery, strengths and weaknesses without opening More, and arenas show where they are. The gate shows how many pulls until a rare.
- **Fight:** mana, life, Bench, Reroll, Lock, Level, Fill board, Speed and Skip are spelled out, shop cards show their one-line ability again, interest and the board labels read in words, and commander chips show their plan.
- **Results and panels:** the full result line, Combat log, Watch again, MVP and reward words, the damage heading, and short notes in the Artifact Cache, Collection, Progression and Achievements.

## 2.13.3 · Sharper on phones, Planar Gate fixes

Display only. Rules stay `mana-legends-2.13.0-combos`, fights play out exactly as before, and saves carry over.

- **Planar Gate:** the last pull's reward no longer shows while the next pull rolls. The arch's stones no longer flicker into jagged edges, and the gate draws near the screen's density on phones.
- **Graphics Auto on iPhone and iPad** picks Balanced instead of Low. Safari reports a capped core count there, so every iPhone was treated as a slow device. Balanced now keeps MSAA, and MSAA is no longer turned off on dense screens.
- **Board on a landscape phone:** fog moves back with the camera, so the field is no longer washed out, and the board is framed against the game's own canvas, not the browser window, so it no longer slides up under the top bar.
- **Commander name** no longer clips letters that dip below the line, and the reserve tray beside a short landscape board is a little narrower.

## 2.13.2 · Less text, more icons

Screen text only. Rules stay `mana-legends-2.13.0-combos`, nothing in combat or rewards changes, and saves carry over as they are. Every removed line is still read aloud by screen readers, and most show as a tooltip on PC or open on tap.

- **Home:** one Play button with life and record chips, icon-only menu dock with badges, mastery, road, Planar Gate and goal tiles as an icon and a number. The fan-content notice is one tap-to-open line in the footer; the dev model gallery shows only on localhost or with `?dev`.
- **Commander select:** name, color pips, difficulty stars and mastery bar up top; plan, strengths, weaknesses, example team and tips sit under **More**. The start button reads Start, Try or Continue.
- **Planar Gate:** Open with a shard count, odds as numbers, a duplicate shows `+N` shards.
- **Collection and progression:** counts like `3/6` instead of sentences, locks as a lock icon and progress, shorter stat labels, no section notes.
- **Shop and fight:** mana, life and level as numbers (`Lv 3 2/4`), shop tools as a glyph and a price, no text line on shop cards, no hint line, the board label is a count, the artifact cache and evolution panels lost their lead lines, tutorial step reads `1/6`.
- **Results:** a short score line (`3–1`, `2 to go`), stat icons, MVP numbers, a `Log` button, `+N` shard rewards.

## 2.13.1 · Fewer mid-fight hitches from damage numbers

Rules are unchanged (`mana-legends-2.13.0-combos`); saves, replays and online boards are not affected.

- **Damage and heal numbers are painted during the fight intro.** The arena reads the fight's events, lists its distinct floating numbers in the order they first appear (up to 40) and paints and uploads one every 40 ms while the board shows the matchup, instead of painting each the first time it is hit mid-fight. In the headless stress fights, the canvases painted after the intro fall from 32 to 12 (reference), 63 to 41 (most summons), 11 to 0 (simultaneous deaths), 21 to 6 (most casts) and 65 to 54 (longest fight). These are counts in Node, not frame rates on a phone.
- `tools/perf-bench.mjs` reports mid-fight canvases next to the total.

## 2.13.0 · Combo engines and commanders that evolve

Rules are now `mana-legends-2.13.0-combos`. A run saved on 2.11.0 keeps its lineup and team and plays on; if it is already past fight 3 or 6, it is offered the commander evolution it missed. Recorded player rivals come from 2.13.0 boards only. The full rules, a creature audit and the simulation numbers are in [docs/COMBOS-2.13.md](docs/COMBOS-2.13.md).

### Combo engines

- **37 creatures have a combo**, a rule of the form "whenever X happens, do Y". They fall into nine archetypes: Sacrifice, Resurrection, Token swarm, Spell chain, Lifegain, Equipment, Shield wall, Treasure and Assassins. Each card shows its combo and a Connects line naming the creatures it works with.
- **New combo effects:** critical hits (Goblin Guide's first attack, assassins on the back row), equipment that gives more, Beast and Dragon tokens, shields that return or grow, Treasure that speeds up or hits, lifegain that turns into damage and growth. A 3-star Eternal Witness brings back two creatures.
- **Treasure combos keep firing after the mana bank is full.** The bank still caps next round's mana at its old limit.
- **One trigger queue.** Deaths and combo triggers resolve first in, first out, so the same fight always plays the same way. A combo never answers its own effect. A chain stops past 12 links, 120 triggers in one beat or 2,400 in a fight, and the log shows a ∞ line when it does. In tests, no AI board ever reaches a stop.
- **After each fight** the result screen lists which combos fired and what they did.

### Commander evolution

When round 4 and round 7 start (after fights 3 and 6), your commander evolves. Pick one of two upgrades; the fight waits until you do, and the ✦ Evolve button reopens the choice. AI rivals evolve on the same schedule. Each commander has four upgrades that change how it plays, for example:

- **The Ur-Dragon:** Rising Fire (Dragon's Fire comes sooner and hotter each time) or Brood of Colors (Dragon whelps for a three-color board); then Elemental Storm (Fire burns every other enemy) or Prismatic Scales (shields by color).
- **Edgar Markov:** Bloodline (fallen Vampires rise as tokens) or Crimson Feast (Sorin's Thirst drains two); then Eternal Court (flying tokens) or Endless Hunger (overheal drains enemies).
- **Atraxa:** Phyrexian Ward or Four Virtues (shields), then Compleat Growth (the Gambit gives life) or Praetor's Legacy (each death grows the rest).
- **Niv-Mizzet:** Chain Lightning or Overload, then Mind Flow (Sparks grow the caster) or Crescendo (each Spark hits harder).
- **Rafiq:** Avenger or Armory (equipment gives twice as much), then Flurry (more critical strikes) or Undying Knight.
- **Korvold:** Sacrificial Altar (a dying creature is thrown at the strongest enemy for a Treasure) or Dragon's Hoard (Treasure gives attack), then Gleeful Fling or Gorge.

The commander chip and card show which upgrades a board has, and the fight report says what each one did. Online boards carry their evolutions, and the server-side check refuses one a board's round couldn't have earned.

### Results from seeded simulations

300 expeditions per commander per play style (six styles plus a novice bot), evolutions picked at random:

- **Commanders are closer together:** expedition wins now range from 30% (Edgar) to 39% (Rafiq), against 23% to 37% on 2.11.0.
- **The Ur-Dragon is no longer far behind:** 31% of expeditions won, up from 23%.
- **Both choices at each step are worth taking:** inside each commander, the two upgrades at a step win within about 6 points of each other.
- **Fights take a little longer to compute:** about 0.7 ms each instead of 0.5 ms on this test machine, with about 10% more events. One fight runs per round, so this does not touch the frame rate.

### Not switched on

A commander spell timing prototype (early or late casting) is in `autobattler/timing.mjs` but switched off: spells stay automatic, boards ignore any timing, and replays are unchanged. It stays off until it is shown to be fair for async play.

## 2.12.0 · Smoother fights and a Graphics choice for every device

Rules stay `mana-legends-2.11.0-roles`: no stats, abilities or fight results change, and saves carry over as they are.

### Fewer draws per frame

- **Creature bases, team rings, gems and health bars are drawn in batches.** Each creature used to cost the GPU about eight separate draws on top of its body: a shadow disc, a base, a rim, a team ring, its color gems and four health-bar pieces. These now share one instanced draw per kind across the whole board.
- In the five repeatable round 8 fights in `tools/perf-bench.mjs`, peak draw calls on High fell from 218–348 to 131–202, and the average from 170–291 to 98–141 (about 42–52% fewer). On Low (battery saver) the peak fell from 178–275 to 100–163. Main-thread time spent rendering fell about 20–30%. These are headless numbers from Node with a stand-in WebGL context, not a phone or a real GPU; `docs/PERFORMANCE.md` explains what was and was not measured.
- No shader is compiled in the middle of a fight on any setting, and ten fights in a row show no memory growth.

### Graphics: Auto, High, Balanced or Low

- **Settings > Graphics now has four choices.** Auto (the default) picks for the device: Low on four cores or fewer, Balanced on devices that report 4 GB of memory or less, High otherwise. **Balanced** keeps High's shadows and outlines but drops multisample smoothing, uses a smaller shadow map, a lower resolution cap and a slower idle frame rate. **Low** is the old Battery saver.
- **Auto can now give quality back.** As before, slow fights step graphics down by themselves and the device remembers it. If later fights run fast (median frame under 20 ms for about 20 seconds of fighting), the next arena is built one step richer. A device does this at most once, so it never flips back and forth.
- Picking Auto again in Settings forgets a manual choice.
- Graphics never changes what happens in a fight: a new test plays the same fight on High, Balanced, Low and at 15 fps and checks that every event is identical.

### For developers

- `?perf=1` in the page address shows a performance panel: frame rate, frame-time p50/p95/p99, update and render time, draw calls, triangles, creatures, particles, effects, scene objects, geometries, textures, shader programs, pixel ratio, graphics level, JS heap (Chromium) and long main-thread tasks. It loads only with that switch.
- `?batch=0` turns the new batching off for side-by-side comparisons.
- `node --expose-gc mana-legends/tools/perf-bench.mjs` replays fixed stress fights (most summons, most deaths at once with resurrections, most spell casts, the longest fight, and ten fights back to back) and prints percentiles, draws and memory.

## 2.11.0 · Every creature has a job and a commander it loves

Rules are now `mana-legends-2.11.0-roles`. A run saved on 2.10.0 keeps its lineup and team and plays on; only the last fight's replay is dropped. Recorded player rivals come from 2.11.0 boards only.

### A job on any board, a bonus with the right commander

- **Every creature card shows a Synergy line** under its role. It names each commander whose plan the creature feeds and what it gets there, for example Bloodghast brings Edgar one more Vampire token, and Phantom Warrior is an evasive Rafiq pick. A creature with no commander bonus says so plainly and still counts toward its color's bond.
- **The bonus only appears where the fight really pays it.** Ornithopter tells Atraxa players that it grows Tezzeret's Gambit shields, not that it gains attack.
- **Korvold counts Eternal Witness as death value**, and Rafiq counts unblockable creatures as evasive.

### Lineups lean toward your commander

- When you pick a commander on a fresh run, the 24-creature lineup is drawn again with a lean toward that commander's plan. The other rules still hold: at least 4 creatures per color, an early creature in each color, and at least 3 that fit each commander.
- Over 2,000 simulated lineups, Edgar sees 4.5 creatures that fit his plan instead of 3.1, Korvold 5.3 instead of 3.6, Ur-Dragon 5.1 instead of 3.8, Atraxa 10.0 instead of 8.3 and Niv-Mizzet 15.7 instead of 13.6. Every creature still shows up in at least 28% of lineups for each commander.
- Once you have bought, sold or rolled, the lineup stays as it is. The Daily expedition and restarts still give the same lineup for the same seed and commander.

### Creatures stop being one-commander picks

In the swap test (a creature on a real board is replaced by another of the same cost and the fight is replayed, about 28,800 swaps across all six commanders), 14 creatures used to lose more than 3 points of win rate on average. Now none do: the worst is 2.9 points below its tier and the best 3.5 above. The widest gap inside a cost tier dropped from 13 points to 6.

- **Vampires work outside Edgar.** Bloodghast used to help Edgar (+2.4) and hurt every other commander (−4 to −7). Now it is +5.4 with Edgar and about −2 elsewhere. Stromkirk Noble grows by 4 per hit instead of 3, and Child of Night and Vampire Nighthawk are sturdier, so a Vampire is worth a slot on any board. Edgar's Blood court gives +12% life and attack instead of +20%, since his Vampires are now strong on their own.
- **Built up:** Walking Ballista (pings for 10), Ornithopter (shields its escort for 34), Typhoid Rats, Sakura-Tribe Elder, Bloodghast, Child of Night, Phantom Warrior, Eternal Witness, Aether Adept, Man-o'-War, Solemn Simulacrum, Ravenous Chupacabra, Gray Merchant (drains 7), Serra Angel, Consecrated Sphinx, Adanto Vanguard, Spellstutter Sprite, Runeclaw Bear, Centaur Courser, Stoneforge Mystic, Stromkirk Noble and Vampire Nighthawk.
- **Toned down:** Qasali Pridemage, Ice-Fang Coatl, Reflector Mage and Craterhoof Behemoth.
- In 500 simulated runs per play style, every commander but Rafiq wins a little more often (Edgar 29% to 32%, Niv-Mizzet 32% to 34%, Korvold 31% to 33%; Rafiq stays at 38%). Ur-Dragon is still the hardest commander at 24%.

## 2.10.1 · Twelve creatures look like their cards

Models only: rules stay `mana-legends-2.10.0-lineups`, and no stats or abilities change.

- **Goblin Guide:** a pale, beaked goblin with a red bony crest, a pack of scrolls, a map and a pickaxe.
- **Ornithopter:** a copper dome over blue machinery, ringed by twelve canvas sails that flap in four groups.
- **Ice-Fang Coatl:** a lavender serpent curled in the air, with big pale wings, a gold belly and an open, fanged mouth.
- **Young Pyromancer:** a boy with a short dark-red undercut, a fur-trimmed red coat and grey trousers.
- **Steel Overseer:** a tall dark-steel construct with a one-eyed dome head, big pauldrons, a glowing chest disc, a hooked claw and a hammer.
- **Bloodghast:** bronze armor, a tall pointed helm, a glowing blue skull face and a huge ghostly hand.
- **Phantom Warrior:** an unarmored man in a grey shirt, his legs fading into blue swirls.
- **Mayhem Devil:** a red, spiny devil in a stitched sack mask with green eyes and dark horns, a long barbed tail and a fireball in each hand; no wings.
- **Kitchen Finks:** a shaggy brown ouphe with big ears, long clawed arms and a milk jug.
- **Gray Merchant of Asphodel:** a gaunt grey-blue man in a gold mask, a red sash and a huge sack of coins.
- **Consecrated Sphinx:** a bone-white skeletal body, a dark horned mask with white eye slits and bronze bat wings.
- **Craterhoof Behemoth:** a mossy mammoth with a trunk and four curved tusks crusted in purple crystal.

## 2.10.0 · Smaller lineups, fairer creatures, stronger White

Rules are now `mana-legends-2.10.0-lineups`. A run saved on 2.9.4 carries on with every creature, as it started; new runs draw a lineup. Recorded player rivals come from 2.10.0 boards only.

### A lineup for each run

- **24 creatures per run.** Each expedition draws 4 one-drops, 6 two-drops, 5 three-drops, 5 four-drops and 4 five-drops from the 51. Your shops and your rivals only use those, so the copies you need come around more often.
- **Every lineup is playable.** Each color has at least 4 creatures and one that costs 1 or 2, and every commander has at least 3 that fit its plan. The draw comes from the run's seed, so a restart or the Daily expedition gets the same lineup.
- **See it any time.** A ❖ chip beside the plane opens the run's creatures, grouped by cost.
- **More merges.** In simulated runs, planner-style players field a 2★ or better on 56% of their creatures instead of 43%, and steady merge-chasers reach a 3★ in a third of runs instead of 6%.
- **The boss keeps up.** With more merges on your side, the round 8 boss fields four 2★ creatures instead of three. Rounds 1 to 7 are easier than before, and the share of planner-style runs that win the whole expedition stays about the same (26%).

### Creatures fight closer to their cost

In a swap test, one creature on a real board is replaced by another of the same cost and the fight is replayed. Before this change the best and worst creatures in a cost tier were up to 32 points of win rate apart; now the widest gap is 13. The printed card stays the same; tuned creatures fight with scaled health and attack.

- **Toned down:** Wurmcoil Engine, Kalitas, Sheoldred, Goblin Guide, Siren Stormtamer, Llanowar Elves, Ice-Fang Coatl, Kitchen Finks, Mayhem Devil, Vampire Nighthawk, Reflector Mage, Baneslayer Angel and Craterhoof Behemoth.
- **Built up:** Gray Merchant (also drains 5 instead of 3, plus its devotion), Solemn Simulacrum, Serra Angel, Ravenous Chupacabra, Sakura-Tribe Elder, Typhoid Rats, Walking Ballista, Healer's Hawk, Soul Warden, Adanto Vanguard, Eternal Witness, Phantom Warrior, Thragtusk and Consecrated Sphinx.
- Sakura-Tribe Elder and Solemn Simulacrum still test a little low in fights alone, since their Treasure pays off in the next shop.

### White

- **White's shields are 36, 80 and 140** (were 12, 28 and 48). The bonus now wins about as many fights as Green's and Red's do, where it was the weakest color.

### Rewards

- After a run, XP and shards fly to the menu together and their bars fill at the same time, instead of XP first and shards after.

## 2.9.4 · Smoother fights, planes and a fairer climb

Rules are now `mana-legends-2.9.4-planes`. A run saved on 2.9.1 to 2.9.3 keeps its team and carries on; only the last fight's replay is dropped.

### Runs smoother

- **Fewer draws.** Each figure draws in one call instead of one per body part, and floating numbers reuse painted textures. On a round 8 board a fight averages about 200 draws instead of about 420, and the shop about 160 instead of about 340 (High graphics, measured in a headless renderer, not yet timed on a real phone).
- **No hitches mid-fight.** Every shader a fight needs is compiled on the arena's first frame, and summoned creatures' figures are built during the fight intro.
- **Rests when idle.** The shop redraws only while something moves, and nothing draws behind menus or on a hidden tab.
- **Steps down on its own.** If frames stay slow for a few seconds, graphics drop one level and a toast says so. Picking any Graphics option clears it.
- **Starts faster.** The first screen loads about 440 KB of code instead of about 1.2 MB.

### Feels better

- Big hits and kills land with a short hit-stop and a small camera shake, damage numbers grow with the hit, and fallen creatures squash and shatter.
- Merges rise in a pillar of light, a won expedition ends in a burst, and a "Round N" then "Fight!" banner opens each fight.
- Layered sounds for big hits, level ups, the fight start and round wins and losses.
- Buttons press and spring back, and bought cards fly to the bench.
- Every effect respects Reduce motion, Low effects and Battery saver.
- **No more beams or target rings while damage is assigned.** Who hit whom reads from the strike itself: the attacker turns and lunges a little further, the target flashes and is pushed back, and the impact sparks take the attacker's side color.

### Fairer climb

- **Round 4 is no longer a cliff.** The AI's first 2★ creature now comes at round 5, and round 6 rivals stay at level 4. Planner-style runs win round 4 about 75% of the time instead of 43%.
- **Practice boss.** In Practice, rival artifacts follow Practice difficulty, so the boss carries fewer of them. A novice-style player beats the Practice boss about half the time instead of 13%.
- **Korvold.** Fling no longer sacrifices an ally until Korvold has 4 or more, casts sooner (beat 20, then every 34) and hits harder, and each fallen ally adds 2 + round attack. Planner victory with Korvold rose from about 19% to 23%.
- **Rafiq.** Unflinching Courage grants 6 + 3 per round attack (was 7 + 3).
- **The AI's first fight** never uses Edgar or Rafiq, whose opening boards decided round 1 too often.
- **Artifacts.** Sword of Fire and Ice is +8/+30 with 6 splash damage (was +10/+40 and 8). Lightning Greaves now also gives +4/+20. Skullclamp costs 10% life (was 20%).
- **Level button.** Once a level adds no field slot, the button reads "Odds" so it's clear the mana buys better shop odds.
- Shop text on upright phones is a little larger.

### Fixes

- **Rivals no longer stand off the board, and Fight no longer does nothing.** Some recorded player boards came from before the 6×6 field, when each side had a fourth row. Those rivals stood beside the board, and fighting one crashed before the battle started. The server no longer offers those boards, the game keeps its AI rival if it is offered one anyway, and a run that already saved such a rival gets this round's AI board when it loads.
- If a fight still can't start for any other reason, the game now says so instead of staying silent.

### Planes, streaks and the Daily expedition

- **Planes.** Every expedition visits one plane, rolled from its seed and shown at the start of the run, in the HUD beside the round, and on the home screen's Continue button. Tap the plane for the list of planes.
  - **Ravnica · Market Districts.** Rerolls cost 1 mana.
  - **Innistrad · Restless Dead.** In every fight, the first creature to die on each side returns with half its life. Tokens don't count.
  - **Zendikar · Landfall.** +1 mana every round. From round 7, rivals field one more 2★ creature.
  - **Kamigawa · Neon Streets.** Level up costs 3 mana instead of 4.
  - **Theros · Devotion.** Creatures that share a color with their commander get +10% attack. Rivals too.
  - **Dominaria · Heroes' Legacy.** Against the round 8 boss, your creatures get +15% life.
- **Streaks.** Two or three wins or losses in a row pay +1 mana at the start of the next round. Four or more pay +2. The income notice names the streak, and a chip in the HUD shows it. A losing run gets a little back while it rebuilds.
- **Daily expedition.** A Daily button beside Practice starts today's expedition: the date (UTC) picks the seed, so everyone gets the same plane, shops and rivals that day. It plays offline with expedition rules and rewards. It never meets recorded boards and posts nothing, and there is no daily leaderboard.
- A run saved before this update keeps playing with no plane. Recorded boards carry their plane, and the server's replay applies it.

## 2.9.3 · Card-art creatures

Every creature figure is now checked against the card art the game shows, and 45 of the 51 creatures were repainted or restyled to match it. Some examples:

- Healer's Hawk is a brown hawk with a blue glow.
- Siren Stormtamer is dark and storm-gray.
- Goblin Guide has gray skin and an orange crest.
- Llanowar Elves is a long-haired elf in leather with a scimitar.
- Thalia has platinum hair and dark armor.
- Steel Overseer is rust-dark with a red eye.
- Spellstutter Sprite is green with amber wings.
- Rumbling Baloth is blue.
- Thragtusk is red-brown.
- Thundermaw Hellkite is black with a fiery glow.
- Wurmcoil Engine is dark bronze with a yellow-green glow.
- Craterhoof Behemoth is mossy green.
- Young Pyromancer has dark hair and no goggles.

Gameplay is unchanged.

## 2.9.2 · Card-art commanders, Fight, corners and rank gems

- **Fight works with only reserves.** If your field is empty but reserves hold creatures, Fight places them and starts the fight. Before, the button stayed grey, and upright phones hid the hint explaining why.
- **Commanders stand clear of the board.** Held upright, each commander's dais sits a full step off the board, so a creature in a back corner no longer stands inside the enemy commander.
- **Smaller rank gems.** The rank diamonds are now a small row along the front of each base, under half their old size.
- **Commanders look like their card art.** Each commander figure now follows its card illustration:
  - The Ur-Dragon is golden bronze with tan wings and a ruff of spines.
  - Edgar Markov has long white hair, silver plate with red inlay, a sword and a chalice.
  - Atraxa is porcelain white with ember-lined wings and a long spined tail.
  - Niv-Mizzet has crimson wings and a fan of blue spines around his head.
  - Rafiq is bareheaded and bearded, in dark steel with gold coins and a greatsword.
  - Korvold is slate green under a crown of pale horns, with a red sash and embers glowing in his chest.

## 2.9.1 · Six by six

Field up to five recruits on a 6×6 battlefield. Each team deploys on three rows and has five reserve slots. Older saves return excess reserves as slots open. Temporary summons remain separate. Both teams show bond colors around their commander. Tap the gray star for the active bonus. The shop prioritizes each recruit’s existing Scryfall art crop.

## 2.9.0 · Rank guide and battle timing

How to play explains rank diamonds and shop odds. Merge notices show upgraded base stats. A full field previews bond changes on a specific swap. Round four can complete a held pair if you still have no upgrades. Rafiq casts earlier, Atraxa grants 32% attack to matching creatures, and spell meters track actual attempts including counters. Earlier runs carry forward to the new rules pool.

## 2.8.0 · [Planar Gate, commander unlocks, Walking Ballista and a leaderboard](docs/RELEASE-2.8.md)

Walking Ballista joins Ornithopter, so the rules version moves to `mana-legends-2.8.0-unified`. A 2.7 run carries forward with its artifacts, and Ornithopter keeps its place in your lineup. Recorded boards from 2.7 no longer meet 2.8 players. The profile moves to version 2.

- **The Planar Gate is a place.** It has its own screen with a low-poly stone gate around a swirling portal, rune lights and orbiting shards. Opening it rolls the portal through the rarities: silver, blue, orange, gold. Each flash is a little later than the last until it settles on the rarity you hit. The portal swells, shards whirl in, it bursts, and beams of that rarity's color shine out. The reward rises out of the light as a model: a figure rim as a glowing base, a title as a banner, a battlefield as a floating island of it, a commander as its figure. Legendary pulls rain gold. Skip jumps straight to the reward, and reduced motion shows it at once. The home screen's gate card carries a small living gate that glows, more when it's ready. The odds and the pity count sit under **Odds**.
- **Commanders unlock.** The Ur-Dragon, Edgar Markov and Atraxa are open from the start. The others each have their own way in: Niv-Mizzet on the **Legend road** at player level 4, Rafiq from a **Quest** to win 10 fights in expeditions, and Korvold as a **Boss bounty** for beating a round 8 boss. A **legendary** Planar Gate pull (3%) unlocks any commander you don't have yet. A locked commander shows its lock, its unlock and a progress bar on the home screen and commander select, and can still lead practice runs, which give no rewards. A commander you earn in play is revealed through the gate the next time you reach the home screen.
- **Gate odds** are now common 64%, rare 26%, mythic 7%, legendary 3%. With every commander unlocked, a legendary becomes a mythic. Every 10th pull without a rare or better is still a guaranteed rare.
- A 2.7 profile keeps every commander it has played (any mastery or a win). If a commander's unlock is already earned, it opens with a reveal.
- **How to play** is six picture cards (Recruit, Place, Merge, Fight, Artifacts, Win), each one line long. Below them, roles appear as icons with a few words each, and colors as orbs.
- **Color guide** is a wheel of the five colors. Tap colors and lines join them while the bond's name shows in the middle. The bond's effects appear as icon chips, with the full sentence under *In words*. Each color's tiers are a pip meter with the 2, 4 and 6 steps marked. Three small steps at the top explain stars, pips and bonds.
- **Progression** has a level road showing what each level unlocks (arenas and Niv-Mizzet), big stat numbers and a mastery ring around each commander's portrait (or its unlock progress if locked).
- **Rewards fly home.** Back on the main menu after a fight or a run, a banner shows what you earned. XP orbs arc into your level bar and shards into the Planar Gate card while the numbers count up, and a level-up pops the shield. A tap or a key skips it, and reduced motion just shows the new totals.
- **Board colors.** A new kind of gate cosmetic recolors your half of the field: Moss and Sandstone (common), Tide and Ember (rare), Starfield (mythic). It travels with your recorded board, so players who fight your recording see your colors on your side. It never changes a fight.
- **The Collection is a locker**, the way Merge Tactics keeps one. *Cosmetics* holds board colors, figure rims, titles and battlefields: tap *Use* on any you own, and locked ones say they come from the Planar Gate. *Commanders* shows each with *Lead*, or its unlock and progress with *Try in practice*. *Creatures* is the card list it was before.
- **Walking Ballista joins Ornithopter.** The Ballista is a colorless 1-mana **Shooter**: printed 0/0, it enters with a +1/+1 counter, fires crossbow bolts from 3 tiles away, and pings the weakest enemy for 6 at the start of the fight and again every few beats. Its figure is a small plate-armored construct with a crossbow, in the same low-poly style.
- **Bonds use Magic's names.** Pairs are the guilds (Azorius, Dimir, Rakdos, Gruul, Selesnya, Orzhov, Izzet, Golgari, Boros, Simic). Three colors are the shards and wedges (Esper, Grixis, Jund, Naya, Bant, Abzan, Jeskai, Sultai, Mardu, Temur), four are the Nephilim names, and one color is Mono-White and so on. Only the names changed.
- **A Leaderboard tab.** *Lab players* shows a podium for the top three, the rest as a list, and your own rank pinned at the bottom (or how to get on the board). It is unranked and stays inside the Game Lab. *My records* has your stat tiles and your commanders ranked by mastery.
- **Your Deep Cuts profile.** A profile button in the top bar, and a link in Settings, open your Deep Cuts EDH profile on the main site in a new tab. Nothing is shared between the two.
- **Play with your phone upright.** The rotate screen is gone. Held upright, the board fills the screen top to bottom, seen from high above with bigger figures, the way Merge Tactics lays out its field. Both commanders' cards sit in a strip along the top, with your life as a bar in yours. The round and phase hang under it, your bond's color pips (with the next step, like 1/2) run down the left, and your level and XP sit above your commander. The commanders' daises stand off the board's corners: the enemy's top left, yours bottom right, with the bench beside it as a wooden rack of eight slots plus Fill board and undo. Your fielded count shows faintly in the middle of your half. The shop is five cards with the original card art, and Level, Reroll, Lock, your mana flask and Fight are under them. An info card slides over the shop only, so the field and bench stay usable. Menus, the Planar Gate, Collection, Settings and the tutorial all fit upright. Turning the phone re-frames the field.
- **Bonds show as color.** When a bond turns on, its colors swirl up around your commander and then keep circling while it lasts, for the enemy's bond too. No text box appears. The bond chip is now just its pips (tap it for the color guide), and screen readers still hear the bond's name.
- **Optional combat log after each fight.** Fights play out on the field only. Each fight still records its log and events for the results, replays and balance work.

### Ornithopter escort

Ornithopter starts with zero attack. Its Escort ability shields the highest-attack teammate for 16 per star when combat begins and every 12 beats. Alone, it shields itself. Each cast triggers Niv-Mizzet’s Spark and his haste shortens the interval to 8 beats. Equipment and flat bonuses can give it attack. Escort is specific to Mana Legends.

The rules version is now `mana-legends-2.8.0-unified`. Existing 2.7 runs keep equipment, artifacts and open offers. Earlier recorded opponents stay in their original rules pool.

## 2.7.0 · [Low-poly figures, 50 creatures and artifacts](docs/RELEASE-2.7.md)

The rules changed, so the rules version is now `mana-legends-2.7.0-artifacts`. Runs saved by 2.4 to 2.6 (`mana-legends-2.4.0-bonds`) upgrade in place with no artifacts.

- **Low-poly figures.** Every creature and commander is rebuilt in the style of a late-1990s console game: straight-edged silhouettes, flat-shaded clothes and armor, soft color gradients and faces painted on as a small texture. A creature is 266 to 1,181 triangles (about 710 on average) and a commander 867 to 1,225, with no hidden geometry. The menus use the same models, so the background sculpting worker and the finer menu sculpt are gone.
- **50 creatures, up from 30.** New: Ornithopter, Stromkirk Noble, Soul Warden, Young Pyromancer, Thalia, Steel Overseer, Bloodghast, Stoneforge Mystic, Spellstutter Sprite, Sakura-Tribe Elder, Man-o'-War, Kitchen Finks, Eternal Witness, Solemn Simulacrum, Ravenous Chupacabra, Restoration Angel, Murderous Redcap, Kalitas, Wurmcoil Engine and Craterhoof Behemoth. Ornithopter, Steel Overseer, Solemn Simulacrum and Wurmcoil Engine are colorless artifact creatures: they add no color pips.
- **New things creatures do.** Persist (Kitchen Finks and Murderous Redcap come back once with half their life and use their ability again). Tokens made during a fight: Young Pyromancer makes an Elemental when your commander casts, Kalitas makes a Zombie when an enemy dies, and Wurmcoil Engine splits into a deathtouch wurm and a lifelink wurm. Treasure: Sakura-Tribe Elder, Solemn Simulacrum and Skullclamp leave mana for next round when they die, up to 4 a round. Spellstutter Sprite counters the enemy commander's next spell, Thalia delays it, Eternal Witness returns the first ally to fall, Ravenous Chupacabra takes a share of the strongest enemy's life, Craterhoof gives every ally attack for each ally, Stromkirk Noble grows as it hits, Steel Overseer grows your artifacts and equipped creatures, and Stoneforge Mystic shields them.
- **Artifacts.** After fights 2, 4 and 6 the **Artifact Cache** opens: pick one of three for free. You hold three at most, and the shop never sells them. **Equipment** (Bonesplitter, Lightning Greaves, Loxodon Warhammer, Sword of Fire and Ice, Skullclamp) goes on one creature: drag it from the rack under your commander, or tap it and then a creature. It moves to the merged creature on a merge and goes back to the rack when its creature is sold. **Relics** (Sol Ring, Arcane Signet, Mind Stone, Jeweled Lotus) sit in the rack and work for the whole run. Equipped creatures show the equipment's icon on their base and in their info card, where Unequip and Equip buttons also live. The enemy's relics and equipment show under its commander.
- **Artifacts on the battlefield.** Each artifact is a low-poly model in the same style as the figures, after the object its card art shows: Bonesplitter's hooked bone blade, the Greaves' boots crackling with lightning, the Warhammer with Loxodon tusks, the Sword's fire edge and ice edge, a skull in Skullclamp, Sol Ring's sun, Arcane Signet's starred seal, Mind Stone's rune and the Jeweled Lotus. They float and turn over small stone plinths in front of each commander's dais, yours and the enemy's, and a new pick rises out of its plinth. When one is used it glows for a second, twirls, and a spark flies to what it powered: equipment when its creature strikes, Skullclamp when its creature dies, the Sword when its protection halves a hit, Lightning Greaves as the fight starts, Arcane Signet on each commander spell and Jeweled Lotus on the first, and Sol Ring and Mind Stone as a new round begins (Sol Ring's mana flies from the ring to the flask). Equipping one lights it too. Tap one on its plinth to see its card, or to pick up equipment. The Dominaria bushes and Innistrad lanterns moved to leave the plinths clear.
- **AI opponents** open each Cache a round after you do, so the fight right after your pick is yours to enjoy. The boss carries three.
- **The shop leans toward creatures you hold.** A creature you have below 3★ is three times as likely as any other of its cost to fill a shop slot. With 50 creatures a copy is harder to find, and this keeps merges about as common as in 2.6. Copies still come out of the shared pool.
- Recorded boards may carry equipment and relics. The server checks them against the round (one artifact per Cache opened) and replays fights with them. Balance reports send equipment and relics in the existing items field.
- Fixed: when a fight took your life below 0, the life pill showed the wrong starting life during the replay.
- Fixed: buttons in a creature's info card squeezed their labels instead of wrapping.

## 2.6.0 · [Lobby, chunky UI and finer figures](docs/RELEASE-2.6.md)

Presentation only. No fight, shop or economy rule changed, so the rules version stays `mana-legends-2.4.0-bonds` and saves load as they are.

- A new home screen built like a game lobby. Along the top are the player's level shield and XP bar, shards, expeditions won and a settings button. In the middle the featured commander poses on a 3D stone pedestal with a gold rim, a warm halo behind it and motes rising in its colors. A nameplate shows the commander's mastery, and carousel dots and arrows browse the six commanders. Tap the figure and it cheers. Under it are one big Play expedition button (or Continue, with the run's eight-node path and the boss) and Practice. The side cards show the commander's mastery and next reward, the road to the next arena, the Planar Gate meter toward a pull and the next achievement. A dock along the bottom leads to Commanders, Collection, Progression, Color guide and How to play. The panorama drifts slowly. It fits desktop, phone landscape and portrait without overflow.
- The whole game picks up the lobby's style: a bold rounded display font (Lilita One, open licence, served from this repo), chunky gold action buttons and blue tool buttons with a pressed state, outlined titles, HUD pills with display numbers and new SVG icons for the HUD's home and settings buttons.
- Finer figures. The menu figure is sculpted on a grid nearly twice as fine as the battle figures, carved in the background worker and swapped in when ready. All figures gain baked ambient occlusion and edge highlights. Faces have a brow ridge, cheeks and jaw, a nose, and eyes, brows and mouths that sit on the face instead of sinking into it. Edgar has swept silver hair and a widow's peak. Atraxa has a porcelain face, glowing eyes and a horned white helm. Dragons have bigger eyes. Metal has a soft sheen with a small highlight. The menus light the figure like a studio (warm key, cool rim, warm back light).
- Fixed: the toon-shading ramp asked WebGL for a filter the bundled three.js subset doesn't export. The browser logged a warning and fell back to its default filter.
- Fixed: paint from parts just under the surface bled through as pale blotches on some figures.

## 2.5.0 · [Home, mana flask and the round-end strike](docs/RELEASE-2.5.md)

Presentation and matchmaking fixes. No fight, shop or economy rule changed, so the rules version stays `mana-legends-2.4.0-bonds`.

- A new home screen. The featured commander poses live in 3D on a dais in the middle. Arrow buttons (or the arrow keys) browse the six commanders, and Play preselects the one shown. Beside it are a player card (level ring, XP bar, shards, achievements and the next unlock) and a Play card, which shows the run's commander, life, record and round when a run is in progress. Eight icon tiles lead to every other destination. The layout fits desktop, phone landscape (844×390) and portrait without overflow.
- The mana pill is now a glass flask. Its liquid level follows your mana, it sloshes and bubbles when mana lands, it has gold marks at each interest step, and it glows when full interest is banked. When you gain mana, blue blips fly into the flask from where the mana came from: a sold creature's slot, or your commander for round income. The count ticks up as each blip lands. Reduced motion skips the flight.
- At the end of a round, the winning commander casts a spell at the losing commander. A large red "−N ♥" over the losing commander shows exactly how much life was lost, and the life pill shakes and drops to match. The results panel waits until the strike has landed.
- Fixed: the enemy commander was sometimes missing. Recorded boards from older clients could lack a commander. The opponent service no longer serves them, and the client ignores any recorded board without one and keeps its AI opponent.
- New deploys announce themselves. The game polls `build.json`, a stamp of the version and a hash of every served file (`tools/build-stamp.mjs`), and when a new build goes live it shows a banner: "Mana Legends x.y.z is ready · Reload / Later". It never interrupts a fight, and the run is saved before reloading. Pages opened before this release don't have the checker, so the first prompt appears with the deploy after 2.5.
- Fixed: the mana flask threw an error while hidden on the menus.
- Sharper menu figures: commander select and the home screen supersample their single figure. The battery-saver battlefield renders at a slightly higher resolution on large screens.

## 2.4.0 · [Color bonds](docs/RELEASE-2.4.md)

- All 31 combinations of the five colors have distinct bonuses. Stars count toward tiers. The guide previews combinations and the shop shows changes after a merge or deployment.
- Each of the six commanders has a signature spell and a distinct passive. The opening shop offers a pair, the second shop helps complete a merge and Practice uses a gentler curve.
- The new panorama frames a smaller cast of figures, a clearer battlefield, compact touch controls and a simpler commander selection. Fill the board in one tap and undo a placement.
- Fixed shared unit identifiers across teams, blocked flying movement, excess healing in logs, late opponent replies, oversized replay saves and blocked browser storage. Rules version `mana-legends-2.4.0-bonds` migrates 2.2 and 2.3 runs.

## 2.3.0: sculpted figures and interface fixes (rules version unchanged: `mana-legends-2.2.0-diorama`)

Presentation only. No rules, stats, shop odds or fight results changed, so the rules version stays the same.

### Figures
- Every creature and commander is now sculpted instead of being assembled from separate primitives. Each figure's big parts (heads, torsos, limbs, armor, wings' arms) are signed-distance shapes that blend into one smooth surface per moving part, meshed with surface nets (`arena/sculpt.mjs`). Small details (eyes, teeth, buckles, weapons, feathers) stay crisp meshes on top. The figures are still original procedural work: no meshes, textures or models were imported.
- New anatomy for every body plan. Bipeds have heroic miniature proportions: a big head, a broad chest, plate pauldrons, mitt hands and heavy boots. The bear, rats, baloth, thragtusk, cats, dragons, the hawk, Mulldrifter, the centaur and Hellrider's horse, the sphinx and Sheoldred were all rebuilt. The rat has a long snout and whiskers, and the thragtusk has curled tusks.
- Expressive faces: oval eyes with pupils, highlights and lash lines, and brows whose angle carries the expression (fierce, sly, calm or kind). The viashino now has visible eyes.
- Paint is layered in the order parts are added, so hair, belts and armor cover what is under them without smearing.
- Shading adds a soft rim light around the silhouette and a crisp highlight on metal (armor, buckles, blades).
- Sculpting happens in a background worker (`arena/sculpt-worker.mjs`), most important figures first, so a creature's first appearance doesn't stall a frame.
- Ink outlines are a second, coarser sculpt of the same shape grown by the outline width, and they cast the figure's shadow. Battery saver sculpts on a coarser grid and skips outlines.
- Fixed: figures were drawn twice every frame (a transparent double-sided material). Draw calls in a full round 8 fight fell from about 750 to about 630 on High, and from about 480 to about 320 on Battery saver. Measurements are in `docs/PERFORMANCE-2.2.md`.

### Interface
- When card art can't load (a blocked or slow network), shop cards, the bench, commander chips and the commander list show that creature's own figure instead of a blank tile or a broken image.
- Short phone screens: the shop row no longer clips the Lock button or the card text, and the hint ribbon moved to the top of the card so it no longer covers the card name.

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
