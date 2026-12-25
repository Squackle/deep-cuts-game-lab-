"""Build a map pack for a play area a player drew on the US map (menu.mjs, Draw).

    python area.py build <id> '<ring json: [[lon, lat], ...]>' [name] [--anchors '[[lon, lat], ...]']
    python area.py us        # us-map.json and us-places.json for the Draw map's outline and search

Writes area/<id>/ with the same files the Austin and San Antonio map uses (region.py),
built from the same public sources for whichever states the area touches:
  zones.json, commutes.z.bin  Census LODES 8 (2022) JT01 primary jobs, 500 m cells
  trips.bin                   LODES RAC/WAC 2022 and ACS 2019-2023 tracts
  base.json, road.json        TIGER 2024 roads, water, parks (+ GTFS routes where a feed covers it)
  streets.z.bin, walk.bin     TIGER 2024 edges
  buildings*.bin              Microsoft Global ML Building Footprints
  rails.json, aeroways.json   OpenStreetMap via Overpass (rails.py, aeroways.py), ODbL
  limits.json                 TIGER 2024 incorporated places
  elevation.z.bin             AWS Terrain Tiles (Terrarium, mostly USGS 3DEP)
  area.json                   region (towns, rings, bounds, terrain), land rates, airports
Game metres: x east and y south of the area's biggest town, 111,320 m x cos(latitude)
a degree east and 110,900 m a degree south.
Land rates: Texas parcels have no national twin, so every area prices land the same
way: an Austin fit of parcel land $/ft2 against commuters per km2 (r2 0.57), times the
tract's ACS median home value over the Austin-San Antonio median.
"""
import csv, gzip, io, json, math, os, re, struct, subprocess, sys, time, urllib.parse, urllib.request, zipfile
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import shapefile
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import transform, unary_union
from shapely.prepared import prep

TIGER = 'https://www2.census.gov/geo/tiger/TIGER2024/'
LODES = 'https://lehd.ces.census.gov/data/lodes/LODES8/'
ACS = 'https://www2.census.gov/programs-surveys/acs/summary_file/2023/table-based-SF/data/5YRData/acsdt5y2023-'
CACHE = Path(os.environ.get('AREA_CACHE', '/tmp/area-cache'))
CACHE.mkdir(parents=True, exist_ok=True)
# The drawn-area limits live in limits.mjs, shared with the Draw screen and the
# Lab's queue. Past about San Francisco–Los Angeles (8.2M commuters) phones slow
# down: the whole Northeast (17.9M) drew 8–14 fps on the phone budget.
def _limit(name):
    text = (Path(__file__).resolve().parent / 'limits.mjs').read_text()
    return int(re.search(r'export const ' + name + r' = ([\d_]+);', text).group(1).replace('_', ''))
MAX_KM2 = _limit('MAX_KM2')
MAX_COMMUTERS = _limit('MAX_COMMUTERS')
# Austin fit (area.py docstring): rate $/ft2 = exp(A) * (commuters a km2 + 20) ** B.
FIT_A, FIT_B = -3.8525, 0.9449
# Texas Austin and San Antonio metro counties, for the home value the fit is relative to.
AUSTIN_COUNTIES = ['48' + c for c in '021 055 209 453 491 013 019 029 091 187 259 325 493'.split()]
STATES = {'01': 'al', '02': 'ak', '04': 'az', '05': 'ar', '06': 'ca', '08': 'co', '09': 'ct', '10': 'de', '11': 'dc', '12': 'fl',
          '13': 'ga', '15': 'hi', '16': 'id', '17': 'il', '18': 'in', '19': 'ia', '20': 'ks', '21': 'ky', '22': 'la', '23': 'me',
          '24': 'md', '25': 'ma', '26': 'mi', '27': 'mn', '28': 'ms', '29': 'mo', '30': 'mt', '31': 'ne', '32': 'nv', '33': 'nh',
          '34': 'nj', '35': 'nm', '36': 'ny', '37': 'nc', '38': 'nd', '39': 'oh', '40': 'ok', '41': 'or', '42': 'pa', '44': 'ri',
          '45': 'sc', '46': 'sd', '47': 'tn', '48': 'tx', '49': 'ut', '50': 'vt', '51': 'va', '53': 'wa', '54': 'wv', '55': 'wi', '56': 'wy'}
PARKS = {'K2180', 'K2181', 'K2182', 'K2183', 'K2184', 'K2185', 'K2186', 'K2187', 'K2188', 'K2189', 'K2190', 'K2191', 'K2192', 'K2193', 'K2561', 'K2564', 'K2565'}


def get(url, name=None):
    p = CACHE / (name or url.split('/')[-1])
    if p.exists() and p.stat().st_size: return p
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'right-of-way-area/1 (github.com/Squackle/deep-cuts-game-lab-)'})
            with urllib.request.urlopen(req, timeout=600) as r, open(p.with_suffix('.part'), 'wb') as f:
                while chunk := r.read(1 << 20): f.write(chunk)
            p.with_suffix('.part').rename(p)
            return p
        except Exception as e:
            if getattr(e, 'code', None) == 404: raise RuntimeError('not found: ' + url)
            print('retry', url, e, flush=True)
            time.sleep(10 * (attempt + 1))
    raise RuntimeError('download failed: ' + url)


def progress(step, i, n, out):
    """progress.json beside the pack, which the workflow uploads while it builds."""
    Path(out, 'progress.json').write_text(json.dumps({'step': step, 'done': i, 'of': n, 'at': int(time.time())}))
    hook = os.environ.get('AREA_PROGRESS_HOOK')
    if hook: subprocess.run(hook, shell=True, check=False)
    print('== step', i, '/', n, step, flush=True)


class Area:
    def __init__(self, ring=None, origin=None, geom=None):
        self.ll = geom if geom is not None else Polygon(ring).buffer(0)
        if origin is None:
            c = self.ll.centroid
            origin = (c.x, c.y)
        self.set_origin(origin)

    def set_origin(self, origin):
        self.lon0, self.lat0 = origin
        self.kx = 111320 * math.cos(math.radians(self.lat0))
        self.ky = 110900
        self.g = transform(lambda lon, lat, z=None: ((lon - self.lon0) * self.kx, (self.lat0 - lat) * self.ky), self.ll)
        self.p = prep(self.g)
        self.tiles = {}

    def xy(self, lon, lat):
        return round((float(lon) - self.lon0) * self.kx), round((self.lat0 - float(lat)) * self.ky)

    def lonlat(self, x, y):
        return x / self.kx + self.lon0, self.lat0 - y / self.ky

    def keep(self, x, y):
        """Inside the game: any 4 km district whose centre is inside the drawn area."""
        k = (x // 4000, y // 4000)
        if k not in self.tiles:
            self.tiles[k] = self.p.contains(Point(k[0] * 4000 + 2000, k[1] * 4000 + 2000))
        return self.tiles[k]

    def bbox(self, pad=0.03):
        w, s, e, n = self.ll.bounds
        return s - pad, w - pad, n + pad, e + pad


def corridor_geom(spec):
    """A high-speed rail corridor: a band along the line through its cities, joined
    with every Census urban area (2020) near the line, widened, so each metro comes
    whole with the suburbs its regional rail reaches."""
    pts = spec['cities']
    lat0 = sum(p[1] for p in pts) / len(pts)
    kx = 111320 * math.cos(math.radians(lat0))
    fwd = lambda lon, lat, z=None: (lon * kx, lat * 110900)
    back = lambda x, y, z=None: (x / kx, y / 110900)
    spine = LineString([fwd(*p) for p in pts])
    band = spine.buffer(spec.get('width', 12) * 1000)
    reach = spine.buffer(spec.get('reach', 30) * 1000)
    rp = prep(reach)
    parts = [band]
    for name in ('UAC20/tl_2024_us_uac20.zip', 'UAC/tl_2024_us_uac20.zip'):
        try:
            r = shapefile.Reader(str(get(TIGER + name, 'uac20.zip'))); break
        except Exception as e:
            print('urban areas', name, e, flush=True); r = None
    if r is None: raise SystemExit('urban areas unavailable')
    w, s, e, n = transform(back, reach).bounds
    for rec in r.iterShapeRecords():
        bx = rec.shape.bbox
        if bx[2] < w or bx[0] > e or bx[3] < s or bx[1] > n: continue
        g = transform(fwd, shape(rec.shape.__geo_interface__))
        if g.area < 10e6 or not rp.intersects(g): continue
        parts.append(g.buffer(spec.get('pad', 5) * 1000))
    geo = unary_union(parts).buffer(0)
    return transform(back, geo)


def counties(area):
    """[(state fips, county fips, name)] of counties the area touches."""
    r = shapefile.Reader(str(get(TIGER + 'COUNTY/tl_2024_us_county.zip', 'counties.zip')))
    out = []
    for rec in r.iterShapeRecords():
        if rec.record.STATEFP not in STATES: continue
        g = shape(rec.shape.__geo_interface__)
        if g.intersects(area.ll): out.append((rec.record.STATEFP, rec.record.COUNTYFP, rec.record.NAMELSAD))
    return out


def popest():
    pop = {}
    for vintage in ('2020-2024/cities/totals/sub-est2024.csv', '2020-2023/cities/totals/sub-est2023.csv'):
        try:
            path = get('https://www2.census.gov/programs-surveys/popest/datasets/' + vintage, 'popest-' + vintage.split('/')[-1])
            for row in csv.DictReader(open(path, encoding='latin-1')):
                if row['SUMLEV'] == '162':
                    pop[row['STATE'] + row['PLACE']] = int(row[[k for k in row if k.startswith('POPESTIMATE')][-1]])
            return pop
        except Exception as e:
            print('population file failed', vintage, e, flush=True)
    return pop


def towns(area, states, pop):
    out = []
    for st in states:
        r = shapefile.Reader(str(get(TIGER + f'PLACE/tl_2024_{st}_place.zip', f'place-{st}.zip')), encodingErrors='replace')
        for rec in r.iterRecords(fields=['GEOID', 'NAME', 'INTPTLAT', 'INTPTLON']):
            x, y = area.xy(rec.INTPTLON, rec.INTPTLAT)
            if rec.GEOID in pop and area.keep(x, y):
                out.append([rec.NAME, x, y, pop[rec.GEOID], float(rec.INTPTLON), float(rec.INTPTLAT), x, y, rec.GEOID])
    out.sort(key=lambda v: -v[3])
    return out


def centres(area, states, town, work, least=50000):
    """Moves each town of 50,000+ to its downtown: the busiest square kilometre of
    jobs inside its city limits. A town's census point can sit far from it: New
    Orleans's is out in New Orleans East, 13 km from the Central Business District.
    The town keeps its census point at [6], [7] (which districts keep it)."""
    want = {t[8]: t for t in town if t[3] >= least}
    if not want: return
    jobs = Counter()
    for (x, y), n in work.items(): jobs[x, y] += n
    near = lambda x, y: sum(jobs.get((x + 500 * i, y + 500 * j), 0) for i in range(-2, 3) for j in range(-2, 3))
    for st in states:
        r = shapefile.Reader(str(get(TIGER + f'PLACE/tl_2024_{st}_place.zip', f'place-{st}.zip')), encodingErrors='replace')
        for rec in r.iterShapeRecords():
            t = want.get(rec.record.GEOID)
            if t is None: continue
            g = prep(transform(lambda lon, lat, z=None: ((lon - area.lon0) * area.kx, (area.lat0 - lat) * area.ky), shape(rec.shape.__geo_interface__)))
            best = max(((near(x, y), x, y) for (x, y) in jobs if g.contains(Point(x, y))), default=None)
            if best and best[0] > 0:
                if math.dist(best[1:], t[1:3]) > 3000: print('downtown of', t[0], 'moved', round(math.dist(best[1:], t[1:3])), 'm', flush=True)
                t[1], t[2] = best[1], best[2]


def lodes_year(ab, kind, stem):
    """LODES 2022 is missing for a few states (Michigan): the newest year there is."""
    for y in (2022, 2021, 2020):
        try: get(LODES + f'{ab}/{kind}/{ab}_{stem}_{y}.csv.gz'); return y
        except RuntimeError: print('no LODES', ab, kind, y, flush=True)
    raise SystemExit(f'no LODES {kind} data for {ab}')


def demand(area, states, out):
    ids = {}; zones = []; loc = {}
    for st in states:
        ab = STATES[st]
        for row in csv.DictReader(gzip.open(get(LODES + f'{ab}/{ab}_xwalk.csv.gz'), 'rt')):
            x, y = area.xy(row['blklondd'], row['blklatdd'])
            if area.keep(x, y):
                loc[row['tabblk2020']] = (x // 500 * 500 + 250, y // 500 * 500 + 250)
    od = Counter()
    for st in states:
        ab = STATES[st]
        year = lodes_year(ab, 'od', 'od_main_JT01')
        for part in ('main', 'aux'):
            try: path = get(LODES + f'{ab}/od/{ab}_od_{part}_JT01_{year}.csv.gz')
            except RuntimeError:
                if part == 'aux': continue
                raise
            with gzip.open(path, 'rt') as f:
                for line in f:
                    w, h, n, _ = line.split(',', 3)
                    if w in loc and h in loc: od[loc[h], loc[w]] += int(n)
        print('demand', ab, len(od), flush=True)
    cells = sorted({c for pair in od for c in pair})
    if len(cells) >= 65536: print('WIDE zones', len(cells), flush=True)
    ids = {c: i for i, c in enumerate(cells)}
    pairs = sorted((ids[a], ids[b], min(65535, n)) for (a, b), n in od.items())
    # Past 65,535 cells the ids need 32 bits: area.json says "wide" and the game reads Uint32.
    area.wide = len(cells) >= 65536; area.npairs = len(pairs); area.pairs = pairs
    raw = b''.join(struct.pack('<III' if area.wide else '<HHH', a, b, n) for a, b, n in pairs)
    with open(Path(out, 'commutes.z.bin'), 'wb') as f, gzip.GzipFile(fileobj=f, mode='wb', compresslevel=9, mtime=0) as g:
        g.write(raw)
    Path(out, 'zones.json').write_text(json.dumps([list(c) for c in cells]))
    home = Counter(); work = Counter()
    for (h, w), n in od.items(): home[h] += n; work[w] += n
    print('zones', len(cells), 'pairs', len(pairs), 'commuters', sum(od.values()), flush=True)
    return cells, loc, home, work


def acs(area_counties, extra=()):
    """ACS 2019-2023 figures per tract in the given counties (and extra county prefixes)."""
    want = {'b08141': ['E001', 'E002'], 'b25044': ['E001', 'E003', 'E010'], 'b19013': ['E001'],
            'b01003': ['E001'], 'b14001': ['E008', 'E009'], 'b25077': ['E001']}
    prefixes = tuple('1400000US' + c for c in list(area_counties) + list(extra))
    vals = defaultdict(dict)
    for table, cols in want.items():
        path = get(ACS + table + '.dat', 'acs-' + table + '.dat')
        with open(path, encoding='utf-8', errors='replace') as f:
            head = f.readline().rstrip('\n').split('|')
            at = {c: head.index(table.upper() + '_' + c) for c in cols}
            for line in f:
                if not line.startswith(prefixes): continue
                row = line.rstrip('\n').split('|')
                for c, i in at.items():
                    try: vals[row[0][9:]][table + c] = float(row[i])
                    except ValueError: vals[row[0][9:]][table + c] = 0.0
    out = {}
    for tract, v in vals.items():
        num = lambda k: max(0.0, v.get(k, 0.0))
        inc = v.get('b19013E001', 0.0); value = v.get('b25077E001', 0.0)
        out[tract] = {
            'workers': num('b08141E001'), 'workers_nocar': num('b08141E002'),
            'homes': num('b25044E001'), 'homes_nocar': num('b25044E003') + num('b25044E010'),
            'income': inc if inc > 0 else None, 'people': num('b01003E001'),
            'students': num('b14001E008') + num('b14001E009'), 'value': value if value > 0 else None,
        }
    return out


def trips(area, states, cells, loc, tracts, out, stats=None):
    """trips.bin, as region.py trips(): 4 bytes a zone. stats: a rail region's own
    income median and averages, so a map cut from the region (cut.mjs) and a map
    built inside it with --frame give every zone the same numbers."""
    ids = {c: i for i, c in enumerate(cells)}
    cell = {b: ids[c] for b, c in loc.items() if c in ids}
    region_income = sorted(t['income'] for t in tracts.values() if t['income'])
    mid = region_income[len(region_income) // 2] if region_income else 60000
    if stats: mid = stats['mid']
    def rate(t):
        if not t['workers']: return 1.0
        per = min(6.0, t['people'] / t['workers'])
        inc = (mid / t['income']) ** 0.3 if t['income'] else 1.0
        stu = t['students'] / max(1.0, t['people'])
        return per * min(1.8, max(0.6, inc)) * (1 + 1.5 * stu)
    n = len(cells)
    w = [0.0] * n; zc = [0.0] * n; zh = [0.0] * n; hp = [0.0] * n
    jobs = [0.0] * n; draw = [0.0] * n
    errands = ('CNS07', 'CNS15', 'CNS16', 'CNS17', 'CNS18')
    for st in states:
        ab = STATES[st]
        with gzip.open(get(LODES + f'{ab}/rac/{ab}_rac_S000_JT00_{lodes_year(ab, "rac", "rac_S000_JT00")}.csv.gz'), 'rt') as f:
            for row in csv.DictReader(f):
                z = cell.get(row['h_geocode']); t = tracts.get(row['h_geocode'][:11])
                if z is None or not t: continue
                k = float(row['C000'])
                w[z] += k
                zc[z] += k * (t['workers_nocar'] / t['workers'] if t['workers'] else 0)
                zh[z] += k * (t['homes_nocar'] / t['homes'] if t['homes'] else 0)
                hp[z] += k * rate(t)
        with gzip.open(get(LODES + f'{ab}/wac/{ab}_wac_S000_JT00_{lodes_year(ab, "wac", "wac_S000_JT00")}.csv.gz'), 'rt') as f:
            for row in csv.DictReader(f):
                z = cell.get(row['w_geocode'])
                if z is None: continue
                jobs[z] += float(row['C000'])
                draw[z] += sum(float(row[c]) for c in errands)
    mean_hp = sum(hp) / max(1.0, sum(w))
    share = sum(draw) / max(1.0, sum(jobs))
    if stats: mean_hp, share = stats['mean_hp'], stats['share']
    area.stats = {'mid': mid, 'mean_hp': mean_hp, 'share': share}
    b = bytearray(4 * n)
    for i in range(n):
        if w[i]:
            b[4 * i] = min(255, round(255 * zc[i] / w[i]))
            b[4 * i + 1] = min(255, round(255 * zh[i] / w[i]))
            b[4 * i + 2] = min(255, round(40 * min(4, max(0.3, hp[i] / w[i] / mean_hp))))
        else:
            b[4 * i + 2] = 40
        d = (draw[i] / jobs[i] / share) ** 0.7 if jobs[i] and share else 1.0
        b[4 * i + 3] = min(255, round(60 * min(3, max(0.2, d))))
    Path(out, 'trips.bin').write_bytes(bytes(b))
    area.trip_bytes = b
    print('trips', n, flush=True)


def rates(area, cells, home, work, loc, tracts, reference, regional=None):
    """Land $/ft2 per 2 km cell: the Austin density fit times local home values (docstring)."""
    dens = Counter()
    for i, (x, y) in enumerate(cells):
        dens[x // 2000, y // 2000] += home[x, y] + work[x, y]
    # Median home value per 2 km cell, from the tracts of the blocks in it.
    tv = defaultdict(list)
    for blk, (x, y) in loc.items():
        t = tracts.get(blk[:11])
        if t and t['value']: tv[x // 2000, y // 2000].append(t['value'])
    from statistics import median
    region_values = [t['value'] for t in tracts.values() if t['value']]
    if regional is None: regional = median(region_values) if region_values else reference
    area.stats = {**getattr(area, 'stats', {}), 'regional': regional, 'reference': reference}
    out = {}; area.factor = {}
    l, t, r, b = (int(v) for v in area.g.bounds)
    for i in range(l // 2000 - 1, r // 2000 + 2):
        for j in range(t // 2000 - 1, b // 2000 + 2):
            if not area.keep(i * 2000 + 1000, j * 2000 + 1000): continue
            d = dens.get((i, j), 0) / 4
            v = median(tv[i, j]) if tv.get((i, j)) else regional
            f = max(0.3, min(4, v / reference))
            area.factor[f'{i},{j}'] = f
            price = math.exp(FIT_A) * (d + 20) ** FIT_B * f
            out[f'{i},{j}'] = round(max(0.05, min(500, price)), 2)
    print('rate cells', len(out), 'home value', regional, 'Austin reference', reference, flush=True)
    return out


def geography(area, cnt, states, out):
    data = defaultdict(lambda: defaultdict(list))
    area.lines = []
    def add(k, line, tol, touch=None):
        if len(line) < 2: return
        path = LineString(line).simplify(tol, preserve_topology=False)
        if path.length < tol: return
        x, y = line[0]
        coords = [round(c) for p in path.coords for c in p]
        data[k][f'{x // 4000},{y // 4000}'].append(coords)
        # For cut tiles: the kept districts the line counts as touching.
        if touch is None: touch = {(px // 4000, py // 4000) for px, py in line if area.keep(px, py)}
        area.lines.append((k, f'{x // 4000},{y // 4000}', coords, sorted(touch)))
    jobs = [(st + co, layer) for st, co, _ in cnt for layer in ('roads', 'areawater')] + [(st, 'arealm') for st in states]
    for code, layer in jobs:
        try:
            r = shapefile.Reader(str(get(TIGER + layer.upper() + f'/tl_2024_{code}_{layer}.zip', f'{layer}-{code}.zip')), encodingErrors='replace')
        except Exception as e:
            print('geography skipped', code, layer, e, flush=True); continue
        for rec in r.iterShapeRecords():
            m = rec.record.MTFCC
            if layer == 'arealm' and m not in PARKS: continue
            if layer == 'areawater' and rec.record.AWATER < 2500: continue
            pts = rec.shape.points
            touch = {(x // 4000, y // 4000) for x, y in (area.xy(*p) for p in pts[::10]) if area.keep(x, y)}
            if not touch: continue
            k = ('hwy' if m == 'S1100' else 'main' if m == 'S1200' else 'road') if layer == 'roads' else ('park' if layer == 'arealm' else 'water')
            ends = list(rec.shape.parts) + [len(pts)]
            for a, b in zip(ends, ends[1:]): add(k, [area.xy(*p) for p in pts[a:b]], 8, touch)
        print('geography', code, layer, flush=True)
    feeds = transit(area, add)
    for k in ['road', 'base']:
        Path(out, k + '.json').write_text(json.dumps({i: v for i, v in data.items() if (i == 'road') == (k == 'road')}, separators=(',', ':')))
    return feeds


def transit(area, add):
    """Today's bus and rail routes from the GTFS feeds whose area overlaps (Mobility Database)."""
    used = []
    try:
        rows = list(csv.DictReader(io.TextIOWrapper(open(get('https://files.mobilitydatabase.org/feeds_v2.csv', 'feeds_v2.csv'), 'rb'), encoding='utf-8')))
    except Exception as e:
        print('transit catalog failed', e, flush=True); return used
    found = []
    for r in rows:
        if r.get('data_type') != 'gtfs' or r.get('status') not in ('active', '') or r.get('location.country_code') != 'US': continue
        try:
            b = box(float(r['location.bounding_box.minimum_longitude']), float(r['location.bounding_box.minimum_latitude']),
                    float(r['location.bounding_box.maximum_longitude']), float(r['location.bounding_box.maximum_latitude']))
        except (KeyError, ValueError): continue
        if b.area <= 0 or not b.intersects(area.ll): continue
        over = b.intersection(area.ll).area
        url = r.get('urls.latest') or ''
        # Feeds mostly inside the area, or covering a good part of it (a big agency).
        # Feeds mostly inside the area, or a local agency covering much of it
        # (not statewide or national ones, such as Amtrak).
        if url and (over / b.area > 0.4 or (over / area.ll.area > 0.2 and b.area < 25 * area.ll.area)):
            found.append((-over, r['id'], url, r.get('provider', '')))
    seen = set()
    for _, fid, url, provider in sorted(found)[:8]:
        if provider and provider in seen: continue
        seen.add(provider)
        try:
            z = zipfile.ZipFile(get(url, 'gtfs-' + fid + '.zip'))
            def rows_of(file): return csv.DictReader(io.TextIOWrapper(z.open(file + '.txt'), encoding='utf-8-sig'))
            routes = {r['route_id']: r['route_type'] for r in rows_of('routes')}
            shapes = defaultdict(list); counts = Counter()
            for r in rows_of('trips'): counts[r['route_id'], r.get('shape_id', '')] += 1
            for r in rows_of('shapes'): shapes[r['shape_id']].append((int(r['shape_pt_sequence']), area.xy(r['shape_pt_lon'], r['shape_pt_lat'])))
            for route, kind in routes.items():
                options = [(n, s) for (rid, s), n in counts.items() if rid == route and s in shapes]
                if options: add('rail' if kind in ('0', '1', '2', '12') else 'bus', [p for _, p in sorted(shapes[max(options)[1]])], 15)
            used.append(provider or fid)
            print('transit', fid, provider, flush=True)
        except Exception as e:
            print('transit feed skipped', fid, e, flush=True)
    return used


def roads(area, cnt, out):
    seen = set(); edges = []; nodes = {}
    for st, co, _ in cnt:
        try: r = shapefile.Reader(str(get(TIGER + f'EDGES/tl_2024_{st}{co}_edges.zip', f'edges-{st}{co}.zip')), encodingErrors='replace')
        except Exception as e:
            print('edges skipped', st, co, e, flush=True); continue
        for rec in r.iterRecords(fields=['MTFCC', 'TNIDF', 'TNIDT', 'TLID']):
            if rec.MTFCC not in ('S1100', 'S1200', 'S1400', 'S1630', 'S1640') or rec.TLID in seen: continue
            pts = [area.xy(*p) for p in r.shape(rec.oid).points]
            if len(pts) < 2: continue
            touch = sorted({(x // 4000, y // 4000) for x, y in pts if area.keep(x, y)})
            if not touch: continue
            seen.add(rec.TLID)
            path = []
            for i, p in enumerate(pts):
                if i:
                    n = math.ceil(math.dist(p, pts[i - 1]) / 60)
                    for j in range(1, n):
                        path.append(tuple(round(a + (b - a) * j / n) for a, b in zip(pts[i - 1], p)))
                if not path or path[-1] != p: path.append(p)
            if len(path) < 2: continue
            edges.append((nodes.setdefault(rec.TNIDF, len(nodes)), nodes.setdefault(rec.TNIDT, len(nodes)), path, rec.MTFCC in ('S1100', 'S1630'), touch))
        print('roads', st + co, len(edges), flush=True)
    buf = io.BytesIO()
    buf.write(struct.pack('<I', len(nodes)))
    for a, b, path, *_ in edges:
        buf.write(struct.pack('<IIIii', a, b, len(path), *path[0]))
        for p, q in zip(path, path[1:]):
            dx, dy = q[0] - p[0], q[1] - p[1]
            buf.write(struct.pack('<bb', max(-128, min(127, dx)), max(-128, min(127, dy))))
    with open(Path(out, 'streets.z.bin'), 'wb') as f, gzip.GzipFile(fileobj=f, mode='wb', compresslevel=9, mtime=0) as g:
        g.write(buf.getvalue())
    bits = bytearray((len(edges) + 7) // 8)
    for k, (_, _, _, no, _) in enumerate(edges):
        if no: bits[k >> 3] |= 1 << (k & 7)
    Path(out, 'walk.bin').write_bytes(bytes(bits))
    area.edges = edges
    print('streets', len(edges), flush=True)


def quadkey(lon, lat, z=9):
    n = 2 ** z
    tx = int((lon + 180) / 360 * n)
    s = math.sin(math.radians(lat))
    ty = int((0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * n)
    return ''.join(str((tx >> i & 1) + 2 * (ty >> i & 1)) for i in range(z - 1, -1, -1))


def footprints(area, out):
    w, s, e, n = area.ll.bounds
    want = {quadkey(w + (e - w) * i / 40, s + (n - s) * j / 40) for i in range(41) for j in range(41)}
    links = [row for row in csv.DictReader(io.TextIOWrapper(open(get('https://minedbuildings.z5.web.core.windows.net/global-buildings/dataset-links.csv', 'ms-links.csv'), 'rb'), encoding='utf-8'))
             if row['Location'] == 'UnitedStates' and row['QuadKey'] in want]
    cells = defaultdict(bytearray); count = 0
    for row in links:
        with gzip.open(get(row['Url'], 'q' + row['QuadKey'] + '-' + row['Url'].split('/')[-1])) as f:
            for raw in f:
                rec = json.loads(raw)
                ring = rec['geometry']['coordinates'][0]
                x, y = area.xy(*ring[0])
                if not area.keep(x, y): continue
                points = [area.xy(*p) for p in ring[:-1]]
                h = rec['properties'].get('height') or 0
                if h < 0: h = 0
                stories = min(120, max(0, round(h / 3.5)))
                a, c = x // 250, y // 250
                if any(abs(v) > 32000 for u, q in points for v in (u - 250 * a, q - 250 * c)): continue
                cells[a, c] += struct.pack('<HH' + 'hh' * len(points), len(points), stories, *[v for u, q in points for v in (u - 250 * a, q - 250 * c)])
                count += 1
        print('buildings', row['QuadKey'], count, flush=True)
    names = []; f = raw_out = None
    for (a, c), buf in sorted(cells.items()):
        if f is None or raw_out.tell() > 20_000_000:
            if f: f.close(); raw_out.close()
            names.append('buildings.bin' if not names else f'buildings-{len(names) + 1}.bin')
            raw_out = open(Path(out, names[-1]), 'wb')
            f = gzip.GzipFile(fileobj=raw_out, mode='wb', compresslevel=9, mtime=0)
        f.write(struct.pack('<hhI', a, c, len(buf) // 2)); f.write(buf)
    if f: f.close(); raw_out.close()
    if not names:
        with open(Path(out, 'buildings.bin'), 'wb') as raw_out, gzip.GzipFile(fileobj=raw_out, mode='wb', mtime=0): pass
        names = ['buildings.bin']
    print('building files', names, count, flush=True)
    area.cells = cells
    return names[1:]


def airports(area, out):
    """Paved runways (OurAirports, from FAA data) and passenger airports (scheduled service),
    with FAA CY2025 enplanements where the FAA table lists the airport."""
    base = 'https://davidmegginson.github.io/ourairports-data/'
    ports = {}
    for row in csv.DictReader(io.TextIOWrapper(open(get(base + 'airports.csv', 'oa-airports.csv'), 'rb'), encoding='utf-8')):
        if row['iso_country'] != 'US' or row['type'] not in ('small_airport', 'medium_airport', 'large_airport'): continue
        ports[row['ident']] = row
    runways = []; fields = {}
    for row in csv.DictReader(io.TextIOWrapper(open(get(base + 'runways.csv', 'oa-runways.csv'), 'rb'), encoding='utf-8')):
        p = ports.get(row['airport_ident'])
        if not p or row['closed'] == '1' or not row['le_latitude_deg'] or not row['he_latitude_deg']: continue
        if not any(s in row['surface'].upper() for s in ('ASP', 'CON', 'PEM', 'BIT')): continue
        a = area.xy(row['le_longitude_deg'], row['le_latitude_deg']); b = area.xy(row['he_longitude_deg'], row['he_latitude_deg'])
        if not (area.keep(*a) and area.keep(*b)): continue
        code = p['iata_code'] or p['local_code'] or p['gps_code'] or p['ident']
        if p['type'] == 'small_airport' and p['scheduled_service'] != 'yes' and float(row['length_ft'] or 0) < 2500: continue
        fields[code] = p['name']
        runways.append([code, row['le_ident'] + '/' + row['he_ident'], *a, *b, round(float(row['width_ft'] or 75) * .3048)])
    # Every US airport code, so each FAA row finds its own (not a neighbour's).
    known = {c for p in ports.values() for c in (p['iata_code'], p['local_code'], p['gps_code']) if c}
    passengers = enplanements(known)
    found = []
    for ident, p in ports.items():
        code = p['iata_code'] or p['local_code'] or p['gps_code'] or ident
        if code not in fields or p['scheduled_service'] != 'yes': continue
        n = passengers.get(code) or passengers.get(p['local_code'])
        if not n: continue
        x, y = area.xy(p['longitude_deg'], p['latitude_deg'])
        found.append({'code': code, 'name': p['name'], 'p': [x, y], 'terminal': [x, y], 'enplaned': n, 'year': 2025})
    print('airports', [(a['code'], a['enplaned']) for a in found], 'fields', len(fields), flush=True)
    return found, fields, runways


def enplanements(known=()):
    """Locid -> CY2025 enplanements, read from the FAA's published table (PDF, pdftotext).
    A row's columns can wrap, so the locid is the first airport code (known) on a line
    that ends in the two years' counts and the change."""
    out = {}
    try:
        pdf = get('https://www.faa.gov/airports/planning_capacity/passenger_allcargo_stats/passenger/ARP-CY2025-commercial-service-enplanements.pdf', 'faa-cy2025.pdf')
        text = subprocess.run(['pdftotext', '-layout', str(pdf), '-'], capture_output=True, text=True, check=True).stdout
        lines = text.splitlines()
        rows = []
        for k, line in enumerate(lines):
            m = re.match(r'\s*\d+\s+(.*?)\s([\d,]{3,})\s+([\d,]{3,})\s+-?[\d.]+%\s*$', line)
            if m: rows.append((k, int(m.group(2).replace(',', '')), [w for w in re.findall(r'\b[A-Z0-9]{3,4}\b', m.group(1)) if w in known]))
        for k, n, words in rows:
            if words and words[0] not in out: out[words[0]] = n
        lost = []
        for k, n, words in rows:
            if words: continue
            # A long locid wraps inside its column ("DF" above, "W" on the row):
            # read the column's pieces from the lines around the row, top down.
            m = re.match(r'(\s*\d+\s+(?:\S{1,3}\s+){1,2})(\S{1,4})', lines[k])
            code = None
            if m:
                a = len(m.group(1))
                pieces = [lines[j][max(0, a - 1):a + 5].strip() for j in range(k - 3, k + 4) if 0 <= j < len(lines)]
                pieces = [x for x in pieces if re.fullmatch(r'[A-Z0-9]{1,4}', x)]
                for i in range(len(pieces)):
                    for e in range(i + 1, min(len(pieces), i + 3) + 1):
                        c = ''.join(pieces[i:e])
                        if c in known and c not in out: code = code or c
            if code: out[code] = n
            else: lost.append(lines[k].strip()[:90])
        if lost: print('FAA rows with no known airport', len(lost), lost[:8], flush=True)
    except Exception as e:
        print('FAA enplanements unreadable', e, flush=True)
    print('FAA enplanement rows', len(out), sorted(out)[:40], flush=True)
    return out


def terminals(found, aero):
    """Move each passenger airport's terminal to the middle of its biggest mapped buildings."""
    for a in found:
        best = None
        for ring in aero.get('buildings', []):
            xs, ys = ring[0::2], ring[1::2]
            cx, cy = sum(xs) / len(xs), sum(ys) / len(ys)
            if math.dist((cx, cy), a['p']) > 4000: continue
            size = (max(xs) - min(xs)) * (max(ys) - min(ys))
            if best is None or size > best[0]: best = (size, [round(cx), round(cy)])
        if best: a['terminal'] = best[1]


def osm(area, found, runways, out):
    sys.path.insert(0, str(Path(__file__).parent))
    import rails, aeroways
    s, w, n, e = area.bbox()
    for m in (rails, aeroways):
        m.xy = area.xy
        m.extent = lambda: (s, w, n, e)
    rails.inside = area.keep
    rails.lonlat = area.lonlat
    rails.MOKAN = (w, s, w + .01, s + .01)
    ends = defaultdict(list)
    for r in runways: ends[r[0]].append(((r[2], r[3]), (r[4], r[5])))
    aeroways.runways = lambda: ends
    here = os.getcwd()
    os.chdir(out)
    try:
        Path('/tmp/rails-osm.json').unlink(missing_ok=True)
        try: rails.build()
        except BaseException as e: print('rails failed', e, flush=True); Path('rails.json').write_text('{}')
        if ends:
            try: aeroways.build()
            except BaseException as e: print('aeroways failed', e, flush=True)
    finally:
        os.chdir(here)
    p = Path(out, 'aeroways.json')
    if p.exists(): terminals(found, json.loads(p.read_text()))


def neighbourhoods(area):
    """Named neighbourhoods and suburbs (OpenStreetMap place nodes), for station
    names and map labels, as [name, x, y], the most important first."""
    import rails
    s, w, n, e = area.bbox(0)
    q = f'[out:json][timeout:180];node["place"~"^(suburb|neighbourhood|quarter)$"]["name"]({s:.4f},{w:.4f},{n:.4f},{e:.4f});out;'
    for attempt in range(6):
        url = rails.SERVERS[attempt % len(rails.SERVERS)]
        try:
            req = urllib.request.Request(url, urllib.parse.urlencode({'data': q}).encode(), {'User-Agent': 'right-of-way-area/1'})
            data = json.loads(urllib.request.urlopen(req, timeout=240).read())
            break
        except Exception as err:
            print('retry', url, err, flush=True); time.sleep(15)
    else:
        return []
    rank = {'suburb': 0, 'quarter': 1, 'neighbourhood': 2}
    # Every kept one, most important first (a cut picks its own from these).
    area.places = []
    for el in sorted(data.get('elements', []), key=lambda v: rank.get(v['tags'].get('place'), 3)):
        x, y = area.xy(el['lon'], el['lat'])
        if area.keep(x, y): area.places.append([el['tags']['name'][:40], x, y])
    out = pick_labels(area.places)
    print('neighbourhoods', len(out), flush=True)
    return out


def pick_labels(places):
    """Names at least 700 m apart and not repeated, the first 400 (cut.mjs does the same)."""
    out = []
    for name, x, y in places:
        if any(math.dist((x, y), o[1:]) < 700 or o[0] == name for o in out): continue
        out.append([name, x, y])
        if len(out) == 400: break
    return out


def limits(area, states, out):
    res = []
    for st in states:
        r = shapefile.Reader(str(get(TIGER + f'PLACE/tl_2024_{st}_place.zip', f'place-{st}.zip')), encodingErrors='replace')
        for rec in r.iterShapeRecords():
            d = rec.record
            if not d.CLASSFP.startswith('C') or d.FUNCSTAT != 'A': continue
            g = transform(lambda lon, lat, z=None: ((lon - area.lon0) * area.kx, (area.lat0 - lat) * area.ky), shape(rec.shape.__geo_interface__))
            if not area.g.intersects(g): continue
            g = g.simplify(25)
            rings = []
            for p in getattr(g, 'geoms', [g]):
                for ring in [p.exterior, *p.interiors]:
                    c = [v for q in ring.coords for v in (round(q[0] / 10), round(q[1] / 10))]
                    if len(c) >= 6: rings.append(c)
            if rings: res.append({'n': d.NAME, 'p': list(area.xy(d.INTPTLON, d.INTPTLAT)), 'r': rings})
    Path(out, 'limits.json').write_text(json.dumps(res, separators=(',', ':')))
    print('limits', len(res), flush=True)


def terrain(area, bounds, out):
    from PIL import Image
    Z, CELL = 11, 250
    l, t, r, b = bounds
    x0, y0 = l // CELL * CELL, t // CELL * CELL
    w, h = (r - x0) // CELL + 1, (b - y0) // CELL + 1
    n = 2 ** Z
    def pix(lon, lat):
        s = math.sin(math.radians(lat))
        return (lon + 180) / 360 * n * 256, (0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * n * 256
    a, c = pix(*area.lonlat(l, t)), pix(*area.lonlat(r, b))
    tiles = [(tx, ty) for tx in range(int(a[0] // 256) - 1, int(c[0] // 256) + 2) for ty in range(int(a[1] // 256) - 1, int(c[1] // 256) + 2)]
    def fetch(k):
        tx, ty = k
        p = get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{tx}/{ty}.png', f'terrarium-{Z}-{tx}-{ty}.png')
        return k, Image.open(p).convert('RGB').load()
    with ThreadPoolExecutor(16) as pool:
        got = dict(pool.map(fetch, tiles))
    def height(px, py):
        im = got.get((int(px // 256), int(py // 256)))
        if im is None: return 0
        R, G, B = im[int(px) % 256, int(py) % 256]
        return R * 256 + G + B / 256 - 32768
    buf = bytearray()
    for j in range(h):
        for i in range(w):
            px, py = pix(*area.lonlat(x0 + i * CELL, y0 + j * CELL))
            v = sum(height(px + dx, py + dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1)) / 9
            buf += struct.pack('<h', max(-32768, min(32767, round(v * 10))))
    with open(Path(out, 'elevation.z.bin'), 'wb') as raw, gzip.GzipFile(fileobj=raw, mode='wb', compresslevel=9, mtime=0) as f:
        f.write(bytes(buf))
    print('terrain', w, h, len(tiles), flush=True)
    return [x0, y0, CELL, w, h]


def write_rings(area):
    g = area.g.simplify(150)
    rings = []
    for p in getattr(g, 'geoms', [g]):
        rings.append([round(c) for pt in list(p.exterior.coords)[:-1] for c in pt])
        for hole in p.interiors:
            rings.append([round(c) for pt in list(hole.coords)[:-1] for c in pt])
    return rings, [round(v) for v in g.bounds]


def downtowns(towns, anchors, area):
    """Paid downtown parking and fare-zone centres: the anchors (or the biggest town), and
    any town over 250,000 people. Trip charge scales with size like Austin ($4.75 at ~1M)."""
    out = []
    pts = [area.xy(*a) for a in anchors] if anchors else []
    for name, x, y, pop, *_ in towns:
        if pop >= 250000 or (pts and min(math.dist((x, y), p) for p in pts) < 6000) or (not pts and not out):
            if any(math.dist((x, y), o['p']) < 8000 for o in out): continue
            out.append({'name': 'Downtown ' + name, 'p': [x, y], 'r': 1200, 'edge': 600, 'trip': round(min(6, max(1, 4.75 * (pop / 1e6) ** 0.5)), 2), 'town': name})
    return out[:6]


TILE = 8  # districts a side in a cut tile (32 km)


def write_tiles(area, out, cnt, town, found, fields, runways, hoods, feeds, ground):
    """A rail region in 32 km tiles, so the game can cut any shape drawn inside it
    (cut.mjs) instead of building one. Everything is in the region's own layout
    (origin and averages, cut-index.json "frame"): a map built inside the region
    with --frame comes out the same as one cut from these tiles.
    cut-<tx>_<ty>.bin (gzip): u32 JSON length, JSON {z: zones [id, x, y, 4 trip
    bytes], p: commuter pairs [home, work, n] whose home is in the tile, g: map lines
    [id, kind, key, coords, touched districts], r: land factor per 2 km cell, nb, ns},
    then nb bytes of building cells (buildings.bin records) and ns bytes of street
    edges: u32 id, u32 from, u32 to, u8 no walking, u16 n, n x (i16, i16) districts,
    then the edge as in streets.z.bin (u32 points, i32 x, y, i8 steps)."""
    T = TILE
    kept = sorted(k for k, v in area.tiles.items() if v)
    tiles = defaultdict(lambda: {'z': [], 'p': [], 'g': [], 'r': {}, 'b': bytearray(), 's': bytearray()})
    tile = lambda d: (d[0] // T, d[1] // T)
    for d in kept: tiles[tile(d)]
    zones = json.loads(Path(out, 'zones.json').read_text())
    zt = []
    for i, (x, y) in enumerate(zones):
        k = tile((x // 4000, y // 4000)); zt.append(k)
        tiles[k]['z'].append([i, x, y, *area.trip_bytes[4 * i:4 * i + 4]])
    for a, b, n in area.pairs: tiles[zt[a]]['p'] += [a, b, n]
    for lid, (kind, key, coords, touch) in enumerate(area.lines):
        for k in {tile(d) for d in touch}:
            if k in tiles: tiles[k]['g'].append([lid, kind, key, coords, [v for d in touch for v in d]])
    for key, f in area.factor.items():
        i, j = map(int, key.split(','))
        tiles[tile((i // 2, j // 2))]['r'][key] = f
    for (a, c), buf in sorted(area.cells.items()):
        tiles[tile((a // 16, c // 16))]['b'] += struct.pack('<hhI', a, c, len(buf) // 2) + buf
    for gid, (a, b, path, no, touch) in enumerate(area.edges):
        rec = struct.pack('<IIIBH', gid, a, b, 1 if no else 0, len(touch)) + b''.join(struct.pack('<hh', *d) for d in touch)
        rec += struct.pack('<Iii', len(path), *path[0])
        rec += b''.join(struct.pack('<bb', max(-128, min(127, q[0] - p[0])), max(-128, min(127, q[1] - p[1]))) for p, q in zip(path, path[1:]))
        for k in {tile(d) for d in touch}:
            if k in tiles: tiles[k]['s'] += rec
    names = []
    for (tx, ty), v in sorted(tiles.items()):
        head = json.dumps({'z': v['z'], 'p': v['p'], 'g': v['g'], 'r': v['r'], 'nb': len(v['b']), 'ns': len(v['s'])}, separators=(',', ':')).encode()
        name = f'cut-{tx}_{ty}.bin'; names.append(f'{tx}_{ty}')
        with open(Path(out, name), 'wb') as f, gzip.GzipFile(fileobj=f, mode='wb', compresslevel=9, mtime=0) as g:
            g.write(struct.pack('<I', len(head))); g.write(head); g.write(v['b']); g.write(v['s'])
    # Which districts each county reaches, for the county list of a cut.
    shapes = {}
    want = {(s, c) for s, c, _ in cnt}
    for rec in shapefile.Reader(str(get(TIGER + 'COUNTY/tl_2024_us_county.zip', 'counties.zip'))).iterShapeRecords() if want else []:
        if (rec.record.STATEFP, rec.record.COUNTYFP) in want:
            g = transform(lambda lon, lat, z=None: ((lon - area.lon0) * area.kx, (area.lat0 - lat) * area.ky), shape(rec.shape.__geo_interface__))
            shapes[rec.record.STATEFP, rec.record.COUNTYFP] = prep(g)
    counties = []
    for s, c, n in cnt:
        g = shapes.get((s, c))
        if g is None: continue
        ds = [v for d in kept if g.intersects(box(d[0] * 4000, d[1] * 4000, d[0] * 4000 + 4000, d[1] * 4000 + 4000)) for v in d]
        if ds: counties.append([f'{n}, {STATES[s].upper()}', ds])
    index = {
        'v': 1, 'stamp': str(int(time.time())), 'tile': T, 'tiles': names, 'districts': [v for d in kept for v in d],
        'frame': {'origin': [area.lon0, area.lat0], **area.stats}, 'zones': len(zones), 'wide': area.wide,
        'towns': town, 'runways': runways, 'fields': fields, 'airports': found, 'labels': getattr(area, 'places', hoods), 'feeds': feeds,
        'counties': counties, 'terrain': ground,
    }
    Path(out, 'cut-index.json').write_text(json.dumps(index, separators=(',', ':')))
    print('cut tiles', len(names), 'districts', len(kept), flush=True)


def build(aid, ring, name='', anchors=None, geom=None, stats_only=False, cap=None, frame=None, tiles=False):
    out = Path('area', aid); out.mkdir(parents=True, exist_ok=True)
    area = Area(ring, geom=geom)
    km2 = area.g.area / 1e6
    if km2 > (cap or MAX_KM2) * 1.02: raise SystemExit(f'area {km2:.0f} km2 is over the {cap or MAX_KM2} km2 limit')
    steps = ['places', 'commutes', 'trips', 'roads and water', 'streets', 'buildings', 'rail and airports', 'city limits', 'terrain']
    progress(steps[0], 0, len(steps), out)
    cnt = counties(area)
    states = sorted({s for s, _, _ in cnt})
    if not states: raise SystemExit('the area is outside the US states')
    pop = popest()
    town = towns(area, states, pop)
    # Origin: the biggest town (or the first anchor), so downtown sits at 0, 0 as in Austin.
    origin = (anchors[0] if anchors else (town[0][4], town[0][5]) if town else None)
    # Inside a rail region (--frame): the region's own origin, so it lines up with a cut.
    if frame: origin = frame['origin']
    if origin: area.set_origin(tuple(origin)); town = towns(area, states, pop)
    rings, bounds = write_rings(area)
    print('area', aid, name, round(km2), 'km2 states', states, 'counties', len(cnt), 'towns', len(town), flush=True)
    progress(steps[1], 1, len(steps), out)
    cells, loc, home, work = demand(area, states, out)
    centres(area, states, town, work)
    people = sum(home.values())
    if not cap and people > MAX_COMMUTERS:
        raise SystemExit(f'too many people: {people / 1e6:.1f}M commuters, the limit is {MAX_COMMUTERS / 1e6:.1f}M. Draw a smaller area')
    if stats_only:
        print('STATS', json.dumps({'id': aid, 'name': name, 'km2': round(km2), 'zones': len(cells), 'pairs': area.npairs, 'commuters': sum(home.values()), 'states': states, 'counties': len(cnt), 'bytes': Path(out, 'commutes.z.bin').stat().st_size}), flush=True)
        return
    progress(steps[2], 2, len(steps), out)
    tracts = acs([s + c for s, c, _ in cnt], AUSTIN_COUNTIES)
    ref_vals = sorted(t['value'] for k, t in tracts.items() if k[:5] in AUSTIN_COUNTIES and t['value'])
    reference = ref_vals[len(ref_vals) // 2] if ref_vals else 300000
    mine = {k: v for k, v in tracts.items() if k[:5] in {s + c for s, c, _ in cnt}}
    if frame: reference = frame['reference']
    trips(area, states, cells, loc, mine, out, frame)
    rate = rates(area, cells, home, work, loc, mine, reference, frame and frame['regional'])
    progress(steps[3], 3, len(steps), out)
    feeds = geography(area, cnt, states, out)
    progress(steps[4], 4, len(steps), out)
    roads(area, cnt, out)
    progress(steps[5], 5, len(steps), out)
    extra = footprints(area, out)
    progress(steps[6], 6, len(steps), out)
    found, fields, runways = airports(area, out)
    osm(area, found, runways, out)
    try: hoods = neighbourhoods(area)
    except Exception as err: print('neighbourhoods failed', err, flush=True); hoods = []
    progress(steps[7], 7, len(steps), out)
    limits(area, states, out)
    progress(steps[8], 8, len(steps), out)
    ground = terrain(area, bounds, out)
    if tiles: write_tiles(area, out, cnt, town, found, fields, runways, hoods, feeds, ground)
    names = [f'{n}, {STATES[s].upper()}' for s, _, n in cnt]
    big = [t for t in town if t[3] >= 1500] or town[:20]
    pairs = []
    if anchors and len(anchors) > 1:
        ends = [min(town, key=lambda t: math.dist(area.xy(*a), t[1:3]))[0] for a in anchors[:2]] if town else []
        if len(set(ends)) == 2: pairs = [ends]
    elif len(big) > 1:
        far = [t for t in big[1:] if t[3] >= 100000 and math.dist(t[1:3], big[0][1:3]) > 40000]
        if far: pairs = [[big[0][0], far[0][0]]]
    meta = {
        'id': aid, 'name': name or (big[0][0] if big else 'Your area'), 'km2': round(km2),
        'origin': [area.lon0, area.lat0], 'kx': area.kx, 'ky': area.ky, 'states': [STATES[s].upper() for s in states],
        'region': {'counties': names, 'bounds': bounds, 'towns': [t[:4] for t in big], 'buildings': extra, 'rings': rings, 'terrain': ground},
        'rates': rate, 'airports': found, 'fields': fields, 'runways': runways,
        'downtowns': downtowns(town, anchors, area), 'pairs': pairs, 'transit': feeds,
        'home': list(town[0][1:3]) if town else [0, 0],
        'commuters': sum(home.values()), 'labels': hoods, **({'wide': True} if area.wide else {}),
        'built': time.strftime('%Y-%m-%d'), 'stamp': str(int(time.time())),
    }
    Path(out, 'area.json').write_text(json.dumps(meta, separators=(',', ':')))
    files = sorted(p.name for p in out.iterdir() if p.name not in ('progress.json',))
    sizes = {p.name: p.stat().st_size for p in out.iterdir()}
    Path(out, 'manifest.json').write_text(json.dumps({'id': aid, 'name': meta['name'], 'files': files, 'sizes': sizes, 'built': meta['built'], 'km2': meta['km2']}))
    progress('done', len(steps), len(steps), out)
    print('built', aid, sizes, flush=True)


def us():
    """us-map.json (state outlines, 0.01 degree) and us-places.json (towns over 1,000 people)
    for the Draw map, from TIGER 2024 cartographic state shapes and Census 2024 estimates."""
    from shapely.geometry import mapping
    r = shapefile.Reader(str(get('https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_state_20m.zip', 'cb-states.zip')))
    states = []
    for rec in r.iterShapeRecords():
        if rec.record.STATEFP not in STATES or rec.record.STATEFP in ('02', '15'): continue
        g = shape(rec.shape.__geo_interface__).simplify(0.02)
        rings = []
        for p in getattr(g, 'geoms', [g]):
            if p.area < 0.02: continue
            rings.append([round(v * 100) for pt in list(p.exterior.coords)[:-1] for v in pt])
        states.append({'s': rec.record.STUSPS, 'r': rings})
    Path('us-map.json').write_text(json.dumps(states, separators=(',', ':')))
    pop = popest()
    gaz = zipfile.ZipFile(get('https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_place_national.zip', 'gaz-place.zip'))
    rows = []
    with gaz.open(gaz.namelist()[0]) as f:
        for row in csv.DictReader(io.TextIOWrapper(f, encoding='latin-1'), delimiter='\t'):
            row = {k.strip(): v.strip() for k, v in row.items()}
            n = pop.get(row['GEOID'], 0)
            if n < 1000 or row['GEOID'][:2] in ('02', '15', '72'): continue
            name = re.sub(r' (city|town|village|borough|municipality|CDP|city and borough|consolidated government.*|metropolitan government.*|unified government.*|urban county)$', '', row['NAME'])
            name = re.sub(r' \(balance\)$', '', name)
            rows.append([name, row['USPS'], round(float(row['INTPTLONG']), 3), round(float(row['INTPTLAT']), 3), n])
    rows.sort(key=lambda v: -v[4])
    Path('us-places.json').write_text(json.dumps(rows, separators=(',', ':'), ensure_ascii=False))
    print('us map', len(states), 'states; places', len(rows), Path('us-places.json').stat().st_size, 'bytes', flush=True)


if __name__ == '__main__':
    if sys.argv[1] == 'us':
        us()
    elif sys.argv[1] == 'corridor-list':
        # corridors.json for the Draw search: each built corridor's outline, size and commuters.
        # argv[2]: a JSON file {id: {km2, commuters}} from the built packs' area.json.
        spec = json.loads(Path('corridors-spec.json').read_text())
        built = json.loads(Path(sys.argv[2]).read_text())
        out = []
        for key, s in spec.items():
            aid = 'hsr' + key.replace('-', '')
            if aid not in built or s.get('hold'): continue
            geo = corridor_geom(s).simplify(0.01)
            polys = list(geo.geoms) if geo.geom_type == 'MultiPolygon' else [geo]
            outline = [[[round(x, 2), round(y, 2)] for x, y in p.exterior.coords[:-1]] for p in polys if p.area > 0.002]
            out.append({'id': aid, 'name': s['name'], 'km2': built[aid]['km2'], 'commuters': built[aid]['commuters'], 'outline': outline})
        Path('corridors.json').write_text(json.dumps(out, separators=(',', ':')))
        print('corridors', len(out), flush=True)
    elif sys.argv[1] in ('corridor', 'corridor-stats'):
        spec = json.loads(Path('corridors-spec.json').read_text())[sys.argv[2]]
        geo = corridor_geom(spec)
        out = geo.simplify(0.01)
        polys = list(out.geoms) if out.geom_type == 'MultiPolygon' else [out]
        print('OUTLINE', json.dumps([[[round(x, 2), round(y, 2)] for x, y in p.exterior.coords] for p in polys if p.area > 0.002]), flush=True)
        aid = 'hsr' + sys.argv[2].replace('-', '')
        build(aid, None, spec['name'], spec['cities'][:1] + spec['cities'][-1:], geom=geo, stats_only=sys.argv[1] == 'corridor-stats', cap=400000, tiles=True)
    elif sys.argv[1] == 'build':
        args = sys.argv[2:]
        anchors = None
        if '--anchors' in args:
            i = args.index('--anchors'); anchors = json.loads(args[i + 1]) or None; del args[i:i + 2]
        frame = None
        if '--frame' in args:
            # A rail region's cut-index.json: build in its layout, to check cut.mjs.
            i = args.index('--frame'); frame = json.loads(Path(args[i + 1]).read_text())['frame']; del args[i:i + 2]
        aid, ring = args[0], json.loads(args[1])
        if not re.fullmatch(r'[a-z0-9]{6,32}', aid): raise SystemExit('bad id')
        build(aid, ring, args[2] if len(args) > 2 else '', anchors, frame=frame)
