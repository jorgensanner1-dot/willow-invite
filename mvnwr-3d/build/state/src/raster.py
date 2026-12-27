# Ground heights and hill shading for all Minnesota: python raster.py dem|relief      from dem/t12 (27 m a point, Minnesota), dem/t10 (106 m, wide surroundings)
import sys, os, io, math, time, numpy as np, concurrent.futures as cf; from PIL import Image; from scipy import ndimage
sys.path.insert(0, '/home/user/willow-invite/mvnwr-3d/build/raster'); import shade as S
OUT = 'ras'; NZ = 256
def png(z, x, y):
    p = f'dem/t{z}/{x}_{y}.png'
    if not os.path.exists(p): return None
    a = np.asarray(Image.open(p).convert('RGB'), np.float32); return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
def wide(z, x, y, n):
    """heights of any square from the coarse set: tile (z,x,y) as n x n points"""
    for Z in (10, 7, 5):
        s = 2 ** (z - Z) if z >= Z else None; k = 2 ** max(0, Z - z)
        if s is None and k > 8: continue
        if z >= Z:
            X, Y = x // s, y // s; a = None; big = np.full((768, 768), np.nan, np.float32)
            for j in (-1, 0, 1):
                for i in (-1, 0, 1):
                    t = png(Z, X + i, Y + j)
                    if t is not None: big[(j + 1) * 256:(j + 2) * 256, (i + 1) * 256:(i + 2) * 256] = t
            if np.isnan(big[256:512, 256:512]).any(): continue
            if np.isnan(big).any(): big = np.where(np.isnan(big), np.nanmean(big), big)
            u = 256 + (x % s + (np.arange(n) + .5) / n) * 256 / s - .5; v = 256 + (y % s + (np.arange(n) + .5) / n) * 256 / s - .5
            return ndimage.map_coordinates(big, np.meshgrid(v, u, indexing='ij'), order=1).astype(np.float32)
        big = np.full((k * 256, k * 256), np.nan, np.float32)
        for j in range(k):
            for i in range(k):
                t = png(Z, x * k + i, y * k + j)
                if t is not None: big[j * 256:(j + 1) * 256, i * 256:(i + 1) * 256] = t
        if np.isnan(big).any(): continue
        return np.asarray(Image.fromarray(big).resize((n, n), Image.BOX if n <= k * 256 else Image.BILINEAR), np.float32)
    return np.full((n, n), 250, np.float32)
from functools import lru_cache
@lru_cache(260)
def fine(x, y): return png(12, x, y)
def part(z, x, y):
    """one 512 x 512 tile"""
    k = 2 ** (12 - z); n = 256 * k // 2 if False else None; w = wide(z, x, y, 512); out = w.copy()
    if z > 11: return out
    cell = 512 // k if k <= 512 else 0
    got = 0
    if cell < 2: return out
    for j in range(k):
        for i in range(k):
            t = fine(x * k + i, y * k + j)
            if t is None: continue
            f = 256 // cell if cell <= 256 else None; out[j * cell:(j + 1) * cell, i * cell:(i + 1) * cell] = t.reshape(cell, f, cell, f).mean((1, 3)); got += 1
    return out
def window(z, x, y, pad):
    c = part(z, x, y); b = np.empty((512 + 2 * pad,) * 2, np.float32); b[:] = np.nan; n = 2 ** z
    for j in (-1, 0, 1):
        for i in (-1, 0, 1):
            t = c if not (i or j) else part_c(z, x + i, y + j); y0, x0 = pad + j * 512, pad + i * 512; a, e = max(0, y0), min(b.shape[0], y0 + 512); f, g = max(0, x0), min(b.shape[1], x0 + 512); b[a:e, f:g] = t[a - y0:e - y0, f - x0:g - x0]
    return b
@lru_cache(40)
def part_c(z, x, y): return part(z, x, y)
ZF = {11: 2.6, 10: 3.5, 9: 5.0, 8: 7.5, 7: 11.0, 6: 16.0, 5: 22.}; STEP = {5: 1., 6: 1., 7: 1., 8: 1., 9: .5, 10: 1., 11: 1.}; FL = .06; PAD = 40
def strength(h, cell, z):
    h = ndimage.gaussian_filter(h, .6); s = 0
    for az, w in ((315, .56), (270, .16), (0, .14), (225, .14)): s = s + w * S.hill(h, cell, az, 42, ZF[z])
    o = np.tanh((h - ndimage.gaussian_filter(h, 12)) / (9. * (1.35 ** (13 - z)))); dk = np.clip(1 - s, 0, 1) * .86 + np.clip(-o, 0, 1) * .10; lt = np.clip(s - 1, 0, 1) * .42 + np.clip(o, 0, 1) * .03
    return np.clip(FL + dk * (1 - FL) - lt, 0, .92)
def one(a):
    what, z, x, y = a; b = io.BytesIO(); p = f'{OUT}/{what}/{z}/{x}_{y}.' + ('webp' if what == 'dem' else 'avif')
    if os.path.exists(p): return z, os.path.getsize(p)
    if what == 'dem':
        h = ndimage.gaussian_filter(window(z, x, y, 4), 1.1 if z < 10 else .6)[4:-4, 4:-4]; q = (np.round((h - 100) / STEP[z]) * STEP[z] * 4).astype(np.int32).clip(0, 65535); Image.fromarray(np.dstack([q >> 8, q & 255, q * 0]).astype(np.uint8)).save(b, 'WEBP', lossless=True, quality=100 if z < 10 else 80, method=6 if z < 10 else 4, exact=True)
    else:
        h = window(z, x, y, PAD); lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (y + .5) / 2 ** z)))); cell = 40075016.7 / 2 ** z / 512 * math.cos(math.radians(lat)); q = (strength(h, cell, z)[PAD:-PAD, PAD:-PAD] * 255 + .5).astype(np.uint8)
        if q.max() - q.min() < 3: return z, 0
        Image.fromarray(q, 'L').save(b, 'AVIF', quality=45, speed=6, max_threads=1)
    open(p + '.part', 'wb').write(b.getvalue()); os.replace(p + '.part', p); return z, b.tell()
if __name__ == '__main__':
    what, zs = sys.argv[1], [int(z) for z in sys.argv[2].split(',')]; have = {tuple(map(int, f[:-4].split('_'))) for f in os.listdir('dem/t12') if f.endswith('.png')}; jobs = []; t0 = time.time()
    for z in zs:
        os.makedirs(f'{OUT}/{what}/{z}', exist_ok=True); k = 2 ** (12 - z); tl = {(x // k, y // k) for x, y in have}
        if z < (10 if what == 'dem' else 9): n = 2 ** z; a = lambda lon: int((lon + 180) / 360 * n); c = lambda lat: int((.5 - math.log((1 + math.sin(math.radians(lat))) / (1 - math.sin(math.radians(lat)))) / 4 / math.pi) * n); w = (-106, -81, 54, 38) if z < 7 and what == 'dem' else (-97.4, -89.3, 49.5, 43.35); tl |= {(x, y) for x in range(a(w[0]), a(w[1]) + 1) for y in range(c(w[2]), c(w[3]) + 1)}
        if what == 'dem' and z == 11:                                                      # only where the ground is steep: the bluffs of the Mississippi and St. Croix, the North Shore, the Iron Range
            def rough(t):
                a = png(12, 2 * t[0], 2 * t[1]); q = [png(12, 2 * t[0] + i, 2 * t[1] + j) for i in (0, 1) for j in (0, 1)]; q = [b for b in q if b is not None]
                return max((np.percentile(np.abs(b - ndimage.uniform_filter(b, 41)), 90) for b in q), default=0)
            with cf.ThreadPoolExecutor(4) as ex: r = dict(zip(sorted(tl), ex.map(rough, sorted(tl))))
            best = sorted(tl, key=lambda t: -r[t])[:int(os.environ.get('MOST', 360))]; print('steep tiles', len(best), 'from', round(r[best[0]], 1), 'to', round(r[best[-1]], 1), 'm', flush=True); tl = set(best)
        jobs += [(what, z, x, y) for x, y in sorted(tl)]
    print(len(jobs), 'tiles', flush=True); S_ = {}
    with cf.ProcessPoolExecutor(int(os.environ.get('JOBS', 3))) as ex:
        for z, n in ex.map(one, jobs, chunksize=6): S_.setdefault(z, []).append(n)
    for z in sorted(S_): print(what, z, len(S_[z]), 'tiles', round(np.mean(S_[z]) / 1024, 1), 'KB', round(sum(S_[z]) / 1e6, 2), 'MB')
    print(round(time.time() - t0), 's')
