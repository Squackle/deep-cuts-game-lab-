# Porting status

Checked against the web game at the commit in `fixtures/SOURCE.json`, on the
14-line crash save with a real Austin forecast.

| Web game | C# | Parity |
|---|---|---|
| `engine.mjs` routes() | `Network` | 23,409 of 23,409 travel times bit-identical, 400 paths identical |
| `engine.mjs` modes, change, adoption | `Engine` | ✓ |
| `engine.mjs` quote, aged, delayed, carMinutes, parkingAt, tile, corridor, metro | `Quotes` | ✓ 154 quotes (every crash save line at both price bases, every mode and construction kind, designs, platforms, old corridors, real lines), 61 aged/delayed, 708 car trips, 3,008 map points, a drawn area (`tools/export-quote.mjs`) |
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
| `engine.mjs` census, commuteNetwork, forecast, board, nearby | `Forecasts` | ✓ 4 forecasts (crash save with and without the trip survey and street walks, sites and parking, fares and a cut): ~101,000 numbers, every stat, zone and station, both with the web game's quotes and end to end with C# `Quotes`. Crash save: C# ~55–90 ms warm, web game ~190–230 ms |

## Web game bug found

A rail line with a leg marked "road" gets a US-price cost of NaN in
`engine.mjs` (crash save lines 5, 7 and 9): `usToday.road` is an array.
The port copies it for parity; fix it in the web game first.

## Not ported yet

In order, since each needs the one before:

1. Map data loading (`zones.json`, `commutes.bin`, `streets.bin`, rails).
2. `growth`, `goals`, `finance`, `property`, `land`, `watch` planner.
3. Saves (read web game saves so players can bring cities over).
4. The game itself: map rendering, input, UI, sound. Rewritten for Unity,
   not ported.
