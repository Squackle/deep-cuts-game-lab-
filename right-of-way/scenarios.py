"""Real-world start scenarios: CapMetro (Austin) and VIA (San Antonio) as they run today.

Reads each agency's public GTFS schedule (via the Mobility Database's hosted copy, falling
back to the agency's own link) and writes scenarios/<id>.json: one game line per route,
with its stops, the street path between them and how often it runs on a weekday.
Finances are not here: they come from budgets and annual reports (scenario.mjs).

Run from right-of-way with Python 3 (CI: .github/workflows/right-of-way-scenarios.yml).
No packages needed. Game metres as prepare.xy: x east, y south of downtown Austin.
"""
import csv, io, json, math, sys, urllib.request, zipfile
from collections import Counter, defaultdict
from datetime import date, timedelta
from pathlib import Path

CATALOG = 'https://files.mobilitydatabase.org/feeds_v2.csv'
AGENCIES = {
    # rapid: route numbers that run as MetroRapid or Primo (BRT in the game).
    'capmetro': {'mdb': 'mdb-150', 'match': ('capital metro', 'capmetro'), 'rapid': ('800', '801', '803', '837'),
                 'direct': 'https://data.texas.gov/download/r4v4-vz24/application/zip'},
    'via': {'mdb': 'tld-217', 'match': ('via metropolitan',), 'rapid': ('100', '102', '103'),
            'direct': 'https://www.viainfo.net/BusService/google_transit.zip'},
}
UA = {'User-Agent': 'right-of-way-scenarios/1.0'}
# Weekday service counted from 6 am to 7 pm.
DAY = (6 * 3600, 19 * 3600)
# Local buses keep a stop about every 1 km, a little over the walk a game bus stop serves (real stops
# are 250-400 m apart; with every one the forecast takes most of a second). Rapid and
# rail lines keep every stop.
THIN = 1000
# Routes with fewer weekday daytime trips than this (peak-only expresses, school
# trippers) are left out: the game runs every line all day.
LEAST = 6


def xy(lon, lat):
    return round((float(lon) + 97.743) * 96500), round((30.267 - float(lat)) * 110900)


def fetch(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


def feed_urls(a):
    urls = []
    try:
        rows = csv.DictReader(io.StringIO(fetch(CATALOG).decode('utf-8', 'replace')))
        for row in rows:
            if row.get('data_type') != 'gtfs' or row.get('status') in ('deprecated', 'inactive'):
                continue
            who = (row.get('provider') or '').lower()
            if row.get('id') == a['mdb'] or (any(m in who for m in a['match'])
                                              and row.get('location.subdivision_name', 'Texas') in ('Texas', '')):
                print('catalog:', row.get('id'), row.get('provider'), file=sys.stderr)
                urls += [row.get('urls.latest'), row.get('urls.direct_download')]
    except Exception as e:
        print('catalog failed:', e, file=sys.stderr)
    urls.append(a['direct'])
    return [u for u in dict.fromkeys(urls) if u]


def table(z, name):
    try:
        with z.open(name) as f:
            return list(csv.DictReader(io.TextIOWrapper(f, 'utf-8-sig')))
    except KeyError:
        return []


def secs(t):
    h, m, s = (int(v) for v in t.split(':'))
    return h * 3600 + m * 60 + s


def weekday(z):
    """A Wednesday the feed runs, and the services running on it."""
    cal, extra = table(z, 'calendar.txt'), table(z, 'calendar_dates.txt')
    d = lambda s: date(int(s[:4]), int(s[4:6]), int(s[6:]))
    spans = [(d(r['start_date']), d(r['end_date'])) for r in cal] or \
        [(d(r['date']), d(r['date'])) for r in extra]
    start = max(min(a for a, _ in spans), date.today())
    end = max(b for _, b in spans)
    best = (None, set())
    day = start
    while day <= end and day < start + timedelta(days=60):
        if day.weekday() == 2:
            on = {r['service_id'] for r in cal if r['wednesday'] == '1'
                  and d(r['start_date']) <= day <= d(r['end_date'])}
            key = day.strftime('%Y%m%d')
            for r in extra:
                if r['date'] == key:
                    (on.add if r['exception_type'] == '1' else on.discard)(r['service_id'])
            if len(on) > len(best[1]):
                best = (day, on)
        day += timedelta(days=1)
    return best


def simplify(pts, tol=12):
    """Douglas-Peucker on game metres."""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        (ax, ay), (bx, by) = pts[i], pts[j]
        L = math.hypot(bx - ax, by - ay) or 1
        far, k = 0, -1
        for n in range(i + 1, j):
            px, py = pts[n]
            dd = abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / L
            if dd > far:
                far, k = dd, n
        if far > tol:
            keep[k] = True
            stack += [(i, k), (k, j)]
    return [p for p, k in zip(pts, keep) if k]


def mode_of(r, rapid=()):
    t = r['route_type']
    name = (r.get('route_long_name', '') + ' ' + r.get('route_short_name', '')).lower()
    # MetroRail is coded as tram in CapMetro's feed; it runs as commuter rail.
    if t == '2' or 'metro rail' in name or 'red line' in name:
        return 3  # commuter rail: Regional
    if t in ('0', '1'):
        return 2
    if 'rapid' in name or 'primo' in name or r.get('route_short_name', '').strip() in rapid:
        return 1  # MetroRapid, Primo: BRT
    return 0


def build(agency):
    a = AGENCIES[agency]
    raw = None
    for u in feed_urls(a):
        try:
            raw = fetch(u)
            zipfile.ZipFile(io.BytesIO(raw)).namelist()
            print(agency, 'feed from', u, len(raw), 'bytes', file=sys.stderr)
            break
        except Exception as e:
            print(agency, 'failed', u, e, file=sys.stderr)
            raw = None
    if not raw:
        raise SystemExit(agency + ': no feed')
    z = zipfile.ZipFile(io.BytesIO(raw))
    info = (table(z, 'feed_info.txt') or [{}])[0]
    day, services = weekday(z)
    routes = {r['route_id']: r for r in table(z, 'routes.txt')}
    stops = {s['stop_id']: xy(s['stop_lon'], s['stop_lat']) for s in table(z, 'stops.txt')
             if s.get('stop_lat')}
    trips = {t['trip_id']: t for t in table(z, 'trips.txt') if t['service_id'] in services}
    times = defaultdict(list)
    with z.open('stop_times.txt') as f:
        for r in csv.DictReader(io.TextIOWrapper(f, 'utf-8-sig')):
            if r['trip_id'] in trips:
                times[r['trip_id']].append((int(r['stop_sequence']), r['stop_id'], r['departure_time'] or r['arrival_time']))
    shapes = defaultdict(list)
    for r in table(z, 'shapes.txt'):
        shapes[r['shape_id']].append((int(r['shape_pt_sequence']), xy(r['shape_pt_lon'], r['shape_pt_lat'])))
    for k in shapes:
        shapes[k] = [p for _, p in sorted(shapes[k])]
    by_route = defaultdict(list)
    for tid, t in trips.items():
        if times[tid]:
            times[tid].sort()
            by_route[t['route_id']].append(t)
    lines = []
    for rid, ts in by_route.items():
        r = routes.get(rid)
        if not r or r['route_type'] not in ('0', '1', '2', '3'):
            continue
        dirs = Counter(t.get('direction_id') or '0' for t in ts)
        main = dirs.most_common(1)[0][0]
        ours = [t for t in ts if (t.get('direction_id') or '0') == main]
        # The busiest pattern in that direction, and its longest trip.
        pattern = Counter(tuple(s for _, s, _ in times[t['trip_id']]) for t in ours).most_common(1)[0][0]
        rep = max((t for t in ours if tuple(s for _, s, _ in times[t['trip_id']]) == pattern),
                  key=lambda t: len(shapes.get(t.get('shape_id'), [])))
        starts = [secs(times[t['trip_id']][0][2]) for t in ours if times[t['trip_id']][0][2]]
        n = sum(DAY[0] <= s < DAY[1] for s in starts)
        if n < LEAST:
            continue
        every = round((DAY[1] - DAY[0]) / 60 / n, 1)
        st = [stops[s] for s in pattern if s in stops]
        mode = mode_of(r, a.get('rapid', ()))
        line = shapes.get(rep.get('shape_id')) or st
        # Each stop's place along the shape, in order.
        at, j = [], 0
        for p in st:
            best, bi = 1e18, j
            for k in range(j, min(len(line), j + 400)):
                dd = (line[k][0] - p[0]) ** 2 + (line[k][1] - p[1]) ** 2
                if dd < best:
                    best, bi = dd, k
            at.append(bi)
            j = bi
        keep = [0]
        run = 0
        for i in range(1, len(st)):
            run += math.dist(st[i - 1], st[i])
            if mode > 0 or run >= THIN or i == len(st) - 1:
                keep.append(i)
                run = 0
        pts, legs = [], []
        for a_, b_ in zip(keep, keep[1:]):
            seg = [st[a_]] + line[at[a_] + 1:at[b_]] + [st[b_]]
            legs.append([list(p) for p in simplify(seg)])
        pts = [list(st[i]) for i in keep]
        if len(pts) < 2:
            continue
        short = (r.get('route_short_name') or '').strip()
        lines.append({
            'route': short or rid,
            'name': (r.get('route_long_name') or '').strip(),
            'mode': mode,
            'every': every,
            'trips': n,
            'points': pts,
            'legs': legs,
        })
    lines.sort(key=lambda l: (l['mode'] == 0, l['every'], l['route']))
    out = {
        'agency': agency,
        'service_day': day.isoformat() if day else None,
        'feed_version': info.get('feed_version', ''),
        'feed_start': info.get('feed_start_date', ''),
        'lines': lines,
    }
    Path('scenarios').mkdir(exist_ok=True)
    Path('scenarios', agency + '.json').write_text(json.dumps(out, separators=(',', ':')))
    print(agency, len(lines), 'routes on', day, file=sys.stderr)


if __name__ == '__main__':
    for agency in sys.argv[1:] or AGENCIES:
        build(agency)
