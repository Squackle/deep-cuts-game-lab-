"""Run from right-of-way with pyshp and shapely. Inputs cached under /tmp."""
import gzip,csv,struct,json,zipfile,io,urllib.request
from pathlib import Path
from collections import Counter,defaultdict
import shapefile
from shapely.geometry import LineString, Polygon
def get(url,name=None):
 p=Path('/tmp')/(name or url.split('/')[-1])
 if not p.exists(): urllib.request.urlretrieve(url,p)
 return p
def xy(lon,lat):
 return round((float(lon)+97.743)*96500),round((30.267-float(lat))*110900)
def inside(x,y):
 return -32000<=y<116000 and abs(x+min(72000,max(0,y*.78)))<24000
base='https://lehd.ces.census.gov/data/lodes/LODES8/tx/'
def demand():
 ids={};loc={};od=Counter()
 for row in csv.DictReader(gzip.open(get(base+'tx_xwalk.csv.gz'),'rt')):
  x,y=xy(row['blklondd'],row['blklatdd'])
  if inside(x,y):loc[row['tabblk2020']]=ids.setdefault((x//500*500+250,y//500*500+250),len(ids))
 with gzip.open(get(base+'od/tx_od_main_JT01_2022.csv.gz'),'rt') as f:
  for line in f:
   w,h,n,_=line.split(',',3)
   if w in loc and h in loc:od[loc[h],loc[w]]+=int(n)
 print(len(ids),len(od),sum(od.values()),flush=True)
 with open('commutes.bin','wb') as f:
  for (a,b),n in sorted(od.items()):f.write(struct.pack('<HHH',a,b,n))
 Path('zones.json').write_text(json.dumps(list(ids)))
def geography():
 data=defaultdict(lambda:defaultdict(list))
 def add(k,line,tol):
  if len(line)<2:return
  path=LineString(line).simplify(tol,preserve_topology=False)
  if path.length<tol:return
  x,y=line[0]
  data[k][f'{x//4000},{y//4000}'].append([round(c) for p in path.coords for c in p])
 tiger='https://www2.census.gov/geo/tiger/TIGER2024/'
 for county in '453 491 209 029 091 187 055 021'.split()+['']:
  for layer in (['roads','areawater'] if county else ['arealm']):
   r=shapefile.Reader(str(get(tiger+layer.upper()+'/tl_2024_48'+county+'_'+layer+'.zip',county+layer+'.zip' if county else 'parks.zip')),encodingErrors='replace')
   for rec in r.iterShapeRecords():
    code=rec.record.MTFCC
    if layer=='arealm' and code not in ['K2180','K2181','K2182','K2183','K2184','K2185','K2186','K2187','K2188','K2189','K2190','K2191','K2192','K2193','K2561','K2564','K2565']:continue
    if layer=='areawater' and rec.record.AWATER<2500:continue
    pts=rec.shape.points
    if not any(inside(*xy(*p)) for p in pts[::10]):continue
    k=('hwy' if code=='S1100' else 'main' if code=='S1200' else 'road') if layer=='roads' else ('park' if not county else 'water')
    ends=list(rec.shape.parts)+[len(pts)]
    for a,b in zip(ends,ends[1:]):add(k,[xy(*p) for p in pts[a:b]],8)
 for feed in ['mdb-150','tld-217']:
  z=zipfile.ZipFile(get('https://files.mobilitydatabase.org/'+feed+'/latest.zip',feed+'.zip'))
  def rows(file):return csv.DictReader(io.TextIOWrapper(z.open(file+'.txt'),encoding='utf-8-sig'))
  routes={r['route_id']:r['route_type'] for r in rows('routes')}
  shapes=defaultdict(list);counts=Counter()
  for r in rows('trips'):counts[r['route_id'],r['shape_id']]+=1
  for r in rows('shapes'):shapes[r['shape_id']].append((int(r['shape_pt_sequence']),xy(r['shape_pt_lon'],r['shape_pt_lat'])))
  for route,kind in routes.items():
   options=[(n,s) for (rid,s),n in counts.items() if rid==route]
   if options:add('rail' if kind in ['0','2'] else 'bus',[p for _,p in sorted(shapes[max(options)[1]])],15)
 for k in ['road','base']:
  Path(k+'.json').write_text(json.dumps({i:v for i,v in data.items() if (i=='road')==(k=='road')},separators=(',',':')))
 print(data.keys())
if __name__=='__main__':demand();geography()
