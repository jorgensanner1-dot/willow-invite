"""Shared pieces for the raster tile builders."""
import sys, os, io, numpy as np, rasterio
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import domain as D
from scipy import ndimage
W = os.environ["MVNWR3D_WORK"]          # folder with raw/ (downloads) and out/ (results)
OUT = W + "/out/tiles"
def rd(name): return [tuple(map(int, l.split())) for l in open(f"{W}/work/raster/{name}")]
DEM = np.load(W + "/out/ras/dem13.npy", mmap_mode="r"); X0, Y0, X1, Y1 = [int(v) for v in np.load(W + "/out/ras/dem13_grid.npy")]
REM = np.load(W + "/out/ras/rem13h.npy", mmap_mode="r")
def grid_window(arr, res_z, ox, oy, z, x, y, pad):
    """window of a big array stored at pixel zoom res_z whose origin is tile (ox,oy) of zoom res_z; averaged to 512 px + pad on each side"""
    f = 2**(res_z-z); px = (x*f-ox)*512; py = (y*f-oy)*512; n = 512*f; p = pad*f; H, Wd = arr.shape
    r0, r1, c0, c1 = py-p, py+n+p, px-p, px+n+p
    a = np.asarray(arr[max(0, r0):min(H, r1), max(0, c0):min(Wd, c1)], np.float32)
    a = np.pad(a, ((max(0, -r0), max(0, r1-H)), (max(0, -c0), max(0, c1-Wd))), mode="edge")
    m = 512+2*pad; return a.reshape(m, f, m, f).mean((1, 3)) if f > 1 else a
def dem_dom(z, x, y, pad=0): return grid_window(DEM, 13, X0*4, Y0*4, z, x, y, pad)
class Blocks:
    """tiffs named <bz>_<x>_<y>.tif at pixel zoom pz, read with a margin from the neighbours, falling back to a coarser source"""
    def __init__(s, folder, pz, bz, back): s.f, s.pz, s.bz, s.back, s.n, s.cache = folder, pz, bz, back, 512*2**(pz-bz), {}
    def block(s, bx, by):
        k = (bx, by)
        if k not in s.cache:
            p = f"{s.f}/{s.bz}_{bx}_{by}.tif"
            if len(s.cache) > 9: s.cache.pop(next(iter(s.cache)))
            s.cache[k] = rasterio.open(p).read(1).astype(np.float32) if os.path.exists(p) else None
        return s.cache[k]
    def window(s, z, x, y, pad):
        f = 2**(z-s.bz); n = s.n; c0 = x*512-pad; r0 = y*512-pad; m = 512+2*pad; out = np.full((m, m), np.nan, np.float32)
        for by in range((r0)//n, (r0+m-1)//n+1):
            for bx in range((c0)//n, (c0+m-1)//n+1):
                b = s.block(bx, by)
                if b is None: continue
                rr0, rr1 = max(r0, by*n), min(r0+m, by*n+n); cc0, cc1 = max(c0, bx*n), min(c0+m, bx*n+n)
                out[rr0-r0:rr1-r0, cc0-c0:cc1-c0] = b[rr0-by*n:rr1-by*n, cc0-bx*n:cc1-bx*n]
        out[(out < 50) | (out > 700)] = np.nan
        if np.isnan(out).any():
            k = 2**(z-s.back[0]); pb = pad//k+2; a = s.back[1](s.back[0], x//k, y//k, pb+512//k*0)
            # part of the coarser tile that this one covers
            q = 512//k; ox = (x % k)*q+pb; oy = (y % k)*q+pb; mm = np.arange(m, dtype=np.float32); g = (mm-pad+0.5)/k-0.5
            yy, xx = np.meshgrid(oy+g, ox+g, indexing="ij"); up = ndimage.map_coordinates(a, [yy, xx], order=1, mode="nearest"); hole = np.isnan(out); out[hole] = up[hole]
        return out
def save(theme, z, x, y, data, ext="webp"):
    d = f"{OUT}/{theme}/{z}"; os.makedirs(d, exist_ok=True); open(f"{d}/{x}_{y}.{ext}", "wb").write(data)
