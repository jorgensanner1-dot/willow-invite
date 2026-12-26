"""More tiles for the summer photo theme "aerial" (fsa2025), with the colour steps of build_aerial.py (imported, not copied).
 16: tiles of detail16.txt that do not exist yet, from the same downloads (img_z16) as the old ones
 17: the children of detail16.txt, from the photo's own pixels (0.6 m, fetch_utm.py fsa2025_all 1 3 1920 16 detail16.txt), moved to the tile grid with a Lanczos filter
usage: aerial_fine.py 16|17 [--near lon lat metres] [--out folder]"""
import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from spring_tiles import *
import build_aerial as BA                                                # in work/raster; only its functions are used
def enc(a): b = io.BytesIO(); Image.fromarray(BA.tone(a).clip(0, 255).astype(np.uint8)).save(b, "AVIF", quality=BA.Q, speed=5, subsampling="4:2:0", max_threads=1); return b.getvalue()
_tr = pyproj.Transformer.from_crs(3857, 26915, always_xy=True)
def raw17(x, y, n):
    """n x n tiles of level 17 as float picture, from the photo's own pixels"""
    b0, b1 = D.bounds(17, x, y+n-1), D.bounds(17, x+n-1, y); px = D.span(17)/512; N = 512*n; gx, gy = np.meshgrid(np.linspace(b0[0], b1[2], 17), np.linspace(b0[1], b1[3], 17)); ux, uy = _tr.transform(gx, gy)
    ox, oy, p = FSA; m = 6; c0, c1 = math.floor((ux.min()-ox)/p)-m, math.ceil((ux.max()-ox)/p)+m; r0, r1 = math.floor((oy-uy.max())/p)-m, math.ceil((oy-uy.min())/p)+m; a, has = window("fsa2025_all", 1, c0, r0, r1-r0, c1-c0)
    o = np.zeros((3, N, N), np.float32); reproject(a.transpose(2, 0, 1).astype(np.float32), o, src_transform=from_origin(ox+c0*p, oy-r0*p, p, p), src_crs="EPSG:26915", dst_transform=from_origin(b0[0], b1[3], px, px), dst_crs="EPSG:3857", resampling=Resampling.lanczos, num_threads=1, tolerance=.05); return o.transpose(1, 2, 0), has.all()
def job(k):
    z, bx, by, n, want, out = k; res = []
    if z == 17: big, ok = raw17(bx*n, by*n, n)
    for x, y in want:
        if z == 16:
            b = BA.blk("img_z16", 14, x//4, y//4)
            if b is None: res.append(0); continue
            im = np.asarray(b.crop(((x % 4)*512, (y % 4)*512, (x % 4)*512+512, (y % 4)*512+512)), np.float32)
        else: im = big[(y-by*n)*512:(y-by*n)*512+512, (x-bx*n)*512:(x-bx*n)*512+512]
        d = enc(im*BA.gain_at(z, x, y)); save(f"{out}/{z}/{x}_{y}.avif", d); res.append(len(d))
    return res
if __name__ == "__main__":
    a = sys.argv[1:]; z = int(a.pop(0)); near = None; out = OUT+"/aerial"
    while a: v = a.pop(0); near, out = ([float(a.pop(0)) for _ in range(3)], out) if v == "--near" else (near, a.pop(0))
    d16 = {tuple(map(int, l.split())) for l in open(W+"/work/raster/detail16.txt")}; T = {t for t in d16 if not os.path.exists(f"{W}/out/tiles/aerial/16/{t[0]}_{t[1]}.avif")} if z == 16 else {(x*2+i, y*2+j) for x, y in d16 for i in (0, 1) for j in (0, 1)}
    if near: x, y = D.merc(near[0], near[1]); r = near[2]/math.cos(math.radians(near[1])); T = {t for t in T if (lambda b: b[0] < x+r and b[2] > x-r and b[1] < y+r and b[3] > y-r)(D.bounds(z, *t))}
    n = 4; G = {}; [G.setdefault((x//n, y//n), []).append((x, y)) for x, y in T if not os.path.exists(f"{out}/{z}/{x}_{y}.avif")]; jobs = [(z, *k, n, sorted(v), out) for k, v in sorted(G.items())]; t = time.time(); S_ = []; print("tiles", len(T), "to make", sum(len(v) for v in G.values()), flush=True)
    with cf.ProcessPoolExecutor(2) as ex:
        for i, r in enumerate(ex.map(job, jobs), 1):
            S_ += r
            if i % 20 == 0 or i == len(jobs): print(f"z{z} {i}/{len(jobs)} tiles {len(S_)} empty {S_.count(0)} mean {np.mean(S_)/1024:.1f} KB sum {sum(S_)/1e6:.1f} MB {time.time()-t:.0f}s", flush=True)
