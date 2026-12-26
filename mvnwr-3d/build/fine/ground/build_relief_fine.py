"""Shading for z13 to z17 in the look of build_relief.py (grey picture: 0 = no shade, 255 = strongest shade).
z16 and z17 from the 0.5 m files, z15 and z14 from the 1 m heights at zoom-15 pixels, z13 also from the 1 m heights at zoom-14 pixels outside the valley.
usage: build_relief_fine.py 16 [17 ...]   (16 also makes the z17 tiles of near16.txt when 17 is given with it)
With RELIEF_WIDE=1 z16 covers all of detail15.txt and z17 all of detail16.txt; RELIEF_OUT names another folder for the result."""
from relief_lib import *
from old_tiles import Tiles, feather
import concurrent.futures as cf, time
LOOK = {17: (1.25, 2, .05, .70, 82), 16: (1.30, 1, .05, .50, 78), 15: (1.35, 1, .05, .45, 76), 14: (1.45, 1, .05, .45, 76), 13: (1.60, 1, .05, .45, 76)}   # rise, radius and height of the smoothing, soft focus, quality
WIDE = {17: 48, 16: 24, 15: 12, 14: 12, 13: 12}                      # pixels: 20 m from z15 on, as at the present z15
def picture(h, z, y):
    up, r, eps, soft, q = LOOK[z]; h = ndimage.gaussian_filter(calm_plane(h, r, eps), soft); return strength(h, cell(z, y), up, WIDE[z]*cell(z, y))
def save(z, x, y, v):
    b = encode((v*255+.5).astype(np.uint8), LOOK[z][4]); d = f"{os.environ.get('RELIEF_OUT', FINE + '/relief')}/{z}"; os.makedirs(d, exist_ok=True); open(f"{d}/{x}_{y}.webp", "wb").write(b); return z, len(b)
def h13(x, y, pad):
    """6.8 m pixels from the 1 m heights: from the zoom-15 blocks where they exist, otherwise from the zoom-14 blocks"""
    if os.path.exists(f"{RAW}/dem1m_z15/13_{x}_{y}.tif"): return m15(13, x, y, pad)
    n = 512+2*pad; out = np.empty((n*2, n*2), np.float32); p = pad*2
    for by in range((y*1024-p)//512, ((y+1)*1024+p-1)//512+1):
        for bx in range((x*1024-p)//512, ((x+1)*1024+p-1)//512+1):
            w = B14.window(14, bx, by, 0) if os.path.exists(f"{RAW}/dem1m_z14/12_{bx//4}_{by//4}.tif") else m15(14, bx, by, 0); r0, c0 = by*512-(y*1024-p), bx*512-(x*1024-p); a0, b0 = max(0, r0), max(0, c0); a1, b1 = min(n*2, r0+512), min(n*2, c0+512)
            out[a0:a1, b0:b1] = w[a0-r0:a1-r0, b0-c0:b1-c0]
    return half(out)
EDGE = 80; ZONE = {}; BASE = {}
def soften(v, z, x, y):
    """at the outer edge of the z14 and z15 zones the picture fades into the next coarser level, so that no line shows where the sharpness changes"""
    if z not in ZONE: ZONE[z] = set(rd(f"detail{z}.txt")); BASE[z] = Tiles("relief", FINE, OLD)
    w = feather(x, y, ZONE[z], EDGE); return v if w.min() >= 1 else v*w+BASE[z].smooth(z, x, y, z-1)/255*(1-w)
def one(a):
    z, x, y, fine = a; R = []
    if z == 16:
        P = 160; h = opr17(16, x, y, P)
        hole = np.isnan(h)
        if hole.any():                                                   # margin beyond the downloaded 0.5 m files: from the 1 m heights
            w = B15.window(15, x//2, y//2, 60); g = np.arange(1024+2*P)-P+.5; yy, xx = np.meshgrid(((y % 2)*1024+g)/4-.5+60, ((x % 2)*1024+g)/4-.5+60, indexing="ij"); h[hole] = ndimage.map_coordinates(w, [yy, xx], order=1, mode="nearest")[hole]
            if hole[P:-P, P:-P].any(): print("0.5 m data missing inside", x, y, float(hole[P:-P, P:-P].mean()), flush=True)
        R.append(save(16, x, y, picture(half(h), 16, y)[80:-80, 80:-80]))
        if fine:
            v = picture(h, 17, y*2)[P:-P, P:-P]
            for j in range(2):
                for i in range(2): R.append(save(17, x*2+i, y*2+j, v[j*512:j*512+512, i*512:i*512+512]))
    else:
        P = 44; h = m15(z, x, y, P) if z > 13 else h13(x, y, P); v = picture(h, z, y)[P:-P, P:-P]; R.append(save(z, x, y, soften(v, z, x, y) if z > 13 else v))
    return R
if __name__ == "__main__":
    t = time.time(); zs = [int(v) for v in sys.argv[1:]]; near = set(rd("near16.txt")) if 17 in zs else set(); J = []
    wide_zone = os.environ.get("RELIEF_WIDE") == "1"
    if 16 in zs and wide_zone:
        near |= set(rd("detail16.txt")); full = {(x*2+i, y*2+j) for x, y in rd("detail15.txt") for i in (0, 1) for j in (0, 1)} | near; J += [(16, *k, k in near) for k in sorted(full, key=lambda k: (k[0] >> 3, k[1] >> 3, k))]
    elif 16 in zs: full = set(rd("detail16.txt")); print("near16 tiles outside detail16:", len(near-full)); J += [(16, *k, k in near) for k in sorted(full | near, key=lambda k: (k[0] >> 3, k[1] >> 3, k))]
    if 15 in zs: J += [(15, *k, False) for k in sorted(rd("detail15.txt"), key=lambda k: (k[0] >> 2, k[1] >> 2, k))]
    if 14 in zs: J += [(14, *k, False) for k in sorted(rd("detail14.txt"), key=lambda k: (k[0] >> 1, k[1] >> 1, k))]
    if 13 in zs: J += [(13, *k, False) for k in D.domain_tiles(13)]
    if os.environ.get("RELIEF_ONLY_NEW") == "1": J = [j for j in J if not os.path.exists(f"{os.environ.get('RELIEF_OUT', FINE + '/relief')}/{j[0]}/{j[1]}_{j[2]}.webp")]
    S = {}
    with cf.ProcessPoolExecutor(2) as ex:
        for i, r in enumerate(ex.map(one, J, chunksize=4), 1):
            for z, n in r: S.setdefault(z, []).append(n)
            if i % 100 == 0: print(i, len(J), f"{time.time()-t:.0f}s", flush=True)
    for z in sorted(S): n = np.array(S[z]); print(f"z{z}: {(n > 0).sum()} tiles, without data {(n < 0).sum()}, mean {n[n > 0].mean()/1024:.1f} KB, max {n.max()/1024:.0f} KB, {n[n > 0].sum()/1e6:.2f} MB")
    print(f"{time.time()-t:.0f}s")
