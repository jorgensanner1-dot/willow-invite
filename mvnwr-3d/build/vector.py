"""Cut the map's lines and areas into small vector tiles.

usage: vector.py <folder with the .gpkg layers> <work folder> <tiles folder>
Needs tippecanoe 2.72 or newer (pip install tippecanoe), found on the PATH or named by the variable TIPPECANOE.
The 2.49 package of Ubuntu 24.04 writes nearly empty tiles when a feature carries its own smallest zoom.
"""
import json, os, shutil, subprocess, sys
import geopandas as gpd
import pandas as pd

SRC, WORK, OUT = sys.argv[1:4]
os.makedirs(WORK, exist_ok=True)


def read(name, **kw):
    p = os.path.join(SRC, name+".gpkg")
    return gpd.read_file(p, **kw).to_crs(4326) if os.path.exists(p) else None


def apart(a, b, metres=25):
    """Lines a without the stretches that run along lines b, so that a trail in both layers is drawn once."""
    near = b.to_crs(26915).union_all().buffer(metres)
    g = a.to_crs(26915)
    g["geometry"] = g.geometry.difference(near)
    g = g[~g.geometry.is_empty].explode(index_parts=False)
    return g[g.length > 60].to_crs(4326)


def slug(s):
    return "-".join("".join(c.lower() if c.isalnum() else " " for c in s.replace("'", "").replace("’", "")).split())


layers = {}                       # name -> (GeoDataFrame with short column names, smallest zoom per row)


def add(name, g, cols, z):
    """cols: {short name: column or function}; z: number or function(row) -> smallest zoom"""
    if g is None or not len(g):
        print("  (no data for", name, ")")
        return
    g = g[g.geometry.notna() & ~g.geometry.is_empty]
    d = {k: (g[c] if isinstance(c, str) else g.apply(c, axis=1)) for k, c in cols.items()}
    out = gpd.GeoDataFrame(d, geometry=g.geometry.values, crs=4326, index=g.index)
    out["_z"] = g.apply(z, axis=1) if callable(z) else z
    layers[name] = pd.concat([layers[name], out]) if name in layers else out


road_zoom = {"fwy_i": 6, "fwy": 6, "hwy": 7, "ramp": 12, "county": 10, "sec": 11, "local": 13}
add("water", read("water"), {"k": "kind", "n": "name"}, lambda r: 6 if r.kind == "river" or (r.get("acres") or 0) > 120 else 9 if (r.get("acres") or 0) > 25 else 11)
add("marsh", read("marsh"), {}, 11)
add("streams", read("streams"), {"n": "name", "r": "rank"}, lambda r: 9 if r["rank"] == 1 else 11 if r["rank"] == 2 else 12)
add("parks", read("parks"), {"k": "kind", "n": "name"}, 7)
add("units", read("units", layer="status"), {"u": lambda r: slug(r.unit), "s": "status"}, 6)
add("unit-edge", read("units", layer="units"), {"u": lambda r: slug(r.unit)}, 6)
add("approved", read("approved"), {}, 8)
fws = read("trails_fws")
add("trails", fws, {"k": lambda r: "fws", "n": "label", "i": lambda r: slug(r["name"]), "p": lambda r: 1 if r.private else None}, 8)
add("hunting", read("hunting"), {"a": "access"}, 8)
add("trails", apart(read("trails_other"), fws), {"k": "kind", "n": "name", "i": lambda r: slug(r["name"])}, 9)
add("trails", read("trail_traced"), {"k": lambda r: "state", "n": lambda r: "Minnesota Valley State Trail"}, 9)       # paved stretch that the official layers still lack, traced from the 2025 state photo
add("roads", read("roads"), {"c": "cls", "n": "name", "s": "shield", "f": "ref"}, lambda r: road_zoom.get(r.cls, 13))
add("rails", read("rails"), {}, 10)
add("runways", read("runways"), {}, 10)
add("counties", read("counties", layer="lines") if os.path.exists(os.path.join(SRC, "counties.gpkg")) else None, {}, 6)

args = []
for name, g in layers.items():
    p = os.path.join(WORK, name+".geojsonl")
    with open(p, "w") as f:
        cols = [c for c in g.columns if c not in ("geometry", "_z")]
        for d, geom, z in zip(g[cols].to_dict("records") if cols else [{}]*len(g), g.geometry, g["_z"]):
            props = {k: (v.item() if hasattr(v, "item") else v) for k, v in d.items() if v is not None and v == v and v != ""}
            f.write(json.dumps({"type": "Feature", "properties": props, "geometry": geom.__geo_interface__, "tippecanoe": {"minzoom": int(z)}})+"\n")
    args += ["-L", json.dumps({"file": p, "layer": name})]
    print(name, len(g), round(os.path.getsize(p)/1e6, 1), "MB")
tmp = os.path.join(WORK, "vec")
shutil.rmtree(tmp, ignore_errors=True)
subprocess.run([os.environ.get("TIPPECANOE", "tippecanoe"), "-q", "-f", "-e", tmp, "-Z6", "-z14", "--no-tile-compression", "--no-tile-size-limit", "--no-feature-limit",
                "--simplification=3", "--no-tiny-polygon-reduction", "--buffer=6", "--detect-shared-borders", *args], check=True)
dst = os.path.join(OUT, "vec")
shutil.rmtree(dst, ignore_errors=True)
n = size = 0
by = {}
for z in os.listdir(tmp):
    if not z.isdigit():
        continue
    os.makedirs(os.path.join(dst, z), exist_ok=True)
    for x in os.listdir(os.path.join(tmp, z)):
        for f in os.listdir(os.path.join(tmp, z, x)):
            p = os.path.join(tmp, z, x, f)
            s = os.path.getsize(p)
            shutil.copy(p, os.path.join(dst, z, f"{x}_{f}"))
            by.setdefault(int(z), []).append(s)
for z in sorted(by):
    print(z, len(by[z]), "tiles, mean", round(sum(by[z])/len(by[z])/1024, 1), "KB, largest", max(by[z])//1024, "KB, sum", round(sum(by[z])/1e6, 2), "MB")
