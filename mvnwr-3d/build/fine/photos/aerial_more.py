"""The summer photo for the tiles of more14.txt ... more17.txt (made by zone_more.py), from the photo's own pixels, with the colour steps of build_aerial.py.
usage: aerial_more.py [zoom ...]"""
import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from aerial_fine import *
_tr = pyproj.Transformer.from_crs(3857, 26915, always_xy=True)
RED = {17: 1, 16: 1, 15: 2, 14: 4}                                       # zoom -> reduction of the photo that is read
def raw(z, x, y, n):
    f = RED[z]; b0, b1 = D.bounds(z, x, y+n-1), D.bounds(z, x+n-1, y); px = D.span(z)/512; N = 512*n; gx, gy = np.meshgrid(np.linspace(b0[0], b1[2], 17), np.linspace(b0[1], b1[3], 17)); ux, uy = _tr.transform(gx, gy)
    ox, oy, p = FSA; p *= f; m = 8; c0, c1 = math.floor((ux.min()-ox)/p)-m, math.ceil((ux.max()-ox)/p)+m; r0, r1 = math.floor((oy-uy.max())/p)-m, math.ceil((oy-uy.min())/p)+m; a, has = window("fsa2025_all", f, c0, r0, r1-r0, c1-c0)
    o = np.zeros((3, N, N), np.float32); reproject(a.transpose(2, 0, 1).astype(np.float32), o, src_transform=from_origin(ox+c0*p, oy-r0*p, p, p), src_crs="EPSG:26915", dst_transform=from_origin(b0[0], b1[3], px, px), dst_crs="EPSG:3857", resampling=Resampling.lanczos, num_threads=1, tolerance=.05); return o.transpose(1, 2, 0), a, has
def job2(k):
    z, bx, by, n, want = k; big, _, _ = raw(z, bx*n, by*n, n); res = []
    for x, y in want:
        im = big[(y-by*n)*512:(y-by*n)*512+512, (x-bx*n)*512:(x-bx*n)*512+512]
        if im.min(-1).max() <= 0 or (im.sum(-1) == 0).mean() > .002: print("HOLE", z, x, y, round(float((im.sum(-1) == 0).mean()), 3), flush=True)
        d = enc(im*BA.gain_at(z, x, y)); save(f"{OUT}/aerial/{z}/{x}_{y}.avif", d); res.append(len(d))
    return res
if __name__ == "__main__":
    t = time.time()
    for z in map(int, sys.argv[1:] or (14, 15, 16, 17)):
        os.makedirs(f"{OUT}/aerial/{z}", exist_ok=True); n = 2; G = {}
        for l in open(f"{HERE}/more{z}.txt"):
            x, y = map(int, l.split())
            if not os.path.exists(f"{OUT}/aerial/{z}/{x}_{y}.avif") and not os.path.exists(f"{W}/out/tiles/aerial/{z}/{x}_{y}.avif"): G.setdefault((x//n, y//n), []).append((x, y))
        S_ = []
        with cf.ProcessPoolExecutor(3) as ex:
            for r in ex.map(job2, [(z, *k, n, sorted(v)) for k, v in sorted(G.items())]): S_ += r
        print("summer", z, len(S_), "tiles, mean", round(np.mean(S_)/1024, 1) if S_ else 0, "KB, sum", round(sum(S_)/1e6, 1), "MB", round(time.time()-t), "s", flush=True)
