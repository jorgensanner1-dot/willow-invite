# Serves the app like serve.py and imitates the phone's side: photos with positions, and the recording of a route (ten times faster than real).
# python phone.py <web folder> <port> [some|no]
import http.server, sys, os, json, math, random, time, io, urllib.parse
from PIL import Image, ImageDraw
root, port, allow = sys.argv[1], int(sys.argv[2]), (sys.argv[3] if len(sys.argv) > 3 else 'yes')
MARK = "  map.touchZoomRotate.enableRotation();"
app = json.load(open(root + '/data/app.json')); rnd = random.Random(7)
def near(line, n, off):
    out = []
    for _ in range(n):
        i = rnd.randrange(len(line) - 1); t = rnd.random(); a, b = line[i], line[i + 1]
        out.append((a[0] + (b[0] - a[0]) * t + rnd.gauss(0, off) / 78900, a[1] + (b[1] - a[1]) * t + rnd.gauss(0, off) / 111195))
    return out
trails = {t['id']: t for t in app['trails']}
lake = [t for t in app['trails'] if t.get('unit') == 'black-dog-lake'] or [t for t in app['trails'] if 'lack Dog' in t['name']]
at = []
for t in lake: at += near(t['path'], 1100 // max(1, len(lake)), 9)
at += [(-93.2795 + rnd.gauss(0, 14) / 78900, 44.8128 + rnd.gauss(0, 14) / 111195) for _ in range(240)] + [(-93.262 + rnd.gauss(0, 6) / 78900, 44.8212 + rnd.gauss(0, 6) / 111195) for _ in range(98)]
at += [(-93.31 + rnd.gauss(0, 11) / 78900, 44.773 + rnd.gauss(0, 11) / 111195) for _ in range(3800)]                         # a home
for t in rnd.sample(app['trails'], 14): at += near(t['path'], rnd.randrange(5, 60), 8)
at += [(rnd.uniform(-93.6, -92.95), rnd.uniform(44.7, 45.05)) for _ in range(300)]
T0, T1 = 1746100000, 1798300000
SHOTS = [[round(x, 6), round(y, 6), rnd.randrange(T0, T1), 1000 + i, 1 if rnd.random() < .07 else 0] for i, (x, y) in enumerate(at)]
print(len(SHOTS), 'photos,', len(lake), 'trails at the lake', flush=True)
S = dict(allowed=allow, begun=None, shell=[], route=None, saved=[])
FAST = 10
def dist(a, b): return math.hypot((b[0] - a[0]) * math.cos(math.radians(44.8)), b[1] - a[1]) * 111195
way = (lake[0] if lake else app['trails'][0])['path']
def walked(m):
    d = 0
    for a, b in zip(way, way[1:]):
        s = dist(a, b)
        if d + s >= m: t = (m - d) / s; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
        d += s
    return list(way[-1][:2])
def route():
    r = S['route']
    if not r: return None
    now = time.time()
    if not r['paused'] and not r['finished']:
        while r['next'] <= now:
            r['go'] += 3.1 * 2; r['clock'] += 2000; p = walked(r['go']); r['points'].append([round(p[0] + rnd.gauss(0, 1.5) / 78900, 7), round(p[1] + rnd.gauss(0, 1.5) / 111195, 7), 220.0, r['clock'], r['part']]); r['next'] += 2 / FAST
    return r
class Q(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json', '.woff2': 'font/woff2', '.webp': 'image/webp'}
    def __init__(s, *a, **k): super().__init__(*a, directory=root, **k)
    def log_message(s, *a): pass
    def end_headers(s): s.send_header('Cache-Control', 'no-store'); super().end_headers()
    def end_headers(s):
        if urllib.parse.urlparse(s.path).path in ('/', '/index.html') and RULES: s.send_header('Content-Security-Policy', RULES)      # as AssetSite.java does
        super().end_headers()
    def give(s, b, kind='application/json', code=200):
        if not isinstance(b, bytes): b = json.dumps(b).encode()
        s.send_response(code); s.send_header('Content-Type', kind); s.send_header('Content-Length', str(len(b))); s.end_headers(); s.wfile.write(b)
    def online(s, what, q):
        # like OnlineMaps.java: addresses of a few servers made from checked numbers; answers are kept in the folder ONLINE_CACHE.
        # /shell?offline=1 imitates a phone without connection; /shell?ms=512, 256, 404, 401, 429 how the stand-in for Microsoft answers; /shell?server=503 a server with a problem
        import requests, hashlib, re, io
        O = S.setdefault('online', dict(on=False, key=None, month=0)); C = os.environ.get('ONLINE_CACHE', '/tmp'); state = lambda: dict(on=O['on'], connected=not S.get('offline'), metered=bool(S.get('metered')), key=bool(O['key']), month=O['month'], most=14000, kept=S.get('kept', 0))
        if what == 'state': return s.give(state())
        if what == 'clear': S['kept'] = 0; return s.give(state())
        if what == 'stop': S['stops'] = S.get('stops', 0) + q['n'].count(',') + 1; return s.give({})
        if what == 'key': k = q.get('is', ''); ok = not k or bool(re.fullmatch('[A-Za-z0-9_-]{30,120}', k)); O['key'] = (k or None) if ok else O['key']; return s.give(dict(ok=ok))
        t = what.split('/')
        if t[0] == 'microsoft' and not O['key']: return s.give({}, code=401)
        if not O['on']: return s.give({}, code=403)
        if t[0] == 'microsoft':
            from PIL import Image, ImageDraw
            how = S.get('ms', '512'); S.setdefault('msasked', []).append(what + '?' + '&'.join(k + '=' + v for k, v in q.items()))
            if S.get('offline'): return s.give({}, code=504)
            if how in ('401', '429'): return s.give({}, code=int(how))
            if t[1] == 'credit': return s.give({'copyrights': ['<a data-azure-maps-attribution-tileset="microsoft.imagery">&copy;2026 Maker ' + 'ABCDEFGHIJKLMNOPQRST'[int(q['z']) % 20] + '</a>', '&copy;2026 Microsoft Corporation']})
            size = int(q.get('size', 256)); O['month'] += 1
            if how == '404' and size == 512: return s.give({}, code=404)
            if how == '256': size = 256
            z, x, y = map(int, t[1:]); im = Image.new('RGB', (size, size), [(120, 150, 110), (150, 130, 100)][(x + y) % 2]); d = ImageDraw.Draw(im); d.rectangle((0, 0, size - 1, size - 1), outline=(255, 255, 255)); d.text((8, 8), '%d/%d/%d %d' % (z, x, y, size), fill=(255, 255, 255)); f = io.BytesIO(); im.save(f, 'PNG'); return s.give(f.getvalue(), 'image/png')
        if t[0] == 'topo': u = 'https://%s.tile.opentopomap.org/%d/%d/%d.png' % ('abc'[(int(t[2]) + int(t[3])) % 3], *map(int, t[1:]))
        elif t[0] == 'usgs': u = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/%d/%d/%d' % (int(t[1]), int(t[3]), int(t[2]))
        elif t[0] == 'photo': u = 'https://imageserver.gisdata.mn.gov/cgi-bin/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&STYLES=&CRS=EPSG:26915&FORMAT=image/jpeg&LAYERS=%s&WIDTH=%d&HEIGHT=%d&BBOX=%.2f,%.2f,%.2f,%.2f' % (q['l'], int(q['w']), int(q['h']), *map(float, q['b'].split(',')))
        else: return s.give({}, code=404)
        f = os.path.join(C, hashlib.sha256(u.encode()).hexdigest()[:32]); S['asked'] = S.get('asked', 0) + 1
        if q.get('kept') and not os.path.exists(f): return s.give({}, code=404)
        if os.path.exists(f): b = open(f, 'rb').read(); S['bytes'] = S.get('bytes', 0) + len(b); return s.give(b, 'image/jpeg')
        if S.get('offline'): return s.give({}, code=504)
        if S.get('server'): return s.give({}, code=502)
        if S.get('flaky') and random.random() < S['flaky']: return s.give({}, code=random.choice([502, 504]))
        try: r = requests.get(u, headers={'User-Agent': 'map-data-fetch/1.0'}, timeout=40)
        except Exception: return s.give({}, code=504)
        if r.status_code in (400, 404, 410): return s.give({}, code=404)
        if r.status_code != 200 or not r.headers.get('content-type', '').startswith('image/'): return s.give({}, code=502)
        open(f, 'wb').write(r.content); S['bytes'] = S.get('bytes', 0) + len(r.content); S['kept'] = S.get('kept', 0) + len(r.content); return s.give(r.content, r.headers['content-type'])
    def do_GET(s):
        u = urllib.parse.urlparse(s.path); q = dict(urllib.parse.parse_qsl(u.query)); p = u.path
        if p.endswith('/js/app.js'):
            t = open(os.path.join(root, 'js/app.js')).read(); assert t.count(MARK) == 1
            return s.give(t.replace(MARK, "  window.__map = map;\n" + MARK).encode(), 'text/javascript')
        if p.startswith('/online/'): return s.online(p[8:], q)
        if p == '/heard': h = S['shell']; S['shell'] = []; return s.give(h)
        if p == '/reset': S.update(allowed=q.get('allowed', 'yes'), begun=None, shell=[], route=None); return s.give({})
        if p == '/shell':
            S['shell'].append(u.query); r = route()
            if 'online' in q: S.setdefault('online', dict(on=False, key=None, month=0))['on'] = q['online'] == '1'
            if 'offline' in q: S['offline'] = q['offline'] == '1'
            if 'metered' in q: S['metered'] = q['metered'] == '1'
            if 'server' in q: S['server'] = q['server'] != '200'
            if 'flaky' in q: S['flaky'] = float(q['flaky'])
            if 'ms' in q: S['ms'] = q['ms']; S['msasked'] = []
            if 'count' in q: a = dict(asked=S.get('asked', 0), bytes=S.get('bytes', 0), month=S.get('online', {}).get('month', 0), ms=S.get('msasked', [])); S['asked'] = S['bytes'] = 0; return s.give(a)
            if q.get('photos') == 'ask' and S['allowed'] == 'no': S['allowed'] = 'yes'; S['begun'] = time.time()
            if q.get('photos') == 'refresh' and not S['begun']: S['begun'] = time.time()
            w = q.get('route'); now = time.time()
            if w == 'start' and not (r and not r['finished']): t = int(now * 1000); S['route'] = dict(id='r%d' % t, kind=q['kind'], begin=t, clock=t, go=0, next=now, part=0, points=[], paused=False, finished=0, moving=0)
            if r and w == 'pause': r['paused'] = True
            if r and w == 'resume': r.update(paused=False, next=now, part=r['part'] + 1)
            if r and w == 'finish': r['finished'] = r['clock']
            s.send_response(204); s.end_headers(); return
        if p == '/photos/state':
            k = 0 if not S['begun'] or S['allowed'] == 'no' else min(1, (time.time() - S['begun']) / 3); n = int(len(SHOTS) * 1.3 * k)
            return s.give(dict(asking=False, allowed=S['allowed'], running=0 < k < 1, done=n, all=int(len(SHOTS) * 1.3), found=int(len(SHOTS) * k), version=int(k * 4)))
        if p == '/photos/points':
            k = min(1, (time.time() - (S['begun'] or time.time())) / 3); return s.give(SHOTS[:int(len(SHOTS) * k)])
        if p == '/photos/picture':
            i = int(q['id']); n = min(900, int(q['size'])); g = random.Random(i); c = [g.randrange(60, 200) for _ in range(3)]; im = Image.new('RGB', (n, n * 3 // 4), tuple(c)); d = ImageDraw.Draw(im)
            d.rectangle([0, n * .45, n, n], fill=tuple(int(v * .6) for v in c)); d.text((n * .1, n * .1), str(i), fill='white', font_size=n // 7); b = io.BytesIO(); im.save(b, 'JPEG'); return s.give(b.getvalue(), 'image/jpeg')
        if p == '/route/state':
            r = route(); a = int(q.get('from', 0))
            if not r: return s.give(dict(asking=False, running=False, trouble=None, route=None))
            pts = r['points']; m = sum(dist(x, y) for x, y in zip(pts, pts[1:]) if x[4] == y[4])
            return s.give(dict(asking=False, running=not r['finished'], trouble=None, route=dict(id=r['id'], kind=r['kind'], begin=r['begin'], metres=m, moving=r['clock'] - r['begin'], elapsed=r['clock'] - r['begin'], paused=r['paused'], finished=r['finished'], count=len(pts), accuracy=5, silent=500, points=pts[a:])))
        if p == '/route/left': return s.give([])
        super().do_GET()
import re
_j = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../android/src/org/mvnwr/map3d/AssetSite.java')).read(); _m = re.search(r'PAGE_MAY = ((?:\s*\+?\s*"[^"]*")+);', _j); RULES = ''.join(re.findall(r'"([^"]*)"', _m[1])) if _m else ''; print('rules for the page:', RULES, flush=True)
http.server.ThreadingHTTPServer(('127.0.0.1', port), Q).serve_forever()
