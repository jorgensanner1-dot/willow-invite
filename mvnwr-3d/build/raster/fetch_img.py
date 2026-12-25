"""2025 farm-service aerial photos (NAIP) for Minnesota from the MnGeo image server, on the Web Mercator tile grid.
usage: fetch_img.py <pixel zoom> <block zoom> <outdir> [tile list]"""
import sys, os, time, io, concurrent.futures as cf, requests
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import domain as D, numpy as np
from PIL import Image
URL = "https://imageserver.gisdata.mn.gov/cgi-bin/wms"
pz, bz, out = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
blocks = [tuple(map(int, l.split())) for l in open(sys.argv[4])] if len(sys.argv) > 4 else D.domain_tiles(bz)
n = 512 * 2**(pz-bz); os.makedirs(out, exist_ok=True)
S = requests.Session()
def get(b):
    p = f"{out}/{bz}_{b[0]}_{b[1]}.jpg"
    if os.path.exists(p): return b, "have"
    x0, y0, x1, y1 = D.bounds(bz, *b)
    q = dict(service="WMS", version="1.1.1", request="GetMap", layers="fsa2025", styles="", srs="EPSG:3857", bbox=f"{x0},{y0},{x1},{y1}", width=n, height=n, format="image/jpeg")
    for k in range(6):
        try:
            r = S.get(URL, params=q, timeout=170); im = Image.open(io.BytesIO(r.content)); im.load(); assert im.size == (n, n)
            a = np.asarray(im.convert("RGB").resize((256, 256))); w = float((a.min(-1) > 250).mean()); d = float((a.max(-1) < 4).mean())
            open(p + ".part", "wb").write(r.content); os.replace(p + ".part", p)
            return b, f"{len(r.content)/1e6:.2f} MB white {w:.3f} black {d:.3f}"
        except Exception as e: err = repr(e)[:160]
        time.sleep(3*(k+1))
    return b, "FAILED " + err
t = time.time()
with cf.ThreadPoolExecutor(3) as ex:
    for i, (b, m) in enumerate(ex.map(get, blocks), 1): print(f"{i}/{len(blocks)}", b, m, f"{time.time()-t:.0f}s", flush=True)
