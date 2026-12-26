"""Sources of the finer ground: 0.5 m original files (virtual mosaic) and 1 m heights at zoom-15 pixel size (blocks), as windows on the tile grid."""
import os, sys, numpy as np, rasterio
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import domain as D, common_r as C
from scipy import ndimage
from rasterio.vrt import WarpedVRT
from rasterio.enums import Resampling
from rasterio.transform import from_origin
os.environ.setdefault("GDAL_CACHEMAX", "200")
W = os.environ["MVNWR3D_WORK"]; HERE = W + "/work/fine/ground"; FINE = W + "/out/fine"; OLD = W + "/out/tiles"; RAW = W + "/raw/fine_ground"
_v = {}
def opr17(z, x, y, pad):
    """heights at zoom-17 pixels (0.42 m) over tile z/x/y with pad pixels (counted at zoom 17) on each side; nan where there is no 0.5 m data"""
    if "o" not in _v: _v["o"] = rasterio.open(HERE + "/opr16.vrt")
    f = 2**(17-z); n = 512*f+2*pad; r = D.span(17)/512; x0, y0, x1, y1 = D.bounds(z, x, y)
    with WarpedVRT(_v["o"], crs="EPSG:3857", transform=from_origin(x0-pad*r, y1+pad*r, r, r), width=n, height=n, resampling=Resampling.cubic, src_nodata=-999999, nodata=-999999, warp_mem_limit=128) as v: a = v.read(1)
    a = a.astype(np.float32); a[(a < 50) | (a > 700)] = np.nan; return a
def half(a, f=2):
    n = a.shape[0]//f; return a.reshape(n, f, n, f).mean((1, 3))
B14 = C.Blocks(RAW + "/dem1m_z14", 14, 12, (13, C.dem_dom))            # 1 m heights read at zoom-14 pixels, for the wider surroundings; beyond them the 10 m model
B15 = C.Blocks(RAW + "/dem1m_z15", 15, 13, (14, B14.window))           # 1 m heights read at zoom-15 pixels
def m15(z, x, y, pad):
    """1 m heights averaged to the pixels of zoom z (15, 14 or 13)"""
    f = 2**(15-z)
    if f == 1: return B15.window(15, x, y, pad)
    n = 512+2*pad; out = np.empty((n*f, n*f), np.float32); p = pad*f
    # put together from zoom-15 windows without margins
    for by in range((y*f*512-p)//512, ((y+1)*f*512+p-1)//512+1):
        for bx in range((x*f*512-p)//512, ((x+1)*f*512+p-1)//512+1):
            w = B15.window(15, bx, by, 0); r0, c0 = by*512-(y*f*512-p), bx*512-(x*f*512-p); a0, b0 = max(0, r0), max(0, c0); a1, b1 = min(n*f, r0+512), min(n*f, c0+512)
            out[a0:a1, b0:b1] = w[a0-r0:a1-r0, b0-c0:b1-c0]
    return half(out, f)
def cell(z, y): return D.span(z)/512*np.cos(np.radians(D.lonlat(0, D.H-(y+.5)*D.span(z))[1]))
def rd(n): return [tuple(map(int, l.split())) for l in open(f"{W}/work/raster/{n}")]
