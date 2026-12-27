# Tiles on the border of the refuge map: outside of it the lines of the state map, inside its own. Writes vec/border.bin and vec/border.idx
import json, base64, os, sys, struct, zlib, numpy as np, shapely
from shapely.geometry import Polygon, LineString, Point, MultiPolygon, box
from shapely import affinity
R = np.array(json.load(open('region.json'))); REG = '../../out/web/vec'
def varints(b):
    out = []; r = s = 0
    for c in b:
        r |= (c & 127) << s; s += 7
        if c < 128: out.append(r); r = s = 0
    return out
def ev(a, v):
    while v > 127: a.append(v & 127 | 128); v >>= 7
    a.append(v)
def geom_in(t, g):
    """[rings or lines or points] in tile units"""
    v = varints(g); i = x = y = 0; out = []; cur = None
    while i < len(v):
        c, n = v[i] & 7, v[i] >> 3; i += 1
        if c == 7: cur.append(cur[0]); continue
        for _ in range(n):
            a, b = v[i], v[i + 1]; i += 2; x += (a >> 1) ^ -(a & 1); y += (b >> 1) ^ -(b & 1)
            if c == 1: cur = [(x, y)]; out.append(cur)
            else: cur.append((x, y))
    return out
area = lambda r: sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:])) / 2
def shp(t, p):
    if t == 1: return [Point(q[0]) for q in p]
    if t == 2: return [LineString(q) for q in p if len(q) > 1 and len(set(q)) > 1]
    polys = []; hole = []
    for r in p:
        if len(r) < 4: continue
        if area(r) > 0: polys.append((r, [])); 
        elif polys: polys[-1][1].append(r)
    out = []
    for r, h in polys:
        q = Polygon(r, h); q = q if q.is_valid else q.buffer(0)
        if not q.is_empty: out += list(getattr(q, 'geoms', [q]))
    return out
zz = lambda n: n << 1 if n >= 0 else (-n << 1) - 1
def geom_out(t, gs, k):
    a = bytearray(); x = y = 0
    def move(pts, close):
        nonlocal x, y
        q = [(round(px * k), round(py * k)) for px, py in pts]; d = [q[0]]
        for p in q[1:]:
            if p != d[-1]: d.append(p)
        if close and d[0] == d[-1]: d.pop()
        if len(d) < (3 if close else 2): return
        ev(a, 9); ev(a, zz(d[0][0] - x)); ev(a, zz(d[0][1] - y)); x, y = d[0]; ev(a, (len(d) - 1) << 3 | 2)
        for p in d[1:]: ev(a, zz(p[0] - x)); ev(a, zz(p[1] - y)); x, y = p
        if close: a.append(15)
    for g in gs:
        if t == 1: px, py = round(g.x * k), round(g.y * k); ev(a, 9); ev(a, zz(px - x)); ev(a, zz(py - y)); x, y = px, py
        elif t == 2: move(list(g.coords), False)
        else:
            e = list(g.exterior.coords); move(e if area(e) > 0 else e[::-1], True)
            for h in g.interiors: h = list(h.coords); move(h if area(h) < 0 else h[::-1], True)
    return bytes(a)
def fields(b):
    i = 0; n = len(b)
    def v():
        nonlocal i; r = s = 0
        while True:
            c = b[i]; i += 1; r |= (c & 127) << s; s += 7
            if c < 128: return r
    while i < n:
        k = v(); w = k & 7
        if w == 2: l = v(); yield k >> 3, b[i:i + l]; i += l
        elif w == 0: yield k >> 3, v()
        elif w == 5: yield k >> 3, struct.unpack('<f', b[i:i + 4])[0]; i += 4
        else: yield k >> 3, struct.unpack('<d', b[i:i + 8])[0]; i += 8
def decode(b):
    out = []
    for f, l in fields(b):
        if f != 3: continue
        name = ''; ext = 4096; keys = []; vals = []; raw = []
        for f, v in fields(l):
            if f == 1: name = v.decode()
            elif f == 5: ext = v
            elif f == 3: keys.append(v.decode())
            elif f == 4:
                for f2, q in fields(v): vals.append(q.decode() if f2 == 1 else (q >> 1) ^ -(q & 1) if f2 == 6 else bool(q) if f2 == 7 else q)
            elif f == 2: raw.append(v)
        fs = []
        for r in raw:
            t = 0; tg = []; g = b''
            for f, v in fields(r):
                if f == 3: t = v
                elif f == 4: g = v
                elif f == 2: tg = varints(v)
            fs.append((t, {keys[a]: vals[b] for a, b in zip(tg[::2], tg[1::2])}, g))
        out.append((name, ext, fs))
    return out
def fld(n, b): a = bytearray(); ev(a, n << 3 | 2); ev(a, len(b)); return bytes(a) + b
def encode(layers):
    out = b''
    for name, (ext, fs) in layers.items():
        keys = {}; vals = {}; body = []
        for t, tags, g in fs:
            a = bytearray()
            for k, v in tags.items():
                if v is None or v == '': continue
                ev(a, keys.setdefault(k, len(keys))); ev(a, vals.setdefault((type(v).__name__, v), len(vals)))
            body.append(fld(2, (fld(2, bytes(a)) if a else b'') + bytes([24, t]) + fld(4, g)))
        kb = b''.join(fld(3, k.encode()) for k in keys); vb = b''
        for ty, v in vals:
            if ty == 'str': q = fld(1, v.encode())
            elif ty == 'int' and v >= 0: a = bytearray([40]); ev(a, v); q = bytes(a)
            else: q = b'\x19' + struct.pack('<d', float(v))
            vb += fld(4, q)
        a = bytearray([40]); ev(a, ext); out += fld(3, fld(1, name.encode()) + b''.join(body) + kb + vb + bytes(a) + b'\x78\x02')
    return out
# ---- houses: the refuge map has those up to about two miles from the refuge; the rest of the cities gets them from OpenStreetMap (inreg.mjs) ----
near = set(); G = 16
for f in os.listdir(f'{REG}/14'):
    x, y = map(int, f[:-4].split('_'))
    for name, ext, fs in decode(open(f'{REG}/14/{f}', 'rb').read()):
        if name == 'buildings':
            for t, tags, g in fs:
                v = varints(g[:12])[1:3]; px, py = [(a >> 1) ^ -(a & 1) for a in v]; near.add((x * G + int(px / ext * G // 1), y * G + int(py / ext * G // 1)))
near = {(a + i, b + j) for a, b in near for i in range(-3, 4) for j in range(-3, 4)}
def houses(x, y, fs, k):
    out = []
    for t, tags, g in fs:
        keep = []; on = False
        for r in geom_in(t, g if isinstance(g, bytes) else base64.b64decode(g)):
            if len(r) < 4: continue
            if area(r) > 0: on = (x * G + int(r[0][0] / 4096 * G // 1), y * G + int(r[0][1] / 4096 * G // 1)) not in near
            if on: keep.append(r)
        if keep: out.append((t, tags, rings_out(keep, k)))
    return out
def rings_out(rs, k):
    a = bytearray(); x = y = 0
    for r in rs:
        q = [(round(px * k), round(py * k)) for px, py in r[:-1]]; ev(a, 9); ev(a, zz(q[0][0] - x)); ev(a, zz(q[0][1] - y)); x, y = q[0]; ev(a, (len(q) - 1) << 3 | 2)
        for p in q[1:]: ev(a, zz(p[0] - x)); ev(a, zz(p[1] - y)); x, y = p
        a.append(15)
    return bytes(a)
PLACES = [f['geometry']['coordinates'] for f in json.load(open('/home/user/willow-invite/mvnwr-3d/web/data/labels.json')) if f['properties']['kind'] in ('place', 'landmark')]
def world(x, y, lon, lat): s = np.sin(np.radians(lat)); return ((lon + 180) / 360 * 16384 - x) * 4096, ((.5 - np.log((1 + s) / (1 - s)) / (4 * np.pi)) * 16384 - y) * 4096
def small(name, tags): return name == 'spots' or (name == 'trails' and tags.get('k') in ('path', 'bike', 'track')) or (name == 'roads' and tags.get('c') == 'svc')
def extras(x, y, name, fs, T):
    """Foot and bicycle paths, service roads and small places of OpenStreetMap inside of the refuge map: not on refuge land and not where that map has its own trail or place"""
    ext = T.setdefault(name, [8192, []])[0]; k = ext / 4096; M = 4096 / 1732; out = []
    land = [s for t, tags, g in (T.get('units') or [0, []])[1] for s in shp(t, [[(a / T['units'][0] * 4096, b / T['units'][0] * 4096) for a, b in r] for r in geom_in(t, g)])]; land = shapely.union_all(land) if land else None
    mine = [LineString([(a / T['trails'][0] * 4096, b / T['trails'][0] * 4096) for a, b in r]) for t, tags, g in (T.get('trails') or [0, []])[1] if tags.get('k') in ('fws', 'state', 'regional') for r in geom_in(t, g) if len(r) > 1]; mine = shapely.union_all(mine).buffer(14 * M) if mine else None
    spots = [world(x, y, *p) for p in PLACES] if name == 'spots' else []
    for t, tags, g in fs:
        gs = shp(t, geom_in(t, g if isinstance(g, bytes) else base64.b64decode(g))); keep = []
        for s in gs:
            if t == 1:
                if (land is not None and land.contains(s)) or any(np.hypot(s.x - a, s.y - b) < 130 * M for a, b in spots): continue
                keep.append(s); continue
            if name == 'trails':
                if land is not None: s = s.difference(land)
                if mine is not None: s = s.difference(mine)
                keep += [e for e in getattr(s, 'geoms', [s]) if not e.is_empty and e.geom_type == 'LineString' and (e.length > 25 * M or e.length > .999 * sum(q.length for q in gs))]
            else: keep.append(s)
        if keep:
            o = geom_out(t, keep, k)
            if o: out.append((t, tags, o))
    T[name][1] += out; return len(out)
inner = {}
for line in open('vec/inside.jsonl'):
    z, x, y, L = json.loads(line); inner[z, x, y] = L
# ---- a lake that is cut where the two maps meet gets no shore there: its area has the mark j, and its real shore becomes a line (see join() in tiles-worker.js) ----
XS, YS = sorted({round(a, 6) for (a, b), (c, d) in zip(R, np.roll(R, -1, 0)) if abs(a - c) < 1e-9}), sorted({round(b, 6) for (a, b), (c, d) in zip(R, np.roll(R, -1, 0)) if abs(b - d) < 1e-9}); XS = [float(a) for a in {a for a, b in map(tuple, R)} if sum(abs(R[:, 0] - a) < 1e-9) > 3]; YS = [float(b) for b in {b for a, b in map(tuple, R)} if sum(abs(R[:, 1] - b) < 1e-9) > 3]
def shores(z, x, y, T):
    if 'water' not in T: return
    ext, fs = T['water']; vx = [(v * 2 ** z - x) * ext for v in XS]; vy = [(v * 2 ** z - y) * ext for v in YS]; vx = [v for v in vx if -200 < v < ext + 200]; vy = [v for v in vy if -200 < v < ext + 200]; out = []; one = ext * 2 ** (z - 14); ex, ey = .03 * one + ext / 4096 * 2.2, .002 * one + ext / 4096 * 2.2      # the refuge map was cut along lines that lean a little: up to 35 m from the meridian
    on = lambda a, b: (any(abs(a[0] - v) < ex and abs(b[0] - v) < ex for v in vx) and abs(a[0] - b[0]) <= .02 * abs(a[1] - b[1]) + 1.5) or any(abs(a[1] - v) < ey and abs(b[1] - v) < ey for v in vy)
    for t, tags, g in fs:
        if t != 3: out.append((t, tags, g)); continue
        rs = [r if r[0] == r[-1] else r + [r[0]] for r in geom_in(t, g) if len(r) > 2]
        if not any(on(a, b) for r in rs for a, b in zip(r, r[1:])): out.append((t, tags, g)); continue
        lines = []
        for r in rs:
            part = [r[0]]
            for a, b in zip(r, r[1:]):
                if on(a, b):
                    if len(part) > 1: lines.append(part)
                    part = [b]
                else: part.append(b)
            if len(part) > 1: lines.append(part)
        out.append((t, {**tags, 'j': 1}, g))
        if lines: out.append((2, tags, geom_out(2, [LineString(l) for l in lines], 1)))
    T['water'][1] = out
more = 0
n = cut = 0; idx = []; at = 0; seen = set()
with open('vec/border.bin', 'wb') as bf:
    for line in open('vec/border.jsonl'):
        z, x, y, L = json.loads(line); seen.add((z, x, y)); q = REG + f'/{z}/{x}_{y}.mvt'; own = decode(open(q, 'rb').read()) if os.path.exists(q) else []; T = {}
        for name, ext, fs in own: T[name] = [ext, list(fs)]
        reg = Polygon(np.c_[(R[:, 0] * 2 ** z - x) * 4096, (R[:, 1] * 2 ** z - y) * 4096]); shapely.prepare(reg)
        for name, fs in L:
            ext = T.setdefault(name, [4096, []])[0]; k = ext / 4096
            if name == 'buildings': T[name][1] += houses(x, y, fs, k); continue
            if own and z == 14:
                q = [f for f in fs if small(name, f[1])]; fs = [f for f in fs if not small(name, f[1])]
                if q: more += extras(x, y, name, q, T)
            for t, tags, g in fs:
                gs = shp(t, geom_in(t, base64.b64decode(g))); keep = []
                for s in gs:
                    if not own or not reg.intersects(s): keep.append(s); continue
                    if reg.contains(s): cut += 1; continue
                    d = s.difference(reg); keep += [e for e in getattr(d, 'geoms', [d]) if not e.is_empty and e.geom_type == s.geom_type and (t == 1 or (e.length if t == 2 else e.area) > .5)]
                if keep:
                    o = geom_out(t, keep, k)
                    if o: T[name][1].append((t, tags, o))
        T = {a: b for a, b in T.items() if b[1]}; shores(z, x, y, T); b = zlib.compress(encode(T), 9); bf.write(b); idx.append(f'{z} {x} {y} {at} {len(b)}'); at += len(b); n += 1
    # tiles that only the refuge map has
    for z in range(5, 15):
        d = f'{REG}/{z}'
        for f in (os.listdir(d) if os.path.isdir(d) else []):
            x, y = map(int, f[:-4].split('_'))
            if (z, x, y) in seen: continue
            raw = open(f'{d}/{f}', 'rb').read()
            if (z, x, y) in inner:
                T = {name: [ext, list(fs)] for name, ext, fs in decode(raw)}
                for name, fs in inner[z, x, y]:
                    if name == 'buildings': e = T.setdefault('buildings', [8192, []]); h = houses(x, y, fs, e[0] / 4096); e[1] += h; more += len(h)
                    else: more += extras(x, y, name, fs, T)
                raw = encode({a: b for a, b in T.items() if b[1]})
            b = zlib.compress(raw, 9); bf.write(b); idx.append(f'{z} {x} {y} {at} {len(b)}'); at += len(b); n += 1
open('vec/border.idx', 'w').write('\n'.join(idx) + '\n'); print(more, 'houses, paths and small places from OpenStreetMap inside of the refuge map;', len(seen), 'border tiles,', n - len(seen), 'of the refuge map alone,', cut, 'shapes left out,', round(at / 1e6, 1), 'MB')
