"""The present tiles as the app shows them: decode, take the nearest larger tile, stretch it bilinearly (same arithmetic as tiles-worker.js)."""
from src import *
import functools
from PIL import Image
def have(root, theme, z): d = f"{root}/{theme}/{z}"; return {tuple(map(int, f.split(".")[0].split("_"))) for f in os.listdir(d)} if os.path.isdir(d) else set()
class Tiles:
    """roots: folders in the order in which they count, the first that has a tile wins"""
    def __init__(s, theme, *roots): s.t, s.roots = theme, roots; s.idx = {}
    def path(s, z, x, y):
        for r in s.roots:
            if (r, z) not in s.idx: s.idx[(r, z)] = have(r, s.t, z)
            if (x, y) in s.idx[(r, z)]: return f"{r}/{s.t}/{z}/{x}_{y}.webp"
    def nearest(s, z, x, y, top=99):
        for d in range(0, z+1):
            if z-d > top: continue
            p = s.path(z-d, x >> d, y >> d)
            if p: return p, d
        return None, None
    @functools.lru_cache(40)
    def read(s, p):
        a = np.asarray(Image.open(p).convert("RGB"), np.float64)
        return a[..., 0]*64+a[..., 1]*.25+a[..., 2]*.25/256+100 if s.t == "dem" else a[..., 0]
    def shown(s, z, x, y, top=99):
        """what the app draws for this tile when only levels up to 'top' exist"""
        p, d = s.nearest(z, x, y, top)
        if p is None: return None
        a = s.read(p); return a if d == 0 else stretch(a, d, x, y)
    def smooth(s, z, x, y, top=99):
        """the same surface without breaks: points beyond the border of the larger tile come from its neighbours (the app only repeats the last point there)"""
        for d in range(0, z+1):
            if z-d <= top and s.path(z-d, x >> d, y >> d): break
        else: return None
        if d == 0: return s.read(s.path(z, x, y))
        Z, X, Y = z-d, x >> d, y >> d; k = 2**d; n = 512//k; m = (np.arange(512)+.5)/k-.5; v = (y % k)*n+m+1; u = (x % k)*n+m+1; a = np.empty((514, 514)); a[1:-1, 1:-1] = s.read(s.path(Z, X, Y))
        for j in (-1, 0, 1):
            for i in (-1, 0, 1):
                if not (i or j): continue
                if (i < 0 and u[0] >= 1) or (i > 0 and u[-1] <= 512) or (j < 0 and v[0] >= 1) or (j > 0 and v[-1] <= 512): b = None
                else: b = s.smooth(Z, X+i, Y+j, top)
                r = {-1: slice(0, 1), 0: slice(1, 513), 1: slice(513, 514)}; f = {-1: slice(511, 512), 0: slice(0, 512), 1: slice(0, 1)}; e = {-1: slice(1, 2), 0: slice(1, 513), 1: slice(512, 513)}
                a[r[j], r[i]] = b[f[j], f[i]] if b is not None else a[e[j], e[i]]
        r = np.minimum(512, v.astype(int)); c = np.minimum(512, u.astype(int)); fy = (v-r)[:, None]; fx = (u-c)[None]
        return (a[r][:, c]*(1-fx)+a[r][:, c+1]*fx)*(1-fy)+(a[r+1][:, c]*(1-fx)+a[r+1][:, c+1]*fx)*fy
def stretch(a, d, x, y):
    k = 2**d; n = 512//k; m = (np.arange(512)+.5)/k-.5; v = np.clip((y % k)*n+m, 0, 511); u = np.clip((x % k)*n+m, 0, 511)
    r = np.minimum(510, v.astype(int)); c = np.minimum(510, u.astype(int)); fy = (v-r)[:, None]; fx = (u-c)[None]
    A = a[r][:, c]; B = a[r][:, c+1]; C_ = a[r+1][:, c]; E = a[r+1][:, c+1]; return (A*(1-fx)+B*fx)*(1-fy)+(C_*(1-fx)+E*fx)*fy
def feather(x, y, zone, n):
    """1 inside the zone, falling to 0 at its outer edge over n pixels; zone: set of tiles of the same level"""
    m = np.arange(512)+.5; w = np.full((512, 512), np.inf)
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            if (i or j) and (x+i, y+j) not in zone:
                dx = {-1: m, 0: np.zeros(512), 1: 512-m}[i]; dy = {-1: m, 0: np.zeros(512), 1: 512-m}[j]; w = np.minimum(w, np.hypot(dx[None], dy[:, None]))
    k = np.clip((w-.5)/n, 0, 1); return k*k*(3-2*k)
