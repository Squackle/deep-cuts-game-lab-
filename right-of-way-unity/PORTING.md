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
| `terrain.mjs` | `Terrain` | ✓ 2,002 heights, 4,378 ground works on real Austin elevation |
| `depth.mjs` | `Depth` | ✓ levels, ramps, portals on 56 lines |
| `curves.mjs` | `Curves` | ✓ 2,198 bends, 595 slowdowns (within 1e-9: V8 and .NET trig differ in the last bit) |
| `renewal.mjs`, `observed.mjs` | `Renewal`, `Observed` | ✓ 210 line-months, 40 CapMetro routes |
| `walk.mjs` | `Walk` | ✓ 1,955 walkshed cells on real downtown streets |
| `corridors.mjs`, `rail-sections.mjs` | `Corridors` | ✓ 96 sections, 3,766 corridor lookups, freight fees |
| `airports.mjs` | `Airports` | ✓ runways, grounds, 3,600 serve checks (map layers not ported) |
| `operations.mjs` parking | `Operations` | ✓ 41 garages over 12 cases |
| `area.mjs`, `region.mjs` | `Area`, `Region` | ✓ Austin default and a drawn area |

## Not ported yet

In order, since each needs the one before:

1. `engine.mjs` census, quote, forecast (~900 lines). Everything they
   read is ported. Parity target: the whole forecast on the crash save.
2. Map data loading (`zones.json`, `commutes.bin`, `streets.bin`, rails).
3. `growth`, `goals`, `finance`, `property`, `land`, `watch` planner.
4. Saves (read web game saves so players can bring cities over).
5. The game itself: map rendering, input, UI, sound. Rewritten for Unity,
   not ported.
