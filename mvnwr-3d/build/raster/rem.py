"""Height of the ground above the nearest river surface (relative elevation), on the zoom-13 grid, averaged 2x2."""
import sys, os, numpy as np, geopandas as gpd, time
from scipy import ndimage
import domain as D
t0 = time.time()
dem = np.load(os.environ["MVNWR3D_WORK"]+"/out/ras/dem13.npy", mmap_mode="r"); X0, Y0, X1, Y1 = np.load(os.environ["MVNWR3D_WORK"]+"/out/ras/dem13_grid.npy")
res = D.span(13)/512; gx0, _, _, gy1 = D.bounds(11, X0, Y0); H, W = dem.shape
C = 2; h, w = H//C, W//C
small = np.empty((h, w), np.float32)
for r in range(0, h, 1024):
    b = np.asarray(dem[r*C:min(h, r+1024)*C]); small[r:r+b.shape[0]//C] = b.reshape(b.shape[0]//C, C, w, C).mean((1, 3))
r = gpd.read_file(os.environ["MVNWR3D_WORK"]+"/out/pdfvec/river_line.gpkg").to_crs(3857)
zr = np.full((h, w), np.nan, np.float32); cs = res*C
for g in r.geometry:
    n = max(2, int(g.length/56)); P = np.array([g.interpolate(i/n, normalized=True).coords[0] for i in range(n+1)])
    c = ((P[:, 0]-gx0)/res).astype(int); q = ((gy1-P[:, 1])/res).astype(int); z = np.full(len(P), np.nan)
    for i, (a, b) in enumerate(zip(q, c)):
        win = dem[max(0, a-6):a+7, max(0, b-6):b+7]
        if win.size: z[i] = np.nanmin(win)
    ok = np.isfinite(z)
    if ok.sum() < 2: continue
    z = np.interp(np.arange(len(z)), np.flatnonzero(ok), z[ok]); k = min(31, len(z)//2*2-1 if len(z) > 3 else 1)
    if k > 2: z = ndimage.uniform_filter1d(ndimage.minimum_filter1d(z, k, mode="nearest"), k, mode="nearest")
    for a, b, v in zip(q//C, c//C, z):
        if 0 <= a < h and 0 <= b < w and not (zr[a, b] <= v): zr[a, b] = v
m = np.isnan(zr); print("river cells", int((~m).sum()), f"{time.time()-t0:.0f}s", flush=True)
# nearest river station on a coarser grid, then smoothed
K = 4; hh, ww = h//K, w//K
zc = np.nanmin(np.where(np.isnan(zr[:hh*K, :ww*K]), np.inf, zr[:hh*K, :ww*K]).reshape(hh, K, ww, K), axis=(1, 3)); zc[~np.isfinite(zc)] = np.nan
idx = ndimage.distance_transform_edt(np.isnan(zc), return_distances=False, return_indices=True)
near = ndimage.gaussian_filter(zc[tuple(idx)], 5)
near = ndimage.zoom(near, (h/hh, w/ww), order=1)[:h, :w]
rem = small - near; np.save(os.environ["MVNWR3D_WORK"]+"/out/ras/rem13h.npy", rem.astype(np.float32)); np.save(os.environ["MVNWR3D_WORK"]+"/out/ras/near13h.npy", near.astype(np.float32))
print("rem", rem.shape, float(rem.min()), float(rem.max()), f"{time.time()-t0:.0f}s")
