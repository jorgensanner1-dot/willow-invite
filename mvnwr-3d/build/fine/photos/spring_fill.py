"""The summer photo made to look like spring, for the places where the spring photo has no picture.   run once: works out the slow gains -> fill.npz"""
import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from spring_look import *
LUM = np.array([.30, .59, .11], np.float32)
def dry(a):
    """green -> straw and brown; everything that is not green keeps its colour. a: raw summer picture, float 0..255"""
    r, g, b = a[..., 0], a[..., 1], a[..., 2]; l = a@LUM; ex = np.maximum(g-np.maximum(r, b*.9+8), 0)                 # how green
    v = np.clip((2*g-r-b)/np.maximum(l, 20)/.35, 0, 1)
    r2 = r+ex*1.25+l*.05*v; g2 = g-ex*.10; b2 = b+np.maximum(g-b, 0)*.28*v; o = np.dstack([r2, g2, b2]); m = o@LUM
    o = o*((l*(1+.10*v))/np.maximum(m, 1))[..., None]                          # brightness as before, a little lighter: dry plants are paler
    c = o-(o@LUM)[..., None]; return np.clip(o-c*(.18*v)[..., None], 0, 255)
def base(a): q = np.clip(dry(a)/255, 0, 1)**.92; return (q+(q*q*(3-2*q)-q)*.45)*255          # same kind of contrast as the spring picture
class Fill:
    def __init__(s): Z = np.load(HERE+"/fill.npz"); s.g = Z["g"]
    def at(s, x, y): p = [(CY1-y)/GS-.5, (x-CX0)/GS-.5]; return np.stack([ndimage.map_coordinates(s.g[..., i], p, order=1, mode="nearest") for i in range(3)], -1)
    def look(s, a, x, y):
        g = s.at(x, y)
        if g.shape[:2] != a.shape[:2]:
            n, m = a.shape[:2]; h, k = g.shape[:2]; p = np.meshgrid((np.arange(n)+.5)/n*(h-1), (np.arange(m)+.5)/m*(k-1), indexing="ij"); g = np.dstack([ndimage.map_coordinates(g[..., i], p, order=1, mode="nearest") for i in range(3)])
        return base(a.astype(np.float32))*g
if __name__ == "__main__":
    from spring_grid import coarse
    K, M = 2, 6; H, V = NY//K, NX//K; dn2 = lambda a: a.reshape(H, K, V, K, 3).astype(np.float32).mean((1, 3)); s, f = dn2(coarse("met25")), dn2(coarse("fsa2025")); cov = np.load(HERE+"/cover.npy").reshape(H, K, V, K).all((1, 3))
    yy, xx = np.mgrid[0:H, 0:V]; x, y = CX0+(xx+.5)*CR*K, CY1-(yy+.5)*CR*K; so = spring(s, CX0, CY1, CR*K, Fields()); fo = base(f)
    has = f.min(-1) < 250; ls, lf = s.mean(-1), f.mean(-1); ws = (cov & (ls > 38) & (ls < 170) & ~((s[..., 0] < 45) & (s[..., 2] > s[..., 0]+14))).astype(np.float32); wf = (has & (lf > 60) & (lf < 190) & (f[..., 1] > f[..., 2]-3)).astype(np.float32)
    h, v = H//M, V//M; dn = lambda q: q.reshape(h, M, v, M).sum((1, 3)); g = ndimage.gaussian_filter; u = 1000/GS
    def low(a, w, km, far): W0 = dn(w); d = sum(k*g(W0, q*u) for q, k in ((km, 1), *far)); return np.dstack([sum(k*g(dn(a[..., i]*w), q*u) for q, k in ((km, 1), *far))/np.maximum(d, 1e-9) for i in range(3)])
    # only spring land within some km of the edge counts for the aim, so that the two sides meet
    T = low(so, ws, 3, ((8, .03), (25, .002), (60, 1e-4))); Lf = low(fo, wf, 3, ((8, .03), (25, .002))); G = np.clip(T/np.maximum(Lf, 20), .6, 1.7).astype(np.float32); np.savez(HERE+"/fill.npz", g=G)
    print("aim", T.reshape(-1, 3).mean(0).round(0), "gain", [np.percentile(G[..., i], (2, 50, 98)).round(2).tolist() for i in range(3)])
    al = np.load(HERE+"/alpha.npy").reshape(H, K, V, K).mean((1, 3))[..., None]; fo2 = fo*Fill().at(x, y); o = so*al+fo2*(1-al); o[~has & ~cov] = 255
    Image.fromarray(o.clip(0, 255).astype(np.uint8)).save(HERE+"/look/fill_over.png"); Image.fromarray(o.clip(0, 255).astype(np.uint8)).resize((V//2, H//2), Image.LANCZOS).save(HERE+"/look/fill_over.jpg", quality=90)
