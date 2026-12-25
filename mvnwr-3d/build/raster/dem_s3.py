"""USGS 3DEP 1/3 arc-second elevation (10 m), read from the public S3 copies, warped to the app's Web Mercator grid at zoom 13 (512 px tiles)."""
import os, sys, time, numpy as np, rasterio, concurrent.futures as cf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif", GDAL_HTTP_MAX_RETRY="5", GDAL_HTTP_RETRY_DELAY="2", GDAL_CACHEMAX="256", VSI_CACHE="TRUE")
from rasterio.vrt import WarpedVRT
from rasterio.enums import Resampling
from rasterio.transform import from_origin
import domain as D
Z = 13; N = 512
T = [t for t in D.domain_tiles(11)]
X0 = min(t[0] for t in T); X1 = max(t[0] for t in T)+1; Y0 = min(t[1] for t in T); Y1 = max(t[1] for t in T)+1
b = 2048; W = (X1-X0)*b; H_ = (Y1-Y0)*b; res = D.span(13)/512
gx0, _, _, gy1 = D.bounds(11, X0, Y0)
tf = from_origin(gx0, gy1, res, res)
print("grid", W, H_, "tiles11", X0, X1, Y0, Y1, flush=True)
out = np.lib.format.open_memmap(sys.argv[1], mode="w+", dtype="float32", shape=(H_, W)); out[:] = np.nan
src = ["n45w093", "n45w094", "n45w095", "n46w093", "n46w094", "n46w095"]
def one(n):
    t = time.time(); u = f"/vsicurl/https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/{n}/USGS_13_{n}.tif"
    with rasterio.open(u) as ds, WarpedVRT(ds, crs="EPSG:3857", transform=tf, width=W, height=H_, resampling=Resampling.cubic, nodata=-999999) as v:
        from pyproj import Transformer
        tr = Transformer.from_crs(4269, 3857, always_xy=True); l, bt, r, tp = ds.bounds
        x0, y0 = tr.transform(l, bt); x1, y1 = tr.transform(r, tp)
        c0 = max(0, int((x0-gx0)/res)-2); c1 = min(W, int((x1-gx0)/res)+3); r0 = max(0, int((gy1-y1)/res)-2); r1 = min(H_, int((gy1-y0)/res)+3)
        if c1 <= c0 or r1 <= r0: return n, "outside"
        for rr in range(r0, r1, 1024):
            win = rasterio.windows.Window(c0, rr, c1-c0, min(1024, r1-rr)); a = v.read(1, window=win).astype("float32"); a[a < -1000] = np.nan
            s = out[rr:rr+a.shape[0], c0:c1]; m = np.isnan(s) & ~np.isnan(a); s[m] = a[m]
    return n, f"{time.time()-t:.0f}s"
with cf.ThreadPoolExecutor(4) as ex:
    for r in ex.map(one, src): print(r, flush=True)
out.flush(); print("nan share", float(np.isnan(out[::16, ::16]).mean()), "range", float(np.nanmin(out)), float(np.nanmax(out)))
np.save(sys.argv[1].replace(".npy", "_grid.npy"), np.array([X0, Y0, X1, Y1]))
