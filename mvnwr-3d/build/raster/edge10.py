"""Zoom 10 tiles that reach past the detailed elevation: take the rest from the coarser surroundings."""
from common_r import *
import build_relief as BR, build_dem as BD, io
from PIL import Image
OUTER = np.load(W + "/out/ras/outer10.npy", mmap_mode="r")
def mixed(z, x, y, pad):
    far = grid_window(OUTER, 10, 240, 364, z, x, y, pad); near = dem_dom(z, x, y, pad); m = 512+2*pad; f = 2**(11-z)
    gx = (x*f-X0)*512/f - pad + np.arange(m) + .5; gy = (y*f-Y0)*512/f - pad + np.arange(m) + .5          # pixels from the edge of the detailed area
    w, h = DEM.shape[1]/2**(13-z), DEM.shape[0]/2**(13-z)
    ax = np.clip(np.minimum(gx, w-gx)/24, 0, 1); ay = np.clip(np.minimum(gy, h-gy)/24, 0, 1); k = np.minimum.outer(ay, ax)
    return (near*k + far*(1-k)).astype(np.float32)
if __name__ == "__main__":
    for x, y in D.domain_tiles(10):
        z = 10
        h = mixed(z, x, y, BR.PAD); cell = D.span(z)/512*np.cos(np.radians(D.lonlat(0, D.H-(y+.5)*D.span(z))[1]))
        q = (BR.strength(h, cell, z)[BR.PAD:-BR.PAD, BR.PAD:-BR.PAD]*255+.5).astype(np.uint8); b = io.BytesIO(); Image.fromarray(q, "L").convert("RGB").save(b, "WEBP", quality=72, method=5); save("relief", z, x, y, b.getvalue()); n1 = b.tell()
        h = ndimage.gaussian_filter(mixed(z, x, y, 4), .6)[4:-4, 4:-4]; k = 3; q = (np.round((h-100)/BD.STEP/k)*k).astype(np.int32).clip(0, 65535)
        b = io.BytesIO(); Image.fromarray(np.dstack([(q >> 8).astype(np.uint8), (q & 255).astype(np.uint8), np.zeros(q.shape, np.uint8)])).save(b, "WEBP", lossless=True, quality=60, method=4); save("dem", z, x, y, b.getvalue())
        print(x, y, n1, b.tell())
