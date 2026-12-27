# Heights of all Minnesota (and 12 km around): public "terrain tiles" on Amazon's open data store, zoom 12, about 27 metres a point
import sys, os, math, json, threading, queue, time, requests
from shapely.geometry import shape, box; from shapely.ops import transform; from shapely.prepared import prep
g = json.load(open('../lands/playgrounds/raw/osm/slice_request.json'))['RegionData']; g = shape(g); b = transform(lambda x, y: (x * .69, y), g).buffer(.12); b = prep(transform(lambda x, y: (x / .69, y), b)); Z = 12; n = 2 ** Z
ty = lambda lat: (0.5 - math.log((1 + math.sin(math.radians(lat))) / (1 - math.sin(math.radians(lat)))) / (4 * math.pi)) * n; lon = lambda x: x / n * 360 - 180; lat = lambda y: math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n))))
x0, y0, x1, y1 = g.bounds; jobs = queue.Queue(); all_ = []
for x in range(int((x0 - .3 + 180) / 360 * n), int((x1 + .3 + 180) / 360 * n) + 1):
    for y in range(int(ty(y1 + .2)), int(ty(y0 - .2)) + 1):
        if b.intersects(box(lon(x), lat(y + 1), lon(x + 1), lat(y))): all_.append((x, y))
for t in all_:
    if not os.path.exists(f'dem/t12/{t[0]}_{t[1]}.png'): jobs.put(t)
print(len(all_), 'tiles,', jobs.qsize(), 'to fetch', flush=True); bad = []; got = [0, 0]
def work():
    s = requests.Session(); s.headers['User-Agent'] = 'map-data-fetch/1.0'
    while True:
        try: x, y = jobs.get_nowait()
        except queue.Empty: return
        for k in range(5):
            try:
                r = s.get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png', timeout=40)
                if r.status_code == 200: open(f'dem/t12/{x}_{y}.png.part', 'wb').write(r.content); os.replace(f'dem/t12/{x}_{y}.png.part', f'dem/t12/{x}_{y}.png'); got[0] += 1; got[1] += len(r.content); break
                if r.status_code in (403, 404): bad.append((x, y, r.status_code)); break
            except Exception as e: err = e
            time.sleep(1.5 * 2 ** k)
        else: bad.append((x, y, 'failed'))
t0 = time.time(); th = [threading.Thread(target=work) for _ in range(10)]; [t.start() for t in th]
while any(t.is_alive() for t in th): time.sleep(15); print(got[0], 'tiles', round(got[1] / 1e6), 'MB', round(time.time() - t0), 's, left', jobs.qsize(), flush=True)
print('done, not there:', bad[:10], len(bad))
