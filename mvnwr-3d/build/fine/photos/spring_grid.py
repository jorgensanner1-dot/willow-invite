"""Slow fields for the spring photo, worked out on a coarse picture (19.2 m) of a wide area: where the photo exists, how much of it is used near its end,
the average land colour around every place, the brightness correction, and leftovers of colour by brightness band.   -> cover.npy alpha.npy land.npz bands.npz"""
import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from src import *
from scipy import ndimage
import concurrent.futures as cf
CR = 19.2; NX, NY = 6720, 6240; CX0, CY1 = X0-CR*1000, Y1-CR*400        # EPSG:26915; whole multiples of the photo's pixels
def coarse(layer):
    p = f"{RAW}/coarse/{layer}_19.png"
    if not os.path.exists(p):
        im = Image.new("RGB", (NX, NY)); w, h = NX//2, NY//2
        def piece(k): i, j = k; x, y = CX0+i*w*CR, CY1-j*h*CR; return i, j, getmap(layer, (x, y-h*CR, x+w*CR, y), w, h)[1]
        with cf.ThreadPoolExecutor(2) as ex:
            for i, j, q in ex.map(piece, [(0, 0), (1, 0), (0, 1), (1, 1)]): im.paste(q, (i*w, j*h))
        os.makedirs(RAW+"/coarse", exist_ok=True); im.save(p, compress_level=1)
    return np.asarray(Image.open(p).convert("RGB"))
EDGE, BLEND = 35., 420.          # metres: nothing is used within EDGE of the photo's end; then it comes in over BLEND
if __name__ == "__main__":
    a = coarse("met25"); w = a.min(-1) > 246; lab, n = ndimage.label(w); s = ndimage.sum_labels(w, lab, range(1, n+1)); out = np.isin(lab, np.nonzero(s > 20000)[0]+1)
    cov = ndimage.binary_erosion(~out, iterations=1, border_value=1); np.save(HERE+"/cover.npy", cov); print("covered", cov.mean().round(4), "outside areas", int((s > 20000).sum()))
    d = ndimage.distance_transform_edt(np.pad(cov, 40, mode="edge"))[40:-40, 40:-40]*CR; t = np.clip((d-EDGE)/BLEND, 0, 1); al = ndimage.gaussian_filter((t*t*(3-2*t)).astype(np.float32), 1.5)*(d > EDGE*.8); np.save(HERE+"/alpha.npy", al.astype(np.float32))
    # average land colour, cells of 230.4 m
    K, M = 2, 6; H, V = NY//K, NX//K; b = a.reshape(H, K, V, K, 3).astype(np.float32).mean((1, 3)); c = cov.reshape(H, K, V, K).all((1, 3)); l = b.mean(-1)
    water = ndimage.binary_dilation((b[..., 0] < 45) & (b[..., 2] > b[..., 0]+14)); land = (c & ~water & (l > 30) & (l < 170)).astype(np.float32)
    h, v = H//M, V//M; dn = lambda q: q.reshape(h, M, v, M).sum((1, 3)); np.savez(HERE+"/land.npz", lw=dn(land), lb=np.dstack([dn(b[..., i]*land) for i in range(3)])); print("fields", h, v)
    import spring_strips                                             # works out strips.npz
    import spring_look as L
    F = L.Fields(bands=False); f, q = F.window(CX0, CY1, CR*K, H, V, 1); e = L.even(b, f); ok = c & ~water & (l < 200)
    db, dr = np.clip(e[..., 2]-e[..., 1], -30, 25), np.clip(e[..., 0]-e[..., 1], -20, 40); g = ndimage.gaussian_filter; q = 5000/L.GS; ob, orr = [], []
    for k, m in enumerate(L.BAND):
        wt = np.interp(l, L.BAND, np.eye(len(L.BAND))[k])*ok; W0, W1 = g(dn(wt), q), g(dn(wt), 4*q); f = lambda z: (g(dn(z*wt), q)+.03*g(dn(z*wt), 4*q))/np.maximum(W0+.03*W1, 1e-6); ob.append(f(db)); orr.append(f(dr))
        print("band", m, "blue-green", np.percentile(ob[-1], (2, 50, 98)).round(1), "red-green", np.percentile(orr[-1], (2, 50, 98)).round(1))
    np.savez(HERE+"/bands.npz", b=np.array(ob, np.float32), r=np.array(orr, np.float32))
