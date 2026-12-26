"""Colour steps between the east-west flight strips of the spring photo. For every row (38.4 m) the average blue and red excess of the land in a window of +-4 km
east-west; what is left after taking off its slow part is the strip pattern -> strips.npz (rows of 38.4 m, columns of 998.4 m)"""
import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from spring_grid import *
K = 2; H, V = NY//K, NX//K; a = coarse("met25").reshape(H, K, V, K, 3).astype(np.float32).mean((1, 3)); c = np.load(HERE+"/cover.npy").reshape(H, K, V, K).all((1, 3)); l = a.mean(-1)
ok = c & (l > 45) & (l < 150) & ~((a[..., 0] < 45) & (a[..., 2] > a[..., 0]+14)); bins = np.arange(45, 151, 5); ib = np.digitize(l, bins); nx, half = 26, 104; cx = np.arange(nx//2, V, nx); res = {}
for nm, v in (("b", a[..., 2]-a[..., 1]), ("r", a[..., 0]-a[..., 1])):
    o = np.zeros_like(v)
    for i in range(1, len(bins)): q = ok & (ib == i); o[q] = np.clip(v[q]-np.median(v[q]), -25, 25)
    P = np.full((H, len(cx)), np.nan, np.float32)
    for j, m in enumerate(cx):
        s = slice(max(0, m-half), m+half+1); w = o[:, s].copy(); w[~ok[:, s]] = np.nan; n = np.isfinite(w).sum(1); w.sort(1); lo = (n*.25).astype(int); hi = np.maximum((n*.75).astype(int), lo+1); cs = np.concatenate([np.zeros((H, 1), np.float32), np.nancumsum(w, 1)], 1); r = np.arange(H); t = (cs[r, hi]-cs[r, lo])/(hi-lo); t[n < 45] = np.nan; P[:, j] = t
    good = np.isfinite(P); Q = np.where(good, P, 0); g = lambda z: ndimage.gaussian_filter1d(z, 4000/38.4, axis=0, mode="constant"); slow = g(Q)/np.maximum(g(good.astype(np.float32)), 1e-3); d = np.where(good, P-slow, 0)
    d = ndimage.median_filter(d, (5, 1)); d = ndimage.gaussian_filter1d(d, .8, axis=0); res[nm] = (d*.92).astype(np.float32); print(nm, "pattern", np.percentile(np.abs(d[good]), (50, 90, 99)).round(2))
np.savez(HERE+"/strips.npz", **res)
