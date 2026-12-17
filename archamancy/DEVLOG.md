# ARCHAMANCY development log

## 2026-11-21 — v0.0.1 Foundation (draft pre-release)

Owner authorized implementation after approving the new name and project design. All work remains in `archamancy/**` on `game/archamancy-v001`, in Squackle/deep-cuts-game-lab-. No catalog, other game, production website, public profiles or ranking changes.

Implemented:
- Deterministic 100 ms logical ticks, seeded wave ordering, command and bounded event history.
- Verdant Passage temporary procedural battlefield, 24 fixed pads, spring and height bonuses, five provisional enemy waves.
- Legion Hall (soldiers), Arcanum (magical slow), Necropolis (undead), Pyre Battery (physical ground splash), Mana Grove (passive combat-time income).
- Three placeholder upgrade tiers, 70% resale, rally relocation, enemy armor/resistance, flight, ground blocking, fortress health and terminal win/loss.
- Responsive canvas/DOM prototype with build-pad selector, construction, upgrades, rally selection, wave previews, pause and speed controls, restart and statistics.
- Node-compatible engine tests: run `node --test archamancy/tests/*.test.mjs` from repository root.

Verification in this session: executed the 12 engine scenarios against fetched/generated JavaScript in an isolated JS runtime, including a reproducible five-wave victory (seed 1, health 17/20, 99 kills, 3 leaks, 1015 mana). The renderer/controller function parsed successfully. These results are not a browser interaction test, cross-game regression run, Node CI result, accessibility audit, or deployed-preview verification. Full Lab regression and browser tests remain release gates; catalog and shared CI integration are separately tracked in issue #230.

Known limitations: temporary map art, only five towers, only five waves, no drag-based rally yet (tap target supported), no cards or general trigger dispatch, no endless mode or sandbox, no full attribution breakdown, no commander system, no production save/ranked features. No balance or performance claim. All eight owner non-negotiables still required for v0.1.0.

Next: strengthen troop combat and rendering, add remaining ten tower definitions with distinct behaviors and economy/upgrade tests; lay out the card state and explicit effect dispatcher against shared events, then continue DESIGN.md milestones. Keep rules deterministic and original.

## 2026-11-21 — v0.1.0-beta.1 early playtest

- All fifteen planned tower families, four linear tiers, 24 pads, seven enemy types, 25-wave provisional Gauntlet, endless continuation and isolated Proving Grounds sandbox.
- 21 original cards, configurable 30-card spellbook, draw/discard, targeted spells, copying, sacrifice, resurrection, death explosions, token doubling, growth, wards, cooldown resets and bounded trigger processing.
- Cached original vector battlefield, color-coded towers, combat effects, responsive controls and tower contribution metrics. Not final hand-painted art.
- Sixteen deterministic engine regression scenarios executed successfully in isolated JavaScript, including seed-1 wave-25 victory and wave-26 completion (18 fortress health). Engine source tested with overlapping wave reward correction. Browser playtest and shared CI remain separately reportable verification steps.
- Balance is deliberately provisional: late farms and tier-four towers can snowball. No ranked scoring, commanders, campaign branching, full upgrade branches, or complete advanced combo catalog yet. Early beta is not final acceptance of all eight non-negotiables.
- Only archamancy/ changed; no main production website or other games modified. Catalog integration remains issue #230.

## 2026-11-21 — ARCHEMANCY spelling update
Owner approved the revised spelling. Canonical game entry `/archemancy/`, legacy `/archamancy/` redirects; same gameplay engine, version and asset paths. Catalogs and ownership documentation updated. No separate preview URL or Arcade promotion.

## 2026-11-21 — v0.1.0-beta.2, battlefield-first UI and farm economy

Owner playtest at wave 20: 205,520 available mana, 216,390 farm income, no leaks. Scrolling the mobile page to access combat controls disrupted play. Inspiration: Kingdom Rush's contextual pad/tower actions and compact HUD; Bloons TD 6's persistent battlefield and compact tower/upgrade panels. New viewport-contained layout, school-filtered tower dock (three choices per school), five-card hand, wave button and forecast, contextual upgrade/sell/rally, modal menu/stats/deck/sandbox; active simulation pauses while a dialog is open. No separate preview links. Original engine and art retained.

Mana Groves pay 3/7/16/34 per 2 seconds of active simulation (before bonuses), limited to 22/65/165/400 mana per owned pad per wave. Mana Spring multiplier 1.35 (formerly 2); Wild Growth +10% per cast capped at +30% on farms. Upgrading may raise a pad's remaining harvest budget but selling/rebuilding cannot reset it. Early calls allow the next wave's budget while the current wave group remains in combat. Standard kill and completion rewards, starting mana and tower costs unchanged.

Reproducible seed-1 comparison, same automated build policy (not the user's actual run): wave 20 farm income 125,895 → 12,737; unspent mana 90,144 → 2,352. Updated policy completes wave 25 with 18/20 health, 2,783 mana left and continues into wave 26. Twenty engine scenarios pass including four new budget/growth/reset tests. This is a first balance pass rather than final tuning. Portrait browser smoke at 390×740 passed, no page overflow. Canonical deployment and shared suite verified separately.

## 2026-11-21 — v0.1.0-beta.3: pressure, early calls and playtest exports

Owner feedback: wave 30, fortress 20/20 with 2,503 mana; difficulty too low. Adopt stronger predetermined enemy scaling, more late armored/flying enemies and titans, faster deployment, and titans that push through blocks/roots and receive weaker slows. In the same automated non-spell focused build policy used for Beta 2, the new variant wins wave 25 with 18 health but loses on wave 30; different builds can perform differently. No hidden adaptation.

Early wave calls: available immediately during active combat, including queued spawns and already overlapping waves. Each called wave begins its own spawn schedule on the next simulation tick, interleaved with previous queues. The bonus is 0–40 mana, decays according to time since the last call over max(20 seconds, wave spawn span + 8 seconds), and is zero before the most recently called wave has actually spawned an enemy. No automated start at bonus expiry. No fixed two-wave overlap limit; a 3,000 queued/live enemy safety threshold and eight spawns per tick prevent unlimited queue generation. All called waves remain payable once their wave group clears; farm budgets follow the number of waves in that group. Campaign wave 25 remains its endpoint before voluntary endless continuation.

Battle statistics includes Copy Stats with a JSON payload: version, seed, mode, current wave, time, health/mana, tower placements/upgrades and enchantments, deck/card use, enemy kills/leaks, resources, recent per-wave cumulative results (60), and recent wave calls (120). Manual selection fallback for unavailable clipboard. No external analytics, network submission, or personal data. Twenty-three engine scenarios passed in isolated JS. Release CI/browser checks separate.

## v0.1.0-beta.4 — Original battlefield models and combat visuals

All 15 tower types have distinct cached procedural sprites with tier growth and tier markers. All seven enemy classes and four summon families, constructs and Titan Bloom beasts have distinct silhouettes. Canvas sprites are depth-sorted, with horizontal facing, light motion and health bars. DOM pad controls remain keyboard/touch targets. Ranged attacks display colored travelling projectiles, lobbed fireballs, chained lightning, melee slashes, healing motes and small impact sparks. Cosmetic events are bounded to 240 and expire after 3–5 simulation ticks; visual flight is independent of damage timing. No balance changes. Original assets, no external images or dependencies. Owner standing instruction: implement requested gameplay updates and deploy after required checks, using canonical Game Lab only.

## v0.1.0-beta.5 — First targeting

Owner requested priority on enemies nearest the fortress. Direct ranged targeting already sorted by distance traveled; extracted a single explicit foremost-eligible selection, excluding dead/escaped/invalid aerial targets. Lightning secondary targets now also prioritize furthest road progress rather than spawn order. Targeted projectile visuals follow living targets for non-area, non-chain shots; simulation damage still resolves instantly. Selected attacking towers show Target: First. Added regressions across bends, range, flight restrictions, chain priority and retargeting. No separate preview URL; canonical Game Lab deployment only.

## v0.1.0-beta.6 — Tower specializations

Inflection point at T2 → T3: choose one of two permanent specializations for each of all 15 tower types. T4 unlocks that path's stronger named ultimate. Base/T2 unchanged, branch costs 4.2× build cost and ultimate 17×. Changing paths requires selling/rebuilding (70% refund; paid in-place respec is deferred). Thirty paths with distinct tower behavior, including swarm/tank tradeoffs, ward/smite, boss/armor damage versus secondary strikes, crowd control versus damage, recurring spell recovery versus cooldown aura, death blasts, sacrifice income versus altar blast, spreading curses, burns, extended chains, farm speed versus cap, and giant beasts. Visual branch markers, modal comparisons, named tower details and report fields. Existing sacrifice and enchantment combos preserved. Damage source categories reconcile to the total; burn provenance is kept even after selling a source tower. Individual wave completion telemetry is deferred; existing grouped wave accounting remains unchanged.

Test benchmark: seed 1, deterministic two-farm mixed attack strategy without spells, T3 branch choices selected by role, clears 25 waves with 17 health, 4,338 mana remaining; survives wave 26, loses wave 30. Final farm budget tuned down after provisional simulation. Thirty-two engine scenarios passed, including all thirty paths, finite farm budgets and damage provenance. Required shared checks and browser verification separately. Owner authorized direct canonical Game Lab releases after checks; no manual or sent preview URLs.

## v0.1.0-beta.7 — The full 30-card collection

Owner asked to continue toward first playable, starting with the cards from the original design list that were still missing. Added all nine, completing the proposed 30-card collection (five per color plus colorless):
- Rally the Fallen (W): return the two most recent fallen troops from any tower to a chosen troop tower, with a 20-point ward.
- Fractured Reflection (U): for 10 seconds an attacking tower also strikes a second leading enemy at 60% power.
- Deathmark (B): enemies near a point take +35% damage for 10 seconds and pay 6 mana when they die.
- Bloodrush (R): a troop tower's soldiers pay 15% of their health to attack twice as fast for 10 seconds.
- Wild Lightning (R): lightning leaps from the leading enemy near a point through up to six foes, 90 magical damage fading 15% per jump.
- Verdant Multiplication (G): copy up to six living troops of a tower as healthy tokens.
- Primal Awakening (G): a non-farm, non-library tower acts twice as fast for 15 seconds.
- Echo Prism (colorless): copies each of the next two eligible targeted spells; does not stack with Echo Spell.
- Titan's Blade (colorless): equipment; current and future troops of the tower gain +60% attack and +40 health.

Copies resolve once and never re-arm copying, so copy chains stay finite. Farms and the Arcane Library are excluded from Primal Awakening to protect the economy and draw rate. Deathmark mana counts as spell mana in the ledger. The default spellbook is now one copy of each of the 30 cards; the deck editor still allows up to three copies. Three new engine scenarios cover targeting rules, copy limits, damage reconciliation and the mana ledger. No balance changes to towers or waves.

## v0.1.0-beta.8 — First commanders

Owner direction: continue toward first playable with commanders after the card collection. Five original physical commanders, one per color, each built on an EDH-style archetype from DESIGN.md. Choose one (or none) from the new Commander button before wave 1:
- Ysolde, Banner Marshal (W, Tokens): each wave start, every troop tower calls one extra soldier; troops near her gain a 6-point ward every 3 seconds.
- Quill, Lantern Archivist (U, Spellslinger): spells cost 15% less; every spell cast fires an arcane bolt from Quill at the leading enemy within reach.
- Mother Vesk, Pale Abbess (B, Sacrifice): each friendly troop death or sacrifice gives 3 mana and heals her 15.
- Kragg Emberjaw (R, Voltron): +3 attack per kill up to +150; blows cleave nearby ground enemies for half damage.
- Bramblemother (G, Ramp): +100 mana once when wave 1 begins; Mana Groves harvest 25% faster, with per-wave harvest budgets unchanged.

Commanders stand on the road, block one ground enemy, fight automatically and can be moved anywhere on the road (Commander → Move, then tap). A fallen commander returns at full health after 20 seconds of combat. Passives only apply while the commander is alive. New ledger categories: commander mana and commander damage, both reconciled in tests and shown in Battle statistics and Copy Stats. Original procedural models; no external assets.

Deferred: partners, paid instant resummoning, commander-specific cards and abilities with cooldowns, and balance tuning from owner playtests. Three new engine scenarios cover selection rules, every passive, Kragg growth, death and return, damage reconciliation and the mana ledger.

## v0.1.0-beta.9 — Starter commanders and unlocks

Owner direction: players pick a first commander like a game's starter choice, then unlock more as they progress. On first visit a "Choose your first commander" dialog offers three starters: Ysolde (W tokens), Quill (U spellslinger) and Bramblemother (G ramp). Mother Vesk unlocks at wave 10 and Kragg Emberjaw at wave 15; the two starters you did not pick unlock at wave 25. Unlocks count the best wave reached in Gauntlet or Endless; Proving Grounds shows every commander and never unlocks anything. Your last chosen commander is preselected for new runs. Locked commanders show their requirement.

Progress is saved only in this browser (`archemancy.progress.v1` in localStorage) and is sanitized on load, so tampered or broken data falls back to a fresh profile. Nothing is sent anywhere. New `archamancy/progress.mjs` and three tests cover starter rules, unlock thresholds, sandbox exclusion, save/load and tamper handling. Engine rules unchanged apart from the report version. Further original commanders are being designed with the owner and will slot into the same unlock list.

## v0.1.0-beta.10 — Real Magic cards and legendary commanders

Owner decision: use real Magic: The Gathering cards for commanders, spells and tokens; towers stay original. ARCHEMANCY is free, unofficial Fan Content under the Wizards Fan Content Policy, and the menu now shows the required notice.

Spells keep their rules and get the closest real card: Raise the Alarm, Make a Stand, Return to the Ranks, Anointed Procession, Intangible Virtue (W); Divination, Rite of Replication, Twincast, Sleep, Twiddle (U); Animate Dead, Culling the Weak, Grim Discovery, Blood Artist, Deathmark (B); Fireball, Pyroclasm, Grapeshot, Chain Lightning, Temur Battle Rage (R); Wild Growth, Root Snare, Craterhoof Behemoth, Parallel Lives, Seedborn Muse (G); Lithoform Engine, Strionic Resonator, Fireshrieker, Steel Overseer, Loxodon Warhammer (colorless).

Commanders (owner-approved list) replace the Beta 8 originals:
- Starters: Krenko, Mob Boss (goblin tokens that double, cap 12), Talrand, Sky Summoner (a flying Drake per spell that can hit fliers, cap 8), Omnath, Locus of Mana (groves +25% speed, +1 attack per 50 unspent mana).
- Edgar Markov (R/W/B) at wave 10: a Vampire token for every 3 troops summoned (cap 10).
- Light-Paws, Emperor's Voice at wave 15: +8 attack and +40 health per Aura/enchantment/Equipment cast (up to 15).
- Unpicked starters at wave 25.
- Meren of Clan Nel Toth (B/G), return 10 troops in a battle: returns your latest fallen troop every 10 s.
- Teysa Karlov (W/B), lose 200 troops in a battle: death triggers happen twice.
- Korvold, Fae-Cursed King (B/R/G), sacrifice 50 troops in a battle: +4 attack and a card per sacrifice.
- Atraxa, Praetors' Voice (W/U/B/G), Endless wave 30: proliferate every 10 s (towers up to +10 growth).
- The Ur-Dragon (WUBRG), win the Gauntlet with a tower of every color: flying fire breath on 3 leading enemies, triple vs bosses.

Card and commander art is looked up from Scryfall in the browser (art crops, one request at a time, cached locally) and every tile credits its artist; failures just show the card without art. Beta 9 saves with the old original starters reset to a fresh starter pick. New stats: troops returned and sacrificed. 51 Archemancy tests pass, including commander passives, token caps and all unlock rules.

## v0.1.0-beta.10.1 — Card accuracy pass

Checked all 10 commanders and 30 spells against Scryfall (2026-11-22, via the owner's browser). Every color and color identity matched, Edgar Markov included (R/W/B). Two commanders now follow their real text more closely: Talrand makes Drakes only for instants and sorceries, and Light-Paws grows only from Auras and Equipment (Animate Dead, Wild Growth, Fireshrieker and Loxodon Warhammer). Each card now carries its real type line, which is shown when you select it.

## v0.1.0-beta.11 — Enemy traits and boss waves

Owner priority: enemy traits and boss waves before the painted map.

New enemies:
- Shade Stalker (shrouded): towers can only target it near a Judgment Spire or Hex Sanctum (within their range), within 70 of your troops or commander, or for 3 s after any damage reveals it. Area spells and burns still hit it. Shown faded until revealed.
- Spellward Warden: immune to magic damage.
- Ironhide Golem: immune to physical damage; Godpiercer (Judgment Spire T4 path A) still hurts it.
Towers no longer waste shots on enemies their damage type cannot hurt.

The 25-wave Gauntlet is now hand-designed: traits arrive from wave 6, and a named boss closes every fifth wave. Grimgut, Raider King (w5) hastes nearby enemies with a war cry every 8 s. The Veiled Matron (w10) is shrouded and births two Shade Stalkers every 8 s, up to 8. Ironclad Colossus (w15) is immune to physical damage. Spellbane Hierophant (w20) is immune to magic; every 10 s it marks its two nearest towers (dashed ring), then silences them for 4 s. The Hollow Tyrant (w25) swaps between physical and magic immunity every 8 s, with a flash warning. Endless keeps cycling the bosses every 5 waves. The wave forecast lists names, BOSS tags and trait rules, and bosses show their name over the battlefield.

Benchmark (seed 1, same no-spell build policy): wins wave 25 with 6/20 health (was 17), loses on wave 30. That makes the Gauntlet harder, as the owner asked earlier. 56 Archemancy tests pass, including immunity, reveal rules, every boss ability and the wave plan.

### Beta 11 balance from the owner's wave-32 Endless run

Owner run (Beta 9 build, lost at Endless wave 32): towers dealt 97% of 1.5M damage, while spells did 1.8k, troops 6.7k and the commander 197, because those used fixed numbers while enemy health had grown about 130×. All 20 leaks were Carrion Wings, and the strongest towers (Pyre Battery, Thornheart) are ground-only. Changes:
- Spell damage, burns (from spells and Inferno towers), troop health and attack, death blasts, commander attack and health, and commander tokens now scale with wave health. Spells and commanders use enemy scale^0.8; troops, tokens and death blasts use ^0.6. Wave 1 values are unchanged.
- Tower cards and the selected-tower details now say "Ground only" or "Hits fliers".
Benchmark after both changes: wins wave 25 at 4/20 health and loses on wave 30.

## 2026-11-22 — v0.1.0-beta.11.1 commander fix and update notice
- Owner's run 2 report was from Beta 10.1: the run began before Beta 11 finished deploying. Cloudflare already serves the game files with `max-age=0, must-revalidate`, so a refresh gets the latest; an open tab keeps the old code until it reloads.
- The page now checks for a newer build on load and every 5 minutes, and shows "Beta X is out" with a Reload button. The menu shows the running version from the engine.
- Bug: Krenko's goblin tokens stood on his spot and claimed every enemy first, so Krenko never swung (58 damage in the owner's run, 0 in the benchmark). Commanders now fight beside their tokens and troops: they hit a free enemy if one is in reach, otherwise they help on one already held (without taking its hits).
- Token damage is now credited to the commander: `stats.commanderArmyDamage` and `commander.armyDamage` in the report, and "Commander token damage" in Battle statistics.
- Titan leaks: bosses cost 3 fortress per leak, so 6 titans ended the run. Beta 11 already replaced wave 25 (3 Titans plus the Hollow Tyrant) and scaled spells, troops and commanders late; no further wave change in this patch.

## 2026-11-22 — v0.1.0-beta.12 Polish Update, drop 1: clean layout
Owner direction: a big polish update, with a UI as clean and simple as the best mobile tower-defense games (layout principles only; all art stays original).
- The battlefield fills the screen. Side panels are gone.
- Small corner HUD: lives, mana and wave at top left; pause, speed (1×/2×/3× in one button) and menu at top right. Notices are short toasts that fade.
- Ring menu on the pad you tap: five school icons, then that school's three towers drawn with their real models and prices. Tap once to see what it does, tap again to build. Built towers get Upgrade (top), Sell (bottom) and Rally (troop towers). Near the top or bottom of the screen the ring opens as an arc away from the edge. Tapping empty ground closes it.
- The wave button sits at the road entrance and pulses; during combat it shows the early-call bonus.
- Commander portrait (card art, health bar) at bottom left with wave info; spell cards as a small hand at bottom right with a pop-up card tip for Cast, Discard and Cancel.
- Portrait phones get a one-time "turn sideways" hint. The Game Lab link moved into the menu.
- No rules changes.

## 2026-11-22 — v0.1.0-beta.12.1 Polish Update, drop 2: game feel
- New `fx.mjs` effects layer. It reads engine events and health changes and never touches the simulation (tested).
- Hit sparks on every hit; damage numbers only on bosses so the field stays readable; death puffs and floating "+mana" on kills, bigger bursts for bosses.
- Dust ring and sparkle when a tower is built or upgraded.
- Wave banner ("Wave 10 · Boss: Ironclad Colossus"); boss falls get their own banner.
- Boss health bar across the top while a named boss is alive, with its current immunity. In-world boss labels replaced by a colored ring under the boss.
- Screen shake on boss arrival, boss death and leaks; red flash and a pulse on the lives counter when an enemy gets through.
- Boss abilities (war cry, brood, silence, phase) announced as short toasts.

## 2026-11-22 — v0.1.0-beta.12.2 Polish Update, drop 3: title, stars, difficulty, sound, tips, map facelift
- Title screen: Play Gauntlet, Endless Siege, Proving Grounds, a difficulty picker and best stars per difficulty. "Main menu" in the game menu returns to it.
- Difficulty (Gauntlet and Endless, chosen before wave 1): Easy 0.7×, Normal 1×, Hard 1.35× enemy health. Saved with the commander profile. Reported in Copy Stats.
- Stars: winning the Gauntlet gives 3 stars at 18+ fortress left, 2 at 10+, otherwise 1. Best stars per difficulty are saved.
- End screen for victory or defeat with stars, wave, kills, damage, mana, time, best tower and commander damage; Play again, Continue to Endless, Main menu, Copy stats.
- Sound (new `sfx.mjs`, synthesized with Web Audio, no files): build, upgrade, sell, hits, kills, leaks, wave horn, boss horn, boss defeat, spells, boss abilities, victory and defeat, stars. A quiet generated music loop. Sound button at top right; music toggle in the menu; both saved.
- First-run tips in the Gauntlet walk through building a tower, sending the first wave and casting a card, with a Skip button. They end after wave 1.
- Map facelift: warm light pools, grass tufts, flowers, rocks, stones lining the road, cobble texture and drifting fireflies.

## 2026-11-22 — v0.1.0-beta.12.3 sharp rendering and boss melee
- Sharpness: the battlefield canvas was a fixed 1000×600 image stretched to fill the screen, so it looked blurry on large and high-density screens. The canvas now renders at its on-screen size × devicePixelRatio (up to 3×), terrain is repainted at that resolution, and sprites are cached at a matching scale. Ring-menu tower icons are drawn at 2–3×. Taps map through logical map units.
- Boss melee (owner question: "why don't bosses fight player troops"): bosses and Titans used to keep walking at 60% speed through blockers, so troops lost contact almost at once. Now they stop for whoever blocks them, like other enemies, and every 1.4 s smash all ground troops and the commander within reach for 3× their attack (SMASH constant). Still immune to roots; slows still reduced. Red shock ring, small shake and a thud on each smash.
- Balance: the no-spell benchmark now finishes the Gauntlet at 9 fortress instead of 4 (bosses held by troops leak less). Hard difficulty covers players who want the old pressure.
- Icons: pause, play, menu, sound, mute, lives, mana, wave and the wave-call button are now drawn SVG icons instead of font glyphs (the pause sign rendered like a Roman numeral II). The pause button turns into a play button while paused.
- Tower attack sounds per tower family (arcane zap, strike twang, artillery boom, chain crackle, hex hum, root creak, mirror shimmer), rate-limited so big fights stay listenable.

## 2026-11-22 — Beta 12.3 end screens and hub link

- New victory and defeat screens: rotating light rays, gold title on a win and a red shake on a loss, the 1–3 stars, a mode/difficulty kicker, and actions for New run, Copy battle stats, Main menu and the hub link.
- `hub.mjs` decides where "back" goes. On deep-cuts-game-lab.pages.dev and local hosts it reads "Back to Game Lab" (`/`). On any other host, such as the main Deep Cuts site, it becomes "Back to Arcade" (`/games`). A page can force a target with `<meta name="archemancy-hub" content="/path|Label">`. Tested in `tests/hub.test.mjs`.

## 2026-11-22 — Beta 12.4 commander controls, manned barracks, Continue

- Commander moves Kingdom Rush style: tap the commander or the portrait to select (pulsing ring, glowing portrait), then tap the road. A marker shows the destination. Tap the commander again, tap off the road, or press Esc to cancel. Tapping the portrait while selected opens commander details. The old menu step is gone. Between waves the commander arrives at once; on screen they walk there smoothly.
- While the commander is down, the portrait ring fills clockwise as a respawn countdown with the seconds left, and the portrait is dimmed.
- Barracks (Goblin Warcamp, Legion Hall, Necropolis and the rest) are fully manned the moment they are built or upgraded between waves, and refill after each wave. Before, a new barracks stood empty until the next wave started, so its goblins seemed to be missing.
- Continue: the current Gauntlet or Endless run is saved in this browser every few seconds, when the tab is hidden or closed, and when leaving to the menu. The title screen shows Continue with the mode, wave and difficulty. A run restored mid-wave starts paused. Saves are cleared on victory, defeat or a new run. `engine.snapshot()` and `engine.restore()` use `SAVE_FORMAT`, which changes only when the save shape changes; unknown or corrupt saves are refused and removed. Tested: a restored run matches the original state and stays identical for 900 more ticks.

## 2026-11-22 — Beta 12.5 status effects

- Every effect now stays visible on the enemy for its full length, with small icons above the health bar.
- Burn: every Pyre Battery blast sets enemies on fire for 1 second (Inferno Cannon adds 2.5 seconds). Flames on the body.
- Poison (new): Thornheart hits add a poison stack, up to 3 (Venom Thicket: up to 6, and it lasts longer). Each stack deals damage over time that ignores armor; the stack count shows in the icon. Green drips. Venom Thicket used to apply burn and now applies poison.
- Freeze: the Arcanum slow is now shown as frost, with a pale tint and ice crystals.
- Curse: Hex Sanctum curses (and Deathmark) show a purple sigil under the enemy; cursed enemies take 35% more damage.
- Balance: benchmark Gauntlet run now ends with 8 health instead of 9.

## 2026-11-22 — Beta 12.6 balance and wave records

From Logan's Beta 12.4 Easy run (3 stars, 0 leaks, 7,328 mana left, waves 3–15 and 16–25 called early and stacked).
- Early calls: at most three waves can be on the road at once. Logan stacked 13 at once, which let the army fight one long combined wave.
- Soul Foundry income now has a per-wave budget (50/110/200/320 by tier, more with Soul Harvester), like Mana Groves. Goblin and Legion death loops beside a foundry made 12,862 mana, a third of all income.
- Difficulty: enemy health Easy 0.85× (was 0.7×), Normal 1.1× (was 1×), Hard 1.45× (was 1.35×).
- Wave history: each wave is now recorded when its own enemies are gone. Stacked waves used to be recorded together at the end, so their entries were identical. Enemies now carry their wave number.
- Benchmark (Normal) ends with 9 health.

## 2026-11-22 — Beta 12.7 Hard run follow-up

From Logan's Beta 12.5 Hard run (2 stars, 12 health, 27,429 mana unspent; Soul Foundry 24,473 mana; all 8 leaks were Wings).
- Soul Foundry per-wave budget lowered to 40/80/140/220 by tier (12.6 had 50/110/200/320). A tier IV foundry now tops out near 5,500 mana over 25 waves instead of 24,000.
- Air defense is unchanged: Arcanum, Judgment Spire, Storm Engine, Hex Sanctum and Mirrorworks all hit fliers, and Logan's damage came mostly from ground-only Pyre and Thornheart. Waves with flyers now say so in the wave banner.

## 2026-11-22 — Beta 13.0 The Confluence

A second battlefield, picked on the title screen next to The Hollow Road.
- The Confluence: two roads (North Ford and South Ford) enter on the left and merge into one road before the Verdant Keep. Enemies take turns entering at each ford. 21 pads, with high ground over the north road and a mana spring between the fords.
- Engine: maps are data (`MAPS` in `engine.mjs`). A road is one or more segments; a segment can feed into another where it ends. Each segment has its own stretch of the progress number line, so the old one-road rules carry over. Towers target the enemy with the least road left, whichever lane it is on. Troops and the commander walk through the junction to reach the other lane.
- Saves remember their map, and a save only loads on its own map. Saves from before 13.0 load on The Hollow Road. The save format is unchanged.
- Best Gauntlet stars are kept per map. The Hollow Road keeps its old star keys, so earlier stars still count.
- Bot benchmark (same bot, seeds 1–3): The Confluence plays a little harder than The Hollow Road on Normal (won all three with 1–5 health, against 2 of 3 won on the Hollow Road).

## 2026-11-22 — Beta 13.1 Logan's first upgrade picks

Logan picked three upgrades from the quality list.
- Build and upgrade animations: scaffolding goes up and the tower rises out of the ground inside it, then settles with a bounce. Upgrades flash the old tier and pop in the new one. Sold towers shake, sink into the ground and throw up rubble. Restored runs and map changes show towers as they are, without animating.
- Next-wave preview beside the wave button: each enemy type with its count and flags (Boss, Flying, Armored, Physical immune, Magic resist, Magic immune, Shrouded, Regenerates). It shows between waves and while an early call is open, hides while a pad or spell is selected, and folds up with a tap (remembered). The list ignores taps so it never blocks a pad.
- Star upgrades: best Gauntlet stars on every map and difficulty form a star pool. Eight perks with three ranks each (1, 2 and 3 stars): a mastery per tower color (+8% damage and +10% troop health per rank), War Chest (+30 starting mana), Spellcraft (spells 5% cheaper) and Commander Training (+10% commander health and damage). Refund any time. Perks apply once, at the start of new Gauntlet and Endless runs, are stored in saves and the copied run report, and never apply in the Proving Grounds.

## 2026-11-22 — Beta 13.2 Targeting modes and commander abilities

From Logan's picks in the Kingdom Rush feature thread.
- Targeting modes: towers that aim (Arcanum, Judgment Spire, Pyre Battery, Storm Engine, Hex Sanctum, Thornheart, Mirrorworks) get a target button in their ring menu that cycles First, Last, Strongest and Closest. Ties fall back to First. Troop towers keep their rally button in that slot.
- Commander abilities: a tap power beside the commander portrait (or press Q), usable during waves, with a cooldown sweep. Themes follow each card's Scryfall text (checked 2026-11-22): Krenko Mob Rally, Talrand Drake Squall, Omnath Mana Bloom, Edgar Blood Charge, Light-Paws Emperor's Aura, Meren Grave Return, Teysa Lifelink Vigil, Korvold Royal Feast, Atraxa Proliferate, Ur-Dragon Dragon Tempest. Cooldowns are 40 to 60 seconds.

## 2026-11-22 — Beta 13.3 Onslaught, trials and rubble pads

From Logan's picks in the Kingdom Rush feature thread.
- Onslaught: a title-screen toggle for the Gauntlet. After you start wave 1, each next wave arrives 30 seconds after the last one started, cleared road or not (the clock keeps running between waves). You can still call waves early for the bonus. Auto-sent waves give no early bonus and are marked in the run report.
- Trials: badges for winning the Gauntlet with towers of a single color (Mono-White, Blue, Black, Red, Green; sold towers count) and for winning an Onslaught Gauntlet on each map. A Trials button on the title screen shows them.
- Rubble pads: some prime pads start under old ruins (Hollow Road: the high ground for 120 mana and two central pads for 70; Confluence: the high ground for 120 and two central pads for 80). Select one and tap the pick to clear it. None in the Proving Grounds, and runs saved before 13.3 load without rubble.

## 2026-11-22 — Beta 13.4 Player level and Codex

The last two of Logan's picks from the Kingdom Rush feature thread.
- Player level: every wave cleared outside the Proving Grounds gives 10 + wave XP. Level n to n + 1 takes 60 × n XP, so a full Gauntlet is about three levels early on. One basic tower per color is open from the start (Legion Hall, Arcanum, Necropolis, Pyre Battery, Mana Grove). Level 2 opens Judgment Spire and Storm Engine; 3 Hex Sanctum, Beast Den and The Confluence; 4 Dawn Chapel, Goblin Warcamp and Endless Siege; 5 Arcane Library, Thornheart and Onslaught; 6 Soul Foundry and Mirrorworks. Towers unlocked mid-run can be built right away. Players from before levels keep what they had: a best wave of 25 or any stars means max level, a best wave of 10 or more means at least level 4. Locks never apply in the Proving Grounds.
- Codex: a book of all 15 enemies, 15 towers and 30 spells on the title screen. Entries fill in the first time you meet an enemy, build a tower or draw a spell in a run, with stats, traits and a counter tip for each enemy.

## 2026-11-22 — Beta 13.5 Onslaught and Confluence flier balance

From Logan's Hard + Onslaught win on The Confluence (4 of 20 health, 14 leaks, 11 of them Carrion Wings in waves 20 to 24):
- Onslaught now holds its next wave while 3 waves are still on the road, the same cap as calling early. Before, it stacked up to 6, so waves 20 to 24 (boss wave included) all shared the road. The button reads "Wave N waits: 3 on the road" while held.
- The Confluence route is about 2,280 road units against 2,880 on The Hollow Road, and fliers ignore troop blocks, so they spent about 20% less time under towers. Fliers on The Confluence now have 85% health. Ground enemies are unchanged. The map blurb says so.
- Tests: Onslaught cap, and flier versus ground health across maps.

## 2026-11-22 — Beta 13.6 Phone layout

From Logan's phone screenshots (The Hollow Road, wave 9):
- The next-wave preview starts collapsed on phones and small windows (until you open it; your choice is remembered). On phones it sits under the top bar, on the right in landscape, so it no longer covers the road, the wave button or the HUD. Long lists scroll.
- Phones held upright: the battlefield is drawn about 65% larger and slides sideways, instead of a thin strip between empty bands. The turn-sideways tip is unchanged.
- Ruins pads (and any empty pad) now take taps before the taller tap area of a built tower just below them. Before, on phones, tapping the ruins above a Legion Hall opened the Legion Hall.

## 2026-11-22 — Beta 13.7 Level chip and boss counters

- Level chip in the battle top bar: your level inside a ring that fills toward the next level. Tap it for XP to go and what the next level opens. "+N XP" floats up from it when a wave clears; a level-up shows a big banner with the unlocks and makes the chip glow. The end screen shows XP earned this run, a bar and the next unlock. On narrow upright phones the chip sits under the health pill.
- Bosses immune to one damage type now say what hurts them under the boss bar (Ironclad Colossus: only magic, so Arcanum, Mirrorworks, Hex Sanctum, Storm Engine). Physical towers ignoring it is by design. On landscape phones the boss bar moved into the top row so it no longer covers the first stretch of road (it hid the boss in Logan's screenshot).

## 2026-11-22 — Beta 13.8 Art upgrade

Logan asked for higher-quality art, closer to Kingdom Rush. Art rules taken from research: one warm light from the top-left, soft shadows to the lower right, thick ink outlines so every piece reads at small size, a quiet mid-tone ground, and the road as the brightest large shape.

- Towers, enemies, troops and commanders: ink outline, key light and darker base on every sprite, soft ground shadows, towers about 10% larger, units about 12% larger, a small walk squash (#262).
- Effects: shaped glowing projectiles with trails, impact flashes, hit sparks, death flash and smoke, dust on build, upgrade and boss smash (#263).
- Map: a bright painted meadow (Logan picked it over a darker forest). Sandy road with ruts and edging stones, bevelled stone build pads, clumps of round and pine trees, bushes, rocks and flowers, warm light and a softer vignette. Painted in archamancy/terrain.mjs for every map.

## 2026-11-22 — Beta 13.9 Boss stalls and commander health

From Logan's Hard Hollow Road win (17 health, 2 stars):
- Wave 15's Ironclad Colossus spent about 9 minutes held at the entrance by Beast Den troops that cannot hurt it, out of reach of most magic towers, and the 3-wave cap then held wave 19 back for over 5 minutes. Troops now hold a physical-immune enemy for 6 seconds, then it shoves past for 3, so it walks into the magic towers. Its trait text says so. Phase bosses are unchanged.
- Commanders kept their wave 1 health all run while enemy hits grow with the wave, so Omnath fell 18 times. Commander health now grows each wave (about 4x by wave 25).
- The copied report now lists the wave each tower was built (builtWave). The Storm Engine that showed 0 damage hits normally in tests on that pad, so it was most likely built during the last wave after the road there had cleared.
- The pinned benchmark run now ends with 6 health instead of 9 (its wave 25 boss now leaks), since the troop change shifts that bot run.

## 2026-11-22 — Beta 13.10 Fuller battle stats

Logan asked for the copied battle stats to track everything useful for balancing and fixing. Still one copy-paste (about 17 KB for a full 25-wave run). New fields:
- Towers: builtWave, upgrades (wave of each upgrade), soldWave, shots, idleChecks (ready to fire with nothing it can hit in range), immuneHits and resisted damage.
- stats: immuneHits, immuneDamage, resistedDamage.
- leakLog: wave, enemy, tick, health left and whether it was slowed.
- bossLog: each boss with spawn and end tick, seconds alive, killed or leaked, health left, stallTicks and stuckAt (road position where it sat still).
- commanderDeaths: wave, tick, what killed it, where, and its max health.
- castLog: card, wave, tick, cost, mana and enemy count at cast, total damage before the cast (so the next entries show its value).
- waveTop: top three towers by damage for each finished wave.
- client: screen size, pixel ratio, orientation, touch, browser, real seconds at each game speed, paused and in menus, session length, and any page errors.

## 2026-11-22 — Beta 13.11 Readable battlefield

Logan: the battlefield was covered by text on a landscape phone (boss name, bar and a two-line hint over the top road, a toast over the towers, the spell hand over the bottom-right pads). Kingdom Rush keeps play readable by keeping status in the screen corners, showing only icons and numbers during play, keeping boss bars compact, and showing details only when you tap.
- Boss counters are now a short tag ("Magic only" or "Physical only"); tap it for the full list of towers that hurt the boss.
- Wide landscape phones (21:10 and wider, the usual case): everything moves into the dark side margins. Left: health, mana, wave and level stacked, then the boss bar, then messages, then the commander buttons at the bottom. Right: sound, pause, speed and menu in a 2 by 2 grid, the next-wave pill, and the spell hand as a two-column stack (card art and cost; tap for details). Nothing sits over the road or the pads.
- Desktop: messages sit below the boss tag instead of on it.

## 2026-11-22 — Beta 13.12 Boss leaks

Logan's Hard Hollow Road run (2 stars, 14 health): the Ironclad Colossus leaked at 40% health and the Spellbane Hierophant at 65%. Physical splash towers dealt most of the run's damage, but 324k damage hit immune targets, so a physical-heavy defence had no way to finish a magic-only boss once it was hurt.
- Bosses with an immunity (Colossus, Hierophant, Tyrant) crack below 40% health. Every immunity drops to 50% resistance, so the rest of the defence can finish them. A notch on the boss bar marks the point; the tag changes to "Cracked" with a toast.
- A leaking boss costs 3 health above two-thirds health, 2 above a third, and 1 below that (was always 3).
- Colossus health 2200 to 1900, Hierophant 2400 to 2050.
- Battle stats: bossCracks, and crackedTick on each boss log entry.
- Benchmark run: 6 to 9 health.

## 2026-11-22 — Beta 13.13 Season groundwork

Logan chose "More content first": autumn and winter versions of Hollow Road and Confluence, then a third map. This release lays the groundwork; the art thread builds the seasonal looks in terrain.mjs.
- Runs carry a season (summer, autumn or winter), chosen before the first wave, kept in saves and in battle stats. The renderer reads `game.map.season`.
- Title screen season picker, remembered in the profile. It stays hidden until a season beyond summer has art (`SEASON_LOOKS` in main.mjs).

## 2026-11-22 — Beta 13.14 Autumn and winter

The season picker is on: Summer, Autumn or Winter for The Hollow Road and The Confluence. Art: golden grass and falling leaves in autumn; snow, snowy trees and a frozen creek in winter (terrain.mjs, art thread). Seasons are cosmetic for now and share stars with the summer map.

## 2026-11-22 — Beta 13.15 Frostfen Crossing (data, hidden)

Third map, built for winter. A serpentine road whose middle leg crosses a frozen lake. Ground enemies move at 60% speed on the ice (`ICE_SLOW`, `map.ice` rects); fliers ignore it and have 115% health here. Winter only (`map.seasons`), opens at level 6, 21 pads, three ruins. Benchmark bot (3 seeds, Normal): wins with 7–12 health, between The Hollow Road (9–16) and The Confluence (0–6).
The map stays off the title screen (`MAP_LOOKS` in main.mjs) until the art thread paints its frozen lake.

## 2026-11-22 — Beta 13.16 Frostfen Crossing opens

Frostfen Crossing is on the title screen (level 6), with its frozen lake and packed-snow causeway painted by the art thread.

## 2026-11-22 — Beta 13.17 Picks up new versions

Logan didn't see Frostfen Crossing after 13.16 shipped. The map list is correct (all three maps show, locked ones with "Opens at level N"), so the page was an older build still open. Now the game checks for a newer version when the tab comes back into view and every 5 minutes: on the title screen it reloads at once; mid-run it says so and reloads when you next return to the title (the run is saved first).

## 2026-11-22 — Beta 13.18 Hits land on impact

Logan: enemies took damage well before the projectile reached them. Tower damage was applied the tick a tower fired; the projectile was only drawn afterwards.
- Every damaging tower shot is now a record in `state.inFlight` that lands `FLIGHT` ticks later (5; chain lightning 3), the same time the projectile is drawn for. Damage, slows, roots, curses, poison, burn, splash, chain hops and extra/reflected shots all apply on landing, so hit flashes and damage numbers line up.
- Splash, and hex or root spreads, still burst where the target was if it died meanwhile; single-target shots at a dead enemy fizzle. Shots from a sold tower are dropped.
- Arcanum, Judgment, Mirror and Hex towers skip an enemy that shots already in flight will kill, so several towers no longer pour shots into a dying enemy.
- In-flight shots are plain data: saves, restores and replays stay deterministic. Benchmark run: 9 to 10 health (less overkill).

## 2026-11-22 — Beta 13.19 Frostfen and death-burst balance

Logan's first Frostfen run (Hard, winter, 3 stars, 18 health, 2 flier leaks). One Goblin Warcamp (Goblin King's Warband with Funeral, Twins, Blade and Forge) dealt 998k of 1.94M damage, 714k of it from death bursts, about eight times the damage per mana of any other tower.
- Death bursts (Funeral enchantment, Powderkeg Legion): base 45 + 8 per tier → 30 + 6 per tier, and late-wave scaling `late(.6)` → `late(.5)`. Roughly half the damage by wave 25.
- A tower's death bursts fire at most once every 0.6 s (`DEATH_BURST_GAP`), so a horde dying together can't chain-detonate a wave. Resonance and Teysa still double each burst.
- Frostfen ice: ground enemies move at 70% speed on the lake (was 60%).

## 2026-11-22 — Beta 13.20 Summoner combo balance

Logan's Normal Hollow Road run (3 stars, 19 health): a Necropolis (Lich Citadel with Twins, Funeral and Blade) dealt 593k of 1.45M damage, half of it from death bursts — the same Twins + Funeral + Blade stack that carried the goblin run, on a different tower. The 13.19 burst limit applied to every tower, but Twins doubled the troops and so the deaths.
- Twins: a tower with Anointed Procession fields twice the troops, each at 70% health and damage (`TWIN_SCALE`), and its death bursts deal 70% damage.
- Blade troop damage bonus 1.6× → 1.4×.
- Funeral death burst 30 + 6 per tier → 24 + 5 per tier; burst limit once per 0.6 s → once per second per tower.
- Sandbox test of the full stack at wave 20: Necropolis −26% total damage, Goblin Warcamp −24%. Builds without these cards are unchanged.

## 2026-11-22 — v0.1.0-beta.13.21 commanders fall back when hurt

- Owner request: a low-health commander steps back behind the units around it, and stands and fights when there are none.
- Below 35% health with a ground enemy within 60, the commander looks for friendly ground troops within 140 (its own tokens count at its chosen spot). If any exist it moves 30 past the rearmost of them, toward the keep, while its tokens hold the original spot.
- While fallen back and out of melee it heals 0.5% of max health per tick. It returns to its spot at 70% health, when no enemies are near that spot, on respawn, or when the player moves it.
- No troops nearby: no retreat, it keeps fighting. New stat `commanderRetreats` and event `commanderRetreat`.
- Test: `hold.test.mjs` covers both cases. 95 ARCHEMANCY tests and 267 Lab tests pass.

## 2026-11-23 — v0.1.0-beta.13.22 troops run out from their towers, spare-mana hint

- Owner request: troops now appear at their tower, step onto the nearest point of the road (0.4 s) and run to the rally. They don't fight until they are out.
- Run report (Hard + Onslaught, Confluence, lost wave 15 with 4,441 mana unspent; 8 of 9 wave-4 Carrion Wings leaked): wave 4 now sends 7 wings instead of 9.
- Built towers whose next upgrade you can afford show a bobbing gold ▲, and a status hint appears after a wave when you have 500+ spare mana and an affordable upgrade. Not in sandbox.
- The save/resume test's scripted player stops calling waves early once it reaches its target wave, so tiny balance changes no longer push it into endless overlapping waves.
- Benchmark fortress health 10 → 11. 113 ARCHEMANCY tests pass.

## 2026-11-23 — v0.1.0-beta.13.23 enemies are real Magic cards

- Owner request: every enemy and boss is a real MTG creature that fits what it does. Names, type lines and power/toughness checked on Scryfall (2026-11-23).
- Raider → Goblin Raider, Runner → Monastery Swiftspear, Armored → Indomitable Ancients (2/10), Wing → Carrion Crow, Mage → Prodigal Sorcerer, Regen → Mossbridge Troll, Titan → Primeval Titan, Stalker → Invisible Stalker, Warden → Kappa Cannoneer (ward), Golem → Darksteel Juggernaut (indestructible).
- Bosses: Grimgut → Lovisa Coldeyes (gives warriors haste), Matron → Oona, Queen of the Fae (makes Faerie Rogues), Colossus → Darksteel Colossus, Hierophant → Iona, Shield of Emeria (shuts off spells), Tyrant → Emrakul, the Aeons Torn.
- Internal keys, stats, wave mixes and abilities unchanged; a seed-1 31-wave bot run matches main exactly apart from the name strings. `role`, `card` and `short` are non-enumerable so they stay out of saved enemy state.
- Codex shows the card's Scryfall art, type line and artist; boss bar shows a small art portrait; boss alerts use short names (Lovisa, Oona, Iona, Emrakul). Map sprites unchanged.
- Test: `enemy-cards.test.mjs`.

## 2026-11-23 — v0.1.0-beta.13.24 Thornheart and troop balance, Oona clarity

From Logan's Hard + Onslaught Confluence run (three Thornhearts did ~790k of 1.78M damage; Grand Battalion 4.8k) and "how am I supposed to beat the second boss":
- Grasping Forest / Elder Wildwood spread now hits at most 8 enemies; spread targets take 50% damage and get one poison stack refreshed (only the main target stacks). Poison was ~78% of its damage. Sandbox at wave 20: Grasping T3 290k → 111k (Pyre Inferno 243k, Venom Thicket 45k unchanged). Thornheart hits still land on arrival through `land()` (13.18 sync intact).
- Tier 4 troop towers: troops get ×1.6 health and damage (`TROOP_T4`). Grand Battalion T4 sandbox 83k → 130k.
- Oona (wave 10 boss) is revealed for 3 s each time she births Stalkers (`BROOD_REVEAL`). The boss bar shows "ⓘ Hidden" while she is shrouded, and a held notice explains how to reveal her when she arrives.
- Benchmark fortress health 11 → 13. Seeded map bot wins all 9 runs.

## 2026-11-23 — v0.1.0-beta.13.25 Pyre trimmed, troops scale better late

From Logan's 13.24 Hard + Onslaught Confluence run (two Inferno Cannons ~31% of all damage; Grand Battalion T4 0.8%):
- Tower burns deal 9 × late scaling per half second (was 12); spell burns (Flame) unchanged. Inferno Cannon extra burn 25 → 15 ticks. Pyre splash hits the main target in full and others for 75%.
- Troop damage scales with late(.75) instead of late(.6), so troops keep up with late enemy health (+67% at wave 25). Troop health unchanged.
- Sandbox wave 20: Inferno T3 243k → 191k; Grand Battalion T4 130k → 189k; Necropolis T3 53k → 79k; Goblin T3 65k → 101k.
- Benchmark fortress health 13 → 10. Seeded map bot still wins all 9 runs.

## 2026-11-23 — v0.1.0-beta.13.26 Grand Battalion buff

Logan's 13.25 run was a flawless 3-star Hard Onslaught win, but Legion Hall Grand Battalion (branch B) did 1.5k damage for 2,242 mana while Royal Paladins did 22k. Grand Battalion now also gives +30% troop damage and +25% troop health (×1.6 at tier 4) on top of extra soldiers and faster reinforcement. Sandbox wave 20: T4 189k → 269k. Elder Wildwood left as is (~17% of damage per tower, under the 30% guideline).

## 2026-11-23 — v0.1.0-beta.13.27 Combat feedback

Logan picked "combat feedback" from the idea list. Cosmetic only; the simulation, seeded runs and copied stats are unchanged.
- Damage numbers on every enemy (hits inside 300 ms add up into one number so crowds stay readable; bosses get larger numbers).
- Big hits (a fifth of a normal enemy's health, or 5% of a boss) pop a larger orange number with "!", a flash and a small screen shake (at most one every 0.65 s).
- Screen shake is off when the device asks for reduced motion.
- Every barracks now has its own strike sound (Legion steel, Necropolis bone, Goblin squeals, Beast snarls), plus commander strikes, commander tokens and Dawn Chapel heals. Each attacking tower already had its own shot sound.

## 2026-11-23 — v0.1.0-beta.13.28 Greyhorn Pass (fourth map)

- New map `pass`, Greyhorn Pass: one road that runs through a tunnel under a mountain. Ground enemies inside the tunnel (map.tunnel rects) can't be seen, targeted, splashed, chained, blocked by troops or hit by the commander; damage over time keeps ticking. Fliers cross over the peak and stay targetable. Troop rally points and commander moves into the tunnel are refused.
- 20 pads, rubble on 3, fliers at 90% health (shorter road, like the Confluence). All three seasons. Opens at player level 6 with Frostfen.
- terrain.mjs paints a craggy massif over the tunnel with a stone portal and torch at each end (snow-capped, autumn and winter palettes).
- Crude seeded bot (same placement rule on every map): Hollow wave 17–18, Confluence 17, Frostfen 16, Greyhorn 15. A little harder than the others, as a later map should be.

## 2026-11-23 — v0.1.0-beta.13.29 Voices and fuller music

Logan picked tower voice lines and fuller music. Still no audio files: everything is made in the browser.
- Voice barks: towers and commanders speak short made-up "mumble" lines (no real words), built from a buzzy voice through moving vowel filters. Each tower school has its own voice (white bright, blue airy, black low and raspy, red gruff and quick, green deep and slow); towers sound deeper as they rank up. Each commander has a voice of their own (Krenko squeaky, Korvold and the Ur-Dragon growling, Atraxa choral).
- Lines: tower picked (a question), built, upgraded, and an occasional battle shout (at most every 7 seconds); commander picked, moved, and ability. One bark at a time, panned to where it happened, and the music dips under it.
- New "Voices: on/off" toggle in the menu next to Music (saved per browser). The main sound toggle mutes voices too.
- Fuller music: every theme gains a harmony line under the melody, plus a string counter-line or low cellos.

## 2026-11-23 — v0.1.0-beta.13.30 three new commanders, new unlock paths

Owner request: more popular commanders with a pick-a-starter, unlock-more progression. Starters stay Krenko, Talrand and Omnath. Card names, mana costs and rules text checked against Scryfall (2026-11-23).
- **Toxrill, the Corrosive** (mono-black, Slime counters). Every 10 s every enemy gets a slime counter (up to 5): each one takes 10% off its attack and 3% of its full health. Slimed enemies that die leave a Slug token (up to 8). Tap: Slime Tide, two counters on every enemy near him. Unlock: win a Gauntlet on Hard (earlier Hard wins count).
- **Torbran, Thane of Red Fell** (mono-red, Red damage). Red towers and red troops deal +4 per hit, scaled by late waves. Tap: Red Fell Fury, hits nearby enemies for twice his attack and triples the red bonus for 10 s. Unlock: win any 25-wave Gauntlet.
- **Urza, Lord High Artificer** (mono-blue, Artifacts). Brings a Construct token that grows with every tower you control and comes back 20 s after it falls; each wave your towers tap for 4 mana each (up to 60). Tap: draw a card and the next spell costs no mana. Unlock: reach player level 3.
- New unlock rule kinds in progress.mjs: `level`, `win`, `hard`. recordRun now takes `difficulty`.
- Seeded benchmark build with each commander, seeds 1–4, fortress health after wave 30: Toxrill 15, Torbran 15, Urza 13 (field: Krenko 10, Talrand 17, Atraxa 20, Ur-Dragon 17). None dominates.

## 2026-11-23 — v0.1.0-beta.13.32 Enemy animations and guided first battle

Logan picked these from the idea list. Visual and UI only; the simulation, seeded runs and copied stats are unchanged.
- Enemy walk cycles: ground enemies bounce and rock in step with their speed, heavy ones (speed 7 or less) stomp and squash on each footfall, fliers flap. Enemies held up by troops breathe in place.
- Death animations: a killed enemy flashes, tips over, sinks and fades over half a second (fliers spin and drop) instead of vanishing. Leaked enemies don't leave a body.
- Guided first battle: the first Gauntlet run walks through seven real steps (build, send a wave, move the commander, use its power, cast a spell, upgrade, call a wave early) with a "Tutorial n of 7" label. A step that can't happen yet is passed over and comes back. It ends when all seven are done or at wave 6. "Skip tutorial" any time; "Replay tutorial" in the menu starts a fresh Gauntlet with it on.
## 2026-11-23 — v0.1.0-beta.13.33 Campaign world map (stage A)

- Title screen gains a painted world map above the battlefield cards: five regions on a trail (Verdant Lowlands = Hollow Road, The Riverlands = Confluence, Frostfen Marches, Greyhorn Mountains = Greyhorn Pass, The Ember Wastes = coming soon). Each stop shows its best stars; tapping one picks that battlefield.
- progress.REGIONS / mapOpen / mapStars: a region opens at its map's player level as before, or as soon as the region before it has been won (any stars, any difficulty). Locked cards say both ways in.
- Cosmetic module archamancy/worldmap.mjs (paintWorld, NODES). No engine or save changes.

## 2026-11-23 — v0.1.0-beta.13.34 commanders batch 2: Heliod, Wilhelt, Kaalia

Card names, mana costs and rules text checked against Scryfall (2026-11-23).
- **Heliod, Sun-Crowned** (mono-white, Lifegain). Every 10 s troops heal 25%; when anyone healed, the three strongest troops get a +1/+1 counter (up to 5 each) and Heliod gains +3 attack. Indestructible: respawns in half the time. Tap: Sun's Blessing, a counter on Heliod and every troop plus 10 s of lifelink. Unlock: 6 Gauntlet stars in total.
- **Wilhelt, the Rotcleaver** (blue-black, Zombies). Each tower troop that dies makes a 2/2 decayed Zombie that crumbles after 10 s (up to 10); every 10 s he sacrifices a Zombie to draw a card. Tap: Rotcleave, three Zombies. Unlock: win a Gauntlet on two different battlefields.
- **Kaalia of the Vast** (red-white-black). Every 12 s while she fights, puts an Angel, Demon or Dragon onto the field (one of each at most). Tap: Call of the Vast, all three at once. Unlock: reach player level 6.
- New unlock rule kinds: `stars`, `maps`. Troop tokens can carry `expires` (decayed) and `counters`.
- Seeded benchmark, fortress health after wave 30 (avg of seeds 1–4): Heliod 12, Wilhelt 11, Kaalia 15 (field 10–20).
## 2026-11-23 — v0.1.0-beta.13.35 Emberfall Caldera (campaign region 5)

- New map `caldera`, Emberfall Caldera, for the Ember Wastes region: the road spirals into a volcano to a keep at the centre. Three lava vents (map.vents [x,y,radius]) erupt every 15 s of a wave (VENT_EVERY 150 ticks), taking 12% max health from ground enemies (bosses 4%, armor ignored) and 30% from ground troops in range. Fliers are unharmed. Damage counts as hazardDamage in stats.
- Ash palette (map.palette "ember"): lava instead of water, charred trees, rising embers. Vents glow and show their blast ring for the last 2.5 s before each eruption. One season only.
- The world map's fifth stop now opens it (win Greyhorn Pass, or level 6). Crude bot: Hollow 17–18, Greyhorn 15, Caldera 15–16.

## 2026-11-23 — v0.1.0-beta.13.36 Enemies without medallions

- Logan: "The circles around the enemies gotta go." On the map, enemies now show their card's art crop bare (a card-shaped crop with the usual ink outline), with no round medallion, colored rim, stone stand or wing flaps. Bosses keep a small gold crown on top. Walk, attack and death animations are unchanged; the drawn creature still shows until the art loads.

## 2026-11-23 — v0.1.0-beta.13.37 Mana Groves pay all wave

Owner report: "Mana Groves stop producing mana at some point." Cause: each Grove has a per-wave harvest limit (22/65/165/400 by tier), and it paid at full speed until that was reached, which took about 15 to 25 seconds. Waves usually last much longer, so Groves went quiet for most of every wave.
- Groves now pace their per-wave harvest across the wave: each payout aims to spread what is left over the time the slowest enemy still needs to walk out (stretching on its own while the road is held). Mana Nexus and Omnath still harvest faster, so they front-load the same amount.
- Anything still unpaid when the road clears is paid then, so a Grove that stood all wave earns exactly one budget per wave as before (no balance change). A Grove built mid-wave keeps the old rule, so a last-second build cannot claim a full harvest.
- The limit is now visible: a harvest bar under each Grove during a wave (turns gold when the wave's harvest is done), and the Grove's panel explains the per-wave amount.

## 2026-11-23 — v0.1.0-beta.13.38 Hard Gauntlet playtest tuning

Based on Logan's 25-wave Hard, autumn Hollow Road, 3-star flawless run (1,456 kills, 20/20 health):
- **Defensive contribution tracking:** Count enemy-ticks actually stopped by units instead of inferring utility from damage. Attribute each blocked enemy-tick to exactly one troop tower, commander token army or commander; distinguish bosses. Display enemy-seconds in selected tower details and battle contributions, and export per-tower blockedSeconds/bossBlockedSeconds plus raw counters. Existing saves receive default counters; determinism is preserved.
- **Boss readability, no balance change:** The existing physical-immune boss shove (after 6 seconds held, 3 seconds unblocked) now telegraphs with an on-map warning and boss-bar hint at 4 seconds. Ordinary Titans and non-immune named bosses retain their existing movement. A proposed all-boss 12-second forced push was tested but rejected: it changed the deterministic Gauntlet benchmark from 10 to 5 fortress health. The original movement rules remain in place.
- **Targeted Tier IV distinction:** Judgment Spire's Crown of Arrows now attacks two additional targets per shot at Tier IV (three arrows total), rather than only one additional target at Tier III. Its secondary strikes retain the existing per-target damage factor. All other specializations retain their current values pending comparable placement and targeting tests.
- **Immunity and efficiency clarity:** Selected tower panels show immunity-blocked hits and Tier IV attacks/idle checks; detailed contributions show immune hits, resisted damage, shot counts and time held. Battle statistics now expose aggregated immunity and enemy-delay counters.
- **Regression tests:** New tests for blocker attribution, save/restore, the existing immune-boss shove warning and movement, Crown's third projectile, rules version and UI data. Existing seeded campaign/endless and Game Lab regression checks remain required prior to merge. The engine changes preserve the 13.37 Mana Grove payout update.

## 2026-11-23 — v0.1.0-beta.13.39 every friendly death fires death triggers

Logan: "For death triggers tower, ensure that all friendly troops and commander deaths trigger it."
- Audit before: a Necropolis death blast (Lich Citadel branch or Blood Artist) only fired when that same tower's own troops died. Commander tokens (Krenko goblins, Wilhelt zombies, Kaalia's angels, etc.) and the commander's own death fired nothing at all, and also never fed a nearby Soul Foundry.
- Now one shared `deathTriggers()` runs on every friendly death: any troop tower's troops, spell-made troops, commander tokens, and the commander. Every death-trigger tower blasts at the spot of the death, anywhere on the map (like Blood Artist), still limited to one blast per tower every DEATH_BURST_GAP ticks. Soul Foundry still needs the death to be in its range. Teysa still doubles, Resonance doubles the tower that holds it.
- Commander death handling merged into `commanderFall()` (boss smash and normal attacks shared the same copy).
- Tests: archamancy/tests/death-triggers.test.mjs.

## 2026-11-23 — v0.1.0-beta.13.40 Campaign deckbuilding: card pool, Shop, Deck and drafts

Logan asked for "Balatro deck building meets MTG": a deck you build over the campaign instead of the big spell list. 
- Balatro's pool (1.0): 150 Jokers (61 common, 64 uncommon, 20 rare, 5 legendary), 22 Tarot, 12 Planet, 18 Spectral, 32 Vouchers = 234. Shares: Jokers 64%, Vouchers 14%, Tarot 9%, Spectral 8%, Planet 5%. Joker effect mix: +Mult 22%, xMult 23%, +Chips 13%, Economy 13%, Retrigger 4%, Utility 24%.
- archamancy/pool.mjs maps that onto 76 real Magic cards in the same proportions: 48 Relics (Jokers: 6 flat damage, 11 percent damage, 11 multipliers, 6 economy, 2 double-up, 12 utility), 10 Boons (Vouchers), 7 Rituals (Tarot: tutors, Giant Growth upgrades, Path to Exile removes), 6 Forbidden (Spectral), 5 basic Lands (Planets: level up a color). The 30 existing spells are the playing cards; the campaign deck is a singleton set of them.
- Engine `kit` command (Gauntlet, before wave 1): deck, relics, boons, land levels and spell upgrades. Relic hooks live in one place (`kitDamage` inside `hurt`) plus wave start, deaths, kills, casts and summons. Small decks reshuffle the graveyard into the library when it runs dry. Runs without a kit are unchanged.
- archamancy/campaign.mjs: starting deck of 8, deck cap 15, 5 relic slots, Treasure payouts, Balatro-weighted shop (relic 20, ritual 4, land 4, forbidden 1, plus one spell and one boon), rerolls, drafts, upgrades and exiles.
- New CI check `.github/workflows/archemancy-cards.yml` runs archamancy/tools/verify-cards.mjs against Scryfall for every pool card and spell: exact name, color identity, type line and a phrase of rules text.
- World map: a Treasure counter with Deck and Shop buttons under the region map. Deck shows spells (upgrade twice for 4 then 6 Treasure: +25% damage and -15% cost per level; exile for 3, minimum 5 spells), relics (sell for half), lands and boons. Shop shows the stock rolled after the last battle, with rerolls (2 Treasure, +1 each). Rituals that need a spell open a picker.
- Every Gauntlet battle (not the Daily) plays the campaign deck. At the end it pays Treasure once (shown on the end screen, whose menu button now says World map) and, if 5+ waves were cleared, opens a draft of 3 spells; a pending draft also shows a "Pick a spell" button on the world map. The 30-card spellbook editor stays for Endless and the Proving Grounds.
- Profile gains `camp` (sanitized by campaign.mjs against the live spell list).

## 2026-11-23 — v0.1.0-beta.13.43 Green counterplay and placement warnings

Owner request after a Normal Onslaught mono-Green Greyhorn Pass loss at wave 23 (23 leaks: ten flying Crows, twelve physically immune Juggernauts and one Darksteel Colossus):
- **Beast Pack Reach (Tier III/A and later):** Beasts from that specialization may engage, attack and block flying enemies. Existing live beasts acquire Reach immediately on specialization; new, revived and saved troops retain it. Other Beast Den branches stay ground-only; troop damage is still physical.
- **Venom Thicket armor-piercing poison (Tier III/B and later):** Thornheart now selects physically immune ground enemies on this branch. Its initial physical strike still does zero to 100% armor, but its existing poison stacks deal gradual piercing damage. Grasping Forest remains physical and ground-only; this does not create an anti-air Thornheart.
- **Placement and counterplay visibility:** Prebuild previews, tower details, and the branch picker disclose Reach, physical-immune interactions, and the danger of mountain-tunnel or minimal exposed-road coverage. Non-Green tower anti-air hints remain intact.
- Six focused regression tests cover flying engagement, branch exclusion, armored poison, direct immunity, save/replay, and visibility. Other colors, existing boss movement, ranked rules, economy, map layouts and the main DeepCutsEDH site are untouched.
- Release gate: full Game Lab Node suite, required GitHub checks and Cloudflare Pages deployment status. This patch does not by itself prove all five mono-color campaign builds are balanced. Branches for other beta features may require version reconciliation when merged.

## 2026-11-23 — Deck view follow-up (after 13.40)

- World map Deck view draws all relic slots; empty ones show as dashed sockets, like Balatro's Joker row.
- In battle, tap the "Library · Graveyard" line to see your hand, library (alphabetical, so draw order stays hidden), graveyard, and the relics, boons and land levels this run carries. Works in every mode; campaign runs also list the kit.
- Verified with Playwright renders of both dialogs; `node --test archamancy/tests/*.test.mjs` 147/147.

## 2026-11-23 — v0.1.0-beta.13.41 Campaign deckbuilding: every Relic, Boon, Ritual and Forbidden card tested and balanced

Follow-up to 13.40. Every card in the pool now has its own effect test, and a bot simulator checks balance.
- New tests: archamancy/tests/relics.test.mjs (one test per relic, each checks the effect and that conditional ones do nothing when their condition is off) and boons-rituals.test.mjs (each boon, tutors by type, Gamble, Giant Growth, Path to Exile, the four one-shot Forbidden cards, land leveling). Shared scenarios in tests/relic-fx-helpers.mjs.
- New tool archamancy/tools/relic-balance.mjs: plays the benchmark build on Hard (with spells cast from the starter deck), then Endless until it falls, once per relic, boon and 3-land stack. Baseline reaches wave 29.
- Fixes found by the tests: flat tower bonuses were multiplied by the late-game enemy curve although tower damage only grows by tier, so Sword of Fire and Ice was worth +5.7 waves (now scaled by tier, +4 per hit at tier 1, about +0.3 waves). Troop flat bonuses use the troop curve. Small percent bonuses on low-damage troops rounded away to nothing (Cathars' Crusade did 0); a kit bonus now always adds at least 1. Thousand-Year Storm was merged as a multiplier (two copies shrank it). Sylvan Library's second card was cut by the 5-card hand limit; it is now +1 hand size and +1 opening card.
- Balance: Death's Shadow x1.6 -> x1.35 and rare (+3 waves as uncommon). Acidic Slime x1.35 -> x1.25 (common was +1.7 waves). Economy relics (Sol Ring, Arcane Signet, Smothering Tithe, Revel in Riches, Pitiless Plunderer) now grow with the wave on the troop-health curve, caps too, so they stay worth a slot late.
- Shop: Spark Double no longer appears once you have used one, and Prismatic Omen can't be bought with every color at level 5.
- Guard test: no single relic carries the bot more than 4 waves further.
- Also in 13.41 (carried over from draft PR #316, owner-requested): Dawn Chapel sustain. Base healing 12 -> 16, radius 170 -> 190, tier I ward 4 -> 6, and each pulse heals a living, wounded commander in range for half the troop heal (no ward, no revive). Healing stats count real restored HP. Tests: archamancy/tests/chapel-sustain.test.mjs.
## 2026-11-23 — v0.1.0-beta.13.42 A final boss for every region (campaign stage C)

Each campaign region now ends at wave 25 in its own Magic boss; the Verdant Lowlands keep Emrakul. Waves 1–24 are unchanged; wave 25 on each map (in any mode) swaps Emrakul for that region's boss with the same escort.
- Riverlands (The Confluence): Lorthos, the Tidemaker. Marks the four nearest towers, then silences them.
- Frostfen Marches: Isu the Abominable. After a 2 s warning ring, freezes nearby troops and your commander for 3 s (they can't fight or hold enemies).
- Greyhorn Mountains (Greyhorn Pass): Kazuul, Tyrant of the Cliffs. Brings two Indomitable Ancients every 8 s (up to 8).
- Ember Wastes (Emberfall Caldera): Inferno Titan. After a 2 s warning ring, scorches the three nearest troops for a third of their health (or your commander, who can't be killed by it).
- Each gets a drawn card-based model, boss bar and codex entry, and its own notices. The Scryfall card check now also covers every enemy and boss (name, type line, power/toughness).
- Tests: wave-25 boss per map, Isu's freeze and thaw, Inferno Titan's scorch.

## 2026-11-23 — v0.1.0-beta.13.45 air and ground tower targeting

- Air-capable attacking towers (Arcanum, Judgment Spire, Storm, Hex and Mirror) gain a separate tower-ring selector: Both (default), Flying only, Ground only. It does not change First / Last / Strongest / Closest targeting and remains independent per tower.
- Ground-only Pyre and Thornheart cannot target flying enemies and do not offer this selector. Troop, farm, heal and utility towers keep their existing behavior.
- Primary targets and chain/extra secondary shots respect the flight preference. If a tower is set to Flying only with no flyer in reach, it deliberately holds fire rather than hitting a ground enemy.
- The selected mode is stored on the tower, included in playtest reports, and resumes across save/restore. Old saves missing the optional field act as Both; save format remains 1. Version bumped for deterministic rules/replay distinction.
- Tests: archamancy/tests/flight-targeting.test.mjs; regression checks include targeting, immutability of existing modes, in-flight save continuation, and defense against unsupported towers/modes. Game Lab only; no main Arcade changes.

## 2026-11-23 — v0.1.0-beta.13.46 first-flyers warning

Owner feedback from a Normal Hollow Road first-campaign run: seven wave-4 Carrion Crows escaped at full health before anti-air towers were constructed, even though Arcanum is already available at level one.
- The next-wave forecast now explicitly warns ahead of the first flying wave (wave 4), even when its enemy list is collapsed; no new modal or interruption.
- Advice is tailored to current tower build, airborne targeting setting (Both/Flying/Ground), unlocked alternatives, and Beast Pack Reach at Tier III. It avoids claiming that all anti-air is progression-locked, and avoids suggesting locked towers.
- Preview also remains available before wave 4 when an Onslaught/early-call cap makes the wave button temporarily unavailable. Warning disappears after the wave starts.
- Focused deterministic unit and UI-contract tests cover wave scope, level-one Arcanum, configured targeting, Reach, locked alternatives and collapsed preview.
- Information-only change: no tower damage, unlocks, difficulty, wave schedule, saves, ranking or main DeepCutsEDH production site changes.

## 2026-11-23 — v0.1.0-beta.13.47 landscape play and clearer tower previews

- A full-screen green rotation prompt replaces the old portrait battlefield. Rotation pauses combat and music, saves an active run, and brings back any open dialog in landscape. A manual pause stays in effect.
- Previewing an attacking tower draws its firing range before purchase, including the high-ground bonus. Tower descriptions stay in view and tutorial tips avoid covering their controls.
- A run without a commander skips the empty card-art lookup. Battle rules and save format stay the same.

## 2026-11-23 — v0.1.0-beta.13.48 boss overlap preparation

Beta 13.47 Confluence Normal playtest finished 25/25, 6/20 fortress health, 12 leaks, with Grimgut (41% HP), the Hierophant (50%), and Lorthos (11%) escaping. The player manually started wave 5 immediately after wave 4, wave 20 immediately after wave 19, and wave 25 immediately after wave 24; multiple unfinished waves overlapped.
- The existing next-wave forecast displays a **nonblocking boss overlap advisory** when a major boss is next and earlier waves remain in progress. It identifies the boss and exact unfinished-wave count. It stays present even if the enemy list is collapsed or early calling is momentarily capped, and is included in the wave-call button's accessible name and title.
- Onslaught mode is worded appropriately for automatic waves (prepare defenses), rather than telling players to stop an automatic call.
- No change to early-call availability, bonus mana, enemy strength, boss behavior, unlocks, save format, ranking or deployment scope. Existing first-flyer tutorial behavior stays intact.
- Tests: `archamancy/tests/wave-guidance.test.mjs` covers boss wave 5/20/25 identification, concurrent-wave count, Onslaught/manual differences, hiding the hint outside eligible encounters, and UI visibility.

## 2026-11-23 — v0.1.0-beta.13.49 Balatro-style booster packs

Logan asked for the Shop's booster packs to feel artistic and fun to open, like Balatro's.
- **Pack art** (new `archamancy/packfx.mjs`): every pack kind has its own foil wrapper with crimped edges, a sunburst pattern, a holo tint, a moving foil sheen and an original emblem (bolt for Spell, moon for Ritual, mountains for Land, gem for Relic, eye for Forbidden). Shop tiles show the pack floating; sold packs go grey.
- **Opening show**: the pack drops in and can be tilted with the mouse; tap it (or wait 1.5 s) and it shakes harder and harder, the top tears off with a flash and a spark burst, the cards fly out face down, then flip one by one with a rising harp note per card. Tapping again skips to the finished reveal.
- **Rarity flair** using MTG rarity colors: uncommon (silver glint), rare (gold glow, sweeping shine, sparks, harp arpeggio and choir) and mythic (orange-red glow, pop and quake, brass fanfare). Relics use their own rarity, Forbidden cards are mythic, spells tier by mana cost (65+ rare, 45+ uncommon); rituals and lands are common.
- **Pick**: the chosen card lifts and flies up while the others fall away, then you return to the Shop. Skip appears once the reveal finishes.
- New sounds in `sfx.mjs`: packShake, packTear, cardDeal, cardFlip, revealUncommon, revealRare, revealMythic, packPick.
- Performance: only transforms and opacity animate; sparks are a fixed set of spans. Reduced-motion players see the cards face up straight away. Reloading with a pack open shows it already revealed; card art arriving mid-show repaints in place without restarting it.
- No change to pack prices, contents, weights, save format or battle rules. Tests: `archamancy/tests/packfx.test.mjs`.

## 2026-11-24 — v0.1.0-beta.13.50 Deckbuilding rebalance: the deck drives the Gauntlet

Logan's Beta 13.49 run (easy, Hollow, Edgar Markov, 25/25, 0 leaks) showed towers doing ~93% of damage, spells ~3% from only 33 casts, no relics, boons or lands, and 819 mana unspent. The real bottleneck: a campaign deck battle drew just one spell per wave, so even an 8-spell deck could cast about 30 times all battle. Changes apply only to campaign deck (kit) battles; Endless, Daily and the Proving Grounds are unchanged.
- **Spells flow all wave** (Balatro-style hands): draw 2 spells as each wave starts (was 1) and 1 more every 12 seconds of an active wave (`KIT_DRAW_TICKS`). Hand size, Divination, Library, Phyrexian Arena and Rhystic Study still add on top, so hand-size and draw relics matter more. Bot runs cast ~170 spells a battle instead of ~35, and spend the late-game mana surplus.
- **Spells keep pace with enemies**: kit spell damage x2 (`KIT_SPELL`) and grows on the full wave health curve (was its 0.8 power), plus the ante below. A late Fireball still one-shots a raider at max ante.
- **Campaign ante**: each Gauntlet win adds +10% enemy health in later battles (`ANTE_STEP`), up to 8 wins (+80%). Kit spells get the same bonus, so a deck that leans on spells keeps up. The world map status bar and the battle Deck view show the current ante.
- **Arcanum Archmage** branch: +55% magic damage (was +38%), since late Arcanums trailed the other attackers. The foundation benchmark now ends at 11 fortress health (was 10).
- Bot results (5 seeds each, `tools/relic-balance.mjs`-style build): easy, towers only, max ante still wins 5/5 (3-8 health left). Normal at max ante with 5 relics, lands and a damage deck: 5/5 wins casting spells vs 4/5 with barely any health left without casting. Damage decks deal ~15-18% of all damage (was ~3%).
- No change to save format, shop prices, relic effects, enemy waves or non-campaign modes. Tests: `archamancy/tests/rebalance.test.mjs`; draw-count assertions in deckbuilding/relic tests updated for the extra wave-start draw.

## 2026-11-24 — v0.1.0-beta.13.51 Phone layout: the map gets the middle, panels get the sides

Logan's iPhone screenshot (Safari landscape with the tab bar, about 858x287 CSS px) showed the HUD over the wave button and map, cards cropped and covering the road, and the build ring's "Build a tower" box over the play area. Cause: the old wide-phone layout sized its side panels without the notch insets, so every panel spilled about 45px onto the map, and the 2-column hand grew to fill that width.
- **One sideways-phone layout** for every landscape screen up to 500px tall (replaces the old 21:10-only block). The map keeps full height in the middle; side gutters are measured from the real viewport and the notch insets, with a 118px floor so the hand always fits. Shorter wide phones (like the iPhone SE) trade a little map width for clear gutters.
- **Left gutter**: compact health, mana, wave and XP pills on top; messages and the boss bar below; commander, ability and wave info in one row at the bottom.
- **Right gutter**: sound, pause, speed and menu in a 2x2 grid; the wave preview chip; then the hand. Cards size to the screen height, switch to 3 columns at 5+ cards and scroll if a big hand still does not fit.
- **Card details and the build ring info** open in the left gutter in place of the commander row, so the battlefield stays clear while casting or building. The ring buttons, close button, tutorial bubble and wave banner are smaller on short screens.
- **Title screen** on very short screens (360px or less) drops the crest so Play Gauntlet is on screen.
- Portrait phones still show the "Turn your phone sideways" screen. Tablets and desktop are unchanged.
- Checked with phone-sized browser screenshots at 858x287 (notch), 852x345 (notch), 667x331, 915x380 and 1133x700, with build ring, chosen card and a full 5-card hand. No change to rules or saves. Test: `archamancy/tests/ui-contract.test.mjs`.


## 2026-11-24 — v0.1.0-beta.13.52 combat readability

- The early-wave button shows the live number of active waves alongside the bonus. Boss warnings still appear in the forecast.
- A selected tower explains when it is silenced, waiting for the right enemy type or incoming shots, or has no eligible target in range.
- Short landscape screens use a scrollable list of spell names and costs in the right gutter. Battle rules and save format stay the same.

## 2026-11-24 — v0.1.0-beta.13.53 Confluence troll thread

- The Confluence's Gauntlet now has its own threat: a Mossbridge Troll wades in on wave 3, five return on wave 13, and eight reprise on wave 24 just before Lorthos. Each edited wave keeps its total enemy health within about 3% of the old lineup.
- Wave 4 flyer tutorial, the 25-wave format, Lorthos at wave 25 and every other map's waves are unchanged (maps.test.mjs regression test).


## 2026-11-24 — beta 13.54 Mono-Blue Trial counterplay candidate
Owner confirmed wave-17 Hard Onslaught Caldera loss was a deliberate mono-blue badge attempt. Deep Freeze detects shroud from tier III, Endless Reflections deals physical echoes to magic-immune foes (normal armor still applies; other targets remain magic), and Arcane Library pulse interval is reduced from 95 to 75 ticks. Mirrorworks copied damage cannot fall below its own power and primary incoming-hit estimates use the actual copied attack. Forecast distinguishes blue-only counterplay from mixed-color builds; no trial eligibility changes. Urza is unchanged pending comparative simulations. SAVE_FORMAT remains 1; older saves load under the updated rules, while reproducibility of old combat belongs to its original engine revision. No production promotion.

- Follow-up tuning: Mirrorworks attacks every 16 rather than 18 ticks at tier I; its Endless Reflections branch prioritizes magic-immune targets, while respecting altitude, visibility, range, overkill reservations and selected ordering within the eligible group. Extra echoes honor the same immunity and visibility rules. Urza's single Construct base health/damage are 100 + 25 per tower and 12 + 4 per tower (formerly 80 + 20 and 10 + 3); no additional tokens or mana income. Existing saves and all badges retained. Urza adjustment is modest and remains subject to comparative balance evidence.

- Verification follow-up: command-only seed 1 Easy Caldera Onslaught won all 25 waves with 2 fortress health; standard Normal Hollow won with 6 health. Hard Caldera Onslaught remains unresolved: three paired baseline/candidate runs reached waves 22–23 vs 22, with shrouded leaks 8→2 and Warden leaks 43→38. A winning Hard Onslaught strategy is not established. No further speculative damage multiplier; trial rules unchanged. Consolidate overlapping save validation and balance work into one ARCHEMANCY release PR, keeping both histories.

- Hard Onslaught follow-up: the trial checks tower colors only, not commander or spell identity. An optimized 15-spell deck (no required troop towers) and Atraxa beat Hard Caldera Onslaught across seeds 1, 2, 3 on both versions. Baseline fortress health 14/12/12, candidate 18/16/17; Warden leaks 4/6/5 versus 0/1/1. This is a command-only synthetic comparison using identical inputs, not a replay of the owner run. With the same optimized deck and Urza, the candidate reached wave 25 but lost with 23 completed waves (seed 1); no claim of Urza-specific victory. Reproduce with node archamancy/tools/mono-blue-balance.mjs 3 caldera hard --optimized. The prior Hard result above applies to the original Urza/owner-loadout benchmark only. Added the legal Atraxa strategy as a three-seed regression, without altering badge eligibility or introducing arbitrary further buffs.

- Owner Green Hard Onslaught Hollow report (13.53): victory 7 HP, 13 leaks all through wave 14 (11 flyers), 12,404 Grove mana, Ancient Behemoth 618,868 total damage. Do not buff all green towers. Extend mono-color forecast advice to all five colors using actual all-built history, including sold towers; warn about Green Reach and Venom, White armor penetration, Red lightning, Black curses and army counterplay. Add shared-road rally advice and a factual no-combat warning. Fix Thornheart overlap: a lower-cap poison hit cannot reduce already-existing stronger stacks or shorten poison/root duration. Damage formulas, spawn timing, badge requirements and save format unchanged. Report adds towerColors/monoColor for easier eligibility analysis. Candidate remains 13.54 (unreleased).

- Owner Black Confluence 13.53 report: 16 leaks before wave 5 cleared, 19 waves complete, 13 Hex / 3 Necropolis / 1 Foundry; no global Black buff. Preserve longer curses and track actual marginal curse-amplified damage separately (not added to total; marks prevent double attribution). Add ordinary early overlap warning. Ritual Giant Growth and paid deck upgrade previews now show exact next-battle discounted mana and real damage bonus vs unchanged utility effects; all five land levels visible, shop/pack next-level bonuses explicit. Shared mana-cost formula and delayed Pyroclasm damage now use matching red land and spell upgrade modifiers rather than losing spell identity after cast. Same save format; no new trial rules.

- Release gate follow-up: defer delayed Pyroclasm modifier change; exact-head Easy Mono-Blue fixed-seed victory regressed from 25 waves/2 HP to loss at wave 25. Reverting only the extra burn scaling restores the baseline victory. Pyroclasm remains a cost-only upgrade, and land previews explicitly describe matching-color direct damage (not delayed spell burn) and troop health. Black curse corrections and shop/pack previews remain.

## 2026-11-25 — 13.55 range and measured tower statistics
Owner requested range upgrades and richer telemetry while preserving challenge. Ranged/support towers: +5/+10/+20% base range at tiers II/III/IV, Blue +1/+2/+4% after larger uniform increases regressed the existing Easy Mono-Blue seed. Archmage/Mirror amplifier and height bonuses still additive. Troop rally range, Foundry death-income radius, Library aura and Grove economy remain independent. Shared live engine range/power/interval helpers power inspection, branch previews and battlefield circles. Report adds tower built/sold ticks, upgrade snapshots, hit/kill counts, damage by enemy type and boss/flyer damage (overlapping categories, not new damage). No enemy curve, damage, cooldown, pricing, badge, save-format or strategy hint additions. Fixed-seed progressed optimized Hard Onslaught comparison: 20/25 win with candidate vs 19/25 historical baseline; Easy Caldera wins 3 HP; Hard Blue seeds 1–3 18/16/19 HP. Not a universal human difficulty certification. Existing saves continue under new engine; original version for exact historical playback.

## 2026-11-26 — 13.56 Confluence chapter pilot

Troll Ford is a six-wave playtest mission available when The Confluence is selected. One Mossbridge Troll introduces regeneration, then mixed waves test concentrated fire around the merge and air coverage. The pilot tracks combat time in Battle statistics and does not write to the regular campaign save or award Gauntlet progression. Seed 1 Normal cleared in about three minutes of combat with 20 fortress health in a deterministic scripted playtest. Human first-clear time is unmeasured.

## 2026-11-26 — 13.57 regional campaign expansion

The Regional missions browser adds chapter progression across all five battlefields. The catalog includes 24 campaign missions (19 chapter battles and five existing regional Gauntlets), 18 regional challenges and 12 commander trials. Split Current sends armored enemies north and trolls south. Challenges use fixed spellbooks, tower limits, lean opening mana or Onslaught. Commander trials loan their named commander and spellbook.

Regional missions have their own resumable slot and best stars. First chapter wins grant XP, Treasure and a draft; existing Gauntlet victories still determine the campaign ante. Earlier Gauntlet stars count toward the appropriate regional finale. The 17-hour target calls for human playtime measurements; scripted combat benchmarks exclude deliberation and loadout planning.

## 2026-11-26 — 13.58 campaign map

The Campaign Map opens a larger atlas of all five regions. Region pins zoom into illustrated mission roads with completion stars and unlock requirements. Select a mission to read its briefing before deploying. Challenges and commander trials sit alongside each road. Saved regional missions can be resumed from the atlas, and returning from a chapter battle opens that region again.

## 2026-11-26 — 13.59 tower artwork

Redrew all fifteen tower families from tiers I to IV, including both upgrade paths. White uses carved limestone and brass, Blue enameled stone and glass, Black basalt and amethyst, Red iron and embers, and Green living wood and mossed stone. Upgrade silhouettes reflect their roles, including multi-bolt lances, clockwork, a heavier siege barrel, larger tusks, and poison pods. Detailed paint stays in the existing cached sprites. Tower statistics, save format, and engine rules are unchanged.

## 2026-11-26 — 13.60 battlefield characters and motion

Redrew all 19 enemies and bosses, 13 allied troop models and 16 commanders. The renderer interpolates movement along the road between simulation ticks. Attack poses stay in step with the underlying timers, commander abilities now have a visible casting pose, and defeated allies and enemies briefly collapse where they fell. The renderer reuses contact shadows and hit sprites, composites the terrain separately, and bounds damage labels in crowded battles. Combat rules, deterministic simulation and save format are unchanged.

## 2026-11-26 — 13.61 spell and ultimate effects

Added localized cast animations for all 30 spells, all 16 commander abilities, and the 30 ultimate upgrade paths. Ice shards, forks of lightning, spectral gates, and school-themed crests match their cast sources. Commander abilities have individual emblems, including Heliod's sun and Dragon Tempest's wings. Same-tick damage labels combine when targets are close. Cast geometry is bounded and provides a still outline under reduced motion. Engine rules, difficulty, achievements, and save format are unchanged.

## 2026-11-26 — 13.62 command hall and collection polish
Follow-up to the recovered Codex 13.61 spellcraft release. Added a read-only Hall of Legends on the title screen, with all sixteen actual redrawn game models, available attributed card art, commander statistics, current unlock status and filters. It never selects a commander or mutates a run. Reworked title hierarchy, campaign controls, collection typography and card frames, and added attributed spell art to discovered Codex entries. Reuses current battlefield terrain behind the title; Codex's uncommitted full-resolution title art was unavailable, so no replacement was invented. Engine rules unchanged, SAVE_FORMAT=1 retained. Portrait gameplay rotation gate remains as before. Full browser visual acceptance and bespoke title artwork remain follow-up work.

## 2026-11-26 — 13.63 Dawnwatch scenic title and spellbook
Built on #368's Hall of Legends and menu improvements. The original full-resolution Codex illustration was not committed and remains unavailable; a new self-contained vector landscape depicts a mountain valley, river, bridge and watchtower, with no remote title-art dependencies. Title and results screens use it with legibility overlays and reduced-motion behavior. The existing 30-card editor now displays card art where cached, type, mana cost, artist attribution and accessible copy-count labels. Campaign shop/deck/draft tiles credit available art. Existing handlers, rules, save format, collection ownership and orientation behavior unchanged. No public Arcade or other game modifications. Manual visual review beyond automated smoke remains outstanding.

## 2026-11-26 — 13.64 painted title and campaign navigation

The title and result screens feature the painted river keep as a local WebP. Campaign Map stays the first title action. Battlefield, difficulty, season and Onslaught controls live together in Gauntlet setup, with current choices and the Deck and Shop visible from the cover. The atlas shows overall chapter progress. Deck and shop inventory counters show Treasure, spell and relic capacity, and ante. The victory recap shows Treasure and a direct route to the existing spell draft. The Hall of Legends, Codex, spellbook, star upgrades, battle rules and format 1 saves are retained.

## 2026-11-26 — 13.65 altitude priority and 13.66 title ambience and balance

Flying First and Ground First fall back to the other altitude when the preferred targets are unavailable. Both remains the default. Title flags, beacon, fog and water animate over the painted scene, with alignment retained when title controls scroll and still art under reduced motion. The targeted pilot adjusts Deep Freeze slow to 2.4 seconds, Grasping Forest root to 1.5 seconds and Tier II–IV Soul Foundry base payouts to 22/27/32 per death within the existing caps. The larger Deep Freeze adjustment failed the fixed Easy Mono-Blue win and was replaced with the smaller slow increase. See AMBIENT-BALANCE-13.66.md for paired runs.

## 2026-11-27 — 13.67 visible title motion

Increased the banner's fabric movement and made the watchtower beacon flicker and emit rising sparks. Fog and water move at a clearer pace. The decorative overlay uses viewport sizing, stays aligned when the title scrolls, and disappears under reduced motion. This release updates presentation only.

## 2026-11-27 — 13.68 painted title motion

Animate the original painting in the valley river, foreground rapids, fog and watchtower flame. Feathered masks keep the banks, trees and stonework fixed, and the existing flags continue to wave. The scene respects reduced motion and stays aligned when the menu scrolls. This release updates presentation only.

## Full-screen battlefield environments (review)

Extended the five battlefields with map-specific woodland, wetlands, frozen banks, foothills, and basalt scenery. The existing seasonal paints, shoreline geometry, and brushwork carry across the edge. The environment is a cached, pointer-transparent layer beneath the playable terrain and combat. Compact HUD labels and card art use localized contrast treatments. The gameplay engine and save format are unchanged.

## 2026-11-29 — 13.69 commander library and deployment picker

The Hall of Legends and the battlefield portrait share a swipeable commander library. Cards show combat stats, passives, active powers, cooldowns, and unlock conditions. Gauntlet, Endless, and missions with a flexible commander open the picker before creating a new run. Assigned commanders stay in Daily Challenges and commander trials. The portrait provides a Move commander button during battle, and players can still select their commander directly on the road.

## 2026-11-30 — 13.70 painted battlefields and bigger characters

First batch of the quality plan Logan approved. Every battlefield gets a painted finish that matches the title painting: the terrain is repainted with brush strokes that follow its shapes, richer pigment, a warm key light from the top-left, cool shade at the lower right, drifting-cloud shade and sunlit glades. Terrain props lose their hard black ink lines. Build spots are now hand-laid earth clearings ringed by fieldstones with grass creeping over the rim, each shaped a little differently, instead of identical grey stones. Units, commanders and bosses are drawn 16% larger on desktop and up to 40% larger on phones (collision and range unchanged), with sprites cached at the matching resolution. Engine rules, pad positions, balance and format 1 saves are unchanged. The painted finish is capped at about 145k brush dabs so phones repaint in a fraction of a second.

## 2026-11-30 — 13.71 a smoother first ten minutes

Second batch of the quality plan. A brand-new player's title screen shows only the Campaign Map, Play Gauntlet and Proving Grounds (plus Sound and Legends). Daily Challenge, Codex and Star Upgrades appear at level 2; Trials and Endless at level 3, and the level-up banner names what just appeared. Nothing is locked by this and veterans see everything. Tips use plainer words: early calls say enemies from earlier waves are still on the road, and players who have not met Trials yet get ordinary anti-air advice instead of trial rules. Presentation only; engine rules and saves unchanged.

## 2026-11-30 — 13.72 celebrations and stand-in art

Fourth batch of the quality plan (sound is waiting on the owner's OK to fetch free sound packs). Winning now rains confetti in the five mana colours, and each earned star slams in with a burst of gold sparks (archamancy/celebrate.mjs; nothing under reduced motion). When real card art has not loaded, the commander portrait shows the commander's own battlefield model instead of a letter, and spells show a painted school-colour wash with their sigil instead of a blank box. Presentation only; engine rules and saves unchanged.

## 2026-11-30 — 13.73 smooth crowded waves on phones

Fifth batch of the quality plan. Profiling a stress battle (about 180 enemies, landscape phone at 3x) showed the game logic costs well under 2% of each frame; the time goes into painting a very large battlefield canvas. The battlefield now renders at no more than 2x the screen's CSS pixels (3x phones were painting 2.25 times as many pixels for almost no visible gain), which doubled the frame rate in that test. A new frame-rate governor (archamancy/perf-governor.mjs) lowers the battlefield resolution in small steps, down to 1x, if a device stays under about 30 frames per second for several seconds; it never steps back up mid-session, so the picture does not flicker. Not yet measured on a physical iPhone. Presentation only; engine rules and saves unchanged.

## 2026-11-30 — 13.74 real recorded sound effects

Third batch of the quality plan. Builds, sword and claw strikes, kills, coins, upgrades, leaks, the boss bell and booster pack card flips now play real recordings layered under the existing synth sounds (archamancy/sfx-samples.mjs). The 50 clips come from Kenney's Impact Sounds and RPG Audio packs (CC0, credited in archamancy/assets/sfx/LICENSE.md), converted to small mono MP3s so iPhone Safari plays them (about 320 KB in all, loaded in the background after the first tap). Each play picks a random take with a slight pitch change so repeated hits do not sound identical. Spell shots, music and voices stay synthesized. If a clip has not loaded or cannot be decoded, the synth sound plays on its own as before. Presentation only; engine rules and saves unchanged.

## 2026-11-30 — 13.80 cards that explain themselves (UI upgrade, batch 1 of "deeper and easier to read")

Owner asked for deeper systems that are easy to understand plus a big UI upgrade. First batch is the UI, modeled on how Kingdom Rush, Bloons TD 6, Balatro and Slay the Spire make numbers readable. The tower panel used to be one long sentence of stats. It is now a card (archamancy/tower-card.mjs): up to six icon stat chips (damage, hits per second instead of "attack interval", range, targets, blast, burn and so on); when you preview an upgrade or a Tier III path, every stat that improves shows a green + change and comes first; tappable keyword chips (Ground only, Splash, Burn, Poison, Curse, Ward, Blocks...) that open a one-sentence explanation; a Bloons-style record of what the tower has done this run (damage, kills, mana, healing); and one short tip line. Spell cards in hand get a cost gem and a how-to-cast icon (tower, road or instant); the spell detail shows the type line, the effect, a highlighted "Tap a tower / Tap the road / Instant" step, keyword chips and the artist credit. Sideways phones use a two-column chip grid in the left gutter. No rules or balance changes.

## 2026-11-30 — 13.81 Guild Bonds, Veteran towers and Storm (batch 2 of "deeper and easier to read")

Three depth systems, each shown on screen in plain words.
- Guild Bonds: every attacking or troop tower links to its nearest attacking tower of another color within 200 (support towers such as Grove, Library, Foundry and Chapel don't bond). Both towers get the two-color guild's bonus: +10% damage (Dimir, Gruul, Orzhov), +10% attack speed (Rakdos, Selesnya, Izzet, Boros) or +10% range (Azorius, Golgari, Simic); for troop towers range becomes +15% troop health and speed becomes faster respawns. A tower counts at most two bonds (its closest). Bonds draw as a two-color rope on the map with a label on the selected tower; the build preview shows the bond a new tower would form, or suggests building near another color.
- Veteran towers: 20 / 60 / 150 kills earn Veteran / Elite / Legend, each +8% damage (towers and their troops), shown as gold chevrons on the tower and a progress line on its card.
- Storm (built on the existing per-wave spell count): each spell already cast this wave makes the next one deal 5% more damage, up to +25%. A Storm chip above the hand shows the current bonus.
Balance: the 25-wave benchmark finishes at 12 health (was 11). Engine only computes bonds when the set of towers changes.

## 2026-11-30 — 13.82 campaign briefing and difficulty

Region-themed mission briefs use atlas art, wave counts, clear marks, and terrain and enemy intel. Choose Easy, Normal, or Hard in the atlas before deploying. The selected difficulty carries into commander selection, the battle, and its save. A matching save resumes at its recorded difficulty. Replacing it requires confirmation and leaves it available until the new run launches.

## 2026-12-01 — 13.83 living models

Logan: "the models are a bit lacking". Before this, every tower, troop and enemy was one frozen picture that only bobbed and slid. Now:
- Rigged animation frames (art.mjs frameOf, actor-paint.mjs leg/arm/wing): legs step through a 4-beat walk cycle, weapon arms wind up and strike (swords, axes, hammers, staffs, claws, bites), and wings beat on fliers (Carrion Crow, Oona, Iona, drakes, angels, demons, dragons). Frames are cached per model and shared by every unit of that kind, so a crowd costs no more than one unit.
- Sculpted shading: every model gets a warm rim light on its top-left edges and a cool core shadow on the bottom-right, on top of the existing key light and ink outline.
- Crowds read as crowds: each unit is up to ±6% in size and steps on its own beat, so a wave of Goblin Raiders no longer looks like one stamp repeated.
- Towers are drawn 10% larger and kick when they fire: a squash, a spring back and a flash of their school color at the crystal or flame. Reduced-motion players get no kick.
Visual only: no stats, targeting or saves change.

## 2026-12-02 — 13.84 separate Sound and Music, calmer score

Logan: "we need a seperate sound and music button, also will need a rework of the music its quite annoying".
- Two switches: the HUD has a speaker button (sound effects and voices) and a new note button (music); the title screen has a Sound tile and a Music tile. Each is saved on its own, so muting effects keeps the music and muting music keeps the effects. Players who had muted everything before keep silence until they turn music back on.
- Calmer music (sfx.mjs): the score now uses its own softer instruments (rounder waves, lower filters, slower attacks, less vibrato) instead of the bright effect instruments. Music sits lower in the mix (0.24, was 0.40) and tempos are slower (title 72, build 84, battle 116, boss 96 bpm). The 16th-note snare roll, cymbal crashes and boss tremolo are gone.
- Less repetition: each theme now loops through 32 bars instead of 8 — the main tune, a second slower tune, a rest pass with no tune, and the main tune on another instrument — and notes vary slightly in loudness. Changing mood crossfades over about a second and a half, and each theme resumes where it left off, so the build theme does not restart from the top after every wave.
Audio only: no stats, saves or rules change.
- Logan, same day: "the switches need to be on main menu not just battle". The title screen has the Sound and Music tiles, and the in-game Game menu now has Sound, Music and Voices buttons side by side.

## 2026-12-03 — 13.85 Daily Challenge: lent relics and Treasure

First of the replay-hook updates (Logan asked for ways to make each run feel different and give reasons to come back).
- From Dec 4 every Daily Challenge lends two relics on top of its commander and twist: one common/uncommon relic and one rare, the same for everyone that day. Relics that only help a color the twist bans are skipped. The run plays with the full 30-spell book plus those relics (engine `kit` command, ante 0).
- From Dec 4 the rotation also includes the Ember Wastes and Heliod, Wilhelt and Kaalia. Earlier dates keep the old pools (`V2_FROM`), so today's challenge and past results never change after a release. Relic lists are fixed in daily.mjs, so new shop relics do not reshuffle future days.
- The first finished try of each day pays campaign Treasure: 2 for finishing, +2 for a win, +1 on a 3-day streak or longer. Retries never pay again.

## 2026-12-03 — 13.86 Endless Frontier

Second replay-hook update: an endless mode after the campaign.
- Winning the Ember Wastes Gauntlet (the last region) opens **Endless Frontier** on the title screen. It is an Endless Siege on the chosen battlefield that plays with your campaign deck, relics, boons, lands and spell upgrades (engine `kit` now also accepts runs that start in endless mode; a Gauntlet that rolls into endless still can't swap kits).
- Every 5th wave cleared pays campaign Treasure: 1 at wave 5, 2 at waves 10-15, 3 from wave 20 on, each wave paid once even across save/continue (`state.frontier.paidTo`). A banner shows each payout.
- The best Frontier wave per battlefield is saved (`profile.frontier`) and shown on the title button and the end screen, with the Treasure earned that run.
- New `frontier.mjs` holds the rules; tests in `tests/frontier.test.mjs`.

## 2026-12-03 — 13.87 Feats unlock new relics

Third replay-hook update: run-based unlocks.
- Six Feats (feats.mjs), listed under Trials: Daily Devotee (dailies on 3 days), Spellslinger (40 spells in one battle), Graveyard Shift (100 troops lost and wave 15 cleared), Untouched (Gauntlet win with no leaks), Full Arsenal (Gauntlet win holding 5 relics), Frontier Warden (wave 30 in Endless Frontier). Checked after each cleared wave and at the end of every battle (never in the Proving Grounds); saved as `profile.feats`.
- Each feat opens a new relic for campaign shops, Relic Packs and free rare picks (`camp.open`, `campaign.relicPool`): Cryptolith Rite, Guttersnipe, Blood Artist, Anointed Procession, Sword of Feast and Famine, Purphoros, God of the Forge. Names, color identity, type line and rules phrase checked against Scryfall (and by the archemancy-cards CI check). They only use existing relic effects.
- Feat relics are extras on top of the Balatro-weighted base pool, so the pool-share check counts the base pool only. Daily relic lists are unchanged.

## 2026-12-03 — 13.88 Omens

Fourth replay-hook update: opt-in run modifiers, unlocked by feats.
- Three more feats, each unlocking an Omen: Stampede (win an Onslaught Gauntlet) → Concordant Crossroads, enemies move 15% faster; The Hard Road (win on Hard) → Unnatural Growth, enemies have 25% more health; Last Stand (win with 5 fortress or less) → Sulfuric Vortex, fortress starts 5 lower. Omens are named after real cards and checked by verify-cards.mjs (134 cards, 0 problems).
- Turn Omens on under Onslaught in Gauntlet setup (`profile.omens`; only unlocked ones apply). They apply to Gauntlet battles and Endless Frontier, never missions, dailies or the Proving Grounds. Gauntlet setup shows the active count.
- Each active Omen adds 25% to the Gauntlet Treasure payout (rounded up) and +1 Treasure to each Endless Frontier payout.
- Engine: `OMENS` and the `omens` command (once, before wave 1); state.omens is saved with the run and listed in the playtest report.


## 2026-12-03 — Beta 13.89 Achievements

- `achievements.mjs`: 84 achievements in six categories (Campaign 16, Towers & Spells 18, Commanders 12, Challenges 21, Daily & Endless 9, Secrets 8). The old Trials badges and the nine Feats are now part of the list (same saves, same rewards).
- Every achievement is worked out from the profile plus `profile.life` (lifetime sums, single-battle bests, sets and secret flags banked after each cleared wave and at the end of each battle; Proving Grounds never counts). Old saves back-fill whatever their data proves on first load, with one summary toast.
- Rewards: Treasure paid into the campaign, six new achievement relics (Benalish Marshal, Sword of War and Peace, Sword of Light and Shadow, Library of Leng, Massacre Wurm, Commander's Plate; gated with `feat` like the feat relics), and wearable titles shown under the level on the title screen.
- `achievements-ui.mjs` + `achievements.css`: the menu (category tabs with counts, badge tiles with drawn medallions, progress bars, locked/secret states with hints, NEW markers until viewed, detail panel with relic card art and credit, Wear title), reachable from the title screen (row under the level) and the game menu. Toasts slide in at the top edge one at a time from a queue and never take input.
- The Trials dialog is gone; its entry moved to level 2 and is now Achievements.

## 2026-12-03 — Beta 13.90: mana lands with its gem, endless without a ceiling, level 50

- Mana Grove harvests now fly as a gem and the engine adds the mana only when the gem lands (`MANA_FLIGHT` = 12 ticks). The gem is driven by the game clock, so pause, menus and 1×/2×/3× keep gem and counter in step. A wave ends only once every gem in the air has landed. Grove harvests are the only source that uses the gem.
- Endless Siege past wave 25 has no ceiling: enemy health +6%/wave to 50 then +5%/wave forever (old curve was +18%/wave with a 1e8 cap), counts grow with `endlessCrowd`, enemies speed up with `endlessPace`, boss waves go from every 5th to every 4th (51+) and every 3rd (101+) with more bosses per boss wave, titans keep adding up.
- Player level cap 6 → 50. Levels 1-6 cost the same; level 7+ costs 250 XP + 15 per level past 6 (~26k XP for 50). Every level from 7 pays campaign Treasure (3 on every 5th, 5 on every 10th), every 5th level from 10 gives a mastery star for Star Upgrades, titles at 25 (Battlemage) and 50 (Archmancer) via new achievements level10/level25/level50. Older saves keep their XP, land on the new curve and are paid once for the levels they now hold (`levelPaid`).

## 2026-12-04 — Beta 13.91 balance audit and parity pass

Logan asked for a review of an outside balance report (v13.89 Hard Onslaught Confluence run). See BALANCE-13.91.md for the method, evidence and what was not shipped. Inferno Cannon burn 88%; Endless Reflections reflects the copied attack, 66% reflection and +20% damage; Doom Sigil +50% damage and +80% against bosses; Fireball 55 mana; Make a Stand scales with the wave; commanders step back before a lethal boss smash; a final boss leak caps a win at 2 stars. New tools/parity-bench.mjs and tests/balance-13-91.test.mjs.

## 2026-12-04 — Beta 13.92 early flyer counterplay and Balance Center metrics

Second half of the 13.91 balance review. In Logan's v13.89 Hard Onslaught run, 8 of 15 leaks were flyers in waves 4–5 that arrived before any anti-air tower. Every color can build an Arcanum (Blue, 100 mana, level 1) before wave 4, so the counter exists; the warning came too late under Onslaught's timer.
- The first-flyers warning now also shows one wave earlier, but only while no tower can hit flyers, and pops a notice once per battle (it was missed with the preview collapsed).
- Build menu: anti-air towers carry a "✈ Anti-air" badge.
- Easy only: wave 4 sends 4 Carrion Crows instead of 7 (`EASY_FIRST_FLYERS`). Normal and Hard wave 4 are unchanged.
- Telemetry: tier damage, debuff-enabled damage (curse, Deathmark), overkill, crowd-control time, boss ability activations, Mana Grove payback seconds, frame-time percentiles, a deterministic action log (last 1,500 commands), and a label separating enemy-origin wave stats from completion snapshots. See telemetry/README.md. The groups are created lazily, so old saves restore and old reports still validate. The same-seed bot runs gave identical results with and without the metrics, and the per-tick cost was unchanged (about 56 µs per tick).
