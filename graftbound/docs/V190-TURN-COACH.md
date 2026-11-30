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
