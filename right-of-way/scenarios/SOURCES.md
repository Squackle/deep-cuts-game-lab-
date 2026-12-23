# Real networks: sources and choices

Two start scenarios (`?real=capmetro`, `?real=via`) begin from each agency as it runs in
December 2026. Routes come from scenarios.py; money from scenario.mjs. All money in $M.

## Routes (scenarios.py, rebuilt in CI by right-of-way-scenarios.yml)

- CapMetro GTFS schedule, Mobility Database copy mdb-150 (producer: data.texas.gov).
- VIA GTFS schedule, Mobility Database copy tld-217.
- One game line per route: the busiest stop pattern in its main direction, drawn along
  the feed's shape. `every` is the average minutes between trips on a Wednesday from
  6 am to 7 pm. Routes with fewer than 6 daytime trips (peak-only expresses) are left out.
- Local buses keep a stop about every 1 km (real stops are 250 to 400 m apart; every stop made a VIA forecast take half a second); MetroRapid,
  Primo and MetroRail keep every stop.
- Modes: MetroRapid 800/801/803/837 and Primo 100/102/103 run as BRT; MetroRail Red Line
  as Regional; everything else as Bus. Real routes may run as rarely as hourly.

## Money

| | CapMetro | VIA |
|---|---|---|
| Cash | 445.3: FY2027 approved budget, beginning fund balance | 406.4: FY2025 annual report, unrestricted cash |
| Debt | 0: no outstanding debt (budget and financial transparency page) | 284: bonds payable 9.3 + long-term obligations 274.7 (FY2025 annual report; may include leases) |
| Sales tax a month | 35.52: FY2027 sales tax 426.2 a year | 26.99: FY2025 net sales tax 272.7 + new 1/8 cent 51.2 (FY2027) |
| Paratransit a month | 8.77: 21.2% of FY2027 operating costs 497.0 | 6.78: 21.2% of FY2027 operating budget 383.8 |
| Base fare | $1.25 ($1.50 from Jan 10 2027); MetroRail $3.50 | $1.30 |

Paratransit share: demand response plus vanpool over total operating costs in each agency's
2024 NTD profile (CapMetro 82.7 of 390.4; VIA 55.7 of 262.6). The game runs fixed routes itself.

No grant: neither agency starts in debt it can't carry, so the one-time grant idea isn't
needed. Ride and build grants still follow the game's rules; milestone and challenge
rewards are off.

## Riders (engine.mjs census(), region.py trips(), trips.bin)

- Commuters: Census LODES 2022 home to work links, 1.6 trips a weekday.
- Riders with no car: share of workers (ACS B08141) and of households (ACS B25044) with no
  vehicle, per tract. They compare transit with a trip 55 minutes worse than driving, so
  most of them ride where transit serves them at all.
- Errand trips (shops, school, doctor): 0.6 for each commute trip, times the home tract's
  rate (people per worker, lower median income from B19013, college students from B14001)
  and the destination's draw (its share of LODES jobs in retail, food, schools, health care
  and leisure against the region's 43.9%).
- Rides count boardings, like the NTD: a trip with a change is two rides; fares are paid once.
- Calibration (Dec 2026, start of each scenario): CapMetro about 89.6k weekday boardings
  against about 85k real; VIA about 92.6k against 96.5k (FY2025 average weekday).

## Known gaps
- Game bus running costs ($155 a vehicle hour) sit near VIA's real $147 and below
  CapMetro's $211 (2024 NTD).
- Not modeled yet: MetroAccess/VIAtrans service itself, Pickup and VIA Link zones, VIA's
  Green Line (opening April 2028) and Project Connect light rail under way, CapMetro's
  freight rail income (5.4 a year).

## Links

- CapMetro FY2027 approved budget: https://www.capmetro.org/docs/default-source/about-capital-metro-docs/financial-transparency-docs/annual-budgets-docs/fy2027-approved-operating-and-capital-budget-capmetro.pdf
- CapMetro financial transparency: https://www.capmetro.org/financial-info
- VIA FY2025 annual report: https://www.viainfo.net/wp-content/uploads/2026/04/FY-2025-ACFR-V5-Web.pdf
- VIA FY2027 budget (TPR, Oct 6 2026): https://www.tpr.org/news/2026-10-06/vias-767m-budget-adds-bus-shelters-new-via-link-zone-in-stone-oak
- NTD 2024 agency profiles: https://www.transit.dot.gov/sites/fta.dot.gov/files/transit_agency_profile_doc/2024/60048.pdf (CapMetro), https://www.transit.dot.gov/sites/fta.dot.gov/files/transit_agency_profile_doc/2024/60011.pdf (VIA)
- Mobility Database: https://mobilitydatabase.org/feeds/gtfs/mdb-150
