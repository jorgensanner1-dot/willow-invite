"""Pack the map tiles into JSON files of about 1 MB: one array, one record per line, ["z/x/y","base64 of the tile"].

usage: pack.py <tiles folder> <data folder>
<tiles folder>/<theme>/<z>/<x>_<y>.<ext>  ->  <data folder>/tiles/<theme>-<nn>-<mark>.json  and  <data folder>/tiles.json (which tile is in which pack)
The mark comes from the content: a pack that has changed gets another name, so an old copy in a browser's store is never used by mistake.
"""
import base64, hashlib, json, math, os, sys

SRC, DST = sys.argv[1], sys.argv[2]
THEMES = {"dem": 780, "relief": 700, "rem": 700, "vec": 560, "aerial": 800}      # raw KB per pack


def lon(x, z):
    return x/2**z*360-180


def lat(y, z):
    return math.degrees(math.atan(math.sinh(math.pi*(1-2*y/2**z))))


def outer(z, x, y):
    """True for a small-scale tile away from the refuge; those come after the ones that the opening view needs."""
    return z == 9 and (lon(x+1, z) < -94.15 or lon(x, z) > -92.95 or lat(y, z) < 44.45 or lat(y+1, z) > 45.15)


def morton(x, y):
    r = 0
    for i in range(20):
        r |= ((x >> i) & 1) << (2*i) | ((y >> i) & 1) << (2*i+1)
    return r


out = os.path.join(DST, "tiles")
os.makedirs(out, exist_ok=True)
for f in os.listdir(out):
    os.remove(os.path.join(out, f))
index, total = {}, 0
for theme, kb in THEMES.items():
    top = os.path.join(SRC, theme)
    if not os.path.isdir(top):
        continue
    tiles = []
    for z in os.listdir(top):
        for f in os.listdir(os.path.join(top, z)):
            x, y = map(int, f.split(".")[0].split("_"))
            p = os.path.join(top, z, f)
            tiles.append((int(z), x, y, p, os.path.getsize(p)))
    # neighbours in the same pack: small zooms together, larger zooms along a space-filling curve
    tiles.sort(key=lambda t: (t[0] if t[0] > 9 else 0, outer(*t[:3]), t[0], morton(t[1], t[2])))
    packs, cur, size = [], [], 0
    for t in tiles:
        new_zoom = cur and t[0] != cur[-1][0] and t[0] > 9 and size > kb*1024*.45
        if cur and (size+t[4] > kb*1024 or new_zoom):
            packs.append(cur)
            cur, size = [], 0
        cur.append(t)
        size += t[4]
    if cur:
        packs.append(cur)
    rows = []
    for n, p in enumerate(packs):
        lines = ['["%d/%d/%d","%s"]' % (z, x, y, base64.b64encode(open(path, "rb").read()).decode()) for z, x, y, path, _ in p]
        text = "[\n"+",\n".join(lines)+"\n]\n"
        mark = hashlib.sha256(text.encode()).hexdigest()[:6]
        open(os.path.join(out, f"{theme}-{n:02d}-{mark}.json"), "w").write(text)
        total += len(text)
        by_zoom = {}
        for z, x, y, *_ in p:
            by_zoom.setdefault(z, []).append(f"{x}_{y}")
        rows.append([len(text), {str(z): " ".join(v) for z, v in by_zoom.items()}, mark])
    index[theme] = rows
    print(theme, len(tiles), "tiles", len(packs), "packs", round(sum(r[0] for r in rows)/1e6, 1), "MB")
json.dump(index, open(os.path.join(DST, "tiles.json"), "w"), separators=(",", ":"))
print("index", os.path.getsize(os.path.join(DST, "tiles.json"))//1024, "KB; all packs", round(total/1e6, 1), "MB")
