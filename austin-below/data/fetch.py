"""Fetches a downtown from OpenStreetMap (Overpass) for Austin Below's maps.

python fetch.py [city ...]  (default: austin). Writes data/osm.json.gz for Austin and
data/osm-<city>.json.gz for the others. Map data © OpenStreetMap contributors, ODbL.
Run by .github/workflows/austin-below-map.yml; the game never calls Overpass.
"""
import gzip, json, os, sys, time, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
BBOXES = {  # south, west, north, east
    'austin': (30.2420, -97.7600, 30.2960, -97.7200),
    'houston': (29.7430, -95.3800, 29.7700, -95.3520),
    'dallas': (32.7680, -96.8140, 32.7930, -96.7830),
}


def raw_path(city):
    return os.path.join(HERE, 'osm.json.gz' if city == 'austin' else 'osm-%s.json.gz' % city)
ENDPOINTS = ['https://overpass-api.de/api/interpreter',
             'https://overpass.private.coffee/api/interpreter',
             'https://maps.mail.ru/osm/tools/overpass/api/interpreter']

QUERY = """[out:json][timeout:240];
(
  way["building"]({b}); relation["building"]({b});
  way["building:part"]({b}); relation["building:part"]({b});
  way["highway"]({b});
  way["natural"="water"]({b}); relation["natural"="water"]({b});
  way["leisure"~"^(park|garden|pitch|playground|dog_park|stadium)$"]({b}); relation["leisure"~"^(park|garden|stadium)$"]({b});
  way["landuse"~"^(grass|recreation_ground|village_green|construction|education|religious|cemetery)$"]({b});
  way["amenity"~"^(parking|university|college)$"]({b}); relation["amenity"~"^(parking|university|college)$"]({b});
  way["man_made"="bridge"]({b});
  way["railway"~"^(light_rail|tram|rail|subway)$"]({b});
);
out geom;"""


def fetch(city):
    b = ','.join(str(v) for v in BBOXES[city])
    data = urllib.parse.urlencode({'data': QUERY.format(b=b)}).encode()
    last = None
    for attempt in range(6):
        url = ENDPOINTS[attempt % len(ENDPOINTS)]
        try:
            req = urllib.request.Request(url, data=data, headers={'User-Agent': 'deep-cuts-game-lab austin-below map build'})
            with urllib.request.urlopen(req, timeout=300) as r:
                body = r.read()
            parsed = json.loads(body)
            if len(parsed.get('elements', [])) < 1000:
                raise ValueError('too few elements: %d' % len(parsed.get('elements', [])))
            print('fetched', len(parsed['elements']), 'elements from', url)
            return parsed
        except Exception as e:  # try the next mirror
            last = e
            print('failed', url, e, file=sys.stderr)
            time.sleep(20)
    raise SystemExit('Overpass unavailable: %s' % last)


if __name__ == '__main__':
    for city in sys.argv[1:] or ['austin']:
        raw = fetch(city)
        with gzip.open(raw_path(city), 'wt', encoding='utf-8') as f:
            json.dump(raw, f, separators=(',', ':'))
