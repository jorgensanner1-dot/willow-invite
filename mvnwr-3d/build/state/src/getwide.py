# coarse heights of the wide surroundings, so that the ground has no edge
import os, math, requests, concurrent.futures as cf
s = requests.Session(); s.headers['User-Agent'] = 'map-data-fetch/1.0'; a = lambda lon, n: int((lon + 180) / 360 * n); c = lambda lat, n: int((.5 - math.log((1 + math.sin(math.radians(lat))) / (1 - math.sin(math.radians(lat)))) / 4 / math.pi) * n); J = []
for z, (w, so, e, no) in {10: (-98.6, 42.4, -88.2, 50.3), 7: (-106, 37, -81, 55), 5: (-125, 25, -60, 62)}.items():
    os.makedirs(f'dem/t{z}', exist_ok=True); n = 2 ** z; J += [(z, x, y) for x in range(a(w, n), a(e, n) + 1) for y in range(c(no, n), c(so, n) + 1) if not os.path.exists(f'dem/t{z}/{x}_{y}.png')]
def get(t):
    z, x, y = t
    for k in range(5):
        try:
            r = s.get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', timeout=40)
            if r.status_code == 200: open(f'dem/t{z}/{x}_{y}.png', 'wb').write(r.content); return len(r.content)
        except Exception: pass
    return 0
with cf.ThreadPoolExecutor(8) as ex: g = list(ex.map(get, J))
print(len(J), 'tiles', sum(g) // 1000000, 'MB, failed', g.count(0))
