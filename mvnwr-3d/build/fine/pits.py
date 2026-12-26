"""Two gravel pits beside the river in Burnsville and Bloomington are much deeper than the river but separated from it by higher ground.
In the satellite picture of June 26, 2024, two days before the crest, they were dry. So the high water must not fill them before the river
is high enough to run over that ground: here the pits get the height of the lowest place in their rim.

usage: pits.py <folder with the tiles of "rem">        (running it twice changes nothing more)
"""
import io, math, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

TOP, FINE = sys.argv[1], 14
SEEDS = {"Burnsville": (-93.3010, 44.7850), "Bloomington": (-93.3006, 44.7917)}      # a point in each pit
W, S, E, N = -93.325, 44.770, -93.280, 44.800                                        # the land around them, with the river


def xy(lon, lat, z):
    k, s = 2**z*512, math.sin(math.radians(lat))
    return (lon+180)/360*k, (.5-math.log((1+s)/(1-s))/(4*math.pi))*k


def tiles(z):
    """The tiles around the pits: path -> (column, row, numbers)."""
    (x0, y0), (x1, y1) = xy(W, N, z), xy(E, S, z)
    for tx in range(int(x0)//512, int(x1)//512+1):
        for ty in range(int(y0)//512, int(y1)//512+1):
            p = f"{TOP}/{z}/{tx}_{ty}.webp"
            if os.path.exists(p):
                yield p, tx, ty, np.asarray(Image.open(p).convert("RGB"))[..., 0].copy()


(x0, y0), (x1, y1) = [tuple(map(int, xy(lon, lat, FINE))) for lon, lat in ((W, N), (E, S))]
big = np.full((y1-y0, x1-x0), 255, np.uint8)
for _, tx, ty, t in tiles(FINE):
    X0, X1, Y0, Y1 = max(x0, tx*512), min(x1, tx*512+512), max(y0, ty*512), min(y1, ty*512+512)
    big[Y0-y0:Y1-y0, X0-x0:X1-x0] = t[Y0-ty*512:Y1-ty*512, X0-tx*512:X1-tx*512]
rim = np.zeros(big.shape, bool)
rim[[0, -1]] = rim[:, [0, -1]] = True
level = np.zeros(big.shape, np.uint8)
for name, seed in SEEDS.items():
    px, py = (int(a-b) for a, b in zip(xy(*seed, FINE), (x0, y0)))
    pit = None
    for h in range(int(big[py, px])+1, 255):                              # tenths of a metre: up to where does the pit stay closed?
        low, _ = ndimage.label(big < h)
        now = low == low[py, px]
        if (now & rim).any():
            break
        pit = now
    if pit is None:
        print(name, "is closed already")
        continue
    level[pit] = h-1
    print(f"{name}: closed up to {(h-1)/10} m ({(h-1)/3.048:.0f} ft) above the river, {pit.sum()} points")
changed = 0
for z in sorted(map(int, os.listdir(TOP))):
    k = 2.**(FINE-z)
    for p, tx, ty, t in tiles(z):
        c, r = np.meshgrid((np.arange(512)+tx*512+.5)*k-x0, (np.arange(512)+ty*512+.5)*k-y0)
        ok = (c >= 0) & (r >= 0) & (c < big.shape[1]) & (r < big.shape[0])
        new = t.copy()
        new[ok] = np.maximum(t[ok], level[r[ok].astype(int), c[ok].astype(int)])
        if (new != t).any():
            b = io.BytesIO()
            Image.fromarray(np.dstack([new]*3)).save(b, "WEBP", lossless=True, quality=100, method=6, exact=True)
            open(p, "wb").write(b.getvalue())
            changed += 1
print(changed, "tiles written")
