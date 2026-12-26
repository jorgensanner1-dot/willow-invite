"""Pack the map tiles into JSON files of about 1 MB: one array, one record per line, ["z/x/y","the tile as text"].
A tile is written as text with 85 different characters, five for every four bytes (base85 as in RFC 1924, Python's b85encode); that takes 6 % less
room than base64. The vector tiles are compressed first (deflate).

usage: pack.py <tiles folder> <data folder> [theme=finest zoom ...]
<tiles folder>/<theme>/<z>/<x>_<y>.<ext>  ->  <data folder>/tiles/<theme>-<mark>.json  and  <data folder>/tiles.json (which tile is in which pack)
The mark comes from the content: a pack that has changed gets another name, so an old copy in a browser's store is never used by mistake.
A pack that is there already stays as it is when none of its tiles has changed; so an update has to send only what is new.
With "spring=17" and the like the finer tiles of that kind are left out, for a smaller app.
"""
import hashlib, json, math, os, sys, zlib
import numpy as np

SRC, DST = sys.argv[1], sys.argv[2]
MOST = {k: int(v) for k, v in (a.split("=") for a in sys.argv[3:])}
THEMES = {"dem": 800, "relief": 800, "rem": 800, "vec": 1100, "aerial": 850, "spring": 850}      # KB of tiles per pack
CLOSE = 1000                                                                                     # the same for the close views, from zoom 16 on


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


LETTERS = np.frombuffer(b"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%&()*+-;<=>?@^_`{|}~", np.uint8)


def as_text(b):
    """The same as base64.b85encode(b), only faster."""
    pad = -len(b) % 4
    v = np.frombuffer(b+bytes(pad), ">u4").astype(np.uint32)
    out = np.empty((len(v), 5), np.uint8)
    for i in (4, 3, 2, 1, 0):
        out[:, i] = LETTERS[v % 85]
        v = v//85
    return out.tobytes()[:len(v)*5-pad].decode()


def write_out(tiles):
    """The text of a pack and its mark."""
    read = lambda p: zlib.compress(open(p, "rb").read(), 9) if p.endswith((".mvt", ".pbf")) else open(p, "rb").read()
    lines = ['["%d/%d/%d","%s"]' % (z, x, y, as_text(read(path))) for z, x, y, path, _ in tiles]
    text = "[\n"+",\n".join(lines)+"\n]\n"
    return text, hashlib.sha256(text.encode()).hexdigest()[:8]


out, list_file = os.path.join(DST, "tiles"), os.path.join(DST, "tiles.json")
os.makedirs(out, exist_ok=True)
before = json.load(open(list_file)) if os.path.exists(list_file) else {}
index, total, new, names = {}, 0, 0, set()
for theme, kb in THEMES.items():
    top = os.path.join(SRC, theme)
    if not os.path.isdir(top):
        continue
    tiles = {}
    for z in map(int, os.listdir(top)):
        if z > MOST.get(theme, 99):
            continue
        for f in os.listdir(os.path.join(top, str(z))):
            x, y = map(int, f.split(".")[0].split("_"))
            p = os.path.join(top, str(z), f)
            tiles[z, x, y] = (z, x, y, p, os.path.getsize(p))
    count, rows = len(tiles), []
    for size, zooms, mark in before.get(theme, []):
        name = f"{theme}-{mark}.json"
        keys = [(int(z), *map(int, xy.split("_"))) for z, xys in zooms.items() for xy in xys.split(" ")]
        if os.path.exists(os.path.join(out, name)) and all(k in tiles for k in keys) and write_out([tiles[k] for k in keys])[1] == mark:
            rows.append([size, zooms, mark])
            for k in keys:
                del tiles[k]
    kept = len(rows)
    # neighbours in the same pack: small zooms together, larger zooms along a space-filling curve
    packs, cur, size = [], [], 0
    for t in sorted(tiles.values(), key=lambda t: (t[0] if t[0] > 9 else 0, outer(*t[:3]), t[0], morton(t[1], t[2]))):
        full = (CLOSE if t[0] > 15 else kb)*1024
        new_zoom = cur and t[0] != cur[-1][0] and t[0] > 9 and size > full*.45
        if cur and (size+t[4] > full or new_zoom):
            packs.append(cur)
            cur, size = [], 0
        cur.append(t)
        size += t[4]
    if cur:
        packs.append(cur)
    for p in packs:
        text, mark = write_out(p)
        open(os.path.join(out, f"{theme}-{mark}.json"), "w").write(text)
        new += len(text)
        by_zoom = {}
        for z, x, y, *_ in p:
            by_zoom.setdefault(z, []).append(f"{x}_{y}")
        rows.append([len(text), {str(z): " ".join(v) for z, v in by_zoom.items()}, mark])
    index[theme] = rows
    names |= {f"{theme}-{r[2]}.json" for r in rows}
    assert len({r[2] for r in rows}) == len(rows), "two packs with the same mark"
    total += sum(r[0] for r in rows)
    print(theme, count, "tiles", len(rows), "packs,", kept, "of them as before,", round(sum(r[0] for r in rows)/1e6, 1), "MB")
for f in set(os.listdir(out))-names:
    os.remove(os.path.join(out, f))
json.dump(index, open(list_file, "w"), separators=(",", ":"))
print("index", os.path.getsize(list_file)//1024, "KB; all packs", len(names), "with", round(total/1e6, 1), "MB, new", round(new/1e6, 1), "MB")
