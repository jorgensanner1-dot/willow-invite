"""Let the valley tint and the high water fade out at the edge of the detailed elevation instead of ending in a straight line or in stripes."""
from common_r import *
import build_rem as BR, io, glob
from PIL import Image
n = 0
for p in sorted(glob.glob(f"{OUT}/rem/*/*.webp")):
    z = int(p.split("/")[-2]); x, y = map(int, os.path.basename(p)[:-5].split("_")); f = 2.0**(11-z)
    gx = (x*f-X0)*512/f + np.arange(512) + .5; gy = (y*f-Y0)*512/f + np.arange(512) + .5; w, h = DEM.shape[1]/2**(13-z), DEM.shape[0]/2**(13-z)
    ramp = 1400/(D.span(z)/512*.711)                                                                      # 1.4 km in pixels
    k = np.minimum.outer(np.clip(np.minimum(gy, h-gy)/ramp, 0, 1), np.clip(np.minimum(gx, w-gx)/ramp, 0, 1)); k = k*k*(3-2*k)
    if k.min() >= 1: continue
    r = ndimage.gaussian_filter(BR.rem_at(z, x, y, 6), .7)[6:-6, 6:-6]; q0 = np.round(r*10).clip(0, 255)
    q = np.round(255-(255-q0)*k).astype(np.uint8); b = io.BytesIO(); Image.fromarray(np.dstack([q, q, q])).save(b, "WEBP", lossless=True, quality=70, method=4); open(p, "wb").write(b.getvalue()); n += 1
print(n, "tiles faded")
