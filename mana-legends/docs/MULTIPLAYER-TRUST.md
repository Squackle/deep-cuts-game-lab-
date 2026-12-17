# Mana Legends: multiplayer trust boundary (2.2 audit)

Mana Legends' online parts are **asynchronous and unranked**. Nothing in the game is live play against another person, and nothing it records is a verified competitive score. The UI says so wherever another player's board or the leaderboard appears. 2.2 did not add any server code, tables, bindings or Cloudflare infrastructure. This page records what the existing Lab functions (`functions/api/mana-legends/*`) trust and what they do not.

## What happens

1. After each expedition fight the client posts its board (`POST /api/mana-legends/snapshot`): round, level, units, commander, plus a random per-browser player id and run id. There is no account, email or name.
2. In the shop the client may ask for an opponent (`GET /api/mana-legends/opponent`). The server returns a board another browser recorded earlier at a similar round and level, with a match id and seed. The UI labels it "recorded" and the results screen says it was not live play.
3. After the fight the client reports the match (`POST /api/mana-legends/result`). The server loads both stored boards and **re-runs the fight itself** with `simulate()` (same module as the client) and the stored seed. The winner the client claims is ignored.
4. The Lab leaderboard (best round and wins per anonymous id, optional display name) has its own Leaderboard tab, labelled unranked. Since 2.8 the client may pass its own anonymous player id (`GET /api/mana-legends/leaderboard?playerId=`) to learn its own position. The response marks that row `you: true` and returns `me` (name, best round, wins, position), but it never returns any player id. A board may also carry an optional cosmetic `skin` id. The server keeps it only if it names a known board color, and the fight replay ignores it.
5. Finished runs send an anonymous balance summary (`POST /api/mana-legends/balance`). The server rejects any payload that looks like personal data.

## What the server verifies

- Board shape and legality: known card ids, stars 1–3, cells on the board, no duplicate cells, no more creatures than the level allows, round 1–16, level 2–7, size caps.
- Fight outcomes: replayed server-side from stored boards. A client cannot claim a win the boards do not produce.
- Rate limits per key in the Lab's own `mana_rate` table, and snapshot retention limits.
- Display names are sanitized and length-capped.

## What it cannot verify (why it stays unranked)

- **Whether a board was reachable.** The server does not replay the shop: it cannot tell whether that player could have afforded those creatures, stars and that level by that round. A modified client can post a stronger board than the economy allows.
- **Identity.** Player ids are random strings kept in the browser. Clearing storage makes a new player, and nothing stops one person from using many ids.
- **Which client sent it.** No attestation. Rate limits slow automated posting but do not prevent it.

Because of these limits the leaderboard is a Lab curiosity. It must not be promoted to the main site or treated as a score of record. The main site's verified leaderboards are a separate system that this Lab does not write to.

## What 2.2 changed at the boundary

- **Practice mode** never posts snapshots, never requests recorded opponents, never reports results and never sends balance data.
- **The round 8 boss** is always the local AI, so the boss fight never depends on a recorded board.
- **The rules changed** (Korvold's death bonus) along with `rulesVersion` (`mana-legends-2.2.0-diorama`). Stored snapshots are rules-independent boards, and the server always replays with the module it is deployed with. So client and server stay consistent as long as they deploy together, which Cloudflare Pages does.
- **Profile, achievements, shards and the Planar Gate** are local to the browser (`localStorage`) and never sent anywhere. Cosmetics never reach `simulate()`.
- **The UI** labels recorded boards "recorded", says the results came from a board recorded earlier and not live play, and titles the leaderboard "unranked".

## Before anything here could become competitive

It would need server-side replay of the whole run from its seed and action log (shop, rerolls, buys, merges, placements), authenticated identities from the main site, and website-developer review. Those belong to the main-site promotion process in `docs/MAIN-SITE-PROMOTION.md`. They are not part of this Lab release.

## What 2.5 changed at the boundary

- `pickOpponent` (shared by the opponent function and the client) only serves recorded boards whose commander is a known commander. Boards recorded by older clients without one stayed in the pool and left the enemy dais empty. The client's `applyOpponent` also ignores any offer without a commander and keeps its AI opponent. No tables, bindings or infrastructure changed.

## What 2.7 changed at the boundary

- Boards may carry equipment (`unit.gear`) and relics (`relics`). `validateBoard` accepts only known artifacts, each piece once, and no more than one artifact per Cache opened by that round (`artifactAllowance`: one from round 3, two from round 5, three from round 7). The stored snapshot keeps them, and the server replays fights with them, so a client cannot claim an equipment effect its board does not carry.
- As with creatures, the server cannot tell whether a player was offered those artifacts by its seeded Cache. A modified client could post any three it likes within the allowance. Recorded fights stay unranked for the same reason as before.
- Fights can now create tokens and Treasure. Both come from `simulate()` itself, so the server's replay produces them too. Treasure only changes the next round's income on the client, which the server does not track.
- Balance reports carry each creature's equipment in its `items` list and the run's relics in the board's `items`, checked by `validateBalance` (at most one equipment per creature and three relics). They use the existing `items_json` column; no table, binding or route was added.

## What planes, streaks and the Daily expedition changed at the boundary

- A board may carry a `plane` id (`autobattler/planes.mjs`). Three planes change combat: Innistrad (the first creature to die on each side returns at half life), Theros (+10% attack for creatures sharing their commander's colors) and Dominaria (+15% life for a side facing the boss, which only the local AI ever is). Each twist applies to the creatures of the board that carries it. `validateBoard` keeps a known plane and drops anything else, so the stored snapshot replays with the same twist on the server. A board without a plane fights exactly as before.
- The plane comes from the run's seed, which the server never sees, so it cannot tell whether a board's plane is the one its run rolled. A modified client could post any of the six. Recorded fights stay unranked for the same reason as before.
- Ravnica, Zendikar and Kamigawa, and the streak bonus (+1 mana for 2-3 wins or losses in a row, +2 for 4 or more), change the shop phase only. `plausible.mjs` counts the extra mana (one a round for the plane, two for the streak) and the cheapest Level up (3 on Kamigawa) in its upper bounds, and the balance summary's purchase ceiling uses the cheapest reroll (1 on Ravnica), so a real board from any plane still passes.
- The Daily expedition is offline like Practice: it never asks for a recorded opponent and never posts a snapshot, a result or a balance summary. It has no leaderboard and is not a revival of the retired Daily Ritual competition. No table, binding or route was added.
