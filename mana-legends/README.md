# Mana Legends · RPG Alpha 0.4

Mana Legends is a turn-based party RPG for Deep Cuts Game Lab. Four heroes travel through the Orivale frontier and fight across the Shattered Causeway. Campaign victories award experience, echoes and seals. Seals open the Planar Gate, and newly recruited heroes can join future encounters.

The Game Lab catalog and legacy catalog both link to `/mana-legends/`. The owner-preview build uses that same route inside the authenticated Cloud environment. The public Deep Cuts EDH Arcade is a separate release lane.

## Play

- **Campaign** opens five encounters in order, including two elites and the two-phase Riftbound Wyrm. A nearby enemy’s weakness is visible by selecting its model.
- **Heroes** shows all eight dossiers with full-body models, six combat stats, a fixed spell loadout, a signature and a distinct passive. Compare any two heroes. Combat awards experience, and echoes can train a hero or upgrade their spells.
- **Party Formation** saves the order of four different owned heroes. Slots determine staging, with individual speed and turn effects scheduling combat.
- **Summoning** accepts one or ten seals, saves the result before the reveal and records the last 80 draws. The first four heroes are available immediately. Every other hero can be recruited from the Planar Gate or individually for 75 echoes.
- **Spellbook** documents what each spell does in the RPG and links to the Magic card that inspired it.
- **Achievements** award additional seals. Settings control sound, graphics, speed and reduced motion.

During combat choose Attack, one of three spells, the signature, or Defend. Select an appropriate opponent or ally when prompted. Keyboard keys 1–6 select commands. Escape cancels targeting or pauses. Signatures become available on a hero’s third turn and have their own cooldown. Spells use cooldowns measured in that hero’s turns. The cast, hit, healing, status, and defeat presentation follows the reducer’s events.

## Design and references

The supplied Final Fantasy X reference informed the camera height, visible ground and opposing full-body formations. The Final Fantasy VII example informed the standing depth and motion toward opponents during melee. The Raid: Shadow Legends and Epic Seven references informed the role-focused roster and separate character reveal. Battlefield silhouettes, poses, layouts, music, UI and other assets are original.

The eight playable heroes are original characters. Hero dossiers link to Magic references including Ajani Goldmane, Jace Beleren, Liliana Vess, Chandra Nalaar, Nissa Revane, Gideon Jura, Teferi and Vraska. Their spellbooks use published Magic spell names for reference and original descriptions of the RPG effects. White protects and heals, blue manipulates timing, black drains and revives, red burns and bursts, and green renews and buffs. Multi-color heroes combine roles. Resistances belong to enemy species. Orivale and its encounters are original.

The build references Magic card names and metadata through external Scryfall links. The source includes no official illustrations, exact character likenesses, card text, proprietary symbols, recordings or Final Fantasy assets. Rights documentation for official character likenesses and licensed Magic environments remains outstanding for any later distribution that includes those assets. Current designs use original models, original concept illustrations, and synthesized original audio.

## Systems

| Module | Responsibility |
| --- | --- |
| `rpg/data.mjs` | Roster, statistics, elemental identities, ability definitions, statuses, enemy patterns, encounters and rewards. |
| `rpg/combat.mjs` | Pure seeded reducer, action order, targets, damage, cooldowns, status effects, interrupts, revival, companions, enemy decisions and replay. |
| `rpg/save.mjs` | Validated collection and campaign save, atomic balance and reward updates, duplicate echoes, pity, party and upgrades. |
| `rpg/models.mjs`, `rpg/stage.mjs` | Original articulated heroes and creature rigs, side-facing camera, shadowed terrain, effects, and a full-body sprite fallback. Uses the existing MIT three.js bundle and model packing helpers. |
| `rpg/battle.mjs`, `rpg/app.mjs` | Combat presentation, actor targeting, timeline, hero management, summoning and navigation. |
| `rpg/sound.mjs` | Synthesized battle, boss and Gate motifs, spell effects and victory or defeat audio. |

### Progress and replay

A browser stores `mana-legends-rpg-save` at schema 1. The original `mana-legends-save` remains intact. Valid earlier saves transfer a capped amount of earned seals and echoes, plus compatible quality, speed and motion settings. Old decks, cards and chapter progression belong to Alpha 0.3 and can be used with its matching build at `e4d3509e01c3cff4758d45931d579ef41e9a9133`.

A battle checkpoint is scoped to the browser tab. Replays exported from the RPG carry `mana-legends-rpg-1`, the starting party, encounter, seed and chosen actions. Victory receipts deduplicate retried campaign awards. Recovery exports retain the stored save so it can be inspected or reimported after storage damage.

The Planar Gate’s standard tier odds are 78% Rare, 14% Epic and 8% Legendary. Each hero within a tier has equal odds. After nine consecutive duplicate draws, the next draw chooses uniformly from recruitable heroes. The result is recorded before any reveal animation. The 75-echo recruiting route gives players a deterministic alternative.

### Current boundaries

One complete chapter and eight fixed hero loadouts are available. The world map is a route through the five encounters. Spell upgrades apply to each hero’s kit. The prototype has local progression, stylized procedural geometry and synthesized audio. Quality can be reduced on slower devices.

## Verification

```sh
node --test mana-legends/tests/*.test.mjs
python3 -m http.server 3000 --bind 0.0.0.0
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs node --test mana-legends/tests/rpg-browser.mjs
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs LAB_CATALOG_URL=http://127.0.0.1:3000 node --test scripts/lab-catalog-browser.mjs
```

Set `CHROMIUM_PATH`, `MANA_BROWSER_URL` or `MANA_BROWSER_SHOTS` to choose the browser, origin or saved screenshot directory. The RPG tests cover formation, turn order, deterministic chapter wins, cooldowns, character effects, targeting, replay, pity, rarity samples, duplicate rewards and save recovery. The browser suite covers desktop combat through a persistent summon, mobile formation and spellbook controls, a charged boss interrupt and the fallback renderer. The archived duel unit tests continue to verify the previous reducer.
