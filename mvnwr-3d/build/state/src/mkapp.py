# puts the page and the data of the Android app together in state/app (the packs of tiles come from apppack.py)
import os, shutil
S = '/home/user/willow-invite/mvnwr-3d/web'; D = 'app'
want = set()
for a, ds, fs in os.walk(S):
    r = os.path.relpath(a, S)
    if r.split('/')[0] == 'data': ds[:] = []; fs = [f for f in fs if f != 'tiles.json']
    for f in fs:
        p = os.path.normpath(os.path.join(r, f)); want.add(p); q = os.path.join(D, p); os.makedirs(os.path.dirname(q) or '.', exist_ok=True); s = os.path.join(S, p)
        if not os.path.exists(q) or os.path.getmtime(q) < os.path.getmtime(s) or os.path.getsize(q) != os.path.getsize(s): shutil.copy2(s, q)
for a, ds, fs in os.walk(D):
    r = os.path.relpath(a, D)
    if r == 'data' or r.startswith('data/'): ds[:] = []; continue
    for f in fs:
        if os.path.normpath(os.path.join(r, f)) not in want: os.remove(os.path.join(a, f)); print('removed', r, f)
print(len(want), 'files of the page')
