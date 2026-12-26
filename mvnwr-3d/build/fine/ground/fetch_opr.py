"""Download the 0.5 m ground model files (USGS original product) listed in opr_need.json for one zone. usage: fetch_opr.py <zone list name> <outdir>"""
import json, os, sys, time, random, requests, concurrent.futures as cf, threading
W = os.environ["MVNWR3D_WORK"]; need = json.load(open(W + "/work/fine/ground/opr_need.json"))[sys.argv[1]]; out = sys.argv[2]; os.makedirs(out, exist_ok=True)
loc = threading.local()
def one(f):
    k, n = f[0], f[1]; p = f"{out}/{k.split('/')[-1]}"
    if os.path.exists(p) and os.path.getsize(p) == n: return 0
    if not hasattr(loc, "s"): loc.s = requests.Session(); loc.s.headers["User-Agent"] = "generic gis client"
    for t in range(6):
        try:
            r = loc.s.get("https://prd-tnm.s3.amazonaws.com/" + k, timeout=120)
            if r.status_code == 200 and len(r.content) == n:
                open(p + ".part", "wb").write(r.content); os.replace(p + ".part", p); time.sleep(.05); return n
            err = (r.status_code, len(r.content), n)
        except Exception as e: err = repr(e)[:120]
        time.sleep(2*(t+1)+random.random())
    print("FAILED", k, err, flush=True); return -1
t = time.time(); got = 0
with cf.ThreadPoolExecutor(3) as ex:
    for i, n in enumerate(ex.map(one, need), 1):
        got += max(n, 0)
        if i % 50 == 0 or i == len(need): print(f"{i}/{len(need)} {got/1e9:.2f} GB {time.time()-t:.0f}s", flush=True)
