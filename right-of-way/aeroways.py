"""Airport grounds, buildings and aprons from OpenStreetMap, for airports.mjs.

The map's building footprints (Microsoft) leave out most airport terminals,
hangars and aprons, so airport land looked empty and was being built on.
This writes aeroways.json:
  grounds:   [{code, ring: [x, y, ...]}]  aeroway=aerodrome outlines of the airports
             whose runways airports.mjs draws (no development may use them)
  buildings: [[x, y, ...]]  buildings and aeroway=terminal|hangar inside them
  aprons:    [[x, y, ...]]  aeroway=apron inside them
in game metres (prepare.xy). Run from right-of-way (CI: right-of-way-data.yml,
commit line "steps: aeroways"). Data (c) OpenStreetMap contributors, ODbL.
"""
import json, re, time, urllib.parse, urllib.request
from pathlib import Path
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import polygonize, unary_union

from prepare import xy
from rails import SERVERS, extent


def runways():
    """Runway ends by airport code, read from airports.mjs."""
    t = Path('airports.mjs').read_text()
    t = t[t.index('export const runways'):]
    t = t[:t.index('];')]
    out = {}
    for code, x1, y1, x2, y2 in re.findall(r'\["(\w+)", "[^"]+", (-?\d+), (-?\d+), (-?\d+), (-?\d+), \d+\]', t):
        out.setdefault(code, []).append(((int(x1), int(y1)), (int(x2), int(y2))))
    return out


def fetch(bbox):
    box = ','.join(f'{v:.4f}' for v in bbox)
    query = f"""[out:json][timeout:600];
(way["aeroway"="aerodrome"]({box});relation["aeroway"="aerodrome"]({box}););
out body geom;
(way["aeroway"="aerodrome"]({box});relation["aeroway"="aerodrome"]({box});)->.ad;
.ad map_to_area->.a;
(way["building"](area.a);way["aeroway"~"^(terminal|hangar|apron)$"](area.a););
out tags geom;"""
    for attempt in range(9):
        url = SERVERS[attempt % len(SERVERS)]
        try:
            req = urllib.request.Request(url, urllib.parse.urlencode({'data': query}).encode(), {'User-Agent': 'right-of-way-aeroways/1'})
            return json.loads(urllib.request.urlopen(req, timeout=660).read())
        except Exception as err:
            print('retry', url, err, flush=True)
            time.sleep(20)
    raise SystemExit('Overpass unavailable')


def ring(points):
    return [xy(p['lon'], p['lat']) for p in points]


def shape_of(e):
    """A polygon for a way or multipolygon relation, or None."""
    if e['type'] == 'way':
        pts = ring(e.get('geometry', []))
        if len(pts) < 4 or pts[0] != pts[-1]:
            return None
        poly = Polygon(pts)
    else:
        lines = [LineString(ring(m['geometry'])) for m in e.get('members', [])
                 if m.get('type') == 'way' and m.get('role', 'outer') in ('outer', '') and len(m.get('geometry', [])) > 1]
        polys = list(polygonize(unary_union(lines))) if lines else []
        if not polys:
            return None
        poly = unary_union(polys)
    poly = poly.buffer(0)
    return poly if not poly.is_empty else None


def flat(poly, tolerance):
    """Outer rings of a polygon as flat [x, y, ...] lists, simplified."""
    out = []
    for p in getattr(poly, 'geoms', [poly]):
        s = p.simplify(tolerance, preserve_topology=True)
        if s.is_empty:
            continue
        coords = [round(c) for xy_ in list(s.exterior.coords)[:-1] for c in xy_]
        if len(coords) >= 6:
            out.append(coords)
    return out


def build():
    ends = runways()
    data = fetch(extent())
    grounds, matched = [], []
    seen = set()
    for e in data['elements']:
        t = e.get('tags', {})
        if t.get('aeroway') != 'aerodrome' or (e['type'], e['id']) in seen:
            continue
        seen.add((e['type'], e['id']))
        poly = shape_of(e)
        if poly is None:
            print('aerodrome unreadable', e['type'], e['id'], t.get('name', ''), t.get('iata', ''), len(e.get('members', [])),
                  sorted({(m.get('type'), m.get('role')) for m in e.get('members', [])}), flush=True)
            continue
        ids = {t.get(k, '') for k in ('faa', 'ref', 'iata', 'local_ref')} | {t.get('icao', '')[1:] if t.get('icao', '').startswith('K') else ''}
        code = next((c for c in ends if c in ids), None)
        if code is None:
            code = next((c for c, rs in ends.items() if any(poly.contains(Point((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) for a, b in rs)), None)
        if code is None:
            if poly.area > 400 * 4046.86:
                print('aerodrome unmatched', e['type'], e['id'], t.get('name', ''), {k: t[k] for k in ('iata', 'icao', 'faa', 'ref') if k in t}, flush=True)
            continue
        for r in flat(poly, 10):
            grounds.append({'code': code, 'ring': r})
        matched.append(poly)
        print('aerodrome', code, t.get('name', ''), round(poly.area / 4046.86), 'acres', flush=True)
    land = unary_union(matched) if matched else None
    buildings, aprons = [], []
    for e in data['elements']:
        t = e.get('tags', {})
        if e['type'] != 'way' or t.get('aeroway') == 'aerodrome' or land is None:
            continue
        poly = shape_of(e)
        if poly is None or not land.intersects(poly.representative_point()):
            continue
        if t.get('aeroway') == 'apron':
            aprons += flat(poly, 3)
        elif 'building' in t or t.get('aeroway') in ('terminal', 'hangar'):
            buildings += flat(poly, 1.5)
    found = {g['code'] for g in grounds}
    print('aeroways grounds', len(grounds), 'airports', sorted(found), 'missing', sorted(set(ends) - found),
          'buildings', len(buildings), 'aprons', len(aprons), flush=True)
    Path('aeroways.json').write_text(json.dumps({'grounds': grounds, 'buildings': buildings, 'aprons': aprons}, separators=(',', ':')))


if __name__ == '__main__':
    build()
