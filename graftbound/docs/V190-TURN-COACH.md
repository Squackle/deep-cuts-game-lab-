# GRAFTBOUND v1.9 batch 1 — Turn Coach and plain-words rules (UI only)

Owner direction (Nov 30, 2026): deeper systems that are easy to understand, and a big UI upgrade. Research notes are in the project files (graftbound-upgrade/research.md).

## What changed
- **Turn Coach** (`src/ui/turn-coach.js`, DOM-free). A bar under the encounter title says, in one line, the most useful thing right now: Lethal next turn (with a fix), Finishing blow, a spell that can finish a foe, Incoming damage and Guard, Close in, or Turn complete. The chip on the right is the exact health you lose if you end your turn now.
- **End Turn badge**: "−3 health", "Safe" or "Lethal!" (button pulses red when lethal; no pulse with reduced motion).
- **Keyword tooltips** (`src/ui/glossary.js`): the first mention of each keyword (Flying, Lifelink, Resonance, Shield, Wound...) in spell text, foe plans and blurbs is underlined with a hover/focus tooltip.
- **How to Play** primer: new `?` button and `?`/F1 key, four short cards plus all keywords.
- **Stances in plain words**: "Guard 2 · +2 shield · ends your moves", "Channel · Bank +1 mana · costs 1 move".
- **Phone inspector** shows the outcome chip (Dies / −2 · you −1 / Hits 2) beside a foe's name.
- Setting: Turn Coach on/off.

## Safety
The coach runs the real engine on `structuredClone(state)` only. It never mutates the battle, its RNG, saves or ranked replays; a test asserts the forecast equals the real End Turn result and that the live state is byte-identical afterwards. Rules version, card pool and ranked challenge revision are unchanged.

## Tests
`tests/v190-turn-coach.test.mjs` (7). Full GRAFTBOUND suite and Game Lab root suite pass. Browser check: Playwright + SwiftShader at 1366×800 and 390×844 (not real devices).

## Rollback
Revert the PR; no save or rules migration involved.

## Batch 2 — unified HUD and map route panel (UI only)
- **Dark-glass + brass HUD**: the hero plate, coach bar, command dock and route panel now share one visual language (tokens `--gb-glass`, `--gb-brass`, `--gb-text`, `--gb-dim`).
- **Command dock**: Guard, Channel and End Turn sit together on one panel bottom-right. On phones the dock is a slim 92px column (stance names only; the coach explains them) and the hand keeps its width.
- **Map route panel** (`routePanelHTML`): every reachable next stop as a large button with side (Left/Middle/Right path), a plain gist ("Tougher foes. Better rarity"), what it leads to ("Then ✧ Wayshrine or ⚔ Skirmish") and the World Threat it would apply. Hovering a button highlights its node. On phones the panel is pinned to the bottom so the choice is always one tap away.

## Batch 3 — Color Affinities (rules change, versioned)
Logan was offered three depth systems (Color Affinities recommended; Relics; Momentum). This batch builds the recommended one; if another is picked it can be swapped before or after release.
- Each graft counts once for every colored symbol in its **real printed mana cost** (`src/engine/affinity.js`, data in `src/data/affinities.js`). Colorless counts for nothing. Severing a graft updates affinities automatically (derived from the active grafts; no save migration).
- 2 of a color wakes the affinity, 4 empowers it:
  - White **Sanctuary**: start battles with 2 / 4 shield.
  - Blue **Insight**: +1 max mana / +1 max mana and +1 mana per turn.
  - Black **Spite**: Spines 1 / 2 (melee attackers take damage).
  - Red **Fury**: +1 / +2 power.
  - Green **Growth**: +3 max health / +5 max health and +1 movement.
- Shown everywhere a choice is made: reward ribbon ("🔥 Fury awakens", hidden until the card is revealed), a "Fury 1→2 · Awakens: +1 power" panel on the selected card, a five-color tracker on the map and character sheet, active-affinity chips on the battle plate, and a How to Play card.
- **Versioning**: rules `graftbound-rules-1.9.0-beta`, ranked challenge `gb-expedition-01` revision 31, game `1.9.0-beta`. Older ranked decisions are ineligible; version-pin assertions in older tests were moved to the new identifiers.
- **Balance (bots ignore affinity, 20 seeds each)**: full-adventure wins greedy 40→40%, random 15→25%, melee 35→35%, tank 30→35%, spells 10→10%, flyDeath 30→35%. Directional only; World Threat adapts to stronger heroes.
- Also fixed: graft-level ribbons no longer show on face-down booster cards.
- Tests: `tests/v190-color-affinities.test.mjs` (7).
