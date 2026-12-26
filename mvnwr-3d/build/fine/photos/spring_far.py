"""Levels 6 to 9 of the spring theme: the far surroundings of build_aerial.py (aer10.png) led towards the spring colours, with the spring picture (level 10 tiles) set in softly.
Not asked for in the order, but without them the app shows green summer land around the spring map."""
import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from spring_fill import *
sys.path.insert(0, W+"/work/raster"); import domain as D, build_aerial as BA
far = np.asarray(Image.open(W+"/out/ras/aer10.png").convert("RGB"))              # 6144 x 6144 at the pixel of level 10, tiles x 240..251, y 364..375
f = np.empty_like(far)
for i in range(0, 6144, 512): f[i:i+512] = base(far[i:i+512].astype(np.float32)).clip(0, 255)
inn = np.zeros_like(far, np.uint8); has = np.zeros((6144, 6144), bool)
for p in os.listdir(OUT+"/spring/10"): x, y = map(int, p.split(".")[0].split("_")); c, r = (x-240)*512, (y-364)*512; inn[r:r+512, c:c+512] = np.asarray(Image.open(f"{OUT}/spring/10/{p}").convert("RGB")); has[r:r+512, c:c+512] = True
print("spring tiles of level 10 cover", has.mean().round(3))
K = 8; g = ndimage.gaussian_filter; red = lambda q: np.concatenate([q[i:i+512].astype(np.float32).reshape(512//K, K, 6144//K, K, 3).mean((1, 3)) for i in range(0, 6144, 512)]); I, F_ = red(inn), red(f); h = has.reshape(768, K, 768, K).all((1, 3)); m = K*54.3*.71                      # metres of a cell
land = lambda a: (a.mean(-1) > 75) & (a.mean(-1) < 215); wi = (h & land(I) & land(F_)).astype(np.float32); wf = land(F_).astype(np.float32)
def low(a, w, km): d = sum(k*g(w, q*1000/m) for q, k in km); return np.dstack([sum(k*g(a[..., i]*w, q*1000/m) for q, k in km)/np.maximum(d, 1e-9) for i in range(3)])
wide = ((5, 1), (15, .03), (45, .002), (110, 1e-4)); T = low(I, wi, wide); L = low(F_, wf, ((5, 1), (15, .03))); G = np.clip(T/np.maximum(L, 25), .6, 1.7); print("aim", T.reshape(-1, 3).mean(0).round(0), "gain", [np.percentile(G[..., i], (2, 50, 98)).round(2).tolist() for i in range(3)])
d = ndimage.distance_transform_edt(np.pad(h, 1)[1:-1, 1:-1]).astype(np.float32)*m; al = np.clip((d-200)/5000, 0, 1); al = al*al*(3-2*al); o = np.empty_like(inn); xs = (np.arange(6144)+.5)/K-.5
for i in range(0, 6144, 512):
    yy, xx = np.meshgrid((np.arange(i, i+512)+.5)/K-.5, xs, indexing="ij"); q = np.dstack([ndimage.map_coordinates(G[..., c], [yy, xx], order=1, mode="nearest") for c in range(3)]); w = ndimage.map_coordinates(al, [yy, xx], order=1, mode="nearest")[..., None]*has[i:i+512, :, None]
    o[i:i+512] = (inn[i:i+512]*w+f[i:i+512]*q*(1-w)).clip(0, 255)
P = Image.fromarray(o); P.resize((1536, 1536), Image.LANCZOS).save(HERE+"/look/far.jpg", quality=90)
tot = {}
for z in (6, 7, 8, 9):
    k = 2**(10-z)
    for x in range((60*2**z) >> 8, ((63*2**z-1) >> 8)+1):
        for y in range((91*2**z) >> 8, ((94*2**z-1) >> 8)+1):
            im = np.asarray(P.crop(((x*k-240)*512, (y*k-364)*512, (x*k-240+k)*512, (y*k-364+k)*512)).resize((512, 512), Image.LANCZOS)).copy()
            if z < 8: im[im.sum(-1) == 0] = (140, 134, 120)
            b = io.BytesIO(); Image.fromarray(im).save(b, "AVIF", quality=54, speed=5, subsampling="4:2:0", max_threads=1); save(f"{OUT}/spring/{z}/{x}_{y}.avif", b.getvalue()); tot.setdefault(z, []).append(b.tell())
for z, v in tot.items(): print("level", z, len(v), "tiles", round(np.mean(v)/1024, 1), "KB", round(sum(v)/1e6, 2), "MB")
