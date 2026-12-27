# puts the whole app together for tests in the browser: the page with the refuge map (app/), and the map of all Minnesota (mn/) beside it in the same data folder
import os, shutil
S = '/home/user/willow-invite/mvnwr-3d/web'; M = 'mn'; D = 'app'; want = {}
for top in (S, M):
    for a, ds, fs in os.walk(top):
        for f in fs:
            if f != '.gitignore': want[os.path.normpath(os.path.relpath(os.path.join(a, f), top))] = os.path.join(a, f)
for p, s in want.items():
    q = os.path.join(D, p); os.makedirs(os.path.dirname(q) or '.', exist_ok=True)
    if os.path.exists(q) and os.path.samefile(q, s): continue
    if '/tiles/' in p:
        if not os.path.exists(q): os.link(s, q)
    elif not os.path.exists(q) or open(q, 'rb').read() != open(s, 'rb').read(): shutil.copy2(s, q)
for a, ds, fs in os.walk(D):
    for f in fs:
        if os.path.normpath(os.path.relpath(os.path.join(a, f), D)) not in want: os.remove(os.path.join(a, f))
print(len(want), 'files')
