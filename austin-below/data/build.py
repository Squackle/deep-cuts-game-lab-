"""Builds Austin Below's map (../map-data.mjs) from real downtown Austin.

Reads data/osm.json.gz (fetch.py: OpenStreetMap via Overpass, © OpenStreetMap
contributors, ODbL). Every map column and row is a real street, so each grid
cell is one real city block. A rubber-sheet lattice of real street crossings
maps the city onto the game grid: downtown's grid is turned 18° from north and
the campus grid north of MLK about 6°, and the lattice follows both.

Output: one record per block with its real buildings (footprints in grid units,
heights in map units), plus streets, the lake, parks and parking lots.
"""
import gzip, json, math, os, re, sys
from collections import Counter, defaultdict

from shapely.geometry import LineString, MultiLineString, Point, Polygon, box
from shapely.ops import linemerge, polygonize, unary_union
from shapely.strtree import STRtree

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'map-data.mjs')
LAT0, LON0 = 30.27, -97.743
KX = math.cos(math.radians(LAT0)) * 111320
KY = 110540
Z_PER_M = .41  # map height units per metre (one block, about 108 m, draws 44 px wide)
INSET = .12    # a block's buildings stop this far from a street's centre line

# West to east. Each column is a real north-south street: (name south of MLK, name north of MLK).
# None means no street there: the line sits halfway between its neighbours.
COLUMNS = [
    ('Lamar Boulevard', None), None, ('Pearl Street', None),
    ('West Avenue', None), ('Rio Grande Street', 'Rio Grande Street'), ('Nueces Street', 'Nueces Street'),
    ('San Antonio Street', 'San Antonio Street'), ('Guadalupe Street', 'Guadalupe Street'),
    ('Lavaca Street', 'Whitis Avenue'), ('Colorado Street', 'University Avenue'), ('Congress Avenue', 'Speedway'),
    ('Brazos Street', None), ('San Jacinto Boulevard', 'San Jacinto Boulevard'), ('Trinity Street', 'Trinity Street'),
    ('Neches Street', None), ('Red River Street', 'Red River Street'), ('Sabine Street', None),
    ('Interstate 35', 'Interstate 35'),
]
# North to south. Rows past Cesar Chavez are extra block-sized rows down to the lake.
ROWS = ['Dean Keeton', '25th', '24th', '23rd', '22nd', '21st', '20th', 'Martin Luther King',
        '18th', '17th', '16th', '15th', '14th', '13th', '12th', '11th', '10th', '9th', '8th', '7th',
        '6th', '5th', '4th', '3rd', '2nd', 'Cesar Chavez', '+', '+', '+']
MLK = ROWS.index('Martin Luther King')
SHORT = {'Martin Luther King': 'MLK', 'Interstate 35': 'I-35'}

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
]
POINTS = [  # where the city's own people come from and go, with homes/jobs/shops weights
    ('union', 30.2866, -97.7411, 10, 38, 19), ('campus', 30.2850, -97.7370, 26, 28, 8),
    ('government', 30.2765, -97.7390, 5, 46, 7), ('market', 30.2705, -97.7535, 29, 14, 26),
    ('lakefront', 30.2645, -97.7480, 45, 12, 18), ('office-core', 30.2672, -97.7425, 12, 58, 23),
    ('trail', 30.2585, -97.7370, 33, 7, 24),
]
LANDMARKS = {'capitol': (30.27472, -97.74033), 'ut': (30.28620, -97.73938)}
# Towers OpenStreetMap has no height for yet: floors from public records.
FLOORS = {'JW Marriott Austin': 34, 'W Austin': 37, '360 Condominiums': 44, 'Four Seasons Residences': 32,
          'Gables Park Tower': 28, 'Hyatt Regency Austin': 17, 'The Bowie': 36}
SKIP_NAMES = {'Texas State Capitol', 'Main Building', 'UT Tower'}  # drawn by hand in the game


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


ROAD = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street',
        'primary_link', 'secondary_link', 'tertiary_link', 'pedestrian', 'motorway_link', 'trunk_link'}


def main():
    elements = load()
    streets = defaultdict(list)  # name -> list of LineStrings
    roads = []
    for e in elements:
        t = e.get('tags', {})
        if e['type'] == 'way' and t.get('highway') in ROAD and e.get('geometry'):
            line = LineString(way_line(e))
            name = t.get('name', '')
            streets[name].append(line)
            if t.get('highway') not in ('motorway', 'motorway_link') and t.get('area') != 'yes':
                roads.append(line)
    road_union = unary_union(roads)

    def street(pattern):
        rx = re.compile(r'\b' + re.escape(pattern) + r'\b', re.I)
        lines = [line for name, ls in streets.items() if rx.search(name) for line in ls]
        return MultiLineString(lines) if lines else None

    # Rough frame: downtown's grid angle, for initial guesses and picking among crossings.
    angle = math.radians(-18.07)
    ca, sa = math.cos(-angle), math.sin(-angle)

    def rot(p):
        return (p[0] * ca - p[1] * sa, p[0] * sa + p[1] * ca)

    nc, nr = len(COLUMNS), len(ROWS)
    lattice = [[None] * nr for _ in range(nc)]
    for k, col in enumerate(COLUMNS):
        if col is None:
            continue
        for j, row in enumerate(ROWS):
            if row == '+':
                continue
            name = col[0] if j >= MLK else col[1]
            # Lamar bends away north-west above 12th: past there the edge follows the grid instead.
            if name is None or (name == 'Lamar Boulevard' and j < ROWS.index('12th')):
                continue
            a, b = street(name), street(row)
            if a is None or b is None:
                continue
            hit = a.intersection(b)
            pts = [g for g in getattr(hit, 'geoms', [hit]) if g.geom_type == 'Point' and not g.is_empty]
            if not pts:
                gap = a.distance(b)
                if gap > 40:
                    continue
                pa, pb = nearest(a, b)
                pts = [Point((pa.x + pb.x) / 2, (pa.y + pb.y) / 2)]
            # I-35 has frontage roads either side: the map edge is the west one.
            best = min(pts, key=lambda q: rot((q.x, q.y))[0]) if 'Interstate' in name else \
                min(pts, key=lambda q: abs(rot((q.x, q.y))[0] - median_x(a, rot)))
            lattice[k][j] = (best.x, best.y)
    found = [[p is not None for p in col] for col in lattice]
    fill(lattice)
    # A crossing far from where its neighbours put it is a curve or a mismatch: drop it and fill again.
    for _ in range(3):
        bad = []
        for k in range(nc):
            for j in range(nr):
                if not found[k][j]:
                    continue
                guesses = []
                if 0 < k < nc - 1:
                    guesses.append(lerp(lattice[k - 1][j], lattice[k + 1][j], .5))
                if 0 < j < nr - 1:
                    guesses.append(lerp(lattice[k][j - 1], lattice[k][j + 1], .5))
                if guesses and max(math.dist(lattice[k][j], g) for g in guesses) > 40:
                    bad.append((k, j))
        if not bad:
            break
        print('dropped crossings', [(COLUMNS[k] and COLUMNS[k][0], ROWS[j]) for k, j in bad])
        for k, j in bad:
            found[k][j] = False
        for k in range(nc):
            for j in range(nr):
                if not found[k][j]:
                    lattice[k][j] = None
        fill(lattice)
    report(lattice)

    # Map real points onto the grid: x = column, y = row (south is +y).
    quads = {}
    for k in range(nc - 1):
        for j in range(nr - 1):
            quads[(k, j)] = (lattice[k][j], lattice[k + 1][j], lattice[k + 1][j + 1], lattice[k][j + 1])
    affine = fit_affine(lattice)

    def to_grid(p):
        gx, gy = affine(p)
        best = None
        near = [(k, j) for k in range(int(gx) - 3, int(gx) + 4) for j in range(int(gy) - 3, int(gy) + 4)]
        for k, j in near:
            if True:
                q = quads.get((min(max(k, 0), nc - 2), min(max(j, 0), nr - 2)))
                if q is None:
                    continue
                kk, jj = min(max(k, 0), nc - 2), min(max(j, 0), nr - 2)
                u, v = inverse_bilinear(q, p)
                outside = max(0, -u, u - 1) + max(0, -v, v - 1)
                if best is None or outside < best[0]:
                    best = (outside, kk + u, jj + v)
                if outside == 0:
                    return (kk + u, jj + v)
        return (best[1], best[2])

    W, H = nc - 1, nr - 1
    # Streets: a lattice edge is a street when real roads run along most of it.
    def edge_has_road(a, b):
        hits = 0
        for i in range(9):
            f = .1 + .8 * i / 8
            q = Point(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f)
            if road_union.distance(q) < 16:
                hits += 1
        return hits >= 6

    vertical = []  # x, y0, y1 for every block-long piece of street
    horizontal = []
    for k in range(nc):
        for j in range(nr - 1):
            if edge_has_road(lattice[k][j], lattice[k][j + 1]):
                vertical.append((k, j))
    for j in range(nr):
        for k in range(nc - 1):
            if edge_has_road(lattice[k][j], lattice[k + 1][j]):
                horizontal.append((k, j))
    vset, hset = set(vertical), set(horizontal)

    def window(x, y):
        return box(x + (INSET if (x, y) in vset else 0), y + (INSET if (x, y) in hset else 0),
                   x + 1 - (INSET if (x + 1, y) in vset else 0), y + 1 - (INSET if (x, y + 1) in hset else 0))

    def grid_poly(poly, simplify=.012):
        try:
            g = Polygon([to_grid(p) for p in poly.exterior.coords],
                        [[to_grid(p) for p in ring.coords] for ring in poly.interiors]).buffer(0)
        except Exception:
            return None
        return g.simplify(simplify) if simplify else g

    mapbox = box(0, 0, W, H)

    # Water: the lake (and its delta) clipped to the map.
    real_frame = Polygon([lattice[0][0], lattice[nc - 1][0], lattice[nc - 1][nr - 1], lattice[0][nr - 1]]).buffer(150)
    water = []
    for e in elements:
        t = e.get('tags', {})
        if t.get('natural') == 'water' and t.get('water') in ('reservoir', 'river') and e['type'] in ('relation', 'way'):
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
        g = grid_poly(part, .02)
        if g is None:
            continue
        g = g.intersection(mapbox)
        for piece in getattr(g, 'geoms', [g]):
            if piece.geom_type == 'Polygon' and piece.area > .02:
                lake.append(piece)
    lake_grid = unary_union(lake) if lake else Polygon()
    # The map ends at the lake: from the north shore down, it is all water.
    shore = []
    for i in range(W * 20 + 1):
        x = i / 20
        ys = [y / 40 for y in range(int((H - 3) * 40), H * 40 + 1) if lake_grid.contains(Point(x, y / 40))]
        shore.append((x, min(ys) if ys else H))
    lake_grid = unary_union([lake_grid, Polygon(shore + [(W, H), (0, H)]).buffer(0)]).intersection(mapbox)
    lake = [g for g in getattr(lake_grid, 'geoms', [lake_grid]) if g.geom_type == 'Polygon' and g.area > .02]
    bridges = []
    for e in elements:
        t = e.get('tags', {})
        if e['type'] == 'way' and t.get('bridge') == 'yes' and (t.get('highway') in ROAD or t.get('highway') in ('footway', 'cycleway', 'path')):
            line = LineString(way_line(e))
            if not water_real.is_empty and line.intersects(water_real) and line.length > 60:
                g = LineString([to_grid(p) for p in line.coords]).intersection(mapbox)
                for part in getattr(g, 'geoms', [g]):
                    if part.geom_type == 'LineString' and part.length > .3:
                        width = .1 if t.get('highway') in ('footway', 'cycleway', 'path') else .2 if t.get('highway') in ('trunk', 'primary', 'motorway') else .16
                        bridges.append([width] + [round(v, 3) for p in part.simplify(.02).coords for v in p])
    # Label the lake where it is widest from shore to the map's edge.
    widest = max((p for p in shore if 1 <= p[0] <= W * .65), key=lambda p: (round(H - p[1], 1), -abs(p[0] - W / 3)))
    lake_label = [round(widest[0], 2), round((widest[1] + H) / 2, 2)]

    # Green: parks, campus lawns. Campus: the university's own grounds.
    greens, campus = [], []
    for e in elements:
        t = e.get('tags', {})
        if t.get('leisure') in ('park', 'garden', 'pitch', 'playground', 'dog_park') or \
                t.get('landuse') in ('grass', 'recreation_ground', 'village_green', 'cemetery'):
            greens.extend(polygons_of(e))
        if t.get('amenity') in ('university', 'college') and 'Texas' in t.get('name', ''):
            campus.extend(polygons_of(e))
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
        if 'building:part' in t and t['building:part'] != 'no':
            for poly in polygons_of(e):
                parts.append((poly, t))
        elif 'building' in t and t['building'] not in ('no', 'roof', 'carport', 'ruins'):
            for poly in polygons_of(e):
                outlines.append((poly, t))
    part_tree = STRtree([p for p, _ in parts]) if parts else None
    pieces = []  # (real polygon, tags, outline tags)
    for poly, t in outlines:
        if t.get('name') in SKIP_NAMES:
            continue
        inside = []
        if part_tree is not None:
            for i in part_tree.query(poly):
                part, pt = parts[i]
                if poly.buffer(1).contains(part.representative_point()) and part.intersection(poly).area > .5 * part.area:
                    inside.append((part, pt))
        if inside and sum(p.area for p, _ in inside) > .4 * poly.area:
            covered = unary_union([p for p, _ in inside])
            for part, pt in inside:
                pieces.append((part, {**t, **pt, 'building:part': 'yes'}, t))
            rest = poly.difference(covered)
            if rest.area > .25 * poly.area:
                for r in getattr(rest, 'geoms', [rest]):
                    if r.geom_type == 'Polygon':
                        pieces.append((r, {**t, 'height': None, 'building:levels': min_levels(inside)}, t))
        else:
            pieces.append((poly, t, t))

    cells = {}
    for y in range(H):
        for x in range(W):
            w = window(x, y)
            cells[(x, y)] = {'x': x, 'y': y, 'window': w, 'pieces': [], 'names': Counter()}

    frame = Polygon([lattice[k][0] for k in range(nc)] + [lattice[nc - 1][j] for j in range(nr)] +
                    [lattice[k][nr - 1] for k in reversed(range(nc))] + [lattice[0][j] for j in reversed(range(nr))]).buffer(0)
    for poly, t, outline in pieces:
        if poly.area < 25 or not frame.intersects(poly):
            continue
        g = grid_poly(poly)
        if g is None or g.is_empty:
            continue
        height, low = building_height(t)
        kind = building_kind(outline if t is not outline else t, height)
        z1 = max(2, round(height * Z_PER_M))
        z0 = round(low * Z_PER_M)
        if z1 <= z0:
            continue
        minx, miny, maxx, maxy = g.bounds
        for x in range(max(0, int(minx)), min(W, int(maxx) + 1)):
            for y in range(max(0, int(miny)), min(H, int(maxy) + 1)):
                cell = cells[(x, y)]
                clip = g.intersection(cell['window'])
                for piece in getattr(clip, 'geoms', [clip]):
                    if piece.geom_type != 'Polygon' or piece.area < .0025:
                        continue
                    piece = piece.simplify(.01)
                    if piece.is_empty or piece.geom_type != 'Polygon':
                        continue
                    cell['pieces'].append({'kind': kind, 'z0': z0, 'z1': z1, 'poly': piece, 'area': piece.area,
                                           'levels': max(1, round(height / 3.6)), 'name': outline.get('name'),
                                           'frost': outline.get('name') == 'Frost Bank Tower' and z0 == 0})
                    if outline.get('name'):
                        cell['names'][outline['name']] += piece.area * max(1, height)

    # Each block: water, civic ground (parks, campus, Capitol) or a lot.
    capitol = to_grid(P(*LANDMARKS['capitol']))
    ut = to_grid(P(*LANDMARKS['ut']))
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
        civic = landmark or green > .45 or on_campus or wet > .25
        area = sum(p['area'] for p in cell['pieces'])
        gfa = sum(p['area'] * 108 * 108 * p['levels'] for p in cell['pieces'] if p['z0'] == 0) + \
            sum(p['area'] * 108 * 108 * max(0, (p['z1'] - p['z0']) / Z_PER_M / 3.6) for p in cell['pieces'] if p['z0'] > 0)
        tallest = max((p['z1'] for p in cell['pieces']), default=0)
        coverage = area / w.area
        occupied = cell['pieces'] and (coverage > .12 or tallest > 3.6 * 3 * Z_PER_M)
        record = {'x': x, 'y': y}
        if civic:
            record['civic'] = 1
        if not civic and occupied:
            kinds = Counter()
            for p in cell['pieces']:
                kinds[p['kind']] += p['area'] * (p['z1'] - p['z0'])
            record['existing'] = {
                'kind': kinds.most_common(1)[0][0],
                'height': tallest,
                'floors': max(p['levels'] for p in cell['pieces']),
                'occupants': max(4, round(gfa / 450)),
                'removal': round(30 + gfa / 32),
            }
        if not civic and not occupied:
            cell['pieces'] = []
            free.append((x, y))
        name = cell['names'].most_common(1)[0][0] if cell['names'] else None
        record['name'] = name or corner(x, y)
        record['b'] = [[KINDS.index(p['kind']) + (100 if p['frost'] else 0), p['z0'], p['z1']] + flat(p['poly'])
                       for p in sorted(cell['pieces'], key=lambda p: -p['z1'])]
        lots_parking = parking_union.intersection(w) if not civic and not parking_union.is_empty else None
        if lots_parking is not None and not lots_parking.is_empty and not record['b']:
            record['p'] = [flat(g) for g in getattr(lots_parking, 'geoms', [lots_parking])
                           if g.geom_type == 'Polygon' and g.area > .02]
        if civic and green > .2:
            record['green'] = round(min(1, green), 2)
        out_cells.append(record)

    congress = COLUMNS.index(('Congress Avenue', 'Speedway'))
    featured = {}
    taken = set()
    for fid, fname, lat, lon in FEATURED:
        gx, gy = to_grid(P(lat, lon))
        # Nearest block that is free or low-rise (a few floors at most), as a developer would pick.
        on_congress = fid in ('congress', 'plaza')  # these two sit on Congress Avenue, in the Capitol view corridor
        # The library block faces Seaholm across one block, on the same street, as the real ones nearly do.
        beside = featured.get('seaholm') if fid == 'library' else None
        options = sorted((c for c in out_cells if 'civic' not in c and (c['x'], c['y']) not in taken and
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
    congress = COLUMNS.index(('Congress Avenue', 'Speedway'))
    data = {
        'credit': 'Map data © OpenStreetMap contributors (ODbL)',
        'width': W, 'height': H,
        'columns': [short((c or ('', ''))[0]) for c in COLUMNS],
        'rows': [short(r) if r != '+' else '' for r in ROWS],
        'streets': {'v': [list(s) for s in vertical], 'h': [list(s) for s in horizontal]},
        'cells': out_cells,
        'featured': featured,
        'zones': zones,
        'points': points,
        'capitol': [round(v, 3) for v in capitol], 'ut': [round(v, 3) for v in ut],
        'corridor': {'x': congress, 'from': ROWS.index('11th')},
        'lake': [flat(p) for p in lake], 'lakeLabel': lake_label, 'bridges': bridges,
        'green': [flat(g) for g in getattr(green_grid, 'geoms', [green_grid]) if g.geom_type == 'Polygon' and g.area > .01],
        'kinds': KINDS,
    }
    text = json.dumps(data, separators=(',', ':'))
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('// Built by data/build.py from OpenStreetMap. Map data © OpenStreetMap contributors (ODbL).\n')
        f.write('export const MAP = ' + text + ';\n')
    lots = [c for c in out_cells if 'civic' not in c]
    print('size %.0f kB' % (len(text) / 1024), 'blocks', len(out_cells), 'lots', len(lots),
          'free', len(free), 'pieces', sum(len(c['b']) for c in out_cells),
          'streets', len(vertical), len(horizontal))


def nearest(a, b):
    from shapely.ops import nearest_points
    return nearest_points(a, b)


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


def report(lattice):
    nc, nr = len(lattice), len(lattice[0])
    for j in range(nr):
        row = []
        for k in range(nc - 1):
            a, b = lattice[k][j], lattice[k + 1][j]
            row.append('%3.0f' % math.hypot(b[0] - a[0], b[1] - a[1]))
        print('%-20s' % ROWS[j], ' '.join(row))


def fit_affine(lattice):
    rows = []
    for k in range(len(lattice)):
        for j in range(len(lattice[0])):
            rows.append((lattice[k][j], k, j))
    # Least squares gx = a x + b y + c (solved by normal equations).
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
    return min(vals) if vals else 2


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
    use = ' '.join(str(t.get(k, '')) for k in ('building', 'amenity', 'tourism', 'office', 'shop', 'name')).lower()
    if b == 'construction' or t.get('construction'):
        return 'crane'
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
    ew = short(ROWS[y]) if ROWS[y] != '+' else 'Lakeshore'
    ns = short((COLUMNS[x] or COLUMNS[x - 1] or ('', ''))[0 if y >= MLK else 1] or (COLUMNS[x] or COLUMNS[x - 1])[0])
    return '%s & %s' % (ew, ns) if ns else ew


def flat(poly):
    coords = list(poly.exterior.coords)[:-1]
    if Polygon(coords).exterior.is_ccw:
        coords.reverse()
    return [round(v, 3) for p in coords for v in p]


if __name__ == '__main__':
    main()
