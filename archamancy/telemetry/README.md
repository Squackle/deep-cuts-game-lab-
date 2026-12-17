# ARCHEMANCY Balance Center

The Game Lab owns the dashboard at `/archemancy/balance/`. When the Lab service binding is configured, the ARCHEMANCY main menu shows a Balance Center link. That link opens the protected route and starts on Game Lab Runs. Main Site Runs shows production submissions, and All Sources keeps cross-environment comparisons and historical imports available. A dedicated D1 stores anonymous, client-reported observations. Game Lab and a future production relay can submit to the same private Worker. The database and its contents remain outside profiles, payments, authentication, achievements, and score verification.

## Current status

Cloudflare has an empty, unbound D1 named `archemancy-telemetry`. The checked-in Worker configuration keeps ingestion off and disables public Worker and version URLs. Local migrations and synthetic tests use isolated storage. The canonical Lab has no Balance Center binding or owner Access policy yet. The production site has no telemetry integration.

## Data and consent

Players opt in using the Game menu. Automatic submission captures victories, defeats, the end of an endless run, and battles that are replaced or restarted after wave one begins. Closing the browser preserves a resumable run. A disappeared tab alone gives no reliable abandonment signal. Sandbox battles are excluded from automatic collection.

Each run has a random ID, with no cross-run player ID. The queue retains at most 16 reports and approximately 1 MB in the browser, for up to seven days. It backs off after network and transient HTTP failures. Opt-out clears pending submissions. Manual JSON export continues to work with either preference. The ingestion/import validator drops the manual report's client metadata, including browser strings, screen details, and error traces. The automatic report includes only a coarse device category. The service hashes sanitized historical reports for deduplication. A historical report's import time is stored separately from any timestamp the report already provides.

Runtime writes use the source fixed by the Pages deployment and carry the `unverified` designation. The Lab and production relays are submission paths for untrusted browsers. Origin checking limits cross-site browser requests. It provides no evidence that a report came from a genuine play session. Runs are separated by source and deduplicated within that source.

## Local verification

Use Node 24 and Wrangler 4.169.1, the version used for this configuration. Keep the CLI installation and local persistence outside the Lab source tree.

```sh
node --test archamancy/tests/*.test.mjs
wrangler d1 migrations apply DB --config archamancy/telemetry/wrangler.jsonc --local
wrangler deploy --config archamancy/telemetry/wrangler.jsonc --dry-run
wrangler dev --config archamancy/telemetry/wrangler.jsonc --local --var TELEMETRY_ACTIVE:yes
```

A local Worker has no Access credentials. Synthetic tests exercise the signed Access path separately from the dashboard fixture. Never bind an isolated QA environment to the central D1. Use its own database, source label and exact allowed origin.

## Activation sequence

1. Verify local checks and coordinate the branch with the ARCHEMANCY and Cloudflare owners. Confirm the database ID in `wrangler.jsonc`, leave it outside profile and score systems, and apply the tracked migration to that database with `wrangler d1 migrations apply DB --config archamancy/telemetry/wrangler.jsonc --remote` in the authorized account.
2. Configure a Cloudflare Access application scoped to the Lab balance route and its subpaths on the intended Lab hostname. Keep ordinary game and Lab playtest pages reachable under their existing policy. Verify Pages hostname support before changing Access. If path scoping on the existing Pages hostname is unavailable, involve the Lab infrastructure owner to choose a Lab-only custom hostname before enabling either route. Never reuse the public website's Access application. Confirm the Access Application Audience, team issuer and owner/admin email allowlist through the private account tools.
3. Deploy the Worker with `workers_dev` and preview URLs disabled and no public route. Configure `ACCESS_ISSUER`, `ACCESS_AUDIENCE` and `OWNER_ALLOWLIST` through private Worker configuration. `OWNER_ALLOWLIST` is a comma-separated list stored as a secret. Check that the Worker rate-limit namespace is unique in the account. Bind `ARCHEMANCY_TELEMETRY` as a service binding on the canonical Lab Pages deployment and set its server variable `ARCHEMANCY_TELEMETRY_SOURCE=lab`. Leave preview bindings empty unless a separate QA rollout is authorized.
4. Verify that anonymous Lab visitors can play, unauthorized users cannot load any dashboard response, authorized admins can sign in and use imports and exports, and unrelated routes still work. Start with isolated fixtures. After deciding the retention period, switch `TELEMETRY_ACTIVE` to `yes` in the authorized Worker configuration and confirm one opted-in submission reaches the expected source.
5. The production website developer can use [the ingestion-only Pages adapter](integration/production-page-function.js) in a separate promotion PR. Copy the client collector and engine instrumentation through the normal Lab source promotion process. Omit the Lab menu link, its capability endpoint, and the dashboard endpoints from the production package. Mount the adapter only at the gameplay submission route, set the approved exact `PRODUCTION_ORIGIN` on the Worker, and bind the service. Confirm the public site serves no balance route, assets, administrative navigation, exports, or read endpoint. Finish this check before enabling the public game.

Cloudflare Access responses and owner email stay at the authentication boundary. The Worker verifies the signed JWT issuer, audience, expiry, and email allowlist on every owner request. Responses are private/no-store and include noindex headers and an asset-only CSP. Queries use bound parameters. The Worker limits request size and shape before storage, and filters every page. Ingestion has a per-location edge rate limit before parsing, and a database-backed limit of 240 accepted requests per minute per source. These anonymous limits protect capacity. They also mean bursts and deliberate misuse can delay legitimate reports. Review provider rate-limiting or bot controls on the submission route before high-volume activation.

## Balance metrics added in 13.92

Each report's `telemetry` block now also carries these groups. Older reports simply lack them.

| Field | Meaning |
| --- | --- |
| `tierDamage` | Damage by tower kind and the tier it had when the hit landed, keyed `kind-tier` (for example `pyre-3`). |
| `spellDamage` | Damage by individual spell (already present; Pyroclasm burn counts under `flame`). |
| `debuffDamage` | Extra damage that only happened because the target was cursed (`curse`) or Deathmarked (`mark`). |
| `overkill` | Damage beyond what killing blows needed, by source (`tower`, `spell`, `commander`). |
| `crowdControl` | Enemy-ticks spent rooted (`rootTicks`) or slowed (`slowTicks`); 10 ticks = 1 second. Bosses ignore roots and are not counted as rooted. |
| `bossAbilities` | Boss ability activations and warnings, keyed `boss-ability`. |
| `towers[].paybackSeconds` | Mana Groves only: seconds from building until the grove had earned back everything invested in it. |
| `towers[].activeCombatTicks` | Enemy-in-range time for each tower (already present). |
| `frameMs` | Client frame-time percentiles while a wave is running at speed: `frames`, `p50`, `p95`, `p99` (1 ms buckets). |
| `actionLog` | The last 1,500 accepted player commands with their simulation tick (`t`). With the seed, map and rules version this replays the run deterministically. |
| `waveBasis` | States that `telemetry.waves` is keyed by the wave an enemy came from, while `waveHistory` holds chronological completion snapshots. Under Onslaught overlap, a wave's enemies can still be alive after later waves complete, so the two must not be mixed. |

## Export and external agent integration

Owners can download the selected page of filtered JSON, a section CSV, or a structured Balance Report. The latter includes filters, distinct rules versions, coverage, observed signals, sample limits and the optional second cohort. Raw JSON is paginated in sets of 15 and complete within each returned report. Historical import accepts up to 20 files or payload records, under 1 MB per batch. Unsupported and duplicate records are reported individually. Older reports retain their original game version and any known fields. Missing measurements remain absent.

The external integration is optional and disabled until a reader credential is configured. Generate a random 32-byte or longer base64url value using a password manager or a cryptographic generator. Store the value only in the agent's approved secret store. Set its lowercase hexadecimal SHA-256 digest as the Worker's `ANALYTICS_TOKEN_HASH` secret. Use an edge Access service-credential policy for the exact feed path where available. An exact-path bypass may also be configured for the feed if the owner accepts bearer-only protection there. The Worker still requires its own reader credential. The rest of the Balance Center remains under the owner policy.

| Request | Contract |
| --- | --- |
| `GET /archemancy/balance/api/feed?after=0` | Pass `Authorization: Bearer <reader secret>` and any required Access service headers. A successful response includes `schema`, `filters`, `runs`, `next` and `hasMore`. |
| Incremental reads | Save `next` only after processing a page successfully. Resume from it using the same filters. Use a separate cursor per filter set. Server sequence represents arrival order. |
| Scope | Feed only. Defaults to Lab and production records. Specify the source explicitly to review a separate dataset. Every record is unverified. |
| Revocation | Remove or rotate the digest and revoke the Access service credential. Check that the old credential returns an authorization failure on the feed. |

An external agent can periodically poll the scoped feed, compare the same mission, difficulty, progression and rules versions, and cite run counts and observed intervals in a human review. No external agent, schedule or credential is provisioned here.

## Investigation guide

| Hypothesis | First filters and evidence |
| --- | --- |
| Inferno Cannon splash and burn, early-wave overlap | Compare the same map and difficulty with and without early calls. Check direct damage, secondary splash and burn by tower, and damage to enemies from each originating wave. |
| Pyre Battery efficiency | Compare investment, lifetime and active-window DPS, upgrade timing, and the available ground and air targets. |
| Bomb Brigade, Funeral, Undead Legion, Sacrificial Altar and Korvold | Compare death damage, troop production and losses, casts, sacrifice and soul mana, and commander survival. Per-enchantment causal attribution needs controlled follow-up playtests. |
| Torbran | Passive damage reports the difference in applied damage after resistance and overkill caps. It is part of the tower's contribution and must not be added to the total. |
| Hex Sanctum, Warden and anti-air counterplay | Filter by tower or mono color. Inspect leak and resistance breakdowns, targeting priority, air damage and the available counters before and during the first leak. |
| Vent Watch and late run reserves | Compare the same mission and rules version by difficulty. Inspect defeat wave, first leak, wave mana and income sources. |

The dashboard counts the whole cohort from indexed run metadata and uses the latest 40 matching reports for detailed observations to bound memory. JSON-based filters can scan report rows to establish cohort membership. Filter to a date window or a narrower cohort for comparisons, and use the paginated reader for a full-window dataset. Automated flags are descriptive or report observed win-rate intervals. They never change rules. Tower metrics summarize observed builds and omit unmeasured historical fields. Active-window DPS includes time the tower was built during active waves, including time spent idle. Wave damage and leaks follow the enemy's originating wave. Spending, reserves and several existing report counters represent the shared timeline when waves overlap. Exact attribution for every enchantment, support effect, and multi-effect chain remains incomplete. Patch comparisons preserve rules-version boundaries and do not establish causation.

## Retention, costs and recovery

The daily cleanup expires raw records older than 90 days and prunes short-lived quota buckets. Tune retention before scaling. Run volume, bytes stored per report, account-wide included usage and scan frequency determine the bill. These are planning estimates at 40 KB per report, including a storage margin, under evenly distributed traffic.

| Runs per month | 90-day storage | Suggested deployment and monthly cost |
| ---: | ---: | --- |
| 1,000 | 0.12 GB | About $0 incremental if the Free plan's capacity and CPU limits are available. |
| 10,000 | 1.2 GB | Use 30 days (~0.4 GB) on Free if actual row sizes fit. For 90 days use Workers Paid, starting at $5 for an account that does not already subscribe. |
| 100,000 | 12 GB | This exceeds the 10 GB single-database limit. Use about 30 days (~4 GB) on Paid and export long-term numeric aggregates. About $5 platform minimum if account quotas are available. At 45 days (~6 GB), storage beyond the included 5 GB would add about $0.75 per month. |

Allow roughly 15 D1 row writes per run for inserts, indexes, quota updates and eventual expiration, or about 1.5 million monthly row writes at 100,000 runs. Account for retry duplicates and edge requests separately. Use the account's D1 size and row metrics to adjust estimates, particularly for long Endless reports. Provider references are [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/), [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) and [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/).

For outages, set `TELEMETRY_ACTIVE=no` to pause intake and allow local retry. Remove the Pages service bindings to disable all routes, or remove the owner/reader access scope independently. Roll back the Worker or Lab code to the prior verified release. The D1 migration is additive and rollback preserves data. Before an authorized destructive migration or recovery, snapshot the database using D1 Time Travel and export to approved private storage if retention policy permits. Access logs, raw reports and any backups must stay private. Use 7-day Free or 30-day Paid Time Travel for short recovery, and validate restores in isolation before switching a live binding. Raw exports must follow the same expiry policy as the database.
