"""Build the app's own data: cards, labels, unit outlines, the river's course, trail profiles.

usage: app_data.py <folder with the .gpkg and .json layers> <facts.json> <folder with the elevation grid> <data folder of the web app>
"""
import json, math, os, re, sys, unicodedata
import geopandas as gpd
import numpy as np
from scipy import ndimage
from shapely.geometry import LineString, MultiLineString, Point
from shapely.ops import linemerge, unary_union

SRC, FACTS, GRID, OUT = sys.argv[1:5]
FT = 1/0.3048
os.makedirs(OUT, exist_ok=True)


def slug(s):
    s = unicodedata.normalize("NFD", s)
    return "-".join("".join(c.lower() if c.isalnum() else " " for c in s.replace("'", "").replace("’", "") if not unicodedata.combining(c)).split())


def layer(name, lay=None):
    p = os.path.join(SRC, name+".gpkg")
    return gpd.read_file(p, layer=lay) if lay else gpd.read_file(p)


def load(name):
    p = os.path.join(SRC, name)
    return json.load(open(p)) if os.path.exists(p) else []


def lonlat(geom):
    return gpd.GeoSeries([geom], crs=26915).to_crs(4326).iloc[0]


def pts(line, nd=5):
    return [[round(x, nd), round(y, nd)] for x, y in line.coords]


facts = json.load(open(FACTS)) if os.path.exists(FACTS) else {}
sources = facts.get("sources", {})
f_unit = {u["unit"].replace(" Unit", ""): u for u in facts.get("units", [])}
f_trail = {slug(t["name"]): t for t in facts.get("trails", [])}
f_place = {slug(p["name"]): p for p in facts.get("places", [])}

# ---------- heights ----------
dem, grid = np.load(os.path.join(GRID, "dem13.npy"), mmap_mode="r"), np.load(os.path.join(GRID, "dem13_grid.npy"))
H = math.pi*6378137.0


def heights(xy):
    """Metres above sea level at UTM points, from the USGS ground model."""
    g = gpd.GeoSeries(gpd.points_from_xy(*np.array(xy).T), crs=26915).to_crs(3857)
    px = 2*H/2**13/512
    c = (g.x.values+H)/px-grid[0]*2048-.5
    r = (H-g.y.values)/px-grid[1]*2048-.5
    return ndimage.map_coordinates(dem, [r, c], order=1, mode="nearest")


# ---------- trails ----------
def main_way(geom, starts):
    """The longest walk over the pieces of a trail that uses no stretch twice, beginning near a parking lot."""
    nodes = []

    def node(p):
        for i, q in enumerate(nodes):
            if math.dist(p, q) < 14:
                return i
        nodes.append(p)
        return len(nodes)-1
    parts = [g for g in getattr(geom, "geoms", [geom]) if g.length > 1]
    edges = []                                          # (from, to, length, points)
    for g in parts:                                     # cut every piece where another one ends on it
        stops = {0.0, g.length}
        for o in parts:
            if o is not g:
                for e in (o.coords[0], o.coords[-1]):
                    if g.distance(Point(e)) < 14:
                        d = g.project(Point(e))
                        if min(d, g.length-d) > 14:
                            stops.add(d)
        stops, run = sorted(stops), [0.0]
        for q, r in zip(g.coords, g.coords[1:]):
            run.append(run[-1]+math.dist(q, r))
        for a, b in zip(stops, stops[1:]):
            c = [g.interpolate(a).coords[0], *[q for q, d in zip(g.coords, run) if a < d < b], g.interpolate(b).coords[0]]
            i, j = node(c[0]), node(c[-1])
            if i != j or b-a > 60:
                edges.append((i, j, b-a, c))
    at = {}
    for k, (i, j, *_) in enumerate(edges):
        at.setdefault(i, []).append(k)
        at.setdefault(j, []).append(k)
    lot = lambda n: min((math.dist(nodes[n], s) for s in starts), default=0)
    best, steps = (0, 0, []), 0
    odd = [n for n in at if sum(1+(edges[k][0] == edges[k][1]) for k in at[n]) % 2] or list(at)      # a longest walk begins at such a point
    share = 240000//max(1, len(odd))
    for begin in sorted(odd, key=lot):
        stack, steps = [(begin, (), 0.0)], 0
        while stack and steps < share:
            n, way, size = stack.pop()
            steps += 1
            if size > best[0]+20:
                best = (size, begin, way)
            for k in at[n]:
                if k not in way:
                    i, j, w, _ = edges[k]
                    stack.append((j if i == n else i, way+(k,), size+w))
    _, n, way = best
    path, begin = [], n
    for k in way:
        i, j, _, c = edges[k]
        if i != n:
            c = c[::-1]
        n = j if i == n else i
        path += c if not path else c[1:]
    if n != begin and lot(n) < lot(begin):
        path = path[::-1]
    elif n == begin and len(way) > 1:                   # a full circle: begin where a parking lot is nearest
        k = min(range(len(path)), key=lambda q: min((math.dist(path[q], s) for s in starts), default=0))
        path = path[k:-1]+path[:k+1]
    return LineString(path)


def frame(geom):
    """Middle, direction and size of the long, narrow box around a shape, for pointing the camera."""
    r = geom.minimum_rotated_rectangle
    if r.geom_type != "Polygon":
        r = geom.buffer(60).minimum_rotated_rectangle
    c = list(r.exterior.coords)
    a, b = (c[0], c[1]), (c[1], c[2])
    la, lb = math.dist(*a), math.dist(*b)
    (p, q), long, across = (a, la, lb) if la >= lb else (b, lb, la)
    turn = math.degrees(math.atan2(q[0]-p[0], q[1]-p[1])) % 180
    if abs(turn-50) > 90:
        turn -= 180
    if long < across*1.25:                              # nearly square: keep looking down the valley
        turn, long, across = 45, max(long, across), max(long, across)
    m = lonlat(r.centroid)
    return {"at": [round(m.x, 5), round(m.y, 5)], "turn": round(turn), "long": round(max(long, 500)), "across": round(max(across, 400))}


units_g = layer("units", "units")
parcels = layer("units", "parcels")
status = parcels.groupby(["unit", "status"]).acres.sum()
labels_g = layer("units", "labels").set_index("unit")
order = [u.replace(" Unit", "") for u in ["Long Meadow Lake", "Black Dog Lake", "Bloomington Ferry", "Wilkie", "Upgrala", "Chaska", "Louisville Swamp", "Rapids Lake", "San Francisco", "St. Lawrence", "Jessenland", "Blakeley", "Round Lake"]]
assert sorted(order) == sorted(units_g.unit), sorted(units_g.unit)

lots = [p for p in load("facilities.json") if p["kind"] in ("visitor_center", "trailhead")]
starts = [(g.x, g.y) for g in gpd.GeoSeries(gpd.points_from_xy([p["lon"] for p in lots], [p["lat"] for p in lots]), crs=4326).to_crs(26915)]
trails = []
T = layer("trails_fws")
plain = lambda s: " ".join("".join(c if c.isalnum() else " " for c in (s or "").lower()).split())


def start_places(words):
    """The parking lots and visitor centers that a trail's description names as its start, in the same order."""
    words, hits = plain(words), []
    for p in lots:
        for k in (plain(p["name"]), plain(p["name"]).replace(" education and visitor center", " visitor center"), plain((p.get("address") or "").split(",")[0])):
            if len(k) > 5 and k in words:
                hits.append((words.index(k), p["id"]))
                break
    return [i for _, i in sorted(hits)]


for name, g in T.groupby("name", sort=False):
    geom = unary_union(list(g.geometry))
    merged = linemerge(geom) if geom.geom_type != "LineString" else geom
    r = g.sort_values("private").iloc[0]
    fact = f_trail.get(slug(name)) or f_trail.get(slug(name.replace(" Trail", ""))) or {}
    way = main_way(merged, starts)
    unit = next((u for u in g.unit if u), "")
    many = [u for u in dict.fromkeys(g.unit) if u]
    t = {"id": slug(name), "name": r.label, "unit": slug(unit) if unit else None, "miles": round(float(r.miles), 2), "surface": r.surface or None,
         "uses": [{"hiking": "walking", "biking": "bicycles", "horse": "horses", "ski": "cross-country skiing", "snowshoe": "snowshoes", "snowmobile": "snowmobiles"}.get(x, x) for x in (r.uses or "").split(",") if x],
         "level": (r.difficulty or "").lower() or None, "route": (r.route or "").lower() or None, "dogs": r.dogs or None, "manager": r.manager or None, "start": r.trailhead or None, "startAt": start_places(r.trailhead) or None,
         "text": r.about or fact.get("summary"), "note": " ".join(n for q in g.sort_values("private").itertuples() for n in ((q.about if q.private else None), q.note) if n) or None, "src": fact.get("src", [])}
    simple = [s.simplify(1.5) for s in getattr(merged, "geoms", [merged])]
    t["lines"] = [pts(lonlat(s)) for s in simple]
    t["path"] = pts(lonlat(way.simplify(1.0)))
    t["pathMiles"] = round(way.length/1609.344, 2)
    t["frame"] = frame(merged)
    if "bridge" not in name.lower() and way.length > 150:   # the ground model has no bridges, so a bridge has no useful profile
        n = int(np.clip(way.length/25, 24, 240))
        fine = heights([way.interpolate(i/(n*4)*way.length).coords[0] for i in range(n*4+1)])
        t["up"] = [round(float(v)*FT) for v in ndimage.gaussian_filter1d(fine, 4, mode="nearest")[::4]]
    trails.append(t)
dup = {}
for t in trails:                                            # the state trail has a stretch in three units: say which
    dup.setdefault(t["name"], []).append(t)
for same in dup.values():
    if len(same) > 1:
        for t in same:
            t["name"] += ", " + next(u for u in order if slug(u) == t["unit"])
print(len(trails), "trails", round(sum(t["miles"] for t in trails), 1), "miles")
for t in trails:
    if abs(t["pathMiles"]-t["miles"]) > max(.15, .12*t["miles"]):
        print("   main way", t["name"], t["pathMiles"], "of", t["miles"])

# ---------- places ----------
places, seen = [], set()
for p in load("facilities.json")+load("landmarks.json"):
    f = f_place.get(slug(p["name"]), {})
    i = p.get("id") or slug(p["name"])
    if i in seen:
        i += "-"+p["kind"].replace("_", "-")
    seen.add(i)
    u = (p.get("unit") or "").replace(" Unit", "")
    places.append({k: v for k, v in {
        "id": i, "name": p["name"], "kind": p["kind"], "at": [round(p["lon"], 6), round(p["lat"], 6)], "unit": slug(u) if u in order else None,
        "address": p.get("address") or f.get("address"), "phone": p.get("phone"), "hours": f.get("hours"), "text": f.get("summary") or p.get("note"),
        "note": p.get("note") if f.get("summary") else None, "src": f.get("src", [])}.items() if v})
print(len(places), "places")

# ---------- river ----------
river = layer("river_center").geometry.iloc[0]
if river.geom_type != "LineString":
    river = max(linemerge(river).geoms, key=lambda g: g.length)
if river.coords[0][0] > river.coords[-1][0]:
    river = LineString(river.coords[::-1])
line = river.simplify(6)
total = river.length/1609.344
towns = [{"name": p["name"], "at": [round(p["lon"], 5), round(p["lat"], 5)], "rank": 4 if p["kind"] == "township" else p["rank"], "kind": p["kind"]} for p in load("places.json")]
rm = load("river_miles.json")                               # what lies along the river, by distance from its upper end


def bridge(n):
    """MN 41 bridge, Chaska -> Highway 41 bridge; MN 77 Cedar Avenue Bridge -> Cedar Avenue Bridge, Highway 77"""
    n = n.split(",")[0]
    m = re.match(r"((?:MN|US|/|\d+| )+) (.*Bridge)$", n)
    if m:
        roads = re.findall(r"\d+", m[1])
        return f"{m[2]}, Highway{'s' if len(roads) > 1 else ''} {' and '.join(roads)}"
    return re.sub(r"^(MN|US) ", "Highway ", n).replace("Railroad", "railroad")


river_marks = [{"mile": round(t["at_mi"], 1), "name": t["name"]} for t in rm["towns"]]+[{"mile": round(total, 1), "name": "Fort Snelling"}]
ticks = [m for m in river_marks if m["name"] in ("Henderson", "Jordan", "Shakopee", "Fort Snelling")]
bridges = [{"mile": round(b["at_mi"], 2), "name": bridge(b["name"])} for b in rm["bridges"]]
along = [{"unit": slug(u["name"].replace(" Unit", "")), "from": round(u["from_mi"], 1), "to": round(u["to_mi"], 1)} for u in rm["units"]]
river_out = {"miles": round(total, 1), "line": pts(lonlat(line)), "marks": river_marks, "ticks": ticks, "along": along, "bridges": bridges}
print("river", round(total, 1), "miles,", len(river_out["line"]), "points;", len(river_marks), "towns,", [b["name"] for b in bridges])

# ---------- units ----------
UPLAND, BIRDS = "upland game (such as pheasants, turkeys and rabbits)", "migratory birds (such as ducks and geese)"
HUNT = {                                                    # the refuge's table of hunting methods, written out as sentences
    "Bow, or firearms with shot shells: upland game and migratory birds. Bow only: deer and bear.": f"{UPLAND} and {BIRDS} may be hunted with a bow or with a gun that fires shot shells. Deer and bear may be hunted with a bow only.",
    "Bow, or shotgun with shot shells: upland game and migratory birds. Bow only: deer and bear.": f"{UPLAND} and {BIRDS} may be hunted with a bow or with a shotgun that fires shot shells. Deer and bear may be hunted with a bow only.",
    "Bow only: deer, bear and upland game.": f"deer, bear and {UPLAND} may be hunted with a bow only.",
    "Bow or firearms: deer, bear, upland game, crows and migratory birds.": f"deer, bear, {UPLAND}, crows and {BIRDS} may be hunted with a bow or with a gun.",
    "Firearms with shot shells: waterfowl only. Bow only: deer, bear and upland game.": f"ducks, geese and other waterfowl may be hunted with a gun that fires shot shells. Deer, bear and {UPLAND} may be hunted with a bow only.",
    "Hunting is not allowed here.": "hunting is not allowed.",
    "No public hunting.": "there is no public hunting.",
    "No public hunting. A few special hunts are reserved for selected groups and are not open to the public.": "there is no public hunting. A few special hunts are held for selected groups.",
}


def hunt_words(u, r):
    area = r.name.replace(u+" Unit, ", "").replace(u+" Unit", "")
    if area == "no-hunting areas":
        return "", "Some parts of this unit are closed to hunting. The Layers page shows where hunting is allowed."
    s = HUNT[r.methods]
    if r.methods == "No public hunting." and r.note:
        s += " "+r.note
    return area, s if area else s[0].upper()+s[1:]


hunting = layer("hunting") if os.path.exists(os.path.join(SRC, "hunting.gpkg")) else None
units = []
shapes = []
for u in order:
    g = units_g[units_g.unit == u].geometry.iloc[0]
    f = f_unit.get(u, {})
    big = unary_union([p for p in getattr(g, "geoms", [g]) if p.area > .02*g.area])
    see = [s if isinstance(s, str) else s.get("name") or s.get("t") for s in f.get("see", [])]
    wide = [isinstance(s, dict) and bool(s.get("refuge-wide")) for s in f.get("see", [])]
    hunt = [] if hunting is None else [dict(zip(("area", "text"), hunt_words(u, r)), open=r.access) for r in hunting[hunting.unit == u].drop(columns="geometry").itertuples(index=False)]
    a = next((x for x in along if x["unit"] == slug(u)), None)
    lab = lonlat(labels_g.loc[u].geometry)
    units.append({k: v for k, v in {
        "id": slug(u), "name": u, "acres": round(float(units_g[units_g.unit == u].acres.iloc[0])), "land": {s: round(float(v)) for s, v in status[u].items()},
        "near": f.get("near"), "text": f.get("summary"), "see": see, "wide": wide if any(wide) else None, "do": f.get("do"), "access": f.get("access"), "know": f.get("good_to_know"), "hunt": hunt or None,
        "at": [round(lab.x, 5), round(lab.y, 5)], "frame": frame(big), "mile": a and a["from"], "trails": [t["id"] for t in trails if t["unit"] == slug(u)],
        "places": [p["id"] for p in places if p.get("unit") == slug(u) and p["kind"] not in ("restroom", "kiosk")], "src": f.get("src", [])}.items() if v is not None})
    s = lonlat(g.simplify(4))
    polys = [[[[round(x, 5), round(y, 5)] for x, y in ring.coords] for ring in (p.exterior, *p.interiors)] for p in getattr(s, "geoms", [s])]
    shapes.append({"unit": slug(u), "geometry": {"type": "MultiPolygon", "coordinates": polys}})

# ---------- labels ----------
labels = []


def label(kind, name, at, rank=5, **more):
    labels.append({"type": "Feature", "properties": {"kind": kind, "n": name, "rank": rank, **more}, "geometry": {"type": "Point", "coordinates": [round(at[0], 5), round(at[1], 5)]}})


for u in units:
    label("unit", u["name"]+" Unit", u["at"], round(1000-u["acres"]/4), id=u["id"], sub=f"{u['acres']:,} acres")
for t in towns:
    label("city", t["name"], t["at"], t["rank"], r=t["rank"])
RANK = {"visitor_center": 0, "boat_launch": 2, "trailhead": 2, "overlook": 3, "historic": 3, "fishing": 4, "picnic": 5, "restroom": 7, "kiosk": 7}
for p in places:
    mark = p["kind"] in ("historic", "park", "landmark", "nature") and not p.get("unit")
    label("landmark" if mark else "place", p["name"], p["at"], RANK.get(p["kind"], 4), id=p["id"], icon=p["kind"])
if os.path.exists(os.path.join(SRC, "counties.gpkg")):
    try:
        c = layer("counties", "labels").to_crs(4326)
        for r in c.itertuples():
            label("county", r.name if "ounty" in r.name else r.name+" County", (r.geometry.x, r.geometry.y), 1)
    except Exception as e:
        print("no county names:", e)
w = layer("water")
if "name" in w and w.name.notna().any():
    for name, g in w[w.name.notna() & (w.name != "") & (w.kind == "lake")].dissolve("name").iterrows():
        big = max(getattr(g.geometry, "geoms", [g.geometry]), key=lambda p: p.area)
        q = lonlat(big.representative_point())
        label("water", name, (q.x, q.y), round(1000-min(990, math.sqrt(g.geometry.area)/3)), z=0)
pk = layer("parks")
if "name" in pk:
    for (kind, name), g in pk[pk.name.notna() & (pk.name != "")].dissolve(["kind", "name"]).iterrows():
        big = max(getattr(g.geometry, "geoms", [g.geometry]), key=lambda p: p.area)
        q = lonlat(big.representative_point())
        label("park", name, (q.x, q.y), round(1000-min(990, math.sqrt(g.geometry.area)/3)), k=kind)

# ---------- write ----------
# At Savage the river stood at 697.6 ft (NAVD 88) when the ground was measured; the gauge there reads feet above sea level in the
# older NGVD 29 system, which is 0.19 ft lower at this place.
def above(stage):
    return round(stage+.19-697.6, 1)


flood = {"top": 24, "first": 17, "marks": [
    {"ft": 0, "tick": "low", "words": "River at its usual low level"},
    {"ft": above(702), "tick": "flood stage", "words": "About where the National Weather Service sets flood stage at Savage"},
    {"ft": above(714.5), "tick": "2024", "words": "About as high as at Savage on June 28, 2024"},
    {"ft": above(719.4), "tick": "1965", "words": "About as high as at Savage on April 15, 1965, the record"}],
    "caution": "The same rise is drawn everywhere, and levees, bridges and culverts are left out. A real flood differs from place to place. This is not a forecast. Gauge heights: National Weather Service, Savage."}
ref = facts.get("refuge", {})
app = {"refuge": {"text": ref.get("summary", ""), "hours": ref.get("hours"), "fees": ref.get("fees"), "rules": ref.get("rules", []), "phone": ref.get("phone"), "url": ref.get("url", "https://www.fws.gov/refuge/minnesota-valley"), "src": ref.get("src", [])},
       "units": units, "trails": trails, "places": places, "towns": [{k: t[k] for k in ("name", "kind", "at")} for t in towns], "river": river_out, "flood": flood,
       "about": json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "about.json"))), "sources": sources}
app["credits"] = app["about"].pop("credits")
app["about"] = app["about"]["text"]


def write(name, rows=None, obj=None):
    p = os.path.join(OUT, name)
    if rows is not None:
        s = "[\n"+",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows)+"\n]\n"
    else:                                                  # one record per line inside each list
        s = "{\n"+",\n".join(json.dumps(k)+":"+("[\n"+",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in v)+"\n]" if isinstance(v, list) and v and isinstance(v[0], dict)
                             else json.dumps(v, ensure_ascii=False, separators=(",", ":"))) for k, v in obj.items())+"\n}\n"
    json.loads(s)
    open(p, "w").write(s)
    print(name, os.path.getsize(p)//1024, "KB")


# the river's course for the opening screen, fitted into a 320 x 190 drawing
cl = river.simplify(260)
x0, y0, x1, y1 = cl.bounds
k = min(296/(x1-x0), 150/(y1-y0))
course = [[round(12+(x-x0)*k, 1), round(28+(y1-y)*k, 1)] for x, y in cl.coords]
open(os.path.join(OUT, "..", "js", "cover-river.js"), "w").write("// The course of the Minnesota River from Henderson to Fort Snelling, for the opening screen. Written by build/app_data.py.\nexport const COVER_RIVER = "+json.dumps(course, separators=(",", ":"))+";\n")
write("app.json", obj=app)
write("labels.json", rows=labels)
write("units.json", rows=shapes)
print({k: sum(1 for x in labels if x["properties"]["kind"] == k) for k in dict.fromkeys(x["properties"]["kind"] for x in labels)})
