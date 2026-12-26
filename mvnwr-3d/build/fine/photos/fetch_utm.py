"""Spring photo on its own pixel grid, in blocks, averaged to true pixels.
usage: fetch_utm.py <layer> <reduction 1 2 4 8 16> <oversampling, odd> <block px> <tile zoom> <list file ...|domain>    (tile lists say which area is needed)
A block <bx>_<by>.tif holds the pixels bx*n .. bx*n+n-1 of the picture reduced by that factor; the grid starts at the photo's upper left corner."""
import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from src import *
import concurrent.futures as cf, rasterio, pyproj, math
from rasterio.transform import from_origin
sys.path.insert(0, W+"/work/raster"); import domain as D
GRID = {"met25": (415738.5, 5031724.8, .3), "fsa2025": (182228.804772, 5478533.988642, .6), "hen22": (439354.1124, 5010478.2696, .1524), "dak26": (472595.7528, 4975786.086, .1524)}
name, f, k, n, z = sys.argv[1], *map(int, sys.argv[2:6]); lists = sys.argv[6:]; layer = name.removesuffix("_all")      # met25: where the photo exists; fsa2025: where it fills gaps of met25; <layer>_all: everywhere
OX, OY, RES = GRID[layer]; px = RES*f; out = f"{RAW}/{name}/L{f}"; os.makedirs(out, exist_ok=True)
T = set()
for l in lists: T |= set(D.domain_tiles(z)) if l == "domain" else {tuple(map(int, q.split())) for q in open(l if l.startswith("/") else f"{W}/work/raster/{l}")}
tr = pyproj.Transformer.from_crs(3857, 26915, always_xy=True); B = set(); size = n*px
from scipy import ndimage
from spring_grid import CX0, CY1, CR
alpha, cov = np.load(HERE+"/alpha.npy"), np.load(HERE+"/cover.npy")
for t in T:
    x0, y0, x1, y1 = D.bounds(z, *t); m = 12*px                     # margin for resampling
    u, v = tr.transform([x0, x1, x0, x1, (x0+x1)/2, (x0+x1)/2, x0, x1], [y0, y0, y1, y1, y0, y1, (y0+y1)/2, (y0+y1)/2])
    for bx in range(math.floor((min(u)-m-OX)/size), math.floor((max(u)+m-OX)/size)+1):
        for by in range(math.floor((OY-max(v)-m)/size), math.floor((OY-min(v)+m)/size)+1): B.add((bx, by))
def covered(b):
    """does a block hold spring photo (met25), or is it needed as a filling (summer photo)?"""
    if name != layer: return True
    x = OX+b[0]*size; y = OY-b[1]*size; w = lambda v: v[max(0, int((CY1-y)/CR)-3):max(0, int((CY1-y+size)/CR)+4), max(0, int((x-CX0)/CR)-3):max(0, int((x+size-CX0)/CR)+4)]; q = w(cov)
    return q.size > 0 and q.any() if layer == "met25" else w(alpha).size == 0 or w(alpha).min() < .999
B = sorted((b for b in B if covered(b)), key=lambda b: (b[1], b[0])); print("tiles", len(T), "blocks", len(B), "true Mpx", round(len(B)*n*n/1e6), flush=True)
def get(b):
    p = f"{out}/{b[0]}_{b[1]}.tif"
    if os.path.exists(p): return b, 0
    x = OX+b[0]*size; y = OY-b[1]*size
    if k == 1: raw, im = getmap(layer, (x, y-size, x+size, y), n, n, say=print)
    else:
        q = (n+2)*k; raw, im = getmap(layer, (x-px, y-size-px, x+size+px, y+px), q, q, say=print); s = (k+1)//2; im = im.crop((s, s, s+n*k, s+n*k)).reduce(k)
    a = np.asarray(im).transpose(2, 0, 1)
    with rasterio.open(p+".part", "w", driver="GTiff", width=n, height=n, count=3, dtype="uint8", crs="EPSG:26915", transform=from_origin(x, y, px, px), tiled=True, blockxsize=256, blockysize=256, compress="zstd", predictor=2, zstd_level=3, photometric="rgb", interleave="pixel") as d: d.write(a)
    os.replace(p+".part", p); return b, len(raw)
t = time.time(); tot = 0; bad = 0
with cf.ThreadPoolExecutor(3) as ex:
    fs = [ex.submit(get, b) for b in B]
    for i, fu in enumerate(cf.as_completed(fs), 1):
        try: b, s = fu.result(); tot += s
        except Exception as e: bad += 1; print("FAILED", repr(e)[:200], flush=True)
        if i % 25 == 0 or i == len(B): print(f"{i}/{len(B)} {tot/1e6:.0f} MB {time.time()-t:.0f}s bad {bad}", flush=True)
