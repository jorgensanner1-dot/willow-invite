# Joins all parks, wildlife lands, natural areas, forests and playgrounds: map tiles (land/tiles), a list for search and lists (land/web/index.json) and the facts for the cards (land/web/f*.json)
import pyogrio, geopandas as gpd, pandas as pd, numpy as np, json, os, re, shutil, subprocess, sys, zlib, shapely
from shapely.geometry import mapping
L = '../lands'; W = 'land/web'; T = '../../tools/tippecanoe/tippecanoe/bin/tippecanoe'; shutil.rmtree('land', ignore_errors=True); os.makedirs(W)
import glob; FIX = [c for p in sorted(glob.glob(f'{L}/check2-*/corrections.json') + ['own_corrections.json']) if os.path.exists(p) for c in json.load(open(p))]; used = set()      # what the checkers have found
def rd(k, l):
    g = pyogrio.read_dataframe(f'{L}/{k}/out/{k}.gpkg', layer=l)
    if 'id' not in g: return g
    at = {v: i for i, v in enumerate(g.id)}
    for n, c in enumerate(FIX):
        if c.get('key') != k or c.get('id') not in at: continue
        if c.get('remove'): g = g.drop(index=at[c['id']]); used.add(n); continue
        for col, v in (c.get('set') or {}).items():
            if col in g and col not in ('geometry', 'id'): g[col] = g[col].astype(object); g.loc[at[c['id']], col] = v; used.add(n)
    return g.reset_index(drop=True)
facts = {k: json.load(open(f'{L}/{k}/out/facts.json')) for k in ('federal', 'state', 'regional', 'city', 'playgrounds')}
for n, c in enumerate(FIX):
    for f, v in (c.get('facts') or {}).items():
        d = facts.get(c['key'], {}).setdefault(c['id'], {}); used.add(n)
        if v is None: d.pop(f, None)
        else: d[f] = v
clean = lambda v: None if v is None or v != v or v == '' or v == [] else v
KINDS = ['national_park', 'national_monument', 'national_river', 'national_forest', 'wilderness', 'refuge', 'wpa', 'state_park', 'state_rec', 'state_wayside', 'state_forest', 'sna', 'wma', 'ama', 'regional_park', 'park_reserve', 'special_feature', 'county_park', 'nature_preserve', 'conservation_area', 'city_park', 'regional_trail', 'national_trail', 'state_trail']
fed, sta, forest, reg, regp, cit, un = rd('federal', 'federal'), rd('state', 'state'), rd('state', 'forests'), rd('regional', 'regional'), rd('regional', 'points'), rd('city', 'city'), rd('city', 'unnamed')
fed = fed[fed.id != 'nwr-minnesota-valley']; citp, more = rd('city', 'points'), rd('city', 'elsewhere')
for r in cit[cit.regional_id.fillna('') != ''].to_dict('records'):                       # the same place in two files: the regional row stays, and takes over what the city knows
    d = facts['regional'].setdefault(r['regional_id'], {}); c = facts['city'].get(r['id'], {})
    for k in ('address', 'phone', 'hours', 'activities'):
        if not d.get(k) and (c.get(k) or clean(r.get(k))): d[k] = c.get(k) or r[k]
    if not d.get('known_for') and c.get('about'): d['known_for'] = c['about']
    m = reg.id == r['regional_id']
    if clean(r['url']) and m.any() and not clean(reg.loc[m, 'url'].iloc[0]): reg.loc[m, 'url'] = r['url']
ru, mu = reg.to_crs(26915), more.to_crs(26915); tree = shapely.STRtree(ru.geometry.values)          # the regional park that a well-known part lies in, by the largest common area
for i, r in enumerate(more.itertuples()):
    if r.relation in ('inside or part of the regional park', 'designated regional park') and not clean(r.regional_id):
        a = mu.geometry.iloc[i]; c = [(ru.geometry.iloc[k].intersection(a).area, k) for k in tree.query(a)]
        if c and max(c)[0] > .3 * a.area: more.loc[r.Index, 'regional_id'] = ru.id.iloc[max(c)[1]]
w = more.id == 'minneapolis-charles-c-webber-park'; more.loc[w, 'in_regional'] = 'yes'; more.loc[w, 'regional_id'] = 'm-north-mississippi-regional-park'
cit = cit[cit.regional_id.fillna('') == ''].copy(); cit['acres'] = cit.acres_exact.where(cit.acres < 10, cit.acres)
ALIAS = [(r['name'], r['regional_id']) for r in more.to_dict('records') if r['relation'] == 'designated regional park' and r['regional_id']]      # other names of regional parks
part = more[(more.relation == 'inside or part of the regional park') & (more.regional_id.fillna('') != '')].copy(); part = part[part.regional_id.isin(set(reg.id))]; part['kind'] = 'city_park'; partof = dict(zip(part.id, part.regional_id))
rest = more[(more.in_regional == 'no') & ~more.id.isin(['may-big-marine-park-reserve', 'brooklyn-park-three-rivers-regional-park'])].copy(); rest['kind'] = ['county_park' if v == 'county park or county land' else 'city_park' for v in rest.relation]
parts = [(fed, 'federal'), (sta, 'state'), (forest, 'state'), (reg, 'regional'), (regp, 'regional'), (cit, 'city'), (citp, 'city'), (rest, 'city'), (part, 'city')]
outside = rd('federal', 'outside_minnesota'); owned = pd.concat([rd('federal', 'nps_land'), rd('federal', 'usfs_land')]); pland, fland = rd('state', 'park_land'), rd('state', 'forest_land'); gates, lots, fcamps, shut = rd('state', 'entrances'), rd('state', 'parking'), rd('state', 'forest_campgrounds'), rd('state', 'closed_parts')
P = []; G = {}
for g, src in parts:
    m = g.to_crs(26915); c = m.geometry.representative_point().to_crs(4326); big = m.geometry.centroid; b = g.geometry.bounds
    for i, r in enumerate(g.drop(columns='geometry').to_dict('records')):
        cen = big.iloc[i]; geo = m.geometry.iloc[i]; pt = gpd.GeoSeries([cen], crs=26915).to_crs(4326).iloc[0] if geo.geom_type != 'Point' and geo.contains(cen) else c.iloc[i]
        P.append(dict(id=r['id'], name=r['name'], kind=r['kind'], county=clean(r.get('county')), city=clean(r.get('city')), acres=float(r['acres']) if clean(r.get('acres')) is not None else None, access=r.get('access'), url=clean(r.get('url')), manager=clean(r.get('manager')), at=[round(pt.x, 5), round(pt.y, 5)], box=[round(v, 4) for v in b.iloc[i]], src=src, type=clean(r.get('type')), play=clean(r.get('playground')), address=clean(r.get('address')))); G[r['id']] = (g.geometry.iloc[i], src)
ids = {p['id']: i for i, p in enumerate(P)}; assert len(ids) == len(P), 'an id is there twice'
gate = {r.id: r for r in gates.itertuples()}
# ---- areas for the map ----
def zoom(kind, a):
    if kind in ('national_forest', 'state_forest', 'wilderness', 'national_park', 'national_river'): return 5
    if kind in ('state_park', 'refuge', 'national_monument', 'state_rec'): return 6
    return 6 if a > 20000 else 7 if a > 5000 else 8 if a > 1200 else 9 if a > 320 else 10 if a > 90 else 11 if a > 20 else 12
rows = []
def put(i, geom, kind, fill, edge, z, lim=0): rows.append(({'i': i, 'k': KINDS.index(kind), **({'f': 1} if fill else {}), **({'e': 1} if edge else {}), **({'r': 1} if lim else {})}, geom, z))
OUTLINE = {'national_park', 'national_monument', 'national_river', 'national_forest', 'state_park', 'state_rec', 'state_wayside', 'state_forest'}      # these borders hold land of other owners: only the outline, the owned land below is filled
for p in P:
    geom = G[p['id']][0]
    if geom.geom_type == 'Point': continue
    only = p['kind'] in OUTLINE or p['id'] in partof or (p['kind'] == 'ama' and p['access'] == 'restricted'); put(ids[p['id']], geom, p['kind'], not only, True, zoom(p['kind'], p['acres'] or 0), p['kind'] == 'ama' and p['access'] == 'restricted')
for g in (owned, pland, fland):
    for r in g.itertuples(): k = P[ids[r.id]]['kind']; put(ids[r.id], r.geometry, k, True, False, 6)
for r in outside.itertuples():
    if r.id in ids: k = P[ids[r.id]]['kind']; put(ids[r.id], r.geometry, k, k == 'refuge', True, 6)
for r in un.itertuples(): rows.append(({'k': KINDS.index('city_park'), 'f': 1}, r.geometry, 12))
with open('land/land.geojsonl', 'w') as f:
    for p, g, z in rows: f.write(json.dumps({'type': 'Feature', 'properties': p, 'tippecanoe': {'minzoom': z}})[:-1] + ',"geometry":' + shapely.to_geojson(shapely.set_precision(g, 1e-7, mode='valid_output')) + '}\n')
with open('land/shut.geojsonl', 'w') as f:
    for r in shut.itertuples(): f.write(json.dumps({'type': 'Feature', 'properties': {'t': r.kind, 'n': r.name or '', 'w': r.rule}, 'tippecanoe': {'minzoom': 11}, 'geometry': mapping(r.geometry)}) + '\n')
# ---- names and signs ----
def lz(kind, a):
    a = a or 0
    if kind in ('national_park', 'national_monument'): return 5
    if kind in ('national_forest', 'national_river', 'wilderness'): return 6
    if kind in ('state_park', 'state_rec', 'refuge'): return 5
    if kind == 'state_forest': return 8 if a > 60000 else 9
    if kind in ('regional_park', 'park_reserve'): return 9
    if kind in ('sna', 'wma', 'wpa', 'nature_preserve', 'conservation_area', 'county_park', 'special_feature', 'state_wayside'): return 9 if a > 8000 else 10 if a > 2000 else 11 if a > 500 else 12 if a > 60 else 13
    return 12 if a > 120 else 13
SIGN = {'national_park': 'national', 'national_monument': 'national', 'state_park': 'statepark', 'state_rec': 'statepark', 'refuge': 'refuge'}
with open('land/name.geojsonl', 'w') as f:
    for i, p in enumerate(P):
        z = lz(p['kind'], p['acres']); k = SIGN.get(p['kind']); e = gate.get(p['id']); at = [round(e.lon, 6), round(e.lat, 6)] if e is not None and k else p['at']
        f.write(json.dumps({'type': 'Feature', 'properties': {'i': i, 'k': KINDS.index(p['kind']), 'n': p['name'], 'r': int(1e6 / (1 + (p['acres'] or 0))) + (1000 if z > 8 else 0), **({'s': k} if k else {}), 'z': z}, 'tippecanoe': {'minzoom': min(z, 13)}, 'geometry': {'type': 'Point', 'coordinates': at}}, ensure_ascii=False) + '\n')
spots = []
for r in lots.itertuples(): spots.append((r.lon, r.lat, {'t': 'lot', 'i': ids.get(r.id), 'n': clean(r.name) or ''}, 12))
for i, v in facts['federal'].items():
    if i in ids:
        for q in v.get('parking') or []: spots.append((q['lon'], q['lat'], {'t': 'lot', 'i': ids[i]}, 12))
for r in fcamps.itertuples(): spots.append((r.lon, r.lat, {'t': 'camp', 'n': r.name, 'i': ids.get(r.forest)}, 10))
al = rd('playgrounds', 'all'); no = rd('playgrounds', 'notable')
if not no.name.str.contains('Round Lake Park').any():                                     # found missing by a checker: the main playground beside the beach
    pt = shapely.Point(-93.48985, 44.86781); new = dict(id='round-lake-park', name='Round Lake Park Playground', park='Round Lake Park', kind='playground', manager='City of Eden Prairie', county='Hennepin', city='Eden Prairie', access='open', text='A play structure like a treehouse and an unusual merry-go-round stand beside a free splash pad and the swimming beach on Round Lake.', geometry=pt)
    no = pd.concat([no, gpd.GeoDataFrame([new], crs=4326)], ignore_index=True); al = pd.concat([al, gpd.GeoDataFrame([dict(id='pg-round-lake-park', name='Round Lake Park Playground', kind='playground', setting='park', county='Hennepin', city='Eden Prairie', access='open', named=1, notable=1, notable_id='round-lake-park', rank=1, school=0, geometry=pt)], crs=4326)], ignore_index=True)
nid = {r.id: j for j, r in enumerate(no.itertuples())}; PG = []
for r in al.itertuples():
    j = nid.get(clean(r.notable_id)) if r.notable else None; q = no.iloc[j] if j is not None else None; at = [round(r.geometry.x, 6), round(r.geometry.y, 6)]
    PG.append([q['name'] if q is not None else r.name, *at, clean(r.city) or clean(r.in_city), clean(r.county), clean(r.setting), int(r.rank), clean(r.access), int(bool(r.named)) if q is None else 1, j, clean(r.surface) if q is None else None, clean(r.name_from), clean(r.theme) if q is None else None, clean(r.equipment), int(r.school or 0)])
    spots.append((*at, {'t': 'play', 'q': len(PG) - 1, 'r': int(r.rank), **({'n': PG[-1][0]} if PG[-1][8] else {})}, 9 if int(r.rank) == 1 else 12 if int(r.rank) == 2 else 13))
with open('land/spot.geojsonl', 'w') as f:
    for x, y, p, z in spots: f.write(json.dumps({'type': 'Feature', 'properties': {k: v for k, v in p.items() if v is not None and v != ''}, 'tippecanoe': {'minzoom': z}, 'geometry': {'type': 'Point', 'coordinates': [round(x, 6), round(y, 6)]}}, ensure_ascii=False) + '\n')
# ---- trails with cards ----
far = lambda miles: 6 if (miles or 0) > 60 else 7 if (miles or 0) > 20 else 8              # the same steps are in view() of lands.js
rt = rd('regional', 'trails'); ft = rd('federal', 'trails'); TR = []
with open('land/way.geojsonl', 'w') as f:
    for r in rt.itertuples():
        TR.append(dict(id=r.id, name=r.name, kind='regional_trail', county=clean(r.county), city=clean(r.city), miles=round(float(r.miles), 1) if clean(r.miles) else None, url=clean(r.url), manager=clean(r.manager), access=r.access, at=[round(v, 5) for v in r.geometry.interpolate(.5, normalized=True).coords[0]], box=[round(v, 4) for v in r.geometry.bounds], src='regional', acres=None)); i = len(P) + len(TR) - 1; f.write(json.dumps({'type': 'Feature', 'properties': {'i': i, 'k': 'regional', 'n': r.name}, 'tippecanoe': {'minzoom': far(r.miles)}, 'geometry': mapping(r.geometry)}, ensure_ascii=False) + '\n')
    for r in gpd.read_file(f'{L}/trails/out/state_trails.gpkg').itertuples():
        long = max(r.geometry.geoms, key=lambda l: l.length); TR.append(dict(id=r.id, name=r.name, kind='state_trail', county=None, city=None, miles=r.miles, url='https://www.dnr.state.mn.us/state_trails/index.html', manager='Minnesota Department of Natural Resources', access='open', at=[round(v, 5) for v in long.interpolate(.5, normalized=True).coords[0]], box=[round(v, 4) for v in r.geometry.bounds], src='trails', acres=None)); i = len(P) + len(TR) - 1
        facts.setdefault('trails', {})[r.id] = {'activities': [u for u in (r.uses or '').split(', ') if u], 'trails': 'Paved.' if r.paved > .85 else 'About %d percent of it is paved.' % (round(r.paved * 20) * 5) if r.paved > .1 else 'Not paved.', 'notes': ['The length can include parts on roads and parts that are only planned. The state page shows what is finished.'] + ([] if r.uses else ['The state map does not say what this trail is open to. Several such trails in the north are made for snowmobiles, so look at the state page first.'])}
        f.write(json.dumps({'type': 'Feature', 'properties': {'i': i, 'k': 'state', 'n': r.name}, 'tippecanoe': {'minzoom': far(r.miles)}, 'geometry': mapping(r.geometry)}, ensure_ascii=False) + '\n')
    u = ft.geometry.union_all(); TR.append(dict(id='trail-north-country', name='North Country National Scenic Trail', kind='national_trail', county=None, city=None, miles=facts['federal']['trail-north-country'].get('official_miles') or round(float(ft.miles.sum())), url=facts['federal']['trail-north-country'].get('url'), manager='National Park Service', access='open', at=[round(v, 5) for v in u.geoms[0].interpolate(.5, normalized=True).coords[0]], box=[round(v, 4) for v in u.bounds], src='federal', acres=None)); i = len(P) + len(TR) - 1
    for r in ft.itertuples(): f.write(json.dumps({'type': 'Feature', 'properties': {'i': i, 'k': 'national', 'n': 'North Country Trail', **({'p': 1} if r.way == 'road' else {})}, 'tippecanoe': {'minzoom': 6}, 'geometry': mapping(r.geometry)}) + '\n')
A = P + TR
# ---- one way of writing dates and hours, and no words about files ----
MON = 'January|February|March|April|May|June|July|August|September|October|November|December'
def us(v):
    if isinstance(v, list): return [us(x) for x in v]
    if isinstance(v, dict): return {k: us(x) for k, x in v.items()}
    if not isinstance(v, str) or v.startswith('http'): return v
    v = re.sub(rf'\b(\d{{1,2}}) ({MON}) (\d{{4}})\b', r'\2 \1, \3', v); v = re.sub(rf'\b(\d{{1,2}}) ({MON})\b', r'\2 \1', v)
    v = re.sub(r'(?<=\d) ?([AaPp])\.?[Mm]\b\.?(?!\w)', lambda m: ' ' + m[1].lower() + '.m.', v); v = re.sub(r'\b(\d{1,2}):00 (?=[ap]\.m\.)', r'\1 ', v)
    return re.sub(r'\s*[^.!?]*\bseparate layer\b[^.!?]*[.!?]', '', v).strip()
# ---- facts ----
N = 96; chunk = [{} for _ in range(N)]
for i, p in enumerate(A):
    d = {k: v for k, v in (facts[p['src']].get(p['id']) or {}).items() if clean(v) is not None and k not in ('sources', 'checked', 'page_not_tested', 'web_page_not_tested', 'official_acres_from', 'official_miles_from', 'phone_note') or k == 'sources' and False}
    d = {k: v for k, v in ((k, us(v)) for k, v in d.items()) if clean(v) is not None}
    if isinstance(d.get('notes'), list): d['notes'] = [v for v in d['notes'] if v]
    s = facts[p['src']].get(p['id']) or {}
    for k in ('manager', 'url', 'type', 'play', 'address'):
        if p.get(k) and k not in d: d[k] = p[k]
    if s.get('sources'): d['sources'] = s['sources'][:6]
    if p['id'] in partof and partof[p['id']] in ids: d['part'] = ids[partof[p['id']]]
    if p['id'] in gate: e = gate[p['id']]; d['gate'] = [round(e.lon, 6), round(e.lat, 6)]
    if p['src'] == 'state': d['lots'] = [[round(r.lon, 6), round(r.lat, 6), clean(r.what) or ''] for r in lots[lots.id == p['id']].itertuples()][:40] or None
    if d.get('parking') and p['src'] == 'federal': d['lots'] = [[q['lon'], q['lat'], ' '.join(str(v) for v in (q.get('spaces') and f"{q['spaces']} spaces", q.get('surface')) if v)] for q in d.pop('parking')][:40]
    chunk[i % N][p['id']] = {k: v for k, v in d.items() if v is not None}
for n, c in enumerate(chunk): json.dump(c, open(f'{W}/f{n}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
nf = [];
for r in no.itertuples():
    d = {k: clean(getattr(r, k, None)) for k in ('text', 'park', 'manager', 'url', 'ages', 'surface', 'fence', 'restroom', 'fee', 'hours', 'season', 'phone', 'opened', 'size', 'note', 'theme', 'access')}; s = facts['playgrounds'].get(r.id) or {}
    for k in ('known_for', 'hours', 'phone', 'fee', 'restroom', 'surface', 'ages', 'opened', 'season', 'note', 'fence', 'size'):
        if clean(s.get(k)) and not d.get(k): d[k] = s[k]
    d['sources'] = [x['url'] if isinstance(x, dict) else x for x in s.get('sources', [])][:3]; d['tags'] = [w for w, f in (('for children of all abilities', r.inclusive), ('nature play', r.nature), ('very large', r.very_large)) if f == 1 or f is True]; nf.append({k: v for k, v in d.items() if v})
hours = {}
for q, r in zip(PG, al.itertuples()):
    h = (facts['playgrounds'].get(r.id) or {}).get('park_hours')
    if h: hours[len(hours)] = h; q.append(h)
json.dump({'play': PG, 'notable': nf}, open(f'{W}/play.json', 'w'), ensure_ascii=False, separators=(',', ':'))
co = sorted({p['county'] for p in A if p['county']}); ACC = ['open', 'restricted', 'closed', 'unknown']
# ---- what the search finds besides the names: activities, camping, animals, water ----
SAY = {}
for i, p in enumerate(A):
    s = facts[p['src']].get(p['id']) or {}; w = [str(x).lower() for x in s.get('activities') or []]
    if s.get('camping') and not re.match('no', str(s['camping']), re.I) and not any('camp' in x for x in w): w.append('camping')
    if s.get('campground') and 'camping' not in w: w.append('campground')
    if p.get('play') == 'yes' and not any('playground' in x for x in w): w.append('playground')
    w += [str(x).lower() for x in s.get('game') or []]
    if s.get('trout_stream'): w.append('trout')
    if p['kind'] == 'ama': w.append('fishing')
    if p['kind'] in ('wma', 'wpa') and s.get('hunting') and not re.match('(no|closed)', str(s['hunting']), re.I): w.append('hunting')
    if w: SAY[i] = ', '.join(dict.fromkeys(w))
json.dump(SAY, open(f'{W}/say.json', 'w'), ensure_ascii=False, separators=(',', ':'))
index = {'alias': [[n, ids[i]] for n, i in ALIAS if i in ids and n != P[ids[i]]['name']], 'kinds': KINDS, 'counties': co, 'n': N, 'places': [[p['id'], p['name'], KINDS.index(p['kind']), co.index(p['county']) if p['county'] else -1, p['city'] or '', p['at'][0], p['at'][1], (round(p['acres']) if p['acres'] is not None and p['acres'] >= 10 else round(p['acres'], 1) if p['acres'] is not None else (p.get('miles') or 0)), ACC.index(p['access']) if p['access'] in ACC else 3, *p['box']] for p in A]}
json.dump(index, open(f'{W}/index.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(FIX), 'corrections,', len(FIX) - len(used), 'not used:', [c for n, c in enumerate(FIX) if n not in used][:8])
print(len(P), 'places,', len(TR), 'trails,', len(PG), 'playgrounds,', len(spots), 'spots;', {f: os.path.getsize(f'{W}/{f}') // 1000 for f in ('index.json', 'play.json', 'f0.json')}, 'kB; facts', sum(os.path.getsize(f'{W}/f{n}.json') for n in range(N)) // 1000, 'kB')
a = [T, '-q', '-f', '-P', '-e', 'land/tiles', '-Z5', '-z13', '--no-tile-compression', '--no-feature-limit', '--no-tile-size-limit', '--full-detail=13', '--simplification=4', '--simplify-only-low-zooms', '--no-tiny-polygon-reduction', '--detect-shared-borders', '--buffer=6', '-r1']
for n in ('land', 'name', 'spot', 'way', 'shut'): a += ['-L', json.dumps({'file': f'land/{n}.geojsonl', 'layer': n})]
subprocess.run(a, check=True); by = {}
for d, _, fs in os.walk('land/tiles'):
    for x in fs:
        if x.endswith('.pbf'): by.setdefault(int(d.split('/')[-2]), []).append(len(zlib.compress(open(f'{d}/{x}', 'rb').read(), 9)))
for z in sorted(by): print('zoom', z, len(by[z]), 'tiles', round(sum(by[z]) / 1e6, 2), 'MB, largest', max(by[z]) // 1000, 'kB')
print('all', round(sum(map(sum, by.values())) / 1e6, 1), 'MB')
