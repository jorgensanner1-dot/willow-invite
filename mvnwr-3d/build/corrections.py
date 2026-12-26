"""Corrections to the finished map layers, found by comparing them with the spring 2025 aerial photo and with other official sources.

usage: corrections.py <folder with the layers>          (running it twice changes nothing more)
"""
import json, os, sys
import geopandas as gpd
import shapely
import shapely.ops

SRC = sys.argv[1]
path = lambda n: os.path.join(SRC, n)
done = []

# ---------- trails of the refuge ----------
p = path("trails_fws.gpkg")
t = gpd.read_file(p)
crs = t.crs
land = shapely.union_all(gpd.read_file(path("units.gpkg"), layer="units").to_crs(crs).geometry).buffer(10)
spot = lambda lon, lat: gpd.GeoSeries([shapely.Point(lon, lat)], crs=4326).to_crs(crs).iloc[0]
side, second = spot(-93.36964, 44.79305), spot(-93.33212, 44.79601)       # outer ends of two side branches of the River Bottoms Trail
fork = spot(-93.33112, 44.79464)                                          # here the second branch leaves the path that the photo shows
for i in t.index[t.number == "T216"]:
    out = []
    g = t.geometry[i]
    g = shapely.line_merge(g) if g.geom_type != "LineString" else g
    for part in getattr(g, "geoms", [g]):
        ends = [shapely.Point(part.coords[k][:2]) for k in (0, -1)]
        if min(e.distance(second) for e in ends) < 5:                     # crosses the corner of a house, and the photo shows no path under it
            a = part.project(fork)
            keep = shapely.ops.substring(part, 0, a) if ends[1].distance(second) < 5 else shapely.ops.substring(part, a, part.length)
            done.append(f"shortened another branch of the River Bottoms Trail from {part.length:.0f} to {keep.length:.0f} m")
            part = keep
        if min(e.distance(side) for e in ends) < 5:                       # goes on beyond the refuge's border across a private house and yard
            inside = part.intersection(land)
            done.append(f"shortened a branch of the River Bottoms Trail from {part.length:.0f} to {inside.length:.0f} m")
            part = inside
        out += [q for q in getattr(part, "geoms", [part]) if q.length > 1]
    t.loc[i, "geometry"] = shapely.MultiLineString(out)
t.to_file(p, layer="trails", driver="GPKG")

# ---------- state trail ----------
p = path("trails_other.gpkg")
o = gpd.read_file(p).to_crs(crs)
w = gpd.read_file(path("water.gpkg")).to_crs(crs)
river = shapely.union_all(w.geometry[w.kind == "river"])
swamp = shapely.union_all(t.geometry[t.number == "T213"])                 # the refuge's own line for the same trail in Louisville Swamp
for i in o.index[o["name"] == "Minnesota Valley State Trail"]:
    before = o.geometry[i]
    # The state's line is older than the present course of the river: where it lies in the water today, the trail has been washed away.
    g = before.difference(swamp.buffer(160)).difference(river)
    g = shapely.MultiLineString([q for q in getattr(g, "geoms", [g]) if q.length > 40])
    if before.length-g.length > 1:
        done.append(f"state trail: {before.length/1000:.1f} km, now {g.length/1000:.1f} km")
    o.loc[i, "geometry"] = g
o.to_file(p, layer="trails", driver="GPKG")

# ---------- places ----------
MOVE = {"little-rapids-marker": (-93.61200, 44.78272),                    # the pull-off beside Chaska Boulevard; the National Register form gives the same place
        "renaissance-festival": (-93.5990, 44.7482),                      # the village, not the parking field
        "valleyfair": (-93.4575, 44.7996), "ney-nature-center": (-93.8858, 44.5401)}
CHANGE = {"th-wilkie": {"name": "Wilkie, Stagecoach Road"},               # the refuge's texts call it the Stagecoach Road lot
          "th-mound-springs": {"kind": "entrance"}, "th-ash-street": {"kind": "entrance"},        # there is no parking at either
          "bl-shakopee": {"name": "Shakopee, County Road 101"},
          "fi-ferry-bridge": {"name": "Bloomington Ferry Trail Bridge"}}  # the bridge without "trail" in its name is the one of Highway 169
for name in ("facilities.json", "landmarks.json"):
    rows = json.load(open(path(name)))
    for r in rows:
        if r["id"] in MOVE and (r["lon"], r["lat"]) != MOVE[r["id"]]:
            r["lon"], r["lat"] = MOVE[r["id"]]
            done.append("moved "+r["name"])
        for k, v in CHANGE.get(r["id"], {}).items():
            if r.get(k) != v:
                done.append(f"{r['name']}: {k} is now {v}")
                r[k] = v
    json.dump(rows, open(path(name), "w"), ensure_ascii=False, indent=1)
print("\n".join(done) or "nothing left to change")
