# Home, mana flask and the round-end strike · Game Lab release notes

2.5 is a presentation and matchmaking-fix release on top of 2.4. Fights, shops, the economy and saves are unchanged, so the rules version stays `mana-legends-2.4.0-bonds` and 2.4 saves load as they are. The release PR records the exact source revision.

## What changed

- **Home screen.** The featured commander poses live in 3D on a dais (the commander-select showcase). Arrow buttons or the arrow keys browse the commanders, and Play preselects the one shown. The left column has the brand, a player card (level ring, XP, shards, achievements and the next arena unlock) and the Play or Continue card (the run's commander art, life, record and round). The right column has icon tiles for the eight other destinations. Test selectors and accessible names are unchanged.
- **Mana flask.** `autobattler/flask.mjs` draws a glass flask on a small canvas in the HUD. The liquid surface is a row of damped springs with a tilt mode and bubbles. Its full scale is the interest cap (20 mana), with gold marks at each 10-mana step. It only animates while it moves. Mana gains in `commit()` launch up to 10 blips from the source (a sold creature's slot or board cell, otherwise your commander) along curved paths. Each blip carries part of the gain, and the parts always add up to the exact amount. Reduced motion shows the new total at once.
- **Round-end strike.** The stage reads `healthLoss` from the fight result. For each side that lost life, the other commander casts a large projectile at it, followed by an impact, a short slow-motion and a "−N ♥" number. The HUD life pill holds the pre-fight value until the strike lands, then drops with a "−N" tag. The fight's end is extended so results open after the strike.
- **Missing enemy commander.** Root cause: recorded boards without a commander (from old clients) were served as opponents. Both the server's `pickOpponent` and the client's `applyOpponent` now require a known commander. See [multiplayer trust](MULTIPLAYER-TRUST.md).
- **Update prompt.** `build.json` is `{ version, build }`. The version is the top CHANGELOG heading, and the build is a SHA-256 prefix over every served file (`tools/build-stamp.mjs`, which normalizes line endings and excludes docs, tests and tools). `autobattler/updates.mjs` reads it with `cache: 'no-store'` at load (the baseline), every 5 minutes, when the tab becomes visible and when the browser comes back online. Checks are throttled to one a minute. A different build shows a non-blocking banner with Reload and Later. Later hides it until the next different build, and the banner waits while a fight plays. `tests/updates.test.mjs` fails while the stamp is stale, so CI catches a forgotten stamp. There is no new infrastructure, because it is one static file. Pages opened before 2.5 lack the checker, so the first prompt players see comes with the next deploy.
- **Rendering.** Menu showcases supersample one figure (up to 1.6× on battery saver, which has no MSAA). The battery-saver battlefield pixel budget rose from 0.72 to 0.9 megapixels, which only affects large screens. The home screen now renders the 3D showcase instead of a paused, hidden canvas.

## Verification

- `node --test tests/*.test.mjs` from this folder (95 tests), including a flask test with a zero-size canvas, the matchmaking filter, the update watcher and the stamp check.
- `tests/browser.mjs` (14 flows). One serves a new build after load and checks the banner, Later, and that Reload keeps the run. A new flow sells a creature and checks that blips fly and the count settles on the saved mana. It also browses the home showcase and plays a fight, asserting one commander strike per side that lost life.
- The Lab suite, root tests, `scripts/lab-browser-smoke.mjs`, `scripts/lab-catalog-browser.mjs`, `tools/verify-roster.mjs` and `tools/asset-manifest.mjs --check`.
- Checked by screenshot at 1280×800, 844×390 touch and 390×844 touch. Real iOS Safari and Android GPU performance still need device testing.

## Release boundary

Lab only. No new Cloudflare infrastructure, tables or bindings. The opponent function's code changed only through the shared `online.mjs` filter. Public promotion still needs separate approval. To roll back, revert the release PR. 2.5 writes no new save fields.
