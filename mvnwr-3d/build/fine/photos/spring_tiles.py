"""Spring photo tiles (AVIF, 512 px, Web Mercator).   spring_tiles.py <zoom> [<zoom> ...] [--near lon lat metres] [--out folder]
Sources: the blocks made by fetch_utm.py, on the photo's own grid. Colours are made on the source pixels, then the picture is moved to the tile grid."""
import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from spring_look import *
from spring_fill import Fill
import functools, math, time, rasterio, rasterio.features, pyproj, concurrent.futures as cf
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_origin
sys.path.insert(0, W+"/work/raster"); import domain as D
MET, FSA = (415738.5, 5031724.8, .3), (182228.804772, 5478533.988642, .6)                # corner and pixel of the two photos
FROM = {18: (1, 1), 17: (1, 1), 16: (1, 1), 15: (2, 1), 14: (4, 2), 13: (8, 4), 12: (16, 8), 11: (32, 16), 10: (64, 32)}      # zoom -> reduction of the spring and of the summer photo
SIDE = {1: 1920}
QUAL = {10: 54, 11: 54, 12: 54, 13: 54, 14: 54, 15: 54, 16: 56, 17: 62, 18: 68}
SHARP = {18: (.9, .55), 17: (.7, .35), 16: (.7, .30), 15: (.7, .25), 14: (.7, .25), 13: (.7, .2), 12: (.7, .2), 11: (.7, .2), 10: (.7, .2)}      # radius px, amount
PAD = 8
@functools.lru_cache(7)
def block(layer, f, bx, by):
    p = f"{RAW}/{layer}/L{f}/{bx}_{by}.tif"; return rasterio.open(p).read().transpose(1, 2, 0) if os.path.exists(p) else None
def window(layer, f, c0, r0, h, w):
    n = 1920 if f == 1 and layer != "fsa2025" else 3840; a = np.zeros((h, w, 3), np.uint8); has = np.zeros((h, w), bool)
    for by in range(r0//n, (r0+h-1)//n+1):
        for bx in range(c0//n, (c0+w-1)//n+1):
            b = block(layer, f, bx, by)
            if b is None: continue
            y0, y1, x0, x1 = max(r0, by*n), min(r0+h, by*n+n), max(c0, bx*n), min(c0+w, bx*n+n); a[y0-r0:y1-r0, x0-c0:x1-c0] = b[y0-by*n:y1-by*n, x0-bx*n:x1-bx*n]; has[y0-r0:y1-r0, x0-c0:x1-c0] = True
    return a, has
class Maker:
    def __init__(s): s.F, s.G, s.A, s.C = Fields(), Fill(), np.load(HERE+"/alpha.npy"), np.load(HERE+"/cover.npy"); s.tr = pyproj.Transformer.from_crs(3857, 26915, always_xy=True); s.lakes = None
    def water(s, X, Y, px, N):
        """share of standing water in every pixel (water layer of the map), for the summer filling: algae would come out sand-coloured"""
        if s.lakes is None:
            import geopandas as gpd; g = gpd.read_file(W+"/out/vec/water.gpkg").to_crs(3857); g = g[(g.kind != "river") & (g.acres > 3)]; s.lakes = g.geometry.reset_index(drop=True); s.lsi = s.lakes.sindex
        from shapely.geometry import box; q = [s.lakes[i] for i in s.lsi.query(box(X, Y-N*px, X+N*px, Y), predicate="intersects")]
        if not q: return None
        return ndimage.gaussian_filter(rasterio.features.rasterize(q, out_shape=(N, N), transform=from_origin(X, Y, px, px), dtype="uint8").astype(np.float32), .8)
    def alpha(s, x, y): return ndimage.map_coordinates(s.A, [(CY1-y)/CR-.5, (x-CX0)/CR-.5], order=1, mode="nearest")
    def source(s, grid, layer, f, ux, uy, look, half):
        """toned piece of a photo that covers the mesh, with its transform; half: average 2 x 2 pixels first (changes the mean colour by less than half a grey level)"""
        ox, oy, px = grid; px *= f; m = 16; c0, c1 = math.floor((ux.min()-ox)/px)-m, math.ceil((ux.max()-ox)/px)+m; r0, r1 = math.floor((oy-uy.max())/px)-m, math.ceil((oy-uy.min())/px)+m
        if half: c0, r0 = c0//2*2, r0//2*2; c1, r1 = c0+(c1-c0+1)//2*2, r0+(r1-r0+1)//2*2
        a, has = window(layer, f, c0, r0, r1-r0, c1-c0); x0, y1 = ox+c0*px, oy-r0*px
        if half: a = (a[::2, ::2].astype(np.float32)+a[1::2, ::2]+a[::2, 1::2]+a[1::2, 1::2])/4; has = has[::2, ::2] & has[1::2, 1::2]; px *= 2
        return look(a, x0, y1, px), has, from_origin(x0, y1, px, px)
    def picture(s, z, x, y, n):
        """float picture of n x n tiles with PAD more pixels on each side"""
        b0, b1 = D.bounds(z, x, y+n-1), D.bounds(z, x+n-1, y); px = D.span(z)/512; X, Y = b0[0]-PAD*px, b1[3]+PAD*px; N = 512*n+2*PAD; dst = from_origin(X, Y, px, px)
        k = 33; gx, gy = np.meshgrid(np.linspace(X, X+N*px, k), np.linspace(Y, Y-N*px, k)); ux, uy = s.tr.transform(gx, gy); al = s.alpha(ux, uy)
        def move(a, t): o = np.zeros((3, N, N), np.float32); reproject(a.transpose(2, 0, 1), o, src_transform=t, src_crs="EPSG:26915", dst_transform=dst, dst_crs="EPSG:3857", resampling=Resampling.lanczos, num_threads=1, tolerance=.05); return o.transpose(1, 2, 0)
        f, g = FROM[z]; o = None
        whole = al.min() > .999
        if al.max() > 0:
            a, has, t = s.source(MET, "met25", f, ux, uy, lambda a, x0, y1, p: spring(a, x0, y1, p, s.F, .9 if p < .4 else .6), z < 17)
            if whole: o = move(a, t)
            else:                                                     # the white area outside the photo must not leak in when the picture is reduced
                h, w = a.shape[:2]; r = np.clip(((CY1-(t.f+(np.arange(h)+.5)*t.e))/CR).astype(int), 0, NY-1); c = np.clip(((t.c+(np.arange(w)+.5)*t.a-CX0)/CR).astype(int), 0, NX-1); m = (s.C[r][:, c] & has).astype(np.float32)[..., None]
                k = move(np.repeat(m, 3, -1), t); o = move(a*m, t)/np.maximum(k, .05)
        if not whole:
            def look(a, x0, y1, p): h, w = a.shape[:2]; yy, xx = np.meshgrid(np.linspace(y1, y1-h*p, max(3, int(h*p/230)+2)), np.linspace(x0, x0+w*p, max(3, int(w*p/230)+2)), indexing="ij"); return s.G.look(a, xx, yy)
            lake = s.water(X, Y, px, N)
            q, has, t = s.source(FSA, "fsa2025", g, ux, uy, look, True); q = move(q, t); m = N//max(1, int(15/(px*.71)))+1;                # mesh of the blend mask: about 15 m
            hx, hy = np.meshgrid(np.linspace(X, X+N*px, m), np.linspace(Y, Y-N*px, m)); w = stretch(s.alpha(*s.tr.transform(hx, hy)).astype(np.float32), N, N)[..., None]
            if lake is not None: l = np.clip((q@LUMA-95)*.22, -12, 26)[..., None]; q = q*(1-lake[..., None])+(np.array([57, 70, 78], np.float32)+l)*lake[..., None]
            o = q if o is None else o*w+q*(1-w)
        r, amt = SHARP[z]
        if amt: l = o@LUMA; d = l-ndimage.gaussian_filter(l, r, truncate=3); o = o+(np.sign(d)*np.maximum(np.abs(d)-1., 0)*amt)[..., None]
        return o
MORE = False                                                                              # --more: the tiles of more<z>.txt (made by zone_more.py) in place of the first zone
def tiles(z, near=None):
    if MORE: return {tuple(map(int, l.split())) for l in open(f"{HERE}/more{z}.txt")}
    rd = lambda p: {tuple(map(int, l.split())) for l in open(p)}; R = W+"/work/raster/"
    d16 = rd(R+"detail16.txt") | rd(R+"near16.txt")                                       # the 18 tiles of near16 outside detail16 too, so that level 18 has its larger ones
    T = set(D.domain_tiles(z)) if z <= 12 else rd(HERE+"/list13.txt") if z == 13 else rd(R+"detail14.txt") if z == 14 else rd(R+"detail15.txt") if z == 15 else d16 if z == 16 else \
        {(x*2+i, y*2+j) for x, y in d16 for i in (0, 1) for j in (0, 1)} if z == 17 else {(x*4+i, y*4+j) for x, y in rd(R+"near16.txt") for i in range(4) for j in range(4)}
    if near:
        x, y = D.merc(near[0], near[1]); r = near[2]/math.cos(math.radians(near[1])); T = {t for t in T if (lambda b: b[0] < x+r and b[2] > x-r and b[1] < y+r and b[3] > y-r)(D.bounds(z, *t))}
    return T
def encode(a, q): b = io.BytesIO(); Image.fromarray(a).save(b, "AVIF", quality=q, speed=6, subsampling="4:2:0", max_threads=1); return b.getvalue()
MK = None
def job(k):
    global MK
    if MK is None: MK = Maker()
    z, bx, by, n, want, out = k; o = MK.picture(z, bx*n, by*n, n).clip(0, 255); o = (o+.5).astype(np.uint8); res = []
    for x, y in want:
        c, r = PAD+(x-bx*n)*512, PAD+(y-by*n)*512; d = encode(o[r:r+512, c:c+512], QUAL[z]); save(f"{out}/{z}/{x}_{y}.avif", d); res.append(len(d))
    return z, res
if __name__ == "__main__":
    a = sys.argv[1:]; near = None; out = OUT+"/spring"; todo = []
    while a:
        v = a.pop(0)
        if v == "--more": MORE = True
        elif v == "--near": near = [float(a.pop(0)) for _ in range(3)]
        elif v == "--out": out = a.pop(0)
        else: todo.append(int(v))
    t = time.time()
    with cf.ProcessPoolExecutor(2) as ex:
        for z in todo:
            n = {18: 8, 17: 4}.get(z, 2); G = {}
            for x, y in tiles(z, near):
                if not os.path.exists(f"{out}/{z}/{x}_{y}.avif"): G.setdefault((x//n, y//n), []).append((x, y))
            jobs = [(z, *k, n, sorted(v), out) for k, v in sorted(G.items())]; S_ = []
            for i, (_, r) in enumerate(ex.map(job, jobs), 1):
                S_ += r
                if i % 20 == 0 or i == len(jobs): print(f"z{z} {i}/{len(jobs)} tiles {len(S_)} mean {np.mean(S_)/1024:.1f} KB sum {sum(S_)/1e6:.1f} MB {time.time()-t:.0f}s", flush=True)
