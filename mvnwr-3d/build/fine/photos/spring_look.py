"""Colour of the spring photo (met25), the same for every zoom level.

The raw picture is dark and bluish, and its cast changes from flight strip to flight strip. Steps:
 1 strips: colour steps between the east-west flight strips (strips.npz) are taken out
 2 cast:   what makes paved surfaces blue or yellow, as a function of brightness and of the average land colour within about 4 km (land.npz)
 3 bands:  leftovers of the average land colour in four brightness bands, within about 5 km (bands.npz)
 4 tone:   slow brightness correction, black level, one curve that opens the shadows, a little more colour for pale tones, a warm tint"""
import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from src import *
from scipy import ndimage
import math
from scipy.interpolate import PchipInterpolator
from spring_grid import CX0, CY1, CR, NX, NY                                # grid of the slow fields (EPSG:26915)
GS, SS, SX = 230.4, 38.4, 26*38.4                                          # cells of the fields; rows and columns of the strip profiles
# cast of a paved surface against the green value: fixed part (A) and part that follows the average land colour of the area (B)
LV  = np.array([0, 15, 26, 37, 49, 64, 79, 93, 107, 130, 166, 200, 235, 256], np.float32)
A_B = np.array([8, 14, 13.5, 12.5, 10.5, 7.5, 2.8, -1.6, -3.2, -3.4, -2.6, -1.6, 0, 0], np.float32); B_B = np.array([0, .1, .6, 1, 1.3, 1.45, 1.6, 1.5, 1.35, 1.05, .7, .4, 0, 0], np.float32)
A_R = np.array([-5, -7, -9, -7.8, -5.6, -4.8, -3.8, -1.6, -.8, -.4, -.4, -.3, 0, 0], np.float32); B_R = np.array([0, .2, .6, .8, .95, 1.1, 1.25, 1.3, 1.35, 1.3, .9, .5, 0, 0], np.float32)
BAND = np.array([45, 72, 100, 137], np.float32); AIM_B = np.array([-7.5, -7.0, -5.8, -6.2], np.float32); AIM_R = np.array([4.8, 4.6, 4.2, 4.6], np.float32); BSTR = .8       # wanted average land colour in four brightness bands
COOL = 7.                                                                  # dark things that are not brown (water, shade, fresh asphalt) stay a little cool
DARK = 10.; TARGET, EVEN = 90., .70
CURVE_X = np.array([0, 4, 12, 25, 45, 70, 95, 120, 150, 185, 220, 245, 300], np.float32)
CURVE_Y = np.array([34, 41, 53, 72, 98, 127, 151, 171, 192, 214, 232, 244, 254], np.float32)
SAT = 1.24; VIB = .48; WARM = np.array([1.015, 1.0, .978], np.float32); LUMA = np.array([.30, .59, .11], np.float32)
_C = PchipInterpolator(CURVE_X, CURVE_Y)(np.linspace(0, 300, 2401)).astype(np.float32)
_T = [np.interp(np.arange(257), LV, v).astype(np.float32) for v in (A_B, B_B, A_R, B_R)]
def cast(g, fb, fr): i = np.clip(g, 0, 255).astype(np.int32); return _T[0][i]+_T[1][i]*fb, _T[2][i]+_T[3][i]*fr
def even(a, f):
    """a: float picture 0..255, f: list of fields as from Fields.at (strips b, r; land colour b, r; gain; bands b x 4, r x 4), or shorter"""
    r, g, b = a[..., 0], a[..., 1], a[..., 2]; l = (r+g+b)/3; w = np.clip((235-l)/90, 0, 1); b = b-f[0]*w; r = r-f[1]*w
    cb, cr = cast(g*.8+l*.2, f[2], f[3]); r = r-cr; t = np.clip((g-r+1)/5, 0, 1)*np.clip((62-g)/24, 0, 1); b = b-cb+COOL*t
    if len(f) > 5:
        u = np.clip(np.interp(l, BAND, [0, 1, 2, 3]).astype(np.float32), 0, 2.999); keep = np.clip((l-18)/20, 0, 1)*np.clip((225-l)/50, 0, 1)*(1-t)*BSTR; db = np.zeros_like(l); dr = np.zeros_like(l)
        for k in range(4): h = np.maximum(1-np.abs(u-k), 0); db += h*(f[5+k]-AIM_B[k]); dr += h*(f[9+k]-AIM_R[k])
        b = b-db*keep; r = r-dr*keep
    q = np.clip((27-l)/12, 0, 1); r = r*(1-q)+(g-5)*q; b = b*(1-q)+(g+7)*q                 # the darkest tones get one common cool tint: their own colour is only noise
    b = b-np.clip(b-g, 0, 14)*np.clip((r-g+1)/4, 0, 1)*.85                                  # no purple: wet dark soil is brown
    t = np.clip(1-(g-b)/15, 0, 1)*np.clip(1-(b-g-6)/14, 0, 1)*np.clip((g-37)/11, 0, 1); r = r+np.maximum(g-r, 0)*t*.9      # no teal: paved surfaces are grey (green lawns, blue things and water stay)
    return np.dstack([r, g, b]).astype(np.float32)
def tone(e, gain):
    v = np.maximum(e-DARK, 0)*(gain[..., None] if np.ndim(gain) else gain)+np.minimum(e-DARK, 0)*.5; i = np.clip(v*8, 0, 2399.99); k = i.astype(np.int32); i -= k; o = _C[k]*(1-i)+_C[k+1]*i
    l = (o@LUMA)[..., None]; c = o.max(-1, keepdims=True)-o.min(-1, keepdims=True); return (l+(o-l)*(1+(SAT+VIB*np.exp(-c/28)-1)*np.clip((l-30)/50, .35, 1)))*WARM
def stretch(m, n, k):
    """a mesh whose first and last nodes lie on the edges of the picture -> n x k pixels, linear"""
    for ax, s in ((0, n), (1, k)):
        h = m.shape[ax]; u = (np.arange(s)+.5)/s*(h-1); i = np.minimum(u.astype(int), max(h-2, 0)); f = (u-i).astype(np.float32); f = f[:, None] if ax == 0 else f[None]
        m = np.take(m, i, ax)*(1-f)+np.take(m, np.minimum(i+1, h-1), ax)*f
    return m
class Fields:
    def __init__(s, km=4.0, bands=True, strips=True):
        Z = np.load(HERE+"/land.npz"); lw, lb = Z["lw"], Z["lb"]; g = ndimage.gaussian_filter; q = km*1000/GS; far = g(lw, 5*q); den = np.maximum(g(lw, q)+.02*far, 1e-6); L = np.dstack([(g(lb[..., i], q)+.02*g(lb[..., i], 5*q))/den for i in range(3)])
        fb, fr = (L[..., 2]-L[..., 1]).astype(np.float32), (L[..., 0]-L[..., 1]).astype(np.float32); cb, cr = cast(L[..., 1], fb, fr); lum = .3*(L[..., 0]-cr)+.59*L[..., 1]+.11*(L[..., 2]-cb)
        s.slow = [fb, fr, np.clip((TARGET/np.maximum(lum-DARK, 20))**EVEN, .75, 1.6).astype(np.float32)]
        if bands: Z = np.load(HERE+"/bands.npz"); s.slow += list(Z["b"])+list(Z["r"])
        s.st = [np.zeros((2, 2), np.float32)]*2
        if strips: Z = np.load(HERE+"/strips.npz"); s.st = [Z["b"], Z["r"]]
    def at(s, x, y):
        """fields at points"""
        m = lambda v, c, d: ndimage.map_coordinates(v, [(CY1-y)/c-.5, (x-CX0)/d-.5], order=1, mode="nearest"); return [m(v, SS, SX) for v in s.st]+[m(v, GS, GS) for v in s.slow]
    def window(s, x0, y1, px, n, k, b=None):
        """fields for a north-up window of n x k pixels with its upper left corner at x0, y1, constant in squares of b x b pixels (they change so slowly that no edge shows)"""
        b = b or max(1, min(16, int(20/px))); y = y1-(np.arange(math.ceil(n/b))+.5)*b*px; x = x0+(np.arange(math.ceil(k/b))+.5)*b*px; y, x = np.meshgrid(y, x, indexing="ij"); return s.at(x, y), b
def spring(a, x0, y1, px, F, smooth=0.):
    """a: raw picture (h, w, 3), north up, upper left corner x0, y1 (EPSG:26915), pixel px metres -> toned float32 picture"""
    f, b = F.window(x0, y1, px, *a.shape[:2]); h, w = a.shape[:2]; out = np.empty((h, w, 3), np.float32); rows = 512//b*b
    for i in range(0, h, rows):
        j = min(h, i+rows); u, v = max(0, i-6), min(h, j+6); q = a[u:v].astype(np.float32)
        if smooth:                                                         # less colour noise: the colour, not the brightness, is averaged over a pixel or so
            l = q.mean(-1); q = np.dstack([l+ndimage.gaussian_filter(q[..., c]-l, smooth, truncate=3) for c in range(3)])
        g = [np.repeat(np.repeat(z[i//b:math.ceil(j/b)], b, 0)[:j-i], b, 1)[:, :w] for z in f]; out[i:j] = tone(even(q[i-u:i-u+j-i], g), g[4])
    return out
def tone_even(a, f): return tone(even(a.astype(np.float32), f), f[4])
