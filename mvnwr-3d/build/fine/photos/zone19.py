"""Tiles of level 19: those that touch a band of 45 m on each side of a refuge trail, or a circle of 120 m around a visitor center, parking lot, boat launch,
overlook or historic place of the refuge.  -> list19.txt: x y and the share of the tile that lies in the 2026 Dakota and in the 2022 Hennepin photo (true pixel 0.15 m)"""
import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from src import *
sys.path.insert(0, W+"/work/raster"); import domain as D
import json, geopandas as gpd, pyproj
from scipy import ndimage
from shapely.geometry import box, Point
from shapely.ops import unary_union, transform
from shapely.prepared import prep
to_m = pyproj.Transformer.from_crs(26915, 3857, always_xy=True).transform; to_u = pyproj.Transformer.from_crs(4326, 26915, always_xy=True).transform
tr = gpd.read_file(W+"/out/vec/trails_fws.gpkg"); KIND = {"visitor_center", "trailhead", "boat_launch", "overlook", "historic"}
P = [(r["lon"], r["lat"]) for r in json.load(open(W+"/out/vec/facilities.json")) if r["kind"] in KIND]+[(r["lon"], r["lat"]) for r in json.load(open(W+"/out/vec/landmarks.json")) if r["name"] in ("Glacial Erratic", "Carver Rapids", "Little Rapids Historical Marker")]
g = unary_union([tr.geometry.union_all().buffer(45), *[Point(*to_u(*p)).buffer(120) for p in P]]); print("trail km", round(tr.length.sum()/1000, 1), "places", len(P), "zone km2", round(g.area/1e6, 2))
m = transform(to_m, g); s = D.span(19); T = []
parts = list(m.geoms) if m.geom_type == "MultiPolygon" else [m]
for q in parts:
    pq = prep(q); x0, y0, x1, y1 = q.bounds
    for x in range(int((x0+D.H)//s), int((x1+D.H)//s)+1):
        for y in range(int((D.H-y1)//s), int((D.H-y0)//s)+1):
            if pq.intersects(box(*D.bounds(19, x, y))): T.append((x, y))
T = sorted(set(T)); near = {tuple(map(int, l.split())) for l in open(W+"/work/raster/near16.txt")}; print("tiles of level 19:", len(T), "| under a tile of near16:", sum((x >> 3, y >> 3) in near for x, y in T))
# where the finer photos exist (9.6 m picture, white outside)
CX, CY = X0-32*.3*1000, Y1-32*.3*3500; M = {}
for l in ("dak26", "hen22"):
    a = np.asarray(Image.open(f"{RAW}/coarse/{l}.png")).min(-1) > 246; lab, n = ndimage.label(a); sz = ndimage.sum_labels(a, lab, range(1, n+1)); M[l] = ndimage.binary_erosion(~np.isin(lab, np.nonzero(sz > 30000)[0]+1), iterations=2)
inv = pyproj.Transformer.from_crs(3857, 26915, always_xy=True); out = []
for x, y in T:
    b = D.bounds(19, x, y); gx, gy = np.meshgrid(np.linspace(b[0], b[2], 6), np.linspace(b[1], b[3], 6)); u, v = inv.transform(gx, gy); c, r = ((u-CX)/9.6).astype(int), ((CY-v)/9.6).astype(int); f = [M[l][r, c].mean() for l in ("dak26", "hen22")]; both = (M["dak26"][r, c] | M["hen22"][r, c]).mean(); out.append((x, y, *f, both))
o = np.array(out); print("wholly in Dakota 2026:", int((o[:, 2] == 1).sum()), "| wholly in Hennepin 2022:", int((o[:, 3] == 1).sum()), "| wholly in the two together:", int((o[:, 4] == 1).sum()), "| none:", int((o[:, 4] == 0).sum()))
open(HERE+"/list19.txt", "w").write("\n".join("%d %d %.2f %.2f %.2f" % q for q in out))
# which blocks of the two photos are needed (for fetch_utm.py)
open(HERE+"/list19_hen.txt", "w").write("\n".join("%d %d" % q[:2] for q in out if q[3] > 0 and q[4] >= .5)); open(HERE+"/list19_dak.txt", "w").write("\n".join("%d %d" % q[:2] for q in out if q[2] > 0 and q[3] < 1 and q[4] >= .5))
