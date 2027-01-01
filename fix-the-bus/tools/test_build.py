"""Unit tests for the pure steps of build.py: python -m unittest test_build (from tools/)."""
import json, math, unittest
import build

F = build.Frame(-97.74, 30.27)


def way(kind, pts, first):
    """An OSM-like way through metric points, node ids counting up from first."""
    return {'type': 'way', 'tags': {'highway': kind}, 'nodes': list(range(first, first + len(pts))),
            'geometry': [dict(zip(('lon', 'lat'), F.ll(x, y))) for x, y in pts]}


def line(x0, y0, x1, y1, step=50):
    n = max(1, round(math.dist((x0, y0), (x1, y1)) / step))
    return [(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n) for i in range(n + 1)]


def town():
    """An arterial along y=0, a collector along x=0, locals every 200 m, a 60 m cul-de-sac,
    a dead end running 200 m past the last street and a far island."""
    ways = []; nid = [1000]
    def add(kind, pts, share=None):
        w = way(kind, pts, nid[0]); nid[0] += len(pts) + 10
        ways.append(w); return w
    art = add('primary', line(-1000, 0, 1000, 0))
    col = add('tertiary', line(0, -1000, 0, 1000))
    # Share junction ids where streets cross: rewrite ids at equal points.
    locs = [add('residential', line(x, -600, x, 600)) for x in (-800, -600, -400, -200, 200, 400, 600, 800)]
    add('residential', line(-800, 600, 800, 600)); add('residential', line(-800, -600, 800, -600))
    add('residential', line(200, 300, 260, 300, 20))       # cul-de-sac, 60 m
    add('residential', line(-400, 100, -400, 100))          # degenerate
    add('residential', line(-600, -300, -1000, -300))       # 400 m dead end
    add('residential', line(900, 900, 990, 990))            # island
    add('service', line(-100, 100, 100, 100))               # not a bus or walk street here
    # Give equal points the same node id, as OSM does at junctions.
    seen = {}
    for w in ways:
        for i, g in enumerate(w['geometry']):
            k = (round(g['lon'], 7), round(g['lat'], 7))
            if k in seen: w['nodes'][i] = seen[k]
            else: seen[k] = w['nodes'][i]
    return ways


class Build(unittest.TestCase):
    def test_dp_keeps_ends_and_bends(self):
        pts = [(0, 0), (50, 1), (100, 0), (100, 100)]
        self.assertEqual(build.dp(pts, 5), [0, 2, 3])

    def test_graph_contracts_straight_streets(self):
        nodes, edges = build.graph(town(), F, 1100)
        nodes, edges = build.largest(nodes, edges)
        kinds = {k for _, k in edges.values()}
        self.assertEqual(kinds, {'arterial', 'collector', 'local'})
        # The arterial's 50 m points are gone: it is cut only at the 10 crossings.
        art = sorted(m for m, k in edges.values() if k == 'arterial')
        self.assertEqual(len(art), 10)
        self.assertAlmostEqual(sum(art), 2000, delta=2)
        # The island is dropped, and no service road comes in.
        far = [p for p in nodes.values() if p[0] > 850 and p[1] > 850]
        self.assertEqual(far, [])

    def test_spurs(self):
        nodes, edges = build.largest(*build.graph(town(), F, 1100))
        total = lambda e: sum(m for m, _ in e.values())
        n1, e1 = build.prune_spurs(dict(nodes), dict(edges), 120)
        self.assertAlmostEqual(total(edges) - total(e1), 60, delta=2)     # only the cul-de-sac
        n2, e2 = build.prune_spurs(dict(nodes), dict(edges), None)
        self.assertAlmostEqual(total(edges) - total(e2), 260, delta=2)    # cul-de-sac + the 200 m past x=-800

    def test_window_cuts_streets(self):
        nodes, edges = build.graph(town(), F, 500)
        self.assertTrue(all(abs(x) <= 500 and abs(y) <= 500 for x, y in nodes.values()))

    def test_thin_keeps_big_streets_and_connection(self):
        nodes, edges = build.largest(*build.graph(town(), F, 1100))
        target = min(nodes, key=lambda n: math.dist(nodes[n], (-800, 600)))
        n2, e2 = build.thin(nodes, edges, {target})
        self.assertEqual(len([1 for _, k in e2.values() if k != 'local']), len([1 for _, k in edges.values() if k != 'local']))
        self.assertIn(target, n2)
        n3, e3 = build.largest(n2, e2)
        self.assertEqual(len(n3), len(n2))
        self.assertLess(len(e2), len(edges))

    def test_cells_and_pack(self):
        blocks = [(*F.ll(10, 10), 5, 0), (*F.ll(30, 30), 0, 15), (*F.ll(5000, 0), 9, 9), (*F.ll(-700, 500), 0, 0)]
        rows = build.cells(blocks, F, 1100)
        self.assertEqual(len(rows), 1)
        x, y, h, j = rows[0]
        self.assertEqual((h, j), (5, 15)); self.assertAlmostEqual(x, 25)
        nodes, edges = build.largest(*build.graph(town(), F, 1100))
        doc = build.pack({'city': 'Test', 'state': 'TX'}, F, 1100, nodes, edges, rows)
        self.assertEqual(doc['v'], 1)
        for key in ('city', 'state', 'bbox', 'nodes', 'edges', 'cells'): self.assertIn(key, doc)
        self.assertEqual([n[0] for n in doc['nodes']], list(range(len(doc['nodes']))))
        for a, b, m, k in doc['edges']:
            self.assertTrue(0 <= a < b < len(doc['nodes'])); self.assertGreater(m, 0); self.assertIn(k, ('arterial', 'collector', 'local'))
        c = doc['cells'][0]
        self.assertEqual(set(c), {'id', 'lon', 'lat', 'homes', 'jobs', 'node', 'walk'})
        self.assertLess(c['walk'], 60)
        json.loads(build.dumps(doc))
        far = build.pack({'city': 'Test', 'state': 'TX'}, F, 3000, nodes, edges, rows + [(2500, 2500, 7, 7)])
        self.assertEqual(len(far['cells']), 1)    # 2 km from any street: left out

    def test_downtown_finds_jobs(self):
        blocks = [(*F.ll(1500, -800), 0, 5000), (*F.ll(-100, 0), 0, 50)]
        lon, lat = build.downtown(blocks, F)
        x, y = F.xy(lon, lat)
        self.assertLess(math.dist((x, y), (1500, -800)), 800)

    def test_window_slides_off_the_water(self):
        # Downtown at the origin, everyone else to the west (a lake to the east).
        blocks = [(*F.ll(0, 0), 0, 9000)] + [(*F.ll(-x, y), 50, 10) for x in range(500, 6000, 500) for y in range(-5000, 5001, 500)]
        lon, lat = build.onto_land(blocks, F.lon0, F.lat0, 6000)
        x, y = F.xy(lon, lat)
        self.assertLess(x, -1500); self.assertGreaterEqual(x, -4001); self.assertLess(abs(y), 300)


if __name__ == '__main__':
    unittest.main()
