# Right of Way: where the build costs and times come from

Checked Dec 23 2026. Prices are in US dollars. Laws are left out on purpose:
the game shows what transit can cost when it is built the way the cheapest
high-wage countries build it, so it can be used to argue for changing how US
agencies build.

## Build costs: high-wage Europe by default

The game's prices follow the Nordic countries and Switzerland. They pay high
wages and have strong labour laws, and still build for a fraction of US
prices. The Transit Costs Project puts the gap down to how projects are run,
not to wages: agencies there keep experienced engineers in-house, use standard
designs, and build stations no bigger than the trains need. In New York,
design and management consultants came to 21% of construction costs, against
5–10% in France and about 10% in Italy and Istanbul. Labour is 40–60% of hard
costs in New York and 19–30% in Sweden, Italy and Turkey.

| Work | Real figures (all-in, per km) | Game (per km, before fleet) |
| --- | --- | --- |
| Tram / light rail at ground level | Odense 14.5 km for DKK 3.3bn, about $33M/km (opened 2022). Aarhus 12 km new track for DKK 2.4bn, about $34M/km (2013–2017) | $30M/km + $3M a stop |
| Cut-and-cover | Oslo Løren line about $90–110M/km | +$60M/km, +$14M a stop |
| Deep tunnel | Helsinki West Metro $115M/km, Stockholm metro extensions $130M/km, Copenhagen City Circle $220M/km, Oslo Fornebu $330M/km | +$115M/km, +$32M a stop (about $180M/km all-in) |
| Viaduct | Few Nordic examples; about half a tunnel's cost (estimate, not re-checked) | +$35M/km, +$7M a stop |
| Regional rail | Alon Levy lists Danish double track at $4.6M/km and Swedish high-speed plans at $14M/km; new lines with stations and structures run higher (game errs dear) | $22M/km + $10M a station |
| High speed | European new lines about $25–45M/km (not re-checked) | $35M/km + $60M a station |
| BRT | Busways with stations, roughly $5–15M/km (not re-checked) | $9M/km + $0.8M a stop |

Portals and ramps between levels were cut to match (depth.mjs). Vehicle
prices were left as they were: a bus about $0.65M, a light rail train $5M,
a regional train $9M, a high-speed train $32M.

## US today, shown beside it

The Build panel shows the same work at today's US prices (usToday in
engine.mjs): 3× for ground-level track and stations, 3.5× for viaducts and
cut-and-cover, 4× for deep tunnels and portals, 1.3× for vehicles (Buy America
rules), 1.3× for bus stops and 2× for BRT. Examples behind those multiples:
the Green Line Extension near Boston, with no tunnel at all, cost $301M/km
(Transit Costs Project). US tunnelled lines commonly run $500M–$1B+/km and the
Southwest LRT in Minneapolis about $120M/km at ground level (not re-checked).

### US regional rail: averaged with the Travis County memo

Those multiples come from city lines that move utilities, rebuild streets,
buy land and build big stations. A new regional line in a highway median
costs less, so US regional track is now the average of the multiples and the
Travis County passenger rail memo (HNTB, Austin airport to San Antonio on new
79–125 mph track along SH 130 and I-10, 2026 dollars; copy in the channel's
right-of-way-sources folder, section 3.1).

The memo's hard costs are $40M a mile at ground level, $80M a mile elevated
and $120M a mile for up to 9 miles of termini approaches, plus 45% contingency
(FRA concept-stage guidance) and 25% soft costs. That makes about $45M a km at
ground level and $90M a km elevated, all-in. It came from Brightline's
dedicated Orlando–Brevard track (about $35M a mile in 2026) and TEX Rail
(about $60M a mile), and assumes free highway right of way, few utility moves
and no tunnels. The memo itself expects the real cost to be higher.

| Regional track, US | Multiples | Memo | Game now |
| --- | --- | --- | --- |
| Ground level | $66M/km (3×) | $45M/km | $56M/km (2.52×) |
| Elevated | $200M/km (3.5×) | $90M/km | $145M/km (2.54×) |

Only Regional uses these; light rail and high speed keep the multiples. The
memo gives no per-station, cut-and-cover or tunnel figure, so stations,
portals and underground track keep the multiples too. Its termini rate is
priced per mile of approach, not per station, so the game doesn't use it.
Vehicles also stay as they were: the memo's $60M trains (two locomotives and
three coaches, from the Front Range plan) are locomotive-hauled sets, not the
game's electric multiple units. The memo's $300M maintenance yard has no
match in the game.

The memo's line at its own lengths (57.8 km at ground level, 100.9 km
elevated including the termini approaches, two elevated stations, no fleet):

| | US track and stations |
| --- | --- |
| Before (multiples) | about $24.1B |
| Memo (infrastructure, all-in) | about $12.3B |
| Game now | about $17.9B |

The memo's full $13.5B adds the yard and six trains. Its running cost,
$1.5–2M per corridor mile a year from TEX Rail and Brightline, is a check on
the game's $970 a vehicle-hour; it doesn't set it.

The calibration in calibration/ is unchanged by this: its only regional line,
Austin's Red Line, uses the historical freight-upgrade price.

## Construction times

A route is now built over months or years (works.mjs buildMonths), capped at
15 years:

| Example | Game | Real |
| --- | --- | --- |
| Bus stops | 1 month | weeks to months |
| 10 km BRT | about 13 months | 1–3 years |
| 12–15 km tram | about 3 years | Aarhus Sept 2013 to Dec 2017 (planned for Aug 2016) |
| 15 km deep metro | about 6.5 years | Copenhagen City Circle 2011–2019; Helsinki West Metro 2009–2017 (not re-checked) |
| 60 km regional line | about 5.5 years | Copenhagen–Ringsted about 7 years (not re-checked) |
| 200 km high speed | about 9 years | 7–10 years for European new lines (not re-checked) |

The game runs in monthly ticks (5 seconds a month at normal speed, 1 second
fast), so a three-year tram line is about 36 seconds on fast.

## Walking to a stop and the car trip it competes with

Checked Dec 23 2026. All of these are assumed values in engine.mjs (`drive`)
and walk.mjs (`walk`), kept together so they can be tuned.

- Walking: bus, BRT and light rail riders walk to the stop along the streets
  (Census TIGER 2024 edges), at 80 m a minute. Interstates and their ramps
  can't be walked, so I-35 and the other freeways cut a stop's reach except
  where a street crosses them. A stop serves cells up to its old reach times
  1.3 along the streets, the usual street-to-straight ratio in a US grid.
  Regional and high-speed riders mostly drive or cycle to the station, so
  theirs stays a straight-line reach.
- Road distance: 1.25 times the straight line, inside the 1.2–1.3 range
  usually measured for US metro road networks. Driving times are the same as
  before, now per road km: 1.92 minutes a km (31 km/h) for the first 18.75
  road km, 0.78 a km (77 km/h) after that.
- Fuel: 13 cents a mile for an average car (AAA, Your Driving Cost 2025, at
  $3.15 a gallon), $0.081 a road km. Counted at the same 3 minutes a dollar
  as fares.
- Parking, per one-way trip ending downtown: Downtown Austin $4.75, half a
  day of a $200 monthly contract in the city's garages (daily maximum $33–35).
  Downtown San Antonio $1.75: Bexar County's South Flores garage charges $12
  a weekday, taken at the same monthly-to-daily share as Austin's. Full
  within 1.2 km of the centre, fading to nothing 600 m further out. It is
  what parking costs, whoever pays it.
- Left out on purpose (Logan, Dec 23): no events, and no calibration against
  today's ridership.

## Checked and left as they are

- Starting fares: bus $1.25 (CapMetro's fare), BRT $2, light rail $2.50,
  regional $6, high speed $25.
- Land: from 2024 Texas county appraisal records (valuation.py, rates.mjs).
- Buildings: hard costs about $175–238 a sq ft before height, 24% soft costs,
  rents of $1,550 a home a month; build times of about 1.5–2 years for a
  six-storey block. These look in range for Austin; not re-checked against
  a source in this pass.
- Running costs per vehicle hour (bus $155, light rail $550 a train) were not
  re-checked against the National Transit Database in this pass.
- The fare-recovery bar and Max profit are being reworked separately.

## Sources

- Transit Costs Project final report: https://transitcosts.com/?p=14795
- Alon Levy, Construction costs in the Nordic countries: https://pedestrianobservations.com/2019/05/03/construction-costs-in-the-nordic-countries/
- Odense light rail case study (Cambridge Connect, June 2024): https://cambridge-connect.uk/wp-content/uploads/2024/08/Case-Study-Odense-11Jun2024.pdf
- Aarhus Letbane: https://en.wikipedia.org/wiki/Aarhus_Letbane
- Eno Center transit construction cost summary: https://enotrans.org/?p=12102
- AAA, Your Driving Cost 2025 fact sheet: https://newsroom.aaa.com/wp-content/uploads/2025/09/UPDATE-AAA-Fact-Sheet-Your-Driving-Cost-9.2025-1.pdf
- City of Austin garage rates: https://www.austintexas.gov/transportation-public-works/locations/city-owned-parking-garages
- Bexar County South Flores Street garage: https://www.bexar.org/1285/South-Flores-Street-Parking-Garage

## More building kinds (kinds.mjs, Dec 23 2026)
Rough US industry figures, rounded; checked against public summaries, not a cost consultant's study.
- Townhouses: ~1,600 ft² each; Austin new rowhouse rent ~$2,100/month (2025 listings); hard cost ~$185/ft².
- Grocery: a supermarket ~45,000 ft², about 1 job per 350 ft²; US ~38,000 supermarkets for ~335M people (≈1 per 9,000); retail NNN rent ~$22/ft²/yr.
- School: ~500 pupils at ~150 ft² each, 1 staff per ~12 pupils; ~99,000 US public schools (≈1 per 3,400 people); Texas school construction ~$300–350/ft².
- Clinic (medical office): ~1 job per 250 ft²; medical office rent ~$28/ft²/yr; ~2.6 physicians per 1,000 people.
- Hotel: ~600 ft² gross per room, ~0.35 jobs per room; ~5.5M US rooms for ~160M jobs (≈1 per 30–40 jobs); owner income ~$2,000/room/month at 70% occupancy.
- Warehouse: ~1 job per 1,500 ft²; industrial rent ~$9–10/ft²/yr; tilt-up shell ~$95/ft².
- Data centre: ~$10M per MW (~$1,100/ft²), very few jobs; wholesale colocation leases priced per kW.
- Arena: ~18,000 seats, ~600,000 ft²; ~45 events a year; arenas rarely pay back privately (most are publicly funded).
- University hall, light industry/flex: ~1 staff per 400 ft² (plus students on campus), ~1 job per 650 ft² and ~$13/ft²/yr.
- Catchments (people per building) set how fast a second one of a kind loses rent nearby; resident workers are scaled to people at ~47% (ACS).

## Sky bridges (Dec 23 2026)
Minneapolis skyway and Calgary +15 spans have cost about $2–5M each: modelled at $0.1M a metre, $2M at least, 12–45 m over one local street.

## Employer spacing (growth.mjs spread, Dec 23 2026)
Austin's large general hospitals sit about 5–10 km apart; hospitals, film studios and big plants lose station score with the square of distance to the same kind within 8, 15 and 5 km.
