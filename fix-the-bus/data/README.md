# Fix the Bus city maps

One JSON file per city, plus `index.json`. Built by `../tools/build.py` in GitHub Actions
(`.github/workflows/fix-the-bus-data.yml`); the game only reads these files and never calls
the sources below.

## Format

```
{ v: 1, city, state, bbox: [w, s, e, n],
  nodes: [[id, lon, lat]],            // id = index in this array
  edges: [[a, b, metres, kind]],      // kind: arterial | collector | local; undirected
  cells: [{id, lon, lat, homes, jobs, node, walk}],
  ...extra fields below }
```

Fields added beyond the agreed shape (nothing was renamed):

- `cells[].node`: the nearest street node to the cell, for the walk to a stop.
- `cells[].walk`: straight-line metres from the cell to that node.
- `center: [lon, lat]`: the window's middle.
- `downtown: [lon, lat]`: the busiest square kilometre of jobs (always at least 2 km inside the window).
- `cell`: grid size in metres (400).
- `detail`: how much local street detail was kept to fit the size budget (see below).
- `lodes`: the LODES year(s) used (2022, or 2021 where a state has no 2022 file).
- `credit`: the attribution line to show in the game.
- `stops` is left out: no map ships with stops.

`index.json` rows are `{id, city, state, file, bytes, gz, homes, jobs}`: `bytes` is the file
size, `gz` its gzipped size, `homes` and `jobs` the sums over its cells.

## What is in a map

- **Window**: a 12 × 12 km square (New York 10 × 10 km) around downtown, the busiest square
  kilometre of jobs within 2.5 km of the city's usual centre point. The window then slides
  toward the middle of the city's homes and jobs (downtown staying 2 km or more inside it),
  so a coastal downtown like San Francisco's doesn't leave half the map in the water.
- **Streets**: OpenStreetMap `highway` ways. trunk, primary, secondary (and links) are
  `arterial`; tertiary is `collector`; residential, unclassified and living_street are
  `local`. Motorways, service roads, footpaths and private roads are left out. Each street
  is cut at junctions and simplified (Douglas-Peucker), keeping the bends as nodes, so
  `metres` is the real length along the street. Only the largest connected network is kept.
  Divided roads stay as their two carriageways.
- **Size budget**: each map must be at most 300 KB gzipped. The builder tries, in order:
  `detail` 0 drops dead-end local streets under 120 m; 1 simplifies more and drops dead ends
  under 250 m; 2 drops every dead-end local street; 3 keeps only the local streets on the
  shortest walk from each home/job cell to the nearest arterial or collector. If none fits,
  the window shrinks by 1 km a side.
- **Homes and jobs**: summed into a 400 m grid; each cell sits at the home/job-weighted
  middle of its census blocks. `homes` is workers living in the cell (LODES RAC, JT01
  primary jobs), `jobs` is primary jobs located there (LODES WAC, JT01). Both count people
  with one main job each, so a worker is counted once at home and once at work. Blocks
  are placed by the LODES geography crosswalk's block internal points. A cell more than
  800 m from every kept street is left out: it sits across water with no bridge in the
  window (New Jersey in the New York map), so no bus could reach it.

## Sources, licences and credits

- Streets: © OpenStreetMap contributors, from the Overpass API. Licensed under the Open
  Database License (ODbL) 1.0, https://www.openstreetmap.org/copyright. These JSON files
  are a derived database of OpenStreetMap and are shared under the ODbL too. The game must
  show the `credit` line (or "© OpenStreetMap contributors") wherever a map is drawn.
- Homes and jobs: U.S. Census Bureau, LEHD Origin-Destination Employment Statistics
  (LODES 8, 2022; Michigan 2021), https://lehd.ces.census.gov/data/. Public domain as a
  work of the U.S. Government; credited as "U.S. Census Bureau, LODES".

## Rebuilding

Push a change to `fix-the-bus/tools/build.py`, `fix-the-bus/tools/cities.json` or the
workflow on a `claude/` branch. The workflow builds every city (or only those on a commit
message line `cities: austin denver`), runs `tools/data.test.mjs` and commits the files.
Add a city by adding a row to `tools/cities.json` (`lodes` lists every state the window
touches; `half` overrides the 6 km half-width).
