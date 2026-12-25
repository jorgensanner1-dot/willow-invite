"""Shading of the ground as grey pictures: 0 = no shade, 255 = strongest shade; the app turns them into see-through shadow."""
from common_r import *
from PIL import Image
import concurrent.futures as cf, time, shade as S
FL = .06
ZF = {15: 1.35, 14: 1.45, 13: 1.6, 12: 2.0, 11: 2.6, 10: 3.5, 9: 5.0, 8: 7.5, 7: 11.0, 6: 16.0}
OUTER = np.load(W + "/out/ras/outer10.npy", mmap_mode="r"); PAD = 40
B14 = Blocks(W + "/raw/dem_z14", 14, 12, (13, dem_dom)); 
def d14(z, x, y, pad): return B14.window(z, x, y, pad)
B15 = Blocks(W + "/raw/dem_z15", 15, 13, (14, d14))
def heights(z, x, y, kind):
    if kind == "out": return grid_window(OUTER, 10, 240, 364, z, x, y, PAD)
    return B15.window(z, x, y, PAD) if z == 15 else B14.window(z, x, y, PAD) if z == 14 else dem_dom(z, x, y, PAD)
def strength(h, cell, z):
    h = ndimage.gaussian_filter(h, {15: 1.1, 14: .8, 13: .7}.get(z, .6)); s = 0
    for az, w in ((315, .56), (270, .16), (0, .14), (225, .14)): s = s + w*S.hill(h, cell, az, 42, ZF[z])
    o = np.tanh((h-ndimage.gaussian_filter(h, 12))/(9. if z >= 13 else 9.*(1.35**(13-z))))
    dk = np.clip(1-s, 0, 1)*.86 + np.clip(-o, 0, 1)*.10; lt = np.clip(s-1, 0, 1)*.42 + np.clip(o, 0, 1)*.03
    return np.clip(FL + dk*(1-FL) - lt, 0, .92)
def one(a):
    z, x, y, kind = a; h = heights(z, x, y, kind); cell = D.span(z)/512*np.cos(np.radians(D.lonlat(0, D.H-(y+.5)*D.span(z))[1]))
    q = (strength(h, cell, z)[PAD:-PAD, PAD:-PAD]*255+.5).astype(np.uint8); b = io.BytesIO(); Image.fromarray(q, "L").convert("RGB").save(b, "WEBP", quality=68 if z >= 13 else 72, method=5); save("relief", z, x, y, b.getvalue()); return z, b.tell()
if __name__ == "__main__":
    t = time.time(); jobs = []; zs = [int(v) for v in sys.argv[1:]] or list(range(6, 16))
    for z in zs:
        if z == 15: jobs += [(15, *k, "dom") for k in rd("detail15.txt")]
        elif z == 14: jobs += [(14, *k, "dom") for k in rd("detail14.txt")]
        elif z >= 10: jobs += [(z, *k, "dom") for k in D.domain_tiles(z)]

        if z in (8, 9): jobs += [(z, x, y, "out") for x in range(60*2**(z-8), 63*2**(z-8)) for y in range(91*2**(z-8), 94*2**(z-8))]
        elif z < 8: jobs += [(z, x, y, "out") for x in {60 >> (8-z), 62 >> (8-z)} for y in {91 >> (8-z), 93 >> (8-z)}]
    S_ = {}
    with cf.ProcessPoolExecutor(3) as ex:
        for z, n in ex.map(one, jobs, chunksize=6): S_.setdefault(z, []).append(n)
    for z in sorted(S_): print(z, len(S_[z]), round(np.mean(S_[z])/1024, 1), "KB", round(sum(S_[z])/1e6, 2), "MB")
    print(f"{time.time()-t:.0f}s")
