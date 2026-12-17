# Mana Legends overhaul tracker

Progress on the master development and performance overhaul, one section per
workstream. Each section is kept by the work that owns it; add a section for
new work rather than editing another one.

## Combos and commanders (phases 2 and 3)

Status: 2.13.0 (pull request open, not live yet). Rules `mana-legends-2.13.0-combos`.

Done:

- Phase 2, combo engines: 37 creatures with a combo in nine archetypes
  (`autobattler/combos.mjs`), card text with Combo and Connects lines, a
  post-fight combo report, critical hits, gear boosts, Beast and Dragon
  tokens. One first-in, first-out trigger queue in `simulate()` with a loop
  guard (12 links, 120 triggers a beat, 2,400 a fight) and a ∞ log line when
  it stops a chain. Treasure combos fire past the mana cap. Creature audit in
  [COMBOS-2.13.md](COMBOS-2.13.md).
- Phase 3, commander evolution: two choices after fights 3 and 6 for every
  commander (24 upgrades, `autobattler/evolutions.mjs`), AI rivals evolve
  too, saved with the run, carried on online boards and checked by the
  validator, 2.11.0 saves migrate and are offered a missed evolution.
- Spell timing prototype (`autobattler/timing.mjs`): switched off, boards
  ignore it, auto casting and replays unchanged.
- Seeded simulations: commanders win 30% to 39% of expeditions (2.11.0: 23%
  to 37%), Ur-Dragon 31% (was 23%); both choices at each evolution step
  within about 6 points. Tools: `tools/evolution-power.mjs`, and the
  expedition harness described in COMBOS-2.13.md.
- Tests: `tests/combos.test.mjs`, `tests/evolutions.test.mjs`, replay test
  extended to pick evolutions.

Not checked yet:

- The evolution panel, Evolve button, chip icons and new card lines in a
  browser (no browser in the build environment).
- Real players: whether the choices read clearly and feel different.

Next:

1. Play a run in a browser on phone and desktop and look at the evolution
   panel and combo report.
2. Open from the 2.11.0 notes, not rechecked or changed here: Blue was the
   strongest bond and Black the weakest, and cost 4 and 5 creatures could
   not reach 3 stars in a run.
3. Decide on spell timing only after a fairness test for async play.
