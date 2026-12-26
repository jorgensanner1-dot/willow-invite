"""Height above the river at z14 and z15: ground from the 1 m model, river level exactly the one of rem.py (near13h.npy).
One byte in tenths of a metre, 25.5 m and more = 255, as build_rem.py; faded out at the edge of the elevation as edge_rem.py.  usage: build_rem_fine.py 14|15"""
from relief_lib import *
from old_tiles import *
import concurrent.futures as cf, time
NEAR = np.load(W + "/out/ras/near13h.npy", mmap_mode="r"); PAD = 24; EDGE = 48
def level(z, x, y, pad):
    """river level next to each point, straight lines between the points of the z12 grid as in build_rem.py"""
    f = 2**(z-12); m = 512+2*pad; v = (y*512+np.arange(m)-pad+.5)/f-.5-C.Y0*2*512; u = (x*512+np.arange(m)-pad+.5)/f-.5-C.X0*2*512; r0, c0 = int(np.floor(v[0])), int(np.floor(u[0])); r1, c1 = int(v[-1])+2, int(u[-1])+2
    H, B = NEAR.shape; a = np.asarray(NEAR[max(0, r0):min(H, r1), max(0, c0):min(B, c1)], np.float32); a = np.pad(a, ((max(0, -r0), max(0, r1-H)), (max(0, -c0), max(0, c1-B))), mode="edge")
    yy, xx = np.meshgrid(v-r0, u-c0, indexing="ij"); return ndimage.map_coordinates(a, [yy, xx], order=1, mode="nearest")
def fade(z, x, y):
    f = 2.0**(11-z); gx = (x*f-C.X0)*512/f+np.arange(512)+.5; gy = (y*f-C.Y0)*512/f+np.arange(512)+.5; w, h = C.DEM.shape[1]*2.0**(z-13), C.DEM.shape[0]*2.0**(z-13); ramp = 1400/(D.span(z)/512*.711)
    k = np.minimum.outer(np.clip(np.minimum(gy, h-gy)/ramp, 0, 1), np.clip(np.minimum(gx, w-gx)/ramp, 0, 1)); return k*k*(3-2*k)
def ground_rem(z, x, y):
    h = m15(z, x, y, PAD); h = ndimage.gaussian_filter(calm_plane(h, 2, .10), .7) if z == 15 else ndimage.gaussian_filter(h, .8); return (h-level(z, x, y, PAD))[PAD:-PAD, PAD:-PAD]
def candidates(z):
    k13 = have(OLD, "rem", 13)
    return {(x*2+i, y*2+j) for x, y in k13 for i in (0, 1) for j in (0, 1)} if z == 14 else {k for k in rd("detail15.txt") if (k[0]//4, k[1]//4) in k13}
G = {}
def low(a):                                     # share of ground that high water or the valley colour can reach
    z, x, y = a; r = ground_rem(z, x, y); return (x, y), float((r < 12).mean()), float((r < 9).mean())
def one(a):
    z, x, y = a
    if z not in G: G[z] = {tuple(map(int, l.split())) for l in open(f"{HERE}/rem{z}.txt")}, Tiles("rem", FINE, OLD)
    q = np.round(ground_rem(z, x, y)*10).clip(0, 255); k = fade(z, x, y); q = 255-(255-q)*k if k.min() < 1 else q
    w = feather(x, y, G[z][0], EDGE)
    if w.min() < 1:
        b = G[z][1].smooth(z, x, y, z-1)
        if b is not None: q = b+w*(q-b)
    q = np.round(q).astype(np.uint8); f = io.BytesIO(); Image.fromarray(np.dstack([q, q, q])).save(f, "WEBP", lossless=True, quality=90, method=5); d = f"{FINE}/rem/{z}"; os.makedirs(d, exist_ok=True); open(f"{d}/{x}_{y}.webp", "wb").write(f.getvalue()); return f.tell()
if __name__ == "__main__":
    z = int(sys.argv[1]); t = time.time(); cand = sorted(candidates(z), key=lambda k: (k[0] >> (z-13), k[1] >> (z-13), k))
    with cf.ProcessPoolExecutor(2) as ex:
        L = list(ex.map(low, [(z, *k) for k in cand], chunksize=4)); keep = [k for k, a, b in L if (a >= .004 if z == 14 else b >= .01)]
        open(f"{HERE}/rem{z}.txt", "w").write("\n".join("%d %d" % k for k in keep)); print(f"z{z}: candidates {len(cand)}, with low ground {len(keep)}, {time.time()-t:.0f}s", flush=True)
        n = list(ex.map(one, [(z, *k) for k in keep], chunksize=4))
    print(f"z{z}: {len(n)} tiles, mean {np.mean(n)/1024:.1f} KB, max {max(n)/1024:.0f} KB, {sum(n)/1e6:.2f} MB, {time.time()-t:.0f}s")
