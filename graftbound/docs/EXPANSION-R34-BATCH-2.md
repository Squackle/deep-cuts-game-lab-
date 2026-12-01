# Revision 34 expansion batch 2 — 2026-12-01

Issue #204. Brings GRAFTBOUND to exactly **200 playable reward cards** (142 creatures, 41 spells, 17 attachments). Rules `graftbound-rules-1.11.0-beta`, pool `real-pool-200-v10`, challenge revision 34.

## How the 49 were chosen
Owner direction on #204: prefer naturally supportable MTG cards to awkward subsystems. Many of the original candidates (Titans, Snapcaster Mage, Toxic Deluge…) need systems this engine does not have, so the remaining slots went to real cards the engine already models faithfully:

- **28 creatures** whose printed text is only keywords GRAFTBOUND already plays (flying, first/double strike, deathtouch, lifelink, vigilance, trample, haste): Segovian Angel, Shrike Force, Battlefield Raptor, Aerial Responder, Seraph of Dawn, Sunblade Angel, Brightblade Stoat, Zephyr Sprite, Goliath Sphinx, Vampire of the Dire Moon, Gurmag Swiftwing, Midnight Assassin, Raging Redcap, Hulking Bugbear, Two-Headed Cerberus, Breakneck Berserker, Ankle Biter, Kraul Stinger, Elfhame Wurm, Duskdale Wurm, Tajuru Pathwarden, Swiftblade Vindicator, Adult Gold Dragon, Mantis Rider, Lightning Stormkin, Needlethorn Drake, Tidehollow Strix, Moldering Karok.
- **16 spells** on existing reviewed templates, each with its own original impact cue: Searing Spear, Volcanic Hammer, Incinerate, Chandra's Outrage, Stoke the Flames, Hero's Downfall, Eviscerate, Terminate, Dreadbore, Putrefy, Mortify, Last Gasp, Brute Force, Inspiration, Counsel of the Soratami, Reviving Dose. Differences from printed text are stated in each card's adaptation note.
- **5 attachments** with printed stats/keywords only: Bonesplitter, Vulshok Morningstar, Loxodon Warhammer, Holy Strength, Unholy Strength.

## Verification
- Facts pulled from Scryfall on 2026-12-01; `tests/zzz-scryfall-live-ci.test.mjs` passes for all 200 curated records.
- `tests/expansion-r34.test.mjs` checks counts, zero rejections, keyword mapping, spell adaptations/cues/cast profiles and gear numbers.
- New creatures are appended after existing ones; ranked revision bumped because reward packs change.
