"""3D ground for z13, z14, z15 from the 1 m model (USGS 3DEP): lossless WebP, metres = red*64 + green*0.25 + blue*0.25/256 + 100.
Height steps follow the slope: fine on flat ground, where a step would show, coarser on slopes. Towards the outer edge of a zone the heights
flow into those of the next coarser level as the app stretches it, so that no step remains.  usage: build_dem_fine.py 13|14|15"""
from relief_lib import *
from old_tiles import *
import concurrent.futures as cf, time
PAD = 24; EDGE = 48                                                 # pixels over which the zone edge is blended
STEP = {13: (128, (.10, .40)), 14: (64, (.05, .15)), 15: (64, (.08, .25))}   # finest step in 1/1024 m; slopes in m per pixel above which it doubles
def zone(z): return set(rd("detail15.txt")) if z == 15 else set(rd("detail14.txt")) if z == 14 else {(x//2, y//2) for x, y in rd("detail14.txt")}
def smooth(h, z): return ndimage.gaussian_filter(calm_plane(h, 2, .10), .7) if z == 15 else ndimage.gaussian_filter(h, .9 if z == 14 else 1.0)
def steps(h, z):
    base, lims = STEP[z]; g = ndimage.gaussian_filter(np.hypot(ndimage.sobel(h, 0)/8, ndimage.sobel(h, 1)/8), 1.5); s = np.full(h.shape, base, np.int64)
    for l in lims: s = np.where(g > l, s*2, s)
    return s
Z = {}; T = {}
def one(a):
    z, x, y = a
    if z not in Z: Z[z] = zone(z); T[z] = Tiles("dem", FINE, OLD)
    h = smooth(m15(z, x, y, PAD), z).astype(np.float64); s = steps(h, z)[PAD:-PAD, PAD:-PAD]; h = h[PAD:-PAD, PAD:-PAD]; w = feather(x, y, Z[z], EDGE)
    if w.min() < 1: b = T[z].smooth(z, x, y, z-1); h = b+w*(h-b)
    u = (np.round((h-100)*1024/s).astype(np.int64)*s).clip(0, (1 << 24)-1); f = io.BytesIO()
    Image.fromarray(np.dstack([(u >> 16).astype(np.uint8), (u >> 8 & 255).astype(np.uint8), (u & 255).astype(np.uint8)])).save(f, "WEBP", lossless=True, quality=90, method=5)
    d = f"{FINE}/dem/{z}"; os.makedirs(d, exist_ok=True); open(f"{d}/{x}_{y}.webp", "wb").write(f.getvalue()); return f.tell()
if __name__ == "__main__":
    z = int(sys.argv[1]); J = sorted(zone(z), key=lambda k: (k[0] >> (z-13), k[1] >> (z-13), k)); t = time.time(); n = []
    with cf.ProcessPoolExecutor(2) as ex:
        for i, b in enumerate(ex.map(one, [(z, *k) for k in J], chunksize=4), 1):
            n.append(b)
            if i % 50 == 0: print(i, f"{time.time()-t:.0f}s", flush=True)
    print(f"z{z}: {len(n)} tiles, mean {np.mean(n)/1024:.1f} KB, max {max(n)/1024:.0f} KB, {sum(n)/1e6:.2f} MB, {time.time()-t:.0f}s")
