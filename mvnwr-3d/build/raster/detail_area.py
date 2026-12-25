"""Tiles that get more detail: a band around the refuge parcels, the river and the state park lands."""
import os
import sys, geopandas as gpd, numpy as np
from shapely.ops import unary_union
from shapely.geometry import box
import domain as D
V = os.environ["MVNWR3D_WORK"]+"/out/pdfvec/"
rd = lambda n: gpd.read_file(V+n+".gpkg").to_crs(3857).geometry
k = 1/np.cos(np.radians(44.7))        # Mercator stretch
units = unary_union([g.buffer(0) for g in rd("units_poly")]); appr = unary_union(list(rd("approved_line")))
sp = unary_union([g.buffer(0) for g in rd("state_park_poly")]); tr = unary_union(list(rd("fws_trail")))
riv = unary_union([g.buffer(0) for g in rd("river_poly_poly")])
x, y = D.merc(-93.178, 45.077); rl = box(x-900*k, y-1100*k, x+900*k, y+1100*k)
core = unary_union([units, rl, tr])
x0, y0 = D.merc(-93.98, 44.50); x1, y1 = D.merc(-93.13, 44.92)
river_near = riv.intersection(box(x0, y0, x1, y1)).intersection(unary_union([core, appr]).buffer(3500*k))
z14 = unary_union([core.buffer(2600*k), appr.buffer(1500*k), sp.buffer(1500*k), river_near.buffer(2200*k)])
z15 = unary_union([core.buffer(900*k), sp.buffer(300*k), river_near.buffer(700*k)])
z16 = unary_union([core.buffer(150*k)])
for z, g in ((14, z14), (15, z15), (16, z16)):
    g = g.buffer(0); from_ = [t for t in D.domain_tiles(z) if g.intersects(box(*D.bounds(z, *t)))]
    open(f"detail{z}.txt", "w").write("\n".join("%d %d" % t for t in from_))
    par = sorted({(a//4, b//4) for a, b in from_})
    print(z, "tiles", len(from_), "of", len(D.domain_tiles(z)), "km2", round(g.area/k/k/1e6), "Mpx", round(len(from_)*.262), "blocks of 2048 px", len(par))
    open(f"blocks{z}.txt", "w").write("\n".join("%d %d" % t for t in par))
