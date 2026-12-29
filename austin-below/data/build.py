"""Builds Austin Below's map (../map-data.mjs) from real downtown Austin.

Reads data/osm.json.gz (fetch.py: OpenStreetMap via Overpass, © OpenStreetMap
contributors, ODbL). Every map column and row is a real street, so each grid
cell is one real city block. A rubber-sheet lattice of real street crossings
maps the city onto the game grid: downtown's grid is turned 18° from north, the
campus grid north of MLK about 6°, and South Congress, across Lady Bird Lake,
has its own streets; the lattice follows all three.

Output: one record per block with its real buildings (footprints in grid units,
heights in map units), its parcels (one per standing building plus open land,
with real-world-like values), plus streets, footpaths, the lake and its bridges,
the I-35 decks, parks, parking lots and the Capitol grounds.
"""
import gzip, json, math, os, re, sys
from collections import Counter, defaultdict

import shapely
from shapely.geometry import LineString, MultiLineString, MultiPoint, Point, Polygon, box
from shapely.affinity import translate
from shapely.ops import linemerge, nearest_points, polygonize, unary_union
from shapely.strtree import STRtree

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'map-data.mjs')
LAT0, LON0 = 30.27, -97.743
KX = math.cos(math.radians(LAT0)) * 111320
KY = 110540
Z_PER_M = .41  # map height units per metre (one block, about 108 m, draws 44 px wide)
INSET = .12    # a block's buildings stop this far from a street's centre line
M_PER_LAYER = 7  # an OSM bridge layer is one deck, about 7 m above the one below
SQFT = 10.7639

# West to east. Each column is a real north-south street:
# (name downtown, name north of MLK, name south of the lake). None: no street there, the line
# sits between its neighbours. A trailing '<' or '>' picks the west or east of two parallel roads.
COLUMNS = [
    ('Lamar Boulevard', None, 'Lamar Boulevard'), None, ('Pearl Street', None, 'South 5th Street'),
    ('West Avenue', None, 'Bouldin Avenue'), ('Rio Grande Street', 'Rio Grande Street', 'South 3rd Street'),
    ('Nueces Street', 'Nueces Street', 'South 2nd Street'), ('San Antonio Street', 'San Antonio Street', 'South 1st Street'),
    ('Guadalupe Street', 'Guadalupe Street', None), ('Lavaca Street', 'Whitis Avenue', 'Newton Street'),
    ('Colorado Street', 'University Avenue', 'Eva Street'), ('Congress Avenue', 'Speedway', 'Congress Avenue'),
    ('Brazos Street', None, 'Nickerson Street'), ('San Jacinto Boulevard', 'San Jacinto Boulevard', 'Brackenridge Street'),
    ('Trinity Street', 'Trinity Street', None), ('Neches Street', None, 'Newning Avenue'),
    ('Red River Street', 'Red River Street', 'East Side Drive'), ('Sabine Street', None, 'Alameda Drive'),
    # I-35: its two frontage roads are the map's last two lines; the main lanes run between them.
    ('Interstate 35<', 'Interstate 35<', 'Travis Heights Boulevard'), ('Interstate 35>', 'Interstate 35>', None),
]
# North to south. '+' rows are block-sized rows between named ones (across the lake, along
# South Congress where no street crosses). A tuple row is (name west of a column, name from it on, column).
ROWS = ['Dean Keeton', '25th', '24th', '23rd', '22nd', '21st', '20th', 'Martin Luther King',
        '18th', '17th', '16th', '15th', '14th', '13th', '12th', '11th', '10th', '9th', '8th', '7th',
        '6th', '5th', '4th', '3rd', '2nd', 'Cesar Chavez', '+', '+', '+', '+', '+',
        ('Barton Springs Road', 'West Riverside Drive', 7), '+', '+', '+', '+',
        'Academy Drive', 'James Street', 'Gibson Street', 'Elizabeth Street', 'Monroe Street',
        'Milton Street', 'Annie Street', 'Mary Street', 'Johanna Street']
MLK = ROWS.index('Martin Luther King')
LAKE_ROW = ROWS.index('Cesar Chavez')
SOUTH = next(j for j, r in enumerate(ROWS) if isinstance(r, tuple))  # Riverside: first row south of the lake
SHORT = {'Martin Luther King': 'MLK', 'Interstate 35<': 'I-35', 'Interstate 35>': 'I-35', 'Interstate 35': 'I-35',
         'Barton Springs Road': 'Riverside', 'West Riverside Drive': 'Riverside', 'Academy Drive': 'Academy',
         'South 5th Street': 'S 5th', 'South 3rd Street': 'S 3rd', 'South 2nd Street': 'S 2nd', 'South 1st Street': 'S 1st',
         'Congress Avenue': 'Congress', 'Travis Heights Boulevard': 'Travis Heights', 'East Side Drive': 'East Side',
         'Alameda Drive': 'Alameda'}

KINDS = ['tower', 'office', 'home', 'hotel', 'shop', 'civic', 'church', 'campus', 'garage', 'works', 'crane']
FEATURED = [  # id, name, lat, lon: the nearest free block becomes the named lot
    ('congress', 'Congress Avenue', 30.2652, -97.7442), ('plaza', 'Congress & 5th', 30.2680, -97.7429),
    ('trinity', 'Trinity', 30.2655, -97.7402), ('rainey', 'Rainey Street', 30.2590, -97.7392),
    ('seaholm', 'Seaholm', 30.2676, -97.7522), ('library', 'Shoal Creek', 30.2670, -97.7505),
    ('west-sixth', 'West Sixth', 30.2708, -97.7525), ('warehouse', 'Warehouse', 30.2682, -97.7460),
    ('republic', 'Republic Square', 30.2685, -97.7480), ('capitol-west', 'West Capitol', 30.2745, -97.7455),
    ('capitol-east', 'East Capitol', 30.2738, -97.7378), ('medical', 'Medical District', 30.2765, -97.7345),
    ('drag', 'The Drag', 30.2865, -97.7428), ('ut-west', 'West Campus', 30.2878, -97.7465),
    ('ut-east', 'East Campus', 30.2810, -97.7340),
]
ZONES = [  # id, name, colour, lat, lon (label), zone of each block is its nearest label
    ('ut', 'UT Austin', '#c98c61', 30.2862, -97.7400), ('capitol', 'Capitol', '#a7b8c4', 30.2760, -97.7410),
    ('seaholm', 'Seaholm', '#a4c8a6', 30.2690, -97.7530), ('warehouse', 'Warehouse', '#e0b184', 30.2690, -97.7470),
    ('congress', 'Congress', '#9fbddc', 30.2675, -97.7420), ('rainey', 'Rainey', '#c0a5ce', 30.2595, -97.7375),
    ('soco', 'South Congress', '#e3a49a', 30.2505, -97.7492),
]
POINTS = [  # where the city's own people come from and go, with homes/jobs/shops weights
    ('union', 30.2866, -97.7411, 10, 38, 19), ('campus', 30.2850, -97.7370, 26, 28, 8),
    ('government', 30.2765, -97.7390, 5, 46, 7), ('market', 30.2705, -97.7535, 29, 14, 26),
    ('lakefront', 30.2645, -97.7480, 45, 12, 18), ('office-core', 30.2672, -97.7425, 12, 58, 23),
    ('trail', 30.2585, -97.7370, 33, 7, 24), ('soco', 30.2495, -97.7493, 30, 11, 32),
]
LANDMARKS = {'capitol': (30.27472, -97.74033), 'ut': (30.28620, -97.73938)}
CAPITOL_GROUNDS = 13105661  # OSM relation: Capitol Square
# Towers OpenStreetMap has no floor count for yet: floors from public records (CTBUH / Emporis /
# the buildings' own sites).
FLOORS = {'JW Marriott Austin': 34, 'W Austin': 37, '360 Condominiums': 44, 'Four Seasons Residences': 32,
          'Gables Park Tower': 28, 'Hyatt Regency Austin': 17, 'The Bowie': 36}
# Austin's landmark towers: real floors and architectural top (m), the crown drawn above the roof
# (m, part of that top), the game's crown style, and floor area (sq ft) where the outline misleads.
# Sources: CTBUH Skyscraper Center and Wikipedia's list of tallest buildings in Austin.
TOWERS = {
    'Waterline': dict(floors=74, top=311.5, crown=22, style='waterline'),       # 98 Red River, opened 2026: 1,022 ft, tallest in Texas
    'Sixth and Guadalupe': dict(floors=66, top=266.7, crown=24, style='sixth'),  # 875 ft
    'The Republic': dict(floors=48, top=215.8, crown=6, style='republic'),      # 708 ft
    'The Independent': dict(floors=58, top=210.3, crown=0, style='independent'),  # 690 ft, the "Jenga" tower
    'The Austonian': dict(floors=56, top=208.2, crown=12, style='austonian'),   # 683 ft
    '360 Condominiums': dict(floors=44, top=171.6, crown=6, style='spire'),     # 563 ft
    'Block 185': dict(floors=35, top=179.5, crown=14, style='sixth', label='Google'),  # 500 W 2nd, Google's tower, 589 ft
    'Indeed Tower': dict(floors=36, top=179.2, crown=12, style='republic'),     # 588 ft
    'Frost Bank Tower': dict(floors=33, top=156.9, crown=32, style='frost', gfa=535078),  # 515 ft, 535,078 sq ft
    'Austin Proper': dict(floors=32, top=121.0, crown=4, style='republic'),     # Austin Proper Hotel & Residences
    'ATX Tower': dict(floors=58, top=205.7, crown=6, style='spire'),
    'Modern Austin Residences': dict(floors=55, top=200.6, crown=6, style='republic'),
}
HEIGHT_KEYS = ('height', 'min_height', 'building:levels', 'building:min_level', 'roof:levels')
FRAMED = {'Frost Bank Tower'}  # drawn by its own art: keep its outline
SKIP_NAMES = {'Texas State Capitol', 'Main Building', 'UT Tower'}  # drawn by hand in the game

# Land, $ per sq ft of ground. Estimates from published downtown Austin land sales and Travis
# Central Appraisal District land values, 2021-2025 (not appraisals): the CBD core near Congress
# about $1,000-1,500, Rainey / Warehouse / Seaholm $800-1,000, Capitol east and the medical
# district $400-600, West Campus $400-700, South Congress $500-800, east of I-35 $250-400.
LAND_RATE = {'core': 1450, 'cbd': 1200, 'cbd-north': 950, 'warehouse': 950, 'rainey': 950, 'east-cbd': 800,
             'capitol-west': 600, 'capitol': 650, 'capitol-east': 480, 'drag': 700, 'west-campus': 600, 'campus-east': 450,
             'soco': 750, 'soco-waterfront': 850, 'bouldin': 520, 'travis-heights': 480, 'east': 320}


def P(lat, lon):
    return ((lon - LON0) * KX, (lat - LAT0) * KY)


def load():
    with gzip.open(os.path.join(HERE, 'osm.json.gz'), 'rt', encoding='utf-8') as f:
        return json.load(f)['elements']


def way_line(e):
    return [P(n['lat'], n['lon']) for n in e['geometry'] if n]


def polygons_of(e):
    """Shapely polygons for a closed way or a multipolygon relation."""
    if e['type'] == 'way':
        pts = way_line(e)
        if len(pts) < 4 or pts[0] != pts[-1]:
            return []
        poly = Polygon(pts)
        return [poly.buffer(0)] if poly.area > 0 else []
    outers, inners = [], []
    for m in e.get('members', []):
        if m.get('type') != 'way' or not m.get('geometry'):
            continue
        line = [P(n['lat'], n['lon']) for n in m['geometry'] if n]
        if len(line) >= 2:
            (inners if m.get('role') == 'inner' else outers).append(LineString(line))
    shells = list(polygonize(linemerge(outers))) if outers else []
    holes = list(polygonize(linemerge(inners))) if inners else []
    if not shells:
        return []
    shape = unary_union(shells)
    if holes:
        shape = shape.difference(unary_union(holes))
    return [g for g in getattr(shape, 'geoms', [shape]) if g.area > 0]


def metres(value):
    if value is None:
        return None
    m = re.match(r'\s*([\d.]+)\s*(m|ft|\'|)\s*$', str(value))
    if not m:
        return None
    v = float(m.group(1))
    return v * .3048 if m.group(2) in ('ft', "'") else v


def levels(value):
    try:
        return float(str(value).split(';')[0])
    except ValueError:
        return None


def layer(t):
    try:
        return int(str(t.get('layer', '0')).split(';')[0])
    except ValueError:
        return 0


# Roads cars use. Pedestrian malls, footpaths and closed drives are walkways, not streets.
CAR = {'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street',
       'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link'}
WALK = {'pedestrian', 'footway', 'path', 'cycleway', 'steps'}
BRIDGE_ROAD = CAR | {'motorway', 'motorway_link'} | WALK


def road_class(t):
    """'car', 'walk' or None for an OSM highway's tags."""
    h = t.get('highway')
    if h == 'construction':
        h = t.get('construction')  # roadworks: the road is still there
    if t.get('area') == 'yes' and h != 'pedestrian':
        return None
    if h in CAR:
        if t.get('access') in ('no', 'private') or t.get('motor_vehicle') in ('no', 'private'):
            return 'walk'
        return 'car'
    if h in WALK and t.get('footway') not in ('sidewalk', 'crossing', 'traffic_island') and t.get('tunnel') not in ('yes', 'building_passage'):
        return 'walk'
    return None


def main():
    elements = load()
    streets = defaultdict(list)  # name -> list of LineStrings
    cars, walks = [], []
    for e in elements:
        t = e.get('tags', {})
        if e['type'] != 'way' or 'highway' not in t or not e.get('geometry'):
            continue
        line = LineString(way_line(e))
        kind = road_class(t)
        if kind == 'car':
            cars.append(line)
            streets[t.get('name', '')].append(line)
        elif kind == 'walk':
            walks.append(line)
    car_union = unary_union(cars)
    walk_union = unary_union(walks)
    for e in elements:  # frontage roads and bridges by name too
        t = e.get('tags', {})
        if e['type'] == 'way' and t.get('highway') in ('motorway', 'motorway_link') and e.get('geometry'):
            streets[t.get('name', '')].append(LineString(way_line(e)))

    def street(pattern):
        rx = re.compile(r'\b' + re.escape(pattern) + r'\b', re.I)
        lines = [line for name, ls in streets.items() if rx.search(name) for line in ls]
        return MultiLineString(lines) if lines else None

    # Rough frame: downtown's grid angle, for picking among crossings.
    angle = math.radians(-18.07)
    ca, sa = math.cos(-angle), math.sin(-angle)

    def rot(p):
        return (p[0] * ca - p[1] * sa, p[0] * sa + p[1] * ca)

    main_lanes = street('Purple Heart Trail')  # I-35's main lanes
    nc, nr = len(COLUMNS), len(ROWS)
    lattice = [[None] * nr for _ in range(nc)]
    for k, col in enumerate(COLUMNS):
        if col is None:
            continue
        for j, row in enumerate(ROWS):
            if row == '+':
                continue
            if isinstance(row, tuple):
                row = row[0] if k < row[2] else row[1]
            name = col[2] if j >= SOUTH else col[0] if j >= MLK else col[1]
            # Lamar bends away north-west above 12th: past there the edge follows the grid instead.
            if name is None or (name == 'Lamar Boulevard' and MLK <= j < ROWS.index('12th')):
                continue
            pick = name[-1] if name[-1] in '<>' else None
            a, b = street(name.rstrip('<>')), street(row)
            if a is None or b is None:
                continue
            hit = a.intersection(b)
            pts = [g for g in getattr(hit, 'geoms', [hit]) if g.geom_type == 'Point' and not g.is_empty]
            if not pts:
                gap = a.distance(b)
                if gap > 40:
                    continue
                pa, pb = nearest_points(a, b)
                pts = [Point((pa.x + pb.x) / 2, (pa.y + pb.y) / 2)]
            if pick:  # two frontage roads: the one west or east of the main lanes
                side = [q for q in pts if (rot((q.x, q.y))[0] - rot(nearest_points(main_lanes, q)[0].coords[0])[0]) * (1 if pick == '>' else -1) > 0]
                if not side:
                    continue
                best = min(side, key=lambda q: main_lanes.distance(q))
            else:
                best = min(pts, key=lambda q: abs(rot((q.x, q.y))[0] - median_x(a, rot)))
            lattice[k][j] = (best.x, best.y)
    found = [[p is not None for p in col] for col in lattice]
    fill(lattice)
    # A crossing far from where its neighbours put it is a curve or a mismatch: drop it and fill again.
    dropped = []
    for _ in range(300):  # one at a time, worst first, so a bad crossing doesn't take its good neighbours with it
        worst = None
        for k in range(nc):
            for j in range(nr):
                if not found[k][j]:
                    continue
                guesses = []
                if 0 < k < nc - 1:
                    guesses.append(lerp(lattice[k - 1][j], lattice[k + 1][j], .5))
                if 0 < j < nr - 1:
                    guesses.append(lerp(lattice[k][j - 1], lattice[k][j + 1], .5))
                off = max((math.dist(lattice[k][j], g) for g in guesses), default=0)
                if off > 40 and (worst is None or off > worst[0]):
                    worst = (off, k, j)
        if worst is None:
            break
        _, k, j = worst
        dropped.append((col_name(k, j), row_name(j)))
        found[k][j] = False
        for k in range(nc):
            for j in range(nr):
                if not found[k][j]:
                    lattice[k][j] = None
        fill(lattice)
    print('dropped crossings', dropped)
    report(lattice)

    # Map real points onto the grid: x = column, y = row (south is +y).
    quads = {}
    for k in range(nc - 1):
        for j in range(nr - 1):
            quads[(k, j)] = (lattice[k][j], lattice[k + 1][j], lattice[k + 1][j + 1], lattice[k][j + 1])
    quad_tree_items = list(quads.items())
    quad_tree = STRtree([Polygon(q).buffer(1) for _, q in quad_tree_items])
    affine = fit_affine(lattice)

    def to_grid(p):
        best = None
        for i in quad_tree.query(Point(p)):
            (kk, jj), q = quad_tree_items[i]
            u, v = inverse_bilinear(q, p)
            outside = max(0, -u, u - 1) + max(0, -v, v - 1)
            if outside == 0:
                return (kk + u, jj + v)
            if best is None or outside < best[0]:
                best = (outside, kk + u, jj + v)
        if best is None:  # off the lattice: the nearest edge quad, extended
            gx, gy = affine(p)
            kk, jj = min(max(int(gx), 0), nc - 2), min(max(int(gy), 0), nr - 2)
            u, v = inverse_bilinear(quads[(kk, jj)], p)
            return (kk + u, jj + v)
        return (best[1], best[2])

    cell_m2 = {key: Polygon(q).area for key, q in quads.items()}  # real area of each block, streets included
    W, H = nc - 1, nr - 1

    # Streets: a lattice edge is a street when real roads run along most of it; a walkway when
    # only footpaths do (UT's malls, Speedway north of 21st, closed campus drives).
    def along(a, b, union, near=16):
        if union.is_empty:
            return False
        hits = 0
        for i in range(9):
            f = .1 + .8 * i / 8
            q = Point(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f)
            if union.distance(q) < near:
                hits += 1
        return hits >= 6

    vertical, horizontal, walk_v, walk_h = [], [], [], []
    for k in range(nc):
        for j in range(nr - 1):
            if along(lattice[k][j], lattice[k][j + 1], car_union):
                vertical.append((k, j))
            elif along(lattice[k][j], lattice[k][j + 1], walk_union, 12):
                walk_v.append((k, j))
    for j in range(nr):
        for k in range(nc - 1):
            if along(lattice[k][j], lattice[k + 1][j], car_union):
                horizontal.append((k, j))
            elif along(lattice[k][j], lattice[k + 1][j], walk_union, 12):
                walk_h.append((k, j))
    # The Capitol grounds' own walks are drawn with the grounds (MAP.grounds), not as grid walkways.
    grounds_lines = Polygon()
    for e in elements:
        if e['type'] == 'relation' and e['id'] == CAPITOL_GROUNDS:
            grounds_lines = unary_union(polygons_of(e))
    if not grounds_lines.is_empty:
        walk_v = [(k, j) for k, j in walk_v if not grounds_lines.contains(Point(lerp(lattice[k][j], lattice[k][j + 1], .5)))]
        walk_h = [(k, j) for k, j in walk_h if not grounds_lines.contains(Point(lerp(lattice[k][j], lattice[k + 1][j], .5)))]
    # A piece of street the grid leaves cut off from the rest (a curve that touches a grid line for a
    # block or two) can't take a car anywhere: it is left out.
    adj = defaultdict(set)
    for x, y in vertical:
        adj[(x, y)].add((x, y + 1)); adj[(x, y + 1)].add((x, y))
    for x, y in horizontal:
        adj[(x, y)].add((x + 1, y)); adj[(x + 1, y)].add((x, y))
    comps, seen = [], set()
    for n in adj:
        if n in seen:
            continue
        comp, todo = set(), [n]
        seen.add(n)
        while todo:
            a = todo.pop()
            comp.add(a)
            for b in adj[a]:
                if b not in seen:
                    seen.add(b)
                    todo.append(b)
        comps.append(comp)
    main_net = max(comps, key=len) if comps else set()
    cut = sum(len(c) for c in comps if c is not main_net)
    vertical = [s for s in vertical if s in main_net]
    horizontal = [s for s in horizontal if s in main_net]
    print('left out %d crossings of cut-off street pieces' % cut)
    vset, hset = set(vertical) | set(walk_v), set(horizontal) | set(walk_h)

    street_ends = {p for x, y in vset for p in ((x, y), (x, y + 1))} | {p for x, y in hset for p in ((x, y), (x + 1, y))}

    def window(x, y):
        w = box(x + (INSET if (x, y) in vset else 0), y + (INSET if (x, y) in hset else 0),
                x + 1 - (INSET if (x + 1, y) in vset else 0), y + 1 - (INSET if (x, y + 1) in hset else 0))
        # Where a street ends at a block's corner (a dead end, a T), its pavement still needs room.
        notches = [box(cx - INSET, cy - INSET, cx + INSET, cy + INSET) for cx, cy in ((x, y), (x + 1, y), (x, y + 1), (x + 1, y + 1))
                   if (cx, cy) in street_ends]
        return w.difference(unary_union(notches)) if notches else w

    def grid_poly(poly, simplify=.012, dense=0):
        try:
            if dense:
                poly = poly.segmentize(dense)
            g = Polygon([to_grid(p) for p in poly.exterior.coords],
                        [[to_grid(p) for p in ring.coords] for ring in poly.interiors]).buffer(0)
        except Exception:
            return None
        return g.simplify(simplify) if simplify else g

    def grid_line(line, dense=15):
        return LineString([to_grid(p) for p in line.segmentize(dense).coords])

    mapbox = box(0, 0, W, H)
    frame = Polygon([lattice[k][0] for k in range(nc)] + [lattice[nc - 1][j] for j in range(nr)] +
                    [lattice[k][nr - 1] for k in reversed(range(nc))] + [lattice[0][j] for j in reversed(range(nr))]).buffer(0)
    real_frame = frame.buffer(150)

    # Water: Lady Bird Lake (and the creeks' mouths) across the map.
    water = []
    for e in elements:
        t = e.get('tags', {})
        if t.get('natural') == 'water' and t.get('water') in ('reservoir', 'river', 'lake') and e['type'] in ('relation', 'way'):
            for poly in polygons_of(e):
                clipped = poly.intersection(real_frame)
                for part in getattr(clipped, 'geoms', [clipped]):
                    if part.geom_type == 'Polygon' and part.area > 2000:
                        water.append(part)
    water_real = unary_union(water) if water else Polygon()
    lake = []
    for part in getattr(water_real, 'geoms', [water_real]):
        if part.geom_type != 'Polygon' or part.is_empty:
            continue
        g = grid_poly(part, .02, 20)
        if g is None:
            continue
        g = g.intersection(mapbox)
        for piece in getattr(g, 'geoms', [g]):
            if piece.geom_type == 'Polygon' and piece.area > .02:
                lake.append(piece)
    lake_grid = unary_union(lake) if lake else Polygon()
    lake = [g for g in getattr(lake_grid, 'geoms', [lake_grid]) if g.geom_type == 'Polygon' and g.area > .02]
    # Bridges over the lake: Lamar, the Pfluger footbridge, 1st Street, Congress Avenue, I-35 and the rest.
    bridges = []
    for e in elements:
        t = e.get('tags', {})
        if e['type'] == 'way' and t.get('bridge') in ('yes', 'viaduct') and t.get('highway') in BRIDGE_ROAD:
            line = LineString(way_line(e))
            if not water_real.is_empty and line.intersects(water_real) and line.length > 60:
                g = grid_line(line).intersection(mapbox)
                for part in getattr(g, 'geoms', [g]):
                    if part.geom_type == 'LineString' and part.length > .3:
                        width = .1 if t.get('highway') in WALK else .2 if t.get('highway') in ('trunk', 'primary', 'motorway') else .16
                        bridges.append([width] + [round(v, 3) for p in part.simplify(.02).coords for v in p])
    # Label the lake where it runs widest north to south.
    label_at = None
    for i in range(W * 4 + 1):
        x = i / 4
        span = LineString([(x, 0), (x, H)]).intersection(lake_grid)
        for seg in getattr(span, 'geoms', [span]):
            if seg.geom_type == 'LineString' and (label_at is None or seg.length > label_at[0] + .2 or
                                                  (seg.length > label_at[0] - .2 and abs(x - W * .45) < abs(label_at[1] - W * .45))):
                label_at = (seg.length, x, (seg.bounds[1] + seg.bounds[3]) / 2)
    lake_label = [round(label_at[1], 2), round(label_at[2], 2)] if label_at else [W / 2, LAKE_ROW + 2]

    # I-35's main lanes: the elevated decks (layer tags), at grade elsewhere.
    highway, corridor = interstate(elements, grid_line, mapbox)
    corridor_grid = unary_union([g for g in (grid_poly(p, .01, 15) for p in getattr(corridor, 'geoms', [corridor])) if g is not None]) \
        if not corridor.is_empty else Polygon()

    # Green: parks, campus lawns. Campus: the university's own grounds.
    greens, campus = [], []
    grounds_real = Polygon()
    for e in elements:
        t = e.get('tags', {})
        if t.get('leisure') in ('park', 'garden', 'pitch', 'playground', 'dog_park') or \
                t.get('landuse') in ('grass', 'recreation_ground', 'village_green', 'cemetery'):
            greens.extend(polygons_of(e))
        if t.get('amenity') in ('university', 'college') and 'Texas' in t.get('name', ''):
            campus.extend(polygons_of(e))
        if e['type'] == 'relation' and e['id'] == CAPITOL_GROUNDS:
            grounds_real = unary_union(polygons_of(e))
    green_grid = unary_union([g for g in (grid_poly(p, .02) for p in greens if p.area > 300) if g is not None]).intersection(mapbox)
    campus_grid = unary_union([g for g in (grid_poly(p, .02) for p in campus) if g is not None]) if campus else Polygon()
    parking_grid = []
    for e in elements:
        t = e.get('tags', {})
        if t.get('amenity') == 'parking' and t.get('parking', 'surface') == 'surface' and 'building' not in t:
            for poly in polygons_of(e):
                if poly.area > 250:
                    g = grid_poly(poly, .015)
                    if g is not None:
                        parking_grid.append(g)
    parking_union = unary_union(parking_grid) if parking_grid else Polygon()

    # Buildings, using building:part pieces where a building is split by height.
    parts, outlines = [], []
    for e in elements:
        t = e.get('tags', {})
        if e['type'] not in ('way', 'relation'):
            continue
        if underground(t):
            continue
        if 'building:part' in t and t['building:part'] not in ('no', 'roof'):
            for poly in polygons_of(e):
                parts.append((poly, t))
        elif 'building' in t and t['building'] not in ('no', 'roof', 'carport', 'ruins'):
            for poly in polygons_of(e):
                outlines.append((poly, t))
    part_tree = STRtree([p for p, _ in parts]) if parts else None
    pieces = []      # (real polygon, tags, outline index)
    buildings = []   # one per standing building: real outline, tags, floors, floor area (m²)
    for poly, t in outlines:
        if t.get('name') in SKIP_NAMES or poly.area < 25 or not frame.intersects(poly):
            continue
        # The Capitol Extension is underground: its skylights and light wells are not buildings.
        if not grounds_real.is_empty and grounds_real.contains(poly.representative_point()) and \
                (not t.get('name') or 'Exten' in t.get('name', '') or (metres(t.get('height')) or 99) <= 3):
            continue
        inside = []
        if part_tree is not None:
            for i in part_tree.query(poly):
                part, pt = parts[i]
                if poly.buffer(1).contains(part.representative_point()) and part.intersection(poly).area > .5 * part.area:
                    inside.append((part, pt))
        bi = len(buildings)
        tower = TOWERS.get(t.get('name'))
        stack = []  # (polygon, tags, height m, base m, floors)
        tagged = [1 for _, pt in inside if 'height' in pt or 'building:levels' in pt]
        if inside and tagged and sum(p.area for p, _ in inside) > .4 * poly.area:
            covered = unary_union([p for p, _ in inside])
            for part, pt in inside:
                own = {k: v for k, v in pt.items()}
                if 'height' not in own and 'building:levels' not in own:
                    own['building:levels'] = podium_levels(inside)  # an untagged part is the podium
                base = {k: v for k, v in t.items() if k not in HEIGHT_KEYS}  # a part's height is its own
                stack.append((part, {**base, **own, 'building:part': 'yes'}))
            rest = poly.difference(covered)
            if rest.area > .25 * poly.area:
                for r in getattr(rest, 'geoms', [rest]):
                    if r.geom_type == 'Polygon':
                        stack.append((r, {**{k: v for k, v in t.items() if k not in ('height', 'building:levels')},
                                          'building:levels': min_levels(inside)}))
        else:
            h0, _ = building_height(t)
            if floors_of(t, h0) >= 25 and poly.area > 2600 and not t.get('name') in FRAMED:
                # A tower drawn round its whole podium in OSM: a six-floor podium, the tower above it on
                # a plate of about a third of the lot (at least 1,800 m²), as built.
                plate = shrink(poly, max(1800, .36 * poly.area))
                stack.append((poly, {**{k: v for k, v in t.items() if k not in ('height', 'building:levels')}, 'building:levels': '6'}))
                stack.append((plate, t))
            else:
                stack.append((poly, t))
        top_floors, gfa, tallest = 0, 0, 0
        shaped = []
        for part, pt in stack:
            height, low = building_height(pt)
            floors = floors_of(pt, height)
            shaped.append((part, pt, height, low, floors))
            top_floors = max(top_floors, floors)
            tallest = max(tallest, height)
        if tower:  # the landmark's real floors and height; the crown is drawn above its roof
            top_floors = tower['floors']
            roof = tower['top'] - tower['crown']
            shaped = [(part, pt, roof if h >= tallest - .5 else min(h, roof), low, tower['floors'] if h >= tallest - .5 else f)
                      for part, pt, h, low, f in shaped]
        gfa = tower.get('gfa', 0) / SQFT if tower and tower.get('gfa') else floor_area(shaped)
        kind = building_kind(t, tallest)
        buildings.append({'poly': poly, 'tags': t, 'floors': max(1, round(top_floors)), 'gfa': gfa, 'kind': kind,
                          'name': (tower or {}).get('label') or t.get('name') or '', 'tower': tower})
        for part, pt, height, low, floors in shaped:
            pieces.append((part, pt, bi, height, low, floors))

    cells = {}
    for y in range(H):
        for x in range(W):
            w = window(x, y)
            cells[(x, y)] = {'x': x, 'y': y, 'window': w, 'pieces': [], 'names': Counter()}

    street_edges_v, street_edges_h = vset, hset

    def home_cells(g, tower=False):
        """Cells a footprint falls in, grouped where no street parts them (the lattice's in-between
        lines are not streets): a building crossing only those stays whole in its main block."""
        shares = {}
        minx, miny, maxx, maxy = g.bounds
        for x in range(max(0, int(minx)), min(W, int(maxx) + 1)):
            for y in range(max(0, int(miny)), min(H, int(maxy) + 1)):
                if (x, y) in wet_cells:  # the lake: no block there to stand on
                    continue
                a = g.intersection(box(x, y, x + 1, y + 1)).area
                if a > 1e-6:
                    shares[(x, y)] = a
        groups, seen = [], set()
        for start in shares:
            if start in seen:
                continue
            group, todo = [], [start]
            seen.add(start)
            while todo:
                c = todo.pop()
                group.append(c)
                x, y = c
                for n, open_edge in (((x + 1, y), (x + 1, y) not in street_edges_v), ((x - 1, y), (x, y) not in street_edges_v),
                                     ((x, y + 1), (x, y + 1) not in street_edges_h), ((x, y - 1), (x, y) not in street_edges_h)):
                    if n in shares and n not in seen and open_edge:
                        seen.add(n)
                        todo.append(n)
            groups.append(group)
        # Each block keeps its own part of the building (clearing a block clears only what stands on
        # it), but a sliver past a line that is no street is dropped, so a tower is not cut in two.
        homes = []
        for group in groups:
            total = sum(shares[c] for c in group)
            if tower and len(group) > 1:  # a tower stays whole: moved onto its main block
                main = max(group, key=lambda c: shares[c])
                homes.append((main, ('shift', nudge(g, cells[main]['window']))))
                continue
            for c in group:
                if shares[c] >= .35 * total:
                    homes.append((c, cells[c]['window']))
        return homes

    wet_cells = {(x, y) for x in range(W) for y in range(H)
                 if not lake_grid.is_empty and lake_grid.intersection(box(x, y, x + 1, y + 1)).area > .55}
    building_home = {}
    for bi, bld in enumerate(buildings):
        g = grid_poly(bld['poly'], .01)
        if g is not None and not g.is_empty:
            bld['grid'] = g
            building_home[bi] = home_cells(g, bld['floors'] >= 20)
            c = g.centroid
            # building=yes houses off the main streets (Bouldin, Travis Heights, West Campus) are homes
            if bld['kind'] == 'shop' and bld['floors'] <= 2 and bld['poly'].area < 230 and \
                    (c.y >= SOUTH and int(c.x) not in (9, 10) or c.y < MLK):
                bld['kind'] = 'home'
    for poly, t, bi, height, low, floors in pieces:
        g = grid_poly(poly)
        if g is None or g.is_empty or bi not in building_home:
            continue
        outline = buildings[bi]['tags']
        kind = buildings[bi]['kind'] if 'building:part' not in t else building_kind({**outline, **t}, height)
        z1 = max(2, round(height * Z_PER_M))
        z0 = round(low * Z_PER_M)
        if z1 <= z0:
            continue
        for (x, y), area in building_home[bi]:
                cell = cells[(x, y)]
                if isinstance(area, tuple):  # a whole tower, moved onto its block
                    clip = translate(g, *area[1]).intersection(cell['window'])
                    area = cell['window']
                else:
                    clip = g.intersection(area)
                for piece in getattr(clip, 'geoms', [clip]):
                    if piece.geom_type != 'Polygon' or piece.area < (.0035 if z1 <= 6 else .0025):  # sheds go
                        continue
                    piece = piece.simplify(.01 if z1 > 6 else .014)
                    if z1 <= 6 and piece.area < .012 and not piece.is_empty:  # a house: its outline as a box
                        rect = piece.minimum_rotated_rectangle
                        if rect.geom_type == 'Polygon' and piece.area > .7 * rect.area:
                            piece = rect.intersection(area)
                    if piece.is_empty or piece.geom_type != 'Polygon':
                        continue
                    cell['pieces'].append({'kind': kind, 'z0': z0, 'z1': z1, 'poly': piece, 'area': piece.area,
                                           'levels': max(1, round(floors)), 'name': buildings[bi]['name'], 'b': bi,
                                           'frost': outline.get('name') == 'Frost Bank Tower' and z0 == 0})
                    if buildings[bi]['name']:
                        cell['names'][buildings[bi]['name']] += piece.area * max(1, height)
    # A landmark's tower is one prism under its crown, even where OSM draws it in sections.
    for cell in cells.values():
        for bi in {p['b'] for p in cell['pieces'] if buildings[p['b']]['tower']}:
            top = max(p['z1'] for p in cell['pieces'] if p['b'] == bi)
            parts = [p for p in cell['pieces'] if p['b'] == bi and p['z1'] == top]
            if len(parts) > 1:
                merged = unary_union([p['poly'] for p in parts]).buffer(.015, join_style='mitre').buffer(-.015, join_style='mitre')
                if merged.geom_type != 'Polygon':
                    merged = merged.convex_hull
                merged = merged.intersection(cell['window']).simplify(.01)
                if merged.geom_type == 'Polygon':
                    keep = {**parts[0], 'poly': merged, 'area': merged.area}
                    cell['pieces'] = [p for p in cell['pieces'] if p not in parts] + [keep]
    # Each building's ground footprint on the grid, for parcels.
    footprints = defaultdict(list)  # cell -> [(building index, footprint polygon in the cell)]
    for bi, bld in enumerate(buildings):
        if bi not in building_home:
            continue
        g = bld['grid']
        bld['grid_area'] = g.area
        for (x, y), area in building_home[bi]:
            if isinstance(area, tuple):
                clip = translate(g, *area[1]).intersection(cells[(x, y)]['window'])
            else:
                clip = g.intersection(area)
            if clip.area >= .0025:
                footprints[(x, y)].append((bi, clip))

    # Each block: water, civic ground (parks, campus, Capitol, I-35) or a lot.
    capitol = to_grid(P(*LANDMARKS['capitol']))
    ut = to_grid(P(*LANDMARKS['ut']))
    grounds_grid = grid_poly(grounds_real, .01) if not grounds_real.is_empty else Polygon()
    out_cells = []
    free = []
    for (x, y), cell in sorted(cells.items(), key=lambda kv: (kv[0][1], kv[0][0])):
        w = cell['window']
        whole = box(x, y, x + 1, y + 1)
        wet = lake_grid.intersection(whole).area if not lake_grid.is_empty else 0
        if wet > .55:
            continue
        green = green_grid.intersection(w).area / w.area if not green_grid.is_empty else 0
        on_campus = not campus_grid.is_empty and campus_grid.contains(Point(x + .5, y + .5))
        landmark = int(capitol[0]) == x and int(capitol[1]) == y or int(ut[0]) == x and int(ut[1]) == y
        under_deck = not corridor_grid.is_empty and corridor_grid.intersection(w).area > .4 * w.area
        area = sum(p['area'] for p in cell['pieces'])
        tallest = max((p['z1'] for p in cell['pieces']), default=0)
        top_floors = max((p['levels'] for p in cell['pieces']), default=0)
        coverage = area / w.area
        built_up = coverage > .2 or top_floors >= 8  # a tower by a park is still a lot (Waterline)
        civic = landmark or under_deck or on_campus or wet > .25 or (green > .45 and not built_up)
        gfa = sum(buildings[bi]['gfa'] * f.area / max(buildings[bi].get('grid_area', f.area), 1e-9) for bi, f in footprints[(x, y)])
        occupied = cell['pieces'] and (coverage > .12 or tallest > 3.6 * 3 * Z_PER_M)
        record = {'x': x, 'y': y}
        if civic:
            record['civic'] = 1
        if under_deck:
            record['kind'] = 'highway'
            cell['pieces'] = []
        parcels = None
        if not civic and occupied:
            kinds = Counter()
            for p in cell['pieces']:
                kinds[p['kind']] += p['area'] * (p['z1'] - p['z0'])
            parcels = make_parcels(cell, footprints[(x, y)], buildings, cell_m2.get((x, y), 108 * 108),
                                   land_rate(x, y), parking_union)
            record['existing'] = {
                'kind': kinds.most_common(1)[0][0],
                'height': tallest,
                'floors': top_floors,
                'occupants': max(4, round(gfa / 450)),
                'removal': max(50, round(sum(p.pop('_removal') for p in parcels) / 10) * 10),
            }
        if not civic and not occupied:
            cell['pieces'] = []
            free.append((x, y))
            parcels = make_parcels(cell, [], buildings, cell_m2.get((x, y), 108 * 108), land_rate(x, y), parking_union)
            for p in parcels:
                p.pop('_removal', None)
        name = cell['names'].most_common(1)[0][0] if cell['names'] else None
        record['name'] = name or corner(x, y)
        ordered = sorted(cell['pieces'], key=lambda p: (-p['z1'], -p['area']))
        record['b'] = [[KINDS.index(p['kind']) + (100 if p['frost'] else 0), p['z0'], p['z1']] + flat(p['poly'], 3 if p['z1'] > 40 else 2)
                       for p in ordered]
        if parcels is not None:
            for parcel in parcels:
                owners = parcel.pop('_b')
                parcel['pieces'] = [i for i, p in enumerate(ordered) if p['b'] in owners]
            record['parcels'] = parcels
            icon = None
            for i, p in enumerate(ordered):
                tower = buildings[p['b']]['tower']
                if tower and p['z0'] == 0 or (not tower and p['levels'] >= 40 and p['z0'] == 0):
                    icon = {'piece': i, 'style': tower['style'] if tower else 'spire',
                            'crown': round((tower['crown'] if tower else 4) * Z_PER_M, 1)}
                    break
            if icon:
                record['icon'] = icon
        lots_parking = parking_union.intersection(w) if not civic and not parking_union.is_empty else None
        if lots_parking is not None and not lots_parking.is_empty and not record['b']:
            record['p'] = [flat(g) for g in getattr(lots_parking, 'geoms', [lots_parking])
                           if g.geom_type == 'Polygon' and g.area > .02]
        if civic and green > .2 and not under_deck:
            record['green'] = round(min(1, green), 2)
        out_cells.append(record)

    congress = next(k for k, c in enumerate(COLUMNS) if c and c[0] == 'Congress Avenue')
    featured = {}
    taken = set()
    for fid, fname, lat, lon in FEATURED:
        gx, gy = to_grid(P(lat, lon))
        # Nearest block that is free or low-rise (a few floors at most), as a developer would pick.
        on_congress = fid in ('congress', 'plaza')  # these two sit on Congress Avenue, in the Capitol view corridor
        # The library block faces Seaholm across one block, on the same street, as the real ones nearly do.
        beside = featured.get('seaholm') if fid == 'library' else None
        options = sorted((c for c in out_cells if 'civic' not in c and (c['x'], c['y']) not in taken and c['y'] <= LAKE_ROW and
                          ('existing' not in c or c['existing']['floors'] <= (8 if on_congress or beside else 3)) and
                          (not on_congress or c['x'] in (congress - 1, congress) and c['y'] >= ROWS.index('11th')) and
                          (not beside or abs(c['x'] - beside['x']) + abs(c['y'] - beside['y']) <= 2 and (c['x'] == beside['x'] or c['y'] == beside['y']))),
                         key=lambda c: math.hypot(c['x'] + .5 - gx, c['y'] + .5 - gy) + (.6 if 'existing' in c else 0))
        pick = options[0]
        taken.add((pick['x'], pick['y']))
        featured[fid] = {'x': pick['x'], 'y': pick['y'], 'name': fname}
        print('featured', fid, pick['x'], pick['y'], 'wanted %.1f,%.1f' % (gx, gy), 'real block:', pick['name'])

    zones = [{'id': zid, 'name': zname, 'color': color, 'label': [round(v, 2) for v in to_grid(P(lat, lon))]}
             for zid, zname, color, lat, lon in ZONES]
    points = [{'id': pid, 'x': round(to_grid(P(lat, lon))[0], 2), 'y': round(to_grid(P(lat, lon))[1], 2),
               'homes': h, 'jobs': j, 'shops': s} for pid, lat, lon, h, j, s in POINTS]
    grounds = capitol_grounds(elements, grounds_real, grid_poly, grid_line, to_grid)
    data = {
        'credit': 'Map data © OpenStreetMap contributors (ODbL)',
        'width': W, 'height': H,
        'columns': [short((c or ('', ''))[0]) for c in COLUMNS],
        'rows': [row_name(j) for j in range(nr)],
        'streets': {'v': [list(s) for s in vertical], 'h': [list(s) for s in horizontal],
                    'pv': [list(s) for s in walk_v], 'ph': [list(s) for s in walk_h]},
        'cells': out_cells,
        'featured': featured,
        'zones': zones,
        'points': points,
        'capitol': [round(v, 3) for v in capitol], 'ut': [round(v, 3) for v in ut],
        'corridor': {'x': congress, 'from': ROWS.index('11th')},
        'lake': [flat(p) for p in lake], 'lakeLabel': lake_label, 'bridges': bridges,
        'highway': highway,
        'grounds': grounds,
        'green': [flat(g) for g in getattr(green_grid, 'geoms', [green_grid]) if g.geom_type == 'Polygon' and g.area > .01],
        'kinds': KINDS,
    }
    text = json.dumps(data, separators=(',', ':'))
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('// Built by data/build.py from OpenStreetMap. Map data © OpenStreetMap contributors (ODbL).\n')
        f.write('export const MAP = ' + text + ';\n')
    lots = [c for c in out_cells if 'civic' not in c]
    print('size %.0f kB' % (len(text) / 1024), 'map %d x %d' % (W, H), 'blocks', len(out_cells), 'lots', len(lots),
          'civic', len(out_cells) - len(lots), 'highway', sum(1 for c in out_cells if c.get('kind') == 'highway'),
          'free', len(free), 'parcels', sum(len(c.get('parcels', [])) for c in out_cells),
          'pieces', sum(len(c['b']) for c in out_cells),
          'streets', len(vertical), len(horizontal), 'walks', len(walk_v), len(walk_h), 'decks', len(highway))


def underground(t):
    """Below ground (the Capitol Extension, garages under plazas): not drawn."""
    if t.get('location') in ('underground', 'below_ground'):
        return True
    return layer(t) < 0 and t.get('location') not in ('surface', 'roof', 'overground')


def podium_levels(inside):
    """Floors of an untagged building:part: the lowest tagged part's, at most eight."""
    vals = [levels(t.get('building:levels')) or (metres(t.get('height')) or 0) / 3.7 for _, t in inside
            if 'height' in t or 'building:levels' in t]
    vals = [v for v in vals if v]
    return str(int(min(8, min(vals)))) if vals else '4'


def floors_of(t, height):
    lv = levels(t.get('building:levels'))
    if lv is None and t.get('name') in FLOORS:
        lv = FLOORS[t['name']]
    if lv is None:
        lv = height / 3.7
    ml = levels(t.get('building:min_level')) or 0
    return max(1, lv - ml) if lv > ml else max(1, lv)


def floor_area(shaped):
    """Gross floor area (m²) of a building's stacked parts, each floor counted once.
    A plain outline round a podium overstates a tower: above six floors only a plate of at most
    2,000 m² counts."""
    if len(shaped) == 1:
        part, _, height, low, floors = shaped[0]
        a = part.area
        return a * min(floors, 6) + min(a, 2000) * max(0, floors - 6)
    bands = sorted({0} | {round(low / 3.7) for _, _, _, low, _ in shaped} |
                   {round(low / 3.7 + f) for _, _, _, low, f in shaped})
    total = 0
    for lo, hi in zip(bands, bands[1:]):
        live = [part for part, _, _, low, f in shaped if round(low / 3.7) <= lo and round(low / 3.7 + f) >= hi]
        if live:
            total += unary_union(live).area * (hi - lo)
    return total


def interstate(elements, grid_line, mapbox):
    """I-35's main lanes as deck polylines in grid units, and its corridor (real units).
    Heights come from OSM's bridge layers (about 7 m a layer). Between two bridges a carriageway
    stays up on its embankment; past the last one it ramps down to the ground over about 250 m."""
    ways = {}
    ends = defaultdict(list)
    for e in elements:
        t = e.get('tags', {})
        if e['type'] != 'way' or not e.get('geometry') or not e.get('nodes'):
            continue
        ref = t.get('ref', '') + ' ' + t.get('name', '')
        if t.get('highway') != 'motorway' or not ('I 35' in ref or 'Purple Heart' in ref):
            continue
        lv = layer(t)
        if lv == 0 and t.get('bridge') in ('yes', 'viaduct'):
            lv = 1
        lanes = int(levels(t.get('lanes')) or 3)
        line = LineString(way_line(e))
        ways[e['id']] = {'line': line, 'z': lv * M_PER_LAYER if lv else None, 'lanes': lanes, 'a': e['nodes'][0], 'b': e['nodes'][-1]}
        ends[e['nodes'][0]].append(e['id'])
        ends[e['nodes'][-1]].append(e['id'])
    corridor = unary_union([w['line'].buffer(26) for w in ways.values()]) if ways else Polygon()

    def nearest_deck(node, came_from, reach=650):
        """Distance along the carriageway from a node to the nearest bridge, and that bridge's height."""
        best = None
        stack = [(0, node, came_from)]
        seen = set()
        while stack:
            stack.sort(key=lambda s: -s[0])
            d, n, prev = stack.pop()
            if d > reach or (n, prev) in seen:
                continue
            seen.add((n, prev))
            for wid in ends[n]:
                if wid == prev:
                    continue
                w = ways[wid]
                if w['z'] is not None:
                    if best is None or d < best[0]:
                        best = (d, w['z'])
                    continue
                stack.append((d + w['line'].length, w['b'] if w['a'] == n else w['a'], wid))
        return best

    pieces = []  # (z in map units, lanes, LineString)
    for wid, w in ways.items():
        line = w['line'].segmentize(12)
        if w['z'] is not None:
            pieces.append((round(w['z'] * Z_PER_M * 2) / 2, w['lanes'], line))
            continue
        back, fwd = nearest_deck(w['a'], wid), nearest_deck(w['b'], wid)
        total = line.length
        coords = list(line.coords)
        zs, s = [], 0
        for i, p in enumerate(coords):
            if i:
                s += math.dist(coords[i - 1], p)
            db = back[0] + s if back else None
            df = fwd[0] + total - s if fwd else None
            if back and fwd and db + df < 650:  # embankment between two bridges
                z = back[1] + (fwd[1] - back[1]) * db / (db + df)
            else:
                z = max([zb * max(0, 1 - d / 250) for d, zb in ((db, back and back[1]), (df, fwd and fwd[1])) if d is not None] + [0])
            zs.append(round(z * Z_PER_M * 2) / 2)
        run = [coords[0]]
        for i in range(1, len(coords)):
            run.append(coords[i])
            if i == len(coords) - 1 or zs[i + 1] != zs[i]:
                if len(run) >= 2:
                    pieces.append((max(zs[i - 1], zs[i]) if len(run) == 2 else zs[i], w['lanes'], LineString(run)))
                run = [coords[i]]
    groups = defaultdict(list)
    for z, lanes, line in pieces:
        groups[(z, lanes)].append(line)
    decks = []
    for (z, lanes), lines in sorted(groups.items()):
        merged = linemerge(lines)
        for line in getattr(merged, 'geoms', [merged]):
            g = grid_line(line).intersection(mapbox)
            for part in getattr(g, 'geoms', [g]):
                if part.geom_type != 'LineString' or part.length < .03:
                    continue
                pts = [round(v, 3) for p in part.simplify(.012).coords for v in p]
                decks.append({'pts': pts, 'z': z, 'w': round(.03 + lanes * 3.7 / 108, 3), 'lanes': lanes})
    decks.sort(key=lambda d: (d['z'], d['pts'][1]))
    return decks, corridor


def capitol_grounds(elements, grounds_real, grid_poly, grid_line, to_grid):
    """The Capitol's lawns, walks (the Great Walk from 11th Street up to the south door) and trees."""
    if grounds_real.is_empty:
        return None
    lawns, walks, buildings = [], [], []
    for e in elements:
        t = e.get('tags', {})
        if e['type'] not in ('way', 'relation'):
            continue
        if t.get('landuse') == 'grass' or t.get('leisure') == 'garden':
            for poly in polygons_of(e):
                if grounds_real.buffer(5).contains(poly.representative_point()):
                    lawns.append(poly)
        elif t.get('highway') in ('footway', 'pedestrian', 'path') and e['type'] == 'way' and e.get('geometry'):
            line = LineString(way_line(e))
            if grounds_real.contains(line.interpolate(.5, normalized=True)) and line.length > 8:
                walks.append(line)
        elif 'building' in t and not underground(t) and (metres(t.get('height')) or 9) > 3:
            for poly in polygons_of(e):
                if grounds_real.contains(poly.representative_point()) and (t.get('name') and 'Exten' not in t['name']):
                    buildings.append(poly)
    lawn_real = unary_union(lawns).buffer(.6).buffer(-.6)
    lawn = []
    for part in getattr(lawn_real, 'geoms', [lawn_real]):
        if part.geom_type == 'Polygon' and part.area > 60:
            g = grid_poly(part, .008)
            if g is not None and not g.is_empty:
                lawn.extend(p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.area > .0008)
    merged = linemerge(walks)
    walk_lines = []
    for line in getattr(merged, 'geoms', [merged]):
        g = grid_line(line, 6).simplify(.006)
        if g.length > .05:
            walk_lines.append([round(v, 3) for p in g.coords for v in p])
    # Live oaks and pecans stand round the lawns, off the walks and away from buildings.
    blocked = unary_union([w.buffer(5) for w in walks] + [b.buffer(6) for b in buildings])
    trees = []
    minx, miny, maxx, maxy = lawn_real.bounds
    step = 17
    for i, yy in enumerate(frange(miny, maxy, step)):
        for xx in frange(minx + (step / 2 if i % 2 else 0), maxx, step):
            jx, jy = (math.sin(xx * 12.9898 + yy * 78.233) * 43758.5453) % 1, (math.sin(xx * 39.346 + yy * 11.135) * 24634.6345) % 1
            q = Point(xx + (jx - .5) * 7, yy + (jy - .5) * 7)
            if lawn_real.contains(q) and not blocked.contains(q):
                gx, gy = to_grid((q.x, q.y))
                trees.append([round(gx, 3), round(gy, 3)])
    return {'lawn': [flat(p, 3) for p in lawn], 'walks': walk_lines, 'trees': trees}


def frange(a, b, step):
    v = a
    while v <= b:
        yield v
        v += step


def land_rate(x, y):
    """Land, $ per sq ft, for a block by where it sits (see LAND_RATE)."""
    r = ROWS.index
    if x >= len(COLUMNS) - 2:
        return LAND_RATE['east']
    if y >= SOUTH:  # South Congress, Bouldin Creek, Travis Heights
        if y < ROWS.index('Academy Drive'):
            return LAND_RATE['soco-waterfront'] if 5 <= x <= 14 else LAND_RATE['bouldin']
        if x in (9, 10):
            return LAND_RATE['soco']
        return LAND_RATE['bouldin'] if x < 9 else LAND_RATE['travis-heights']
    if y > LAKE_ROW:
        return LAND_RATE['soco-waterfront']
    if y < MLK:  # UT and West Campus
        if x in (6, 7):
            return LAND_RATE['drag']
        return LAND_RATE['west-campus'] if x < 6 else LAND_RATE['campus-east']
    if y >= r('7th'):
        if 7 <= x <= 12:
            return LAND_RATE['core'] if x in (9, 10) and r('2nd') >= y >= r('7th') else LAND_RATE['cbd']
        return LAND_RATE['warehouse'] if x < 7 else LAND_RATE['rainey'] if y >= r('3rd') else LAND_RATE['east-cbd']
    if y >= r('11th'):
        return LAND_RATE['cbd-north'] if 7 <= x <= 12 else LAND_RATE['capitol-west'] if x < 7 else LAND_RATE['east-cbd'] * .85
    return LAND_RATE['capitol'] if 7 <= x <= 12 else LAND_RATE['capitol-west'] if x < 7 else LAND_RATE['capitol-east']


def building_rate(kind, floors):
    """What a standing building is worth, $ per sq ft of floor space: class A towers $450-650,
    hotels about $400, mid-rises $250-300, older low-rise $120-200, garages $80."""
    if kind == 'garage':
        return 80
    if floors >= 20:
        return 400 if kind == 'hotel' else min(650, 450 + (floors - 20) * 5)
    if kind == 'hotel':
        return 400 if floors >= 8 else 250
    if floors >= 8:
        return 300
    if floors >= 4:
        return 220
    return {'home': 200, 'shop': 180, 'office': 170, 'works': 120, 'church': 150, 'civic': 180, 'campus': 220}.get(kind, 160)


def demolition_rate(floors):
    """Taking a building down, $ per sq ft of floor space: $15 for a low-rise to $30 for a supertall."""
    return 15 + 15 * min(1, max(0, floors - 3) / 60)


MAX_PARCELS = 6  # at most this many parcels a block; the smallest buildings share
MAX_HOMES = 4    # a block of houses: neighbours share


def make_parcels(cell, prints, buildings, block_m2, rate, parking_union):
    """Split a block into parcels: one per standing building (sheds and garages go with their
    neighbour; at most six parcels a block, four on a block of houses), plus
    open ground as surface lots. Each building keeps its own footprint; open ground goes to the
    nearest building within about 25 m. Values in $k."""
    w = cell['window']
    scale = block_m2  # m² per grid unit² in this block
    x, y = cell['x'], cell['y']
    groups = []
    for bi, fp in sorted(prints, key=lambda item: -item[1].area):
        if groups and fp.area * scale < 150:
            near = min(groups, key=lambda g: g['shape'].distance(fp))
            near['b'].append(bi)
            near['shape'] = unary_union([near['shape'], fp])
        else:
            groups.append({'b': [bi], 'shape': fp})
    homes = sum(buildings[bi]['kind'] == 'home' and buildings[bi]['floors'] <= 3 for bi, _ in prints)
    cap = MAX_HOMES if homes > .6 * max(1, len(prints)) else MAX_PARCELS
    while len(groups) > cap:  # the smallest joins its nearest neighbour
        small = min(groups, key=lambda g: g['shape'].area)
        groups.remove(small)
        near = min(groups, key=lambda g: g['shape'].distance(small['shape']))
        near['b'].extend(small['b'])
        near['shape'] = unary_union([near['shape'], small['shape']])
    shapes = []
    if groups:
        built = unary_union([g['shape'] for g in groups])
        open_ground = w.difference(built)
        regions = assign_regions(w, [g['shape'] for g in groups])
        claimed = Polygon()
        for g, region in zip(groups, regions):
            own = unary_union([g['shape'].intersection(w), region.intersection(open_ground).intersection(g['shape'].buffer(.24))])
            own = own.difference(claimed)
            claimed = unary_union([claimed, own])
            shapes.append(own)
    taken = unary_union(shapes) if shapes else Polygon()
    rest = w.difference(taken)
    open_parts = []
    for part in sorted(getattr(rest, 'geoms', [rest]), key=lambda p: -p.area):
        if part.geom_type != 'Polygon' or part.is_empty:
            continue
        if part.area < .03 and shapes:  # a sliver: the yard of the neighbour it touches most
            i = max(range(len(shapes)), key=lambda i: shapes[i].buffer(.005).intersection(part).area)
            shapes[i] = unary_union([shapes[i], part])
        else:
            open_parts.append(part)
    # Big open ground (a whole empty block) is usually two owners: split it along its long side.
    split = []
    for part in open_parts:
        minx, miny, maxx, maxy = part.bounds
        if part.area > .45:
            if maxx - minx >= maxy - miny:
                cut = (box(minx, miny, (minx + maxx) / 2, maxy), box((minx + maxx) / 2, miny, maxx, maxy))
            else:
                cut = (box(minx, miny, maxx, (miny + maxy) / 2), box(minx, (miny + maxy) / 2, maxx, maxy))
            split.extend(part.intersection(c) for c in cut)
        else:
            split.append(part)
    out = []
    for i, shape in enumerate(shapes + split):
        poly = largest(shape.buffer(.008, join_style='mitre').buffer(-.008, join_style='mitre').simplify(.03))
        if poly is None or poly.area < .002:
            continue
        g = groups[i] if i < len(groups) else None
        a = shape.area * scale
        noise = .92 + .16 * ((math.sin(x * 12.99 + y * 78.23 + i * 3.7) * 43758.55) % 1)
        land = a * SQFT * rate * noise / 1000
        bldg, gfa, removal, floors, name = 0, 0, 0, 0, ''
        if g:
            best = max(g['b'], key=lambda bi: (buildings[bi]['floors'], buildings[bi]['gfa']))
            for bi in g['b']:
                bld = buildings[bi]
                share = min(1, (sum(fp.area for b2, fp in prints if b2 == bi)) / max(bld.get('grid_area', 1e-9), 1e-9))
                area = bld['gfa'] * share
                gfa += area
                bldg += area * SQFT * building_rate(bld['kind'], bld['floors']) / 1000
                removal += area * SQFT * demolition_rate(bld['floors']) / 1000
            floors = buildings[best]['floors']
            name = buildings[best]['name']
        elif not parking_union.is_empty and parking_union.intersection(shape).area > .4 * shape.area:
            name = 'Surface lot'
        parcel = {'a': round(a), 'land': round_k(land), 'bldg': round_k(bldg), 'floors': floors, 'name': name,
                  'poly': flat(poly, 2)}
        if gfa:
            parcel['area'] = round(gfa)
        parcel.update({'_b': set(g['b']) if g else set(), '_removal': removal})
        out.append(parcel)
    return out


def assign_regions(window, shapes):
    """Nearest-building split of a block (a Voronoi diagram of points on each footprint's edge)."""
    if len(shapes) == 1:
        return [window]
    pts, owner = [], []
    for i, s in enumerate(shapes):
        for poly in getattr(s, 'geoms', [s]):
            if poly.geom_type != 'Polygon':
                continue
            ring = poly.exterior.segmentize(.05)
            for p in list(ring.coords)[:-1]:
                pts.append((round(p[0], 3), round(p[1], 3)))
                owner.append(i)
    seen = {}
    for p, i in zip(pts, owner):
        seen.setdefault(p, i)
    pts, owner = list(seen), list(seen.values())
    cells = shapely.voronoi_polygons(MultiPoint(pts), extend_to=window.buffer(.5))
    tree = STRtree([Point(p) for p in pts])
    found = [[] for _ in shapes]
    for c in cells.geoms:
        hits = tree.query(c, predicate='contains')
        if len(hits):
            found[owner[hits[0]]].append(c)
    out = []
    for f in found:
        try:
            out.append(shapely.coverage_union_all(f).intersection(window) if f else Polygon())
        except shapely.errors.GEOSException:
            out.append(unary_union([c.buffer(1e-7) for c in f]).intersection(window))
    return out


def shrink(poly, area):
    """The footprint pulled in evenly from every side until it covers about this area."""
    lo, hi = 0, math.sqrt(poly.area)
    best = poly
    for _ in range(20):
        mid = (lo + hi) / 2
        inner = poly.buffer(-mid, join_style='mitre')
        inner = max(getattr(inner, 'geoms', [inner]), key=lambda p: p.area) if not inner.is_empty else None
        if inner is not None and inner.area >= area:
            best, lo = inner, mid
        else:
            hi = mid
    return best


def nudge(g, window):
    """The smallest move that brings a footprint inside a block's window."""
    minx, miny, maxx, maxy = g.bounds
    wx0, wy0, wx1, wy1 = window.bounds
    dx = (wx0 - minx if minx < wx0 else 0) + (wx1 - maxx if maxx > wx1 else 0)
    dy = (wy0 - miny if miny < wy0 else 0) + (wy1 - maxy if maxy > wy1 else 0)
    return (dx, dy)


def largest(shape):
    polys = [p for p in getattr(shape, 'geoms', [shape]) if p.geom_type == 'Polygon' and not p.is_empty]
    return max(polys, key=lambda p: p.area) if polys else None


def round_k(v):
    """$k, to $10k below $1M, $100k above."""
    return int(round(v, -1) if v < 1000 else round(v, -2))


def median_x(lines, rot):
    xs = sorted(rot(p)[0] for g in lines.geoms for p in g.coords)
    return xs[len(xs) // 2]


def fill(lattice):
    """Missing crossings sit between their neighbours (rows first, then columns), or continue the edge spacing."""
    nc, nr = len(lattice), len(lattice[0])
    for _ in range(4):
        for j in range(nr):
            known = [k for k in range(nc) if lattice[k][j] is not None]
            if len(known) >= 2:
                for k in range(nc):
                    if lattice[k][j] is None:
                        lo = max((i for i in known if i < k), default=None)
                        hi = min((i for i in known if i > k), default=None)
                        if lo is not None and hi is not None:
                            f = (k - lo) / (hi - lo)
                            lattice[k][j] = lerp(lattice[lo][j], lattice[hi][j], f)
        if _ >= 2:  # past the last crossing in a row: copy the step from the nearest row that has it
            for j in range(nr):
                known = [k for k in range(nc) if lattice[k][j] is not None]
                if not known:
                    continue
                for k in range(known[-1] + 1, nc):
                    lattice[k][j] = lattice[k][j] or transport(lattice, k, j, k - 1)
                for k in range(known[0] - 1, -1, -1):
                    lattice[k][j] = lattice[k][j] or transport(lattice, k, j, k + 1)
        for k in range(nc):
            known = [j for j in range(nr) if lattice[k][j] is not None]
            if len(known) >= 2:
                for j in range(nr):
                    if lattice[k][j] is None:
                        lo = max((i for i in known if i < j), default=None)
                        hi = min((i for i in known if i > j), default=None)
                        if lo is not None and hi is not None:
                            lattice[k][j] = lerp(lattice[k][lo], lattice[k][hi], (j - lo) / (hi - lo))
                        elif lo is not None and lo >= 1 and _ == 3:  # extend south, one average block each row
                            cols = [c for c in range(nc) if lattice[c][lo] is not None and lattice[c][lo - 1] is not None]
                            step = (sum(lattice[c][lo][0] - lattice[c][lo - 1][0] for c in cols) / len(cols),
                                    sum(lattice[c][lo][1] - lattice[c][lo - 1][1] for c in cols) / len(cols))
                            n = j - lo
                            lattice[k][j] = (lattice[k][lo][0] + step[0] * n, lattice[k][lo][1] + step[1] * n)
    missing = [(k, j) for k in range(nc) for j in range(nr) if lattice[k][j] is None]
    if missing:
        raise SystemExit('lattice gaps: %s' % missing)


def transport(lattice, k, j, neighbour):
    """Place (k, j) one block from (neighbour, j), using the same step as the nearest row that has both."""
    nr = len(lattice[0])
    base = lattice[neighbour][j]
    if base is None:
        return None
    for d in range(1, nr):
        for jj in (j - d, j + d):
            if 0 <= jj < nr and lattice[k][jj] is not None and lattice[neighbour][jj] is not None:
                a, b = lattice[neighbour][jj], lattice[k][jj]
                return (base[0] + b[0] - a[0], base[1] + b[1] - a[1])
    return None


def lerp(a, b, f):
    return (a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f)


def row_name(j):
    row = ROWS[j]
    if row == '+':
        return ''
    if isinstance(row, tuple):
        return short(row[1])
    return short(row)


def col_name(k, j):
    col = COLUMNS[k]
    if col is None:
        return ''
    return col[2] if j >= SOUTH else col[0] if j >= MLK else col[1]


def report(lattice):
    nc, nr = len(lattice), len(lattice[0])
    for j in range(nr):
        row = []
        for k in range(nc - 1):
            a, b = lattice[k][j], lattice[k + 1][j]
            row.append('%3.0f' % math.hypot(b[0] - a[0], b[1] - a[1]))
        print('%-20s' % (row_name(j) or '+'), ' '.join(row))


def fit_affine(lattice):
    rows = []
    for k in range(len(lattice)):
        for j in range(len(lattice[0])):
            rows.append((lattice[k][j], k, j))

    def solve(target):
        import itertools
        m = [[0.0] * 3 for _ in range(3)]
        v = [0.0] * 3
        for (x, y), k, j in rows:
            f = (x, y, 1.0)
            t = k if target == 0 else j
            for a, b in itertools.product(range(3), range(3)):
                m[a][b] += f[a] * f[b]
            for a in range(3):
                v[a] += f[a] * t
        return gauss(m, v)
    cx, cy = solve(0), solve(1)
    return lambda p: (cx[0] * p[0] + cx[1] * p[1] + cx[2], cy[0] * p[0] + cy[1] * p[1] + cy[2])


def gauss(m, v):
    n = len(v)
    a = [row[:] + [v[i]] for i, row in enumerate(m)]
    for i in range(n):
        p = max(range(i, n), key=lambda r: abs(a[r][i]))
        a[i], a[p] = a[p], a[i]
        for r in range(n):
            if r != i:
                f = a[r][i] / a[i][i]
                for c in range(i, n + 1):
                    a[r][c] -= f * a[i][c]
    return [a[i][n] / a[i][i] for i in range(n)]


def inverse_bilinear(q, p):
    (x0, y0), (x1, y1), (x2, y2), (x3, y3) = q
    u, v = .5, .5
    for _ in range(12):
        fx = (1 - u) * (1 - v) * x0 + u * (1 - v) * x1 + u * v * x2 + (1 - u) * v * x3 - p[0]
        fy = (1 - u) * (1 - v) * y0 + u * (1 - v) * y1 + u * v * y2 + (1 - u) * v * y3 - p[1]
        dxu = -(1 - v) * x0 + (1 - v) * x1 + v * x2 - v * x3
        dxv = -(1 - u) * x0 - u * x1 + u * x2 + (1 - u) * x3
        dyu = -(1 - v) * y0 + (1 - v) * y1 + v * y2 - v * y3
        dyv = -(1 - u) * y0 - u * y1 + u * y2 + (1 - u) * y3
        det = dxu * dyv - dxv * dyu
        if abs(det) < 1e-9:
            break
        du = (fx * dyv - fy * dxv) / det
        dv = (fy * dxu - fx * dyu) / det
        u, v = u - du, v - dv
        if abs(du) + abs(dv) < 1e-7:
            break
    return u, v


def min_levels(inside):
    vals = [levels(t.get('building:min_level')) for _, t in inside]
    vals = [v for v in vals if v]
    return str(int(min(vals))) if vals else '2'


def building_height(t):
    h = metres(t.get('height'))
    lv = levels(t.get('building:levels'))
    if h is None and lv is None and t.get('name') in FLOORS and 'building:part' not in t:
        lv = FLOORS[t['name']]
    if h is None or (lv and h < lv * 2.2):  # some heights are wrong (a 29-floor tower tagged 23 m)
        if lv:
            h = lv * 3.7 + (levels(t.get('roof:levels')) or 0) * 3
        elif h is None:
            h = {'house': 6, 'detached': 6, 'shed': 3, 'garage': 3.5, 'church': 14, 'cathedral': 22,
                 'stadium': 30, 'university': 14, 'school': 9}.get(t.get('building'), 8)
    low = metres(t.get('min_height'))
    if low is None:
        ml = levels(t.get('building:min_level'))
        low = ml * 3.7 if ml else 0
    return h, low


def building_kind(t, height):
    b = t.get('building', t.get('building:part', 'yes'))
    if b == 'construction' or t.get('construction'):
        # Under construction in OpenStreetMap: built by now (Waterline opened in 2026). Its use is the
        # construction tag's, or what it was before.
        b = t.get('construction') if t.get('construction') not in (None, 'yes') else 'yes'
        t = {**t, 'building': b}
    use = ' '.join(str(t.get(k, '')) for k in ('building', 'amenity', 'tourism', 'office', 'shop', 'name')).lower()
    if 'hotel' in use or t.get('tourism') in ('hotel', 'motel', 'hostel'):
        return 'hotel'
    if b in ('church', 'cathedral', 'chapel', 'temple', 'synagogue', 'mosque') or t.get('amenity') == 'place_of_worship':
        return 'church'
    if b in ('parking', 'garage', 'garages') or t.get('amenity') == 'parking' or 'parking' in use or 'garage' in use:
        return 'garage'
    if b in ('university', 'college', 'school', 'dormitory', 'stadium') or t.get('amenity') in ('university', 'college', 'school'):
        return 'campus'
    if b in ('civic', 'government', 'public', 'courthouse', 'fire_station', 'hospital', 'library', 'museum', 'train_station') or \
            t.get('amenity') in ('courthouse', 'townhall', 'library', 'fire_station', 'police', 'hospital', 'arts_centre', 'theatre') or \
            t.get('office') == 'government':
        return 'civic'
    if b in ('apartments', 'residential', 'house', 'detached', 'semidetached_house', 'terrace') or 'residences' in use or 'lofts' in use:
        return 'home'
    if b in ('office',) or t.get('office'):
        return 'office'
    if b in ('retail', 'commercial', 'supermarket', 'kiosk') or t.get('shop'):
        return 'shop' if height < 25 else 'office'
    if b in ('industrial', 'warehouse', 'service', 'shed', 'greenhouse', 'transformer_tower'):
        return 'works'
    return 'tower' if height >= 25 else 'shop'


def short(name):
    if not name:
        return ''
    name = SHORT.get(name, name)
    return re.sub(r'\s+(Street|Avenue|Boulevard)$', '', name)


def corner(x, y):
    """A block's address: its north street and west street."""
    j = y
    while j > 0 and ROWS[j] == '+':
        j -= 1
    ew = row_name(j) if y <= LAKE_ROW or j >= SOUTH else 'Lakeshore'
    ns = short(col_name(x, y) or col_name(x - 1, y) or '').rstrip('<>')
    return '%s & %s' % (ew, ns) if ns and ew != ns else ew


def flat(poly, digits=3):
    coords = list(poly.exterior.coords)[:-1]
    if Polygon(coords).exterior.is_ccw:
        coords.reverse()
    return [round(v, digits) for p in coords for v in p]


if __name__ == '__main__':
    main()
