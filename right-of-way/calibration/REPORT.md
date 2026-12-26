# Right of Way calibration

30 of 47 comparisons within 25%. 0 beyond 50%. Largest absolute error 48.5%.

Each cell shows **game / observed (signed error)**. Construction uses the named segment. Operations use the entire agency mode. See scope and sources below.

|Project | Weekday boardings | Capital $M 2026 | Months | Farebox % | $/vehicle-hour |
|---|---:|---:|---:|---:|---:|
|Austin Red Line|1340 / 1800 (-25.6%)|109.61 / 162.79 (-32.7%)|43 / 54 (-20.4%)|2.69 / 3.38 (-20.3%)|1265.29 / 1125.33 (+12.4%)|
|Austin MetroRapid 801 + 803|77984 / 79800 (-2.3%)|55.68 / 55.75 (-0.1%)|24 / 24 (0.0%)|4.71 / 4.47 (+5.3%)|202.56 / 210.52 (-3.8%)|
|San Antonio Primo 100|83909 / 90900 (-7.7%)|49.53 / 96.20 (-48.5%)|14 / 10 (+40.0%)|4.27 / 6.59 (-35.2%)|177.29 / 146.91 (+20.7%)|
|Seattle Link 1 · U-Link|120142 / 98300 (+22.2%)|3617.70 / 2598.80 (+39.2%)|59 / 84 (-29.8%)|12.20 / 11.95 (+2.1%)|630.53 / 664.89 (-5.2%)|
|Portland MAX · Eastside|91780 / 73900 (+24.2%)|828.14 / 656.60 (+26.1%)|48 / 36 (+33.3%)|9.34 / 7.94 (+17.6%)|384.99 / 464.84 (-17.2%)|
|Minneapolis METRO Blue|62014 / 44600 (+39.0%)|930.29 / 1294.67 (-28.1%)|43 / 36 (+19.4%)|13.65 / 13.10 (+4.2%)|324.39 / 373.34 (-13.1%)|
|Denver RTD · West|47885 / 37800 (+26.7%)|1154.33 / 840.08 (+37.4%)|45 / 60 (-25.0%)|7.08 / 5.40 (+31.1%)|340.17 / 311.28 (+9.3%)|
|Charlotte LYNX Blue · South|25583 / 21600 (+18.4%)|745.53 / 767.01 (-2.8%)|39 / 33 (+18.2%)|10.56 / 7.62 (+38.6%)|584.14 / 549.13 (+6.4%)|
|Houston Red · initial|48794 / 42200 (+15.6%)|565 / 586.43 (-3.7%)|36 / 36 (0.0%)|1.98 / 2.64 (-25.1%)|461.79 / 397.61 (+16.1%)|
|Minneapolis METRO Green|shared|892.75 / 1371.50 (-34.9%)|40 / 48 (-16.7%)|shared|shared|

## Before → after, signed error

|Project | Boardings | Capital | Months | Recovery | Operating rate |
|---|---:|---:|---:|---:|---:|
|Austin Red Line|+398.4% → -25.6%|+2188.7% → -32.7%|+13.0% → -20.4%|+1308.4% → -20.3%|-13.8% → +12.4%|
|Austin MetroRapid 801 + 803|-4.5% → -2.3%|+2070.1% → -0.1%|-4.2% → 0.0%|+75.3% → +5.3%|-16.5% → -3.8%|
|San Antonio Primo 100|-7.7% → -7.7%|+282.7% → -48.5%|+60.0% → +40.0%|-25.3% → -35.2%|+16.8% → +20.7%|
|Seattle Link 1 · U-Link|-13.6% → +22.2%|+39.2% → +39.2%|-29.8% → -29.8%|+254.5% → +2.1%|-17.3% → -5.2%|
|Portland MAX · Eastside|-21.4% → +24.2%|+280.6% → +26.1%|+33.3% → +33.3%|+272.0% → +17.6%|+18.3% → -17.2%|
|Minneapolis METRO Blue|-25.9% → +39.0%|+54.8% → -28.1%|+19.4% → +19.4%|+142.4% → +4.2%|+47.3% → -13.1%|
|Denver RTD · West|-58.9% → +26.7%|+153.8% → +37.4%|-25.0% → -25.0%|+68.0% → +31.1%|+76.7% → +9.3%|
|Charlotte LYNX Blue · South|-47.8% → +18.4%|+101.7% → -2.8%|+18.2% → +18.2%|+151.9% → +38.6%|+0.2% → +6.4%|
|Houston Red · initial|-51.7% → +15.6%|+118.6% → -3.7%|0.0% → 0.0%|+204.1% → -25.1%|+38.3% → +16.1%|
|Minneapolis METRO Green|—|+25.9% → -34.9%|-16.7% → -16.7%|—|—|

## What is tested

This is a retrospective calibration, not independent validation or a capital budget. Ten lines or project groups share nine operating comparisons. The Minneapolis Blue row carries the combined Blue and Green totals. The Green row adds only capital and time. The Austin and San Antonio bus rows compare **all scheduled bus service**, not individual rapid routes. APTA and NTD aggregate operating data cannot establish route-level accuracy.

Run from the repo root with Node 24. The first command needs GitHub CLI access to the five area releases. The second uses only checked-in data.

```sh
node right-of-way/calibration/run.mjs /tmp/row-packs --download
node --test tests/right-of-way-calibration.test.mjs
```

The runner checks SHA-256 over the six ordered input files per area in run.mjs. It never modifies an area. If a release changes, review the new geometry and data before replacing the digest. Each geography runs in a fresh process. The runner uses the live census, street walks, commute and errand assignments, crowds, vehicle wear, traffic feedback, delays and fares for **120 monthly forecasts** on a fixed timetable. Month 120 is the comparison. The network is already open. No growth, player actions, grant spending, construction cash flow, renewal or insolvency is simulated. Cost and duration come separately from the engine's US quote and construction clock. No terrain, land assembly, water feasibility or environmental review is inferred from GTFS. These are operating paths, not engineering designs.

The starting revision was f59c0a6. before.json records the original engine on the same paths using the earlier map packs, with original train-hour accounting, new guideway quotes and unrestricted regional access. results.json is the current output. The fast tests exercise live Texas demand and pricing, the stored full-run limits and report reproducibility. The calibration workflow also downloads and checks all six packs for a live one-month replay of every system. Error is 100 × (game / reference − 1). Missing observations do not pass or count as comparisons.

## Data and assumptions

- [benchmarks.json](benchmarks.json) contains URLs, years, amounts and agency IDs. Substitute the year and five-digit ID in its APTA and FTA URL templates. Weekday boardings use Q4 2024 APTA, with Q4 2019 for context. Operating expense per revenue vehicle-hour and fare revenue divided by operating expense use 2024 NTD. They are not passenger counts, profits or cost per train. APTA commuter rail maps to NTD hybrid rail in Austin. Agency reporting boundaries can differ, including streetcars in Charlotte.
- Texas uses the two [game starts](../scenarios/SOURCES.md). Other systems use the rail routes in [alignments.json](alignments.json), including connecting lines. Each feed records the source URL, date and ZIP hash. To refresh, run `python3 extract.py DIRECTORY` here with ZIPs named by numeric feed ID. The hosted latest ZIPs change. The committed extracted data pins the paths. A representative Wednesday direction and modal stopping pattern are simplified to 6 m. Headway is 780 minutes divided by starts between 06:00 and 19:00. Station counts include endpoints. The schedule fields describe the current path within the historical endpoints, not opening-day station counts. MetroRapid covers 801 and 803 in parallel. Route km count their overlap twice. Project extents use zero-based inclusive stop indices. Newer schedules, station closures and later extensions differ from 2024, especially in Seattle and Denver. Listed fleet capacities are sample reported cars or buses, not train capacities or overrides of the game's crowd model.
- US prices use millions. January CPIAUCSL in the cost year to November 2026 (337.196) is a purchasing-power proxy, not a civil works index. Denver is the FTA West Corridor sum in 2011 base dollars, not a verified nominal outturn. Green uses a budget. Austin Red starts at vehicle procurement, Charlotte uses groundbreaking to launch, and most durations have only year precision. VIA is the [2012 $65M budget](https://www.ksat.com/news/via-primo-project-under-construction), not a final cost. Its 10 months run from the start of station construction in February to service in December. This excludes advance vehicle procurement.
- The [Transit Costs Project](https://transitcosts.com/data/) figures are entire projects in 2025 PPP millions/km. Chicago Orange and Malmö include structures. Lausanne and Geneva include both tunnels and elevated sections. Oslo Løren includes a cut-and-cover section. Odense tram and the shared road/rail Øresund bridge are additional local-currency examples. TCP does not isolate a Nordic elevated or cut-and-cover unit rate here. Do not interpret mixed lines as pure methods. The FTA 2026 item rows give US cut-and-cover, boring and bridges in their stated base years, **excluding** other project costs. Divide dollars by linear feet and 304.8 for millions/km. Portland–Milwaukie includes the Willamette crossing with other bridges. The separate Tilikum Crossing contract gives a water-specific comparison at 2010 prices. These comparisons do not change water rules.

## Model changes and their limits

- Real commuter rail uses the game's local rail access radius of 1,100 m and walks at 80 m/min on the street graph. The previous 2,200 m straight-line access at 150 m/min let riders drive at both ends even with connecting buses. The new radius was selected in calibration. Existing entrances and bike hubs add their standard distances.
- In rail-only imports, missing feeder buses caused large undercounts. Model a feeder option up to 3 miles (4,828 m), with a 10-minute access walk, half a 30-minute headway, the existing 2-minute transfer and 19 km/h bus speed with 1.3 street detour. These are scenario assumptions using game rates, not measured service. The outer limit borrows the [FTA nonmotorized access radius](https://www.federalregister.gov/documents/2011/08/19/2011-21273/final-policy-statement-on-the-eligibility-of-pedestrian-and-bicycle-improvements-under-federal-transit). This approximation can cross barriers. It is disabled where actual feeder lines exist.
- Unedited scheduled service uses the 2023 NTD accounts in benchmarks.json. Allocate annual vehicle hours by fleet count and divide by 12. Inflate hourly expense by January 2024 / January 2023 CPI (309.698 / 300.420).
- For new agency starts, allocate 2023 fare receipts over the opening model boardings for the agency mode (22 service days × 12 months). Cap collections at the lower of the posted fare and 2023 receipts per boarding. A weekday model that misses riders must not inflate their fares. Freeze that fraction once. Revenue then varies with rides and ticket prices. This reconciles a weekday-only model with annual cash receipts including passes and transfers. Where the receipts cap binds, the first month tests a prior-year revenue baseline against 2024. Ridership itself is unchanged. Existing saves keep their original assumptions and edited routes or timetables lose the prior rate. The refreshed results use the downtown locations in packs.json.
- Historical US light rail surface projects use an ordinary least squares fit of observed all-in millions per alignment km on opening year for Eastside, Hiawatha, West, South and Houston initial. The rounded fit is 45.04 + 0.736 × (year − 2000), bounded to 1986–2013. Green is out of fit. Mixed segments and shared stations limit accuracy. U-Link retains the ordinary deep price. Do not extrapolate the fitted prices to new construction.
- Street-running BRT uses the [FTA Austin study](https://www.transit.dot.gov/sites/fta.dot.gov/files/docs/funding/grant-programs/capital-investments/115406/2018-texas-austin-metrorapid-brt.pdf) at $0.41M/mile excluding fleet and $0.59M per bus in 2014, with 40 buses in Austin and 16 in San Antonio. VIA’s 2012 accounts describe two new transit centers. Each uses the 2012 FTA Hartford busway major terminal rate of $9.948836M. For mixed traffic the existing 9 months of setup plus 4 paired stops/month approximates Austin’s 59 stop pairs in 24 months across both branches. Austin is the training example, not an independent validation. Existing freight upgrades use FTA Northstar 2006 ballasted track and at-grade station costs × 337.196 / 199.300 ($0.805M/km and $3.33M/station), plus the existing $9M × 1.3 per scheduled regional vehicle. Existing track uses the game’s 30% reuse time saving. This applies to setup too, which can underestimate delivery from fleet procurement. Historical prices require explicit project metadata. The player-facing new-build and European tables are unchanged.
