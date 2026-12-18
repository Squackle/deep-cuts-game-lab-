# What makes auto-battlers feel polished, and where Mana Legends stands

Research for the 2.14 polish push (Dec 18 2026). Sources are listed at the end;
claims about other games are what those sources say, not our own play tests.

## What the best games do

1. **Short, low-stakes rounds.** Merge Tactics battles last about 5–8 minutes
   in total, each round a deploy phase then an automatic battle. Super Auto
   Pets is praised as "perfect for a quick round in between". Battlegrounds
   designers wanted losing early to sting little and re-queueing to be easy.
   Dota Underlords' main mobile complaint was length: a match can run past an
   hour.
2. **Every action answers at once, and big moments answer louder.** Juice
   guides: ease every motion, hold frames on impact, never let objects vanish
   without an effect, add small secondary reactions to big actions, and "the
   more common an action, the simpler the juice". Balatro escalates: each
   scoring card plays a rising note, the multiplier adds its own layer, and
   screen shake grows with the score so the player feels a big hand before
   reading it.
3. **Sound is half the feedback.** Every interaction gets a distinct,
   full-sounding response, matched to the mood (bright for casual games).
4. **Clarity first.** Underlords streamlined Auto Chess with a fixed camera,
   larger core elements, synergies you are close to activating shown in the
   shop, the opponent's synergies before a fight, and damage, healing and
   damage-taken stats after it. Juice guides warn that clutter drains feel:
   make the important thing big and moving, shrink the rest.
5. **Merge is the core moment.** In Merge Tactics two copies merge on buy,
   a benched duplicate merges at the next deploy phase, and selling is a drag
   back to the shop.
6. **Onboarding.** Backpack Battles is loved but its steep learning curve and
   lack of a tutorial is a top complaint.
7. **Phones.** Simple mechanics that work the same on phone, tablet and
   desktop (Super Auto Pets); touch controls draw complaints when they are an
   afterthought (Backpack Battles on Steam Deck).

## Mana Legends today (2.13.7, read from the code)

Already strong: fights are short (median 7–12 s at 1×, eight rounds a run);
hit-stop, shake, damage-number pop, death squash, merge beams and shards, card
flights, shop flip, fight banners with streaks; synthesized cues for almost
every action and per-plane music; merge and pair hints on shop cards; enemy
board and bonds visible before a fight; MVP, damage columns, combo report,
combat log and Watch again after it; a 6-step tutorial; Speed and Skip;
reduced-motion and Low-effects modes.

## Gaps, biggest player impact first

1. **Sound is off by default** and only switched on deep in Settings, so most
   players never hear the cues above. No quick mute button.
2. **No escalation.** A third kill in a second, a chain of combo triggers or a
   critical hit sound and look like any other hit. Nothing rises in pitch or
   calls out a big moment.
3. **No haptics** on phones (Android supports vibration from the browser).
4. **The results card is static.** Numbers appear at once, and the end of an
   expedition uses the same card as a single round: no look back at the run's
   wins and losses or the board that got there.
5. **Never checked on a real phone** (performance, layout, touch). This needs
   Logan: open the live game with `?perf=1` on a phone.
6. **Balance notes still open:** Blue strongest, Black weakest; cost 4 and 5
   creatures rarely reach 3★.

2.14.0 takes gaps 1–4. Gaps 5 and 6 stay open.

## Sources

- Supercell, Merge Tactics release notes: https://supercell.com/en/games/clashroyale/blog/release-notes/new-game-mode-merge-tactics/
- Clash Royale support, Merge Tactics: https://support.clashroyale.com/hc/en-us/articles/49484923863067
- Riot, Design pillars of TFT: https://teamfighttactics.leagueoflegends.com/en-gb/news/dev/dev-design-pillars-of-tft
- Medium (CodeX), Why Super Auto Pets is so good: https://medium.com/codex/why-super-auto-pets-is-so-good-and-what-is-still-to-come-5c02854c675b
- Game Developer, Why the Hearthstone devs wanted to make an auto battler: https://www.gamedeveloper.com/design/why-the-i-hearthstone-i-devs-wanted-to-make-an-auto-battler
- PC Gamer, The making of Hearthstone Battlegrounds: https://pcgamer.com/the-making-of-hearthstone-battlegrounds-we-wanted-a-mode-that-didnt-feel-as-pulverising
- PC Gamer, Dota Underlords is a streamlined Auto Chess: https://www.pcgamer.com/dota-underlords-is-a-streamlined-auto-chess-with-some-nice-tweaks
- Pocket Gamer, Dota Underlords review: https://www.pocketgamer.com/dota-underlords/review/
- Vaporlens, Backpack Battles review summary: https://vaporlens.app/app/2427700/backpack_battles
- PC Gamer, Mechabellum: https://www.pcgamer.com/i-cant-stop-playing-this-autobattling-strategy-masterpiece
- GameAnalytics, Squeezing more juice out of your game design: https://www.gameanalytics.com/blog/squeezing-more-juice-out-of-your-game-design
- Game Developer, 6 mistakes that'll drain the juice out of your game: https://gamedeveloper.com/design/6-mistakes-that-ll-drain-the-juice-out-of-your-game
- Balatro design guide: https://blakecrosley.com/guides/design/balatro
