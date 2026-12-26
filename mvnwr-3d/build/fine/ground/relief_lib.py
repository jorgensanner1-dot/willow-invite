"""Shading in the look of build_relief.py, for the finer levels.  All lengths that make the look are kept in metres, so that z14, z15, z16 and z17 show the same picture, only finer."""
from src import *
import io
from PIL import Image
FL = .06
SHADE = np.array([92, 78, 60], np.float32); PAPER = np.array([0xF5, 0xEE, 0xDE], np.float32)
def hill(z, cell, az, alt, zf):
    """as shade.hill, in single precision"""
    gx = ndimage.sobel(z, 1, mode="nearest")*(zf/(8*cell)); gy = ndimage.sobel(z, 0, mode="nearest")*(-zf/(8*cell)); a, b = np.radians(az), np.radians(alt)
    s = (-gx*(np.sin(a)*np.cos(b)) - gy*(np.cos(a)*np.cos(b)) + np.sin(b))/np.sqrt(gx*gx+gy*gy+1); return np.clip(s, 0, 1)/np.sin(b)
def slopes(h, cell, zf):
    return ndimage.sobel(h, 1, mode="nearest")*(zf/(8*cell)), ndimage.sobel(h, 0, mode="nearest")*(-zf/(8*cell))
def strength(h, cell, zf, wide_m, low=None):
    """h: heights already smoothed; wide_m: radius for 'hollows a little darker' (about 20 m at z15)"""
    h = h.astype(np.float32); gx, gy = slopes(h, cell, zf); q = 1/np.sqrt(gx*gx+gy*gy+1); s = np.zeros_like(h); b = np.radians(42)
    for az, w in ((315, .56), (270, .16), (0, .14), (225, .14)):
        a = np.radians(az); s += w*np.clip((-gx*(np.sin(a)*np.cos(b)) - gy*(np.cos(a)*np.cos(b)) + np.sin(b))*q, 0, 1)/np.sin(b)
    if low is None: low = wide(h, wide_m/cell)
    o = np.tanh((h-low)/9.)
    dk = np.clip(1-s, 0, 1)*.86 + np.clip(-o, 0, 1)*.10; lt = np.clip(s-1, 0, 1)*.42 + np.clip(o, 0, 1)*.03
    return np.clip(FL + dk*(1-FL) - lt, 0, .92)
def wide(h, sigma):
    """gaussian with a large radius, worked out on a coarser copy"""
    f = max(1, int(sigma//6)); n = h.shape[0]//f*f
    if f == 1: return ndimage.gaussian_filter(h, sigma)
    s = h[:n, :n].reshape(n//f, f, n//f, f).mean((1, 3)); g = ndimage.gaussian_filter(s, sigma/f); m = (np.arange(h.shape[0])+.5)/f-.5
    yy, xx = np.meshgrid(m, m, indexing="ij"); return ndimage.map_coordinates(g, [yy, xx], order=1, mode="nearest").astype(np.float32)
def calm(h, r, eps, times=1):
    """Edge-keeping smoothing (guided filter with itself): bumps clearly lower than eps metres inside a window of r pixels are evened out, higher steps stay."""
    h = h.astype(np.float32)
    for _ in range(times):
        base = ndimage.uniform_filter(h, 4*r+1); d = h-base                       # small numbers, so single precision is enough
        m = ndimage.uniform_filter(d, 2*r+1); v = ndimage.uniform_filter(d*d, 2*r+1)-m*m; a = v/(v+eps*eps); b = m-a*m
        h = ndimage.uniform_filter(a, 2*r+1)*d+ndimage.uniform_filter(b, 2*r+1)+base
    return h
def calm_plane(h, r, eps):
    """The same, but against the local plane instead of the local mean, so that even slopes are smoothed too and do not turn into steps."""
    h = h.astype(np.float32); n = 2*r+1; k = np.arange(-r, r+1, dtype=np.float32); u = ndimage.uniform_filter
    g = ndimage.gaussian_filter(h, 2*r); d = h-g
    var = (n*n-1)/12.
    m = u(d, n); mx = ndimage.correlate1d(ndimage.uniform_filter1d(d, n, axis=0), k/n, axis=1)/var; my = ndimage.correlate1d(ndimage.uniform_filter1d(d, n, axis=1), k/n, axis=0)/var
    v = np.maximum(u(d*d, n)-m*m-(mx*mx+my*my)*var, 0); a = v/(v+eps*eps)           # share of the point itself; the rest comes from the plane
    a = u(a, n); return g+a*d+(1-a)*u(m, 3 if r < 3 else r)
def paper(q): a = q.astype(np.float32)[..., None]/255; return (PAPER*(1-a)+SHADE*a).clip(0, 255).astype(np.uint8)
def encode(q, quality=68): b = io.BytesIO(); Image.fromarray(q, "L").convert("RGB").save(b, "WEBP", quality=quality, method=5); return b.getvalue()
