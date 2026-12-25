"""USGS 3DEP elevation (best available) from the ImageServer, on the Web Mercator tile grid.
usage: fetch_dem.py <pixel zoom> <block zoom> <outdir> [tile list file]   pixel zoom z: 512 px tiles of zoom z"""
import sys, os, json, time, concurrent.futures as cf, requests, io
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import domain as D, numpy as np, rasterio
from rasterio.io import MemoryFile
URL = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage"
pz, bz, out = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
blocks = [tuple(map(int, l.split())) for l in open(sys.argv[4])] if len(sys.argv) > 4 else D.domain_tiles(bz)
n = 512 * 2**(pz-bz); os.makedirs(out, exist_ok=True)
S = requests.Session()
def get(b):
    p = f"{out}/{bz}_{b[0]}_{b[1]}.tif"
    if os.path.exists(p): return b, "have"
    x0, y0, x1, y1 = D.bounds(bz, *b)
    q = dict(bbox=f"{x0},{y0},{x1},{y1}", bboxSR=3857, imageSR=3857, size=f"{n},{n}", format="tiff", pixelType="F32", interpolation="RSP_BilinearInterpolation", noData="-9999", compression="LZ77", f="image")
    for k in range(6):
        try:
            r = S.get(URL, params=q, timeout=170)
            if r.ok and r.content[:2] in (b"II", b"MM"):
                with MemoryFile(r.content) as m, m.open() as ds:
                    a = ds.read(1); assert a.shape == (n, n), a.shape
                    bad = float((~np.isfinite(a) | (a < 50) | (a > 700)).mean())
                open(p + ".part", "wb").write(r.content); os.replace(p + ".part", p)
                return b, f"{len(r.content)/1e6:.1f} MB min {a[a>50].min():.1f} max {a.max():.1f} bad {bad:.4f}"
            err = r.text[:160]
        except Exception as e: err = repr(e)[:160]
        time.sleep(3*(k+1))
    return b, "FAILED " + err
t = time.time()
with cf.ThreadPoolExecutor(4) as ex:
    for i, (b, m) in enumerate(ex.map(get, blocks), 1): print(f"{i}/{len(blocks)}", b, m, f"{time.time()-t:.0f}s", flush=True)
