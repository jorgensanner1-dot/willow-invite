"""Height of the ground above the river surface next to it: one byte, tenths of a metre, 25.5 m and more = 255."""
from common_r import *
from PIL import Image
import concurrent.futures as cf, time
import geopandas as gpd
NEAR = np.load(W + "/out/ras/near13h.npy", mmap_mode="r")
def rem_at(z, x, y, pad):
    h = dem_dom(z, x, y, pad); f = 2**(12-z) if z <= 12 else None
    if z <= 12: n = grid_window(NEAR, 12, X0*2, Y0*2, z, x, y, pad)
    else:
        a = grid_window(NEAR, 12, X0*2, Y0*2, 12, x >> 1, y >> 1, pad)     # river level is smooth, so half the detail is enough
        m = 512+2*pad; g = (np.arange(m)-pad+.5)/2-.5; yy, xx = np.meshgrid(pad+(y & 1)*256+g, pad+(x & 1)*256+g, indexing="ij"); n = ndimage.map_coordinates(a, [yy, xx], order=1, mode="nearest")
    return h-n
def one(a):
    z, x, y = a; r = ndimage.gaussian_filter(rem_at(z, x, y, 6), .7)[6:-6, 6:-6]; low = float((r < 12).mean())
    if low < (.004 if z > 9 else .0004): return z, 0
    q = np.round(r*10).clip(0, 255).astype(np.uint8); b = io.BytesIO(); Image.fromarray(np.dstack([q, q, q])).save(b, "WEBP", lossless=True, quality=70, method=4); save("rem", z, x, y, b.getvalue()); return z, b.tell()
if __name__ == "__main__":
    # only the river valleys: tiles within 6 km of the rivers
    r = gpd.read_file(W + "/out/pdfvec/river_line.gpkg").to_crs(3857).union_all().buffer(6000*1.41)
    from shapely.geometry import box
    jobs = [(z, *k) for z in (13, 12, 11, 10, 9, 8) for k in D.domain_tiles(z) if box(*D.bounds(z, *k)).intersects(r)]; t = time.time(); S = {}
    with cf.ProcessPoolExecutor(3) as ex:
        for z, n in ex.map(one, jobs, chunksize=4):
            if n: S.setdefault(z, []).append(n)
    for z in sorted(S): print(z, len(S[z]), round(np.mean(S[z])/1024, 1), "KB", round(sum(S[z])/1e6, 2), "MB")
    print(f"{time.time()-t:.0f}s")
