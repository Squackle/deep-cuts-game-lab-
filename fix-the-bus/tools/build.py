"""Builds Fix the Bus city maps: real streets, homes and jobs for one downtown each.

    python build.py [city-id ...]          every city in cities.json when none given
    python build.py --check                only re-check the files already in data/

Writes fix-the-bus/data/<id>.json and data/index.json (format in data/README.md).
Sources, fetched here and never by the game:
  streets  OpenStreetMap via Overpass (ODbL, (c) OpenStreetMap contributors)
  homes    US Census Bureau LODES 8 RAC, JT01 primary jobs by home block (workers who live there)
  jobs     US Census Bureau LODES 8 WAC, JT01 primary jobs by work block
  blocks   LODES 8 geography crosswalk (2020 block internal points)
Run by .github/workflows/fix-the-bus-data.yml: this sandbox can't reach those servers.
The pure steps (graph(), thin(), cells(), pack()) are unit tested in test_build.py.
"""
import csv, gzip, hashlib, heapq, json, math, os, socket, sys, time, urllib.parse, urllib.request
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.normpath(os.path.join(HERE, '..', 'data'))
CACHE = os.environ.get('FTB_CACHE', '/tmp/fix-the-bus-cache')
LODES = 'https://lehd.ces.census.gov/data/lodes/LODES8/'
ENDPOINTS = ['https://overpass-api.de/api/interpreter',
             'https://overpass.private.coffee/api/interpreter',
             'https://maps.mail.ru/osm/tools/overpass/api/interpreter']

_getaddrinfo = socket.getaddrinfo
socket.getaddrinfo = lambda *a, **k: [r for r in _getaddrinfo(*a, **k) if r[0] == socket.AF_INET] or _getaddrinfo(*a, **k)

HALF_KM = 6          # default window: 12 x 12 km around downtown
CELL_M = 400         # homes/jobs grid
BUDGET = 300_000     # gzipped bytes a map may take
MAX_WALK = 800       # cells farther than this from any kept street (across a river, no bridge) are left out
KIND = {'trunk': 'arterial', 'trunk_link': 'arterial', 'primary': 'arterial', 'primary_link': 'arterial',
        'secondary': 'arterial', 'secondary_link': 'arterial', 'tertiary': 'collector', 'tertiary_link': 'collector',
        'residential': 'local', 'unclassified': 'local', 'living_street': 'local'}
RANK = {'arterial': 0, 'collector': 1, 'local': 2}
# Each level trades local detail for size; the first that fits the budget is kept.
LEVELS = [dict(tol=6, spur=120), dict(tol=10, spur=250), dict(tol=14, spur=None), dict(tol=14, spur=None, tree=True)]
CREDIT = 'Streets (c) OpenStreetMap contributors, ODbL. Homes and jobs: US Census Bureau LODES 8.'


# ---------- geometry ----------

class Frame:
    """Metres east (x) and north (y) of a centre point."""
    def __init__(self, lon0, lat0):
        self.lon0, self.lat0 = lon0, lat0
        self.kx = 111320 * math.cos(math.radians(lat0)); self.ky = 110900

    def xy(self, lon, lat): return ((lon - self.lon0) * self.kx, (lat - self.lat0) * self.ky)
    def ll(self, x, y): return (self.lon0 + x / self.kx, self.lat0 + y / self.ky)

    def bbox(self, half_m):
        w, s = self.ll(-half_m, -half_m); e, n = self.ll(half_m, half_m)
        return [w, s, e, n]


def dp(points, tol):
    """Douglas-Peucker on [(x, y)], keeping the ends. Returns the indices kept."""
    keep = {0, len(points) - 1}
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2: continue
        (ax, ay), (bx, by) = points[a], points[b]
        dx, dy = bx - ax, by - ay; L = dx * dx + dy * dy
        best, at = -1, None
        for i in range(a + 1, b):
            px, py = points[i]
            if L == 0: d = math.hypot(px - ax, py - ay)
            else:
                t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / L))
                d = math.hypot(px - ax - t * dx, py - ay - t * dy)
            if d > best: best, at = d, i
        if best > tol: keep.add(at); stack += [(a, at), (at, b)]
    return sorted(keep)


# ---------- streets ----------

def graph(ways, frame, half_m, tol=6):
    """OSM ways ({tags, nodes, geometry}) -> nodes {id: (x, y)}, edges {(a, b): (metres, kind)}.
    Keeps only the stretches inside the window, contracts each street between junctions and
    simplifies it (tol metres), keeping the bends as nodes so streets keep their shape."""
    pos = {}; adj = defaultdict(dict)   # osm id -> {osm id: kind}
    inside = lambda p: abs(p[0]) <= half_m and abs(p[1]) <= half_m
    for w in ways:
        kind = KIND.get(w.get('tags', {}).get('highway'))
        if not kind or w['tags'].get('area') == 'yes' or w['tags'].get('access') in ('private', 'no'): continue
        ids, geo = w.get('nodes') or [], w.get('geometry') or []
        if len(ids) != len(geo): continue
        for i, g in zip(ids, geo):
            if g: pos[i] = frame.xy(g['lon'], g['lat'])
        for a, b in zip(ids, ids[1:]):
            if a == b or a not in pos or b not in pos or not (inside(pos[a]) and inside(pos[b])): continue
            old = adj[a].get(b)
            if old is None or RANK[kind] < RANK[old]: adj[a][b] = adj[b][a] = kind
    junction = {n for n, nb in adj.items() if len(nb) != 2 or len(set(nb.values())) > 1}
    nodes = {}; edges = {}
    def node(i):
        nodes.setdefault(i, pos[i]); return i
    def add(a, b, m, kind):
        if a == b: return
        k = (a, b) if a < b else (b, a)
        if k not in edges or m < edges[k][0]: edges[k] = (m, kind)
    done = set()
    def walk(start, nxt):
        chain = [start, nxt]; kind = adj[start][nxt]
        while chain[-1] not in junction and chain[-1] != start:
            here, back = chain[-1], chain[-2]
            ahead = [n for n in adj[here] if n != back]
            if not ahead: break
            chain.append(ahead[0])
        for a, b in zip(chain, chain[1:]): done.add((a, b)); done.add((b, a))
        pts = [pos[i] for i in chain]
        if chain[0] == chain[-1]:   # a loop: keep its far point so it stays a loop
            far = max(range(len(chain)), key=lambda i: math.dist(pts[0], pts[i]))
            kept = dp(pts[:far + 1], tol) + [far + j for j in dp(pts[far:], tol)[1:]]
        else: kept = dp(pts, tol)
        for i, j in zip(kept, kept[1:]):
            m = sum(math.dist(pts[k], pts[k + 1]) for k in range(i, j))
            add(node(chain[i]), node(chain[j]), m, kind)
    for a in sorted(adj, key=lambda n: n not in junction):
        for b in list(adj[a]):
            if (a, b) not in done: walk(a, b)
    return nodes, edges


def neighbours(edges):
    nb = defaultdict(dict)
    for (a, b), (m, k) in edges.items(): nb[a][b] = nb[b][a] = (m, k)
    return nb


def largest(nodes, edges):
    nb = neighbours(edges); seen = set(); best = set()
    for s in nodes:
        if s in seen or s not in nb: continue
        comp = {s}; todo = [s]
        while todo:
            for n in nb[todo.pop()]:
                if n not in comp: comp.add(n); todo.append(n)
        seen |= comp
        if len(comp) > len(best): best = comp
    return {n: p for n, p in nodes.items() if n in best}, {k: v for k, v in edges.items() if k[0] in best}


def prune_spurs(nodes, edges, limit):
    """Drops dead-end local streets (culs-de-sac, driveways) shorter than limit metres
    (None: any length), again until none are left."""
    while True:
        nb = neighbours(edges); cut = set()
        for end in [n for n in nb if len(nb[n]) == 1]:
            path = [end]; total = 0; ok = True
            while True:
                here = path[-1]
                if len(path) > 1 and len(nb[here]) != 2: break
                ahead = [n for n in nb[here] if len(path) < 2 or n != path[-2]]
                if not ahead: break
                m, k = nb[here][ahead[0]]
                if k != 'local': ok = False; break
                total += m; path.append(ahead[0])
                if limit is not None and total >= limit: ok = False; break
            if ok and len(path) > 1 and len(nb[path[-1]]) > 2:
                for a, b in zip(path, path[1:]): cut.add((a, b) if a < b else (b, a))
        if not cut: break
        for k in cut: edges.pop(k, None)
    used = {n for k in edges for n in k}
    return {n: p for n, p in nodes.items() if n in used}, edges


def dijkstra(nb, sources):
    dist = {s: 0 for s in sources}; prev = {}
    heap = [(0, s) for s in sources]
    while heap:
        d, n = heapq.heappop(heap)
        if d > dist[n]: continue
        for o, (m, _) in nb[n].items():
            if d + m < dist.get(o, 1e18): dist[o] = d + m; prev[o] = n; heapq.heappush(heap, (d + m, o))
    return dist, prev


def thin(nodes, edges, targets):
    """Keeps every arterial and collector, and only the local streets on the shortest walk
    from each target node (a home or job cell) to the nearest bigger street."""
    nb = neighbours(edges)
    big = {n for (a, b), (m, k) in edges.items() if k != 'local' for n in (a, b)}
    if not big: return nodes, edges
    keep = {k for k, (m, kind) in edges.items() if kind != 'local'}
    dist, prev = dijkstra(nb, big)
    for t in targets:
        while t in prev:
            p = prev[t]; keep.add((t, p) if t < p else (p, t)); t = p
    kept = {k: edges[k] for k in keep}
    # Join any islands the thinning left back to the main network the short way.
    while True:
        part_nodes, part = largest(nodes, kept)
        main = set(part_nodes)
        rest = {n for k in kept for n in k} - main
        if not rest: break
        d, pv = dijkstra(nb, main)
        n = min(rest, key=lambda n: d.get(n, 1e18))
        if n not in pv: kept = part; break
        while n in pv:
            p = pv[n]; kept[(n, p) if n < p else (p, n)] = edges[(n, p) if n < p else (p, n)]; n = p
    used = {n for k in kept for n in k}
    return {n: p for n, p in nodes.items() if n in used}, kept


# ---------- homes and jobs ----------

def cells(blocks, frame, half_m, size=CELL_M):
    """blocks [(lon, lat, homes, jobs)] -> grid cells [(x, y, homes, jobs)] inside the window.
    A cell sits at the home/job-weighted middle of its blocks, so a cell half in a lake
    sits on the dry half."""
    acc = defaultdict(lambda: [0, 0, 0.0, 0.0, 0])
    for lon, lat, h, j in blocks:
        x, y = frame.xy(lon, lat)
        if abs(x) > half_m or abs(y) > half_m or h + j <= 0: continue
        c = acc[int((x + half_m) // size), int((y + half_m) // size)]
        w = h + j
        c[0] += h; c[1] += j; c[2] += x * w; c[3] += y * w; c[4] += w
    return [(c[2] / c[4], c[3] / c[4], c[0], c[1]) for _, c in sorted(acc.items())]


def downtown(blocks, frame, reach=2500):
    """Moves the centre to the busiest square kilometre of jobs within reach metres."""
    grid = defaultdict(int)
    for lon, lat, h, j in blocks:
        x, y = frame.xy(lon, lat)
        if abs(x) < reach + 1000 and abs(y) < reach + 1000: grid[int(x // 250), int(y // 250)] += j
    best, at = -1, (0, 0)
    for i in range(-reach // 250, reach // 250 + 1):
        for k in range(-reach // 250, reach // 250 + 1):
            if math.hypot(i * 250, k * 250) > reach: continue
            s = sum(grid.get((i + a, k + b), 0) for a in range(-2, 2) for b in range(-2, 2))
            if s > best: best, at = s, (i * 250, k * 250)
    return frame.ll(*at)


def onto_land(blocks, lon, lat, half_m, keep=2000):
    """Slides the window toward where people live and work, so a downtown on a coast
    (San Francisco, Chicago) doesn't leave half the map in the water. Downtown stays at
    least keep metres inside the window."""
    home = Frame(lon, lat); cx = cy = 0.0
    for _ in range(4):
        sx = sy = sw = 0.0
        for blon, blat, h, j in blocks:
            x, y = home.xy(blon, blat)
            if abs(x - cx) <= half_m and abs(y - cy) <= half_m: sx += x * (h + j); sy += y * (h + j); sw += h + j
        if not sw: break
        lim = half_m - keep
        cx = max(-lim, min(lim, sx / sw)); cy = max(-lim, min(lim, sy / sw))
    return home.ll(cx, cy)


# ---------- output ----------

def pack(city, frame, half_m, nodes, edges, cellrows, extra=None):
    """Numbers nodes west to east in 250 m strips (so gzip sees runs of close numbers)
    and writes the agreed shape (data/README.md)."""
    order = sorted(nodes, key=lambda n: (round(nodes[n][1] // 250), nodes[n][0]))
    ids = {n: i for i, n in enumerate(order)}
    r5 = lambda v: round(v, 5)
    out_nodes = [[ids[n], *map(r5, frame.ll(*nodes[n]))] for n in order]
    out_edges = sorted([min(ids[a], ids[b]), max(ids[a], ids[b]), max(1, round(m)), k] for (a, b), (m, k) in edges.items())
    # Each cell also names its nearest street node ("node"), for the engine's walk.
    bucket = defaultdict(list)
    for n in order: bucket[int(nodes[n][0] // 200), int(nodes[n][1] // 200)].append(n)
    def nearest(x, y):
        r = 0
        while True:
            near = [n for i in range(-r, r + 1) for j in range(-r, r + 1)
                    for n in bucket.get((int(x // 200) + i, int(y // 200) + j), [])]
            if near and r >= 1: return min(near, key=lambda n: math.dist(nodes[n], (x, y)))
            r += 1
            if r > 200: return order[0]
    out_cells = []
    for x, y, h, j in cellrows:
        n = nearest(x, y)
        if math.dist(nodes[n], (x, y)) > MAX_WALK: continue
        lon, lat = frame.ll(x, y)
        out_cells.append({'id': len(out_cells), 'lon': r5(lon), 'lat': r5(lat), 'homes': int(h), 'jobs': int(j),
                          'node': ids[n], 'walk': round(math.dist(nodes[n], (x, y)))})
    doc = {'v': 1, 'city': city['city'], 'state': city['state'], 'bbox': [r5(v) for v in frame.bbox(half_m)],
           'center': [r5(frame.lon0), r5(frame.lat0)], 'cell': CELL_M,
           'nodes': out_nodes, 'edges': out_edges, 'cells': out_cells}
    doc.update(extra or {})
    doc['credit'] = CREDIT
    return doc


def dumps(doc):
    return json.dumps(doc, separators=(',', ':'), ensure_ascii=False)


def gz(text): return len(gzip.compress(text.encode(), 9, mtime=0))


def fit(city, frame, half_m, ways, blocks):
    """Builds the map at the first level (and window) that fits the budget."""
    rows = cells(blocks, frame, half_m)
    for level in LEVELS:
        nodes, edges = graph(ways, frame, half_m, level['tol'])
        nodes, edges = largest(nodes, edges)
        nodes, edges = prune_spurs(nodes, edges, level['spur'])
        if level.get('tree'):
            doc0 = pack(city, frame, half_m, nodes, edges, rows)
            order = sorted(nodes, key=lambda n: (round(nodes[n][1] // 250), nodes[n][0]))
            nodes, edges = thin(nodes, edges, {order[c['node']] for c in doc0['cells']})
        nodes, edges = largest(nodes, edges)
        doc = pack(city, frame, half_m, nodes, edges, rows, {'detail': LEVELS.index(level)})
        size = gz(dumps(doc))
        print(f"  level {LEVELS.index(level)}: {len(nodes)} nodes {len(edges)} edges {size} B gz", flush=True)
        if size <= BUDGET: return doc, size
    return None, size


# ---------- fetching (CI only) ----------

def get(url, name):
    os.makedirs(CACHE, exist_ok=True)
    p = os.path.join(CACHE, name)
    if os.path.exists(p) and os.path.getsize(p): return p
    last = None
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'deep-cuts-game-lab fix-the-bus map build'})
            with urllib.request.urlopen(req, timeout=600) as r, open(p + '.part', 'wb') as f:
                while True:
                    b = r.read(1 << 20)
                    if not b: break
                    f.write(b)
            os.replace(p + '.part', p); return p
        except urllib.error.HTTPError as e:
            if e.code == 404: raise FileNotFoundError(url)
            last = e
        except Exception as e: last = e
        print('retry', url, last, flush=True); time.sleep(10 * (attempt + 1))
    raise RuntimeError(f'{url}: {last}')


def lodes(st, kind, year=None):
    """LODES 2022, or the newest year a state has (Michigan stops at 2021). Homes use the
    jobs file's year: a state's 2022 homes file without its 2022 jobs data counts only the
    people who work in other states."""
    for y in ([year] if year else (2022, 2021, 2020)):
        try: return get(LODES + f'{st}/{kind}/{st}_{kind}_S000_JT01_{y}.csv.gz', f'{st}_{kind}_{y}.csv.gz'), y
        except FileNotFoundError: print('no LODES', st, kind, y, flush=True)
    raise SystemExit(f'no LODES {kind} for {st}')


def blocks_near(states, lon0, lat0, reach_m):
    """[(lon, lat, homes, jobs)] for census blocks within reach of a point, and the years used."""
    frame = Frame(lon0, lat0); where = {}; years = {}
    for st in states:
        with gzip.open(get(LODES + f'{st}/{st}_xwalk.csv.gz', f'{st}_xwalk.csv.gz'), 'rt') as f:
            for row in csv.DictReader(f):
                lon, lat = float(row['blklondd']), float(row['blklatdd'])
                x, y = frame.xy(lon, lat)
                if abs(x) <= reach_m and abs(y) <= reach_m: where[row['tabblk2020']] = (lon, lat)
    homes = defaultdict(int); jobs = defaultdict(int)
    for st in states:
        for kind, into, col in (('wac', jobs, 'w_geocode'), ('rac', homes, 'h_geocode')):
            path, year = lodes(st, kind, years.get(st)); years[st] = year
            with gzip.open(path, 'rt') as f:
                for row in csv.DictReader(f):
                    if row[col] in where: into[row[col]] += int(row['C000'])
    return [(*where[b], homes.get(b, 0), jobs.get(b, 0)) for b in where if homes.get(b) or jobs.get(b)], years


QUERY = """[out:json][timeout:300];
way["highway"~"^(trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|residential|unclassified|living_street)$"]({s},{w},{n},{e});
out geom;"""


def streets(bbox):
    w, s, e, n = bbox
    key = hashlib.sha1(json.dumps([round(v, 4) for v in bbox]).encode()).hexdigest()[:12]
    p = os.path.join(CACHE, f'osm-{key}.json.gz')
    if os.path.exists(p):
        with gzip.open(p, 'rt') as f: return json.load(f)
    data = urllib.parse.urlencode({'data': QUERY.format(s=s, w=w, n=n, e=e)}).encode()
    last = None
    for attempt in range(12):
        url = ENDPOINTS[attempt % len(ENDPOINTS)]
        try:
            req = urllib.request.Request(url, data=data, headers={'User-Agent': 'deep-cuts-game-lab fix-the-bus map build'})
            with urllib.request.urlopen(req, timeout=400) as r: body = json.loads(r.read())
            ways = [x for x in body.get('elements', []) if x.get('type') == 'way']
            if len(ways) < 500: raise ValueError(f'only {len(ways)} ways')
            os.makedirs(CACHE, exist_ok=True)
            with gzip.open(p, 'wt') as f: json.dump(ways, f)
            print('  streets', len(ways), 'ways from', url, flush=True)
            return ways
        except Exception as e:
            last = e; print('  overpass failed', url, e, flush=True); time.sleep(45)
    raise RuntimeError(f'Overpass unavailable: {last}')


def build(city):
    half = city.get('half', HALF_KM) * 1000
    lon, lat = city['center']
    blocks, years = blocks_near(city['lodes'], lon, lat, half + 9000)
    lon, lat = downtown(blocks, Frame(lon, lat))
    dlon, dlat = lon, lat
    lon, lat = onto_land(blocks, lon, lat, half)
    for h in (half, half - 1000, half - 2000):
        frame = Frame(lon, lat)
        ways = streets(frame.bbox(half))     # fetched once at full size, cut down if needed
        doc, size = fit(city, frame, h, ways, blocks)
        if doc:
            doc['lodes'] = sorted(set(years.values()))
            doc['downtown'] = [round(dlon, 5), round(dlat, 5)]
            return doc
    raise RuntimeError(f"{city['id']}: no level fits {BUDGET} bytes")


def write_index():
    cities = json.load(open(os.path.join(HERE, 'cities.json')))
    rows = []
    for c in cities:
        p = os.path.join(DATA, c['id'] + '.json')
        if not os.path.exists(p): continue
        text = open(p, encoding='utf-8').read(); doc = json.loads(text)
        rows.append({'id': c['id'], 'city': c['city'], 'state': c['state'], 'file': c['id'] + '.json',
                     'bytes': len(text.encode()), 'gz': gz(text),
                     'homes': sum(x['homes'] for x in doc['cells']), 'jobs': sum(x['jobs'] for x in doc['cells'])})
    with open(os.path.join(DATA, 'index.json'), 'w', encoding='utf-8') as f:
        f.write('[\n' + ',\n'.join(json.dumps(r, separators=(',', ':')) for r in rows) + '\n]\n')
    print('index', len(rows), 'cities', flush=True)


def main(args):
    cities = json.load(open(os.path.join(HERE, 'cities.json')))
    if args != ['--check']:
        want = [c for c in cities if not args or c['id'] in args]
        failed = []
        for c in want:
            print(c['id'], flush=True)
            try:
                doc = build(c)
                with open(os.path.join(DATA, c['id'] + '.json'), 'w', encoding='utf-8') as f: f.write(dumps(doc) + '\n')
            except Exception as e:
                failed.append(c['id']); print('FAILED', c['id'], e, flush=True)
            time.sleep(3)
        if failed: print('FAILED cities:', ' '.join(failed), flush=True)
    write_index()


if __name__ == '__main__':
    main(sys.argv[1:])
