"""Elevation tiles for the 3D ground: lossless WebP, metres = red*64 + green*0.25 + 100."""
from common_r import *
from PIL import Image
import concurrent.futures as cf, time
STEP = .25
OUTER = np.load(W + "/out/ras/outer10.npy", mmap_mode="r") if os.path.exists(W + "/out/ras/outer10.npy") else None; OX, OY = 60*4, 91*4
def one(a):
    z, x, y, kind = a
    h = dem_dom(z, x, y, 4) if kind == "dom" else grid_window(OUTER, 10, OX, OY, z, x, y, 4)
    h = ndimage.gaussian_filter(h, .6 if kind == "dom" else 1.1)[4:-4, 4:-4]; k = {12: 1, 11: 2, 10: 3}.get(z, 8 if z == 9 else 12)      # coarser height steps far away
    q = (np.round((h-100)/STEP/k)*k).astype(np.int32).clip(0, 65535)
    b = io.BytesIO(); Image.fromarray(np.dstack([(q >> 8).astype(np.uint8), (q & 255).astype(np.uint8), np.zeros(q.shape, np.uint8)])).save(b, "WEBP", lossless=True, quality=60, method=4)
    save("dem", z, x, y, b.getvalue()); return z, b.tell()
if __name__ == "__main__":
    t = time.time(); jobs = []
    if OUTER is None:
        o = np.empty((3*2048, 3*2048), np.float32)
        for bx in range(60, 63):
            for by in range(91, 94): o[(by-91)*2048:(by-90)*2048, (bx-60)*2048:(bx-59)*2048] = rasterio.open(f"{W}/raw/dem_z10/8_{bx}_{by}.tif").read(1)
        bad = (o < 50) | (o > 700); print("outer bad", bad.mean()); 
        if bad.any(): o[bad] = o[~bad].mean()
        np.save(W + "/out/ras/outer10.npy", o); OUTER = o
    import geopandas as gpd; from shapely.geometry import box
    near = gpd.read_file(W + "/out/pdfvec/river_line.gpkg").to_crs(3857).union_all().buffer(13000*1.41)
    for z in (12, 11, 10): jobs += [(z, *k, "dom") for k in D.domain_tiles(z) if z < 12 or near.intersects(box(*D.bounds(z, *k)))]
    for z in (9, 8, 7, 6): jobs += [(z, x, y, "out") for x, y in ([(x, y) for x in range(60*2**(z-8), 63*2**(z-8)) for y in range(91*2**(z-8), 94*2**(z-8))] if z >= 8 else [(x, y) for x in {60 >> (8-z), 62 >> (8-z)} for y in {91 >> (8-z), 93 >> (8-z)}])]
    print(len(jobs)); S = {}
    with cf.ProcessPoolExecutor(3) as ex:
        for z, n in ex.map(one, jobs, chunksize=4): S.setdefault(z, []).append(n)
    for z in sorted(S): print(z, len(S[z]), round(np.mean(S[z])/1024, 1), "KB", round(sum(S[z])/1e6, 2), "MB")
    print(f"{time.time()-t:.0f}s")
