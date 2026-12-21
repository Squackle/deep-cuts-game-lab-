"""Run with pyshp 3.x. Rebuild the station graph and tile-indexed building data."""
import gzip,json,math,struct,sys,shapefile
from collections import defaultdict,Counter
from prepare import get,xy
from pathlib import Path

def playable(x,y):
    # Include the entirety of every purchasable district.
    a,b=x//4000*4000+2000,y//4000*4000+2000
    return -32000<=b<116000 and abs(a+min(72000,max(0,b*.78)))<24000

def footprints():
    cells=defaultdict(bytearray)
    counts=Counter()
    for line in Path('sources.txt').read_text().splitlines():
        key,_,url=line.split()
        with gzip.open(get(url,key+'.gz')) as f:
            for raw in f:
                rec=json.loads(raw)
                ring=rec['geometry']['coordinates'][0]
                x,y=xy(*ring[0])
                if not playable(x,y):continue
                points=[xy(*p) for p in ring[:-1]]
                h=rec['properties'].get('height') or 0
                stories=min(120,max(0,round(h/3.5)))
                counts[bool(stories)]+=1
                a,b=x//250,y//250
                cells[a,b]+=struct.pack('<HH'+'hh'*len(points),len(points),stories,*[v for u,w in points for v in (u-250*a,w-250*b)])
        print(key,counts,flush=True)
    # Header per cell: grid x,y and payload length in 16-bit words.
    with gzip.GzipFile('buildings.bin','wb',compresslevel=6,mtime=0) as f:
        for (a,b),buf in sorted(cells.items()):
            f.write(struct.pack('<hhI',a,b,len(buf)//2))
            f.write(buf)

def roads():
    seen=set()
    edges=[]
    nodes={}
    for county in '453 491 209 029 091 187 055 021'.split():
        url=f'https://www2.census.gov/geo/tiger/TIGER2024/EDGES/tl_2024_48{county}_edges.zip'
        r=shapefile.Reader(str(get(url,county+'edges.zip')),encodingErrors='replace')
        for rec in r.iterRecords(fields=['MTFCC','TNIDF','TNIDT','TLID']):
            if rec.MTFCC not in ('S1100','S1200','S1400','S1630','S1640') or rec.TLID in seen:continue
            pts=[xy(*p) for p in r.shape(rec.oid).points]
            if len(pts)<2 or not any(playable(*p) for p in pts):continue
            seen.add(rec.TLID)
            path=[]
            for i,p in enumerate(pts):
                if i:
                    n=math.ceil(math.dist(p,pts[i-1])/60)
                    for j in range(1,n):
                        path.append(tuple(round(a+(b-a)*j/n) for a,b in zip(pts[i-1],p)))
                if not path or path[-1]!=p:path.append(p)
            if len(path)<2:continue
            edges.append((nodes.setdefault(rec.TNIDF,len(nodes)),nodes.setdefault(rec.TNIDT,len(nodes)),path))
        print(county,len(edges),flush=True)
    with open('streets.bin','wb') as f:
        f.write(struct.pack('<I',len(nodes)))
        for a,b,path in edges:
            f.write(struct.pack('<IIIii',a,b,len(path),*path[0]))
            for p,q in zip(path,path[1:]):f.write(struct.pack('<bb',q[0]-p[0],q[1]-p[1]))
if __name__=='__main__':
    (roads if 'roads' in sys.argv else footprints)()
