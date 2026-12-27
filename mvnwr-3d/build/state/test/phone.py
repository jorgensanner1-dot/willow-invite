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
    def give(s, b, kind='application/json', code=200):
        if not isinstance(b, bytes): b = json.dumps(b).encode()
        s.send_response(code); s.send_header('Content-Type', kind); s.send_header('Content-Length', str(len(b))); s.end_headers(); s.wfile.write(b)
    def do_GET(s):
        u = urllib.parse.urlparse(s.path); q = dict(urllib.parse.parse_qsl(u.query)); p = u.path
        if p.endswith('/js/app.js'):
            t = open(os.path.join(root, 'js/app.js')).read(); assert t.count(MARK) == 1
            return s.give(t.replace(MARK, "  window.__map = map;\n" + MARK).encode(), 'text/javascript')
        if p == '/heard': h = S['shell']; S['shell'] = []; return s.give(h)
        if p == '/reset': S.update(allowed=q.get('allowed', 'yes'), begun=None, shell=[], route=None); return s.give({})
        if p == '/shell':
            S['shell'].append(u.query); r = route()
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
http.server.ThreadingHTTPServer(('127.0.0.1', port), Q).serve_forever()
