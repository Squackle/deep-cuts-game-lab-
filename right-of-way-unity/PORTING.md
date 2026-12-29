# Porting status

Checked against the web game at the commit in `fixtures/SOURCE.json`, on the
14-line crash save with a real Austin forecast.

| Web game | C# | Parity |
|---|---|---|
| `engine.mjs` routes() | `Network` | 23,409 of 23,409 travel times bit-identical, 400 paths identical |
| `engine.mjs` modes, change, adoption | `Engine` | ✓ |
| `economy.mjs` | `Economy` | ✓ grants, loans, 48 months of settle, land uplift, intercity |
| `fleet.mjs` | `Fleet` | ✓ 252 estimates, plan, settled, a month of adjust |
| `rush.mjs` | `Rush` | ✓ 448 crowded days, breakdowns, stalls |
| `fares.mjs` | `Fares` | ✓ flat, km and zone ladders, passes, off-peak |
| `market.mjs` | `Market` | ✓ rent rolls, wear, station areas, site markets |
| `works.mjs` build times, progress | `Works` | ✓ 360 build times |
| `service-rules.mjs` | `ServiceRules` | ✓ |
| `goals.mjs` ramp | `Goals` | ✓ |
| `settings.mjs` | `Tune` | defaults only |

## Not ported yet

In order, since each needs the one before:

1. `engine.mjs` census, quote, forecast (~900 lines) with what they read:
   `walk`, `terrain`, `depth`, `curves`, `corridors`, `airports`,
   `operations`, `observed`, `renewal`, `area`, `region` (~1,700 lines).
   Parity target: the whole forecast on the crash save.
2. Map data loading (`zones.json`, `commutes.bin`, `streets.bin`, rails).
3. `growth`, `goals`, `finance`, `property`, `land`, `watch` planner.
4. Saves (read web game saves so players can bring cities over).
5. The game itself: map rendering, input, UI, sound. Rewritten for Unity,
   not ported.
