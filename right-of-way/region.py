"""Widen the map from the I-35 corridor to every county of the Austin-Round Rock-San Marcos
and San Antonio-New Braunfels metro areas (OMB Bulletin 23-01, July 2023).

Run from right-of-way with pyshp 3.x and shapely 2.x (CI: .github/workflows/right-of-way-data.yml).
Old saves keep working: zones.json keeps every old cell id in order and only appends,
buildings.bin is left byte for byte (new footprints go to buildings-N.bin, whose ids follow
it), and rates.mjs keeps every old cell and only adds new ones.
"""
import csv, gzip, io, json, math, struct, sys, urllib.parse, urllib.request, zipfile
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import shapefile
from shapely.geometry import Point, shape
from shapely.ops import unary_union
from shapely.prepared import prep
import prepare
from prepare import get, xy

# Census county FIPS (Texas 48).
METROS = {
    'Austin-Round Rock-San Marcos': {'021': 'Bastrop', '055': 'Caldwell', '209': 'Hays', '453': 'Travis', '491': 'Williamson'},
    'San Antonio-New Braunfels': {'013': 'Atascosa', '019': 'Bandera', '029': 'Bexar', '091': 'Comal', '187': 'Guadalupe', '259': 'Kendall', '325': 'Medina', '493': 'Wilson'},
}
COUNTIES = {k: v for m in METROS.values() for k, v in m.items()}
OLD = '453 491 209 029 091 187 055 021'.split()
TIGER = 'https://www2.census.gov/geo/tiger/TIGER2024/'

def corridor(x, y):
    return -32000 <= y < 116000 and abs(x + min(72000, max(0, y * .78))) < 24000

def old_playable(x, y):
    return corridor(x // 4000 * 4000 + 2000, y // 4000 * 4000 + 2000)

def polygon():
    r = shapefile.Reader(str(get(TIGER + 'COUNTY/tl_2024_us_county.zip', 'counties.zip')))
    parts = []
    for rec in r.iterShapeRecords():
        if rec.record.STATEFP == '48' and rec.record.COUNTYFP in COUNTIES:
            g = shape(rec.shape.__geo_interface__)
            parts.append(g)
    assert len(parts) == len(COUNTIES), len(parts)
    from shapely.ops import transform
    u = unary_union(parts)
    return transform(lambda lon, lat, z=None: ((lon + 97.743) * 96500, (30.267 - lat) * 110900), u)

AREA = polygon()
AREA_P = prep(AREA)
_tiles = {}

def region_tile(a, b):
    k = (a, b)
    if k not in _tiles:
        _tiles[k] = AREA_P.contains(Point(a * 4000 + 2000, b * 4000 + 2000))
    return _tiles[k]

def keep(x, y):
    """Point inside the game: the old corridor or any district whose centre is in the metros."""
    return corridor(x, y) or old_playable(x, y) or region_tile(x // 4000, y // 4000)

def write_region():
    g = AREA.simplify(150)
    polys = list(g.geoms) if hasattr(g, 'geoms') else [g]
    rings = []
    for p in polys:
        rings.append([round(c) for pt in list(p.exterior.coords)[:-1] for c in pt])
        for h in p.interiors:
            rings.append([round(c) for pt in list(h.coords)[:-1] for c in pt])
    l, t, r, b = (round(v) for v in g.bounds)
    return rings, [l, t, r, b]

def demand():
    zones = [tuple(z) for z in json.loads(Path('zones.json').read_text())]
    ids = {z: i for i, z in enumerate(zones)}
    old = len(zones)
    loc = {}
    base = 'https://lehd.ces.census.gov/data/lodes/LODES8/tx/'
    for row in csv.DictReader(gzip.open(get(base + 'tx_xwalk.csv.gz'), 'rt')):
        x, y = xy(row['blklondd'], row['blklatdd'])
        if keep(x, y):
            loc[row['tabblk2020']] = (x // 500 * 500 + 250, y // 500 * 500 + 250)
    od = Counter()
    with gzip.open(get(base + 'od/tx_od_main_JT01_2022.csv.gz'), 'rt') as f:
        for line in f:
            w, h, n, _ = line.split(',', 3)
            if w in loc and h in loc:
                od[loc[h], loc[w]] += int(n)
    for cell in sorted({c for pair in od for c in pair} - ids.keys()):
        ids[cell] = len(zones)
        zones.append(cell)
    assert len(zones) < 65536, len(zones)
    pairs = sorted((ids[a], ids[b], n) for (a, b), n in od.items())
    assert max(n for *_, n in pairs) < 65536
    with open('commutes.bin', 'wb') as f:
        for a, b, n in pairs:
            f.write(struct.pack('<HHH', a, b, n))
    Path('zones.json').write_text(json.dumps([list(z) for z in zones]))
    print('zones', old, '->', len(zones), 'pairs', len(pairs), 'commuters', sum(n for *_, n in pairs), flush=True)

def geography():
    # Same layers and rules as prepare.geography(), for every metro county.
    data = defaultdict(lambda: defaultdict(list))
    def add(k, line, tol):
        if len(line) < 2: return
        from shapely.geometry import LineString
        path = LineString(line).simplify(tol, preserve_topology=False)
        if path.length < tol: return
        x, y = line[0]
        data[k][f'{x//4000},{y//4000}'].append([round(c) for p in path.coords for c in p])
    parks = ['K2180','K2181','K2182','K2183','K2184','K2185','K2186','K2187','K2188','K2189','K2190','K2191','K2192','K2193','K2561','K2564','K2565']
    for county in OLD + [c for c in COUNTIES if c not in OLD] + ['']:
        for layer in (['roads', 'areawater'] if county else ['arealm']):
            r = shapefile.Reader(str(get(TIGER + layer.upper() + '/tl_2024_48' + county + '_' + layer + '.zip', county + layer + '.zip' if county else 'parks.zip')), encodingErrors='replace')
            for rec in r.iterShapeRecords():
                code = rec.record.MTFCC
                if layer == 'arealm' and code not in parks: continue
                if layer == 'areawater' and rec.record.AWATER < 2500: continue
                pts = rec.shape.points
                if not any(keep(*xy(*p)) for p in pts[::10]): continue
                k = ('hwy' if code == 'S1100' else 'main' if code == 'S1200' else 'road') if layer == 'roads' else ('park' if not county else 'water')
                ends = list(rec.shape.parts) + [len(pts)]
                for a, b in zip(ends, ends[1:]): add(k, [xy(*p) for p in pts[a:b]], 8)
        print('geography', county, flush=True)
    for feed in ['mdb-150', 'tld-217']:
        z = zipfile.ZipFile(get('https://files.mobilitydatabase.org/' + feed + '/latest.zip', feed + '.zip'))
        def rows(file): return csv.DictReader(io.TextIOWrapper(z.open(file + '.txt'), encoding='utf-8-sig'))
        routes = {r['route_id']: r['route_type'] for r in rows('routes')}
        shapes = defaultdict(list); counts = Counter()
        for r in rows('trips'): counts[r['route_id'], r['shape_id']] += 1
        for r in rows('shapes'): shapes[r['shape_id']].append((int(r['shape_pt_sequence']), xy(r['shape_pt_lon'], r['shape_pt_lat'])))
        for route, kind in routes.items():
            options = [(n, s) for (rid, s), n in counts.items() if rid == route]
            if options: add('rail' if kind in ['0', '2'] else 'bus', [p for _, p in sorted(shapes[max(options)[1]])], 15)
    for k in ['road', 'base']:
        Path(k + '.json').write_text(json.dumps({i: v for i, v in data.items() if (i == 'road') == (k == 'road')}, separators=(',', ':')))
    print('geography done', {k: sum(len(v) for v in d.values()) for k, d in data.items()}, flush=True)

def roads():
    seen = set(); edges = []; nodes = {}
    for county in OLD + [c for c in COUNTIES if c not in OLD]:
        r = shapefile.Reader(str(get(TIGER + f'EDGES/tl_2024_48{county}_edges.zip', county + 'edges.zip')), encodingErrors='replace')
        for rec in r.iterRecords(fields=['MTFCC', 'TNIDF', 'TNIDT', 'TLID']):
            if rec.MTFCC not in ('S1100', 'S1200', 'S1400', 'S1630', 'S1640') or rec.TLID in seen: continue
            pts = [xy(*p) for p in r.shape(rec.oid).points]
            if len(pts) < 2 or not any(keep(*p) for p in pts): continue
            seen.add(rec.TLID)
            path = []
            for i, p in enumerate(pts):
                if i:
                    n = math.ceil(math.dist(p, pts[i - 1]) / 60)
                    for j in range(1, n):
                        path.append(tuple(round(a + (b - a) * j / n) for a, b in zip(pts[i - 1], p)))
                if not path or path[-1] != p: path.append(p)
            if len(path) < 2: continue
            edges.append((nodes.setdefault(rec.TNIDF, len(nodes)), nodes.setdefault(rec.TNIDT, len(nodes)), path, rec.MTFCC in ('S1100', 'S1630')))
        print('roads', county, len(edges), flush=True)
    with open('streets.bin', 'wb') as f:
        f.write(struct.pack('<I', len(nodes)))
        for a, b, path, _ in edges:
            f.write(struct.pack('<IIIii', a, b, len(path), *path[0]))
            for p, q in zip(path, path[1:]): f.write(struct.pack('<bb', q[0] - p[0], q[1] - p[1]))
    # walk.mjs: one bit per piece above, set where nobody can walk (interstates and their ramps).
    bits = bytearray((len(edges) + 7) // 8)
    for k, (_, _, _, no) in enumerate(edges):
        if no: bits[k >> 3] |= 1 << (k & 7)
    Path('walk.bin').write_bytes(bytes(bits))
    print('walk', len(edges), 'pieces', sum(e[3] for e in edges), 'not walkable', flush=True)

def quadkey(lon, lat, z=9):
    n = 2 ** z
    tx = int((lon + 180) / 360 * n)
    s = math.sin(math.radians(lat))
    ty = int((0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * n)
    return ''.join(str((tx >> i & 1) + 2 * (ty >> i & 1)) for i in range(z - 1, -1, -1))

def footprints():
    """Footprints for districts outside the old corridor, in files under 20 MB (Pages limit 25 MiB)."""
    l, t, r, b = AREA.bounds
    lon = lambda x: x / 96500 - 97.743
    lat = lambda y: 30.267 - y / 110900
    want = set()
    for i in range(41):
        for j in range(41):
            want.add(quadkey(lon(l + (r - l) * i / 40), lat(t + (b - t) * j / 40)))
    links = [row for row in csv.DictReader(io.TextIOWrapper(open(get('https://minedbuildings.z5.web.core.windows.net/global-buildings/dataset-links.csv'), 'rb'), encoding='utf-8'))
             if row['Location'] == 'UnitedStates' and row['QuadKey'] in want]
    cells = defaultdict(bytearray); counts = Counter()
    for row in links:
        with gzip.open(get(row['Url'], 'q' + row['QuadKey'] + '.gz')) as f:
            for raw in f:
                rec = json.loads(raw)
                ring = rec['geometry']['coordinates'][0]
                x, y = xy(*ring[0])
                if old_playable(x, y) or not region_tile(x // 4000, y // 4000): continue
                points = [xy(*p) for p in ring[:-1]]
                h = rec['properties'].get('height') or 0
                stories = min(120, max(0, round(h / 3.5)))
                counts[bool(stories)] += 1
                a, c = x // 250, y // 250
                if any(abs(v) > 32000 for u, w in points for v in (u - 250 * a, w - 250 * c)): continue
                cells[a, c] += struct.pack('<HH' + 'hh' * len(points), len(points), stories, *[v for u, w in points for v in (u - 250 * a, w - 250 * c)])
        print('buildings', row['QuadKey'], counts, flush=True)
    Path('sources-2.txt').write_text(''.join(f"{r['QuadKey']} {r['Size']} {r['Url']}\n" for r in links))
    names = []; f = None
    for (a, c), buf in sorted(cells.items()):
        if f is None or raw_out.tell() > 20_000_000:
            if f: f.close(); raw_out.close()
            names.append(f'buildings-{len(names) + 2}.bin')
            raw_out = open(names[-1], 'wb')
            f = gzip.GzipFile(fileobj=raw_out, mode='wb', compresslevel=9, mtime=0)
        f.write(struct.pack('<hhI', a, c, len(buf) // 2)); f.write(buf)
    if f: f.close(); raw_out.close()
    print('building files', names, [Path(n).stat().st_size for n in names], flush=True)
    return names

def post(url, form):
    req = urllib.request.Request(url, data=urllib.parse.urlencode(form).encode(), headers={'Content-Type': 'application/x-www-form-urlencoded'})
    for attempt in range(5):
        try:
            return json.load(urllib.request.urlopen(req, timeout=120))
        except Exception as e:
            print('retry', attempt, e, flush=True)
    raise SystemExit('parcel service failed')

def valuation():
    """Add 2 km land-rate cells for the new area from the same public TxGIO parcel layer."""
    import re
    rates = {k: float(v) for k, v in re.findall(r'"(-?\d+,-?\d+)":\s*([\d.]+)', Path('rates.mjs').read_text())}
    assert len(rates) >= 408, len(rates)
    url = 'https://services2.arcgis.com/iDGPUUUgFO4fjN9P/arcgis/rest/services/Texas_Land_Parcels/FeatureServer/0/query'
    # Map-area and county searches time out on this layer, but reads by record id
    # are quick and ids come in county blocks. Probe every 5,000th id to find the
    # metro counties' blocks, then read a spread of ids inside them.
    import time
    def ids_read(ids, fields):
        q = dict(f='json', objectIds=','.join(map(str, ids)), returnGeometry='false', returnCentroid='true', outSR='4326', outFields=fields)
        req = urllib.request.Request(url, data=urllib.parse.urlencode(q).encode(), headers={'Content-Type': 'application/x-www-form-urlencoded'})
        for attempt in range(4):
            try:
                return json.load(urllib.request.urlopen(req, timeout=90)).get('features', [])
            except Exception as e:
                time.sleep(5)
        return None
    names = {c.upper() for c in COUNTIES.values()}
    probe = list(range(11, 25_000_000, 5000))
    blocks = defaultdict(list)
    with ThreadPoolExecutor(8) as pool:
        for feats in pool.map(lambda b: ids_read(b, 'OBJECTID,COUNTY'), [probe[i:i + 1000] for i in range(0, len(probe), 1000)]):
            for f in feats or []:
                v = f['attributes']
                c = str(v.get('COUNTY') or '').strip().upper().replace(' COUNTY', '')
                if c in names: blocks[c].append(v['OBJECTID'] // 5000)
    print('parcel id blocks', {k: len(v) for k, v in blocks.items()}, flush=True)
    jobs = []
    for c, bs in blocks.items():
        span = sorted({b + d for b in bs for d in (-1, 0)})
        step = max(1, len(span) * 5000 // 50000)
        ids = [i for b in span for i in range(b * 5000 + 11, b * 5000 + 5011, step)]
        jobs += [ids[i:i + 1000] for i in range(0, len(ids), 1000)]
    print('parcel reads', sum(map(len, jobs)), flush=True)
    cells = defaultdict(list); years = Counter(); failed = 0
    with ThreadPoolExecutor(16) as pool:
        for feats in pool.map(lambda b: ids_read(b, 'COUNTY,LAND_VALUE,GIS_AREA,GIS_AREA_UNIT,TAX_YEAR'), jobs):
            if feats is None: failed += 1; continue
            for parcel in feats:
                v = parcel['attributes']
                year = str(v.get('TAX_YEAR'))
                years[year] += 1
                if v.get('GIS_AREA_UNIT') != 'Acres' or year not in ('2024', '2025'): continue
                try: price = float(v['LAND_VALUE']) / float(v['GIS_AREA']) / 43560
                except (TypeError, ValueError, ZeroDivisionError): continue
                if not .1 < price < 500: continue
                c = parcel.get('centroid')
                if not c: continue
                x, y = xy(c['x'], c['y'])
                # New area only: corridor prices in saved games stay as they were.
                if keep(x, y) and not old_playable(x, y): cells[f'{x//2000},{y//2000}'].append(price)
    print('parcel batches failed', failed, flush=True)
    from statistics import median
    added = {k: round(median(v), 2) for k, v in cells.items() if len(v) >= 5 and k not in rates}
    # Thin rural cells: use the 4 km square's median when it has five records.
    wide = defaultdict(list)
    for k, v in cells.items():
        i, j = map(int, k.split(','))
        wide[i // 2, j // 2] += v
    for (a, b), v in wide.items():
        if len(v) < 5: continue
        for i in (2 * a, 2 * a + 1):
            for j in (2 * b, 2 * b + 1):
                k = f'{i},{j}'
                if k not in rates and k not in added and keep(i * 2000 + 1000, j * 2000 + 1000) and not old_playable(i * 2000 + 1000, j * 2000 + 1000):
                    added[k] = round(median(v), 2)
    print('tax years', years, 'new rate cells', len(added), flush=True)
    if added:
        text = Path('rates.mjs').read_text().rstrip()
        assert text.endswith('};')
        Path('rates.mjs').write_text(text[:-2].rstrip().rstrip(',') + ',\n' + ''.join(f'  "{k}": {v},\n' for k, v in sorted(added.items())) + '};\n')
    return len(rates) + len(added)

def towns():
    """Incorporated towns with Census Bureau 2024 population estimates, for labels and station names."""
    pop = {}
    for vintage in ('2020-2024/cities/totals/sub-est2024.csv', '2020-2023/cities/totals/sub-est2023.csv'):
        try:
            path = get('https://www2.census.gov/programs-surveys/popest/datasets/' + vintage, 'popest.csv')
            for row in csv.DictReader(open(path, encoding='latin-1')):
                if row['SUMLEV'] == '162' and row['STATE'] == '48':
                    pop['48' + row['PLACE']] = int(row[[k for k in row if k.startswith('POPESTIMATE')][-1]])
            break
        except Exception as e:
            print('population file failed', vintage, e, flush=True)
    out = []
    r = shapefile.Reader(str(get(TIGER + 'PLACE/tl_2024_48_place.zip', 'places.zip')), encodingErrors='replace')
    for rec in r.iterRecords(fields=['GEOID', 'NAME', 'INTPTLAT', 'INTPTLON']):
        x, y = xy(rec.INTPTLON, rec.INTPTLAT)
        if rec.GEOID in pop and keep(x, y):
            out.append([rec.NAME, x, y, pop[rec.GEOID]])
    out.sort(key=lambda v: -v[3])
    print('towns', len(out), out, flush=True)
    return [v for v in out if v[3] >= 1500]

ACS = 'https://www2.census.gov/programs-surveys/acs/summary_file/2023/table-based-SF/data/5YRData/acsdt5y2023-'

def acs_tracts():
    """ACS 2019-2023 5-year figures per census tract in the 13 counties, from the Census
    Bureau's table-based summary files (one pipe-separated file per table, every geography)."""
    want = {'b08141': ['E001', 'E002'], 'b25044': ['E001', 'E003', 'E010'], 'b19013': ['E001'],
            'b01003': ['E001'], 'b14001': ['E008', 'E009']}
    prefixes = tuple('1400000US48' + c for c in COUNTIES)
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
        inc = v.get('b19013E001', 0.0)
        out[tract] = {
            'workers': num('b08141E001'), 'workers_nocar': num('b08141E002'),
            'homes': num('b25044E001'), 'homes_nocar': num('b25044E003') + num('b25044E010'),
            'income': inc if inc > 0 else None, 'people': num('b01003E001'),
            'students': num('b14001E008') + num('b14001E009'),
        }
    return out

def trips():
    """Who rides besides commuters, per 500 m zone, as trips.bin (4 bytes a zone, in zones.json
    order): share of workers with no car (x255), share of households with no car (x255),
    non-work trip rate against the region (x40: people per worker, lower incomes and college
    students raise it) and how much a zone draws errands (x60: jobs in shops, food, schools,
    health care and leisure against the region's mix). ACS 2019-2023 5-year by tract; LODES 2022
    RAC and WAC by block."""
    zones = [tuple(z) for z in json.loads(Path('zones.json').read_text())]
    ids = {z: i for i, z in enumerate(zones)}
    base = 'https://lehd.ces.census.gov/data/lodes/LODES8/tx/'
    cell = {}
    for row in csv.DictReader(gzip.open(get(base + 'tx_xwalk.csv.gz'), 'rt')):
        x, y = xy(row['blklondd'], row['blklatdd'])
        if keep(x, y):
            c = (x // 500 * 500 + 250, y // 500 * 500 + 250)
            if c in ids: cell[row['tabblk2020']] = ids[c]
    tracts = acs_tracts()
    print('tracts', len(tracts), flush=True)
    region_income = sorted(t['income'] for t in tracts.values() if t['income'])
    mid = region_income[len(region_income) // 2]
    def rate(t):
        if not t['workers']: return 1.0
        per = min(6.0, t['people'] / t['workers'])
        inc = (mid / t['income']) ** 0.3 if t['income'] else 1.0
        stu = t['students'] / max(1.0, t['people'])
        return per * min(1.8, max(0.6, inc)) * (1 + 1.5 * stu)
    n = len(zones)
    w = [0.0] * n; zc = [0.0] * n; zh = [0.0] * n; hp = [0.0] * n
    with gzip.open(get(base + 'rac/tx_rac_S000_JT00_2022.csv.gz'), 'rt') as f:
        for row in csv.DictReader(f):
            z = cell.get(row['h_geocode'])
            t = tracts.get(row['h_geocode'][:11])
            if z is None or not t: continue
            k = float(row['C000'])
            w[z] += k
            zc[z] += k * (t['workers_nocar'] / t['workers'] if t['workers'] else 0)
            zh[z] += k * (t['homes_nocar'] / t['homes'] if t['homes'] else 0)
            hp[z] += k * rate(t)
    mean_hp = sum(hp) / max(1.0, sum(w))
    errands = ('CNS07', 'CNS15', 'CNS16', 'CNS17', 'CNS18')
    jobs = [0.0] * n; draw = [0.0] * n
    with gzip.open(get(base + 'wac/tx_wac_S000_JT00_2022.csv.gz'), 'rt') as f:
        for row in csv.DictReader(f):
            z = cell.get(row['w_geocode'])
            if z is None: continue
            jobs[z] += float(row['C000'])
            draw[z] += sum(float(row[c]) for c in errands)
    share = sum(draw) / max(1.0, sum(jobs))
    out = bytearray(4 * n)
    for i in range(n):
        if w[i]:
            out[4 * i] = min(255, round(255 * zc[i] / w[i]))
            out[4 * i + 1] = min(255, round(255 * zh[i] / w[i]))
            out[4 * i + 2] = min(255, round(40 * min(4, max(0.3, hp[i] / w[i] / mean_hp))))
        else:
            out[4 * i + 2] = 40
        d = (draw[i] / jobs[i] / share) ** 0.7 if jobs[i] else 1.0
        out[4 * i + 3] = min(255, round(60 * min(3, max(0.2, d))))
    Path('trips.bin').write_bytes(bytes(out))
    print('trips', n, 'zones; no-car workers', round(sum(zc) / sum(w), 4), 'homes', round(sum(zh) / sum(w), 4),
          'errand job share', round(share, 3), 'median income', mid, flush=True)

def limits():
    """Incorporated city and town limits (TIGER 2024 places of class C, active), for the City
    limits layer. Census-designated places are left out: they have no government. Rings are in
    10 m units of game metres, simplified to 25 m."""
    from shapely.ops import transform
    r = shapefile.Reader(str(get(TIGER + 'PLACE/tl_2024_48_place.zip', 'places.zip')), encodingErrors='replace')
    out = []
    for rec in r.iterShapeRecords():
        d = rec.record
        if not d.CLASSFP.startswith('C') or d.FUNCSTAT != 'A': continue
        g = transform(lambda lon, lat, z=None: ((lon + 97.743) * 96500, (30.267 - lat) * 110900), shape(rec.shape.__geo_interface__))
        if not AREA.intersects(g): continue
        g = g.simplify(25)
        rings = []
        for p in getattr(g, 'geoms', [g]):
            for ring in [p.exterior, *p.interiors]:
                c = [v for q in ring.coords for v in (round(q[0] / 10), round(q[1] / 10))]
                if len(c) >= 6: rings.append(c)
        if rings: out.append({'n': d.NAME, 'p': list(xy(d.INTPTLON, d.INTPTLAT)), 'r': rings})
    Path('limits.json').write_text(json.dumps(out, separators=(',', ':')))
    print('limits', len(out), 'places', sum(len(c) for o in out for c in o['r']) // 2, 'points', flush=True)

def terrain(box):
    """Ground height every 250 m over the map (AWS Terrain Tiles, Terrarium PNGs at zoom 11,
    about 66 m a pixel, mostly USGS 3DEP here), as gzipped little-endian int16 decimetres,
    rows north to south. Returns [x0, y0, cell, w, h] for region.mjs."""
    from PIL import Image
    Z, CELL = 11, 250
    l, t, r, b = box
    x0, y0 = l // CELL * CELL, t // CELL * CELL
    w, h = (r - x0) // CELL + 1, (b - y0) // CELL + 1
    lonlat = lambda x, y: (x / 96500 - 97.743, 30.267 - y / 110900)
    n = 2 ** Z
    def pix(lon, lat):
        s = math.sin(math.radians(lat))
        return (lon + 180) / 360 * n * 256, (0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * n * 256
    a, c = pix(*lonlat(l, t)), pix(*lonlat(r, b))
    tiles = [(tx, ty) for tx in range(int(a[0] // 256) - 1, int(c[0] // 256) + 2) for ty in range(int(a[1] // 256) - 1, int(c[1] // 256) + 2)]
    def fetch(k):
        tx, ty = k
        p = get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{tx}/{ty}.png', f'terrarium-{Z}-{tx}-{ty}.png')
        im = Image.open(p).convert('RGB')
        return k, im.load()
    with ThreadPoolExecutor(16) as pool:
        got = dict(pool.map(fetch, tiles))
    def height(px, py):
        tx, ty = int(px // 256), int(py // 256)
        im = got.get((tx, ty))
        if im is None: return 0
        R, G, B = im[int(px) % 256, int(py) % 256]
        return R * 256 + G + B / 256 - 32768
    out = bytearray()
    for j in range(h):
        for i in range(w):
            px, py = pix(*lonlat(x0 + i * CELL, y0 + j * CELL))
            # Mean of a 3 x 3 patch of pixels (about 200 m), so a cell is the ground, not a roof.
            v = sum(height(px + dx, py + dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1)) / 9
            out += struct.pack('<h', max(-32768, min(32767, round(v * 10))))
    with open('elevation.z.bin', 'wb') as raw, gzip.GzipFile(fileobj=raw, mode='wb', compresslevel=9, mtime=0) as f:
        f.write(bytes(out))
    vals = struct.unpack(f'<{w * h}h', bytes(out))
    print('terrain', w, 'x', h, 'cells', len(tiles), 'tiles', 'm', min(vals) / 10, max(vals) / 10, '->', Path('elevation.z.bin').stat().st_size, 'bytes', flush=True)
    return [x0, y0, CELL, w, h]

def pack():
    """Gzipped copies the browser loads (Pages does not compress .bin files); tests read the plain ones."""
    for name in ('commutes', 'streets'):
        data = Path(name + '.bin').read_bytes()
        with open(name + '.z.bin', 'wb') as raw, gzip.GzipFile(fileobj=raw, mode='wb', compresslevel=9, mtime=0) as f:
            f.write(data)
        print('packed', name, len(data), '->', Path(name + '.z.bin').stat().st_size, flush=True)

def airfields():
    """Paved, open runways of airfields in the new area (OurAirports, from FAA data), for review."""
    base = 'https://davidmegginson.github.io/ourairports-data/'
    ports = {row['ident']: row for row in csv.DictReader(io.TextIOWrapper(open(get(base + 'airports.csv', 'oa-airports.csv'), 'rb'), encoding='utf-8'))
             if row['iso_region'] == 'US-TX' and row['type'] in ('small_airport', 'medium_airport', 'large_airport')}
    found = defaultdict(list)
    for row in csv.DictReader(io.TextIOWrapper(open(get(base + 'runways.csv', 'oa-runways.csv'), 'rb'), encoding='utf-8')):
        p = ports.get(row['airport_ident'])
        if not p or row['closed'] == '1' or not row['le_latitude_deg'] or not row['he_latitude_deg']: continue
        if not any(s in row['surface'].upper() for s in ('ASP', 'CON', 'PEM', 'BIT', 'ASPH', 'CONC')): continue
        a = xy(row['le_longitude_deg'], row['le_latitude_deg']); b = xy(row['he_longitude_deg'], row['he_latitude_deg'])
        if not (keep(*a) and keep(*b)): continue
        found[p['ident'], p['local_code'] or p['gps_code'], p['name'], p['type']].append([row['le_ident'] + '/' + row['he_ident'], *a, *b, round(float(row['width_ft'] or 75) * .3048), row['length_ft']])
    for k, v in sorted(found.items()):
        print('airfield', json.dumps([*k, v]), flush=True)

def saved():
    p = Path('region.mjs')
    if not p.exists(): return {}
    t = p.read_text()
    return json.loads(t[t.index('{'):t.rindex('}') + 1])

if __name__ == '__main__':
    steps = sys.argv[1:] or ['towns', 'airfields', 'demand', 'geography', 'roads', 'footprints', 'valuation', 'rails', 'limits', 'terrain']
    rings, box = write_region()
    print('region bounds', box, 'rings', [len(r) // 2 for r in rings], 'area km2', round(AREA.area / 1e6), flush=True)
    old = saved()
    files, town = old.get('buildings', []), old.get('towns', [])
    def step(name, fn):
        if name not in steps: return None
        try: return fn()
        except Exception as e:
            import traceback; traceback.print_exc()
            print('STEP FAILED', name, e, flush=True)
            return None
    town = step('towns', towns) or town
    step('airfields', airfields)
    step('demand', demand)
    step('trips', trips)
    step('geography', geography)
    step('roads', roads)
    files = step('footprints', footprints) or files
    print('rate cells', step('valuation', valuation), flush=True)
    def rail():
        import rails
        rails.inside = keep
        rails.build()
    step('rails', rail)
    def aero():
        import rails, aeroways
        rails.inside = keep
        aeroways.build()
    step('aeroways', aero)
    step('limits', limits)
    ground = step('terrain', lambda: terrain(box)) or old.get('terrain')
    pack()
    counties = [f'{n} County' for m in METROS.values() for n in m.values()]
    out = {'counties': counties, 'bounds': box, 'towns': town, 'buildings': files, 'rings': rings}
    if ground: out['terrain'] = ground
    Path('region.mjs').write_text('// Generated by region.py: the 13 metro counties (OMB 2023), towns over 1,500 people (Census\n'
        '// 2024 estimates), and the extra footprint files. Game metres, x east and y south of downtown Austin.\n'
        'export const region = ' + json.dumps(out, separators=(',', ':')) + ';\n')
