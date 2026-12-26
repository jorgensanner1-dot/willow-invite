"""The final set of map tiles, stored tightly: work/final/make.py <output folder> [part ...]      parts: dem relief rem vec aerial spring
Ground heights: levels up to 12 and level 14 (the 3D ground reads every second point of a level, so 13 would add nothing). Shading and photos: AVIF.
QUALITY and the zones are chosen so that all packs together stay below 256 MiB, the most that one version of the link may hold."""
import io, os, sys, time, shutil, numpy as np, concurrent.futures as cf
from PIL import Image
W = os.environ["MVNWR3D_WORK"]; OUT = sys.argv[1]; PARTS = sys.argv[2:] or ["dem", "relief", "rem", "vec", "aerial", "spring"]
QUALITY = {"aerial": {**{z: 36 for z in range(6, 16)}, 16: 38}, "spring": {**{z: 40 for z in range(6, 17)}, 17: 42, 18: 51}, "relief": {z: 45 for z in range(6, 18)}}
STEP = {**{z: .25 for z in range(6, 10)}, 10: .5, 11: .5, 12: .5, 14: .25}              # metres
def zone(n):
    p = f"{W}/work/final/{n}.txt"; return {tuple(map(int, l.split())) for l in open(p)} if os.path.exists(p) else None
def files(theme, z):
    """tile -> file, from the first set and the additions"""
    d = {}
    for r in (f"{W}/out/tiles/{theme}/{z}", f"{W}/out/fine/{theme}/{z}"):
        if os.path.isdir(r):
            for f in os.listdir(r):
                if not f.endswith(".part"): d.setdefault(tuple(map(int, f.split(".")[0].split("_"))), f"{r}/{f}")
    k = zone(f"{theme}{z}"); return {t: p for t, p in d.items() if k is None or t in k}
def save(p, b): open(p+".part", "wb").write(b); os.replace(p+".part", p)
def job(a):
    theme, z, src, dst = a
    if os.path.exists(dst): return os.path.getsize(dst)
    if theme in ("aerial", "spring", "relief"):
        im = Image.open(src); im = im.convert("L" if theme == "relief" else "RGB"); b = io.BytesIO()
        im.save(b, "AVIF", quality=QUALITY[theme][z], speed=6, max_threads=1, **({} if theme == "relief" else {"subsampling": "4:2:0"})); save(dst, b.getvalue())
    elif theme == "dem":
        q = np.asarray(Image.open(src).convert("RGB"), np.float64); h = q[..., 0]*64+q[..., 1]*.25+q[..., 2]*.25/256; s = STEP[z]; v = np.round(np.round(h/s)*s*4).astype(np.int64)      # quarter metres above 100 m
        b = io.BytesIO(); Image.fromarray(np.dstack([v >> 8, v & 255, v*0]).astype(np.uint8)).save(b, "WEBP", lossless=True, quality=100, method=6, exact=True); save(dst, b.getvalue())
    else: shutil.copyfile(src, dst)
    return os.path.getsize(dst)
if __name__ == "__main__":
    total = 0
    with cf.ProcessPoolExecutor(int(os.environ.get("JOBS", 3))) as ex:
        for theme in PARTS:
            zs = sorted(int(z) for z in os.listdir(f"{W}/out/tiles/{theme}") if theme != "dem" or int(z) in STEP); part = 0
            for z in zs:
                if z > {"rem": 14, "aerial": 16, "spring": 18}.get(theme, 99): continue
                t = time.time(); d = f"{OUT}/{theme}/{z}"; os.makedirs(d, exist_ok=True); f = files(theme, z); ext = "avif" if theme in QUALITY else "webp" if theme != "vec" else "mvt"; want = {f"{x}_{y}.{ext}" for x, y in f}
                for old in set(os.listdir(d))-want: os.remove(f"{d}/{old}")
                n = list(ex.map(job, [(theme, z, p, f"{d}/{x}_{y}.{ext}") for (x, y), p in sorted(f.items())], chunksize=4)); part += sum(n); print(f"{theme} z{z}: {len(n)} tiles, mean {np.mean(n)/1024 if n else 0:.1f} KB, {sum(n)/1e6:.2f} MB, {time.time()-t:.0f} s", flush=True)
            total += part; print(f"== {theme} {part/1e6:.1f} MB", flush=True)
    print(f"== all {total/1e6:.1f} MB; as text about {total*1.253/2**20:.0f} MiB", flush=True)
