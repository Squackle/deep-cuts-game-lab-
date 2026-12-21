import urllib.request as u, urllib.parse as p,json
base='https://services2.arcgis.com/iDGPUUUgFO4fjN9P/arcgis/rest/services/Texas_Land_Parcels/FeatureServer/0/query?'
def read(ids):
 q=dict(f='json',objectIds=','.join(map(str,ids)),returnGeometry='false',returnCentroid='true',outFields='OBJECTID,LAND_VALUE,GIS_AREA,GIS_AREA_UNIT,TAX_YEAR,COUNTY')
 return json.load(u.urlopen(base+p.urlencode(q),timeout=60))['features']
from collections import defaultdict
from statistics import median
from prepare import xy
# Systematic sample of public 2024 TxGIO records. Retain only aggregate land rates.
cells=defaultdict(list)
for a,b in [(530000,1150000),(2600000,2750000),(5050000,5350000),(7320000,7480000),(14350000,14650000)]:
 for i in range(a,b,14000):
  for parcel in read(range(i+11,i+14000,100)):
   v=parcel['attributes']
   if v['GIS_AREA_UNIT']!='Acres' or v['TAX_YEAR']!='2024':continue
   try:price=float(v['LAND_VALUE'])/float(v['GIS_AREA'])/43560
   except (TypeError,ValueError,ZeroDivisionError):continue
   if not .1<price<500:continue
   c=parcel.get('centroid')
   if not c:continue
   x,y=xy(c['x'],c['y'])
   if -32000<y<116000 and abs(x+min(72000,max(0,y*.78)))<24000:
    cells[f'{x//2000},{y//2000}'].append(price)
rates={k:round(median(v),2) for k,v in cells.items() if len(v)>=5}
print(len(rates),sum(len(v) for v in cells.values() if len(v)>=5))
open('rates.mjs','w').write('export const rates='+json.dumps(rates)+';\n')
