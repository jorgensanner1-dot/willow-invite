"""More places for the photos, after the first set: the state park at Fort Snelling with Pike Island, the state recreation area along the river,
and a circle around every place on the map that lies outside the first zone.  -> more14.txt ... more18.txt (only tiles that are not there yet)"""
import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from src import *
sys.path.insert(0, W+"/work/raster"); import domain as D
import json, os, numpy as np, geopandas as gpd
from shapely.geometry import box, Point
from shapely.ops import unary_union
from shapely.prepared import prep
k = 1/np.cos(np.radians(44.75))
pk = gpd.read_file(W+"/out/vec0/parks.gpkg").to_crs(3857); sp = pk[pk.kind == "state_park"]; print(sp[["name", "kind"]].drop_duplicates().to_string())
app = json.load(open(os.environ["MVNWR3D_WEB"]+"/data/app.json")); P = [(p["name"], p["at"]) for p in app["places"]]
have = lambda z: {tuple(map(int, f.split(".")[0].split("_"))) for f in os.listdir(f"{W}/out/tiles/spring/{z}")}
park = unary_union([g.buffer(0) for g in sp.geometry]).buffer(60*k)
C = {14: 1500, 15: 900, 16: 450, 17: 330, 18: 170}
for z in (14, 15, 16, 17, 18):
    H = have(z); g = unary_union([Point(*D.merc(*p)).buffer(C[z]*k) for _, p in P]+([park] if z in (16, 17) else [])); q = prep(g); x0, y0, x1, y1 = g.bounds; s = D.span(z); T = []
    for x in range(int((x0+D.H)//s), int((x1+D.H)//s)+1):
        for y in range(int((D.H-y1)//s), int((D.H-y0)//s)+1):
            if (x, y) not in H and q.intersects(box(*D.bounds(z, x, y))): T.append((x, y))
    open(HERE+f"/more{z}.txt", "w").write("\n".join("%d %d" % t for t in T)); print(z, len(T), "new tiles")
