# Towns, lakes and rivers of Minnesota outside of the refuge map (that one has its own list), with their county: land/web/names.json
import json, numpy as np, geopandas as gpd, collections
from shapely.geometry import Polygon
j = json.load(open('vec/names_raw.json')); co = gpd.read_file('../../raw/roads_tiger_county_cb/cb_2025_us_county_500k.zip').to_crs(4326); co = co[co.STUSPS == 'MN'][['NAME', 'geometry']]
R = np.array(json.load(open('region.json'))); lon = R[:, 0] * 360 - 180; lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * R[:, 1])))); region = Polygon(np.c_[lon, lat])
rows = [tuple(p) for p in j['points']]
for n, q in j['rivers'].items():                                          # a river gets the point of its line that lies nearest to its middle
    q = np.array(q)
    if len(q) < 25 or not n.strip(): continue
    m = np.median(q, axis=0); c = q[np.argmin(((q - m) * [.7, 1]) ** 2 @ [1, 1])]; rows.append(('stream', n, float(c[0]), float(c[1]), 0, 10, len(q)))
g = gpd.GeoDataFrame(rows, columns=['kind', 'n', 'x', 'y', 'r', 'rank', 'p'], geometry=gpd.points_from_xy([r[2] for r in rows], [r[3] for r in rows]), crs=4326); a = len(g)
g = g.sjoin(co, predicate='within').drop(columns='index_right'); b = len(g); have = {}
import re
plain = lambda s: re.sub('[^a-z0-9]', '', re.sub(r'\bsaint\b', 'st', s.lower()))
for f in json.load(open('/home/user/willow-invite/mvnwr-3d/web/data/labels.json')):
    q = f['properties']; k = {'city': 'town', 'water': 'water'}.get(q['kind'])
    if k: have.setdefault(k + plain(q['n']), []).append(f['geometry']['coordinates'])
known = lambda k, n, x, y: any(np.hypot((p[0] - x) * 79, (p[1] - y) * 111) < (12 if k == 'town' else 4) for p in have.get(('town' if k == 'town' else 'water') + plain(n), []))
g = g[[k == 'stream' or not known(k, n, x, y) for k, n, x, y in zip(g.kind, g.n, g.x, g.y)]]; names = sorted(co.NAME)      # the refuge map has its own names there
far = gpd.GeoDataFrame(rows, columns=['kind', 'n', 'x', 'y', 'r', 'rank', 'p'], geometry=gpd.points_from_xy([r[2] for r in rows], [r[3] for r in rows]), crs=4326); far = far[(far.kind == 'water') & (far['rank'] <= 9) & ~far.within(co.union_all())]      # large lakes on the border, whose name stands on the other side
far = far.to_crs(26915).sjoin_nearest(co.to_crs(26915), max_distance=22000).drop(columns='index_right').to_crs(4326).drop_duplicates('n'); print('on the border:', sorted(zip(far.n, far.NAME)))
sup = gpd.GeoDataFrame([['water', 'Lake Superior', -91.25, 47.1, 0, 3, 0, 'Lake'], ['water', 'Lake Pepin', -92.185, 44.495, 0, 5, 0, 'Wabasha']], columns=['kind', 'n', 'x', 'y', 'r', 'rank', 'p', 'NAME'], geometry=gpd.points_from_xy([-91.25, -92.185], [47.1, 44.495]), crs=4326)
import pandas as pd; g = pd.concat([g, far[g.columns], sup[g.columns]])
g = g.sort_values(['kind', 'r', 'rank']).drop_duplicates(['kind', 'n', 'NAME']); print(a, 'all', b, 'in Minnesota', len(g), 'kept', collections.Counter(g.kind))
S = gpd.GeoDataFrame(j['sights'], columns=['k', 'n', 'x', 'y'], geometry=gpd.points_from_xy([s[2] for s in j['sights']], [s[3] for s in j['sights']]), crs=4326).sjoin(co, predicate='within'); S = S[~S.n.str.fullmatch(r'(Site |#)?\d+[A-Za-z]?')].drop_duplicates(['k', 'n', 'NAME']); print(len(S), 'sights', collections.Counter(S.k)); KS = ['fall', 'peak', 'light', 'view', 'camp', 'beach', 'museum']
out = {'sights': [[r.n, round(r.x, 5), round(r.y, 5), KS.index(r.k), names.index(r.NAME)] for r in S.itertuples()], 'counties': names, 'towns': [[r.n, round(r.x, 4), round(r.y, 4), r.r, names.index(r.NAME)] for r in g[g.kind == 'town'].itertuples()], 'waters': [[r.n, round(r.x, 4), round(r.y, 4), {'water': 0, 'river': 1, 'stream': 1}[r.kind], names.index(r.NAME)] for r in g[g.kind != 'town'].drop_duplicates(['n', 'NAME']).itertuples()]}
json.dump(out, open('land/web/names.json', 'w'), ensure_ascii=False, separators=(',', ':')); import os; print(len(out['towns']), 'towns', len(out['waters']), 'waters', os.path.getsize('land/web/names.json') // 1000, 'kB'); print([t for t in out['towns'] if t[3] < 2], out['waters'][:4])
# ---- the area of every city, for the words "Minneapolis" instead of "Near St. Louis Park" ----
import shapely; from shapely.geometry import Polygon as P
f = [f'../../raw/places_tiger/tl_{y}.zip' for y in (2026, 2025) if os.path.exists(f'../../raw/places_tiger/tl_{y}.zip') and os.path.getsize(f'../../raw/places_tiger/tl_{y}.zip') > 100000][0]; c = gpd.read_file(f); c = c[c.LSAD == '25'].to_crs(26915); full = c.geometry.area.sum(); c['geometry'] = shapely.simplify(c.geometry.values, 45); rows = []
for n, geom in zip(c.NAME, c.to_crs(4326).geometry):
    rings = []
    for p in getattr(geom, 'geoms', [geom]):
        if p.is_empty: continue
        for r in [p.exterior, *p.interiors]:
            q = np.round(np.array(r.coords)[:-1] * 10000).astype(int); q = q[np.r_[True, (np.diff(q, axis=0) != 0).any(1)]]
            if len(q) > 2: rings.append([int(v) for v in np.r_[q[0], np.diff(q, axis=0).ravel()]])
    if rings: rows.append([n, rings])
json.dump(rows, open('land/web/cities.json', 'w'), ensure_ascii=False, separators=(',', ':')); print(f, len(rows), 'cities', os.path.getsize('land/web/cities.json') // 1000, 'kB', [r[0] for r in rows[:5]])
