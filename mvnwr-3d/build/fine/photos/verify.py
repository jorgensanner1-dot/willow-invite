"""verify.py <folder of a theme> [<second folder whose tiles lie beside or above> ...]
Opens every tile: size, mode, white or black share, mean colour; steps at the borders between neighbours compared with steps inside; brightness between levels."""
import sys, os, glob, collections, numpy as np, concurrent.futures as cf
from PIL import Image
L = np.array([.3, .59, .11], np.float32)
def look(p):
    im = Image.open(p); im.load(); a = np.asarray(im.convert("RGB")); l = a.astype(np.float32)@L
    return p, im.size, im.mode, os.path.getsize(p), float((a.min(-1) > 250).mean()), float((a.max(-1) < 12).mean()), a.reshape(-1, 3).mean(0), l[:, 0], l[:, -1], l[0], l[-1], float(np.abs(np.diff(l[:, ::51], axis=0)).mean()), float(np.abs(l[1:]-l[:-1]).mean()), l.reshape(2, 256, 2, 256).mean((1, 3))
if __name__ == "__main__":
    top = sys.argv[1]; R = {}
    with cf.ProcessPoolExecutor(2) as ex:
        for r in ex.map(look, sorted(glob.glob(top+"/*/*.avif")), chunksize=32): z = int(r[0].split("/")[-2]); x, y = map(int, os.path.basename(r[0])[:-5].split("_")); R[z, x, y] = r
    by = collections.defaultdict(list); [by[k[0]].append(k) for k in R]
    for z in sorted(by):
        K = by[z]; s = np.array([R[k][3] for k in K]); odd = [k for k in K if R[k][1] != (512, 512) or R[k][2] != "RGB"]; white = [k for k in K if R[k][4] > .25]; black = [k for k in K if R[k][5] > .25]
        e, n = [], []
        for _, x, y in K:
            a, b, c = R[z, x, y], R.get((z, x+1, y)), R.get((z, x, y+1))
            if b: e.append(np.abs(a[8]-b[7]).mean()); n.append(a[12])
            if c: e.append(np.abs(a[10]-c[9]).mean()); n.append(a[12])
        d = [R[k][13][j, i]-R[z+1, k[1]*2+i, k[2]*2+j][13].mean() for k in K for i in (0, 1) for j in (0, 1) if (z+1, k[1]*2+i, k[2]*2+j) in R]
        print(f"level {z}: {len(K)} tiles, {s.sum()/1e6:.1f} MB, mean {s.mean()/1024:.1f} KB, largest {s.max()/1024:.0f} KB | wrong size {len(odd)} | over a quarter white {len(white)} {white[:3]} black {len(black)} {black[:3]} | step at tile borders {np.mean(e) if e else 0:.2f} against {np.mean(n) if n else 0:.2f} inside, largest border {max(e) if e else 0:.1f} | brighter than the next finer level by {np.mean(d) if d else 0:+.2f} (largest {max(map(abs, d)) if d else 0:.1f})", flush=True)
