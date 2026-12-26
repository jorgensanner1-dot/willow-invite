"""Access to the image server on the photos' own pixel grid (EPSG:26915). All windows start at whole pixels of that grid."""
import io, os, time, requests, numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
W = os.environ["MVNWR3D_WORK"]; RAW = W+"/raw/fine_photos"; OUT = W+"/out/fine"; HERE = W+"/work/fine/photos"
URL = "https://imageserver.gisdata.mn.gov/cgi-bin/wms"
X0, Y1, RES = 415738.5, 5031724.8, .3                         # upper left corner and pixel of met25
S = requests.Session(); S.headers["User-Agent"] = "raster-tile-fetch/1.0"
def getmap(layer, bbox, w, h, srs="EPSG:26915", tries=7, say=None):
    """one JPEG answer of the server as bytes (checked: it opens, it has the right size)"""
    err = None
    for k in range(tries):
        try:
            r = S.get(URL, params=dict(service="WMS", version="1.1.1", request="GetMap", layers=layer, styles="", srs=srs, bbox=",".join(f"{v:.6f}" for v in bbox), width=w, height=h, format="image/jpeg"), timeout=170)
            if not r.headers.get("content-type", "").startswith("image"): raise RuntimeError(f"{r.status_code} {r.content[:120]!r}")
            im = Image.open(io.BytesIO(r.content)); im.load(); assert im.size == (w, h); return r.content, im.convert("RGB")
        except Exception as e: err = repr(e)[:200]
        if say: say(f"try {k+1}: {err}")
        time.sleep(min(60, 3*2**k))
    raise RuntimeError("no answer: "+str(err))
def save(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True); open(path+".part", "wb").write(data); os.replace(path+".part", path)
