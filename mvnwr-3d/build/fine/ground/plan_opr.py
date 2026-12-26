"""Which 0.5 m files cover the zones, and how large are they?"""
import json, os, re, sys, numpy as np
from pyproj import Transformer
from shapely.geometry import box, Polygon
from shapely.ops import unary_union
from shapely.strtree import STRtree
W = os.environ["MVNWR3D_WORK"]; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import domain as D
R = json.load(open(W + "/raw/fine_ground/meta/opr_files.json")); T = Transformer.from_crs(3857, 26915, always_xy=True)
F = []
for s, ks in R.items():
    for k, n in ks:
        m = re.search(r"_(\d+)_(\d+)\.tif$", k); e, nn = m.group(1), m.group(2)
        if len(e) == 3: x0, y0, w = int(e)*1000, int(nn)*1000, 1000
        else: x0, y0, w = int(e)*100, int(nn)*100, 500
        F.append((k, n, x0, y0, w))
rd = lambda n: [tuple(map(int, l.split())) for l in open(f"{W}/work/raster/{n}")]
def foot(z, x, y):
    x0, y0, x1, y1 = D.bounds(z, x, y); u = np.linspace(0, 1, 5); P = [(x0+(x1-x0)*a, y0) for a in u]+[(x1, y0+(y1-y0)*a) for a in u]+[(x1-(x1-x0)*a, y1) for a in u]+[(x0, y1-(y1-y0)*a) for a in u]
    return Polygon([T.transform(*p) for p in P])
tree = STRtree([box(x, y, x+w, y+w) for _, _, x, y, w in F]); need = {}
for z, n in ((14, "detail14.txt"), (15, "detail15.txt"), (16, "detail16.txt"), (16, "near16.txt")):
    g = unary_union([foot(z, *t).buffer(8) for t in rd(n)]); hit = [int(i) for i in tree.query(g, predicate="intersects")]
    by = {}
    for i in hit: by.setdefault(F[i][0].split("/")[-3], []).append(F[i][1])
    cov = unary_union([box(F[i][2], F[i][3], F[i][2]+F[i][4], F[i][3]+F[i][4]) for i in hit]); miss = g.difference(cov)
    print(n, "files", len(hit), round(sum(F[i][1] for i in hit)/1e9, 2), "GB; zone km2", round(g.area/1e6, 1), "not covered km2", round(miss.area/1e6, 2), {k: (len(v), round(sum(v)/1e6)) for k, v in by.items()})
    need[n] = [F[i] for i in hit]
json.dump(need, open(W + "/work/fine/ground/opr_need.json", "w"))
