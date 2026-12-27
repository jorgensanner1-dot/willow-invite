# All state trails of the Minnesota Department of Natural Resources, one row per trail: out/state_trails.gpkg
import requests, json, geopandas as gpd, pandas as pd, collections, re, shapely
from shapely.ops import linemerge
U = 'https://enterprise.gisdata.mn.gov/aghost/rest/services/us_mn_state_dnr/trans_state_trails_minnesota/FeatureServer/0/query'; F = []; o = 0
while True:
    j = requests.get(U, params=dict(where='1=1', outFields='*', outSR=4326, f='geojson', resultOffset=o, resultRecordCount=300), headers={'User-Agent': 'map-data-fetch/1.0'}, timeout=80).json(); F += j['features']; o += len(j['features'])
    if not j['features'] or not (j.get('exceededTransferLimit') or j.get('properties', {}).get('exceededTransferLimit')): break
json.dump({'type': 'FeatureCollection', 'features': F}, open('raw/state_trails.geojson', 'w')); g = gpd.GeoDataFrame.from_features(F, crs=4326); print(len(g), 'pieces')
g['trail_name'] = g.trail_name.str.strip(); g['name'] = g.trail_name.str.replace(r'\s+MS\d+.*$', '', regex=True).str.strip(); g['len'] = g.to_crs(26915).length / 1609.344
print(g.groupby('name').len.agg(['sum', 'count']).round(1).to_string())

def uses(q):
    has = lambda c: c in q and (q[c].astype(str) == '1').mul(q.len).sum() > .3 * q.len.sum()
    return [w for w, c in (('hiking', 'use_hike'), ('biking', 'use_bike'), ('in-line skating', 'use_inline'), ('mountain biking', 'use_mntbik'), ('horse riding', 'use_horse'), ('winter hiking', 'use_wntrhi'), ('snowshoeing', 'use_snosho')) if has(c)]
g = g[~g.name.str.startswith('OHV access')]; g['name'] = g.name.replace({'Willard Munger State Trail, Hinkley-Duluth Fire Segment': 'Willard Munger State Trail', 'Blufflands State Trail, Preston to Forestville': 'Blufflands State Trail'}); rows = []
for n, q in g.groupby('name'):
    paved = q[q.surfacetyp.fillna('').str.contains('Asphalt|Concrete|Bituminous')].len.sum() / q.len.sum(); m = linemerge([l for x in q.geometry for l in getattr(x, 'geoms', [x])]); m = m if m.geom_type == 'MultiLineString' else shapely.MultiLineString([m])
    rows.append(dict(id='trail-' + re.sub('[^a-z0-9]+', '-', n.lower()).strip('-'), name=n, miles=round(q.len.sum(), 1), uses=', '.join(uses(q)), paved=round(paved, 2), geometry=m))
o = gpd.GeoDataFrame(rows, crs=4326); o.to_file('out/state_trails.gpkg', driver='GPKG'); print(o.drop(columns='geometry').to_string())
