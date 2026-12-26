"""z16 and z17 shading: at the outer edge of the zone the picture fades into the next coarser level.  Two sets are made from the same tiles:
  relief/16, relief/17        the zone that was asked for (detail16.txt with near16.txt; z17 for near16.txt)
  relief_more/16, /17         to be copied over it if there is room: z16 for all of detail15.txt, z17 for all of detail16.txt; it also replaces the
                              tiles at the former edge, which must not fade any more when there are neighbours"""
from relief_lib import *
from old_tiles import *
import concurrent.futures as cf, time, shutil, filecmp
U = HERE + "/unblended"; STB = HERE + "/stage_b"; EDGE = 80; QUAL = {16: 84, 17: 86}
kids = lambda S: {(x*2+i, y*2+j) for x, y in S for i in (0, 1) for j in (0, 1)}
near, full = set(rd("near16.txt")), set(rd("detail16.txt")); A16 = full | near; ZN = {("A", 16): A16, ("A", 17): kids(near), ("B", 16): kids(rd("detail15.txt")) | A16, ("B", 17): kids(A16)}
ROOT = {"A": FINE, "B": STB}; TB = {}
def one(a):
    v, z, x, y = a; src = f"{U}/relief/{z}/{x}_{y}.webp"; dst = f"{ROOT[v]}/relief/{z}/{x}_{y}.webp"; w = feather(x, y, ZN[(v, z)], EDGE)
    if w.min() >= 1: shutil.copyfile(src, dst); return 0
    if (v, z) not in TB: TB[(v, z)] = Tiles("relief", ROOT[v], FINE, OLD)
    q = np.asarray(Image.open(src).convert("L"), np.float64)*w+TB[(v, z)].smooth(z, x, y, z-1)*(1-w); open(dst, "wb").write(encode(np.round(q).clip(0, 255).astype(np.uint8), QUAL[z])); return 1
if __name__ == "__main__":
    t = time.time()
    for v, z in (("A", 16), ("A", 17), ("B", 16), ("B", 17)):                         # the coarser level first, the finer one leans on it
        Z = sorted(ZN[(v, z)], key=lambda k: (k[0] >> 3, k[1] >> 3, k)); os.makedirs(f"{ROOT[v]}/relief/{z}", exist_ok=True)
        with cf.ProcessPoolExecutor(2) as ex: n = sum(ex.map(one, [(v, z, *k) for k in Z], chunksize=16))
        print(v, z, len(Z), "tiles, of them at the edge", n, f"{time.time()-t:.0f}s", flush=True)
    for z in (16, 17):
        d = f"{FINE}/relief_more/{z}"; os.makedirs(d, exist_ok=True); new = rep = 0
        for k in ZN[("B", z)]:
            f = f"{k[0]}_{k[1]}.webp"; b = f"{STB}/relief/{z}/{f}"
            if k not in ZN[("A", z)]: new += 1
            elif filecmp.cmp(b, f"{FINE}/relief/{z}/{f}", shallow=False): os.remove(b); continue
            else: rep += 1
            os.replace(b, f"{d}/{f}")
        print("relief_more", z, "additional", new, "replacing", rep)
