"""Build the app's own data: cards, labels, unit outlines, the river's course, trail profiles.

usage: app_data.py <folder with the .gpkg and .json layers> <facts.json> <folder with the elevation grid> <data folder of the web app>
"""
import json, math, os, re, sys, unicodedata
import geopandas as gpd
import numpy as np
import pandas as pd
import shapely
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


facts = json.load(open(FACTS))
sources = facts["sources"]
f_unit = {u["unit"]: u for u in facts["units"]}
f_trail = {t["trail_no"]: t for t in facts["trails"]}
f_place = {i: p for p in facts["places"] for i in p["map_ids"]}


# ---------- wording ----------
# The texts come from two lists: facts.json (sentences with their sources) and the notes in the map layers. Where a card would say
# something twice, or would keep saying it after it is over, the sentence is changed here. A change that no longer fits is reported.
CHANGE = {
    ("vc-bloomington", "hours"): (" Also closed December 23, 24, 25 and 31, 2026, and January 1, 2027.", ""),
    ("th-old-cedar", "good_to_know"): ("On December 1, 2026, the refuge wrote that the boardwalk was closed until about late December 2026 and that the lot had fewer spaces; flush toilets", "Flush toilets"),
    ("ov-old-cedar", "note"): (" Closed while the boardwalk is being replaced. The Fish and Wildlife Service expects the work to end in late December 2026.", ""),
    ("T213", "good_to_know"): ("A state notice of May 11, 2026, still shown on December 25, 2026, says that this part is closed because a section of it fell into the river; when it is open, it floods at times", "It floods at times"),
    ("Minnesota Valley State Trail", "notice"): (" The notice is from May 11, 2026, and was still on the state's trail page on December 25, 2026.", ""),
    ("San Francisco", "good_to_know"): ("There is no general public hunting here, and the refuge's website does not describe this unit.", "The refuge's website does not describe this unit."),
}
MORE = {                                                    # sentences from the map layers that facts.json does not have
    "T209": "West of Highway 77 the line on this map follows an older path, up to about 210 feet closer to the river than the paved trail that is used now.",
    "T202": "It floods at times.",
    "T214": "It is suitable for wheelchairs.",
    "T217": "Open water lies between the two parts.",
    "T216": "On the map the part on that land is dashed.",
    "T213": "Riders need a state horse pass.",
}
MORE_AT = {"th-bluff-park": "The phone number is that of Carver City Hall. For questions about the trail call the refuge, 952-854-5900."}
SHORT = {"T303": "Two routes, 2.8 and 3.8 miles one way", "T217": "Two parts, 0.5 miles in all", "T204": "Several paths, 2.6 miles in all", "T301": "1.9 miles one way", "T212": "3.5 miles one way"}      # where the first line of a card needs more than one number
GOES_ON = {"T100", "T305", "T212", "T209", "T216"}          # the refuge's map data has only a part of these trails
START = {"T201": ["th-blue-lake", "th-wilkie-west"], "T500": ["th-riverfront", "th-caspersen"]}
NEAR = {"th-pond-dakota": ["bluff-trail"]}                  # a path leads from the park to the trail
# Words that are changed in all texts of the cards: old, new. A pair that fits nowhere is reported.
PLAIN = [
    ("Minnesota DNR", "Minnesota Department of Natural Resources"),
    ("the METRO Blue Line,", "the light-rail train METRO Blue Line,"),
    ("the National Register of Historic Places because", "the National Register of Historic Places (the national list of historic places) because"),
    ("with five arched truss sections", "with five sections, each held by an arched steel frame"),
    ("reached by a walk of 0.3 miles from the parking area", "reached by a walk of 0.3 miles from the parking lot Wilkie, Stagecoach Road"),
    ("near Stagecoach Road, with 15 spaces.", "near Stagecoach Road, with 15 spaces. Maps of the refuge also call it Old County Road 18."),
    ("the 145th Street parking lot", "the parking lot Louisville Swamp North on 145th Street"),
    ("Gehl-Mittelstead", "Gehl-Mittelsted"),
    ("between Highway 9 in Jordan and 145th Street", "between County Road 9 near Jordan and 145th Street"),
    ("the Highway 9 bridge", "the County Road 9 bridge"), ("south of Highway 9,", "south of County Road 9,"),
    ("County Road 19 (Highway 19)", "Highway 19"), ("Highway 19 (County Road 19)", "Highway 19"),
    ("This land belongs to the state recreation area,", "This land belongs to the Minnesota Valley State Recreation Area,"),
    ("the Lawrence Unit of the state recreation area, which also has trails, a picnic shelter and a campground for horse riders.",
     "the Lawrence Unit of the Minnesota Valley State Recreation Area, which also has trails, a picnic shelter and a campground for horse riders. That is state land and not the refuge's St. Lawrence Unit."),
    ("see the refuge's Trails page or call", "see the refuge's page about its trails (fws.gov) or call"),
    ("horses and snowmobiles are only for the state trail (closed here, says a state notice of May 2026)", "horses and snowmobiles are allowed only on the state trail, which the state listed as closed here in May 2026"),
    ("A paved parking lot with 43 spaces beside a boat landing", "A paved parking lot, with long spaces for cars with trailers, beside a boat landing"),
    ("Monument beside the path north of the boat landing.", "A monument stands beside the path north of the boat landing. The refuge's map data does not say what it is for."),
    ("holiday hours can differ.", "holiday hours can differ. For later dates see mnhs.org/fortsnelling."),
    ("through January 3, 2027.", "through January 3, 2027. For later dates see arb.umn.edu/hours."),
    (' The docks at the landing are out of the water for the winter.', ""),
]
MOUTH = (r"(\d+)(?:\.\d+)? river miles above its mouth", r"\1 miles by river before it joins the Mississippi")
UNTIL = {"The Old Cedar Avenue boardwalk": "2027-03-31", "The Minnesota River Greenway is closed at the bridge": "2027-01-31"}      # last day on which a notice without an end is shown
DOCKS = {"text": "The docks at Jens Caspersen Landing are out of the water for the winter.", "as_of": "2026-12-24", "until": "2027-04-30", "about": ["Jens Caspersen Landing"], "src": ["s97", "s6"]}
used = set()


def plain_words(app):
    fits = dict.fromkeys([a for a, _ in PLAIN]+["miles above its mouth"], 0)

    def go(v):
        if isinstance(v, dict):
            return {k: go(x) if k not in ("src", "id", "url") else x for k, x in v.items()}
        if isinstance(v, list):
            return [go(x) for x in v]
        if isinstance(v, str):
            for a, b in PLAIN:
                if a in v:
                    fits[a] += 1
                    v = v.replace(a, b)
            v, n = re.subn(*MOUTH, v)
            fits["miles above its mouth"] += n
        return v
    out = {k: go(v) if k in ("refuge", "notices", "units", "trails", "places") else v for k, v in app.items()}
    for a, n in fits.items():
        if not n:
            print("   PLAIN WORDS fit nowhere:", a)
    return out


def said(key, field, text):
    if (key, field) in CHANGE and text:
        old, new = CHANGE[key, field]
        used.add((key, field))
        if old in text:
            text = text.replace(old, new)
        else:
            print("   WORDING no longer fits:", key, field, "|", text)
    return text.strip() or None if text else None


def small(s):
    """Cross-country skiing -> cross-country skiing, for use inside a sentence"""
    return s[:1].lower()+s[1:]


def both(names):
    """Burnsville, Eagan -> Burnsville and Eagan"""
    names = names.split(", ")
    return ", ".join(names[:-1])+" and "+names[-1] if len(names) > 1 else names[0]


def length(official, note):
    """3.4 + "One way. The line ..." -> "3.4 miles one way. The line ..." """
    note = (note or "").strip()
    if official:
        n = f"{official:g} mile"+("" if official == 1 else "s")
        for start, words in (("One way", n+" one way"), ("Loop", "A loop of "+n), ("From", n+" from")):
            if note.startswith(start):
                note = words+note[len(start):]
                break
        else:
            note = n+". "+note
    elif note.startswith("Loop"):
        note = "A loop"+note[4:]
    if official or note.startswith("A loop") or "one way" in note:      # one length is enough here; the drawing on the card explains the length of the line
        note = re.sub(r" ?The lines? on the map measures? [\d.]+ miles( in all)?\.?", "", note)
    note = re.sub(r"(measures? |has only |the first )(\d+\.\d+)", lambda m: m[1]+f"{round(float(m[2]), 1):g}", note)
    return note.strip().rstrip(".")


def first_line(number, miles, note, route):
    """What the first line of a trail's card says about its length: always whether it is one way or a loop."""
    if number in SHORT:
        return SHORT[number]
    n = f"{miles:g} mile"+("" if miles == 1 else "s")
    return "Loop of "+n if (note or "").startswith("Loop") or (route or "").lower() == "loop" else n+" one way"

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
trails, shape_of = [], {}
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
    fact = f_trail[r.number]
    way = main_way(merged, starts)
    begin = START.get(r.number) or start_places(r.trailhead) or None
    if begin and not way.is_ring:                           # begin the walk at the end where the card says that the trail starts
        a, b = (min(math.dist(way.coords[k], starts[i]) for i, p in enumerate(lots) if p["id"] in begin) for k in (0, -1))
        way = way.reverse() if a > b+60 else way
    unit = next((u for u in g.unit if u), "")
    dogs = "Call 952-854-5900 before you bring a dog, because part of the trail crosses a state natural area" if r.number == "T100" else r.dogs
    drawn = geom.length/1609.344
    miles = fact.get("miles_official") or round(drawn, 1)
    t = {"id": slug(name), "name": r.label, "unit": slug(unit) if unit else None, "miles": miles, "short": first_line(r.number, miles, fact.get("length_note"), r.route), "official": bool(fact.get("miles_official")) or None, "goesOn": r.number in GOES_ON or None, "drawn": round(drawn, 2),
         "length": length(fact.get("miles_official"), fact.get("length_note")) or None, "surface": fact.get("surface") or r.surface or None,
         "uses": [{"Hiking": "walking", "Biking": "bicycles", "Horseback riding": "horses", "Cross-country skiing": "cross-country skiing", "Snowshoeing": "snowshoes", "Snowmobiling": "snowmobiles"}[x] for x in fact["uses"]],
         "level": (r.difficulty or "").lower() or None, "dogs": dogs or None, "manager": None if r.number == "T216" else r.manager or None, "start": r.trailhead or None, "startAt": begin, "beyond": bool(g.private.any()) or None,
         "text": fact["summary"], "note": " ".join(filter(None, [said(r.number, "good_to_know", fact.get("good_to_know")), MORE.get(r.number)])) or None, "src": fact["src"]}
    if not t["official"] and r.number != "T303" and " from " not in (t["length"] or ""):          # the refuge gives no length for this one
        t["length"] = t["short"]+", measured on this map"
    for key, rows in (("lines", g[g.private != 1]), ("dashed", g[g.private == 1])):      # dashed: on private or city land
        if len(rows):
            one = unary_union(list(rows.geometry))
            one = linemerge(one) if one.geom_type != "LineString" else one
            t[key] = [pts(lonlat(s.simplify(1.5))) for s in getattr(one, "geoms", [one])]
    t["path"] = pts(lonlat(way.simplify(1.0)))
    t["pathMiles"] = round(way.length/1609.344, 2)
    t["frame"] = frame(merged)
    if "bridge" not in name.lower() and way.length > 150:   # the ground model has no bridges, so a bridge has no useful profile
        n = int(np.clip(way.length/25, 24, 240))
        fine = heights([way.interpolate(i/(n*4)*way.length).coords[0] for i in range(n*4+1)])
        t["up"] = [round(float(v)*FT) for v in ndimage.gaussian_filter1d(fine, 4, mode="nearest")[::4]]
    trails.append(t)
    shape_of[t["id"]] = merged
dup = {}
for t in trails:                                            # the state trail has a stretch in three units: say which
    dup.setdefault(t["name"], []).append(t)
for same in dup.values():
    if len(same) > 1:
        for t in same:
            t["name"] += ", " + next(u for u in order if slug(u) == t["unit"])
print(len(trails), "trails", round(sum(t["drawn"] for t in trails), 1), "miles")
for t in trails:
    if abs(t["pathMiles"]-t["drawn"]) > max(.15, .12*t["drawn"]):
        print("   main way", t["name"], t["pathMiles"], "of", t["drawn"])

# ---------- places ----------
def trails_from(i, words, unit, at):
    """The trails to list on a parking lot's card: those named in its note ("Trails: Bluff Trail, ..."), those that start there and
    those that pass within 100 metres. Three parts of the state trail share one name; the part that starts here or is in the same unit is meant."""
    m = re.search(r"\s*Trails?: ([^.]+)\.\s*", words)
    ids = []
    for n in m[1].split(", ") if m else []:
        same = [t for t in trails if t["name"].split(", ")[0] == n]
        assert same, n
        ids.append(min(same, key=lambda t: (i not in (t["startAt"] or []), t["unit"] != slug(unit or "")))["id"])
    ids += [t["id"] for t in trails if i in (t["startAt"] or [])]+NEAR.get(i, [])
    p = Point(at)
    ids += [t["id"] for t in trails if shape_of[t["id"]].distance(p) < 100]
    return (words[:m.start()]+" "+words[m.end():]).strip() if m else words, list(dict.fromkeys(ids))


places, seen = [], set()
everything = load("facilities.json")+load("landmarks.json")
spots = {p["id"]: (g.x, g.y) for p, g in zip(everything, gpd.GeoSeries(gpd.points_from_xy([p["lon"] for p in everything], [p["lat"] for p in everything]), crs=4326).to_crs(26915))}
for p in everything:
    i = p["id"]
    assert i not in seen, i
    seen.add(i)
    f = f_place.get(i)
    u = (p.get("unit") or (f or {}).get("unit") or "").replace(" Unit", "")
    note, ways = trails_from(i, p.get("note") or "", u, spots[i]) if p["kind"] in ("trailhead", "visitor_center", "entrance") else (p.get("note") or "", [])
    lot = re.search(r"(\d+) (?:gravel )?parking (spaces(?:, \d+ of them accessible)?)", note)
    lot = lot and f"{lot[1]} {lot[2]}"
    if f:
        text, more = said(i, "summary", f["summary"]), said(i, "good_to_know", f.get("good_to_know"))
        if lot and "accessible" not in lot and "spaces" in text+(more or ""):
            lot = None                                      # the sentence above already gives the number
    else:
        text, more, lot = said(i, "note", note), None, None
    more = " ".join(filter(None, [more, MORE_AT.get(i)])) or None
    places.append({k: v for k, v in {
        "id": i, "name": p["name"], "kind": "natural" if i in ("glacial-erratic", "carver-rapids", "pike-island") else p["kind"], "at": [round(p["lon"], 6), round(p["lat"], 6)], "unit": slug(u) if u in order else None,
        "address": (f and f.get("address")) or p.get("address"), "phone": "952-448-5353" if i == "th-bluff-park" else (f and f.get("phone")) or p.get("phone"), "hours": said(i, "hours", f and f.get("hours")), "parking": lot, "text": text, "note": more,
        "trails": ways, "src": f["src"] if f else []}.items() if v})
print(len(places), "places,", sum(1 for p in places if p.get("src")), "with sources")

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
    if n == "County Road 11 bridge, near Jordan":           # number 11 in Carver County, 9 in Scott County
        return "County Road 9 and 11 bridge near Jordan"
    if n == "US 169 Bloomington Ferry Bridge":              # the refuge's bridge for walkers half a mile farther on has the same name
        return "Highway 169 bridge"
    if n.startswith("Merriam Junction"):
        return "Merriam Junction trail bridge, not yet open all the way"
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
    "Bow, or firearms with shot shells: upland game and migratory birds. Bow only: deer and bear.": f"{UPLAND} and {BIRDS} may be hunted with a bow or with a gun loaded with small pellets (shot shells), not with single bullets. Deer and bear may be hunted with a bow only.",
    "Bow, or shotgun with shot shells: upland game and migratory birds. Bow only: deer and bear.": f"{UPLAND} and {BIRDS} may be hunted with a bow or with a shotgun loaded with small pellets (shot shells), not with single bullets. Deer and bear may be hunted with a bow only.",
    "Bow only: deer, bear and upland game.": f"deer, bear and {UPLAND} may be hunted with a bow only.",
    "Bow or firearms: deer, bear, upland game, crows and migratory birds.": f"deer, bear, {UPLAND}, crows and {BIRDS} may be hunted with a bow or with a gun.",
    "Firearms with shot shells: waterfowl only. Bow only: deer, bear and upland game.": f"ducks, geese and other waterfowl may be hunted with a gun loaded with small pellets (shot shells), not with single bullets. Deer, bear and {UPLAND} may be hunted with a bow only.",
    "Hunting is not allowed here.": "hunting is not allowed.",
    "No public hunting.": "there is no public hunting.",
    "No public hunting. A few special hunts are reserved for selected groups and are not open to the public.": "there is no public hunting. A few special hunts are held for selected groups.",
}


DO = {"Birdwatching and photography": ["birdwatching", "photography"], "Visitor center": ["seeing the exhibits in the visitor center"]}


def hunt_words(u, r):
    if u == "San Francisco":
        return "", "There is no public hunting here. One of the refuge's maps says that a special permit is needed, so call 952-854-5900 with questions."
    area = r.name.replace(u+" Unit, ", "").replace(u+" Unit", "")
    if area == "no-hunting areas":
        return "", "Some parts of this unit are closed to hunting."
    s = HUNT[r.methods]
    if r.methods == "No public hunting." and r.note:
        s += " "+r.note
    return area, s if area else s[0].upper()+s[1:]


def shares(u):
    """Acres by the kind of ownership, rounded so that they add up to the number at the top of the card."""
    whole, parts = round(float(units_g[units_g.unit == u].acres.iloc[0])), {s: round(float(v)) for s, v in status[u].items()}
    big = max(parts, key=parts.get)
    assert abs(whole-sum(parts.values())) < 4, (u, whole, parts)
    parts[big] += whole-sum(parts.values())
    return parts


hunting = layer("hunting") if os.path.exists(os.path.join(SRC, "hunting.gpkg")) else None
units = []
shapes = []
for u in order:
    g = units_g[units_g.unit == u].geometry.iloc[0]
    f = f_unit[u]
    big = unary_union([p for p in getattr(g, "geoms", [g]) if p.area > .02*g.area])
    report = "Named in a 2015 report to the state for this and several other units together."
    see = [[s["name"], s.get("note") or ""] for s in f["see"]]
    same = [n for n, w in see if w == report]                # the same remark once instead of two or three times
    if same:
        k = next(i for i, x in enumerate(see) if x[1] == report)
        words = " and ".join(same).split(" and ")
        see = [x for x in see if x[1] != report]
        see.insert(k, [", ".join([words[0], *map(small, words[1:-1])])+" and "+small(words[-1]), "A 2015 report says that the land added here and at several other units helps these animals."])
    hunt = [] if hunting is None else [dict(zip(("area", "text"), hunt_words(u, r)), open=r.access) for r in hunting[hunting.unit == u].drop(columns="geometry").itertuples(index=False)]
    for k, h in enumerate(hunt):                            # each explanation in brackets is needed once
        for words in (UPLAND, BIRDS):
            if any(words[1:] in q["text"] for q in hunt[:k]):
                h["text"] = h["text"].replace(words, words.split(" (")[0])
    a = next((x for x in along if x["unit"] == slug(u)), None)
    lab = lonlat(labels_g.loc[u].geometry)
    units.append({k: v for k, v in {
        "id": slug(u), "name": u, "acres": round(float(units_g[units_g.unit == u].acres.iloc[0])), "land": shares(u),
        "near": both(f["near"]), "text": f["summary"], "see": see, "do": [y for d in f["do"] for y in DO.get(d, [small(d)])], "access": f["access"], "know": said(u, "good_to_know", f.get("good_to_know")), "hunt": hunt or None,
        "at": [round(lab.x, 5), round(lab.y, 5)], "frame": frame(big), "mile": a and a["from"], "trails": [t["id"] for t in trails if t["unit"] == slug(u)],
        "places": [p["id"] for p in places if p.get("unit") == slug(u) and p["kind"] not in ("restroom", "kiosk")], "src": f["src"]}.items() if v is not None})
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
RANK = {"visitor_center": 0, "boat_launch": 2, "trailhead": 2, "entrance": 2, "overlook": 3, "historic": 3, "fishing": 4, "picnic": 5, "restroom": 7, "kiosk": 7}
for p in places:
    mark = p["kind"] in ("historic", "park", "landmark", "nature", "natural") and not p.get("unit")
    label("landmark" if mark else "place", p["name"], p["at"], RANK.get(p["kind"], 4), id=p["id"], icon=p["kind"])
if os.path.exists(os.path.join(SRC, "counties.gpkg")):
    try:
        c = layer("counties", "labels").to_crs(4326)
        for r in c.itertuples():
            label("county", r.name if "ounty" in r.name else r.name+" County", (r.geometry.x, r.geometry.y), 1)
    except Exception as e:
        print("no county names:", e)
w, m = layer("water"), layer("marsh")
wet = pd.concat([w[w.kind == "lake"], m])[["name", "geometry"]]
for name, g in wet[wet.name.notna() & (wet.name != "")].groupby("name"):
    around = shapely.union_all(g.buffer(1000).values)       # lakes with the same name are different lakes, unless they lie less than 2 km apart
    for part in getattr(around, "geoms", [around]):
        here = [p for p in g.geometry if p.intersects(part)]
        big = max((q for p in here for q in getattr(p, "geoms", [p])), key=lambda p: p.area)
        q = lonlat(big.representative_point())
        label("water", name, (q.x, q.y), round(1000-min(990, math.sqrt(sum(p.area for p in here))/3)), z=0)
pk = layer("parks")
if "name" in pk:
    for (kind, name), g in pk[pk.name.notna() & (pk.name != "")].dissolve(["kind", "name"]).iterrows():
        big = max(getattr(g.geometry, "geoms", [g.geometry]), key=lambda p: p.area)
        q = lonlat(big.representative_point())
        label("park", re.sub(r" SNA$", " Natural Area", re.sub(r" WMA$", " Wildlife Area", name)), (q.x, q.y), round(1000-min(990, math.sqrt(g.geometry.area)/3)), k=kind)

# ---------- creeks and rivers, for the search ----------
st = layer("streams")
shown = gpd.GeoSeries([shapely.box(-94.115, 44.506, -92.982, 44.905)], crs=4326).to_crs(st.crs).iloc[0]
streams = []
for name, g in st[st.name.notna() & (st.name != "")].groupby("name"):
    lines = shapely.line_merge(shapely.union_all(g.geometry.values).intersection(shown))
    parts = [p for p in getattr(lines, "geoms", [lines]) if p.length > 300]
    if parts and name not in ("Minnesota River",):
        q = lonlat(max(parts, key=lambda p: p.length).interpolate(.5, normalized=True))
        streams.append({"name": name, "at": [round(q.x, 5), round(q.y, 5)]})
print(len(streams), "creeks and rivers")

# ---------- write ----------
# At Savage the river stood at 697.6 ft (NAVD 88) when the ground was measured from the air, in May 2022; the gauge there reads feet
# above sea level in the older NGVD 29 system, which is 0.19 ft lower at this place. That was high water already: from May 10 to 23, 2022,
# the U.S. Geological Survey's gauge near Jordan (05330000) measured 20,800 cubic feet per second on average, more than on 91 of 100 days since 1996.
def above(stage):
    return round(stage+.19-697.6, 1)


flood = {"top": 24, "first": 17, "marks": [
    {"ft": 0, "tick": "map"},
    {"ft": above(702), "tick": "flood", "words": "About the height at which flooding begins in the city of Savage, says the National Weather Service", "over": "Above the height at which flooding begins in the city of Savage"},
    {"ft": above(714.5), "tick": "2024", "words": "About as high as the river stood in the city of Savage on June 28, 2024", "over": "Higher than the river stood in the city of Savage on June 28, 2024"},
    {"ft": above(719.4), "tick": "1965", "words": "About as high as on April 15, 1965, the highest level on record in the city of Savage", "over": "Higher than the highest level on record in the city of Savage, on April 15, 1965"}],
    "below": "Below the height at which flooding begins in the city of Savage",
    "zero": "This is how high the water stood when the ground was measured, in May 2022 (near Blakeley and Henderson in spring 2021). It is lower on most days",
    "caution": "The same rise is drawn everywhere. Flood walls (levees), bridges and pipes under roads are left out, so a real flood differs from place to place. The water heights were measured in Savage by the National Weather Service."}
# ---------- notices ----------
def cards(name):
    """The cards that a notice belongs on. The notice about the state trail is about its part in Louisville Swamp."""
    hits = ["unit-"+u["id"] for u in units if u["name"] == name]+["place-"+p["id"] for p in places if p["name"] == name]
    hits += ["trail-"+t["id"] for t in trails if t["name"] == name or (name == "Minnesota Valley State Trail" and t["name"] == name+", Louisville Swamp")]
    if name == "Old Cedar Avenue":
        hits.append("place-ov-old-cedar")
    assert hits, name
    return hits


ref = facts["refuge"]
notices = []
for n in ref["notices"]+[DOCKS]:
    n["until"] = n.get("until") or next((d for start, d in UNTIL.items() if n["text"].startswith(start)), None)
    text = said(n["about"][0], "notice", n["text"])
    still = "2026-12-25" if n["text"] != text else None     # the sentence about when it was still shown becomes the small line below the notice
    notices.append({k: v for k, v in {"text": text, "asOf": n["as_of"], "still": still, "until": n.get("until"), "on": sorted({c for a in n["about"] for c in cards(a)}), "src": n["src"]}.items() if v})
notices.sort(key=lambda n: "closed" not in n["text"])       # what is closed comes first
for c in set(CHANGE)-used:
    print("   WORDING not used:", c)
app = {"refuge": {"text": ref["summary"]+" The refuge is not one piece of land. It has 13 separate areas, which are called units.", "hours": ref["hours"], "fees": ref["fees"], "rules": [[r["topic"], r["text"]] for r in ref["rules"]], "phone": ref["phone"], "url": ref["url"], "hunting": next(s["url"] for s in sources.values() if s["title"].startswith("Hunting and fishing brochure")), "src": ref["src"]},
       "notices": notices, "units": units, "trails": trails, "places": places, "towns": [{k: t[k] for k in ("name", "kind", "at")} for t in towns], "streams": streams, "river": river_out, "flood": flood,
       "about": json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "about.json"))), "sources": sources}
app = plain_words(app)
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
