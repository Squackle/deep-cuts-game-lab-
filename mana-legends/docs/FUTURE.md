# Replay, multiplayer and release boundaries

## Local play

Replays are tactical reviews on this device. The most recent 16 battles live in a separate, size-limited browser storage entry. Each stores the combat seed, the submitted formations or the ingredients for rebuilding an AI rival, and a short result check. A review runs the current simulator on those inputs and lets the player move between beats. A changed rules version retires the replay. This does not change expedition saves. Clearing site storage erases reviews.

A player can copy one formation, including their round, plane, level, commander, equipment, relics and evolution choices. Codes omit identifying information, run and combat seeds, outcomes, shop details and profile data. The code is an encoding anyone can edit. Import checks the current rules and normal board constraints before offering a local exhibition against a saved formation of the same round. Each board takes each side once on a shared seed, so two friends can reproduce both fights without a network connection. Both legs are unranked. They neither spend nor award anything. A defensive result here describes a local simulation. It cannot tell you how often other players fought your recorded board.

## Future competition

Keep the [Lab trust boundary](MULTIPLAYER-TRUST.md) in place. Do not route clients around a retired service or connect Lab credentials, scores or identities to production. The following work requires a separately approved backend and security review.

1. **Replay authority.** Generate the run seed on the server. Store a versioned append-only action log from commander selection to settlement, including legal purchases, rerolls, merges, placements, artifacts, encounters and evolutions. Reject out-of-order actions, stale versions and unknown fields. Reconstruct boards and settle results on the server. Authenticate the caller and make submission idempotent by run, round and sequence. Do not accept a pasted formation as a ranked run.
2. **Defense and invitations.** Store immutable snapshots with rules version, round, level and season. Exclude self-matches, repeats and stale snapshots. Select among similarly strong eligible boards, log the reason for each match and monitor opponent diversity. Count a defense only once per settled match. Require opt-in and expiring single-use invitations with revocation, rate limits and abuse controls. Keep public sharing separate from private records.
3. **Seasons.** Pin the economy, lineup and simulator for the season. Test cross-client replay parity with old and new fixtures before cutover. Freeze closed results, publish the reset schedule and retain replay inputs only for a documented appeal window. Test duplicate submissions, interrupted settlement and rollback before enabling rewards.
4. **Live play.** Start with private lobbies and authenticated, sequenced actions. The server owns deadlines, turn locks, randomness, disconnect policy and final outcomes. Reconnect from snapshots and sequence numbers. Test latency, packet loss, spectator delays, privacy and load before enabling public queues. Keep combat automatic for competition until player-controlled timing demonstrates parity under latency.

## Optional DeepCutsEDH integration

A separate website change could offer opt-in profile achievements, commander discovery, versioned build links and curated strategy references. Start with a read-only commander identifier map. Ask for consent before linking accounts or sharing any player data. Keep local achievements and imported builds separate from verified profile records. Never convert local mastery into combat bonuses or paid advantages.

Before wider release, review [asset provenance](ASSETS.md) and the [asset manifest](asset-manifest.json) against every current printing, credit, model, character, mark, sound, font and library. Confirm current image-provider terms, rights to display and distribute the art, applicability of Wizards’ fan-content policy and permission for any commercial use. Retain required notices and an art-free fallback. Replace or remove uncleared material. A working CDN URL or original model geometry alone cannot establish these rights. Public promotion requires separate owner authorization, website review, exact tested Lab commit, versioned replay evidence and a rollback plan.

## Staged roster expansion

Keep the six commanders, 51 recruits and 24-card expedition pool until the mobile performance checks and manual balance review in the tracker pass. Start in a practice-only branch with two distinct commander engines and eight recruits. Give every proposal a role, a mechanical interaction that the existing roster lacks, a counter, a cost peer and at least two testable partnerships. Check silhouettes at phone scale, source permissions and fallback imagery before adding assets.

For each cohort, freeze old daily and replay fixtures. Compare 24-card draws across all planes and commanders for color coverage, one-mana openings, role distribution and attainable merges. Include deliberate counter-strategies and holdout seeds in addition to the three bots. Require deterministic outcomes across quality levels, migration tests, updated snapshot validation and the same rendering and touch checks as the original roster. Use a new combat version when outcomes change. Repeat toward roughly 30 commanders and 120–150 creatures only while new mechanics still justify their cost.
