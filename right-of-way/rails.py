"""Build rails.json, the real rail lines layer, from OpenStreetMap.

Active track is freight or passenger. Abandoned, disused and razed railways
(railway=abandoned|disused|razed|dismantled, or the abandoned:/disused:/razed:
lifecycle prefixes) are kept as "old" corridors, such as the MoKan line between
Austin and Georgetown, where building rail again is cheaper (corridors.mjs).

Run from right-of-way with shapely: python3 rails.py
The map extent follows prepare.inside; region.py's rails step reruns it for the
13 metro counties (it sets rails.inside to region.keep).
Data (c) OpenStreetMap contributors, ODbL 1.0: https://www.openstreetmap.org/copyright
"""
import json, sys, time, urllib.parse, urllib.request
from pathlib import Path
from collections import defaultdict
from shapely.geometry import LineString, box
from shapely.strtree import STRtree

from prepare import xy, inside

SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter']


def lonlat(x, y):
    return x / 96500 - 97.743, 30.267 - y / 110900


def extent():
    """Bounding box (south, west, north, east) of the playable map plus 3 km."""
    cells = [(x, y) for x in range(-200000, 160001, 2000) for y in range(-120000, 260001, 2000) if inside(x, y)]
    xs, ys = [c[0] for c in cells], [c[1] for c in cells]
    w, n = lonlat(min(xs) - 3000, min(ys) - 3000)
    e, s = lonlat(max(xs) + 3000, max(ys) + 3000)
    return s, w, n, e


def fetch(bbox):
    box = ','.join(f'{v:.4f}' for v in bbox)
    query = f"""[out:json][timeout:300];
(way["railway"~"^(rail|light_rail|narrow_gauge|preserved)$"]({box});
 way["railway"~"^(abandoned|disused|razed|dismantled)$"]({box});
 way["abandoned:railway"]({box});
 way["disused:railway"]({box});
 way["razed:railway"]({box});
 way["dismantled:railway"]({box}););
out tags geom;
relation["route"~"^(train|light_rail|tram)$"]({box});
out body;"""
    cache = Path('/tmp/rails-osm.json')
    if cache.exists():
        return json.loads(cache.read_text())
    for attempt in range(9):
        url = SERVERS[attempt % len(SERVERS)]
        try:
            req = urllib.request.Request(url, urllib.parse.urlencode({'data': query}).encode(), {'User-Agent': 'right-of-way-rails/1'})
            raw = urllib.request.urlopen(req, timeout=360).read()
            cache.write_bytes(raw)
            return json.loads(raw)
        except Exception as err:
            print('retry', url, err, flush=True)
            time.sleep(20)
    raise SystemExit('Overpass unavailable')


OLD = {'abandoned', 'disused', 'razed', 'dismantled'}
# A box around the MoKan corridor (old Missouri-Kansas-Texas line) from north
# Austin through Pflugerville and Round Rock to Georgetown, checked in the log.
MOKAN = (-97.72, 30.31, -97.58, 30.66)


def old(t):
    """True for a railway that no longer runs: abandoned, disused or razed."""
    return t.get('railway') in OLD or any(f'{k}:railway' in t for k in OLD)


def kept_lines(lines, against=()):
    """Longest first, drop lines mostly within 25 m of one already kept (double
    track is mapped as parallel ways) or of any line in against. The part of a
    line clear of against is what stays."""
    lines = sorted(lines, key=lambda v: -v[1].length)
    others = list(against)
    tree = STRtree([v[1] for v in lines]) if lines else None
    block = STRtree(others) if others else None
    kept, chosen = [], set()
    for i, (kind, line) in enumerate(lines):
        near = [lines[j][1] for j in tree.query(line, predicate='dwithin', distance=25) if j in chosen]
        if block is not None:
            near += [others[j] for j in block.query(line, predicate='dwithin', distance=25)]
        rest = line
        if near:
            for k in near:
                rest = rest.difference(k.buffer(25))
            if rest.length < 0.15 * line.length:
                continue
        chosen.add(i)
        if block is None:
            kept.append((kind, line))
        else:
            parts = getattr(rest, 'geoms', [rest])
            kept += [(kind, g) for g in parts if g.geom_type == 'LineString' and g.length > 150]
    return kept


def build():
    data = fetch(extent())
    passenger = {m['ref'] for r in data['elements'] if r['type'] == 'relation' for m in r.get('members', []) if m['type'] == 'way'}
    lines, names = [], []
    for w in data['elements']:
        t = w.get('tags', {})
        if w['type'] != 'way' or 'service' in t:  # yards, sidings, spurs and crossovers
            continue
        pts = [xy(p['lon'], p['lat']) for p in w.get('geometry', [])]
        if len(pts) < 2 or not any(inside(*p) for p in pts):
            continue
        if old(t):
            lines.append(('old', LineString(pts)))
            names.append(('old', LineString(pts), t.get('name') or t.get('old_name') or t.get('operator') or ''))
            continue
        kind = 'passenger' if (w['id'] in passenger or t.get('railway') == 'light_rail' or t.get('usage') == 'tourism' or t.get('passenger') not in (None, 'no')) else 'freight'
        lines.append((kind, LineString(pts)))
    # Double track is mapped as parallel ways; keep one line per corridor.
    # Old corridors beside running track (a disused second track) are dropped.
    active = kept_lines([v for v in lines if v[0] != 'old'])
    kept = active + kept_lines([v for v in lines if v[0] == 'old'], [v[1] for v in active])
    out = defaultdict(lambda: defaultdict(list))
    total = defaultdict(float)
    for kind, line in kept:
        path = line.simplify(6, preserve_topology=False)
        coords = [round(c) for p in path.coords for c in p]
        if len(coords) < 4:
            continue
        x, y = coords[:2]
        out[kind][f'{x // 4000},{y // 4000}'].append(coords)
        total[kind] += line.length
    w, s_, e, n = MOKAN
    (x0, y0), (x1, y1) = xy(w, n), xy(e, s_)
    area = box(x0, y0, x1, y1)
    kept_old = [line for kind, line in kept if kind == 'old']
    near = [(line.intersection(area).length, '') for line in kept_old if line.intersects(area)]
    near += [(0, name) for kind, line, name in names if kind == 'old' and line.intersects(area)]
    print('old km near MoKan', round(sum(v for v, _ in near) / 1000, 1), sorted({k for _, k in near if k}), flush=True)
    Path('rails.json').write_text(json.dumps(out, separators=(',', ':')))
    print({k: round(v / 1000) for k, v in total.items()}, 'km', Path('rails.json').stat().st_size, 'bytes')


if __name__ == '__main__':
    build()
