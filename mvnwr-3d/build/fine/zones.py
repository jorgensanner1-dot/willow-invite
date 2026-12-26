"""Which photo tiles go into the app, by level. The link may hold 256 MiB in one version, so the closest levels follow the trails and places tightly.
Prints the numbers and writes work/final/<theme><z>.txt"""
import json, math, os, sys, numpy as np, geopandas as gpd
sys.path.insert(0, os.environ["MVNWR3D_WORK"]+"/work/raster"); import domain as D
from shapely.geometry import box, Point
from shapely.ops import unary_union
from shapely.prepared import prep
W = os.environ["MVNWR3D_WORK"]; k = 1/math.cos(math.radians(44.75)); V = W+"/out/vec0/"
rd = lambda n, **q: gpd.read_file(V+n+".gpkg", **q).to_crs(3857).geometry
units = unary_union([g.buffer(0) for g in rd("units", layer="units")]); trails = unary_union([*rd("trails_fws"), *rd("trail_traced")])
pk = gpd.read_file(V+"parks.gpkg").to_crs(3857); park = unary_union([g.buffer(0) for g in pk[pk.kind == "state_park"].geometry])
app = json.load(open(os.environ["MVNWR3D_WEB"]+"/data/app.json"))["places"]; pt = lambda p: Point(*D.merc(*p["at"]))
mine = [pt(p) for p in app if p.get("unit")]; other = [pt(p) for p in app if not p.get("unit")]
around = lambda ps, r: unary_union([p.buffer(r*k) for p in ps])
def zone(name, z, *parts):
    g = unary_union(parts).buffer(0); q = prep(g); T = []; s = D.span(z)
    for part in getattr(g, "geoms", [g]):
        x0, y0, x1, y1 = part.bounds; pq = prep(part)
        for x in range(int((x0+D.H)//s), int((x1+D.H)//s)+1):
            for y in range(int((D.H-y1)//s), int((D.H-y0)//s)+1):
                if pq.intersects(box(*D.bounds(z, x, y))): T.append((x, y))
    T = sorted(set(T)); src = {tuple(map(int, f.split(".")[0].split("_"))) for r in (f"{W}/out/tiles/{name}/{z}", f"{W}/out/fine/{name}/{z}") if os.path.isdir(r) for f in os.listdir(r)}
    have = [t for t in T if t in src]; open(f"{W}/work/final/{name}{z}.txt", "w").write("\n".join("%d %d" % t for t in have)); print(name, z, len(T), "tiles wanted,", len(have), "there", flush=True); return have
B = zone("spring", 18, trails.buffer(60*k), around(mine, 190), around(other, 130))      # level 19 exists only from other years (2022 and 2026), so it is left out
C = zone("spring", 17, units.buffer(15*k), trails.buffer(110*k), around(mine, 260), around(other, 260))
E = zone("spring", 16, units.buffer(150*k), trails.buffer(150*k), park.buffer(50*k), around(mine, 450), around(other, 450))
F = zone("aerial", 16, trails.buffer(100*k), around(mine, 260), around(other, 300))
H = zone("relief", 16, units.buffer(150*k), trails.buffer(150*k), park.buffer(50*k), around(mine, 450), around(other, 450))
I = zone("relief", 17, units.buffer(15*k), trails.buffer(110*k), around(mine, 260), around(other, 260))
