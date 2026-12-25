"""USGS National Map imagery cache for the far surroundings (512-px zoom 10 = 256-px level 11)."""
import io, os, sys, requests, concurrent.futures as cf, numpy as np
from PIL import Image
S = requests.Session(); U = "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/11/{y}/{x}"
X, Y = range(480, 504), range(728, 752)
def g(t):
    for k in range(5):
        try:
            r = S.get(U.format(x=t[0], y=t[1]), timeout=40)
            if r.status_code == 200: return Image.open(io.BytesIO(r.content)).convert("RGB")
        except Exception: pass
    return None
T = [(x, y) for x in X for y in Y]; im = Image.new("RGB", (6144, 6144)); bad = 0
with cf.ThreadPoolExecutor(6) as ex:
    for (x, y), i in zip(T, ex.map(g, T)):
        if i is None: bad += 1
        else: im.paste(i, ((x-480)*256, (y-728)*256))
im.save(sys.argv[1], quality=93); print("tiles", len(T), "missing", bad)
