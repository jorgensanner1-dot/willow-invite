# Finer ground for the state parks, recreation areas and the national park units: shading at zoom 12 and 13 (6.8 m a point), heights at zoom 12 (14 m a point)
import os, io, sys, math, time, numpy as np, requests, concurrent.futures as cf, pyogrio, shapely; from PIL import Image; from scipy import ndimage
sys.argv = ['x']; exec(open('src/raster.py').read().split("if __name__ == '__main__'")[0]); ZF.update({12: 2.0, 13: 1.6}); os.makedirs('dem/t14', exist_ok=True)
def tiles(z, geoms):
    n = 2 ** z; out = set()
    for g in geoms:
        w, s, e, b = g.bounds; fx = lambda lon: (lon + 180) / 360 * n; fy = lambda lat: (.5 - math.log((1 + math.sin(math.radians(lat))) / (1 - math.sin(math.radians(lat)))) / 4 / math.pi) * n
        for x in range(int(fx(w)), int(fx(e)) + 1):
            for y in range(int(fy(b)), int(fy(s)) + 1):
                l = lambda X, Y: (X / n * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * Y / n)))))
                if g.intersects(shapely.box(*l(x, y + 1), *l(x + 1, y))): out.add((x, y))
    return out
def geoms():
    s = pyogrio.read_dataframe('../lands/state/out/state.gpkg', layer='state'); s = s[s.kind.isin(['state_park', 'state_rec', 'state_wayside'])]; f = pyogrio.read_dataframe('../lands/federal/out/federal.gpkg', layer='federal'); f = f[f.kind.isin(['national_monument'])]
    g = list(s.to_crs(26915).geometry.buffer(350).to_crs(4326)) + list(f.to_crs(26915).geometry.buffer(350).to_crs(4326)); return [p for q in g for p in getattr(q, 'geoms', [q])]
S14 = requests.Session(); S14.headers['User-Agent'] = 'map-data-fetch/1.0'
def fetch(t):
    p = f'dem/t14/{t[0]}_{t[1]}.png'
    if os.path.exists(p): return 0
    for k in range(5):
        try:
            r = S14.get(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/14/{t[0]}/{t[1]}.png', timeout=40)
            if r.status_code == 200: open(p, 'wb').write(r.content); return len(r.content)
        except Exception: time.sleep(1)
    return -1
@lru_cache(300)
def t14(x, y): return png(14, x, y)
def coarse(z, x, y):
    """512 x 512 from the 27 m heights"""
    k = 2 ** (z - 12); X, Y = x // k, y // k; big = np.full((768, 768), np.nan, np.float32)
    for j in (-1, 0, 1):
        for i in (-1, 0, 1):
            t = fine(X + i, Y + j)
            if t is not None: big[(j + 1) * 256:(j + 2) * 256, (i + 1) * 256:(i + 2) * 256] = t
    if np.isnan(big[256:512, 256:512]).any(): return wide(z, x, y, 512)
    big = np.where(np.isnan(big), np.nanmean(big), big); u = 256 + (x % k + (np.arange(512) + .5) / 512) * 256 / k - .5; v = 256 + (y % k + (np.arange(512) + .5) / 512) * 256 / k - .5
    return ndimage.map_coordinates(big, np.meshgrid(v, u, indexing='ij'), order=1).astype(np.float32)
@lru_cache(60)
def part2(z, x, y):
    k = 2 ** (14 - z); c = 512 // k; out = None
    for j in range(k):
        for i in range(k):
            t = t14(x * k + i, y * k + j)
            if t is None: continue
            if out is None: out = coarse(z, x, y).copy()
            f = 256 // c; out[j * c:(j + 1) * c, i * c:(i + 1) * c] = t.reshape(c, f, c, f).mean((1, 3))
    return out if out is not None else coarse(z, x, y)
def window2(z, x, y, pad):
    b = np.empty((512 + 2 * pad,) * 2, np.float32)
    for j in (-1, 0, 1):
        for i in (-1, 0, 1): t = part2(z, x + i, y + j); y0, x0 = pad + j * 512, pad + i * 512; a, e = max(0, y0), min(b.shape[0], y0 + 512); f, g = max(0, x0), min(b.shape[1], x0 + 512); b[a:e, f:g] = t[a - y0:e - y0, f - x0:g - x0]
    return b
def make2(a):
    what, z, x, y = a; b = io.BytesIO(); p = f'{OUT}/{what}/{z}/{x}_{y}.' + ('webp' if what == 'dem' else 'avif')
    if what == 'dem': h = ndimage.gaussian_filter(window2(z, x, y, 4), .8)[4:-4, 4:-4]; q = (np.round(h - 100) * 4).astype(np.int32).clip(0, 65535); Image.fromarray(np.dstack([q >> 8, q & 255, q * 0]).astype(np.uint8)).save(b, 'WEBP', lossless=True, quality=80, method=4, exact=True)
    else:
        h = window2(z, x, y, PAD); lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (y + .5) / 2 ** z)))); cell = 40075016.7 / 2 ** z / 512 * math.cos(math.radians(lat)); q = (strength(ndimage.gaussian_filter(h, .5), cell, z)[PAD:-PAD, PAD:-PAD] * 255 + .5).astype(np.uint8); Image.fromarray(q, 'L').save(b, 'AVIF', quality=48, speed=6, max_threads=1)
    open(p, 'wb').write(b.getvalue()); return what, z, b.tell()
if __name__ == '__main__':
    t0 = time.time(); G = geoms(); A = tiles(13, G); B = {(x >> 1, y >> 1) for x, y in A}; need = {(2 * x + i, 2 * y + j) for x, y in A for i in (0, 1) for j in (0, 1)}; print(len(A), 'tiles at zoom 13,', len(B), 'at 12,', len(need), 'to fetch', flush=True)
    with cf.ThreadPoolExecutor(8) as ex: r = list(ex.map(fetch, sorted(need)))
    print('fetched', sum(v for v in r if v > 0) // 1000000, 'MB, failed', sum(v < 0 for v in r), round(time.time() - t0), 's', flush=True)
    for w, z in (('relief', 12), ('relief', 13), ('dem', 12)): os.makedirs(f'{OUT}/{w}/{z}', exist_ok=True)
    jobs = [('relief', 13, *t) for t in sorted(A)] + [('relief', 12, *t) for t in sorted(B)] + [('dem', 12, *t) for t in sorted(B)]; s = {}
    with cf.ProcessPoolExecutor(2) as ex:
        for w, z, n in ex.map(make2, jobs, chunksize=4): s.setdefault((w, z), []).append(n)
    for k, v in s.items(): print(k, len(v), 'tiles', round(sum(v) / 1e6, 2), 'MB')
    print(round(time.time() - t0), 's')
