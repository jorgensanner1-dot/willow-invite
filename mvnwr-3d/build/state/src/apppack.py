"""The data folder of the Android app: the refuge map of the link plus all of Minnesota.   python apppack.py <web folder of the link> <new data folder>
Line tiles are packed by squares: tiles.json holds for a kind of tile {"blocks": [[size, finest zoom from, to, Z, X, Y, mark], ...]}, a pack has all tiles of these zooms inside the square Z/X/Y.
With "group": 2 the 16 tiles that lie in one tile two levels up are deflated together, which takes a fifth less room: the number of tiles, then x, y and length of each, then the tiles."""
import hashlib, json, os, sys, zlib, shutil, struct, numpy as np
LINK, DST = sys.argv[1:3]; ONLY = sys.argv[3].split(',') if len(sys.argv) > 3 else ['vec', 'land', 'own', 'dem', 'relief', 'rest']; OUT = DST + '/tiles'; os.makedirs(OUT, exist_ok=True)
LETTERS = np.frombuffer(b"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%&()*+-;<=>?@^_`{|}~", np.uint8)
def as_text(b):
    pad = -len(b) % 4; v = np.frombuffer(b + bytes(pad), '>u4').astype(np.uint32); out = np.empty((len(v), 5), np.uint8)
    for i in (4, 3, 2, 1, 0): out[:, i] = LETTERS[v % 85]; v = v // 85
    return out.tobytes()[:len(v) * 5 - pad].decode()
def write(theme, tiles):
    text = '[\n' + ',\n'.join('["%d/%d/%d","%s"]' % (z, x, y, as_text(b)) for (z, x, y), b in tiles) + '\n]\n'; mark = hashlib.sha256(text.encode()).hexdigest()[:8]; p = f'{OUT}/{theme}-{mark}.json'
    if not os.path.exists(p): open(p, 'w').write(text)
    return len(text), mark
def blocks(theme, tiles, groups, limit, g=0):
    """tiles: {(z, x, y): size}, get(key) -> the deflated tile"""
    rows = []; get = tiles.pop('get'); count = len(tiles)
    if g:
        sets = {}
        for z, x, y in tiles: sets.setdefault((z, x >> g, y >> g), []).append((x, y))
        def pack(q):
            z = q[0]; t = sorted(sets[q]); b = [zlib.decompress(get((z, *k))) for k in t]
            return zlib.compress(struct.pack('<I', len(t)) + b''.join(struct.pack('<III', *k, len(c)) for k, c in zip(t, b)) + b''.join(b), 9)
        made = {q: pack(q) for q in sets}; tiles = {q: len(b) for q, b in made.items()}; get = made.__getitem__
    for a, b in groups:
        T = [k for k in tiles if a <= k[0] <= b]
        def split(keys, Z, X, Y):
            if not keys: return
            if sum(tiles[k] for k in keys) <= limit or Z == a - g:
                size, mark = write(theme, [(k, get(k)) for k in sorted(keys)]); rows.append([size, a, b, Z, X, Y, mark]); return
            for i in (0, 1):
                for j in (0, 1): split([k for k in keys if k[1] >> (k[0] - g - Z - 1) == 2 * X + i and k[2] >> (k[0] - g - Z - 1) == 2 * Y + j], Z + 1, 2 * X + i, 2 * Y + j)
        split(T, 0, 0, 0)
    print(theme, count, 'tiles,', len(rows), 'packs,', round(sum(r[0] for r in rows) / 1e6, 1), 'MB as text, largest', max(r[0] for r in rows) // 1000, 'kB', flush=True); return {'blocks': rows, **({'group': g} if g else {})}
def files(top, ext): return {(int(z), int(x), int(y.split('.')[0])): f'{top}/{z}/{x}/{y}' for z in os.listdir(top) if z.isdigit() for x in os.listdir(f'{top}/{z}') for y in os.listdir(f'{top}/{z}/{x}') if y.endswith(ext)}
old = json.load(open(DST + '/tiles.json')) if os.path.exists(DST + '/tiles.json') else {}; link = json.load(open(LINK + '/data/tiles.json')); index = dict(old)
if 'vec' in ONLY:
    T = {}; where = {}
    for name in ('tiles', 'border'):
        for l in open(f'vec/{name}.idx'):
            z, x, y, at, n = map(int, l.split())
            if z == 13: continue                                                         # made from its four finer tiles by the app
            T[z, x, y] = n; where[z, x, y] = (name, at)
    fs = {n: open(f'vec/{n}.bin', 'rb') for n in ('tiles', 'border')}
    def get(k): n, at = where[k]; fs[n].seek(at); return fs[n].read(T[k])
    G = dict(T); G['get'] = get; index['vec'] = blocks('vec', G, [(5, 7), (8, 9), (10, 11), (12, 12), (14, 14)], 700_000, 2)
if 'land' in ONLY or 'own' in ONLY:
    for theme, top, groups, limit, g in (('land', 'land/tiles', [(5, 7), (8, 9), (10, 11), (12, 12), (13, 13)], 600_000, 2), ('own', 'own/tiles', [(14, 14)], 600_000, 0)):
        if theme not in ONLY: continue
        F = files(top, '.pbf'); C = {k: zlib.compress(open(p, 'rb').read(), 9) for k, p in F.items()}; G = {k: len(b) for k, b in C.items()}; G['get'] = C.__getitem__; index[theme] = blocks(theme, G, groups, limit, g)
def lists(theme, new, kb, first=9):
    """old kind of index: the finer tiles of the link stay, the coarse ones come from the state set"""
    rows = []; keep = {}
    for size, zooms, mark in link[theme]:
        if all(int(z) > first for z in zooms): rows.append([size, zooms, mark]); src = f'{LINK}/data/tiles/{theme}-{mark}.json'; dst = f'{OUT}/{theme}-{mark}.json'; os.path.exists(dst) or shutil.copyfile(src, dst); continue
        for k, t in json.load(open(f'{LINK}/data/tiles/{theme}-{mark}.json')):
            if int(k.split('/')[0]) > first: keep[tuple(map(int, k.split('/')))] = t
    have = {(int(z), *map(int, q.split('_'))) for _, zs, _ in rows for z, l in zs.items() for q in l.split()} | set(keep); new = {k: p for k, p in new.items() if k not in have}
    def spread(n): r = 0; return sum(((n[0] >> i) & 1) << (2 * i) | ((n[1] >> i) & 1) << (2 * i + 1) for i in range(20))
    cur = []; size = 0; out = []
    for k in sorted(set(new) | set(keep), key=lambda k: (k[0] if k[0] > 8 else 0, spread(k[1:]))):
        n = os.path.getsize(new[k]) if k in new else len(keep[k]) * 4 // 5
        if cur and (size + n > kb * 1024 or (k[0] != cur[-1][0] and k[0] > 9)): out.append(cur); cur = []; size = 0
        cur.append(k); size += n
    if cur: out.append(cur)
    for c in out:
        text = '[\n' + ',\n'.join('["%d/%d/%d","%s"]' % (*k, as_text(open(new[k], 'rb').read()) if k in new else keep[k]) for k in c) + '\n]\n'; mark = hashlib.sha256(text.encode()).hexdigest()[:8]; open(f'{OUT}/{theme}-{mark}.json', 'w').write(text); by = {}
        for z, x, y in c: by.setdefault(str(z), []).append(f'{x}_{y}')
        rows.append([len(text), {z: ' '.join(v) for z, v in by.items()}, mark])
    print(theme, len(rows), 'packs,', round(sum(r[0] for r in rows) / 1e6, 1), 'MB as text; new tiles', len(new), 'kept', len(keep), flush=True); return rows
for theme, ext in (('dem', 'webp'), ('relief', 'avif')):
    if theme in ONLY: index[theme] = lists(theme, {(int(z), *map(int, f.split('.')[0].split('_'))): f'ras/{theme}/{z}/{f}' for z in os.listdir(f'ras/{theme}') for f in os.listdir(f'ras/{theme}/{z}') if f.endswith(ext)}, 850)
if 'rest' in ONLY:
    for theme in ('rem', 'aerial', 'spring'):
        index[theme] = link[theme]
        for _, _, mark in link[theme]:
            if not os.path.exists(f'{OUT}/{theme}-{mark}.json'): shutil.copyfile(f'{LINK}/data/tiles/{theme}-{mark}.json', f'{OUT}/{theme}-{mark}.json')
    os.makedirs(DST + '/land', exist_ok=True)
    for f in os.listdir('land/web'): shutil.copyfile('land/web/' + f, f'{DST}/land/{f}')
names = {f'{t}-{r[-1]}.json' for t, v in index.items() for r in (v['blocks'] if isinstance(v, dict) else v)}
for f in set(os.listdir(OUT)) - names: os.remove(f'{OUT}/{f}')
json.dump(index, open(DST + '/tiles.json', 'w'), separators=(',', ':')); print('index', os.path.getsize(DST + '/tiles.json') // 1000, 'kB; packs', len(names), round(sum(os.path.getsize(f'{OUT}/{f}') for f in names) / 1e6, 1), 'MB as text')
