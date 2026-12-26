"""Heights at zoom-15 pixel size from the USGS image service, locked to the 1 m ground models, for every zoom-13 tile of the zone (2048 px blocks).
The service moves NAD83 heights to WGS84 (ITRF00) by 0.61 m east and 0.88 m south; photos, trails and the 0.5 m files are placed without that step,
so the box is moved by the same amount and the picture then lies where they lie. usage fetch_1m.py <block list> <outdir>"""
import sys, os, json, time, random, concurrent.futures as cf, requests, threading, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import domain as D
from rasterio.io import MemoryFile
URL = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage"
RULE = json.dumps(dict(mosaicMethod="esriMosaicAttribute", sortField="Best", sortValue=0, ascending=True, mosaicOperation="MT_FIRST", where="LowPS <= 1.01"))
blocks = [tuple(map(int, l.split())) for l in open(sys.argv[1])]; out = sys.argv[2]; os.makedirs(out, exist_ok=True); bz, pz = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (13, 15); n = 2048; loc = threading.local()
def get(b):
    p = f"{out}/{bz}_{b[0]}_{b[1]}.tif"
    if os.path.exists(p): return b, "have"
    if not hasattr(loc, "s"): loc.s = requests.Session(); loc.s.headers["User-Agent"] = "generic gis client"
    x0, y0, x1, y1 = D.bounds(bz, *b); err = ""; k = np.cos(np.radians(D.lonlat(0, (y0+y1)/2)[1])); dx, dy = -.614/k, .884/k; x0 += dx; x1 += dx; y0 += dy; y1 += dy
    q = dict(bbox=f"{x0},{y0},{x1},{y1}", bboxSR=3857, imageSR=3857, size=f"{n},{n}", format="tiff", pixelType="F32", interpolation="RSP_BilinearInterpolation", noData="-9999", compression="LZ77", mosaicRule=RULE, f="image")
    for k in range(8):
        try:
            r = loc.s.get(URL, params=q, timeout=170)
            if r.ok and r.content[:2] in (b"II", b"MM"):
                with MemoryFile(r.content) as m, m.open() as ds: a = ds.read(1)
                assert a.shape == (n, n); bad = float((~np.isfinite(a) | (a < 50) | (a > 700)).mean())
                if bad > 0 and k < 7: raise ValueError(f"holes {bad:.4f}")
                open(p + ".part", "wb").write(r.content); os.replace(p + ".part", p); return b, f"{len(r.content)/1e6:.1f} MB min {a[a>50].min():.1f} max {a.max():.1f} bad {bad:.5f}"
            err = f"{r.status_code} {r.text[:120]}"
        except Exception as e: err = repr(e)[:160]
        time.sleep(3*(k+1)+random.random())
    return b, "FAILED " + err
t = time.time()
with cf.ThreadPoolExecutor(3) as ex:
    for i, (b, m) in enumerate(ex.map(get, blocks), 1): print(f"{i}/{len(blocks)}", b, m, f"{time.time()-t:.0f}s", flush=True)
