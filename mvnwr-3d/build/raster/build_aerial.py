"""Aerial photo tiles (2025 farm-service photos; national imagery beyond the mapped area)."""
from common_r import *
from PIL import Image
import concurrent.futures as cf, time, functools
Image.MAX_IMAGE_PIXELS = None
GAIN = np.load(W+"/out/ras/gain_mn.npy", mmap_mode="r"); GS = D.span(10)/512*4
SRC = {13: ("img_z13", 11), 14: ("img_z14", 12), 15: ("img_z15", 13), 16: ("img_z16", 14)}
Q = 48
@functools.lru_cache(6)
def blk(d, bz, bx, by):
    p = f"{W}/raw/{d}/{bz}_{bx}_{by}.jpg"; return Image.open(p).convert("RGB") if os.path.exists(p) else None
def gain_at(z, x, y):
    s = D.span(z); n = 9; u = (np.arange(n)/(n-1))*s; gx = (-D.H+x*s+u-(60*D.span(8)-D.H))/GS-.5; gy = ((D.H-91*D.span(8))-(D.H-y*s-u))/GS-.5
    yy, xx = np.meshgrid(gy, gx, indexing="ij"); g = np.dstack([ndimage.map_coordinates(GAIN[..., i], [yy, xx], order=1, mode="nearest") for i in range(3)])
    return np.asarray(Image.fromarray(np.uint8(np.clip((g-.5)*200, 0, 255))).resize((512, 512), Image.BICUBIC), np.float32)/200+.5
def tone(a):
    a = np.clip(a/255, 0, 1)**.86; l = (a*np.array([.30, .59, .11], np.float32)).sum(-1, keepdims=True); a = l+(a-l)*1.38      # livelier colour
    a = a*np.array([1.03, 1.01, .97], np.float32); c = np.clip(a, 0, 1); return (c+(c*c*(3-2*c)-c)*.32)*255
def one(k):
    z, x, y, kind = k
    if kind == "out":
        im = np.asarray(AER.crop(((x*2**(10-z)-240)*512, (y*2**(10-z)-364)*512, (x*2**(10-z)-240+2**(10-z))*512, (y*2**(10-z)-364+2**(10-z))*512)).resize((512, 512), Image.LANCZOS if z < 10 else Image.NEAREST), np.float32)
        if z < 8: im[im.sum(-1) == 0] = (112, 120, 98)
    else:
        sz = max(z, 13); d, bz = SRC[sz]; f = 2**(z-bz) if z >= bz else 0
        if z >= 13: b = blk(d, bz, x//f, y//f); im = None if b is None else b.crop(((x % f)*512, (y % f)*512, (x % f)*512+512, (y % f)*512+512))
        elif z == 12: b = blk(d, 11, x//2, y//2); im = b.crop(((x % 2)*1024, (y % 2)*1024, (x % 2)*1024+1024, (y % 2)*1024+1024)).resize((512, 512), Image.LANCZOS)
        else: im = blk(d, 11, x, y).resize((512, 512), Image.LANCZOS)
        if im is None: return z, 0
        im = np.asarray(im, np.float32)*gain_at(z, x, y)
    b = io.BytesIO(); Image.fromarray(tone(im).clip(0, 255).astype(np.uint8)).save(b, "AVIF", quality=Q, speed=5, subsampling="4:2:0"); save("aerial", z, x, y, b.getvalue(), "avif"); return z, b.tell()
AER = Image.open(W+"/out/ras/aer10.png")
if __name__ == "__main__":
    t = time.time(); AER.load(); zs = [int(v) for v in sys.argv[1:]]; jobs = []
    import geopandas as gpd; from shapely.geometry import box
    r = gpd.read_file(W+"/out/pdfvec/river_line.gpkg").to_crs(3857).union_all(); near = r.buffer(7500*1.41).union(box(*D.merc(-93.24, 45.03), *D.merc(-93.12, 45.125)))
    for z in zs:
        if z <= 9: jobs += [(z, x, y, "out") for x in range((60*2**z) >> 8, ((63*2**z-1) >> 8)+1) for y in range((91*2**z) >> 8, ((94*2**z-1) >> 8)+1)]
        elif z == 10: jobs += [(10, *k, "out") for k in D.domain_tiles(10)]
        elif z <= 12: jobs += [(z, *k, "dom") for k in D.domain_tiles(z)]
        elif z == 13: jobs += [(z, *k, "dom") for k in D.domain_tiles(z) if near.intersects(box(*D.bounds(z, *k)))]
        else: jobs += [(z, *k, "dom") for k in rd({14: "detail14.txt", 15: "detail15.txt", 16: "near16.txt"}[z])]
    jobs.sort(key=lambda k: (k[0], k[1]//4, k[2]//4)); S = {}
    with cf.ProcessPoolExecutor(3) as ex:
        for z, n in ex.map(one, jobs, chunksize=16): S.setdefault(z, []).append(n)
    for z in sorted(S): print(z, len(S[z]), "empty", S[z].count(0), round(np.mean(S[z])/1024, 1), "KB", round(sum(S[z])/1e6, 2), "MB")
    print(f"{time.time()-t:.0f}s")
