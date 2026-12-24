"""python extract.py DIRECTORY containing <Mobility Database ID>.zip snapshots."""
import csv, io, json, sys, zipfile, math, hashlib
from pathlib import Path
from collections import defaultdict, Counter
from datetime import date

here = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(here.parent))
from scenarios import secs, simplify, weekday

snapshot = here / "alignments.json"
previous = json.loads(snapshot.read_text()) if snapshot.exists() else {}
feeds = {}
for key in [268, 247, 205, 2265, 178, 2060]:
    path = Path(sys.argv[1]) / f'{key}.zip'
    z = zipfile.ZipFile(path)
    def rows(name):
        return csv.DictReader(io.TextIOWrapper(z.open(name+'.txt'), encoding='utf-8-sig'))
    with path.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    # scenarios.weekday chooses a future service day. Replaying an expired
    # archived ZIP must continue to use the original service date.
    old = previous.get(str(key), {})
    if old.get("sha256") == digest:
        day = date.fromisoformat(old["day"])
        stamp = day.strftime("%Y%m%d")
        active = set()
        if "calendar.txt" in z.namelist():
            active = {r["service_id"] for r in rows("calendar")
                      if r["start_date"] <= stamp <= r["end_date"] and r["wednesday"] == "1"}
        if "calendar_dates.txt" in z.namelist():
            for r in rows("calendar_dates"):
                if r["date"] == stamp:
                    (active.add if r["exception_type"] == "1" else active.discard)(r["service_id"])
    else:
        day, active = weekday(z)
    if not active:
        raise ValueError(f"No active service for {path}")
    routes = {r['route_id'] for r in rows('routes') if r['route_type']=='0' and r.get('agency_id')!='PSC'}
    trips = {r['trip_id']:r for r in rows('trips') if r['route_id'] in routes and r['service_id'] in active}
    stops = {r['stop_id']:r for r in rows('stops')}
    times = defaultdict(list)
    for r in rows('stop_times'):
        if r['trip_id'] in trips:
            times[r['trip_id']].append((int(r['stop_sequence']),r['stop_id'],r['departure_time']))
    grouped = defaultdict(list)
    for t, seq in times.items():
        seq.sort()
        if 6*3600 <= secs(seq[0][2]) < 19*3600:
            grouped[trips[t]['route_id'],trips[t]['direction_id']].append(t)
    chosen = {}
    for rid in sorted(routes):
        service = max((v for (r,d),v in grouped.items() if r==rid),key=len,default=[])
        if not service: continue
        counts = Counter(tuple(p[1] for p in times[t]) for t in service)
        pattern = counts.most_common(1)[0][0]
        t = next(t for t in service if tuple(p[1] for p in times[t])==pattern)
        chosen[rid] = (t, round(780/len(service),2))
    shapes = {trips[t]['shape_id']:[] for t,h in chosen.values()}
    for r in rows('shapes'):
        if r['shape_id'] in shapes:
            shapes[r['shape_id']].append((int(r['shape_pt_sequence']),float(r['shape_pt_lon']),float(r['shape_pt_lat'])))
    lines = {}
    for rid,(t,h) in chosen.items():
        shape = sorted(shapes[trips[t]['shape_id']])
        x,y = shape[0][1:]
        scale = 111320*math.cos(math.radians(y))
        def xy(a,b):
            return round((a-x)*scale),round((y-b)*110900)
        pts = [xy(a,b) for _,a,b in shape]
        names, indices = [], []
        i = 0
        for _,sid,_ in times[t]:
            s = stops[sid]
            names.append(s['stop_name'])
            p = xy(float(s['stop_lon']),float(s['stop_lat']))
            i = min(range(i,len(pts)),key=lambda j:math.dist(p,pts[j]))
            indices.append(i)
        legs = [simplify(pts[a:b+1],6) for a,b in zip(indices,indices[1:])]
        assert all(len(l)>=2 for l in legs), rid
        lines[rid] = dict(origin=[x,y],scale=scale,every=h,names=names,legs=legs)
        print(key,rid,day,h,len(names),names[0],names[-1],flush=True)
    feeds[key] = dict(url=f'https://files.mobilitydatabase.org/mdb-{key}/latest.zip',
        sha256=digest,day=str(day),lines=lines)
(here/'alignments.json').write_text(json.dumps(feeds,separators=(',',':'))+'\n')
